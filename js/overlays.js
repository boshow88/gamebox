/* GameBox: what lies over the homepage. Dialogs and their fade, focus and Esc, and the Back
   button closing the menu, a dialog or anything else that says it opened.

     const overlays = GameBoxOverlays.create({ close(), mayLeave(url) });
         close: the word for the × button; mayLeave: false keeps a link in a dialog from being
         followed (the page asks first)
     overlays.openDialog(card, opts)      a card over the page   → { ov, card, close, onClose }
     overlays.openModal(title, opts)      the same with a title bar and a body → + body
     overlays.confirmCard(parts, stay, go)   a card with two buttons → { card, stay, go }
     overlays.opened(close) / closed(close)  something of the page's own (menu, recap) opened or
                                          closed: Back calls its `close`
     overlays.leave(href)                 go to another page without leaving a step behind
     overlays.trapTab(container, event), focusContainer(container)
     overlays.start()                     once, when the page is built                        */
(function () {
    'use strict';

    function create(words) {
        // --- Back button closes overlays ---------------------------------------------
        // While the menu or any dialog is open, one extra history entry sits on top of the
        // homepage. Back (Android button, browser ←, edge swipe) pops it and closes the
        // topmost overlay instead of leaving GameBox. Closing from the UI removes the entry
        // again, so the history never collects dead steps. Dialogs opened from the menu
        // stack above the drawer and share the current overlay entry.
        // Only in the top window: framed copies (test harnesses run several side by side)
        // share one joint history, where one frame's Back would close another's overlay.
        var overlayHistory = (function () { try { return window.top === window; } catch (e) { return false; } })();
        var overlays = [], overlayBackTimer = null, overlayClosingFromBack = false, overlayPoppingSelf = false, overlayLeavingTo = null;
        function ownsHistory() { return overlayHistory && !!(history.state && history.state.gameboxOverlay); }
        function pushState() { if (!overlayHistory) return; try { history.pushState({ gameboxOverlay: true }, ''); } catch (e) { /* ignore */ } }
        function opened(closeFn) {
            overlays.push(closeFn);
            clearTimeout(overlayBackTimer); overlayBackTimer = null;
            if (!ownsHistory()) pushState();
        }
        function closed(closeFn) {
            var i = overlays.lastIndexOf(closeFn); if (i < 0) return;
            overlays.splice(i, 1);
            if (overlays.length || overlayClosingFromBack) return;
            clearTimeout(overlayBackTimer);
            overlayBackTimer = setTimeout(function () {
                overlayBackTimer = null;
                if (!overlays.length && ownsHistory()) { overlayPoppingSelf = true; history.back(); }
            }, 0);
        }
        function onPopState() {
            if (overlayPoppingSelf) {                    // our own cleanup step landing
                overlayPoppingSelf = false;
                if (overlayLeavingTo) { var href = overlayLeavingTo; overlayLeavingTo = null; location.href = href; return; }
                if (overlays.length && !ownsHistory()) pushState();   // something opened meanwhile
                return;
            }
            if (ownsHistory() || !overlays.length) return;
            overlayClosingFromBack = true;
            try { overlays[overlays.length - 1](); } finally { overlayClosingFromBack = false; }
            if (overlays.length) pushState();     // stacked dialogs: one Back per layer
        }
        // Leaving the page from inside an overlay (a game link in an announcement, the WIP
        // gate's button): take the overlay's entry away first, so Back from the game lands on
        // the plain homepage rather than on a stale "overlay" step. Not with location.replace():
        // Chrome then drops this page from memory, and Back has to load it again.
        function leave(href) {
            if (!ownsHistory()) { location.href = href; return; }
            clearTimeout(overlayBackTimer); overlayBackTimer = null;
            overlayLeavingTo = href;
            if (!overlayPoppingSelf) { overlayPoppingSelf = true; history.back(); }
        }
        function onLinkClick(ev) {
            if (!overlays.length || ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
            var a = ev.target.closest && ev.target.closest('a[href]');
            if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
            if (!a.closest('.wip-gate, #drawer, .news, .game-preview')) return;
            var url = new URL(a.href, location.href);
            if (url.origin !== location.origin) return;
            ev.preventDefault();
            if (!words.mayLeave || words.mayLeave(url)) leave(url.href);
        }

        // Close an overlay with a short fade/sink instead of a hard cut. The real overlay
        // is removed at once, exactly as before (isConnected checks, Esc/Tab stacking, the
        // scroll lock and tests all see it gone immediately). What fades out is a copy: no
        // listeners, inert, hidden from assistive tech, without ids / data-* hooks or the
        // .wip-gate class. It stays under <body> to inherit the live dialog's styles.
        function dismissOverlay(ov) {
            if (!ov || !ov.isConnected) return;
            var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (reduce) { ov.remove(); return; }
            var ghost = ov.cloneNode(true);
            var cardStyle = getComputedStyle(ov.firstElementChild);
            ghost.style.setProperty('--exit-opacity', getComputedStyle(ov).opacity);
            ghost.style.setProperty('--exit-card-opacity', cardStyle.opacity);
            ghost.style.setProperty('--exit-card-transform', cardStyle.transform);
            var from = ov.querySelectorAll('*'), to = ghost.querySelectorAll('*'), scrolled = [];
            for (var i = 0; i < from.length; i++) {
                if (from[i].tagName === 'SELECT' && !from[i].multiple) to[i].selectedIndex = from[i].selectedIndex;
                if (from[i].tagName === 'OPTION' && from[i].closest('select[multiple]')) to[i].selected = from[i].selected;
                if (from[i].scrollTop || from[i].scrollLeft) scrolled.push([to[i], from[i].scrollTop, from[i].scrollLeft]);
            }
            [ghost].concat(Array.prototype.slice.call(to)).forEach(function (el) {
                Array.prototype.slice.call(el.attributes).forEach(function (a) {
                    if (a.name === 'id' || a.name.indexOf('data-') === 0) el.removeAttribute(a.name);
                });
            });
            ghost.classList.remove('wip-gate'); ghost.classList.add('wip-gate-exiting');
            ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
            ov.remove();
            document.body.appendChild(ghost);
            scrolled.forEach(function (p) { p[0].scrollTop = p[1]; p[0].scrollLeft = p[2]; });
            var gone = false;
            function done() { if (gone) return; gone = true; ghost.remove(); }
            ghost.addEventListener('animationend', function (e) { if (e.target === ghost) done(); });
            setTimeout(done, 400);                          // in case animationend never comes
        }

        function trapTab(container, e) {
            if (e.key !== 'Tab' || e.defaultPrevented) return;
            var items = Array.prototype.filter.call(container.querySelectorAll('button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'), function (el) {
                return !el.matches(':disabled') && !el.closest('[inert]') && el.getClientRects().length;
            });
            var active = document.activeElement, first = items[0], last = items[items.length - 1];
            if (active === container || !container.contains(active)) {
                e.preventDefault();
                if (first) (e.shiftKey ? last : first).focus();
            } else if (!first) {
                e.preventDefault();
            } else if (e.shiftKey ? active === first : active === last) {
                e.preventDefault(); (e.shiftKey ? last : first).focus();
            }
        }
        function focusContainer(container) {
            container.tabIndex = -1;
            container.focus({ preventScroll: true });
        }

        // The one dialog behaviour every launcher overlay shares (feature modules get it
        // through openModal). Wraps `card` in a dimmed .wip-gate overlay and gives it:
        //   - Esc closes the topmost dialog only (dialogs can stack: menu → modal → confirm)
        //   - Tab stays inside the topmost dialog
        //   - a click on the backdrop closes it
        //   - one Back-button step closes it (opened / closed)
        //   - closing fades out (dismissOverlay) and hands focus back to whatever had it
        //     before, e.g. the menu entry or game card that opened it
        // opts: focus()        overrides the default of focusing the card
        //       onClose()      also settable later as dialog.onClose
        // Returns { ov, card, close, onClose }.
        function openDialog(card, opts) {
            opts = opts || {};
            var ov = document.createElement('div');
            ov.className = 'wip-gate';
            card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true');
            ov.appendChild(card);
            var opener = document.activeElement;
            var dialog = { ov: ov, card: card, close: close, onClose: opts.onClose || null };
            function topmost() { var all = document.querySelectorAll('.wip-gate'); return all[all.length - 1] === ov; }
            function onKey(e) {
                if (!topmost()) return;                    // a dialog stacked on top handles its own keys
                if (e.key === 'Escape') { close(); return; }
                trapTab(card, e);
            }
            function close(options) {
                if (!ov.isConnected) return;
                var hadFocus = ov.contains(document.activeElement) || document.activeElement === document.body;
                if (options && options.immediate) ov.remove();
                else dismissOverlay(ov);
                document.removeEventListener('keydown', onKey);
                closed(close);
                if (dialog.onClose) dialog.onClose();
                if (hadFocus && opener && opener.isConnected && opener !== document.body && !opener.closest('[inert], [aria-hidden="true"]')) opener.focus({ preventScroll: true });
            }
            ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
            document.addEventListener('keydown', onKey);
            document.body.insertBefore(ov, document.querySelector('.wip-gate-exiting'));
            opened(close);
            if (opts.focus) opts.focus();
            else focusContainer(card);
            return dialog;
        }

        // The two-button confirm card (WIP gate, js/feedback.js, claim prompt):
        // `parts` above a [stay | go] row. Returns { card, stay, go }.
        function confirmCard(parts, stayText, goText) {
            var card = document.createElement('div'); card.className = 'wip-gate-card';
            parts.forEach(function (el) { card.appendChild(el); });
            var actions = document.createElement('div'); actions.className = 'wip-gate-actions';
            var stay = document.createElement('button'); stay.type = 'button'; stay.className = 'wip-gate-btn stay'; stay.textContent = stayText;
            var go = document.createElement('button'); go.type = 'button'; go.className = 'wip-gate-btn go'; go.textContent = goText;
            actions.appendChild(stay); actions.appendChild(go); card.appendChild(actions);
            return { card: card, stay: stay, go: go };
        }
        // Titled modal (records, my feedback, birthday settings).
        // Menu entries open it on top of the still-open drawer, and closing it lands back
        // in the menu (focus returns to the entry). Returns { ov, card, body, close, onClose }.
        function openModal(titleText, opts) {
            var card = document.createElement('div'); card.className = 'modal-card' + (opts && opts.tall ? ' modal-card-tall' : '') + (opts && opts.wide ? ' modal-card-wide' : '') + (opts && opts.form ? ' form-card' : '');
            card.setAttribute('aria-label', titleText);
            var head = document.createElement('div'); head.className = 'modal-head';
            var x = document.createElement('button'); x.type = 'button'; x.className = 'drawer-close'; x.setAttribute('aria-label', words.close());
            x.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
            var title = document.createElement('span'); title.className = 'modal-title'; title.textContent = titleText;
            head.appendChild(title); head.appendChild(x);
            var body = document.createElement('div'); body.className = 'modal-body';
            card.appendChild(head); card.appendChild(body);
            var modal = openDialog(card);
            modal.body = body;
            x.addEventListener('click', modal.close);
            return modal;
        }

        // Once the page is built. A fresh load can land on a leftover overlay entry (reload with
        // the menu open): nothing is open now, so turn it back into a plain homepage entry.
        function start() {
            if (ownsHistory()) { try { history.replaceState(null, ''); } catch (e) { /* ignore */ } }
            if (!overlayHistory) return;
            window.addEventListener('popstate', onPopState);
            document.addEventListener('click', onLinkClick);
            // Back from a page opened from one: the browser shows this page as it was left, overlay and all.
            window.addEventListener('pageshow', function (event) { if (event.persisted) overlays.slice().reverse().forEach(function (close) { close(); }); });
        }

        return { openDialog: openDialog, openModal: openModal, confirmCard: confirmCard, opened: opened, closed: closed,
            leave: leave, trapTab: trapTab, focusContainer: focusContainer, start: start };
    }

    window.GameBoxOverlays = { create: create };
})();
