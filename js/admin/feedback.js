/* The feedback inbox of the admin panel: the notes in a list, the open one beside it with its reply,
   and on a narrow screen one after the other. See docs/site/feedback.md. */
(function () {
    'use strict';
    const { node, button, icon, choices, confirm, pager } = window.GameBoxAdmin, model = window.GameBoxStatsModel;
    const LOOKED_MS = 500;       // open and on screen this long counts as seen
    const FILTERS = { todo: fb => fb.resolved !== true, done: fb => fb.resolved === true, all: () => true };
    const COPY = {
        zh: { todo: '待處理', done: '已處理', all: '全部', emptyTodo: '都處理完了。', empty: '這裡沒有意見。', loading: '正在讀取…', more: '載入更早的意見', guest: '訪客', isNew: '新意見',
            idea: '建議', bug: '問題回報', other: '其他', replied: '已回覆', back: '回到清單',
            mark: '標記已處理', marked: '已處理', remove: '刪除', removeAsk: '要刪除這則意見嗎？', removeText: '玩家那邊也會消失，刪掉就找不回來了。', cancel: '取消',
            write: '回覆 {who}…', send: '送出', update: '更新回覆', yours: '你的回覆', edit: '修改', tells: '玩家會收到通知', silent: '訪客不會收到通知', replaces: '會取代原本的回覆，玩家會再收到通知',
            changed: '這則剛才在別的地方回覆過，請重新整理後再回。', error: '沒有成功，請稍後再試。' },
        en: { todo: 'To do', done: 'Handled', all: 'All', emptyTodo: 'All done.', empty: 'Nothing here.', loading: 'Loading…', more: 'Load older notes', guest: 'Guest', isNew: 'New note',
            idea: 'Idea', bug: 'Bug', other: 'Other', replied: 'Replied', back: 'Back to the list',
            mark: 'Mark as handled', marked: 'Handled', remove: 'Delete', removeAsk: 'Delete this note?', removeText: 'It disappears for the player too and can’t be brought back.', cancel: 'Cancel',
            write: 'Reply to {who}…', send: 'Send', update: 'Update reply', yours: 'Your reply', edit: 'Edit', tells: 'The player is notified', silent: 'Guests are not notified', replaces: 'Replaces the reply and notifies the player again',
            changed: 'This note was answered somewhere else. Refresh before replying.', error: 'That didn’t work. Please try again.' }
    };

    /* root, service(), lang(), explain(error), opened() and leave(): as in js/admin/announcements.js; here a
       note is only "open" where it covers the list. seen(): a new note has been looked at. */
    function create({ root, service, lang, explain, opened, leave, seen }) {
        const c = () => COPY[lang()], locale = () => (lang() === 'zh' ? 'zh-TW' : 'en-US');
        const why = error => (error && error.message === 'feedback/reply-changed' ? c().changed : explain(error) || c().error);
        const who = fb => (fb.anon ? c().guest : fb.name || fb.email || c().guest);
        const face = fb => { const el = node('span', 'inbox-face', who(fb).slice(0, 1).toUpperCase()); el.setAttribute('aria-hidden', 'true'); return el; };
        const about = fb => [['idea', 'bug', 'other'].includes(fb.kind) && c()[fb.kind], fb.game && model.gameName(fb.game, lang() === 'zh')].filter(Boolean).join(' · ');
        const timeOf = at => (at && at.toDate ? at.toDate() : null);
        function fullTime(at) {
            const d = timeOf(at);
            return d ? d.toLocaleString(locale(), { ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }), month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
        }
        // "5 小時前", "昨天", then the date.
        function shortTime(at) {
            const d = timeOf(at);
            if (!d) return '';
            const minutes = Math.max(1, Math.round((Date.now() - d) / 60_000)), words = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' });
            if (minutes < 60) return words.format(-minutes, 'minute');
            if (minutes < 24 * 60) return words.format(-Math.round(minutes / 60), 'hour');
            if (minutes < 48 * 60) return words.format(-1, 'day');
            return d.toLocaleDateString(locale(), { ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }), month: 'short', day: 'numeric' });
        }

        const wide = matchMedia('(min-width: 1081px)');
        const drafts = new Map();        // unsent replies, by note
        let filter = 'todo', shown = [], chosen = null, covering = false, editing = false, trouble = '';
        const notes = pager({ read: async cursor => (await service()).list(cursor), draw: choose, words: c, explain: why });
        const box = node('div', 'inbox'), side = node('div', 'inbox-side'), top = node('div', 'inbox-top'), scroll = node('div', 'inbox-scroll'), read = node('section', 'inbox-note');
        const filters = choices(Object.keys(FILTERS), name => { filter = name; chosen = null; editing = false; choose(); scroll.scrollTop = 0; });
        top.append(filters.el, notes.status);
        scroll.append(notes.list, notes.more);
        side.append(top, scroll);
        box.append(side, read);
        root.append(box);
        const current = () => chosen || (wide.matches ? shown[0] : null) || null;

        // Which notes the list has. One that is handled stays where it is until the list is made again.
        function choose() {
            shown = notes.items.filter(FILTERS[filter]);
            if (chosen) chosen = notes.items.find(fb => fb.id === chosen.id) || null;
            draw();
        }
        function draw() { drawFilters(); drawList(); drawNote(); }
        function drawFilters() {
            // Only a count of everything there is can be trusted.
            const todo = notes.items.filter(FILTERS.todo).length, count = notes.loaded && notes.more.hidden && todo ? node('b', 'number', todo) : '';
            filters.paint(filter, { todo: [c().todo, count], done: c().done, all: c().all });
        }
        function drawList() {
            if (!notes.loaded) return;
            const open = current();
            notes.list.replaceChildren(...shown.map(fb => {
                const row = button('', () => openNote(fb)), picture = face(fb), body = node('span', 'inbox-row-body'), head = node('span', 'inbox-row-head');
                row.className = 'inbox-row'; row.dataset.feedbackId = fb.id;
                if (fb === open) row.setAttribute('aria-current', 'true');
                if (fb.adminUnread === true) { row.classList.add('is-new'); const dot = node('i', 'inbox-new'); dot.setAttribute('role', 'img'); dot.setAttribute('aria-label', c().isNew); body.append(dot); }
                head.append(node('b', '', who(fb)), node('time', '', shortTime(fb.at)));
                body.append(head, node('span', 'inbox-row-text', fb.text || ''));
                const more = [about(fb), fb.reply && fb.reply.text && c().replied, filter !== 'done' && fb.resolved === true && c().marked].filter(Boolean).join(' · ');
                if (more) body.append(node('small', '', more));
                row.append(picture, body);
                return row;
            }));
            if (!shown.length) notes.list.append(node('p', 'inbox-none', filter === 'todo' && notes.more.hidden ? c().emptyTodo : c().empty));
        }
        function openNote(fb) {
            if (chosen !== fb) { editing = false; trouble = ''; }
            chosen = fb;
            if (!wide.matches && !covering) { covering = true; opened(); }
            draw();
            if (covering) read.querySelector('button').focus({ preventScroll: true });
        }

        // ---------- the open note ----------
        let timer = 0, looking = null;       // the note being timed; drawing it again doesn't start over
        function look(fb) {
            if (looking && looking === fb && !document.hidden) return;
            clearTimeout(timer); looking = null;
            if (!fb || fb.adminUnread !== true || document.hidden || !read.getClientRects().length) return;
            looking = fb;
            timer = setTimeout(async () => {
                looking = null;
                if (current() !== fb || document.hidden || !read.getClientRects().length) return;
                try {
                    await (await service()).markSeen(fb.id);
                    if (fb.adminUnread === true) { fb.adminUnread = false; seen(); drawList(); }
                } catch (error) { say(why(error)); }       // it stays new; opening it again tries again
            }, LOOKED_MS);
        }
        document.addEventListener('visibilitychange', () => look(current()));
        function say(message) { trouble = message; const line = read.querySelector('.admin-status'); if (line) line.textContent = message; }
        // Runs one request for a note, its buttons asleep. What went wrong is said on the note itself.
        async function send(fb, request) {
            trouble = '';
            for (const el of read.querySelectorAll('button:not(.inbox-back), textarea')) el.disabled = true;
            try { await request(await service()); } catch (error) { trouble = why(error); }
            if (current() === fb || !notes.items.includes(fb)) draw(); else drawList();
        }
        function drawNote() {
            const fb = current();
            box.classList.toggle('is-reading', covering);
            read.replaceChildren();
            look(fb);
            if (!fb) return;
            read.setAttribute('aria-label', who(fb));
            const head = node('header', 'inbox-head'), back = button('', leave), name = node('div', 'inbox-who'), body = node('div', 'inbox-talk'), foot = node('div', 'inbox-foot');
            const done = button('', () => send(fb, async store => { await store.setResolved(fb.id, fb.resolved !== true); fb.resolved = fb.resolved !== true; })), bin = button('', () => remove(fb));
            back.className = 'admin-quiet inbox-back'; back.append(icon('back')); back.setAttribute('aria-label', c().back);
            name.append(node('h2', '', who(fb)), node('p', '', about(fb)));
            done.className = 'admin-quiet inbox-done'; done.setAttribute('aria-pressed', String(fb.resolved === true)); done.append(icon('check'), fb.resolved === true ? c().marked : c().mark);
            bin.className = 'admin-quiet is-danger'; bin.append(icon('bin')); bin.setAttribute('aria-label', c().remove); bin.title = c().remove;
            head.append(back, face(fb), name, done, bin);
            body.append(node('p', 'inbox-says', fb.text || ''), node('p', 'inbox-at', fullTime(fb.at)));
            const has = !!(fb.reply && fb.reply.text), writing = !has || editing || drafts.has(fb.id);
            if (has && !writing) {
                const at = node('p', 'inbox-at is-mine', [c().yours, fullTime(fb.reply.at)].filter(Boolean).join(' · ') + ' '), edit = button(c().edit, () => { editing = true; drawNote(); read.querySelector('textarea').focus(); });
                edit.className = 'inbox-edit';
                at.append(edit);
                body.append(node('p', 'inbox-says is-mine', fb.reply.text), at);
            }
            const line = node('p', 'admin-status', trouble);
            line.setAttribute('role', 'status');
            foot.append(line);
            if (writing) foot.append(writer(fb, has));
            read.append(head, body, foot);
        }
        function writer(fb, has) {
            const form = node('form', 'inbox-write'), input = node('textarea'), row = node('div'), go = button(has ? c().update : c().send, () => {}, 'primary');
            const kept = has ? fb.reply.text : '';
            input.rows = 2; input.maxLength = 2000; input.value = drafts.get(fb.id) ?? kept;
            input.placeholder = c().write.replace('{who}', who(fb)); input.setAttribute('aria-label', input.placeholder);
            const ready = () => { go.disabled = !input.value.trim() || input.value.trim() === kept; };
            input.addEventListener('input', () => { if (input.value.trim() === kept) drafts.delete(fb.id); else drafts.set(fb.id, input.value); ready(); });
            ready();
            go.type = 'submit';
            row.append(node('span', '', fb.anon ? c().silent : has ? c().replaces : c().tells));
            if (has) row.append(button(c().cancel, () => { drafts.delete(fb.id); editing = false; trouble = ''; drawNote(); }));
            row.append(go);
            form.append(input, row);
            form.addEventListener('submit', event => {
                event.preventDefault();
                const text = input.value.trim();
                send(fb, async store => {
                    fb.replyVersion = await store.reply(fb.id, text, fb.replyVersion || 0);
                    const at = new Date();
                    fb.reply = { text, at: { toDate: () => at } };
                    drafts.delete(fb.id); editing = false;
                });
            });
            return form;
        }
        async function remove(fb) {
            if (!await confirm({ title: c().removeAsk, text: c().removeText, yes: c().remove, no: c().cancel, look: 'danger' })) return;
            await send(fb, async store => {
                await store.remove(fb.id);
                drafts.delete(fb.id);
                if (fb.adminUnread === true) seen();
                const place = shown.indexOf(fb);
                notes.items = notes.items.filter(other => other !== fb); shown = shown.filter(other => other !== fb);
                chosen = covering ? null : shown[Math.min(place, shown.length - 1)] || null; editing = false;
            });
            if (covering && !notes.items.includes(fb)) leave();
        }
        wide.addEventListener('change', draw);
        window.addEventListener('beforeunload', event => { if (drafts.size) event.preventDefault(); });

        return {
            get open() { return covering; },
            get dirty() { return false; },               // an unsent reply is kept
            async mayClose() { return true; },
            close() {
                if (!covering) return;
                const id = chosen && chosen.id;
                covering = false; chosen = null; editing = false; trouble = '';
                draw();
                notes.list.querySelector(`[data-feedback-id="${CSS.escape(id || '')}"]`)?.focus({ preventScroll: true });
            },
            show() { if (!notes.loaded && !notes.busy) { drawFilters(); notes.load(); } else look(current()); },
            refresh() { if (notes.loaded || notes.busy) notes.load(); },
            relabel() { drawFilters(); notes.paint(); }
        };
    }
    window.GameBoxAdminFeedback = { create };
})();
