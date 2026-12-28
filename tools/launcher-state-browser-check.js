/* The homepage as a player's settings and storage change around it, in real headless Chrome:
   storage blocked by the browser, the sound switch shared with the games,
   Back from a game that changed settings, the names in "My records", the offer to claim guest records. Runs offline: every host but the
   local server is unresolvable, so nothing reaches Firebase.
     node tools/launcher-state-browser-check.js <chrome> */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const devtoolsPort = require('./helpers/devtools-port.js');

const root = path.resolve(__dirname, '..'), chrome = process.argv[2] || 'google-chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

// A signed-out account layer for the sign-in cases; other cases load the real js/net/net.js,
// which finds Firebase unreachable.
const NET_STUB = `{
    let user = null; const listeners = new Set(), clouds = {};
    const auth = { ok: true, authState: () => 'ready', currentUser: () => user, onAuth(fn) { listeners.add(fn); fn(user); return () => listeners.delete(fn); } };
    window.signInAs = uid => { user = uid && { uid, name: uid, email: uid + '@example.test', anon: false }; listeners.forEach(fn => fn(user)); };
    window.ArcadeAuth = auth; dispatchEvent(new CustomEvent('arcade-auth-ready'));
    window.ArcadeNet = { ...auth, isAdmin: async () => false, isVip: async () => false, field: { delete: () => null },
        profile: { get: async uid => clouds[uid] || null, save: async (uid, data) => { clouds[uid] = JSON.parse(JSON.stringify(data)); }, saveFields: async () => {} } };
    window.clouds = clouds; dispatchEvent(new CustomEvent('arcade-net-ready'));
}`;
let stubNet = false;
const server = http.createServer((request, response) => {
    if (stubNet && request.url === '/js/net/net.js') { response.writeHead(200, { 'Content-Type': 'text/javascript' }); response.end(NET_STUB); return; }
    const file = path.resolve(root, '.' + new URL(request.url, 'http://localhost').pathname);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { response.writeHead(404); response.end(); return; }
    response.writeHead(200, { 'Content-Type': (TYPES[path.extname(file)] || 'application/octet-stream') + '; charset=utf-8' });
    response.end(fs.readFileSync(file));
});

