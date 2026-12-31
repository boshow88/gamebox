/* A player's own feedback: writing a note (also from a game, js/site-footer.js), their notes with the replies, and the dot for unread replies. For an
   administrator also the dot on Admin in the menu: the inbox itself is in the panel
   (js/admin/feedback.js), which draws a note with note() below. See docs/site/feedback.md. */
(function () {
    'use strict';
    var MOST = 20;      // a watched list is never longer: that many means "at least"
    var KINDS = ['idea', 'bug', 'other'];
    var COPY = {
        zh: {
            mine: '我的意見', loading: '正在讀取…', empty: '目前沒有意見紀錄。',
            all: '全部紀錄', unread: '未讀回覆', expand: '顯示全文', collapse: '收合', noUnread: '目前沒有未讀回覆。', more: '載入更多', refresh: '重新整理',
            pending: '待處理', resolved: '已處理', reply: '管理員回覆', noReply: '尚未回覆', read: '查看回覆',
            idea: '建議', bug: '問題回報', other: '其他',
            error: '操作失敗，請稍後再試。', changed: '回覆已更新，請重新整理後再操作。',
            noticeError: '回覆通知暫時無法讀取，可開啟「我的意見」重新整理。',
            notice: function (count) { return '你有 ' + count + ' 則未讀回覆'; },
            submissions: function (count) { return '有 ' + count + ' 則新意見'; },
            write: '意見箱', hint: '回報問題、建議或想法。',
            accountHint: '送出後可在「我的意見」查看紀錄與管理員回覆。',
            guestHint: '若要追蹤意見與接收回覆，請先以 Google 帳號登入再送出。',
            kind: '類型', game: '遊戲', any: '不指定', placeholder: '寫下你的意見…',
            send: '送出', cancel: '取消', thanks: '收到了，謝謝！', sendError: '送出失敗，請稍後再試。',
        },
        en: {
            mine: 'My feedback', loading: 'Loading…', empty: 'No feedback yet.',
            all: 'All feedback', unread: 'Unread replies', expand: 'Show more', collapse: 'Show less', noUnread: 'No unread replies.', more: 'Load more', refresh: 'Refresh',
            pending: 'Pending', resolved: 'Handled', reply: 'Admin reply', noReply: 'No reply yet', read: 'View reply',
            idea: 'Idea', bug: 'Bug', other: 'Other',
            error: 'Could not complete the request. Please try again.', changed: 'The reply has changed. Refresh before continuing.',
            noticeError: 'Reply notifications are unavailable. Open My feedback to refresh.',
            notice: function (count) { return 'You have ' + count + ' unread ' + (count === '1' ? 'reply' : 'replies'); },
            submissions: function (count) { return count + ' new ' + (count === '1' ? 'note' : 'notes'); },
            write: 'Feedback box', hint: 'Report an issue, suggestion, or idea.',
            accountHint: 'Your feedback and admin replies will appear in My feedback.',
            guestHint: 'Sign in with Google before sending to keep track of feedback and receive replies.',
            kind: 'Type', game: 'Game', any: 'Not specified', placeholder: 'Type your feedback…',
            send: 'Send', cancel: 'Cancel', thanks: 'Thanks — got it!', sendError: 'Couldn\u2019t send — please try again later.',
        },
    };
    function node(tag, className, text) {
        var el = document.createElement(tag); if (className) el.className = className;
        if (text != null) el.textContent = text; return el;
    }
    function button(label, handler, className) {
        var el = node('button', className || 'feedback-action', label); el.type = 'button';
        el.addEventListener('click', handler); return el;
    }
    // Short and in the page's language: "10月31日 14:05" / "Oct 31, 14:05" (the year only when it
    // isn't this one). toLocaleString() alone wraps awkwardly on phones.
    function when(at, lang) {
        try {
            if (!at || !at.toDate) return '';
            var d = at.toDate(), opts = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false };
            if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
            return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-Hant' : 'en', opts).format(d);
        } catch (_) { return ''; }
    }
    // One note as a card: a header line with its state, kind, game and time, then the text.
    function note(fb, options) {
        var c = COPY[options.lang], card = node('article', 'fb-item'), text = node('div', 'fb-text is-clamped', fb.text || '');
        var meta = node('header', 'fb-meta fb-head'), tags = node('span', 'fb-tags');
        card.dataset.feedbackId = fb.id;
        card.classList.toggle('is-resolved', fb.resolved === true);
        tags.append(node('span', 'fb-tag fb-state', fb.resolved ? c.resolved : c.pending));
        if (KINDS.indexOf(fb.kind) !== -1) tags.append(node('span', 'fb-tag', c[fb.kind]));
        if (fb.game) tags.append(node('span', 'fb-tag', options.gameName(fb.game)));
        meta.append(tags, node('time', 'fb-date', when(fb.at, options.lang)));
        card.append(meta, text);
        return { card: card, meta: meta, text: text };
    }
    // Long notes start at a few lines; only those that actually overflow get a toggle. Call it
    // with the cards in the page, where they have a height.
    function fit(root, lang) {
        var c = COPY[lang];
        requestAnimationFrame(function () {
            root.querySelectorAll('.fb-text.is-clamped:not([data-fitted])').forEach(function (el) {
                if (!el.clientHeight) return;
                el.dataset.fitted = 'true';
                if (el.scrollHeight <= el.clientHeight + 1) { el.classList.remove('is-clamped'); return; }
                var toggle = button(c.expand, function () {
                    var open = !el.classList.toggle('is-clamped');
                    toggle.textContent = open ? c.collapse : c.expand; toggle.setAttribute('aria-expanded', String(open));
                }, 'fb-more');
                toggle.setAttribute('aria-expanded', 'false'); el.after(toggle);
            });
        });
    }

    // The form of a new note, for the homepage's dialog (compose below) and a game's (js/site-footer.js).
    // options: lang, member (has an account to follow the note with), games ([id, name] each), game (the
    // one chosen already), whenNet(fn), toast(text), failed(text) if not a toast too. Returns { title, parts, cancel, send, written(),
    // submit(button, isOpen, close) }.
    function form(options) {
        var c = COPY[options.lang];
        // One choice that helps sorting the notes; both may stay open.
        function choice(label, entries) {
            var field = node('label', 'feedback-field'), select = node('select', 'feedback-select gb-select');
            [['', c.any]].concat(entries).forEach(function (entry) { var o = node('option', '', entry[1]); o.value = entry[0]; select.append(o); });
            field.append(node('span', '', label), select);
            return { field: field, select: select };
        }
        var kind = choice(c.kind, KINDS.map(function (k) { return [k, c[k]]; })), game = choice(c.game, options.games);
        var row = node('div', 'feedback-row'), input = node('textarea', 'feedback-input');
        if (options.game) game.select.value = options.game;
        row.append(kind.field, game.field);
        input.maxLength = 2000; input.rows = 4; input.placeholder = c.placeholder; input.setAttribute('aria-label', c.placeholder);
        function text() { return (input.value || '').trim(); }
        function submit(send, isOpen, close) {
            var note = text();
            if (!note) { input.focus(); return; }
            function failed() { send.disabled = false; if (isOpen()) (options.failed || options.toast)(c.sendError); }
            send.disabled = true;
            options.whenNet(function (N) {
                if (!N || !N.ok || !N.feedback) { failed(); return; }
                // Feedback needs a signed-in user; fall back to a silent guest sign-in
                // so visitors who never logged in can still send.
                var ready = (N.currentUser && N.currentUser()) ? Promise.resolve() : Promise.resolve(N.signInGuest && N.signInGuest());
                ready.then(function () { if (isOpen()) return N.feedback({ text: note, lang: options.lang, kind: kind.select.value || null, game: game.select.value || null }); })
                    .then(function () { if (isOpen()) { options.toast(c.thanks); close(); } })
                    .catch(failed);
            });
        }
        return { title: c.write, parts: [node('p', 'feedback-hint', c.hint + ' ' + (options.member ? c.accountHint : c.guestHint)), row, input],
            cancel: c.cancel, send: c.send, written: function () { return !!text(); }, submit: submit };
    }

    var reducedMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    function create(options) {
        var user = null, epoch = 0, modal = null, isAdmin = false;
        var mine = document.getElementById('drawer-feedback-mine'), notice = document.getElementById('feedback-notification');
        var panel = document.getElementById('drawer-analytics-admin'), panelHref = panel && panel.getAttribute('href');
        var errorNode = document.getElementById('feedback-notification-error');
        var hub = options.notifications, indicator = window.GameBoxNotifications.indicator;
        function lang() { return options.getLocale() === 'zh' ? 'zh' : 'en'; }
        function copy() { return COPY[lang()]; }
        function service() { return window.ArcadeNet && window.ArcadeNet.feedbackBox; }
        function signed() { return user && !user.anon; }
        function many(state) { return String(state.count) + (state.atLeast ? '+' : ''); }

        // A bounded list kept up to date while the page is in front, as one branch of the menu's dot.
        // `wanted` says whether this account has it at all; what it knew stays through a failure.
        function watched(id, wanted, subscribe, paint) {
            var self = { items: [], failed: false }, source = null, stop = null, turn = 0;
            function publish() { if (source) source.publish(self.items.length, { atLeast: self.items.length === MOST }); paint(); }
            self.watch = function () {
                var mineTurn = ++turn, box = service();
                if (stop) stop(); stop = null;
                if (!wanted() || document.hidden || !box) return;
                function answer(items, failed) { if (mineTurn !== turn) return; if (items) self.items = items; self.failed = failed; publish(); }
                try { stop = subscribe(box, function (items) { answer(items, false); }, function () { answer(null, true); }); }
                catch (_) { answer(null, true); }
            };
            // For another account, or another role of this one.
            self.restart = function () {
                if (source) source.dispose(); source = null;
                self.items = []; self.failed = false;
                if (wanted()) source = hub.source(id, 'menu');
                publish(); self.watch();
            };
            return self;
        }
        var replies = watched('feedback', signed, function (box, next, error) { return box.watchUnread(next, error); }, paintReplies);
        var inbox = watched('feedback-admin', function () { return signed() && isAdmin; }, function (box, next, error) { return box.watchAdminUnread(next, error); }, paintInbox);
        hub.bind(mine, 'feedback', function (state) { return copy().mine + (state.unread ? ' · ' + copy().notice(many(state)) : ''); });
        hub.bind(panel, 'feedback-admin', function (state) { return panel.textContent + (state.unread ? ' · ' + copy().submissions(many(state)) : ''); });
        function paintReplies() {
            var c = copy(), count = replies.items.length;
            if (mine) { mine.hidden = !signed(); mine.textContent = c.mine; }
            if (notice) { notice.hidden = !signed() || !count; notice.textContent = c.notice(many({ count: count, atLeast: count === MOST })); }
            if (errorNode) { errorNode.hidden = !signed() || !replies.failed; errorNode.textContent = c.noticeError; }
            hub.refresh();
        }
        // The dot leads to what it is about.
        function paintInbox() { if (panel) panel.setAttribute('href', panelHref + (inbox.items.length ? '#feedback' : '')); hub.refresh(); }

        var composer = null;    // the dialog being written in
        function compose() {
            var account = options.account();
            var writing = form({ lang: lang(), member: !!account && !account.anon, games: options.games.map(function (g) { return [g.id, options.gameName(g.id)]; }), whenNet: options.whenNet, toast: options.toast });
            var card = options.confirmCard([node('p', 'wip-gate-msg', writing.title)].concat(writing.parts), writing.cancel, writing.send);
            card.card.classList.add('form-card');
            card.card.setAttribute('aria-label', writing.title);
            var dialog = composer = options.openDialog(card.card);
            dialog.ov.dataset.feedbackComposer = 'true';
            card.stay.addEventListener('click', dialog.close);
            card.go.addEventListener('click', function () { writing.submit(card.go, function () { return dialog.ov.isConnected; }, dialog.close); });
        }

        function close(how) { if (modal) modal.close(how); modal = null; }
        function show(unreadOnly) {
            close();
            if (!signed() || !service()) return;
            var c = copy(), version = epoch, box = service(), m = options.openModal(c.mine, { tall: true }); modal = m;
            m.body.classList.add('feedback-inbox');
            var toolbar = node('div', 'feedback-toolbar'), list = node('div', 'feedback-list');
            var status = node('p', 'feedback-status'); status.setAttribute('role', 'status');
            var moreButton = button(c.more, function () { load(true); });
            var cursor = null, more = false, loading = false, request = 0, items = [], onlyUnread = !!unreadOnly;
            function current() { return m.ov.isConnected && epoch === version; }
            // Loading is announced to assistive tech but not shown as a line that pushes the list down.
            function setStatus(text, quiet) { status.textContent = text; status.classList.toggle('is-quiet', !!quiet); }
            function fail() { if (current()) setStatus(c.error); }
            // Tabs are built once; switching only moves aria-pressed and reloads the list.
            // The toolbar is attached first because notification bindings drop detached nodes.
            m.body.append(toolbar, status, list, moreButton);
            var tabs = [[false, c.all], [true, c.unread]].map(function (entry) {
                var tab = button(entry[1], function () {
                    if (onlyUnread === entry[0]) return;
                    onlyUnread = entry[0]; syncTabs(); load(false, true);
                });
                toolbar.append(tab);
                return [entry[0], tab];
            });
            tabs[1][1].classList.add('feedback-unread-tab');
            hub.bind(tabs[1][1], 'feedback', function (state) { return c.unread + (state.unread ? ' · ' + c.notice(many(state)) : ''); });
            function syncTabs() { tabs.forEach(function (pair) { pair[1].setAttribute('aria-pressed', String(onlyUnread === pair[0])); }); }
            toolbar.append(button(c.refresh, function () { load(false); }));
            syncTabs();
            function answer(fb) {
                var details = node('details', 'feedback-reply'), summary = node('summary'), body = node('div', 'fb-reply-body'), saving = false;
                function paint() { summary.textContent = c.read + (fb.unread ? ' · ' + c.unread : ''); indicator(summary, fb.unread, summary.textContent); }
                paint();
                body.append(node('div', 'fb-text', fb.reply.text), node('p', 'fb-meta', c.reply + ' · ' + when(fb.reply.at, lang())));
                details.append(summary, body);
                details.addEventListener('toggle', function () {
                    if (!current() || !details.open || !fb.unread || saving) return;
                    saving = true;
                    Promise.resolve().then(function () { return box.markRead(fb.id, fb.replyVersion); }).then(function (saved) {
                        if (!current()) return;
                        if (saved) { fb.unread = false; paint(); } else setStatus(c.changed);
                    }).catch(fail).finally(function () { saving = false; });
                });
                return details;
            }
            function render(fresh) {
                list.classList.remove('is-loading'); list.removeAttribute('aria-busy');
                list.replaceChildren.apply(list, items.map(function (fb) {
                    var drawn = note(fb, { lang: lang(), gameName: options.gameName });
                    if (fb.reply && fb.reply.text) drawn.card.append(answer(fb)); else drawn.meta.append(node('span', 'fb-date', c.noReply));
                    return drawn.card;
                }));
                if (!items.length) list.append(node('p', 'records-empty', onlyUnread ? c.noUnread : c.empty));
                moreButton.hidden = !more; moreButton.disabled = loading;
                if (fresh && list.animate && !(reducedMotion && reducedMotion.matches)) list.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
                fit(list, lang());
            }
            // The previous list stays in place (dimmed only if loading is slow) until the
            // new page arrives, inside a fixed-height dialog, so nothing jumps.
            function load(append, fromTop) {
                var mineRequest = ++request;
                loading = true; setStatus(c.loading, true); moreButton.disabled = true;
                if (!append) {
                    list.classList.add('is-loading'); list.setAttribute('aria-busy', 'true');
                    if (!list.childElementCount) list.append(node('p', 'records-empty', c.loading));
                }
                if (onlyUnread && replies.failed) replies.watch();      // an explicit refresh also retries the dot; no polling
                Promise.resolve().then(function () { return onlyUnread ? box.listUnread() : box.listMine(append ? cursor : null); }).then(function (page) {
                    if (!current() || mineRequest !== request) return;
                    items = append ? items.concat(page.items) : page.items;
                    cursor = page.cursor; more = page.more; loading = false; setStatus('');
                    var scroll = m.body.scrollTop; render(!append);
                    m.body.scrollTop = fromTop ? 0 : scroll;
                }).catch(function () {
                    if (!current() || mineRequest !== request) return;
                    loading = false; list.classList.remove('is-loading'); list.removeAttribute('aria-busy'); moreButton.disabled = false; fail();
                });
            }
            load(false);
        }
        if (mine) mine.addEventListener('click', function () { show(false); });
        if (notice) notice.addEventListener('click', function () { show(true); });
        document.addEventListener('visibilitychange', function () { replies.watch(); inbox.watch(); });
        return {
            compose: compose,
            setUser: function (next) {
                if ((next && next.uid) === (user && user.uid) && !!(next && next.anon) === !!(user && user.anon)) { user = next; return; }
                if ((signed() || next && !next.anon) && composer) composer.close({ immediate: true });
                epoch++; close({ immediate: true }); user = next; isAdmin = false;
                replies.restart(); inbox.restart();
            },
            setAdmin: function (next, uid) {
                if (!signed() || user.uid !== uid || isAdmin === !!next) return;
                isAdmin = !!next; inbox.restart();
            },
            refreshLocale: function () { paintReplies(); paintInbox(); close(); },
        };
    }
    window.GameBoxFeedback = { create: create, form: form };
})();
