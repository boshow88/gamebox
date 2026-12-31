/* Announcements in the admin panel: the list as players see it, and the editor, with the players' own
   list beside it (js/announcement-bell.js) showing the post as it is being written. See docs/site/announcements.md. */
(function () {
    'use strict';
    const { node, button, choices, confirm, pager } = window.GameBoxAdmin, bell = window.GameBoxBell, model = window.GameBoxStatsModel;
    const MOST_PAGES = 8;        // in one post (firestore.rules)
    const LISTED = 5;            // posts in the preview, as many as the bell shows first
    const PLACES = ['recap', 'achievements'];       // among a post's pages, besides the games (js/announcement-bell.js)
    const LANGS = ['zh', 'en'];
    const COPY = {
        zh: { create: '新增公告', empty: '目前沒有公告。', loading: '正在讀取…', more: '載入更多', published: '已發布', draft: '草稿', edited: '{d} 編輯',
            back: '公告管理', editTitle: '編輯公告', newTitle: '新增公告', zh: '中文', en: '英文', title: '標題', body: '內文',
            pages: '相關遊戲或頁面', add: '＋ 加入', takeOut: '拿掉{n}', full: '最多 8 個。', recap: '年度回顧', achievements: '成就',
            time: '發布時間', timeHint: '留空就用發布當下的時間。', important: '重要公告', importantHint: '標題右邊會有圖示：只選一款遊戲時是那款的，其他是 GameBox 的。',
            write: '編輯', preview: '預覽', live: '即時預覽', list: '公告', titleHint: '標題', bodyHint: '寫下公告內容…', again: '發布修改後，所有人的鈴鐺會再亮一次。',
            publish: '發布公告', update: '儲存並發布', saveDraft: '儲存草稿', cancel: '取消', withdraw: '下架為草稿', remove: '刪除草稿',
            incomplete: '至少填好一種語言；每種語言的標題和內文要一起填。', future: '發布時間不能晚於現在。',
            discard: '要放棄修改嗎？', discardText: '剛才改的內容不會保留。', discardYes: '放棄修改', keep: '繼續編輯',
            withdrawAsk: '要下架這則公告嗎？', withdrawText: '玩家會看不到它，內容會留在草稿。', removeAsk: '要刪除這則草稿嗎？', removeText: '刪掉就找不回來了。',
            savedPublished: '公告已發布。', savedDraft: '草稿已儲存。', withdrawn: '公告已下架。', removed: '草稿已刪除。',
            changed: '這則公告剛才在別的地方改過，請重新整理後再改。', limit: '已發布的公告達到上限，請先下架較舊的。', error: '沒有成功，請稍後再試。' },
        en: { create: 'New announcement', empty: 'No announcements yet.', loading: 'Loading…', more: 'Load more', published: 'Published', draft: 'Draft', edited: 'edited {d}',
            back: 'Announcements', editTitle: 'Edit announcement', newTitle: 'New announcement', zh: 'Chinese', en: 'English', title: 'Title', body: 'Text',
            pages: 'Related games or pages', add: '+ Add', takeOut: 'Remove {n}', full: '8 at most.', recap: 'Year recap', achievements: 'Achievements',
            time: 'Publish time', timeHint: 'Leave it blank to use the time of publishing.', important: 'Important', importantHint: 'Shows an icon at the right of the title: the game’s when one game is chosen, otherwise GameBox’s.',
            write: 'Edit', preview: 'Preview', live: 'Live preview', list: 'Announcements', titleHint: 'Title', bodyHint: 'Write the announcement…', again: 'Changing a published post lights everyone’s bell again.',
            publish: 'Publish', update: 'Save and publish', saveDraft: 'Save draft', cancel: 'Cancel', withdraw: 'Withdraw to draft', remove: 'Delete draft',
            incomplete: 'Complete at least one language; each language needs both its title and its text.', future: 'The publish time can’t be in the future.',
            discard: 'Discard your changes?', discardText: 'What you just changed will not be kept.', discardYes: 'Discard', keep: 'Keep editing',
            withdrawAsk: 'Withdraw this post?', withdrawText: 'Players will no longer see it. Its text stays as a draft.', removeAsk: 'Delete this draft?', removeText: 'It can’t be brought back.',
            savedPublished: 'Published.', savedDraft: 'Draft saved.', withdrawn: 'Withdrawn.', removed: 'Draft deleted.',
            changed: 'This post was changed somewhere else. Refresh before editing it.', limit: 'The limit of published posts was reached. Withdraw an older one first.', error: 'That didn’t work. Please try again.' }
    };
    const dateOf = at => (at && at.toDate ? at.toDate() : at ? new Date(at) : null);
    const pad = n => String(n).padStart(2, '0');
    const inputTime = d => (d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` : '');

    /* root: where it is drawn. service(): the publishing module, once connected. lang(): 'zh' or 'en'.
       explain(error): the panel's words for a failed connection, or null. opened(): the editor opened;
       leave(): it wants to close. The panel answers with close(), so its buttons and the browser's
       Back take the same way out. */
    function create({ root, service, lang, explain, opened, leave }) {
        const c = () => COPY[lang()], day = d => d.toLocaleDateString(lang() === 'zh' ? 'zh-TW' : 'en-US', { ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }), month: lang() === 'zh' ? 'long' : 'short', day: 'numeric' });
        const why = error => ({ 'announcements/changed': c().changed, 'announcements/limit': c().limit }[error && error.message] || explain(error) || c().error);
        const posts = pager({ read: async cursor => (await service()).list(cursor), draw, words: c, explain: why });
        let editor = null;       // { item, saved, view, ... } while a post is open

        // ---------- the list ----------
        const board = node('div', 'post-board'), create = button('', () => open(null), 'primary');
        create.classList.add('post-new');
        board.append(create, posts.status, posts.list, posts.more);
        root.append(board);
        function draw(items) {
            create.textContent = c().create;
            posts.list.replaceChildren(...items.map(item => {
                const row = button('', () => open(item)), meta = node('span', 'post-meta'), at = dateOf(item.published ? item.publishedAt : item.updatedAt);
                row.className = 'post-row'; row.dataset.announcementId = item.id;
                meta.append(node('span', 'post-state' + (item.published ? '' : ' is-draft'), item.published ? c().published : c().draft));
                if (at) meta.append(' · ' + (item.published ? day(at) : c().edited.replace('{d}', day(at))));
                row.append(node('span', 'post-title', bell.localized(item.title, lang())), meta);
                if (item.important) row.append(bell.mark(item, lang()));
                return row;
            }));
            if (!items.length) posts.list.append(node('p', 'state', c().empty));
        }

        // ---------- the editor ----------
        const EMPTY = { title: { zh: '', en: '' }, body: { zh: '', en: '' }, games: [], time: '', important: false };
        // What the form holds, for a post as it was read. Older posts name one game, or the launcher's id for it.
        function valuesOf(item) {
            if (!item) return EMPTY;
            const text = field => Object.fromEntries(LANGS.map(l => [l, (item[field] && item[field][l]) || '']));
            const games = (Array.isArray(item.games) ? item.games : item.game ? [item.game] : []).map(model.pageOf);
            return { title: text('title'), body: text('body'), games: order(games), time: inputTime(dateOf(item.publishedAt)), important: !!item.important };
        }
        const PAGES = [...PLACES, ...model.GAMES.map(game => game.id)];
        const order = games => PAGES.filter(id => games.includes(id));
        const pageName = id => (PLACES.includes(id) ? c()[id] : model.gameName(id, lang() === 'zh'));
        const dirty = () => !!editor && JSON.stringify(editor.values()) !== JSON.stringify(editor.saved);

        function open(item) {
            editor = { item, saved: valuesOf(item), showing: lang(), turn: 'write' };
            build(editor.saved);
            board.hidden = true;
            opened();
            editor.view.querySelector('input').focus({ preventScroll: true });
        }
        // Drawn again in another language, it keeps what is written.
        function build(values) {
            const { item } = editor, live = !!(item && item.published), words = c();
            const view = node('form', 'post-editor'), form = node('div', 'post-form');
            view.append(bar(), turns(), form);
            const text = Object.fromEntries(LANGS.map(l => [l, writing(l)])), pages = pagePicker();
            const time = node('input', 'post-input'), when = node('label', 'post-field'), important = node('input'), flag = node('label', 'post-flag'), says = node('span');
            time.type = 'datetime-local'; time.name = 'time'; time.value = values.time;
            when.append(node('span', 'post-label', words.time), time, node('span', 'post-hint', words.timeHint));
            important.type = 'checkbox'; important.name = 'important'; important.checked = values.important;
            says.append(node('b', '', words.important), node('span', 'post-hint', words.importantHint));
            flag.append(says, important);
            form.append(pages.el, when, flag);
            if (item) {
                const away = live ? button(words.withdraw, withdraw) : button(words.remove, remove, 'danger');
                away.classList.add('post-away');
                form.append(away);
            }
            const preview = livePreview();
            view.append(preview.el);
            if (editor.view) editor.view.replaceWith(view); else root.append(view);

            Object.assign(editor, { view, say, busy, turnTo, values: () => ({
                title: { zh: text.zh.title.value, en: text.en.title.value }, body: { zh: text.zh.body.value, en: text.en.body.value },
                games: order(pages.chosen()), time: time.value, important: important.checked }) });
            view.addEventListener('submit', event => event.preventDefault());      // Enter in a title publishes nothing
            view.addEventListener('input', changed);
            changed();

            // What is always in reach: the way back, what the post is, and what to do with it.
            function bar() {
                const head = node('div', 'post-head'), back = button(words.back, leave), actions = node('div', 'post-actions'), note = node('p', 'admin-status');
                back.classList.add('post-back'); note.setAttribute('role', 'status');
                head.append(back, node('h2', '', item ? words.editTitle : words.newTitle));
                if (item) head.append(node('span', 'post-state' + (live ? '' : ' is-draft'), live ? words.published : words.draft));
                actions.append(button(words.cancel, leave));
                if (!live) actions.append(button(words.saveDraft, () => save(false, words.savedDraft)));
                actions.append(button(live ? words.update : words.publish, () => save(true, words.savedPublished), 'primary'));
                head.append(note, actions);
                return head;
            }
            // Where there is no room for both, writing and the preview take turns.
            function turns() {
                const turn = choices(['write', 'preview'], turnTo);
                turn.el.classList.add('post-turns');
                editor.paintTurn = () => turn.paint(editor.turn, words);
                return turn.el;
            }
            function turnTo(name) { editor.turn = view.dataset.turn = name; editor.paintTurn(); }
            turnTo(editor.turn);
            function writing(l) {
                const part = node('fieldset', 'post-lang'), title = node('input'), body = node('textarea');
                title.type = 'text'; title.maxLength = 120; title.name = 'title-' + l; title.value = values.title[l]; title.placeholder = COPY[l].titleHint;
                body.rows = 3; body.maxLength = 6000; body.name = 'body-' + l; body.value = values.body[l]; body.placeholder = COPY[l].bodyHint;
                title.lang = body.lang = l === 'zh' ? 'zh-Hant' : 'en';
                title.setAttribute('aria-label', words.title); body.setAttribute('aria-label', words.body);
                part.append(node('legend', '', words[l]), title, body);
                // The preview follows the language being written.
                part.addEventListener('focusin', () => { if (editor.showing !== l) { editor.showing = l; preview.draw(); } });
                form.append(part);
                return { title, body };
            }
            function pagePicker() {
                const el = node('fieldset', 'post-pages'), row = node('div', 'post-chips'), add = node('select', 'post-add'), full = node('span', 'post-hint', words.full);
                let chosen = values.games;
                add.name = 'add'; add.setAttribute('aria-label', words.pages);
                el.append(node('legend', '', words.pages), row);
                function draw() {
                    const rest = [...PLACES, ...PAGES.slice(PLACES.length).sort((a, b) => pageName(a).localeCompare(pageName(b)))].filter(id => !chosen.includes(id));
                    add.replaceChildren(new Option(words.add, ''), ...rest.map(id => new Option(pageName(id), id)));
                    row.replaceChildren(...order(chosen).map(id => {
                        const chip = button(pageName(id), () => { chosen = chosen.filter(other => other !== id); draw(); changed(); add.focus(); });
                        chip.className = 'post-chip'; chip.dataset.page = id; chip.setAttribute('aria-label', words.takeOut.replace('{n}', lang() === 'zh' ? `「${pageName(id)}」` : pageName(id)));
                        return chip;
                    }), chosen.length < MOST_PAGES ? add : full);
                }
                add.addEventListener('change', () => { if (!add.value) return; chosen = [...chosen, add.value]; draw(); changed(); add.focus(); });
                draw();
                return { el, chosen: () => chosen };
            }
            // The list behind the bell, with this post in its place among the others already loaded.
            function livePreview() {
                const el = node('aside', 'post-preview'), top = node('div', 'post-preview-head'), langs = choices(LANGS, l => { editor.showing = l; draw(); });
                const news = node('div', 'news post-news'), head = node('div', 'news-head'), name = node('h2'), list = node('div', 'news-list'), unfolded = new Set();
                top.append(node('h3', '', words.live), langs.el);
                head.append(name); news.append(head, list); el.append(top, news);
                function draw() {
                    const l = editor.showing, now = editor.values(), empty = !now.title.zh && !now.title.en;
                    const post = { ...now, title: empty ? { [l]: COPY[l].titleHint } : now.title, publishedAt: (now.time ? new Date(now.time) : new Date()).toISOString() };
                    const others = posts.items.filter(other => other.published && !(item && other.id === item.id)).map(other => ({ ...other, publishedAt: dateOf(other.publishedAt).toISOString() }));
                    const rows = [post, ...others].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, LISTED);
                    if (!rows.includes(post)) rows[LISTED - 1] = post;
                    langs.paint(l, { zh: '中文', en: 'English' });
                    name.textContent = COPY[l].list;
                    list.replaceChildren(...rows.map(row => {
                        const box = bell.draw(row, { lang: l, fresh: row === post }), head = box.querySelector('summary');
                        box.open = row === post || unfolded.has(row.id);
                        for (const link of box.querySelectorAll('a')) link.removeAttribute('href');      // a picture of it: its buttons lead nowhere
                        if (row !== post) box.addEventListener('toggle', () => { if (box.open) unfolded.add(row.id); else unfolded.delete(row.id); });
                        else { box.classList.add('is-this'); box.classList.toggle('is-empty', empty); head.tabIndex = -1; head.addEventListener('click', event => event.preventDefault()); }
                        return box;
                    }));
                }
                return { el, draw };
            }
            function say(message) { view.querySelector('.admin-status').textContent = message; }
            function busy(on) { for (const el of view.elements) el.disabled = on; if (!on) changed(); }
            function changed() {
                // Publishing the same thing again would only light everyone's bell.
                view.querySelector('.post-actions .is-primary').disabled = live && !dirty();
                say(live && dirty() ? words.again : '');
                preview.draw();
            }
        }
        // Runs one request of the open post, with its form asleep; a post left meanwhile gets no answer.
        async function send(request, done) {
            const mine = editor;
            mine.busy(true);
            try {
                await request(await service());
                if (editor === mine) { mine.saved = mine.values(); mine.done = done; leave(); }
            } catch (error) {
                if (editor === mine) { mine.busy(false); mine.say(why(error)); }
            }
        }
        function save(published, done) {
            const { item, saved, values, say } = editor, now = values(), filled = LANGS.map(l => [now.title[l].trim(), now.body[l].trim()]);
            const half = filled.findIndex(([title, body]) => !title !== !body), none = filled.every(([title]) => !title);
            if (half !== -1 || none) {
                const l = LANGS[Math.max(0, half)];
                say(c().incomplete); editor.turnTo('write');
                editor.view.querySelector(`[name="${filled[Math.max(0, half)][0] ? 'body' : 'title'}-${l}"]`).focus();
                return;
            }
            if (now.time && new Date(now.time) > new Date()) { say(c().future); editor.turnTo('write'); editor.view.querySelector('[name="time"]').focus(); return; }
            // An untouched time stays exactly what it was, to the second.
            const publishedAt = now.time && now.time !== saved.time ? new Date(now.time) : now.time && item ? dateOf(item.publishedAt) : null;
            send(box => box.save(item && item.id, { title: now.title, body: now.body, games: now.games, important: now.important, publishedAt, published }, item ? item.revision : 0), done);
        }
        async function withdraw() {
            if (await confirm({ title: c().withdrawAsk, text: c().withdrawText, yes: c().withdraw, no: c().cancel })) save(false, c().withdrawn);
        }
        async function remove() {
            const { item } = editor;
            if (await confirm({ title: c().removeAsk, text: c().removeText, yes: c().remove, no: c().cancel, look: 'danger' })) send(box => box.remove(item.id, item.revision), c().removed);
        }
        // Closing the tab, a reload or a link out: the browser asks in its own words.
        window.addEventListener('beforeunload', event => { if (dirty()) event.preventDefault(); });

        return {
            get open() { return !!editor; },
            get dirty() { return dirty(); },
            show() { if (!posts.loaded && !posts.busy) { create.textContent = c().create; posts.load(); } },
            refresh() { if (posts.loaded || posts.busy) posts.load(); },
            relabel() { create.textContent = c().create; posts.paint(); if (editor) build(editor.values()); },
            // Whether the open post may be left: asks only when something would be lost.
            async mayClose() {
                return !dirty() || confirm({ title: c().discard, text: c().discardText, yes: c().discardYes, no: c().keep, look: 'danger' });
            },
            close() {
                if (!editor) return;
                const { view, item, done } = editor;
                editor = null;
                view.remove(); board.hidden = false;
                if (done) posts.load().then(() => { if (!editor && !posts.status.textContent) posts.say(done); });
                const row = item && posts.list.querySelector(`[data-announcement-id="${CSS.escape(item.id)}"]`);
                (row || create).focus({ preventScroll: true });
            }
        };
    }
    window.GameBoxAdminAnnouncements = { create };
})();
