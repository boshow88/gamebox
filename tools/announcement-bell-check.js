/* The bell on the homepage and on game pages (js/announcement-bell.js) in real headless Chrome, with a made-up
   announcement server: when its dot lights and goes out, for a guest and for an account that reads
   on two devices; the list over a running game and on the homepage, where Back closes it; and that every game's top bar still holds the
   game's name on narrow phones, in the language chosen on the homepage. Offline.
     node tools/announcement-bell-check.js [/path/to/chrome] [--shots=<folder>] */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { openChrome } = require('./helpers/chrome.js');
const { serveSite } = require('./helpers/site-server.js');
const { until } = require('./helpers/page-actions.js');

const root = path.resolve(__dirname, '..'), args = process.argv.slice(2);
const bin = args.find(arg => !arg.startsWith('--')), shots = args.find(arg => arg.startsWith('--shots='))?.slice(8);

// ---------- the server: Firestore's answers for the four requests the bell makes ----------
const posts = [], profiles = {}, asked = [];
let down = false;
const wire = value => (Array.isArray(value) ? { arrayValue: { values: value.map(wire) } } : typeof value === 'number' ? { integerValue: String(value) } : typeof value === 'boolean' ? { booleanValue: value }
    : typeof value === 'string' ? (/^\d{4}-.*Z$/.test(value) ? { timestampValue: value } : { stringValue: value }) : { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, wire(v)])) } });
const NAME = 'projects/p/databases/(default)/documents/';
const publish = (id, at, zh, more = {}) => posts.unshift({ id, revision: 1, publishedAt: at, title: { zh, en: 'EN ' + zh }, body: { zh: zh + '的內文', en: 'Text' }, ...more });
function answer(request, url, body) {
    const what = url.pathname.split('/documents')[1], who = (request.headers.authorization || '').replace('Bearer ', '');
    asked.push(what);
    if (down) return [503, {}];
    if (what === '/announcement_meta/index') return [200, { fields: wire({ versions: Object.fromEntries(posts.map(p => [p.id, p.revision])) }).mapValue.fields }];
    if (what === ':runQuery') {
        const from = body.structuredQuery.startAt, start = from ? posts.findIndex(p => from.values[1].referenceValue.endsWith('/' + p.id)) + 1 : 0;
        const rows = posts.slice(start, start + body.structuredQuery.limit).map(({ id, ...rest }) => ({ document: { name: NAME + 'announcements/' + id, fields: wire(rest).mapValue.fields } }));
        return [200, rows.length ? rows : [{ readTime: 'x' }]];
    }
    if (what === '/profiles/' + who) return profiles[who] ? [200, { fields: wire(profiles[who]).mapValue.fields }] : [404, {}];
    if (what === ':commit') {
        const { update, updateTransforms } = body.writes[0];
        if (!update.name.endsWith('/profiles/' + who)) return [403, {}];
        for (const { fieldPath, maximum } of updateTransforms) {
            const [, field, id] = fieldPath.match(/^(\w+)\.`(.+)`$/), marks = (profiles[who] ||= {})[field] ||= {};
            marks[id] = Math.max(marks[id] || 0, Number(maximum.integerValue));
        }
        return [200, {}];
    }
    return [403, {}];
}
async function fixture(url, request) {
    if (url.pathname === '/blank') return { body: '<!DOCTYPE html>', type: 'text/html' };
    if (!url.pathname.startsWith('/firestore/')) return undefined;
    let text = '';
    for await (const piece of request) text += piece;
    const [status, body] = answer(request, url, text && JSON.parse(text));
    return { status, body: JSON.stringify(body), type: 'application/json' };
}
// The page's own account, as a check may name it.
const SETUP = `window.FIREBASE_CONFIG = { projectId: 'p', apiKey: 'k' };
window.GAMEBOX_ANNOUNCEMENTS_TARGET = { base: '/firestore/', account: async () => { const uid = localStorage.getItem('arcadeGames:activeScope'); return uid && uid !== 'guest' ? { uid, token: uid } : null; } };`;

