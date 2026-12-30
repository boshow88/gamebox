/* The homepage as a player's settings and storage change around it, in real headless Chrome:
   storage blocked by the browser, the sound switch shared with the games,
   Back from a game that changed settings, the names in "Records & achievements", the offer to claim guest records. Runs offline: every host but the
   local server is unresolvable, so nothing reaches Firebase.
     node tools/launcher-state-browser-check.js <chrome> */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const { startChrome } = require('./helpers/chrome.js'), { until: waitUntil, PAGE } = require('./helpers/page-actions.js');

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

async function connect(chrome) {
    const socket = new WebSocket('ws://127.0.0.1:' + chrome.port + chrome.endpoint);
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
    const until = (expression, label) => waitUntil(() => evaluate(expression), label, { describe: () => evaluate(PAGE) });
    const go = async file => {
        await send('Page.navigate', { url: base + file });
        await until(`location.pathname === ${JSON.stringify(file)} && document.readyState === 'complete'`, file);
    };
    return { errors, evaluate, until, go, close: () => browser.send('Target.closeTarget', { targetId }) };
}

(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;
    const child = await startChrome({ bin: chrome, flags: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] });
    let browser;
    try {
        browser = await connect(child);
        const subtitle = `document.getElementById('app-subtitle').textContent`;

        // Recently played: not for someone new, then the last three in order. And what the page offers and lists.
        {
            const page = await openPage(browser, base), shown = `!document.getElementById('recent-games').hidden`;
            await page.go('/index.html');
            assert.equal(await page.evaluate(shown), false, 'No row before anything was played');
            const at = { 'zip.html': 1e12, 'sudoku.html': 4e12, 'sleigh.html': 3e12, 'impressions.html': 2e12 };
            await page.evaluate(`localStorage.setItem('gamebox:recent-games', ${JSON.stringify(JSON.stringify({ guest: at, 'someone-else': { 'hashi.html': 5e12 } }))})`);
            await page.go('/index.html');
            assert.equal(await page.evaluate(shown), true, 'The row is there once something was played');
            assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('.recent-game')].map(link => link.pathname)`), ['/games/sudoku.html', '/games/sleigh.html', '/games/impressions.html'], 'The last three games of this player, newest first');
            // The game on top is never the one just played or an unfinished one, whatever the dice say.
            const unfinished = await page.evaluate(`[...document.querySelectorAll('.game-card[data-wip]')].map(card => card.dataset.game)`), offered = new Set();
            assert.ok(unfinished.length, 'There is an unfinished game, or this proves nothing');
            const total = await page.evaluate(`document.querySelectorAll('.game-card').length`) - unfinished.length;
            for (let i = 0; i < total; i++) {
                offered.add(await page.evaluate(`document.getElementById('spotlight').dataset.game`));
                await page.evaluate(`document.querySelector('.spotlight-next').click()`);
            }
            assert.equal(offered.size, total, '"Another one" goes through every finished game before one comes back');
            assert.ok(!unfinished.some(id => offered.has(id)), 'An unfinished game is never offered');
            assert.deepEqual([...offered].slice(-2).sort(), ['sleigh', 'sudoku'], 'What was just played comes last');
            // Every game has its drawing, its clip and that clip's first picture ("Drawings and clips" in docs/site/launcher.md).
            assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('.game-card')].filter(card => !card.querySelector('.game-art svg > *')).map(card => card.dataset.game)`), [], 'Games without a drawing');
            const pages = await page.evaluate(`[...document.querySelectorAll('.game-card')].map(card => card.pathname.split('/').pop().replace('.html', ''))`);
            assert.deepEqual(pages.flatMap(name => ['mp4', 'jpg'].map(type => `assets/previews/${name}.${type}`)).filter(file => !fs.existsSync(path.join(root, file))), [], 'Games without a clip');
            // Its kinds: each button lists every game that has it, and pressed again it lets go.
            const listed = () => page.evaluate(`[...document.querySelectorAll('.games-section')].map(s => s.querySelectorAll('.game-card').length)`), chip = tag => page.evaluate(`document.querySelector('.tag-chip[data-tag=${tag}]').click()`);
            const parts = await listed(); assert.equal(parts.length, 3, 'The page opens with the games by kind');
            await chip('multi'); const together = await listed(); assert.equal(together.length, 1); assert.ok(together[0] > 1 && together[0] < parts[0] + parts[1] + parts[2]);
            await chip('multi'); assert.deepEqual(await listed(), parts, 'Pressed again, the kinds are back');
            assert.deepEqual(page.errors, []);
            await page.close();
        }

        // The game on top, for someone who leaves all but the puzzles alone: with either half of the dice, a
        // game of the right side. A side with one game left gets a quarter, not half.
        for (const [dice, puzzles, side] of [[0.49, 9, 'old'], [0.51, 9, 'new'], [0.24, 4, 'old'], [0.26, 4, 'new'], [0, 3, 'new'], [0.99, 0, 'new']]) {
            const page = await openPage(browser, base, { init: `Math.random = () => ${dice};` }), all = ['sudoku', 'hashi', 'tango', 'zip', 'guards', 'nonogram', 'queens', 'patches', 'sumbreak'].slice(0, puzzles);
            await page.go('/index.html');
            await page.evaluate(`localStorage.setItem('gamebox:recent-games', ${JSON.stringify(JSON.stringify({ guest: Object.fromEntries(all.map((name, n) => [name + '.html', (n + 1) * 1e12])) }))})`);
            await page.go('/index.html');
            const file = await page.evaluate(`document.querySelector('.spotlight .game-play').pathname.split('/').pop().replace('.html', '')`), at = all.indexOf(file);
            assert.equal(at < 0 ? 'new' : at < puzzles - 3 ? 'old' : 'just played', side, `${puzzles} games played, dice ${dice}: ${file}`);
            await page.close();
        }

        // Storage blocked (Chrome's "block all cookies", some private modes): every access throws.
        {
            const page = await openPage(browser, base, { init: `Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Access is denied', 'SecurityError'); } });` });
            await page.go('/index.html');
            assert.ok(await page.evaluate(`document.querySelectorAll('.game-card').length`) > 10, 'The homepage lists its games without storage');
            for (const lang of ['zh', 'en']) await page.evaluate(`document.querySelector('[data-lang=${lang}]').click()`);
            const english = await page.evaluate(subtitle);
            await page.evaluate(`document.querySelector('[data-lang=zh]').click()`);
            assert.notEqual(await page.evaluate(subtitle), english, 'The language still switches for this visit');
            // The page's length changes with the language; the button pressed at its foot must not move away.
            // Cards still gliding from the switch above stretch the page for a moment, so its foot is not where it will be.
            await page.until(`!document.getElementById('games-grid').getAnimations({ subtree: true }).length`, 'the cards at rest');
            const moved = await page.evaluate(`(() => { const button = document.getElementById('footer-lang'), top = () => button.getBoundingClientRect().top;
                scrollTo({ top: 1e6, behavior: 'instant' }); const start = top(), tall = document.documentElement.scrollHeight; button.click();
                return { by: Math.abs(top() - start), longer: document.documentElement.scrollHeight - tall }; })()`);
            assert.ok(moved.longer > 20, 'English makes this page longer, or this case proves nothing: ' + moved.longer);
            assert.ok(moved.by < 2, 'The language button stays where it was pressed: moved ' + moved.by);
            assert.deepEqual(page.errors, [], 'No uncaught errors');
            await page.close();
        }

        // Work in progress is never sorted in among the released games: last, and marked.
        {
            const page = await openPage(browser, base);
            await page.go('/index.html');
            const sorts = JSON.parse(await page.evaluate(`JSON.stringify([...document.getElementById('game-sort').options].map(o => {
                const select = document.getElementById('game-sort'); select.value = o.value; select.dispatchEvent(new Event('change', { bubbles: true }));
                return { sort: o.value, sections: [...document.querySelectorAll('.games-section')].map(s => [...s.querySelectorAll('.game-card')].map(card => 'wip' in card.dataset && !!card.querySelector('.game-card-note'))) };
            }))`));
            assert.ok(sorts.length > 4, 'Every sort is tried');
            const count = s => [s.sections.flat().length, s.sections.flat().filter(Boolean).length];
            for (const s of sorts) {
                assert.deepEqual(count(s), count(sorts[0]), `Sorted by ${s.sort}, every game is there`); assert.ok(count(s)[1] > 0);
                for (const list of s.sections) assert.ok(!list.slice(list.indexOf(true)).includes(false) || !list.includes(true), `Sorted by ${s.sort}, work in progress comes last`);
            }
            await page.close();
        }

        // Share with friends: the system's share sheet; where there is none the message is copied, and a refused copy shows the address.
        {
            const page = await openPage(browser, base), site = 'https://gamebox-play.pages.dev/';
            await page.go('/index.html');
            const press = (share, clipboard) => page.evaluate(`new Promise(done => {
                window.given = null; document.querySelectorAll('.wip-toast').forEach(n => n.remove());
                Object.defineProperty(navigator, 'share', { configurable: true, value: ${share} });
                Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: ${clipboard} } });
                document.getElementById('drawer-share').click();
                setTimeout(() => done(JSON.stringify([given, document.querySelector('.wip-toast')?.textContent || ''])));   // on purpose: after the promises
            })`).then(JSON.parse);
            const keep = `async data => { given = data; }`, refuse = name => `async () => { throw new DOMException('', '${name}'); }`;
            const [sheet, quiet] = await press(keep, refuse('NotAllowedError'));
            assert.equal(sheet.url, site); assert.match(sheet.text, /GameBox/); assert.equal(quiet, '');
            assert.deepEqual(await press(refuse('AbortError'), keep), [null, ''], 'Closing the share sheet is not a failure');
            for (const share of ['undefined', refuse('NotAllowedError')]) {
                const [copied, said] = await press(share, keep);
                assert.equal(copied, sheet.text + '\n' + site); assert.match(said, /copied/);
            }
            assert.deepEqual(await press('undefined', refuse('NotAllowedError')), [null, site]);
            // The preview chat apps make: whole addresses, and the picture is there.
            const [url, image] = JSON.parse(await page.evaluate(`JSON.stringify(['url', 'image'].map(p => document.querySelector('meta[property="og:' + p + '"]').content))`));
            assert.equal(url, site); assert.ok(image.startsWith(site));
            assert.equal(await page.evaluate(`fetch('/${image.slice(site.length)}').then(r => r.ok)`), true, 'The preview picture exists');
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

        // Back from a game restores the homepage from memory: it must catch up with the sound chosen
        // in the game, a language changed meanwhile and the game just played. Forward restores the
        // game, which has no language switch and must follow the homepage's.
        {
            const page = await openPage(browser, base);
            await page.go('/index.html');
            await page.evaluate(`localStorage.setItem('gamebox:lang', '"en"'); localStorage.setItem('gamebox:launcher-sort', 'recent')`);
            await page.go('/index.html');
            await page.evaluate(`window.restored = false; addEventListener('pageshow', event => { window.restored = event.persisted; }); document.querySelector('.game-card[data-game="colour-ladder"]').click(); document.querySelector('.game-preview .game-play').click()`);
            await page.until(`window.ArcadeCommon && document.readyState === 'complete' && document.getElementById('sound-toggle')`, 'the game');
            await page.evaluate(`ArcadeCommon.i18n.setLocale('zh'); document.getElementById('sound-toggle').click()`);
            await page.evaluate('setTimeout(() => history.back(), 0)');
            await page.until(`location.pathname === '/index.html' && window.restored !== undefined`, 'the homepage again');
            if (await page.evaluate('window.restored')) {
                assert.equal(await page.evaluate(`document.documentElement.lang`), 'zh-Hant', 'The language changed meanwhile');
                assert.equal(await page.evaluate(`document.getElementById('sound-btn').classList.contains('is-muted')`), true, 'The sound switch set in the game');
                assert.equal(await page.evaluate(`document.querySelector('.game-card').dataset.game`), 'colour-ladder', 'The game just played comes first');
                await page.evaluate(`document.querySelector('[data-lang=en]').click(); setTimeout(() => history.forward(), 0)`);
                await page.until(`!!window.ArcadeCommon`, 'the game again');
                await page.until(`document.documentElement.lang === 'en' && ArcadeCommon.i18n.locale === 'en' && document.querySelector('.game-title').textContent.includes('Colour Ladder')`, 'the game in the language chosen on the homepage');
            } else throw Error('Chrome did not restore the homepage from memory; this case was not exercised');
            assert.deepEqual(page.errors, []);
            await page.close();
        }

        // "Records & achievements": within a game no two rows carry the same name, difficulties are called what the
        // games call them, puzzles show their fastest time alone, and Sumbreak's from when it had board sizes join their difficulty.
        {
            const page = await openPage(browser, base), puzzles = ['queens', 'hashi', 'tango', 'zip', 'guards', 'nonogram', 'sudoku', 'patches', 'unshackle'];
            const levels = ['easy', 'normal', 'hard'], each = (...lists) => lists.reduce((all, list) => all.flatMap(a => list.map(b => a + b)), ['']);
            const scores = { 'colour-ladder': levels, 'bullet-storm': levels, 'night-market': ['run', 'default'], sleigh: ['ach_dragon', 'reach1', 'default'],
                'trash-toss': each(['cpu-'], ['office', 'living', 'park', 'arena', 'construction', 'truck'], ['-'], levels),
                'prime-zuma': [...each(['L'], [1, 2, 3, 4], ['-'], [1, 2, 3, 4, 5, 6]), ...each(['L5-'], ['A', 'B', 'C', 'D']), ...each(['E-'], ['balanced', 'gnarly', 'blitz', 'hardPrimes'], ['-'], ['vortex', 'box', 'serpent', 'star', 'twin', 'tri', 'maze', 'duo', 'trine'])] };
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
                // Each value under its full name: group, row and the column it stands in.
                return page.evaluate(`Object.fromEntries([...document.querySelectorAll('.rec-game')].map(game => {
                    const lines = [], texts = (row, cells) => [...row.querySelectorAll(':scope > ' + cells)].map(cell => cell.textContent);
                    let title = '';
                    for (const pair of game.querySelectorAll('.rec-line')) lines.push([...pair.children].map(cell => cell.textContent));
                    for (const row of game.querySelectorAll('tr')) {
                        const columns = texts(row.closest('table').tHead.rows[0], 'th'), label = row.querySelector(':scope > .rec-label'), heading = row.querySelector(':scope > .rec-title');
                        if (heading) title = heading.textContent;
                        if (label) row.querySelectorAll(':scope > td').forEach((cell, i) => { if (cell.textContent) lines.push([[title, label.textContent, cell.colSpan > 1 ? '' : columns[i]].filter(Boolean).join(' '), cell.textContent]); });
                    }
                    return [game.querySelector('.rec-game-name').textContent, lines];
                }))`);
            };
            await page.go('/index.html');
            for (const [lang, medium, sumbreak] of [['en', 'Medium', [['Medium', '0:15'], ['Hard', '0:31']]], ['zh', '中等', [['中等', '0:15'], ['困難', '0:31']]]]) {
                const shown = await rows(lang); assert.equal(Object.keys(shown).length, puzzles.length + 1 + Object.keys(scores).length - 1 + 2, 'Every game with records is listed, and Sleigh Express, which has only achievements, is not');
                for (const [game, lines] of Object.entries(shown)) assert.equal(new Set(lines.map(line => line[0])).size, lines.length, game + ' lists the same name twice: ' + lines.map(line => line[0]).join(', '));
                assert.deepEqual(Object.values(shown).map(lines => lines.length).sort((a, b) => a - b), [1, 2, 3, 3, 6, 6, 6, 6, 6, 6, 6, 6, 6, 10, 16, 18, 64], 'Every record is there');
                assert.deepEqual(shown.Sumbreak, sumbreak);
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
        await child.close(); server.close(); server.closeAllConnections();
        await pause(300);
    }
})().catch(error => { console.error(error); process.exit(1); });
