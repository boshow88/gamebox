/*
 * The bell at the top right of the homepage and of every game page: the announcements in a small
 * list (docs/site/announcements.md, "The bell"). js/launcher.js and js/shell-core.js mount it.
 *
 * Its dot lights for announcements this player has not been shown and goes out when the list is
 * opened, on whichever page. Inside the list an announcement keeps its own mark until opened.
 *
 * It asks only when the page opens or is returned to, at most every CHECK_MS on a device, and
 * reads one small document (plus the player's own marks when that one has something new). Plain
 * requests: most puzzle pages don't load the Firestore library.
 */
(function (global) {
    'use strict';
    const CHECK_MS = 300_000, PAGE = 5, MOST = 400;      // MOST: Firestore takes 500 changes in one write
    // The account's marks are a copy; the profile has the real ones.
    const INDEX = 'gamebox:announcements:index', ACCOUNT = 'gamebox:announcements:account';
    const GUEST = { reads: 'gamebox:announcements:guest-reads', seen: 'gamebox:announcements:guest-seen' };
    const FIELD = { reads: 'announcementReads', seen: 'announcementSeen' };

    // ---------- what is asked and answered (no page needed) ----------

    const documents = projectId => 'projects/' + projectId + '/databases/(default)/documents';
    function numbers(value) {
        const result = Object.create(null);
        for (const [id, n] of Object.entries(value && typeof value === 'object' ? value : {})) if (Number.isSafeInteger(n) && n > 0) result[id] = n;
        return result;
    }
    // Firestore's REST form of a value, as plain JavaScript.
    function plain(value) {
        if (!value) return null;
        if (value.mapValue) return fields(value.mapValue);
        if (value.arrayValue) return (value.arrayValue.values || []).map(plain);
        if ('integerValue' in value) return Number(value.integerValue);
        return value.stringValue ?? value.booleanValue ?? value.timestampValue ?? null;
    }
    function fields(holder) { return Object.fromEntries(Object.entries(holder.fields || {}).map(([key, value]) => [key, plain(value)])); }
    function post(document) { return { ...fields(document), id: document.name.split('/').pop(), name: document.name }; }

    // Newest first; `after` is the last post already here.
    function listQuery(after) {
        const by = fieldPath => ({ field: { fieldPath }, direction: 'DESCENDING' });
        return { structuredQuery: {
            from: [{ collectionId: 'announcements' }],
            where: { fieldFilter: { field: { fieldPath: 'published' }, op: 'EQUAL', value: { booleanValue: true } } },
            orderBy: [by('publishedAt'), by('__name__')], limit: PAGE,
            ...(after ? { startAt: { values: [{ timestampValue: after.publishedAt }, { referenceValue: after.name }], before: false } } : {})
        } };
    }
    // Adds marks to the player's own profile. The larger revision stays, whatever arrives last.
    function marksCommit(projectId, uid, kind, versions) {
        return { writes: [{
            update: { name: documents(projectId) + '/profiles/' + uid, fields: {} }, updateMask: { fieldPaths: [] },
            updateTransforms: Object.entries(versions).slice(0, MOST).map(([id, revision]) => (
                { fieldPath: FIELD[kind] + '.`' + id + '`', maximum: { integerValue: String(revision) } }))
        }] };
    }
    const below = (marks, id, revision) => !(marks[id] >= revision);
    const unread = (marks, id, revision) => below(marks.reads, id, revision);
    // The announcements the dot is for: neither read nor shown in the list yet.
    function news(versions, marks) {
        return Object.fromEntries(Object.entries(versions).filter(([id, revision]) => unread(marks, id, revision) && below(marks.seen, id, revision)));
    }

    if (typeof document === 'undefined') { module.exports = { listQuery, marksCommit, post, fields, news, documents, FIELD, PAGE }; return; }

    // ---------- this device and this player ----------

    const root = new URL('../', document.currentScript.src);
    function stored(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (_) { return null; } }
    function keep(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { memory[key] = value; } }
    const memory = {}, read = key => memory[key] ?? stored(key);     // memory: storage is blocked, so for this visit only
    // Whose records this device holds now (js/cloud-sync.js): a uid, or null for a guest.
    function member() {
        let scope = null;
        try { scope = localStorage.getItem('arcadeGames:activeScope'); } catch (_) { /* a guest */ }
        return scope && scope !== 'guest' ? scope : null;
    }
    // An account's marks are unknown on this device until its profile has been read once.
    function known() { const uid = member(), copy = uid && read(ACCOUNT); return !uid || !!copy && copy.uid === uid; }
    function marks() {
        const uid = member(), copy = uid && read(ACCOUNT);
        const from = uid ? (copy && copy.uid === uid ? copy : {}) : { reads: read(GUEST.reads), seen: read(GUEST.seen) };
        return { reads: numbers(from.reads), seen: numbers(from.seen) };
    }
    function addMarks(kind, versions) {
        const uid = member(), now = marks();
        for (const id of Object.keys(versions)) if (below(now[kind], id, versions[id])) now[kind][id] = versions[id];
        if (uid) keep(ACCOUNT, { uid, ...now }); else keep(GUEST[kind], now[kind]);
    }

    // ---------- requests ----------

    // By itself it asks only on the published site; a check names its own server.
    const target = global.GAMEBOX_ANNOUNCEMENTS_TARGET || null;
    const asks = !!target || ['gamebox-play.pages.dev', 'boshow88.github.io'].includes(location.hostname);
    const base = target ? target.base : 'https://firestore.googleapis.com/v1/';
    let config = null;
    function settings() {
        return config ||= new Promise((resolve, reject) => {
            if (global.FIREBASE_CONFIG) { resolve(global.FIREBASE_CONFIG); return; }
            const script = document.createElement('script');
            script.src = new URL('js/firebase-config.js', root);
            script.onload = () => resolve(global.FIREBASE_CONFIG);
            script.onerror = () => { config = null; reject(Error('announcements/unavailable')); };
            document.head.append(script);
        });
    }
    async function account() {
        if (target && target.account) return target.account();
        const { getAnalyticsAuth } = await import(new URL('js/net/analytics-auth.mjs', root));
        const user = (await getAnalyticsAuth()).currentUser;
        return user && !user.isAnonymous ? { uid: user.uid, token: await user.getIdToken() } : null;
    }
    async function ask(path, { body, token, query = '' } = {}) {
        const { projectId, apiKey } = await settings();
        const response = await fetch(base + documents(projectId) + path + '?key=' + encodeURIComponent(apiKey) + query, {
            ...(body ? { method: 'POST', body: JSON.stringify(body), keepalive: true } : {}), cache: 'no-store',
            headers: token ? { Authorization: 'Bearer ' + token } : {}
        });
        if (response.status === 404) return null;       // nothing published yet, or a profile not made yet
        if (!response.ok) throw Error('announcements/' + response.status);
        return response.json();
    }
    async function fetchIndex() {
        const document = await ask('/announcement_meta/index');
        const versions = numbers(document && fields(document).versions);
        // To someone here for the first time nothing is news: only what is published from now on.
        const newcomer = !read(INDEX) && !member() && !read(GUEST.reads) && !read(GUEST.seen);
        keep(INDEX, { at: Date.now(), versions });
        if (newcomer) addMarks('reads', versions);
        return versions;
    }
    // The account's marks, which another device may have added to.
    async function fetchMarks() {
        const uid = member(), who = uid && await account();
        if (!who || who.uid !== uid) return;
        const document = await ask('/profiles/' + uid, { token: who.token, query: Object.values(FIELD).map(name => '&mask.fieldPaths=' + name).join('') });
        if (member() !== uid) return;
        const profile = document ? fields(document) : {};
        for (const kind of Object.keys(FIELD)) addMarks(kind, numbers(profile[FIELD[kind]]));
    }
    // Kept here at once and sent to the account; a failed send only means another device still shows it.
    async function save(kind, versions) {
        const uid = member();
        if (!Object.keys(versions).length) return;
        addMarks(kind, versions); paint();
        if (!uid) return;
        try {
            const who = await account();
            if (who && who.uid === uid) await ask(':commit', { body: marksCommit((await settings()).projectId, uid, kind, versions), token: who.token });
        } catch (_) { /* offline */ }
    }

    // ---------- the bell ----------

    const WORDS = {
        zh: { title: '公告', fresh: '公告，有新消息', close: '關閉', loading: '正在讀取…', empty: '目前沒有公告。', error: '目前無法讀取公告，請稍後再試。',
            more: '看更早的公告', readAll: '全部標為已讀', open: '前往遊戲', recap: '看我的回顧', achievements: '看成就', important: '重要', unread: '未讀' },
        en: { title: 'Announcements', fresh: 'Announcements, something new', close: 'Close', loading: 'Loading…', empty: 'No announcements yet.', error: 'Announcements are unavailable. Please try again later.',
            more: 'Earlier announcements', readAll: 'Mark all as read', open: 'Open game', recap: 'See my recap', achievements: 'See achievements', important: 'Important', unread: 'Unread' }
    };
    const language = () => (document.documentElement.lang.startsWith('zh') ? 'zh' : 'en'), word = (key, lang = language()) => WORDS[lang][key];
    const localized = (text, lang) => (text && (text[lang] || text[lang === 'zh' ? 'en' : 'zh'])) || '';
    function part(tag, className, text) { const node = document.createElement(tag); if (className) node.className = className; if (text != null) node.textContent = text; return node; }
    const drawn = inner => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
    let bell = null, shown = null;

    function paint() {
        if (!bell) return;
        const index = read(INDEX), fresh = !!index && known() && Object.keys(news(numbers(index.versions), marks())).length > 0;
        const label = word(fresh ? 'fresh' : 'title');
        if (bell.classList.contains('has-news') !== fresh) bell.classList.toggle('has-news', fresh);
        if (bell.title !== label) { bell.title = label; bell.setAttribute('aria-label', label); }
    }
    async function check() {
        const index = read(INDEX), age = index ? Date.now() - index.at : Infinity, recent = age >= 0 && age < CHECK_MS;
        if (!asks || document.hidden || (recent && known())) return;
        try {
            const versions = recent ? numbers(index.versions) : await fetchIndex();
            // Something new to this device may have been read on another one: ask before lighting up.
            if (member() && Object.keys(news(versions, marks())).length) await fetchMarks();
        } catch (_) { /* offline: as it was */ }
        paint();
    }

    let catalog = null;
    // js/game-catalog.js, only for a post that shows a game.
    function games() {
        return catalog ||= (global.GameBoxCatalog ? Promise.resolve() : new Promise(resolve => {
            const script = document.createElement('script');
            script.src = new URL('js/game-catalog.js', root); script.onload = script.onerror = resolve;
            document.head.append(script);
        })).then(() => global.GameBoxCatalog || null);
    }
    const gameName = (id, lang) => games().then(list => (list ? list.name(id, lang === 'zh') : id));
    const here = location.pathname.split('/').pop().replace(/\.html$/, '');
    // The homepage's older ids for two games are their old addresses, which lead on to the new ones.
    const PAGE_OF = { memory: 'impressions', fuse: 'sumbreak' };
    const pagesOf = item => (Array.isArray(item.games) ? item.games : [item.game]).filter(id => /^[a-z0-9-]{1,80}$/.test(id || '')).map(id => PAGE_OF[id] || id);
    // An important post is told apart by its icon alone: its game's, or GameBox's own mark when it
    // is not about one game. At the right, so every title starts in the same place.
    const GAMEBOX = '<svg viewBox="10 10 28 28" aria-hidden="true"><rect x="12" y="12" width="10" height="10" rx="2.5" fill="#6ea8fe"/><rect x="26" y="12" width="10" height="10" rx="2.5" fill="#37d399"/><rect x="12" y="26" width="10" height="10" rx="2.5" fill="#f5a623"/><rect x="26" y="26" width="10" height="10" rx="2.5" fill="#d9544e"/></svg>';
    function mark(item, lang) {
        const pages = pagesOf(item), list = global.GameBoxCatalog, game = pages.length === 1 && list && list.find(pages[0]);
        const icon = part('span', 'news-mark');
        icon.setAttribute('role', 'img'); icon.setAttribute('aria-label', word('important', lang));
        icon.innerHTML = game ? list.iconSvg(game.icon) : GAMEBOX;
        if (game) icon.style.color = game.color;
        return icon;
    }
    // Places of the site a post can lead to besides the games. The homepage opens some of them itself (`options.places`).
    const PLACES = { recap: 'games/recap.html', achievements: 'index.html#achievements' };
    let places = {}, shutList = null;
    function links(item, lang) {
        const row = part('div', 'news-links'), pages = pagesOf(item).filter(id => id !== here);
        for (const id of pages) {
            const place = PLACES[id], link = part('a', '', word(place ? id : 'open', lang));
            link.href = new URL(place || 'games/' + id + '.html', root);
            if (places[id]) link.addEventListener('click', e => {
                if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;     // a new tab, as asked
                e.preventDefault(); if (shutList) shutList(); places[id]();
            });
            if (!place && pages.length > 1) gameName(id, lang).then(name => { link.textContent = name; });
            row.append(link);
        }
        return row;
    }
    // One post as every player sees it; the admin panel's preview too (js/admin/announcements.js).
    function draw(item, { fresh = false, lang = language() } = {}) {
        const box = part('details', 'news-item' + (fresh ? ' is-new' : '')), head = part('summary');
        const at = new Date(item.publishedAt), year = at.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' };
        const when = part('time', '', at.toLocaleDateString(lang === 'zh' ? 'zh-TW' : 'en-US', { ...year, month: lang === 'zh' ? 'long' : 'short', day: 'numeric' }));
        when.dateTime = item.publishedAt;
        const title = part('span', 'news-title', localized(item.title, lang));
        if (fresh) title.append(part('span', 'news-unread', word('unread', lang)));
        head.append(title, when);
        if (item.important) head.append(mark(item, lang));
        const body = part('div', 'news-body'), row = links(item, lang);
        body.append(part('p', '', localized(item.body, lang)));
        if (row.childNodes.length) body.append(row);
        box.append(head, body);
        return box;
    }
    function entry(item) {
        const box = draw(item, { fresh: unread(marks(), item.id, item.revision) });
        // Its mark stays while it is being read, so it can still be found; it is gone next time.
        box.addEventListener('toggle', () => { if (box.open && unread(marks(), item.id, item.revision)) save('reads', { [item.id]: item.revision }); });
        return box;
    }

    function open(options, onClose) {
        const dialog = part('dialog', 'news');
        if (shown || !dialog.showModal) return;
        const head = part('div', 'news-head'), title = part('h2', '', word('title')), close = part('button', 'news-close');
        const list = part('div', 'news-list'), status = part('p', 'news-status', word('loading')), more = part('button', 'news-more', word('more'));
        const all = part('button', 'news-all', word('readAll')); all.type = 'button';
        title.id = 'news-title'; title.tabIndex = -1; dialog.setAttribute('aria-labelledby', title.id);
        close.type = more.type = 'button'; close.setAttribute('aria-label', word('close')); close.innerHTML = drawn('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>');
        status.setAttribute('role', 'status'); more.hidden = all.hidden = true;
        head.append(title, all, close); list.append(status, more); dialog.append(head, list);

        // Every post known here, also those further down than the list has been read.
        const unopened = () => { const now = marks(); return Object.fromEntries(Object.entries(numbers((read(INDEX) || {}).versions)).filter(([id, revision]) => unread(now, id, revision))); };
        all.addEventListener('click', () => {
            save('reads', unopened()); all.hidden = true; title.focus();
            for (const box of list.querySelectorAll('.is-new')) { box.classList.remove('is-new'); box.querySelector('.news-unread').remove(); }
        });
        let last = null;
        async function load() {
            more.disabled = true;
            try {
                const first = !last;
                const [rows, versions] = await Promise.all([ask(':runQuery', { body: listQuery(last) }),
                    first ? fetchIndex() : null, first ? fetchMarks().catch(() => {}) : null]);
                if (shown !== dialog) return;
                const items = rows.filter(row => row.document).map(row => post(row.document));
                if (items.some(item => item.important)) { await games(); if (shown !== dialog) return; }
                const entries = items.map(entry);
                list.append(...entries, more);
                last = items.at(-1) || last;
                status.textContent = last ? '' : word('empty');
                more.hidden = items.length < PAGE;
                if (first) {
                    save('seen', news({ ...versions, ...Object.fromEntries(items.map(item => [item.id, item.revision])) }, marks()));
                    const newest = entries.find(box => box.classList.contains('is-new'));
                    if (newest) newest.open = true;
                    all.hidden = !Object.keys(unopened()).length;
                }
            } catch (_) { if (shown === dialog) status.textContent = word('error'); }
            more.disabled = false;
        }
        // Below the bell, and never past the window's edges.
        function place() {
            const at = bell.getBoundingClientRect(), group = bell.parentElement.getBoundingClientRect(), wide = document.documentElement.clientWidth;
            dialog.style.top = Math.max(8, at.bottom + 10) + 'px';
            dialog.style.right = (wide <= 480 ? 16 : Math.max(16, wide - group.right)) + 'px';
        }
        function shut() {
            if (shown !== dialog) return;
            shown = shutList = null; dialog.close(); global.removeEventListener('resize', place);
            Promise.allSettled(dialog.getAnimations().map(a => a.finished)).then(() => dialog.remove());
            if (options.closed) options.closed(shut);
            onClose();
        }
        more.addEventListener('click', load);
        close.addEventListener('click', shut);
        dialog.addEventListener('click', e => {
            const box = dialog.getBoundingClientRect();
            if (e.target === dialog && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)) shut();
        });
        dialog.addEventListener('close', shut);       // Esc, or Back on Android
        shown = dialog; shutList = shut;
        document.body.append(dialog);
        global.addEventListener('resize', place);
        place(); dialog.showModal(); if (options.opened) options.opened(shut);
        load();
    }

    // The game's keys sleep while the list is up; Tab, Esc, Enter and Space are the browser's own.
    global.addEventListener('keydown', e => { if (shown) e.stopImmediatePropagation(); }, true);

    // In a group of buttons; the homepage has its own button in place already (`options.bell`) and
    // is told when the list opens and closes, so Back closes it. `options.places`: what the page opens itself, by its name in PLACES.
    function mount(group, options = {}) {
        if (bell || !group) return;
        places = options.places || {};
        bell = options.bell || part('button', 'sound-toggle news-bell'); bell.type = 'button'; bell.setAttribute('aria-haspopup', 'dialog');
        if (!options.bell) bell.innerHTML = drawn('<path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="M3.3 15.3A1 1 0 0 0 4 17h16a1 1 0 0 0 .7-1.7C19.4 14 18 12.5 18 8A6 6 0 0 0 6 8c0 4.500-1.400 6-2.700 7.300"/>');
        // Enter and Space press the button; they must not also start a run.
        bell.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });
        bell.addEventListener('click', e => {
            const pointer = e.detail > 0;
            global.dispatchEvent(new Event('gamebox:pause'));     // js/arcade.js: a run that can pause does
            open(options, () => { if (pointer) bell.blur(); });            // the keys go back to the game, not to this button
        });
        if (!options.bell) group.prepend(bell);      // a game's trophy goes before it (js/achievements.js)
        new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
        document.addEventListener('visibilitychange', () => { if (!document.hidden) { paint(); check(); } });
        global.addEventListener('pageshow', e => { if (e.persisted) { paint(); check(); } });
        global.addEventListener('storage', e => { if (e.key && e.key.startsWith('gamebox:announcements:')) paint(); });
        paint(); check();
    }
    // The homepage reads the whole profile anyway, and an account can come and go while it is open.
    function update(uid, profile) {
        if (uid && uid === member()) for (const kind of Object.keys(FIELD)) addMarks(kind, numbers(profile && profile[FIELD[kind]]));
        paint();
    }
    global.GameBoxBell = { mount, update, draw, mark, localized };
})(typeof window === 'undefined' ? globalThis : window);
