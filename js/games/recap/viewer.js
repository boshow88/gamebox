/* Every slide of one member's recap as small previews, for the admin panel. Each frame is the
   real recap page without its account scripts: this file hands it the numbers instead. */
(function () {
    'use strict';
    window.GAMEBOX_RECAP_REVIEW = true;              // the framed page waits for start() (game.js)
    var ROOT = new URL('../../../', document.currentScript.src).href, page = null, run = 0;
    function source() {
        page = page || fetch(ROOT + 'games/recap.html').then(function (response) {
            if (!response.ok) throw new Error('recap page ' + response.status);
            return response.text();
        }).then(function (html) {
            return html.replace(/<link rel="(?:modulepreload|expect)"[^>]*>/g, '').replace(/<script type="module"[^>]*><\/script>/g, '')
                .replace('<head>', '<head><base href="' + ROOT + 'games/" target="_blank">');
        });
        page.catch(function () { page = null; });
        return page;
    }
    function frame(html, input, at) {
        var view = document.createElement('iframe');
        view.addEventListener('load', function () {
            if (!view.contentWindow || !view.contentWindow.GameBoxRecapPage) return;
            view.contentWindow.GameBoxRecapPage.start(input, at); view.dataset.ready = '1';
        });
        view.srcdoc = html;
        return view;
    }
    // One slide at full size; the page's own arrows go through the rest.
    function enlarge(html, input, at, text) {
        var box = document.createElement('dialog'), close = document.createElement('button');
        box.className = 'recap-dialog'; box.setAttribute('aria-label', input.name || 'Recap');
        close.type = 'button'; close.className = 'header-action'; close.textContent = text.close;
        function done() { box.close(); }
        close.addEventListener('click', done);
        box.addEventListener('click', function (event) { if (event.target === box) done(); });
        box.addEventListener('close', function () { Promise.allSettled(box.getAnimations().map(function (a) { return a.finished; })).then(function () { box.remove(); }); });
        var view = frame(html, input, at); view.title = input.name || 'Recap';
        box.append(close, view); document.body.append(box); box.showModal();
    }
    // input: what js/games/recap/story.js tells ({ uid, name, joined, birthday, numbers });
    // text: { page(n), close }.
    function show(root, input, locale, text) {
        var turn = ++run, total = window.GameBoxRecapStory.tell(input, locale).slides.length;
        return source().then(function (html) {
            if (turn !== run) return;
            root.replaceChildren.apply(root, Array.from({ length: total }, function (_, i) {
                var item = document.createElement('div'), open = document.createElement('button'), view = frame(html, input, i);
                item.className = 'recap-thumb';
                view.tabIndex = -1; view.setAttribute('aria-hidden', 'true');
                open.type = 'button'; open.setAttribute('aria-label', text.page(i + 1));
                open.addEventListener('click', function () { enlarge(html, input, i, text); });
                item.append(view, open);
                return item;
            }));
        });
    }
    function clear(root) { run++; root.replaceChildren(); }
    window.GameBoxRecapViewer = { show: show, clear: clear };
})();
