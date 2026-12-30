/* Achievements as a player meets them, on a phone-sized page in real headless Chrome: the
   trophy in Sleigh Express's top bar opens the badges, the run pauses and the game's keys sleep
   behind them, the game's name still fits beside it, and Records & achievements on the homepage keeps them in a tab of their own. Offline.
     node tools/achievements-browser-check.js [/path/to/chrome] [--shots=<folder>] */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const { openChrome } = require('./helpers/chrome.js');

const root = path.resolve(__dirname, '..'), args = process.argv.slice(2);
const bin = args.find(arg => !arg.startsWith('--')), shots = args.find(arg => arg.startsWith('--shots='))?.slice(8);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
    const file = path.join(root, new URL(request.url, 'http://localhost').pathname);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { response.writeHead(404); response.end(); return; }
    response.writeHead(200, { 'Content-Type': (TYPES[path.extname(file)] || 'application/octet-stream') + '; charset=utf-8' });
    response.end(fs.readFileSync(file));
});

(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;
    const page = await openChrome({ bin, flags: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] });
    const key = async (name, code = name) => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: name, code, windowsVirtualKeyCode: { Escape: 27, ' ': 32, Enter: 13, Tab: 9 }[name], text: type === 'keyDown' && !['Escape', 'Tab'].includes(name) ? (name === 'Enter' ? '\r' : name) : undefined }); };
    const size = (width, height, mobile) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile });
    const shot = async name => { if (!shots) return; await page.until(`document.getAnimations().every(a => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity)`, 'the page has settled'); fs.writeFileSync(path.join(shots, name + '.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
    const keep = best => page.run(`localStorage.setItem('arcadeGames:scores:sleigh', ${JSON.stringify(JSON.stringify({ best, recent: [] }))})`);
    const open = `!!document.querySelector('.ach-dialog[open]')`, closed = `!document.querySelector('.ach-dialog')`, playing = `document.getElementById('overlay').hidden`;
    const list = where => page.run(`[...document.querySelectorAll('${where} .ach')].map(li => [li.querySelector('.ach-name').textContent, li.classList.contains('got')])`);
    const WALL = [['冰龍', true], ['第一夜', false], ...Array(6).fill(['敬請期待', false])];
    const pictures = `(all => all.length === 8 && all.every(img => img.complete && img.naturalWidth > 0))([...document.querySelectorAll('[data-game="sleigh"] .ach img')])`;
    const inOneRow = where => page.run(`new Set([...document.querySelectorAll('${where} .ach')].map(li => li.getBoundingClientRect().top)).size === 1`);
    const inView = n => `(li => { const r = li.getBoundingClientRect(), w = li.parentElement.getBoundingClientRect(); return r.left >= w.left - 1 && r.right <= w.right + 1; })(document.querySelectorAll('[data-game="sleigh"] .ach')[${n}])`;
    // The row has come to rest there.
    const rests = (where, what) => page.until(`(() => { const wall = document.querySelector('[data-game="sleigh"] .ach-wall'), at = wall.scrollLeft, still = window.__at === at ? (window.__still || 0) + 1 : 0; window.__at = at; window.__still = still; return still > 3 && Math.abs(at - ${where}) < 1; })()`, what);
    // At any width the badges in view are whole and clear of the arrows, before and after one is
    // pressed, and as big and as far apart as at any other: the width only decides how many show.
    // With a mouse, for which the dialogs keep room for a scrollbar.
    const wholeBadges = async widths => {
        await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: 'hover' }, { name: 'pointer', value: 'fine' }] });
        const steps = {}, counts = {};
        for (const width of widths) {
            await size(width, 800, false);
            await page.until(`innerWidth === ${width} && document.getAnimations().every(a => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity)`, 'the window is ' + width + ' wide and the dialog open');
            const whole = `(() => { const wall = document.querySelector('[data-game="sleigh"] .ach-wall'), w = wall.getBoundingClientRect(), all = [...wall.children].map(li => li.querySelector('.ach-badge').getBoundingClientRect()), seen = all.filter(r => r.right > w.left + 1 && r.left < w.right - 1), arrows = [...document.querySelectorAll('[data-game="sleigh"] .ach-arrow:not([hidden])')].map(a => a.getBoundingClientRect());
                return seen.length > 1 && seen.every(r => r.left >= w.left - 1 && r.right <= w.right + 1 && arrows.every(a => a.right <= r.left + 1 || a.left >= r.right - 1)) && (seen.length === 8) === !arrows.length && seen.length; })()`;
            counts[width] = await page.until(whole, 'whole badges at ' + width);
            const [step, big, sticksOut] = await page.run(`(() => { const all = [...document.querySelectorAll('[data-game="sleigh"] .ach .ach-badge')].map(e => e.getBoundingClientRect()), v = document.querySelector('.ach-view[data-game="sleigh"]'), body = document.querySelector('.modal-body') || v; return [Math.round(all[1].left - all[0].left), Math.round(all[0].width), body.scrollWidth > body.clientWidth]; })()`);
            assert.equal(sticksOut, false, 'nothing sticks out at ' + width);
            (steps[width < 768 ? 'phone' : 'computer'] ||= new Set()).add(step + '/' + big);
            if (await page.run(`document.querySelector('[data-game="sleigh"] .ach-arrow.next').hidden`)) continue;
            await page.press('[data-game="sleigh"] .ach-arrow.next');
            await rests(`Math.min(${counts[width] * step}, wall.scrollWidth - wall.clientWidth)`, 'the arrow brings the next badges at ' + width);
            await page.until(whole, 'whole badges after the arrow at ' + width);
            await page.press('[data-game="sleigh"] .ach-arrow.back');
            await rests('0', 'the other arrow brings back the first at ' + width);
        }
        for (const [on, seen] of Object.entries(steps)) assert.equal(seen.size, 1, 'one size and spacing on a ' + on + ': ' + [...seen]);
        for (const width of widths.filter(width => width > 1050)) assert.equal(counts[width], 8, 'all eight at ' + width);
        await page.send('Emulation.setEmulatedMedia', { features: [] });
    };
    try {
        await size(390, 844, true);
        await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
        await page.navigate(base + '/games/sleigh.html');
        await page.run(`localStorage.setItem('gamebox:lang', '"zh"'); localStorage.setItem('arcadeGames:migratedAt', String(Date.now()))`);
        await keep({ ach_dragon: 1, reach1: 12 });
        await page.navigate(base + '/games/sleigh.html');
        await page.until(`!!document.querySelector('.ach-open')`, 'the trophy in the top bar');
        for (const width of [360, 390]) {
            await size(width, 844, true);
            assert(await page.run(`(e => e.scrollWidth <= e.clientWidth && document.documentElement.scrollWidth <= innerWidth)(document.querySelector('.game-title > :not(.game-icon)'))`), 'The name and the trophy both fit at ' + width);
        }
        await shot('sleigh-page');

        await page.tap('.ach-open'); await page.until(open, 'the list opens');
        assert.deepEqual(await list('.ach-dialog'), WALL);
        assert.equal(await page.run(`document.querySelector('.ach-dialog').textContent.includes('鳳凰')`), false, 'Those of nights not open yet do not tell what they are');
        await page.until(pictures, 'every badge loads');
        assert.equal(await page.run(`document.querySelector('.ach-dialog .ach-count').textContent`), '1 / 2');
        assert(await page.run(`(() => { const r = document.querySelector('.ach-card').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })()`), 'The list fits the phone');
        await shot('sleigh-list');
        const tip = `(t => t && !t.hidden ? t.textContent : '')(document.querySelector('[data-game="sleigh"] .ach-tip'))`, badgeAt = (n, where = '.ach-dialog') => ({ find: `document.querySelectorAll('${where} .ach')[${n}]`, name: 'badge ' + n });
        const tipFits = `(t => { const r = t.getBoundingClientRect(), v = t.closest('.ach-view').getBoundingClientRect(); return r.left >= v.left && r.right <= v.right && r.top >= v.top; })(document.querySelector('.ach-tip'))`;
        // A tap lifts a badge to the middle of the screen, with how to earn it; the next, anywhere, puts it back.
        const near = `(n => n ? n.querySelector('.ach-near-words').innerText.split('\\n').filter(Boolean).join('|') : '')(document.querySelector('.ach-near[open]'))`;
        const settled = `document.querySelector('.ach-near').getAnimations({ subtree: true }).every(a => a.playState === 'finished')`;
        const large = `(r => { const w = document.querySelector('.ach-near-words').getBoundingClientRect(); return r.width > 2 * document.querySelector('.ach-view .ach .ach-badge').offsetWidth && Math.abs(r.left + r.width / 2 - document.documentElement.clientWidth / 2) < 2 && r.top >= 0 && w.top >= r.bottom && w.bottom <= innerHeight && w.left >= 0 && w.right <= innerWidth; })(document.querySelector('.ach-near .ach-badge').getBoundingClientRect())`;
        const away = where => `[...document.querySelectorAll('${where} .ach .ach-badge')].filter(b => getComputedStyle(b).visibility === 'hidden').length`;
        const corner = () => page.run(`document.elementFromPoint(4, 4).click()`);
        for (const [n, words] of [[0, WALL[0][0] + '|擊敗第一夜的王'], [1, WALL[1][0] + '|一次飛到天亮']]) {
            await page.tap(badgeAt(n)); await page.until(`${near} === '${words}' && ${settled}`, 'a tap brings badge ' + n + ' up close');
            assert(await page.run(large), 'It is large, in the middle, with its words under it');
            assert.equal(await page.run(away('.ach-dialog')), 1, 'and its place on the wall is empty meanwhile');
            if (n === 0) await shot('sleigh-badge-near');
            await corner(); await page.until(`${near} === '' && ${away('.ach-dialog')} === 0`, 'a tap elsewhere puts it back');
            assert(await page.run(open), 'and the list stays open');
            assert(await page.run(`!document.activeElement.closest('.ach') && ${tip} === ''`), 'with no frame or tip left on the badge');
        }
        assert(await page.run(`[...document.querySelectorAll('img.ach-badge')].every(b => getComputedStyle(b).pointerEvents === 'none')`), 'A long press finds no picture to save');
        await page.tap(badgeAt(2)); assert.equal(await page.run(near), '', 'One not open yet does not come closer');
        assert(await inOneRow('.ach-dialog'), 'One row on a phone too');
        assert.equal(await page.run(inView(7)), false, 'which does not hold them all');
        assert.equal(await page.run(`document.querySelector('.ach-arrow.back').hidden`), true, 'nothing to go back to yet');
        for (let i = 0; i < 4 && !await page.run(inView(7)); i++) {
            const was = await page.run(`document.querySelector('.ach-wall').scrollLeft`);
            await page.tap('.ach-arrow.next');
            await page.until(`(w => w.scrollLeft > ${was} && (w.at === w.scrollLeft || (w.at = w.scrollLeft, false)))(document.querySelector('.ach-wall'))`, 'the arrow moves the row on');
        }
        assert(await page.run(inView(7)), 'The arrow leads to the last badge');
        await page.until(`document.querySelector('.ach-arrow.next').hidden && !document.querySelector('.ach-arrow.back').hidden`, 'and only the way back is left');
        await shot('sleigh-list-end');
        await page.tap('.ach-close'); await page.until(closed, 'the list closes');

        // A keyboard on a wide page: the key that opens the list starts no run, the game's keys
        // sleep behind it, and a run under way pauses.
        await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
        await size(1280, 800, false);
        await page.run(`document.querySelector('.ach-open').focus()`);
        await key('Enter'); await page.until(open, 'Enter opens the list');
        await key('r'); await key('p');
        assert.equal(await page.run(playing), false, 'No run starts behind the list');
        assert(await inOneRow('.ach-dialog'), 'One row on a computer');
        assert(await page.run(`${inView(0)} && ${inView(7)} && !document.querySelector('.ach-arrow:not([hidden])')`), 'with all eight in view and no arrow');
        const pointAt = async find => { const [x, y] = await page.run(`(r => [r.left + r.width / 2, r.top + r.height / 2])(document.querySelector('${find}').getBoundingClientRect())`); await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); };
        await pointAt('.ach-dialog .ach'); await page.until(`${tip} === '擊敗第一夜的王'`, 'the mouse on a badge tells how to earn it');
        assert(await page.run(tipFits), 'and none of it is cut off');
        await shot('sleigh-list-wide');
        await pointAt('.ach-title'); await page.until(`${tip} === ''`, 'and it goes with the mouse');
        await key('Tab'); await key('Tab'); await page.until(`${tip} === '一次飛到天亮'`, 'the Tab key reaches it too');
        await key('Enter'); await page.until(`${near} !== '' && ${settled}`, 'Enter brings that badge up close');
        assert(await page.run(large), 'It is large on a computer too');
        await key('Escape'); await page.until(`${near} === ''`, 'Esc puts it back');
        assert(await page.run(open), 'and only the badge, not the list');
        assert.equal(await page.run(`document.activeElement.querySelector('.ach-name')?.textContent`), WALL[1][0], 'and the keyboard is back on it');
        await wholeBadges([1920, 1060, 1024, 900, 768, 700, 430, 390, 360, 320]);
        await size(1280, 800, false);
        await key('Escape'); await page.until(closed, 'Esc closes the list');
        await page.press('#overlay-btn'); await page.until(playing, 'a run starts');
        await page.press('.ach-open'); await page.until(open, 'the list opens in a run');
        assert.equal(await page.run(playing), false, 'and the run is paused');
        await key('Escape'); await page.until(closed, 'the list closes');
        assert.equal(await page.run(playing), false, 'and the run waits until the player resumes it');

        // Prime Zuma: winning the last level a world lacks shows its badge on the result. Only the
        // chain is shortened to one that three twos clear; the level is won by shooting it.
        await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.pathname.endsWith('/prime-zuma.html')) { let data; Object.defineProperty(window, 'PrimeZumaData', { get: () => data, set(value) {
            const level = value.level; value.level = (w, i) => Object.assign(level(w, i), { primes: [2], cap: 2, maxOmega: 1, quota: 3 }, window.__rush ? { feed: 4000 } : {});
            // Endless: a slow start worth a lot, then a chain nobody can stop (faster than a ball a frame it would break up).
            const stage = (t, feed) => ({ t, feed, primes: [2], cap: 2, omega: 1, bias: 1, mult: 1e6 }); value.ENDLESS.balanced.stages = [stage(0, 20), stage(9, 20), stage(10, 1200)]; data = value; } }); }` });
        await size(390, 844, true);
        await page.run(`localStorage.setItem('arcadeGames:scores:prime-zuma', JSON.stringify({ best: { 'L1-6': 5, 'clear_1-1': 1, 'clear_1-2': 1, 'clear_1-3': 1, 'clear_1-4': 1, 'clear_5-A': 1 }, recent: [] }))`);
        await page.navigate(base + '/games/prime-zuma.html');
        await page.until(`document.querySelectorAll('.pz-lvl').length === 28`, 'the levels to pick from');
        const cleared = () => page.run(`[...document.querySelectorAll('.pz-lvl.cleared')].map(b => b.textContent)`);
        assert.deepEqual(await cleared(), ['1-1', '1-2', '1-3', '1-4', '5-A'], 'Cleared levels are marked, one only scored on is not');
        // Over its levels each world shows its name and how many are cleared, lit once all are.
        const worlds = () => page.run(`[...document.querySelectorAll('.pz-world')].map(w => [...w.querySelectorAll('span')].map(s => s.textContent).join(' ') + (w.classList.contains('done') ? ' lit' : ''))`);
        assert.deepEqual(await worlds(), ['第一世界 4 / 6', '第二世界 0 / 6', '第三世界 0 / 6', '第四世界 0 / 6', '第五世界 1 / 4']);
        await size(1280, 900, false);
        assert(await page.run(`(o => o.scrollHeight <= o.clientHeight)(document.getElementById('pz-panel'))`), 'On a computer every world fits the board');
        await size(390, 844, true);
        const win = async level => {
            await page.run(`[...document.querySelectorAll('.pz-lvl')].find(b => b.textContent === '${level}').click()`);
            await page.until(`(() => { if (document.querySelector('.pz-result')) return true; const stage = document.getElementById('stage'), r = stage.getBoundingClientRect(), a = (window.__turn = (window.__turn || 0) + 0.7);
                stage.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: r.left + r.width / 2 + 100 * Math.cos(a), clientY: r.top + r.height / 2 + 100 * Math.sin(a) })); return false; })()`, level + ' ends');
            return page.run(`[document.querySelector('.pz-result').classList.contains('win'), document.querySelector('#pz-card .ach-won-name')?.textContent || '']`);
        };
        const next = () => page.press({ find: `document.querySelector('#pz-card .btn:not(:disabled)')`, name: 'OK' });
        assert.deepEqual(await win('1-5'), [true, ''], 'A level cleared, its world not yet complete');
        await next();
        assert.deepEqual(await win('1-6'), [true, '第一世界'], 'The last one brings the badge');
        assert(await page.run(`(o => o.scrollHeight <= o.clientHeight)(document.getElementById('pz-panel'))`), 'The result with its badge fits the board');
        await shot('zuma-won');
        await next();
        assert.deepEqual(await cleared(), ['1-1', '1-2', '1-3', '1-4', '1-5', '1-6', '5-A']);
        assert.equal((await worlds())[0], '第一世界 6 / 6 lit');
        assert.deepEqual(await win('1-6'), [true, ''], 'It is new only once');
        await next();
        // Losing says that the level is not cleared, and does not tick it.
        await page.run(`window.__rush = true; [...document.querySelectorAll('.pz-lvl')].find(b => b.textContent === '2-1').click();
            for (let i = 0; i < 3; i++) document.getElementById('ff-btn').click();`);   // at 4x
        await page.until(`document.querySelector('.pz-result')?.textContent === '未過關'`, 'a level let through is lost');
        await next();
        assert.equal((await worlds())[1], '第二世界 0 / 6');
        const ZUMA = [['第一世界', true], ['第二世界', false], ['第三世界', false], ['第四世界', false], ['第五世界', false],
            ['十萬火急', false], ['三十六計', false], ['四大皆空', false], ['天選之質', false], ['永無止境', false]];
        await page.tap('.ach-open'); await page.until(open, 'its trophy opens the list');
        assert.deepEqual(await list('.ach-dialog'), ZUMA);
        await page.tap('.ach-close'); await page.until(closed, 'the list closes');
        // Endless goes by the best scores: those from before the achievements count as the page opens.
        const endless = async best => {
            await page.run(`localStorage.setItem('arcadeGames:scores:prime-zuma', JSON.stringify({ best: ${JSON.stringify(best)}, recent: [] }))`);
            await page.navigate(base + '/games/prime-zuma.html');
            await page.until(`!!document.querySelector('#pz-card button')`, 'the panel is up');
            return page.run(`['endless100k', 'everywhere', 'styles100k', 'prime', 'endless1m'].filter(id => GameBoxAchievements.has('prime-zuma', id))`);
        };
        const every = score => Object.fromEntries(['balanced', 'gnarly', 'blitz', 'hardPrimes'].flatMap(d => ['vortex', 'box', 'serpent', 'star', 'twin', 'tri', 'maze', 'duo', 'trine'].map(f => [`E-${d}-${f}`, score(d, f)])));
        assert.deepEqual(await endless({ 'E-balanced-vortex': 99991, 'L1-1': 100003 }), [], 'Not yet 100,000, and a level is not endless');
        assert.deepEqual(await endless({ 'E-balanced-vortex': 100000, 'E-gnarly-box': 100000, 'E-blitz-box': 1000000 }), ['endless100k', 'endless1m'], 'three styles of four, a few boards, no prime');
        assert.deepEqual(await endless({ ...every(() => 4), 'E-blitz-duo': 0 }), [], 'one board short of all');
        assert.deepEqual(await endless(every((d, f) => (f === 'star' ? 100000 : 4))), ['endless100k', 'everywhere', 'styles100k']);
        assert.deepEqual(await endless({ 'E-hardPrimes-duo': 100003 }), ['endless100k', 'prime'], '100,003 is a prime');
        // A run that ends on a prime counts though its board has a higher best. The score is steered there: only
        // what a shot earns in this run is above 1e7.
        assert.deepEqual(await endless({ 'E-balanced-vortex': 200000 }), ['endless100k']);
        await page.run(`(() => { const round = Math.round; let first = true; Math.round = x => { if (x < 1e7) return round(x); if (!first) return 0; first = false; return 100003; };
            document.querySelector('[data-mode="endless"]').click(); document.querySelector('#pz-card .btn').click(); })()`);
        await page.until(`(() => { if (document.getElementById('score').textContent === '100,003') return true; const stage = document.getElementById('stage'), r = stage.getBoundingClientRect(), a = (window.__turn = (window.__turn || 0) + 0.7);
            stage.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: r.left + r.width / 2 + 100 * Math.cos(a), clientY: r.top + r.height / 2 + 100 * Math.sin(a) })); return false; })()`, 'the first balls pop');
        await page.run(`for (let i = 0; i < 3; i++) document.getElementById('ff-btn').click()`);
        await page.until(`!!document.querySelector('.pz-result')`, 'the endless run ends');
        assert.deepEqual(await page.run(`[document.querySelector('.pz-result').textContent, ...[...document.querySelectorAll('#pz-card .ach-won-name')].map(n => n.textContent)]`), ['遊戲結束', '天選之質']);
        await shot('zuma-prime');
        await page.run(`localStorage.removeItem('arcadeGames:scores:prime-zuma')`);

        // The homepage. Someone with nothing but achievements sees those first.
        const home = async () => { await page.navigate(base + '/index.html'); await page.press('#header-records'); await page.until(`!!document.querySelector('.modal-card')`, 'Records & achievements opens'); };
        const tab = () => page.run(`document.querySelector('.modal-card [aria-pressed="true"] > span').textContent`);
        await size(390, 844, true);
        await home();
        assert.equal(await tab(), '成就');
        assert.deepEqual(await list('.modal-card [data-game="sleigh"]'), WALL);
        await page.until(pictures, 'every badge loads on the homepage');
        await wholeBadges([1920, 1060, 900, 768, 430, 360]);
        await size(390, 844, true);
        await shot('home-achievements');
        await page.tap(badgeAt(0, '.modal-card')); await page.until(`${near} !== '' && ${settled}`, 'a badge comes up close on the homepage');
        await shot('home-badge-near');
        await key('Escape'); await page.until(`${near} === '' && ${away('.modal-card')} === 0`, 'Esc puts it back');
        assert(await page.run(`!!document.querySelector('.modal-card .ach-view')`), 'and leaves the dialog open');
        await page.run(`localStorage.setItem('arcadeGames:scores:colour-ladder', '{"best":{"easy":5},"recent":[]}')`);
        await home();
        assert.equal(await tab(), '紀錄');
        assert.equal(await page.run(`document.querySelectorAll('.modal-card .rec-game').length`), 1, 'Achievements are not among the records');
        await shot('home-records');
        await page.press({ find: `document.querySelectorAll('.modal-card .rec-tab')[1]`, name: 'the achievements tab' });
        assert.equal((await list('.modal-card')).length, 8 + ZUMA.length);
        assert.deepEqual(await page.run(`[document.querySelector('.rec-tab-badge').src.split('/').slice(-3).join('/'), document.querySelector('.rec-tab-count').textContent === GameBoxAchievements.count()]`), ['sleigh/badges/dragon.svg', true], 'Its tab shows a badge earned and how many');
        // The admin panel shows every one in full, also those players only see the outline of.
        await size(1280, 900, false);
        await page.navigate(base + '/docs/analytics/preview.html?sample#achievements');
        await page.until(`(all => all.length > 0 && all.every(img => img.complete && img.naturalWidth > 0))([...document.querySelectorAll('#view-achievements:not([hidden]) .ach-panel-list img')])`, 'the panel shows the badges');
        assert.deepEqual(await page.run(`[...document.querySelectorAll('.ach-panel-list li')].map(li => [li.querySelector('b').textContent, !!li.querySelector('.ach-panel-soon')])`),
            await page.run(`Object.values(GameBoxAchievements.all).flat().map(a => [a.zh[0], !!a.soon])`), 'All of them, by name');
        // How to earn it shows on pointing, in the second game's second row as well, right over that badge.
        await pointAt('.ach-panel-game:nth-child(2) li:nth-child(10)');
        await page.until(`document.querySelectorAll('.ach-tip')[1].textContent === '無盡單場100萬分'`, 'the mouse on a badge of the panel tells how to earn it');
        assert(await page.run(`(() => { const t = document.querySelectorAll('.ach-tip')[1], a = t.getBoundingClientRect(), b = document.querySelector('.ach-panel-game:nth-child(2) li:nth-child(10)').getBoundingClientRect(); return !t.hidden && Math.abs(a.bottom - b.top) < 8 && a.left < b.right && a.right > b.left; })()`), 'over the badge it is about');
        await shot('admin-achievements');
        assert.deepEqual(page.errors.filter(error => !/ERR_|net::|Failed to fetch|firebase/i.test(error)), []);
    } finally { await page.close(); server.close(); }
    console.log('PASS: the trophy opens the badges and pauses the run, its keys stay out of the game, and Records & achievements keeps achievements in their own tab.');
})().catch(error => { console.error(error); process.exitCode = 1; });
