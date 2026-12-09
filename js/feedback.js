/* Private account inbox, admin replies and bounded unread notifications. */
(function () {
    'use strict';
    var COPY = {
        zh: {
            mine: '我的意見', admin: '意見箱（管理）', loading: '正在讀取…', empty: '目前沒有意見紀錄。',
            all: '全部紀錄', unread: '未讀回覆', expand: '顯示全文', collapse: '收合', noUnread: '目前沒有未讀回覆。', more: '載入更多', refresh: '重新整理',
            replied: '已回覆',
            pending: '待處理', resolved: '已處理', reply: '管理員回覆', noReply: '尚未回覆', read: '查看回覆',
            replyPlaceholder: '輸入給玩家的回覆…', sendReply: '送出回覆', updateReply: '更新回覆', latest: '此處保留最新一則管理員回覆。',
            replySaved: '回覆已送出。', error: '操作失敗，請稍後再試。', changed: '回覆已更新，請重新整理後再操作。',
            del: '刪除', confirm: '確認刪除', guest: '訪客', anonReply: '訪客意見不會收到帳號通知。',
            noticeError: '回覆通知暫時無法讀取，可開啟「我的意見」重新整理。',
            submissions: '新投稿', noSubmissions: '目前沒有新投稿。', newSubmission: '尚未查看的投稿',
            adminNoticeError: '新投稿通知暫時無法讀取，請重新整理。',
            adminNotice: function (count) { return '有' + count + '則新投稿'; },
            notice: function (count) { return '你有 ' + count + ' 則未讀回覆'; },
        },
        en: {
            mine: 'My feedback', admin: 'Feedback inbox', loading: 'Loading…', empty: 'No feedback yet.',
            all: 'All feedback', unread: 'Unread replies', expand: 'Show more', collapse: 'Show less', noUnread: 'No unread replies.', more: 'Load more', refresh: 'Refresh',
            replied: 'Replied',
            pending: 'Pending', resolved: 'Handled', reply: 'Admin reply', noReply: 'No reply yet', read: 'View reply',
            replyPlaceholder: 'Write a reply to the player…', sendReply: 'Send reply', updateReply: 'Update reply', latest: 'Only the latest admin reply is retained here.',
            replySaved: 'Reply sent.', error: 'Could not complete the request. Please try again.', changed: 'The reply has changed. Refresh before continuing.',
            del: 'Delete', confirm: 'Confirm deletion', guest: 'Guest', anonReply: 'Guest submissions do not receive account notifications.',
            noticeError: 'Reply notifications are unavailable. Open My feedback to refresh.',
            submissions: 'New submissions', noSubmissions: 'No new submissions.', newSubmission: 'Unseen submission',
            adminNoticeError: 'New submission notifications are unavailable. Please refresh.',
            adminNotice: function (count) { return count + ' new ' + (count === '1' ? 'submission' : 'submissions'); },
            notice: function (count) { return 'You have ' + count + ' unread ' + (count === '1' ? 'reply' : 'replies'); },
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
    // Short and in the page's language: "10月31日 14:05" / "Oct 31, 14:05" (year only
    // when it isn't this year). The old toLocaleString() gave "10/31/2026, 2:05:00 PM"
    // in every language, which wrapped awkwardly on phones.
    function date(at, locale) {
        try {
            if (!at || !at.toDate) return '';
            var d = at.toDate(), opts = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false };
            if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
            return new Intl.DateTimeFormat(locale === 'zh' ? 'zh-Hant' : 'en', opts).format(d);
        } catch (_) { return ''; }
    }
    var reducedMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    function create(options) {
        function when(at) { return date(at, options.getLocale()); }
        var user = null, epoch = 0, watchEpoch = 0, stop = null, notices = [], noticeError = false, modal = null;
        var mine = document.getElementById('drawer-feedback-mine'), notice = document.getElementById('feedback-notification');
        var hub = options.notifications, source = null;
        var isAdmin = false, adminSource = null, adminStop = null, adminWatchEpoch = 0, adminNotices = [], adminError = false;
        var adminEntry = document.getElementById('drawer-feedback-admin');
        var errorNode = document.getElementById('feedback-notification-error');
        function copy() { return COPY[options.getLocale() === 'zh' ? 'zh' : 'en']; }
        function service() { return window.ArcadeNet && window.ArcadeNet.feedbackBox; }
        function signed() { return user && !user.anon; }
        var indicator = window.GameBoxNotifications.indicator;
        hub.bind(mine, 'feedback', function (state) { return copy().mine + (state.unread ? ' · ' + copy().notice(state.atLeast ? String(state.count) + '+' : String(state.count)) : ''); });
        hub.bind(adminEntry, 'feedback-admin', function (state) { return copy().admin + (state.unread ? ' · ' + copy().adminNotice(state.atLeast ? String(state.count) + '+' : String(state.count)) : ''); });
        function paintAdminNotice() {
            if (adminEntry) adminEntry.textContent = copy().admin;
            if (adminSource) adminSource.publish(adminNotices.length, { atLeast: adminNotices.length === 20 });
            hub.refresh();
            if (modal && modal.paintAdmin) modal.paintAdmin();
        }
        function watchAdmin() {
            var subscription = ++adminWatchEpoch, version = epoch;
            if (adminStop) adminStop(); adminStop = null;
            if (!signed() || !isAdmin || document.hidden || !service()) return;
            try {
                adminStop = service().watchAdminUnread(function (items) {
                    if (version !== epoch || subscription !== adminWatchEpoch || !isAdmin) return;
                    adminNotices = items; adminError = false; paintAdminNotice();
                }, function () {
                    if (version !== epoch || subscription !== adminWatchEpoch || !isAdmin) return;
                    adminError = true; paintAdminNotice();
                });
            } catch (_) { adminError = true; paintAdminNotice(); }
        }
        function paintNotice() {
            var c = copy();
            var count = notices.length === 20 ? '20+' : String(notices.length);
            if (source) source.publish(signed() ? notices.length : 0, { atLeast: notices.length === 20 });
            if (mine) { mine.hidden = !signed(); mine.textContent = c.mine; }
            hub.refresh();
            if (notice) {
                notice.hidden = !signed() || !notices.length;
                notice.textContent = c.notice(count);
            }
            if (errorNode) { errorNode.hidden = !signed() || !noticeError; errorNode.textContent = c.noticeError; }
        }
        function watch() {
            var subscription = ++watchEpoch;
            if (stop) stop(); stop = null;
            if (!signed() || document.hidden || !service()) return;
            var version = epoch;
            try {
                stop = service().watchUnread(function (items) {
                    if (version !== epoch || subscription !== watchEpoch || !signed()) return;
                    notices = items; noticeError = false; paintNotice();
                }, function () { if (version === epoch && subscription === watchEpoch) { noticeError = true; paintNotice(); } });
            } catch (_) { noticeError = true; paintNotice(); }
        }
        function close(options) { if (modal) modal.close(options); modal = null; }
        function show(admin, unreadOnly) {
            close();
            if (!signed() || !service() || admin && !isAdmin) return;
            var c = copy(), version = epoch, uid = user.uid, box = service();
            var m = options.openModal(admin ? c.admin : c.mine, { tall: true }); modal = m;
            m.body.classList.add('feedback-inbox');
            var toolbar = node('div', 'feedback-toolbar'), list = node('div', 'feedback-list');
            var status = node('p', 'feedback-status'); status.setAttribute('role', 'status');
            var moreButton = button(c.more, function () { load(true); });
            var cursor = null, more = false, loading = false, refreshSerial = 0, items = [];
            var onlyUnread = !!unreadOnly;
            var observed = new Map(), seenByListener = new Set(), observer = null;
            function current() { return m.ov.isConnected && epoch === version && signed() && user.uid === uid && (!admin || isAdmin); }
            // Loading is announced to assistive tech but not shown as a line that pushes the list down.
            function setStatus(text, quiet) { status.textContent = text; status.classList.toggle('is-quiet', !!quiet); }
            function fail(error) { if (current()) setStatus(error && error.message === 'feedback/reply-changed' ? c.changed : c.error); }
            // Long notes start at a few lines; only those that actually overflow get a toggle.
            function fitText(root) {
                requestAnimationFrame(function () {
                    if (!current()) return;
                    root.querySelectorAll('.fb-text.is-clamped:not([data-fitted])').forEach(function (el) {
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
            function stopObserving() {
                if (observer) observer.disconnect();
                observed.forEach(function (entry) { clearTimeout(entry.timer); }); observed.clear();
            }
            m.onClose = stopObserving;
            // Observe the submission text inside the scrollable modal, not the offscreen list.
            if (admin && window.IntersectionObserver) observer = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    var pending = observed.get(entry.target);
                    if (!pending) return;
                    clearTimeout(pending.timer);
                    if (entry.isIntersecting && entry.intersectionRatio > 0 && !document.hidden) {
                        pending.timer = setTimeout(function () { acknowledge(pending.fb, pending.card); }, 500);
                    }
                });
            }, { root: m.body, threshold: 0 });
            if (admin) m.refreshVisibility = function () {
                if (!current()) return;
                if (observer) observer.disconnect();
                observed.forEach(function (entry, text) {
                    clearTimeout(entry.timer);
                    if (!document.hidden && observer) observer.observe(text);
                });
            };
            function acknowledge(fb, card) {
                if (!current() || document.hidden || !card.isConnected || fb.adminUnread !== true || fb.acknowledging) return;
                fb.acknowledging = true;
                Promise.resolve().then(function () { if (current()) return box.markAdminRead(fb.id); }).then(function () {
                    if (!current()) return;
                    fb.adminUnread = false; paintSubmission(fb, card);
                }).catch(fail).finally(function () { fb.acknowledging = false; });
            }
            function paintSubmission(fb, card) {
                var meta = card.querySelector('.fb-meta');
                indicator(meta, fb.adminUnread === true, fb.adminUnread === true ? c.newSubmission + ' · ' + meta.textContent : meta.textContent);
            }
            if (admin) m.paintAdmin = function () {
                if (!current()) { stopObserving(); return; }
                // A full bounded batch may evict IDs without marking them read.
                var next = new Set(adminNotices.map(function (fb) { return fb.id; }));
                if (!adminError) items.forEach(function (fb) {
                    if (next.has(fb.id)) fb.adminUnread = true;
                    else if (adminNotices.length < 20 && seenByListener.has(fb.id)) fb.adminUnread = false;
                    var card = Array.from(list.children).find(function (el) { return el.dataset.feedbackId === fb.id; });
                    if (card) paintSubmission(fb, card);
                });
                next.forEach(function (id) { seenByListener.add(id); });
                if (adminError && !loading) setStatus(c.adminNoticeError);
                else if (status.textContent === c.adminNoticeError) setStatus('');
            };
            // Tabs are built once; switching only moves aria-pressed and reloads the list.
            // The toolbar is attached first because notification bindings drop detached nodes.
            m.body.append(toolbar, status, list, moreButton);
            var tabButtons = [];
            [[false, c.all], [true, admin ? c.submissions : c.unread]].forEach(function (entry) {
                var tab = button(entry[1], function () {
                    if (onlyUnread === entry[0]) return;
                    onlyUnread = entry[0]; syncTabs(); load(false, true);
                });
                if (entry[0]) tab.classList.add(admin ? 'feedback-submissions-tab' : 'feedback-unread-tab');
                tabButtons.push([entry[0], tab]); toolbar.append(tab);
                if (entry[0]) hub.bind(tab, admin ? 'feedback-admin' : 'feedback', function (state) {
                    return (admin ? c.submissions : c.unread) + (state.unread ? ' · ' + (admin ? c.adminNotice : c.notice)(state.atLeast ? String(state.count) + '+' : String(state.count)) : '');
                });
            });
            function syncTabs() { tabButtons.forEach(function (pair) { pair[1].setAttribute('aria-pressed', String(onlyUnread === pair[0])); }); }
            toolbar.append(button(c.refresh, function () { if (admin && adminError) watchAdmin(); load(false); }));
            syncTabs(); paintNotice();
            function renderItem(fb) {
                var card = node('article', 'fb-item'), text = node('div', 'fb-text', fb.text || '');
                card.dataset.feedbackId = fb.id;
                card.classList.toggle('is-resolved', fb.resolved === true);
                card.classList.toggle('fb-admin', !!admin); text.classList.add('is-clamped');
                var kind = fb.kind && options.translate('feedbackKind' + fb.kind.charAt(0).toUpperCase() + fb.kind.slice(1));
                // One header line carries status, context and time; the note follows.
                var tags = node('span', 'fb-tags');
                tags.append(node('span', 'fb-tag fb-state', fb.resolved ? c.resolved : c.pending));
                if (kind) tags.append(node('span', 'fb-tag', kind));
                if (fb.game) tags.append(node('span', 'fb-tag', options.gameName(fb.game)));
                var meta = node('header', 'fb-meta fb-head' + (admin ? ' fb-admin-meta' : ''));
                if (admin) meta.append(node('span', 'fb-author', fb.anon ? c.guest : fb.name || fb.email || c.guest));
                meta.append(tags, node('time', 'fb-date', when(fb.at)));
                if (!admin && !(fb.reply && fb.reply.text)) meta.append(node('span', 'fb-date', c.noReply));
                card.append(meta, text);
                if (admin) {
                    paintSubmission(fb, card);
                    if (fb.adminUnread === true) {
                        observed.set(text, { fb: fb, card: card });
                        if (observer) observer.observe(text);
                        card.addEventListener('focusin', function () { acknowledge(fb, card); });
                        card.addEventListener('pointerdown', function () { acknowledge(fb, card); });
                    }
                }
                if (!admin && fb.reply && fb.reply.text) {
                    var details = node('details', 'feedback-reply');
                    var summary = node('summary', '', c.read + (fb.unread && !admin ? ' · ' + c.unread : ''));
                    indicator(summary, fb.unread && !admin, summary.textContent);
                    var answer = node('div', 'fb-reply-body');
                    answer.append(node('div', 'fb-text', fb.reply.text), node('p', 'fb-meta', c.reply + ' · ' + when(fb.reply.at)));
                    details.append(summary, answer);
                    var acknowledging = false;
                    details.addEventListener('toggle', function () {
                        if (!current() || !details.open || admin || !fb.unread || acknowledging) return;
                        acknowledging = true;
                        Promise.resolve().then(function () { if (current()) return box.markRead(fb.id, fb.replyVersion); }).then(function (saved) {
                            if (!current()) return;
                            if (saved) { fb.unread = false; summary.textContent = c.read; indicator(summary, false, c.read); }
                            else setStatus(c.changed);
                        }).catch(fail).finally(function () { acknowledging = false; });
                    });
                    card.append(details);
                }
                if (admin) {
                    var controls = node('div', 'fb-actions'), label = node('label', 'fb-resolved');
                    var resolved = node('input'); resolved.type = 'checkbox'; resolved.checked = fb.resolved === true;
                    label.append(resolved, node('span', '', c.resolved)); controls.append(label);
                    var del = button(c.del, function () {
                        if (del.dataset.armed !== 'true') { del.dataset.armed = 'true'; del.textContent = c.confirm; return; }
                        del.disabled = true;
                        Promise.resolve().then(function () { if (current()) return box.remove(fb.id); }).then(function () {
                            if (current()) {
                                items = items.filter(function (item) { return item.id !== fb.id; }); card.remove();
                                if (!items.length) list.append(node('p', 'records-empty', c.empty));
                            }
                        }).catch(function (error) { del.disabled = false; fail(error); });
                    }, 'fb-del'); controls.append(del);
                    resolved.addEventListener('change', function () {
                        var next = resolved.checked; resolved.disabled = true;
                        Promise.resolve().then(function () { if (current()) return box.setResolved(fb.id, next); }).then(function () {
                            if (current()) { fb.resolved = next; card.classList.toggle('is-resolved', next); card.querySelector('.fb-state').textContent = next ? c.resolved : c.pending; }
                        }).catch(function (error) { resolved.checked = fb.resolved === true; fail(error); }).finally(function () { resolved.disabled = false; });
                    });
                    card.append(controls);
                    var editor = node('details', 'feedback-reply feedback-admin-reply');
                    var editorSummary = node('summary', 'feedback-reply-summary');
                    // Collapsed row: label on the left, state (and when it was last answered) on the right.
                    var hasReply = !!(fb.reply && fb.reply.text);
                    var replyState = node('span', 'fb-reply-state' + (hasReply ? ' is-replied' : ''), hasReply ? c.replied + (fb.reply.at ? ' · ' + when(fb.reply.at) : '') : c.noReply);
                    editorSummary.append(node('span', 'fb-reply-label', c.reply), replyState);
                    editor.append(editorSummary);
                    var form = node('form', 'feedback-reply-form'), inputLabel = node('label');
                    var input = node('textarea', 'feedback-input'); input.rows = 3; input.maxLength = 2000; input.required = true;
                    input.setAttribute('aria-label', c.reply);   // the summary above already says it
                    input.placeholder = c.replyPlaceholder; input.value = fb.reply && fb.reply.text || ''; inputLabel.append(input);
                    var submit = node('button', 'feedback-action primary', fb.reply ? c.updateReply : c.sendReply); submit.type = 'submit';
                    form.append(inputLabel, node('p', 'fb-meta', c.latest + (fb.anon ? ' ' + c.anonReply : '')), submit);
                    form.addEventListener('submit', function (event) {
                        event.preventDefault(); if (!current() || !input.value.trim()) return;
                        submit.disabled = true; input.disabled = true; del.disabled = true;
                        Promise.resolve().then(function () { if (current()) return box.reply(fb.id, input.value, fb.replyVersion || 0); }).then(function (replyVersion) {
                            if (!current()) return;
                            fb.replyVersion = replyVersion; fb.unread = true;
                            fb.reply = { text: input.value.trim(), by: uid, at: { toDate: function () { return new Date(); } } };
                            setStatus(c.replySaved);
                            var updated = renderItem(fb); card.replaceWith(updated); fitText(updated);
                            updated.querySelector('.feedback-admin-reply summary').focus();
                        }).catch(fail).finally(function () { submit.disabled = false; input.disabled = false; del.disabled = false; });
                    }); editor.append(form); card.append(editor);
                }
                return card;
            }
            function settle() { list.classList.remove('is-loading'); list.removeAttribute('aria-busy'); }
            function render(fresh) {
                if (!current()) return;
                stopObserving(); settle(); list.replaceChildren();
                if (!items.length) list.append(node('p', 'records-empty', onlyUnread ? (admin ? c.noSubmissions : c.noUnread) : c.empty));
                items.forEach(function (fb) { list.append(renderItem(fb)); });
                moreButton.hidden = !more; moreButton.disabled = loading;
                if (fresh && list.animate && !(reducedMotion && reducedMotion.matches)) list.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
                fitText(list);
                if (admin) m.paintAdmin();
            }
            // The previous list stays in place (dimmed only if loading is slow) until the
            // new page arrives, inside a fixed-height dialog, so nothing jumps.
            function load(append, fromTop) {
                var request = ++refreshSerial;
                loading = true; setStatus(c.loading, true); moreButton.disabled = true;
                if (!append) {
                    list.classList.add('is-loading'); list.setAttribute('aria-busy', 'true');
                    if (!list.childElementCount) list.append(node('p', 'records-empty', c.loading));
                }
                var operation;
                if (onlyUnread && admin) {
                    try { operation = box.listAdminUnread(append ? cursor : null); } catch (error) { operation = Promise.reject(error); }
                } else if (onlyUnread) {
                    // Explicit refresh also retries a failed listener. No polling.
                    if (noticeError) watch();
                    try { operation = box.listUnread(); } catch (error) { operation = Promise.reject(error); }
                } else {
                    try { operation = admin ? box.listAdmin(append ? cursor : null) : box.listMine(append ? cursor : null); }
                    catch (error) { operation = Promise.reject(error); }
                }
                Promise.resolve(operation).then(function (page) {
                    if (!current() || request !== refreshSerial) return;
                    items = append ? items.concat(page.items) : page.items;
                    cursor = page.cursor; more = page.more; setStatus(admin && adminError ? c.adminNoticeError : ''); loading = false;
                    var scroll = m.body.scrollTop; render(!append);
                    m.body.scrollTop = fromTop ? 0 : scroll;
                }).catch(function (error) { if (current() && request === refreshSerial) { loading = false; settle(); moreButton.disabled = false; fail(error); } });
            }
            load(false);
        }
        if (mine) mine.addEventListener('click', function () { show(false, false); });
        if (notice) notice.addEventListener('click', function () { show(false, true); });
        if (adminEntry) adminEntry.addEventListener('click', function () { show(true, adminNotices.length > 0); });
        document.addEventListener('visibilitychange', function () {
            watch(); watchAdmin();
            if (modal && modal.refreshVisibility) modal.refreshVisibility();
        });
        return {
            setUser: function (next) {
                if ((next && next.uid) === (user && user.uid) && !!(next && next.anon) === !!(user && user.anon)) { user = next; return; }
                if (signed() || next && !next.anon) document.querySelectorAll('[data-feedback-composer]').forEach(function (el) {
                    el.dispatchEvent(new Event('gamebox-dialog-close'));   // closes it through openDialog (history, focus)
                    if (el.isConnected) el.remove();
                });
                if (source) source.dispose(); source = null;
                if (adminSource) adminSource.dispose(); adminSource = null;
                isAdmin = false; adminNotices = []; adminError = false; ++adminWatchEpoch;
                if (adminStop) adminStop(); adminStop = null;
                epoch++; if (stop) stop(); stop = null; close({ immediate: true }); notices = []; noticeError = false; user = next;
                if (signed()) source = hub.source('feedback', 'menu');
                paintNotice(); watch();
            },
            setAdmin: function (next, uid) {
                if (!signed() || user.uid !== uid || isAdmin === !!next) return;
                isAdmin = !!next;
                if (adminSource) adminSource.dispose(); adminSource = null;
                adminNotices = []; adminError = false;
                if (isAdmin) adminSource = hub.source('feedback-admin', 'menu');
                else close({ immediate: true });
                paintAdminNotice(); watchAdmin();
            },
            refreshLocale: function () { paintNotice(); paintAdminNotice(); close(); },
        };
    }
    window.GameBoxFeedback = { create: create };
})();
