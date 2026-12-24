/* Launcher-only Christmas extras: the greeting banner and falling snow. The date check,
   light string and hats are shared with the game pages (season() in js/shell-core.js). */
(function () {
    'use strict';
    // The banner leads to the Christmas game, Sleigh Express (GAME).
    var GAME = './games/sleigh.html';
    var COPY = {
        en: { title: 'Merry Christmas!', body: 'A warm and happy Christmas to you. Whatever you play today, it comes with a little extra festive cheer.', cta: 'Fly Sleigh Express' },
        zh: { title: '聖誕快樂！', body: '一個溫暖又開心的聖誕節。今天不管玩什麼，都多了一點節日氣氛。', cta: '來玩雪橇快遞' },
    };
    var TREE = '<svg viewBox="0 0 64 80" aria-hidden="true"><path d="M32 6 50 32H40l16 22H42l14 18H8l14-18H8l16-22H14Z" fill="#2f8a57"/>'
        + '<rect x="27" y="72" width="10" height="8" rx="2" fill="#7a5236"/><path d="m32 0 2.4 5 5.4.6-4 3.7 1.1 5.4L32 12l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6Z" fill="#ffd45c"/>'
        + '<g class="christmas-tree-lights"><circle cx="28" cy="26" r="2.4" fill="#ff5f5f"/><circle cx="38" cy="38" r="2.4" fill="#6cb6ff"/><circle cx="22" cy="46" r="2.4" fill="#ffd45c"/>'
        + '<circle cx="42" cy="56" r="2.4" fill="#ff5f5f"/><circle cx="26" cy="62" r="2.4" fill="#62d98f"/><circle cx="34" cy="50" r="2.4" fill="#ffd45c"/></g></svg>';
    function midnightDelay(date) { return Math.max(50, new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime() - date.getTime() + 50); }
    function snow(root) {
        var layer = document.createElement('div'); layer.className = 'christmas-snow'; layer.setAttribute('aria-hidden', 'true');
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) for (var i = 0; i < 42; i++) {
            var flake = document.createElement('i'); flake.className = 'christmas-flake';
            var size = 2 + Math.random() * 4;
            flake.style.cssText = '--x:' + Math.random() * 100 + '%;--size:' + size + 'px;--sway:' + (Math.random() - .5) * 120 + 'px;--delay:' + -Math.random() * 14
                + 's;--duration:' + (9 + Math.random() * 9) + 's;--alpha:' + (.35 + size / 12);
            layer.append(flake);
        }
        root.append(layer);
        function visible() { layer.classList.toggle('is-paused', document.visibilityState === 'hidden'); }
        document.addEventListener('visibilitychange', visible); visible();
        return function () { document.removeEventListener('visibilitychange', visible); layer.remove(); };
    }
    function create(options) {
        var root = document.getElementById('christmas-entry');
        var now = options.now || function () { return new Date(); };
        var midnight = null, undoSnow = null;
        function render() {
            var on = window.GameBoxCore.season(now()) === 'christmas';
            if (on && !undoSnow) undoSnow = snow(document.body);
            if (!on && undoSnow) { undoSnow(); undoSnow = null; }
            if (!root) return;
            root.hidden = !on;
            if (!on) { root.replaceChildren(); return; }
            var copy = COPY[options.getLocale() === 'zh' ? 'zh' : 'en'];
            root.setAttribute('aria-label', copy.title);
            root.replaceChildren();
            var link = document.createElement('a'); link.className = 'christmas-entry-link'; link.href = GAME;
            var text = document.createElement('div'); text.className = 'christmas-entry-copy';
            [['h2', 'christmas-entry-title', copy.title], ['p', 'christmas-entry-body', copy.body], ['span', 'christmas-entry-cta', copy.cta]].forEach(function (item) {
                var node = document.createElement(item[0]); node.className = item[1]; node.textContent = item[2]; text.append(node);
            });
            var art = document.createElement('span'); art.className = 'christmas-entry-art'; art.innerHTML = TREE;
            link.append(text, art);
            root.append(link);
        }
        function refresh() { clearTimeout(midnight); render(); midnight = setTimeout(refresh, midnightDelay(now())); }
        function visible() { if (document.visibilityState !== 'hidden') refresh(); }
        function stored(event) { if (!event.key || event.key === 'gamebox:season-preview') render(); }
        document.addEventListener('visibilitychange', visible);
        window.addEventListener('pageshow', visible);
        window.addEventListener('storage', stored);
        refresh();
        return { refreshLocale: render,
            destroy: function () { clearTimeout(midnight); if (undoSnow) undoSnow(); undoSnow = null; document.removeEventListener('visibilitychange', visible); window.removeEventListener('pageshow', visible); window.removeEventListener('storage', stored); if (root) { root.hidden = true; root.replaceChildren(); } },
        };
    }
    window.GameBoxChristmas = { create: create };
})();