// The homepage's switch in another tab: only another document's change reaches the page.
const CHOOSE = lang => `(f => { document.body.append(f); f.contentWindow.localStorage.setItem('gamebox:lang', '"${lang}"'); f.remove(); })(document.createElement('iframe'))`;

(async () => {
    const site = await serveSite({ answer: fixture, keep: true }), { base } = site;
    const page = await openChrome({ bin, scripts: [SETUP], flags: ['--mute-audio', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
    const size = (width, height, mobile) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile });
    const shot = async name => { if (shots) fs.writeFileSync(path.join(shots, name + '.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
    const key = async (name, code, text) => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: name, code: name === ' ' ? 'Space' : name, windowsVirtualKeyCode: code, text: type === 'keyDown' ? text : undefined }); };
    const game = async id => { await page.navigate(base + '/games/' + id + '.html'); await page.until(`!!document.querySelector('.news-bell')`, 'the bell on ' + id); };
    const lit = `document.querySelector('.news-bell').classList.contains('has-news')`, dark = `!${lit}`, open = `document.querySelectorAll('.news[open] .news-item').length > 0`, closed = `!document.querySelector('.news')`;
    // Moves the clock past the wait between two looks.
    const later = () => page.run(`(i => localStorage.setItem('gamebox:announcements:index', JSON.stringify({ ...i, at: i.at - 3e5 })))(JSON.parse(localStorage.getItem('gamebox:announcements:index')))`);
    // Looked and answered: the copy of the index is younger than the question.
    const looked = `(i => !!i && Date.now() - i.at < 3e5)(JSON.parse(localStorage.getItem('gamebox:announcements:index')))`;
    const fresh = () => page.run(`[...document.querySelectorAll('.news-item.is-new .news-title')].map(t => t.firstChild.data)`);
    const news = async () => { await page.press('.news-bell'); await page.until(open, 'the list'); };
    const shut = async () => { await page.press('.news-close'); await page.until(closed, 'the list is closed'); };
    try {
        await size(390, 844, true);
        // Not on a game page: its own look at the announcements could arrive during the first case.
        await page.navigate(base + '/blank');
        await page.run(`localStorage.setItem('gamebox:lang', '"zh"'); localStorage.setItem('arcadeGames:migratedAt', String(Date.now()))`);

        // A guest. Nothing published: no dot, and the list says so.
        await game('sudoku'); await page.until(looked, 'the page looked once'); assert.equal(await page.run(lit), false);
        assert.deepEqual(asked, ['/announcement_meta/index'], 'a page costs one small read'); asked.length = 0;
        await page.press('.news-bell'); await page.until(`document.querySelector('.news-status')?.textContent === '目前沒有公告。'`, 'an empty list'); await shut(); asked.length = 0;
        for (let i = 1; i <= 11; i++) publish('old' + i, `2026-12-${String(i).padStart(2, '0')}T00:00:00Z`, '舊公告 ' + i);
        publish('avatar', '2026-12-29T00:00:00Z', '首頁可以換大頭貼顏色');
        publish('launch', '2026-12-29T12:00:00Z', '《雪橇快遞》正式上線', { games: ['sleigh'], important: true });
        publish('zuma', '2026-12-30T00:00:00Z', '質數祖瑪可以收集成就了', { games: ['prime-zuma', 'sleigh', 'sudoku'] });
        publish('recap', '2027-01-01T00:00:00Z', '年度回顧開放了', { games: ['recap'], important: true, body: { zh: '看看你這一年玩了什麼、最常玩哪一款。', en: 'See your year.' } });
        await game('zip'); assert.deepEqual([await page.run(lit), asked.length], [false, 0], 'not again within five minutes, whichever game');
        await later(); await game('sudoku'); await page.until(lit, 'the dot lights'); await shot('bell');
        await game('prime-zuma'); assert.equal(await page.run(lit), true, 'lit at once on the next page, from the copy');

        // The list over a running game: it pauses, the dot goes out, posts keep their marks.
        await page.until(`!!document.querySelector('.ach-open')`, 'the trophy');
        assert.deepEqual(await page.run(`[...document.querySelector('.topbar-actions').children].map(e => e.classList[1] || e.id || e.className)`), ['ach-open', 'news-bell', 'sound-toggle']);
        await news(); await page.until(dark, 'opening the list puts the dot out'); await shot('list-phone');
        assert.equal((await fresh()).length, 5, 'the newest five'); assert.equal(await page.run(`document.querySelectorAll('.news-item[open]').length`), 1, 'the newest is open');
        // An important post has an icon at the right and no word: its game's, or GameBox's own. Titles and dates start in one line.
        assert.deepEqual(await page.run(`[...document.querySelectorAll('.news-item')].map(box => { const icon = box.querySelector('.news-mark'); return icon && [icon.getAttribute('aria-label'), icon.querySelectorAll('rect[fill]').length, icon.style.color]; })`),
            [['重要', 4, ''], null, ['重要', 0, 'rgb(239, 91, 91)'], null, null]);
        assert.equal(await page.run(`document.querySelector('.news-list').innerText.includes('重要')`), false);
        assert.equal(await page.run(`new Set([...document.querySelectorAll('.news-title, .news-item time')].map(line => { const text = document.createRange(); text.selectNodeContents(line); return Math.round(text.getBoundingClientRect().left); })).size`), 1);
        assert.deepEqual(await page.run(`[...document.querySelectorAll('.news-item[open] a')].map(a => [a.textContent, a.pathname])`), [['看我的回顧', '/games/recap.html']]);
        const box = await page.run(`(r => [r.left, r.right, r.bottom])(document.querySelector('.news').getBoundingClientRect())`);
        assert(box[0] === 16 && box[1] === 374 && box[2] < 844, 'the list is on the screen: ' + box);
        await page.run(`document.querySelectorAll('.news-item')[1].open = true`);
        await page.until(`document.querySelectorAll('.news-item')[1].querySelectorAll('a')[0].textContent === '雪橇快遞'`, 'links to the other games by name');
        assert.deepEqual(await page.run(`[...document.querySelectorAll('.news-item')[1].querySelectorAll('a')].map(a => a.pathname)`), ['/games/sleigh.html', '/games/sudoku.html'], 'not to the game being played');
        for (const count of [10, 15]) { await page.press('.news-more'); await page.until(`document.querySelectorAll('.news-item').length === ${count} && !document.querySelector('.news-more').disabled`, 'five earlier ones below'); }
        await key('Escape', 27); await page.until(closed, 'Esc closes it'); await later(); await game('hashi'); await page.until(looked, 'looked again'); assert.equal(await page.run(lit), false, 'stays out: all were shown');
        await news(); assert.equal((await fresh()).length, 3, 'the two that were opened are read, the others are still marked'); await shut();
        // Someone here for the first time: nothing published before today is news to them, only what comes after.
        const before = await page.run(`JSON.stringify(localStorage)`), published = posts.length;
        await page.navigate(base + '/blank'); await page.run(`localStorage.clear(); localStorage.setItem('gamebox:lang', '"zh"')`);
        await game('hashi'); await page.until(looked, 'the first look'); assert.equal(await page.run(lit), false, 'no dot on a first visit');
        await news(); assert.deepEqual(await fresh(), [], 'and no marks in the list'); await shut();
        publish('later', '2027-01-02T00:00:00Z', '新公告'); await later(); await game('zip'); await page.until(lit, 'what is published afterwards is news');
        posts.splice(0, posts.length - published);
        await page.navigate(base + '/blank'); await page.run(`localStorage.clear(); Object.entries(${before}).forEach(([key, value]) => localStorage.setItem(key, value))`);
        // A changed post is news again.
        posts.find(p => p.id === 'old3').revision = 2; await later(); await game('hashi'); await page.until(lit, 'a changed post lights it');

        // Offline: the list says so and the dot stays.
        down = true; await page.press('.news-bell'); await page.until(`document.querySelector('.news-status')?.textContent.startsWith('目前無法讀取')`, 'a plain word when offline'); await shut();
        assert.equal(await page.run(lit), true); down = false;

        // Everything can be marked as read at once, also the posts further down.
        await news(); assert((await fresh()).length > 0);
        await page.press('.news-all'); assert.deepEqual([await fresh(), await page.run(`document.querySelector('.news-all').hidden`), await page.run(lit)], [[], true, false]); await shut();
        assert.equal(await page.run(`Object.keys(JSON.parse(localStorage.getItem('gamebox:announcements:guest-reads'))).length`), 15);
        await news(); assert.equal(await page.run(`document.querySelector('.news-all').hidden`), true, 'nothing left to mark'); await shut();

        // The homepage: the same bell and marks. Back closes the list, and a link leaves without a dead step.
        const home = async () => { await page.navigate(base + '/index.html'); await page.until(`document.querySelectorAll('.game-card').length > 5 && document.querySelector('.news-bell').title !== ''`, 'the homepage'); };
        publish('home', '2027-01-01T12:00:00Z', '首頁也有鈴鐺', { games: ['darts'] });
        await later(); await home(); await page.until(lit, 'the homepage lights up'); assert.equal(await page.run(`document.getElementById('menu-btn').classList.contains('has-unread')`), false, 'not on the menu as well');
        for (const width of [320, 390]) {
            await size(width, 844, true); await page.until(`innerWidth === ${width}`, 'width ' + width);
            assert.deepEqual(await page.run(`(r => [document.documentElement.scrollWidth <= innerWidth, r('.header-actions').right <= innerWidth, r('.header-actions').left >= r('#menu-btn').right, r('.news-bell').top === r('#header-records').top])(q => document.querySelector(q).getBoundingClientRect())`), [true, true, true, true], 'the top of the homepage at ' + width);
        }
        await shot('home-phone'); const steps = await page.run('history.length');
        await news(); await page.until(dark, 'out'); await shot('home-list-phone'); assert.deepEqual(await fresh(), ['首頁也有鈴鐺']);
        await page.run('history.back()'); await page.until(closed, 'Back closes the list'); assert.equal(await page.run('location.pathname'), '/index.html');
        await news(); await shut(); await page.until('!history.state', 'closing takes its step away'); assert(await page.run('history.length') <= steps + 1);
        await size(1100, 800, false); await news(); await shot('home-list-computer'); await page.run(`document.querySelectorAll('.news-item')[0].open = true`);
        await page.press('.news-links a'); await page.until(`location.pathname === '/games/darts.html' && document.readyState === 'complete'`, 'the linked game');
        await page.run('history.back()'); await page.until(`location.pathname === '/index.html' && !history.state && ${closed}`, 'Back from the game is the plain homepage');
        // A post can lead to the achievements: on the homepage they open over it, from a game the homepage opens with them.
        const badges = `document.querySelector('.modal-card .rec-tab:nth-child(2)')?.getAttribute('aria-pressed') === 'true' && document.querySelectorAll('.modal-card .ach-game').length > 0`;
        posts.find(p => p.id === 'home').games = ['achievements']; await later(); await home(); await page.run('window.__same = true'); await news();
        await page.run(`document.querySelectorAll('.news-item')[0].open = true`); assert.equal(await page.run(`document.querySelector('.news-links a').textContent`), '看成就');
        await page.press('.news-links a'); await page.until(`${badges} && ${closed}`, 'the achievements in place of the list'); assert.equal(await page.run('window.__same'), true, 'the homepage was not loaded again');
        await page.run('history.back()'); await page.until(`!document.querySelector('.modal-card') && !history.state`, 'Back closes them and leaves the plain homepage'); assert.equal(await page.run('window.__same'), true);
        await game('hashi'); await news(); await page.run(`document.querySelectorAll('.news-item')[0].open = true`); await page.press('.news-links a');
        await page.until(`location.pathname === '/index.html' && ${badges}`, 'the homepage opens with the achievements'); assert.equal(await page.run('location.hash'), '', 'a reload does not open them again');
        await size(390, 844, true); posts.splice(posts.findIndex(p => p.id === 'home'), 1);

        // An account: its marks are in the profile, so what was seen on one device is out on the other.
        await page.run(`localStorage.setItem('arcadeGames:activeScope', 'uid-a')`); await later(); await game('zip'); await page.until(lit, 'a guest\'s marks are not the account\'s');
        await news(); await page.until(dark, 'out'); await shut();
        for (const [kind, count] of [['announcementSeen', 15], ['announcementReads', 1]]) await until(() => Object.keys(profiles['uid-a']?.[kind] || {}).length === count, kind + ' reached the account');
        publish('late', '2027-01-02T00:00:00Z', '又一則'); profiles['uid-a'].announcementSeen.late = 1;      // seen on the other device
        asked.length = 0; await later(); await game('zip'); await page.until(looked, 'looked'); await until(() => asked.includes('/profiles/uid-a'), 'asked the account first'); assert.equal(await page.run(lit), false);
        asked.length = 0; await later(); await game('queens'); await page.until(looked, 'looked'); assert.deepEqual(asked, ['/announcement_meta/index'], 'nothing new: the account is not asked');
        await page.run(`localStorage.setItem('arcadeGames:activeScope', 'guest')`);

        // A run in progress pauses and its keys sleep behind the list.
        await size(1100, 800, false); await game('colour-ladder'); await page.press('#overlay-btn');
        await page.until(`document.getElementById('overlay').hidden`, 'a run'); await news(); await shot('list-computer');
        assert.equal(await page.run(`document.getElementById('overlay').hidden`), false, 'the run is paused');
        await page.run(`document.querySelector('.news-list').focus()`); await key('p', 80, 'p');
        assert.equal(await page.run(`document.getElementById('overlay').hidden`), false, 'P does nothing behind the list');
        for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: 200, y: 500, button: 'left', clickCount: 1 });
        await page.until(closed, 'a press beside the list closes it');

        // Every game: the bell is there, everything is on one line and on the screen, the name can be read.
        const games = fs.readdirSync(path.join(root, 'games')).filter(f => /js\/(arcade|puzzle)\.js/.test(fs.readFileSync(path.join(root, 'games', f), 'utf8'))).map(f => f.slice(0, -5));
        const wrong = [];
        for (const id of games) {
            await size(390, 844, true); await game(id);
            for (const lang of ['zh', 'en']) for (const width of [390, 360]) {
                await size(width, 780, true); await page.run(CHOOSE(lang));
                await page.until(`innerWidth === ${width} && document.documentElement.lang.startsWith('${lang}')`, 'the page at ' + width);
                const [bar, name, group, sideways] = await page.run(`(() => { const s = q => document.querySelector(q), r = e => e.getBoundingClientRect(), t = [...s('.game-title').children].find(e => !e.matches('.game-icon')) || s('.game-title');
                    const all = [s('.back-link'), t, s('.topbar-actions')].map(r); return [Math.max(...all.map(a => a.top)) < Math.min(...all.map(a => a.bottom)), [t.textContent.trim(), t.scrollWidth - t.clientWidth], r(s('.topbar-actions')).right, document.documentElement.scrollWidth > innerWidth]; })()`);
                if (!bar || group > width || sideways || name[1] > 0) wrong.push(`${id} ${lang} ${width}: ${bar ? '' : 'two lines; '}${sideways || group > width ? 'sticks out; ' : ''}${name[1] > 0 ? `"${name[0]}" is ${name[1]} px short` : ''}`);
                if (width === 360) await shot(`bar-${id}-${lang}`);
            }
        }
        assert.deepEqual(wrong, []);
        console.log(`PASS: the bell's dot, list and marks for guests and accounts, on the homepage and in games, a paused run behind it, and the top bar of ${games.length} games`);
    } finally { await page.close(); await site.close(); }
})().catch(error => { console.error(error); process.exit(1); });
