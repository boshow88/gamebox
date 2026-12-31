/*
 * The line at the foot of every game page, as on the homepage: the feedback box and the other
 * language. js/shell-core.js mounts it, so a new game has it too. It goes at the end of the
 * page's .game-shell (or <main>), or where the page has [data-site-footer].
 *
 * The feedback box opens over the game with this game chosen already. What it needs
 * (js/feedback.js, the game list, the connection) loads when it is first pressed.
 */
(function (global) {
    'use strict';
    if (typeof document === 'undefined') return;
    const WORDS = { zh: { feedback: '意見箱', other: 'English' }, en: { feedback: 'Feedback', other: '中文' } };
    const root = new URL('../', document.currentScript.src);
    const here = location.pathname.split('/').pop().replace(/\.html$/, '');
    let i18n = null, shown = null;

    function part(tag, className, text) { const node = document.createElement(tag); if (className) node.className = className; if (text != null) node.textContent = text; return node; }
    function script(file, ready) {
        return ready() ? Promise.resolve() : new Promise((resolve, reject) => {
            const node = document.createElement('script');
            node.src = new URL(file, root); node.onload = resolve;
            node.onerror = () => { node.remove(); reject(Error('footer/unavailable')); };
            document.head.append(node);
        });
    }
    function sheet(file) {
        const href = new URL(file, root).href;
        if ([...document.styleSheets].some(known => known.href === href)) return Promise.resolve();
        return new Promise((resolve, reject) => {
            const node = document.createElement('link');
            node.rel = 'stylesheet'; node.href = href; node.onload = resolve;
            node.onerror = () => { node.remove(); reject(Error('footer/unavailable')); };
            document.head.append(node);
        });
    }
    // window.ArcadeNet, which most puzzle pages don't load. Its answer may be that there is no connection.
    function net() {
        if (global.ArcadeNet) return Promise.resolve(global.ArcadeNet);
        const ready = new Promise(resolve => global.addEventListener('arcade-net-ready', () => resolve(global.ArcadeNet), { once: true }));
        return script('js/firebase-config.js', () => global.FIREBASE_CONFIG).then(() => import(new URL('js/net/net.js', root))).then(() => global.ArcadeNet || ready);
    }
    function member() {
        try { return ![null, 'guest'].includes(localStorage.getItem('arcadeGames:activeScope')); } catch (_) { return false; }
    }

    async function write() {
        await Promise.all([sheet('css/feedback.css'), script('js/feedback.js', () => global.GameBoxFeedback), script('js/game-catalog.js', () => global.GameBoxCatalog)]);
        const list = global.GameBoxCatalog, zh = i18n.locale() === 'zh', game = list.find(here), dialog = part('dialog', 'ask feedback-window');
        if (shown || !dialog.showModal) return;
        global.dispatchEvent(new Event('gamebox:pause'));     // js/arcade.js: a run that can pause does
        const connection = net().catch(() => null);
        const form = global.GameBoxFeedback.form({ lang: zh ? 'zh' : 'en', member: member(), games: list.GAMES.map(item => [item.card || item.id, list.name(item.id, zh)]), game: game && (game.card || game.id),
            whenNet: then => connection.then(then), toast: text => global.GameBoxCore.toast.show(text), failed: text => { status.textContent = text; } });
        const card = part('div', 'ask-card'), status = part('p', 'feedback-error'), title = part('h2', 'ask-title', form.title), row = part('div', 'ask-actions');
        const cancel = part('button', 'btn', form.cancel), send = part('button', 'btn btn-primary', form.send);
        title.id = 'feedback-title'; title.tabIndex = -1; title.autofocus = true;    // no keyboard over it before it has been read
        dialog.setAttribute('aria-labelledby', title.id);
        cancel.type = send.type = 'button'; status.setAttribute('role', 'status');
        row.append(cancel, send); card.append(title, ...form.parts, status, row); dialog.append(card);
        function shut() {
            if (shown !== dialog) return;
            shown = null; title.id = ''; dialog.close();
            Promise.allSettled(dialog.getAnimations().map(a => a.finished)).then(() => dialog.remove());
        }
        cancel.addEventListener('click', shut);
        send.addEventListener('click', () => { status.textContent = ''; form.submit(send, () => shown === dialog, shut); });
        dialog.addEventListener('click', e => { if (e.target === dialog && !form.written()) shut(); });      // a slip beside it keeps what was written
        dialog.addEventListener('close', shut);       // Esc, or Back on Android
        shown = dialog; document.body.append(dialog); dialog.showModal();
    }

    // The game's keys sleep while something is written; Tab, Esc and the letters are the browser's own.
    global.addEventListener('keydown', e => { if (shown) e.stopImmediatePropagation(); }, true);

    // `language`: { locale(), setLocale(name), subscribe(fn) }
    function mount(language) {
        const slot = document.querySelector('[data-site-footer]') || document.querySelector('.game-shell') || document.querySelector('main');
        if (i18n || !slot) return;
        i18n = language;
        const footer = part('footer', 'site-footer', '© 2026 GameBox '), dot = () => { const node = part('span', '', '·'); node.setAttribute('aria-hidden', 'true'); return node; };
        const feedback = part('button', 'footer-link'), other = part('button', 'footer-link');
        feedback.type = other.type = 'button'; feedback.id = 'footer-feedback'; other.id = 'footer-lang';
        footer.append(dot(), feedback, dot(), other);
        function paint() {
            const zh = i18n.locale() === 'zh', words = WORDS[zh ? 'zh' : 'en'];
            feedback.textContent = words.feedback;
            other.textContent = words.other; other.lang = zh ? 'en' : 'zh-Hant';
        }
        for (const button of [feedback, other]) {
            // Enter and Space press the button; they must not also start a run.
            button.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });
            button.addEventListener('click', e => { if (e.detail > 0) button.blur(); });      // the keys go back to the game
        }
        feedback.addEventListener('click', () => {
            write().catch(() => global.GameBoxCore.toast.show(i18n.locale() === 'zh' ? '目前無法開啟，請稍後再試。' : 'Unavailable right now. Please try again later.'));
        });
        // The page is longer in one language than in the other: the button stays under the finger.
        other.addEventListener('click', () => {
            const top = other.getBoundingClientRect().top;
            i18n.setLocale(i18n.locale() === 'zh' ? 'en' : 'zh');
            global.scrollBy({ top: other.getBoundingClientRect().top - top, behavior: 'instant' });
        });
        i18n.subscribe(paint); paint();
        slot.append(footer);
    }
    global.GameBoxFooter = { mount };
})(typeof window === 'undefined' ? globalThis : window);
