/* Restart, Reset and New Game ask before they throw something away, in every game that has
 * them, with real taps and keys on a phone-sized page. Every page in games/ with one of
 * these buttons must be listed below, so a new game cannot be forgotten.
 *
 * Arcade games: no question when there is nothing to lose; the question stops the game; the
 * losing button wakes late; Keep playing and Esc carry on, and a paused run stays paused; the
 * page's own keys sleep meanwhile; Restart restarts. Puzzles: no question on an untouched,
 * undone or solved board; the board stays as it was after Keep playing and Esc.
 *
 *   node tools/restart-browser-check.js [/path/to/chrome] [game ...] [--part 1/3] [--shots folder]
 * --part runs one share of the games, so that three can run side by side.
 * Serves only this checkout; every other host is unreachable.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const { openChrome } = require('./helpers/chrome.js'), { IN_PAGE_HOLD_CLOCK } = require('./helpers/page-actions.js');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const option = name => { const at = args.indexOf(name); return at < 0 ? null : args.splice(at, 2)[1]; };
const shots = option('--shots'), [part, parts] = (option('--part') || '1/1').split('/').map(Number);
const bin = args.find(a => a.includes('/')) || '/usr/bin/google-chrome', only = args.filter(a => !a.includes('/'));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const click = selector => `document.querySelector(${JSON.stringify(selector)}).click()`;
const overlayStart = { start: click('#overlay-btn') };
// How each arcade game gets into a run. `loses` names a different second line; `full` games fill
// a phone's screen and cover the page's own Restart, so that button is pressed from script.
const ARCADE = {
    'colour-ladder': overlayStart,
    'bullet-storm': overlayStart,
    'rune-stones': overlayStart,
    'trash-toss': { ...overlayStart, also: '#tt-apply' },   // New game throws the match away too
    'sleigh': { ...overlayStart, full: true, loses: 'sleighRestartLoses', pausedAlso: '.sleigh-menu [data-act="restart"]' },
    'night-market': { ...overlayStart, full: true, ready: "!document.documentElement.classList.contains('nm-loading')" },
    'prime-zuma': { start: click('.pz-lvl') },
    'beam': { start: click('#mode-solo-btn') + ';' + click('#lobby-start-btn'), held: true },
    'darts': { start: `document.querySelector('#lobby').open || ${click('#settings-btn')};` + click('#lobby-start-btn'), throws: true },
};
const PUZZLES = ['guards', 'hashi', 'nonogram', 'patches', 'queens', 'sudoku', 'sumbreak', 'tango', 'unshackle', 'zip'];
// Restart-like controls that deliberately do not ask.
const NOT_ASKED = { tangle: 'a fidget toy: no goal, score or clock, and Reset is part of playing with it' };

// Before the page's scripts: keep the shell, count the simulation's steps and seconds, and let a
// check say whether enough has been played (window.__enough) instead of playing ten seconds each
// time. The page notes itself what the question did and when (window.__asked): by the time a
// check asks a busy page, the moment has gone.
const HOOK = `(() => {
    const { showModal, close } = HTMLDialogElement.prototype;
    HTMLDialogElement.prototype.showModal = function () {
        if (this.matches('.ask')) {
            const lose = this.querySelector('[data-ask="lose"]'), asked = window.__asked = { at: performance.now(), asleep: lose.disabled };
            new MutationObserver(() => { asked.awakeAfter ??= performance.now() - asked.at; }).observe(lose, { attributeFilter: ['disabled'] });
        }
        return showModal.call(this);
    };
    HTMLDialogElement.prototype.close = function (...args) {
        if (this.matches('.ask')) window.__asked.up = performance.now() - window.__asked.at;
        return close.apply(this, args);
    };
    for (const name of ['ArcadeCommon', 'PuzzleCommon']) {
        let api;
        Object.defineProperty(window, name, { configurable: true, get: () => api, set(value) {
            api = value; const create = value.shell.create;
            if (value.history) { const make = value.history.create; value.history.create = opts => window.__history = make(opts); }
            value.shell.create = opts => {
                const own = opts.hasProgress, update = opts.update;
                const more = name === 'ArcadeCommon' ? {
                    hasProgress(enough) { enough = window.__enough ?? enough; return own ? own(enough) : enough; },
                    update(dt) { window.__steps = (window.__steps || 0) + 1; window.__played = (window.__played || 0) + dt; return update(dt); },
                } : {};
                if (opts.onHeld) more.onHeld = ms => { window.__held = ms; opts.onHeld(ms); };
                window.__progress = () => !!own && !!own(true);
                return window.__shell = create(Object.assign({}, opts, more));
            };
        } });
    }
})();`;

let page, base;
// What the game was doing goes into the error of a wait that never ends.
const until = (expression, what, timeout = 30000) => page.until(expression, what, { timeout, state: '({ state: window.__shell && __shell.state, steps: window.__steps })' });
const tap = selector => page.tap(selector);
// Two drawn frames: the page has handled what was just sent to it, however slow it is.
const settle = () => page.run('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))');
// Whether something happens within a time; for tries that may miss.
const seen = (expression, ms) => page.until(expression, expression, { timeout: ms }).then(() => true, () => false);
async function touch(x, y, x2 = x, y2 = y, beforeMove = () => {}) {
    await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    if (x2 !== x || y2 !== y) for (const f of [0.35, 0.7, 1]) { await beforeMove(); await page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (x2 - x) * f, y: y + (y2 - y) * f }] }); }
    await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const CODES = { Escape: 27, Enter: 13, Tab: 9, ' ': 32 };
async function key(k, mods = {}) {
    const code = CODES[k] || k.toUpperCase().charCodeAt(0);
    const event = { key: k, code: k === ' ' ? 'Space' : k.length === 1 ? (/\d/.test(k) ? 'Digit' : 'Key') + k.toUpperCase() : k, windowsVirtualKeyCode: code, ...mods };
    const text = k === 'Enter' ? '\r' : k.length === 1 && !mods.modifiers ? k : undefined;
    await page.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', text, ...event });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
    await settle();
}
const asking = () => page.run("!!document.querySelector('dialog.ask[open]')");
const state = () => page.run('__shell.state');
async function asked(what, yes = true) { assert.equal(await asking(), yes, what + (yes ? ' asks' : ' does not ask')); }
async function answer(which) {   // 'keep' | 'lose'
    if (which === 'lose') await until("document.querySelector('.ask[open] [data-ask=\"lose\"]:not(:disabled)')", 'the losing button wakes');
    await tap(`.ask[open] [data-ask="${which}"]`);
    await asked('after the answer the page', false);
}
async function open(game, lang = 'en') {
    page.take();
    await page.navigate(base + '/games/' + game + '.html');
    if (await page.run(`JSON.parse(localStorage.getItem('gamebox:lang') || '""') !== ${JSON.stringify(lang)}`)) {
        await page.run(`localStorage.setItem('gamebox:lang', ${JSON.stringify(JSON.stringify(lang))})`);
        await page.navigate(base + '/games/' + game + '.html');
    }
    await until('!!window.__shell', 'the shell');
}
async function size(width, height) { await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true }); await settle(); }
async function shot(name) {
    if (!shots) return;
    fs.mkdirSync(shots, { recursive: true });
    await settle();
    fs.writeFileSync(path.join(shots, name + '.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
}
// The card is whole, and its words are the shell's in the page's language.
async function looks(game, keys, name) {
    for (const [w, h] of [[844, 390], [320, 568], [390, 844]]) {
        await size(w, h);
        const fits = await page.run(`(() => { const c = document.querySelector('.ask[open] .ask-card'), r = c.getBoundingClientRect();
            return r.top >= 8 && r.left >= 8 && r.right <= innerWidth - 8 && r.bottom <= innerHeight - 8 && [...c.querySelectorAll('*')].every(e => e.scrollWidth <= e.clientWidth + 1); })()`);
        assert(fits, `${game}: the question fits ${w}×${h}`);
    }
    const [said, want] = await page.run(`(() => { const t = (window.ArcadeCommon || window.PuzzleCommon).i18n.t;
        return [[...document.querySelectorAll('.ask[open] :is(.ask-title, .ask-message, button)')].map(e => e.textContent), ${JSON.stringify(keys)}.map(k => t(k))]; })()`);
    assert.deepEqual(said, want, game + ': the question’s words');
    assert(want.every((text, i) => text !== keys[i]), game + ': every word is translated');
    await shot(name);
}

// Flick one dart up the board, always equally fast, and wait until it has landed.
async function throwDart() {
    await until("!document.querySelector('.darts-dialog[open]')", 'the board is free');
    await page.run("document.querySelector('#match-panel').scrollIntoView({ block: 'end', behavior: 'instant' })");
    const [x, y] = await page.run("(() => { const r = document.querySelector('#stage').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.8]; })()");
    await page.run('window.__clock = holdClock(window); true');
    await touch(x, y, x, y - 170, () => page.run('__clock.step(60)'));
    await page.run('__clock.release()');
    await until('window.__progress()', 'the dart lands');
}
async function arcade(game) {
    const how = ARCADE[game];
    const start = async () => {
        await page.run(how.start);
        await until("__shell.state === 'playing' && document.querySelector('#restart-btn').disabled === false", game + ' starts');
    };
    const ready = () => until(how.ready || 'true', game + ' loads', 60000);
    // Ask again after a restart, whichever way this game restarts.
    const again = async () => { if (await state() !== 'playing') await start(); };
    const loses = how.loses || 'askRestartLoses';
    const restart = () => how.full ? page.run(click('#restart-btn')) : tap('#restart-btn');

    await open(game, 'zh'); await ready(); await start();
    await restart();
    await asked(game + ': Restart right after starting', false);
    await again();
    if (how.throws) {   // darts counts throws, not time
        await throwDart();
        await key('r');
        await asked(game + ': Restart after a throw');
        await key('Escape');
    }
    await page.run('window.__enough = true');
    await restart();
    await asked(game + ': Restart during a run');
    assert.equal(await page.run('__shell.asking'), true);
    assert.equal(await state(), how.held ? 'playing' : 'paused', game + ': the run is held');
    // The first tap lands where the player was tapping: neither button may take it as "restart".
    assert.equal(await page.run('__asked.asleep'), true, game + ': the losing button is asleep at first');
    assert.equal(await page.run("document.activeElement.dataset.ask"), 'keep', game + ': the safe answer has the focus');
    await touch(12, 12); await settle();
    await asked(game + ': a stray tap beside the card still');
    const steps = await page.run('window.__steps || 0');
    await looks(game, ['askRestart', loses, 'askKeep', 'restart'], game);
    const muted = await page.run('ArcadeCommon.audio.isMuted()');
    for (const k of ['p', 'r', 'm', 'ArrowLeft']) await key(k);
    await asked(game + ': with the page’s keys asleep it still');
    assert.equal(await page.run('ArcadeCommon.audio.isMuted()'), muted, game + ': M sleeps');
    assert.equal(await page.run('window.__steps || 0'), steps, game + ': nothing moves meanwhile');
    await until('__asked.awakeAfter', game + ': the losing button wakes');
    assert(await page.run('__asked.awakeAfter') > 900, game + ': the losing button wakes late, a second after the question');
    await answer('keep');
    assert.equal(await state(), 'playing', game + ': Keep playing carries on');
    await until(`window.__steps > ${steps}`, game + ' moves again');

    await key('r'); await asked(game + ': R');
    await key('Escape'); await asked(game + ': after Esc', false);
    assert.equal(await state(), 'playing', game + ': Esc carries on');

    if (how.also) {
        await tap(how.also); await asked(game + ': ' + how.also);
        await key('Enter'); await asked(game + ': after Enter on the safe answer', false);
        assert.equal(await state(), 'playing', game + ': Enter carries on');
    }
    if (!how.held) {
        await page.run('__shell.pause()');
        assert.equal(await state(), 'paused');
        for (const press of [() => key('r'), ...(how.pausedAlso ? [() => page.run(click(how.pausedAlso))] : [])]) {
            await press(); await asked(game + ': Restart while paused');
            assert.equal(await page.run("document.querySelector('.ask[open] [data-ask=\"keep\"]').textContent"), '取消', game + ': paused, the safe answer is Cancel');
            await answer('keep');
            assert.equal(await state(), 'paused', game + ': a paused run stays paused');
        }
        await page.run('__shell.resume()');
        await until("__shell.state === 'playing'", game + ' resumes');
    }
    await restart(); await asked(game + ': Restart');
    await answer('lose');
    const after = await state();
    assert(after === 'idle' || after === 'playing', game + ': Restart restarts, not ' + after);
    if (after === 'playing') { await page.run('window.__enough = undefined'); await restart(); await asked(game + ': the fresh run', false); }
    await settle();
    await again();   // and the game still starts afterwards
    if (game !== 'darts') {
        // The run ended by itself: Play again throws nothing away.
        await page.run('window.__enough = true; __shell.gameOver({ score: 0 })');
        if (await state() === 'over' && !(await page.run("document.querySelector('#restart-btn').disabled"))) {
            await restart();
            await asked(game + ': Restart after the run ended', false);
        }
    }

    await open(game, 'en'); await ready(); await start();
    await page.run('window.__enough = true');
    if (!how.throws) { await key('r'); await looks(game, ['askRestart', loses, 'askKeep', 'restart'], game + '-en'); }
}

async function puzzle(game) {
    const settled = "document.readyState === 'complete' && (!document.querySelector('.puzzle-progress') || document.querySelector('.puzzle-progress').hidden) && !document.querySelector('#new-game-btn').disabled && !document.querySelector('#reset-btn').disabled";
    const undoable = () => page.run("!document.querySelector('#undo-btn').disabled");
    const moved = async () => await undoable() && await page.run('__history.changed()');
    const fresh = () => until(settled, game + ' is ready', 90000);
    // One real move: tap cells (and type a 1), then short drags, until something can be undone.
    const move = async () => {
        await page.run("document.querySelector('#board').scrollIntoView({ block: 'center', behavior: 'instant' })");
        const r = await page.run("(() => { const r = document.querySelector('#board').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()");
        // Zip only starts from its "1"; the other dragged boards need no taps first.
        const one = game === 'zip' && await page.run("(() => { const e = [...document.querySelectorAll('#board text')].find(e => e.textContent === '1').getBoundingClientRect(); return [e.left + e.width / 2, e.top + e.height / 2]; })()");
        if (one) { await touch(...one); await settle(); if (await moved()) return; }
        const cells = ['unshackle', 'hashi', 'patches', 'sumbreak', 'zip'].includes(game) ? [] : [[.3, .3], [.1, .5], [.6, .2], [.8, .8], [.45, .7]];
        if (game === 'unshackle') for (let i = 1; i <= 9 && !(await moved()); i++) { await key(String(i)); if (await seen("!document.querySelector('#undo-btn').disabled && __history.changed()", 1500)) return; }
        for (const [x, y] of cells) {
            await touch(r.x + r.w * x, r.y + r.h * y); await sleep(380);   // on purpose: two taps closer than this are a double tap
            await key('1');
            if (await moved()) return;
        }
        for (let y = .06; y < 1; y += .11) for (let x = .06; x < 1; x += .11) for (const [dx, dy] of [[.2, 0], [0, .2], [-.2, 0], [0, -.2]]) {
            if (await moved()) return;
            await touch(r.x + r.w * x, r.y + r.h * y, r.x + r.w * Math.min(.97, Math.max(.03, x + dx)), r.y + r.h * Math.min(.97, Math.max(.03, y + dy)));
            await settle();
        }
        await settle();
        assert(await moved(), game + ': no move could be made');
    };
    const url = () => page.run('location.href');
    const undo = async () => { await tap('#undo-btn'); await settle(); await fresh(); };

    await open(game, 'zh'); await fresh();
    const first = await url();
    await tap('#reset-btn'); await asked(game + ': Reset on an untouched board', false);
    await tap('#new-game-btn'); await asked(game + ': New Game on an untouched board', false);
    await settle(); await fresh();
    assert.notEqual(await url(), first, game + ': New Game made another puzzle');

    await move();
    const mine = await url();
    await tap('#new-game-btn'); await asked(game + ': New Game after a move');
    await looks(game, ['askNewGame', 'askNewGameLoses', 'askKeep', 'newGame'], game + '-new');
    await key('Escape'); await asked(game + ': after Esc', false);
    assert.equal(await url(), mine); assert(await undoable(), game + ': the move is still there');
    await tap('#reset-btn'); await asked(game + ': Reset after a move');
    await looks(game, ['askReset', 'askResetLoses', 'askKeep', 'reset'], game + '-reset');
    await answer('keep');
    assert(await undoable(), game + ': Keep playing keeps the move');
    await tap('#reset-btn'); await answer('lose');
    // A Reset can be undone: the work is back, and so is the question.
    await undo();
    await tap('#reset-btn'); await asked(game + ': Reset after undoing a Reset'); await answer('lose');
    await tap('#reset-btn'); await asked(game + ': Reset on the board just reset', false);
    await tap('#new-game-btn'); await asked(game + ': New Game on the board just reset', false);
    await settle(); await fresh();
    await move();
    await tap('#new-game-btn'); await asked(game + ': New Game after a move');
    await answer('lose'); await settle(); await fresh();
    assert.notEqual(await url(), mine, game + ': the answer makes a new puzzle');
    assert.equal(await undoable(), false, game + ': with nothing to undo');

    await move();
    for (let i = 0; i < 30 && await undoable(); i++) await undo();
    await tap('#new-game-btn'); await asked(game + ': New Game after undoing every move', false);
    await settle(); await fresh();
    await move();
    // Solved, as far as the shell knows. Set by the tap itself: games judge the board again a
    // moment after a move, and would take it back.
    await page.run("addEventListener('click', () => __shell.setWin(true), { capture: true, once: true })");
    await tap('#new-game-btn'); await asked(game + ': New Game after solving', false);
}

// The shell's own rule: nothing to lose in the first seconds of play, then something. The game
// counts what it has played, and on a busy machine that is less than the time gone by.
async function threshold() {
    const played = seconds => until(`window.__played >= ${seconds}`, seconds + ' seconds of play', 90000);
    await open('colour-ladder', 'en');
    await page.run(click('#overlay-btn'));
    await played(5);
    await key('r'); await asked('five seconds into a run Restart', false);
    await page.run('window.__played = 0; ' + click('#overlay-btn'));
    await played(10.1);
    await key('r'); await asked('ten seconds into a run Restart');
    await key('Escape');
}
// Two games whose clocks cannot be paused: the time the question took must be given back.
async function clocks() {
    const WAIT = 4000;
    const held = async (name) => {
        await page.run('window.__enough = true');
        await key('r'); await asked(name + ': R');
        await sleep(WAIT);
        await key('Escape');
        const [ms, up] = await page.run('[window.__held, __asked.up]');
        assert(up >= WAIT && ms >= up && ms < up + 500, name + ': given back ' + ms + ' ms for a question that was up ' + up + ' ms');
    };
    await open('darts', 'en');
    await page.run(`(() => { const s = document.querySelector('#timer-select'); s.value = '30000'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await page.run(ARCADE.darts.start);
    await until("__shell.state === 'playing' && !document.querySelector('#turn-timer').hidden", 'a timed darts turn');
    const left = () => page.run("Number(document.querySelector('#turn-timer').textContent.match(/\\d+/)[0])");
    await throwDart();
    const before = await left();
    await held('darts');
    await sleep(1100);   // on purpose: the readout is repainted every second
    const spent = before - await left();
    assert(spent <= 3, 'darts: the turn clock waited too (' + spent + 's went by)');
    await open('beam', 'en');
    await page.run(ARCADE.beam.start);
    await until("__shell.state === 'playing'", 'beam');
    await held('beam');
}

(async () => {
    const pages = fs.readdirSync(path.join(root, 'games')).filter(f => f.endsWith('.html'));
    const listed = new Set([...Object.keys(ARCADE), ...PUZZLES, ...Object.keys(NOT_ASKED)]);
    for (const file of pages) {
        const html = fs.readFileSync(path.join(root, 'games', file), 'utf8');
        if (/id="(restart-btn|new-game-btn|reset-btn|reset)"/.test(html)) assert(listed.has(file.slice(0, -5)), file + ' has a Restart, New Game or Reset button: list it in tools/restart-browser-check.js');
    }
    const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.wasm': 'application/wasm' };
    const server = http.createServer((req, res) => {
        const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
        if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404).end(); return; }
        res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    base = 'http://127.0.0.1:' + server.address().port;
    page = await openChrome({ bin, graphics: 'angle', flags: ['--hide-scrollbars', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], scripts: [HOOK, IN_PAGE_HOLD_CLOCK] });
    const failed = [];
    try {
        await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
        await size(390, 844);
        const jobs = [...Object.keys(ARCADE).map(g => [g, () => arcade(g)]), ...PUZZLES.map(g => [g, () => puzzle(g)]), ['threshold', threshold], ['clocks', clocks]];
        // Dealt out in turn: the slow pages (3D, generators) lie side by side in the lists.
        for (const [name, run] of jobs.filter(([name]) => !only.length || only.includes(name)).filter((_, i) => i % parts === part - 1)) {
            const from = Date.now();
            try {
                await run();
                const errors = page.take().filter(e => !/net::|Failed to (load|fetch)|firebase|ERR_/i.test(e));
                assert.deepEqual(errors, [], name + ': no script errors');
                console.log('ok   ' + name + ' (' + ((Date.now() - from) / 1000).toFixed(1) + 's)');
            } catch (error) {
                failed.push(name);
                console.log('FAIL ' + name + ': ' + error.stack);
                await shot('failed-' + name);
                await size(390, 844);
            }
        }
    } finally { await page.close(); server.close(); }
    if (failed.length) { console.log('FAIL: ' + failed.join(', ')); process.exitCode = 1; }
    else console.log('PASS: Restart, Reset and New Game ask exactly when there is something to lose (not asked on purpose: ' + Object.keys(NOT_ASKED).join(', ') + ')');
})().catch(error => { console.error(error); process.exitCode = 1; });
