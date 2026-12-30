/* Looking at a game before opening it, on the homepage: a short silent clip of it being played.
     GameBoxPreview.screen(page)    the clip, standing still on its first picture until play()
     GameBoxPreview.open(options)   the window a game's card opens
   A clip and its first picture are assets/previews/<page>.mp4 and .jpg. The clip is fetched only when it
   is about to play, and nothing plays once it is out of sight. With reduced motion, a
   browser told to save data or a very slow connection there is only the picture. See docs/site/launcher.md, "Clips". */
(function () {
    'use strict';
    // The ground each board lies on, for the sides of a wider frame. A clip that is not here is a
    // scene, and fills the frame. The light boards are toned down (they glare on a dark page).
    var GROUND = {
        beam: '#0b0a13', 'colour-ladder': '#110c1e', darts: '#0f1a1f', guards: '#fdfdfd', hashi: '#fdfdfd', impressions: '#16181b',
        nonogram: '#fdfdfd', patches: '#fdfdfd', 'prime-zuma': '#110c1e', queens: '#fdfdfd', 'rune-stones': '#0c0913', sudoku: '#fdfdfd',
        sumbreak: '#fdfdfd', tangle: '#091218', tango: '#fdfdfd', unshackle: '#f7fafb', zip: '#fdfdfd',
    };
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    var line = navigator.connection;      // Chrome only
    function pictureOnly() { return calm.matches || !!line && (line.saveData || /2g/.test(line.effectiveType)); }
    // Where a window floats beside its game: a computer. A phone or tablet has one place for all.
    var small = window.matchMedia('(max-width: 600px), (hover: none)');

    function el(tag, name, text) { var n = document.createElement(tag); if (name) n.className = name; if (text) n.textContent = text; return n; }
    function still(page) { return './assets/previews/' + page + '.jpg'; }
    function faded(node) { return Promise.allSettled(node.getAnimations().map(function (a) { return a.finished; })); }

    // loop: after the last picture it rests on the first one for a moment, then plays again.
    function screen(page, loop) {
        var box = el('span', 'clip'), picture = el('img'), ground = GROUND[page], playing = false, again = 0, film = null, fetching = null, address = '';
        picture.alt = ''; picture.src = still(page);
        if (!picture.complete) {
            picture.classList.add('is-late');
            picture.onload = picture.onerror = function () { picture.classList.remove('is-late'); };
        }
        if (ground) box.style.setProperty('--ground', ground); else box.classList.add('is-scene');
        if (ground && ground[1] === 'f') box.classList.add('is-light');
        box.append(picture);
        function start() { film.play().catch(function () { /* not allowed (low power mode): the picture stays */ }); }
        box.play = function () {
            if (playing || pictureOnly()) return;
            playing = true;
            // Fetched whole, then played. Safari plays a video by its address only from a host that sends
            // parts of a file (Range), which the published site's does not; and a slow line never stops it halfway.
            fetching = new AbortController();
            fetch('./assets/previews/' + page + '.mp4', { signal: fetching.signal }).then(function (answer) {
                if (!answer.ok) throw Error(answer.status);
                return answer.blob();
            }).then(function (clip) {
                if (!playing) return;
                film = el('video'); film.muted = true; film.playsInline = true; film.disableRemotePlayback = true;
                film.setAttribute('aria-hidden', 'true'); film.src = address = URL.createObjectURL(clip);
                film.onplaying = function () { if (playing) box.classList.add('is-playing'); };
                if (loop) film.onended = function () {
                    box.classList.remove('is-playing');
                    again = setTimeout(function () { if (playing) { film.currentTime = 0; start(); } }, 700);
                };
                box.append(film); start();
            }).catch(function () { /* offline, or stopped: the picture stays */ });
        };
        // For good: whoever stops it takes it away.
        box.stop = function () {
            playing = false; clearTimeout(again);
            if (fetching) fetching.abort();
            if (film) film.pause();
            if (address) URL.revokeObjectURL(address);
        };
        return box;
    }

    var shown = null;
    // options: page, name, text, href, from (the card), words { play, close }, onPlay(event, close),
    // opened(close) and closed(close) for the Back button, where the window covers the page.
    function open(options) {
        if (shown || !window.HTMLDialogElement) { if (!shown) location.href = options.href; return; }
        var from = options.from, still = small.matches, wide = document.documentElement.clientWidth, room = window.innerHeight;
        var box = el('dialog', 'game-preview' + (still ? ' is-still' : '')), picture = screen(options.page, true), words = el('div', 'game-preview-words');
        var title = el('h2', '', options.name), play = el('a', 'game-play', options.words.play), cross = el('button', 'game-preview-close'), beside = false, startY = 0;
        title.id = 'game-preview-name'; box.setAttribute('aria-labelledby', title.id); box.tabIndex = -1; box.autofocus = true;
        play.href = options.href;
        cross.type = 'button'; cross.setAttribute('aria-label', options.words.close);
        cross.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
        words.append(title, el('p', '', options.text), play); box.append(picture, words, cross);

        function close() {
            if (shown !== close) return;
            shown = null; picture.stop(); window.removeEventListener('resize', resized);
            box.close();
            if (still && options.closed) options.closed(close);
            return Promise.allSettled(box.getAnimations().map(function (a) { return a.finished; })).then(function () { box.remove(); });
        }
        close.now = function () { close(); box.remove(); /* faded already */ };
        function resized() { if (document.documentElement.clientWidth !== wide) close(); }
        if (options.onPlay) play.addEventListener('click', function (event) { options.onPlay(event, close); });
        cross.addEventListener('click', close);
        box.addEventListener('close', close);       // Escape
        // Beside it, counted when the finger lifts: closed on the press, the rest of that tap would land on the game behind.
        box.addEventListener('pointerdown', function (event) { beside = event.target === box; });
        box.addEventListener('click', function (event) { if (beside && event.target === box) close(); });

        shown = close;
        document.body.append(box);
        // On the page, not fixed to the screen: beside its game it scrolls along, and Safari's bars never move it.
        var width = Math.min(400, wide - 24), at = window.scrollY, card = from.getBoundingClientRect();
        var middle = Math.max(0, Math.min(wide, card.left + card.width / 2)), level = Math.max(0, Math.min(room, card.top + card.height / 2));
        box.style.width = width + 'px'; box.style.left = '12px'; box.style.top = at + 10 + 'px';
        box.showModal();
        var height = box.offsetHeight, x, y;
        if (still) {
            // One middle place for every game, in the smallest window Safari can have (100svh). Words
            // that take a line more make it longer at its foot, below a picture that has not moved.
            var text = box.querySelector('p'), more = Math.max(0, text.offsetHeight - 2 * parseFloat(getComputedStyle(text).lineHeight));
            room = parseFloat(getComputedStyle(box).maxHeight) + 20;
            x = (wide - width) / 2; y = Math.min(room - height - 10, Math.round((room - height + more) / 2));
            // The page behind stays put. It is not locked: that makes Safari measure the window again.
            var hold = function (by, event) {
                var over = box.scrollHeight - box.clientHeight;
                if (event.target === box || over < 2 || (by > 0 && box.scrollTop <= 0) || (by < 0 && box.scrollTop >= over - 1)) event.preventDefault();
            };
            box.addEventListener('touchstart', function (event) { startY = event.touches[0].clientY; }, { passive: true });
            box.addEventListener('touchmove', function (event) { hold(event.touches[0].clientY - startY, event); }, { passive: false });
            box.addEventListener('wheel', function (event) { hold(-event.deltaY, event); }, { passive: false });
        } else {
            x = Math.max(12, Math.min(wide - width - 12, middle - width / 2));
            y = Math.min(room - height - 10, level - height * 0.42);
        }
        y = Math.max(10, y);
        box.style.left = x + 'px'; box.style.top = at + y + 'px';
        // It grows out of the game's picture. Never from outside the window: Safari would scroll the page after its button.
        box.style.transformOrigin = (middle - x) + 'px ' + (level - y) + 'px';
        box.focus({ preventScroll: true });     // not the button: Safari would frame it
        window.addEventListener('resize', resized);
        if (still && options.opened) options.opened(close);
        faded(box).then(function () {
            if (shown !== close) return;
            picture.play();
            new IntersectionObserver(function (entries, observer) {      // scrolled out of sight
                if (!box.isConnected) observer.disconnect();
                else if (!entries[entries.length - 1].isIntersecting) { observer.disconnect(); close(); }
            }).observe(box);
        });
    }
    // Back from a game the browser may show this page as it was left, window and all.
    window.addEventListener('pageshow', function (event) { if (event.persisted && shown) shown.now(); });

    window.GameBoxPreview = { screen: screen, open: open, load: function (page) { new Image().src = still(page); } };
})();