async function connect(profile) {
    const deadline = Date.now() + 40000;
    let port; while (!(port = devtoolsPort(path.join(profile, 'DevToolsActivePort')))) { assert.ok(Date.now() < deadline, 'Chrome did not start'); await pause(50); }
    const socket = new WebSocket('ws://127.0.0.1:' + port[0] + port[1]);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
    let id = 0; const pending = new Map(), listeners = [];
    socket.addEventListener('message', event => {
        const message = JSON.parse(String(event.data)), task = pending.get(message.id);
        if (!task) { listeners.forEach(fn => fn(message)); return; }
        pending.delete(message.id);
        if (message.error) task.reject(Error(message.error.message)); else task.resolve(message.result);
    });
    const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
        pending.set(++id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
    return { send, listeners, close: () => socket.close() };
}

// One page of its own, with the uncaught exceptions it has raised.
async function openPage(browser, base, { init } = {}) {
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
    const errors = [], send = (method, params) => browser.send(method, params, sessionId);
    browser.listeners.push(message => {
        if (message.sessionId === sessionId && message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    });
    await send('Runtime.enable'); await send('Page.enable');
    if (init) await send('Page.addScriptToEvaluateOnNewDocument', { source: init });
    const evaluate = async expression => {
        const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text);
        return result.value;
    };
    const until = async (expression, label) => {
        for (const deadline = Date.now() + 20000; Date.now() < deadline; await pause(50)) {
            try { if (await evaluate(expression)) return; } catch { /* navigating */ }
        }
        throw Error('Timed out: ' + label);
    };
    const go = async file => {
        await send('Page.navigate', { url: base + file });
        await until(`location.pathname === ${JSON.stringify(file)} && document.readyState === 'complete'`, file);
    };
    return { errors, evaluate, until, go, close: () => browser.send('Target.closeTarget', { targetId }) };
}

(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'gamebox-launcher-state-'));
    const child = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
        '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore', windowsHide: true });
    let browser;
    try {
        browser = await connect(profile);
        const subtitle = `document.getElementById('app-subtitle').textContent`;

        // Storage blocked (Chrome's "block all cookies", some private modes): every access throws.
        {
            const page = await openPage(browser, base, { init: `Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Access is denied', 'SecurityError'); } });` });
            await page.go('/index.html');
            assert.ok(await page.evaluate(`document.querySelectorAll('.game-card').length`) > 10, 'The homepage lists its games without storage');
            for (const lang of ['zh', 'en']) await page.evaluate(`document.querySelector('#lang-toggle [data-lang=${lang}]').click()`);
            const english = await page.evaluate(subtitle);
            await page.evaluate(`document.querySelector('#lang-toggle [data-lang=zh]').click()`);
            assert.notEqual(await page.evaluate(subtitle), english, 'The language still switches for this visit');
            assert.deepEqual(page.errors, [], 'No uncaught errors');
            await page.close();
        }

        // One sound switch: muting on the homepage or in a game holds in both.
        {
            const page = await openPage(browser, base);
            const homeMuted = `document.getElementById('sound-btn').classList.contains('is-muted')`;
            const games = [['/games/colour-ladder.html', 'ArcadeCommon'], ['/games/queens.html', 'PuzzleCommon']];
            await page.go('/index.html');
            assert.equal(await page.evaluate(homeMuted), false);
            await page.evaluate(`document.getElementById('sound-btn').click()`);
            for (const [file, shell] of games) {
                await page.go(file);
                assert.equal(await page.evaluate(shell + '.audio.isMuted()'), true, 'Muting on the homepage must silence ' + file);
            }
            await page.evaluate(`document.getElementById('sound-toggle').click()`);
            await page.go('/index.html');
            assert.equal(await page.evaluate(homeMuted), false, 'Unmuting in a game shows on the homepage');
            await page.go(games[0][0]); await page.evaluate(`document.getElementById('sound-toggle').click()`);
            await page.go('/index.html');
            assert.equal(await page.evaluate(homeMuted), true, 'Muting in a game shows on the homepage');
            await page.evaluate(`localStorage.setItem('gamebox:muted', '1')`);   // saved by an earlier version of the homepage
            await page.go('/index.html');
            assert.equal(await page.evaluate(homeMuted), true);
            await page.go(games[0][0]);
            assert.equal(await page.evaluate('ArcadeCommon.audio.isMuted()'), true, 'An older saved choice carries over');
            await page.evaluate('localStorage.clear()'); await page.close();
        }

        // Back from a game restores the homepage from memory: it must catch up with the
        // language and sound chosen in the game, and with the game just played.
        {
            const page = await openPage(browser, base);
            await page.go('/index.html');
            await page.evaluate(`localStorage.setItem('gamebox:lang', '"en"'); localStorage.setItem('gamebox:launcher-sort', 'recent')`);
            await page.go('/index.html');
            await page.evaluate(`window.restored = false; addEventListener('pageshow', event => { window.restored = event.persisted; }); document.querySelector('[data-game="colour-ladder"]').click()`);
            await page.until(`window.ArcadeCommon && document.readyState === 'complete' && document.getElementById('sound-toggle')`, 'the game');
            await page.evaluate(`document.querySelector('#lang-toggle [data-lang=zh]').click(); document.getElementById('sound-toggle').click()`);
            await page.evaluate('setTimeout(() => history.back(), 0)');
            await page.until(`location.pathname === '/index.html' && window.restored !== undefined`, 'the homepage again');
            if (await page.evaluate('window.restored')) {
                assert.equal(await page.evaluate(`document.documentElement.lang`), 'zh-Hant', 'The language chosen in the game');
                assert.equal(await page.evaluate(`document.getElementById('sound-btn').classList.contains('is-muted')`), true, 'The sound switch set in the game');
                assert.equal(await page.evaluate(`document.querySelector('.game-card').dataset.game`), 'colour-ladder', 'The game just played comes first');
            } else throw Error('Chrome did not restore the homepage from memory; this case was not exercised');
            assert.deepEqual(page.errors, []);
            await page.close();
        }

        // "My records": within a game no two rows carry the same name, difficulties are called what the
        // games call them, puzzles show their fastest time alone, and Sumbreak's from when it had board sizes join their difficulty.
        {
            const page = await openPage(browser, base), puzzles = ['queens', 'hashi', 'tango', 'zip', 'guards', 'nonogram', 'sudoku', 'patches', 'unshackle'];
            const levels = ['easy', 'normal', 'hard'], each = (...lists) => lists.reduce((all, list) => all.flatMap(a => list.map(b => a + b)), ['']);
            const scores = { 'colour-ladder': levels, 'bullet-storm': levels, 'night-market': ['run', 'default'], sleigh: ['ach_dragon', 'reach1', 'default'],
                'trash-toss': each(['cpu-'], ['office', 'living', 'park', 'arena', 'construction', 'truck'], ['-'], levels),
                'prime-zuma': [...each(['L'], [1, 2, 3, 4], ['-'], [1, 2, 3, 4, 5, 6]), ...each(['E-'], ['balanced', 'gnarly', 'blitz', 'hardPrimes'], ['-'], ['vortex', 'box', 'serpent', 'star', 'twin', 'tri', 'maze', 'duo', 'trine'])] };
            const saved = Object.fromEntries([
                ...puzzles.map(id => ['puzzleGames:solves:' + id, { byBucket: Object.fromEntries(each(['6x6:', '12x12:'], ['easy', 'medium', 'hard']).map(key => [key, 2])), best: Object.fromEntries(each(['6x6:', '12x12:'], ['easy', 'medium', 'hard']).map(key => [key, 61000])) }]),
                ['puzzleGames:solves:fuse', { byBucket: { '0x0:easy': 1, '0x0:medium': 7, '0x0:hard': 22, '3x3:easy': 3, '3x3:hard': 3, '4x4:easy': 1, '4x4:hard': 2 }, best: { '0x0:medium': 15000, '0x0:hard': 32000, '4x4:hard': 31000 } }],
                ...Object.entries(scores).map(([id, keys]) => ['arcadeGames:scores:' + id, { best: Object.fromEntries(keys.map(key => [key, 5])), recent: [] }]),
                ...each(['arcadeGames:beam:solo:n'], [...Array(16).keys()]).map(key => [key, { best: 1 }]),
                ['arcadeGames:prefs:rune-stones', { sandbox: Object.fromEntries(levels.map(key => [key, { bestTotal: 9, bestSpin: 9 }])), bestRounds: { easy: 3, hard: 4 }, bestSpin: { easy: 3, hard: 4 } }],
            ]);
            const rows = async lang => {
                await page.evaluate(`localStorage.setItem('arcadeGames:migratedAt', String(Date.now())); localStorage.setItem('gamebox:lang', '"${lang}"'); for (const [key, value] of Object.entries(${JSON.stringify(saved)})) localStorage.setItem(key, JSON.stringify(value))`);
                await page.go('/index.html'); await page.evaluate(`document.getElementById('drawer-records').click()`);
                return page.evaluate(`Object.fromEntries([...document.querySelectorAll('.rec-game')].map(game => [game.querySelector('.rec-game-name').textContent, [...game.querySelectorAll('.rec-group')].map(group => [...group.querySelectorAll('.rec-line')].map(row => [row.querySelector('.k').textContent, row.querySelector('.v').textContent]))]))`);
            };
            await page.go('/index.html');
            for (const [lang, medium, sumbreak] of [['en', 'Medium', [['Medium', '0:15'], ['Hard', '0:31']]], ['zh', '中等', [['中等', '0:15'], ['困難', '0:31']]]]) {
                const shown = await rows(lang); assert.equal(Object.keys(shown).length, puzzles.length + 1 + Object.keys(scores).length + 2, 'Every game with records is listed');
                for (const [game, groups] of Object.entries(shown)) for (const group of groups) assert.equal(new Set(group.map(row => row[0])).size, group.length, game + ' lists the same name twice: ' + group.map(row => row[0]).join(', '));
                assert.deepEqual(shown.Sumbreak, [sumbreak]);
                await page.go('/games/queens.html'); assert.equal(await page.evaluate(`document.querySelector('#difficulty-seg [data-value=medium]').textContent.trim()`), medium, 'The name the games use');
            }
            assert.deepEqual(page.errors, []); await page.evaluate('localStorage.clear()'); await page.close();
        }

        // Every sign-in offers the guest's unclaimed records, also a second one on the same page,
        // and an offer left open must not claim into whichever account came next.
        {
            stubNet = true;
            const page = await openPage(browser, base), prompt = `document.querySelector('.wip-gate-list')`;
            await page.go('/index.html');
            await page.evaluate(`localStorage.clear(); localStorage.setItem('arcadeGames:migratedAt', String(Date.now())); localStorage.setItem('arcadeGames:scores:colour-ladder', '{"best":{"default":10},"recent":[]}')`);
            await page.go('/index.html');
            await page.evaluate(`signInAs('a')`); await page.until(prompt, 'the first offer');
            await page.evaluate(`document.querySelector('.wip-gate-btn.stay').click(); signInAs(null)`);
            await page.evaluate(`signInAs('b')`); await page.until(prompt, 'an offer at the second sign-in');
            await page.evaluate(`signInAs(null); clouds.c = { recordsMigratedAt: Date.now(), name: 'c', games: { 'colour-ladder': { bests: { default: 3 } } } }; signInAs('c')`);
            await pause(300);
            await page.evaluate(`document.querySelector('.wip-gate-btn.go')?.click()`); await pause(300);
            assert.equal(await page.evaluate(`clouds.c.games['colour-ladder'].bests.default`), 3, 'An offer made to one account must not be claimed into another');
            assert.equal(await page.evaluate(prompt + ' === null'), true, 'The outdated offer is gone');
            await page.evaluate(`signInAs(null); signInAs('b')`); await page.until(prompt, 'the offer for the returning account');
            await page.evaluate(`document.querySelector('.wip-gate-btn.go').click()`);
            await page.until(`clouds.b.games['colour-ladder'].bests.default === 10`, 'the claimed record');
            assert.deepEqual(page.errors, []);
            await page.evaluate('localStorage.clear()'); await page.close();
            stubNet = false;
        }

        console.log('PASS: the homepage works without storage, shares one sound switch with the games, catches up after Back, names every record once and offers guest records at every sign-in.');
    } finally {
        if (browser) browser.close();
        child.kill(); server.close(); server.closeAllConnections();
        await pause(300);
        fs.rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
    }
})().catch(error => { console.error(error); process.exit(1); });
