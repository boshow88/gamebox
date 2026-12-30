/* Opens the year recap over the page it was asked from: the whole screen on a phone, a card on a
   computer. The recap itself is games/recap.html in a frame, so its address keeps working alone.
   Staying on this page is what lets the music start with the first slide: the tap that opened
   the recap unlocks the sound here, and a phone forgets that tap when it moves to another page. */
(function () {
    'use strict';
    var isOpen = false;
    function unlock() {
        var Context = window.AudioContext || window.webkitAudioContext;
        try {
            if (!Context || /^(1|true)$/.test(localStorage.getItem('gamebox:muted'))) return null;
            var sound = new Context();
            Promise.resolve(sound.resume()).catch(function () {});
            return sound;
        } catch (e) { return null; }
    }
    // Back closes the recap. The launcher has its own way for all its dialogs; other pages use this one.
    function backCloses() {
        var close = null, mark = 'gameboxRecap';
        function back() { if (close) close(); }
        return {
            opened: function (fn) { close = fn; history.pushState(Object.assign({}, history.state, { [mark]: true }), ''); window.addEventListener('popstate', back); },
            closed: function () { close = null; window.removeEventListener('popstate', back); if (history.state && history.state[mark]) history.back(); }
        };
    }
    // hooks: opened(close) and closed(close) for the Back button; leave(url) for a link out of the recap.
    function open(url, hooks) {
        if (isOpen) return;
        isOpen = true; hooks = hooks || backCloses();
        var box = document.createElement('dialog'), frame = document.createElement('iframe'), sound = unlock(), done = false;
        function close() {
            if (done) return;
            done = true; isOpen = false;
            if (box.open) box.close();
            Promise.allSettled(box.getAnimations().map(function (a) { return a.finished; })).then(function () { box.remove(); });
            if (sound) sound.close().catch(function () {});
            hooks.closed(close);
        }
        box.className = 'recap-overlay'; box.style.setProperty('--top', window.scrollY + 'px'); box.setAttribute('aria-label', 'GameBox Recap');
        frame.title = 'GameBox Recap';
        // What games/recap.html (game.js) finds on its own frame.
        frame.recap = { sound: sound, close: close, paint: function (color) { box.style.backgroundColor = color; }, leave: function (to) { close(); if (hooks.leave) hooks.leave(to); else location.href = to; } };
        frame.addEventListener('load', function () {
            var page = null;
            try { page = frame.contentWindow.GameBoxRecapPage; } catch (e) { /* an error page of the browser's own */ }
            if (page) frame.contentWindow.focus(); else if (!done) location.replace(url);      // no recap in there: go to it the plain way
        });
        frame.src = url;
        box.addEventListener('close', close);                                                  // Escape, or a phone's Back
        box.addEventListener('click', function (event) { if (event.target === box) close(); }); // beside the card
        box.append(frame); document.body.append(box); box.showModal();
        hooks.opened(close);
    }
    // A plain click opens it here; a new tab or window still gets the page.
    function bind(link, hooks) {
        link.addEventListener('click', function (event) {
            if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !window.HTMLDialogElement) return;
            event.preventDefault(); open(link.href, hooks);
        });
    }
    window.GameBoxRecapOverlay = { bind: bind };
})();
