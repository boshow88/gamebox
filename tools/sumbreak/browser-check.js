/** node tools/sumbreak/browser-check.js [chrome-path] [--shots] — Sumbreak in real headless Chrome
 * over CDP: the shared puzzle layout (compared with Tango), mouse, touch and keyboard merging,
 * undo / reset, hints (Hard's search steps too), dead ends, the solution overlay, win and new game, rectangular boards,
 * ×2, ×4 and +1 to +5 tiles, difficulty-chosen shapes and old links, puzzles made ahead in a worker (and
 * without one), language, responsive layout, the launcher card, and smoke loads of other
 * puzzle pages.
 * Every UI move is mirrored by the Node engine and the rendered board compared.
 * Serves the repo locally and stubs js/net/net.js, so Firebase is never loaded. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const devtoolsPort = require('../helpers/devtools-port.js');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const Rules = require('../../js/games/sumbreak/rules.js');
const Solver = require('../../js/games/sumbreak/solver.js');
const Reasoning = require('../../js/games/sumbreak/reasoning.js');
const Gen = require('../../js/generators/sumbreak.js');
const { accountStub } = require('../helpers/birthday-browser-fixtures.js');

const root = path.resolve(__dirname, '..', '..');
const chrome = process.argv.slice(2).find((a) => !a.startsWith('--')) || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const shots = process.argv.includes('--shots') ? [] : null;
const R = Rules.DEFAULT;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const SMOKE = ['guards', 'tango', 'sudoku', 'zip', 'hashi', 'queens', 'nonogram', 'patches', 'unshackle'];

// A rectangular start position of numbers only that exercises every feedback path: a tile
// with no partner, a losing merge that still leaves moves, and a dead end within a few merges.
function pickPuzzle() {
    for (let seed = 1; seed <= 400; seed++) {
        const p = Gen.generate({ difficulty: 'easy', seed });
        if (p.rows === p.cols) continue;
        const start = R.parse(p.board), solver = Solver.createSolver(R);
        if (!R.numbersOnly(start)) continue;
        const lonely = R.tiles(start).find((i) => !R.legalMoves(start).some((m) => m.from === i));
        const a = solver.analyze(start);
        const losing = a.moves.find((m) => m.outcome === 'lose' && R.status(R.applyMerge(start, m)) === 'playing');
        let dead = null;
        const queue = [[start, []]];
        while (queue.length && !dead) {
            const [b, moves] = queue.shift();
            if (moves.length >= 4) continue;
            for (const m of R.legalMoves(b)) {
                const next = R.applyMerge(b, m), path = moves.concat([m]);
                if (R.status(next) === 'dead-end') { dead = path; break; }
                queue.push([next, path]);
            }
        }
        if (lonely === undefined || !losing || !dead) continue;
        const solution = solver.solve(start), m0 = solution[0];
        // A direction (rows, cols) pointing away from every merge the first tile could make.
        const at = (i) => [Math.floor(i / start.cols), i % start.cols], [r0, c0] = at(m0.from);
        const aims = R.neighbors(start, m0.from).filter((j) => R.canMerge(start, m0.from, j)).map((j) => [at(j)[0] - r0, at(j)[1] - c0]);
        const away = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]
            .find(([dr, dc]) => aims.every(([ar, ac]) => (dr * ar + dc * ac) / Math.hypot(dr, dc) <= 0.45));
        if (!away) continue;
        return { p, start, solver, lonely, losing, dead, solution, away };
    }
    throw new Error('No suitable seed');
}
// A medium 4×4 with a ×4 tile, a number merging onto it and a multiplier merging onto a number.
function pickMul() {
    for (let seed = 1; seed < 100; seed++) {
        const t0 = Date.now(), p = Gen.generate({ difficulty: 'medium', seed }), ms = Date.now() - t0;
        const start = R.parse(p.board), moves = R.legalMoves(start), isMul = (i) => start.cells[i].type === 'mul';
        const into = moves.find((m) => start.cells[m.to] === R.mul(4) && R.status(R.applyMerge(start, m)) === 'playing');
        const onto = moves.find((m) => isMul(m.from) && R.status(R.applyMerge(start, m)) === 'playing');
        if (into && onto) return { p, start, into, onto, ms };
    }
    throw new Error('No medium puzzle with a ×4 tile');
}
// A Hard puzzle whose first hint is a search step: a winning merge no technique explains.
function pickSearch() {
    for (let seed = 1; seed < 100; seed++) {
        const p = Gen.generate({ difficulty: 'hard', seed }), start = R.parse(p.board);
        const t0 = Date.now(), step = Reasoning.nextStep(R, start, { solver: Solver.createSolver(R) }), ms = Date.now() - t0;
        if (step.technique === 'search') return { p, start, step, ms };
    }
    throw new Error('No hard puzzle that starts with a search step');
}
// The first Hard puzzle on 4×5.
function pickWide() {
    for (let seed = 1; seed < 100; seed++) {
        const p = Gen.generate({ difficulty: 'hard', seed }), start = R.parse(p.board);
        if (start.rows === 4 && start.cols === 5) return { p, start };
    }
    throw new Error('No hard puzzle on 4×5');
}
// A Hard puzzle from a milestone build, which starts with empty cells.
function pickHoles() {
    for (let seed = 1; seed < 100; seed++) {
        const p = Gen.generate({ difficulty: 'hard', seed }), start = R.parse(p.board);
        if (R.tileCount(start) < start.rows * start.cols) return { p, start };
    }
    throw new Error('No hard puzzle with empty cells');
}
// An easy puzzle with an adder, a number merging onto it and the adder merging onto a number.
function pickAdd() {
    for (let seed = 1; seed < 300; seed++) {
        const p = Gen.generate({ difficulty: 'easy', seed });
        const start = R.parse(p.board), moves = R.legalMoves(start), isAdd = (i) => start.cells[i].type === 'add';
        const into = moves.find((m) => isAdd(m.to) && R.status(R.applyMerge(start, m)) === 'playing');
        const onto = moves.find((m) => isAdd(m.from) && R.status(R.applyMerge(start, m)) === 'playing');
        if (into && onto) return { p, start, into, onto };
    }
    throw new Error('No easy puzzle with an adder');
}

// `hits` counts requests per path; paths in `blocked` answer 404 without counting as missing.
function serve(missing, hits, blocked) {
    return http.createServer((request, response) => {
        const url = new URL(request.url, 'http://localhost');
        hits[url.pathname] = (hits[url.pathname] || 0) + 1;
        if (blocked.has(url.pathname)) { response.writeHead(404); response.end(); return; }
        let body;
        if (url.pathname === '/js/net/net.js') body = accountStub;
        else {
            const file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
                if (url.pathname !== '/favicon.ico') missing.push(url.pathname);
                response.writeHead(404); response.end(); return;
            }
            body = fs.readFileSync(file);
        }
        const type = TYPES[path.extname(url.pathname)] || 'text/javascript';
        response.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(body);
    });
}

function connect(wsUrl) {
    return new Promise((resolve, reject) => {
        const socket = new WebSocket(wsUrl), pending = new Map(), listeners = new Map();
        let id = 0;
        socket.addEventListener('message', (event) => {
            const msg = JSON.parse(String(event.data));
            if (msg.id) {
                const task = pending.get(msg.id);
                if (!task) return;
                pending.delete(msg.id);
                if (msg.error) task.reject(new Error(msg.error.message)); else task.resolve(msg.result);
            } else for (const fn of [...(listeners.get(msg.method) || [])]) fn(msg.params);
        });
        socket.addEventListener('error', reject, { once: true });
        socket.addEventListener('open', () => resolve({
            send: (method, params = {}) => new Promise((res, rej) => {
                const n = ++id;
                pending.set(n, { resolve: res, reject: rej });
                socket.send(JSON.stringify({ id: n, method, params }));
            }),
            on: (method, fn) => { if (!listeners.has(method)) listeners.set(method, []); listeners.get(method).push(fn); },
            once: (method) => new Promise((res) => {
                const list = listeners.get(method) || [];
                const fn = (params) => { list.splice(list.indexOf(fn), 1); res(params); };
                list.push(fn); listeners.set(method, list);
            }),
            close: () => socket.close(),
        }), { once: true });
    });
}

(async () => {
    const pick = pickPuzzle(), mulPick = pickMul(), addPick = pickAdd(), holePick = pickHoles(), searchPick = pickSearch(), widePick = pickWide();
    const missing = [], errors = [], hits = {}, blocked = new Set();
    const server = serve(missing, hits, blocked);
    const WORKER = '/js/games/sumbreak/worker.js', workers = () => hits[WORKER] || 0;
    const until = async (fn, what, ms = 10000) => {
        const end = Date.now() + ms;
        while (Date.now() < end) { if (fn()) return; await pause(40); }
        throw new Error('Timed out waiting for ' + what);
    };
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'gamebox-sumbreak-browser-'));
    let browser, cdp;
    try {
        // Newer Chrome gives no WebGL without a GPU unless asked; Tangle, opened from the launcher, needs it.
        browser = spawn(chrome, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check',
            '--disable-background-networking', '--user-data-dir=' + profile, '--window-size=1100,1000', '--lang=en-US',
            '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', 'about:blank'], { windowsHide: true });
        let diagnostics = '';
        browser.stderr.on('data', (chunk) => { diagnostics += chunk; });
        const portFile = path.join(profile, 'DevToolsActivePort'), deadline = Date.now() + 30000;
        while (!devtoolsPort(portFile) && Date.now() < deadline) await pause(50);
        assert.ok(devtoolsPort(portFile), 'Chrome debugging port: ' + diagnostics.slice(-1500));
        const port = devtoolsPort(portFile)[0];
        let target;
        while (!target && Date.now() < deadline) {
            target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
            if (!target) await pause(50);
        }
        cdp = await connect(target.webSocketDebuggerUrl);
        await cdp.send('Page.enable');
        await cdp.send('Runtime.enable');
        cdp.on('Runtime.exceptionThrown', (p) => errors.push((p.exceptionDetails.exception && p.exceptionDetails.exception.description) || p.exceptionDetails.text));
        cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error') errors.push('console.error: ' + p.args.map((a) => a.value || a.description).join(' ')); });
        cdp.on('Page.javascriptDialogOpening', (p) => { errors.push('unexpected dialog: ' + p.message); cdp.send('Page.handleJavaScriptDialog', { accept: true }); });

        const evaluate = async (expression) => {
            const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
            if (r.exceptionDetails) throw new Error('evaluate: ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text));
            return r.result.value;
        };
        const waitFor = async (expression, what, ms = 15000) => {
            const end = Date.now() + ms;
            while (Date.now() < end) { if (await evaluate(expression)) return; await pause(40); }
            throw new Error('Timed out waiting for ' + what);
        };
        const open = async (pathname) => {
            const loaded = cdp.once('Page.loadEventFired');
            await cdp.send('Page.navigate', { url: base + pathname });
            await loaded;
        };
        const text = (sel) => evaluate(`document.querySelector(${JSON.stringify(sel)})?.textContent.trim() ?? null`);
        const hidden = (sel) => evaluate(`document.querySelector(${JSON.stringify(sel)}).hidden`);
        const count = (sel) => evaluate(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
        // Reset and New Game ask first when there is work on the board: the answer here is yes.
        const clickEl = (sel) => evaluate(`(async () => {
            document.querySelector(${JSON.stringify(sel)}).click();
            const yes = document.querySelector('dialog.ask[open] [data-ask="lose"]');
            if (!yes) return;
            while (yes.disabled) await new Promise((done) => setTimeout(done, 20));
            yes.click();
        })()`);
        // --shots: PNGs of key states in the temp folder, for eyeballing the styling.
        const shot = async (name) => {
            if (!shots) return;
            await pause(380);
            const file = path.join(os.tmpdir(), `gamebox-sumbreak-${name}.png`);
            fs.writeFileSync(file, Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
            shots.push(file);
        };
        const noErrors = (where) => { assert.deepEqual(errors, [], 'page errors on ' + where); assert.deepEqual(missing, [], 'missing files on ' + where); };

        // Board as rendered: each tile group sits at its cell centre (GAP + CELL/2 + k·(CELL+GAP));
        // a multiplier tile reads "×2" or "×4" and is filled violet, an adder reads "+1" to "+5"
        // and is filled orange.
        let shape = { rows: 3, cols: 3 };
        const readBoard = () => evaluate(`(() => {
            const rows = ${shape.rows}, cols = ${shape.cols}, out = Array(rows * cols).fill('.'), violet = [], orange = [];
            const at = (g) => /translate\\(([-\\d.]+) ([-\\d.]+)\\)/.exec(g.getAttribute('transform')).slice(1).map(Number);
            for (const g of document.querySelectorAll('#board .sumbreak-tiles > g')) {
                const inner = g.firstElementChild;
                if (inner.classList.contains('sumbreak-ghost')) continue;
                const [x, y] = at(g), i = Math.round((y - 58) / 108) * cols + Math.round((x - 58) / 108);
                out[i] = inner.querySelector('text').textContent;
                const fill = inner.querySelector('rect').getAttribute('fill');
                if (fill === '#7c3aed') violet.push(i);
                if (fill === '#c2410c') orange.push(i);
            }
            return { cells: Array.from({ length: rows }, (_, r) => out.slice(r * cols, r * cols + cols).join(' ')).join('/'), violet, orange };
        })()`);
        const expectBoard = async (board, what) => {
            shape = board;
            const seen = await readBoard();
            assert.equal(seen.cells, R.serialize(board).replace(/x(\d+)/g, '×$1'), what);
            assert.deepEqual(seen.violet, R.tiles(board).filter((i) => board.cells[i].type === 'mul'), what + ': multipliers are violet');
            assert.deepEqual(seen.orange, R.tiles(board).filter((i) => board.cells[i].type === 'add'), what + ': adders are orange');
        };
        const point = (i) => evaluate(`(() => {
            const svg = document.getElementById('board');
            const p = new DOMPoint(${58 + (i % shape.cols) * 108}, ${58 + Math.floor(i / shape.cols) * 108}).matrixTransform(svg.getScreenCTM());
            return { x: p.x, y: p.y };
        })()`);
        const viewBox = () => evaluate(`document.getElementById('board').getAttribute('viewBox')`);
        const viewBoxOf = (b) => `0 0 ${b.cols * 108 + 8} ${b.rows * 108 + 8}`;
        // The board keeps its own proportions instead of being letterboxed in a square.
        const proportions = () => evaluate(`(() => { const r = document.getElementById('board').getBoundingClientRect(); return r.width / r.height; })()`);
        const live = () => text('#sumbreak-live');
        const disabled = (sel) => evaluate(`document.querySelector(${JSON.stringify(sel)}).disabled`);
        const pressed = (sel) => evaluate(`document.querySelector(${JSON.stringify(sel)}).getAttribute('aria-pressed')`);
        const hasClass = (sel, cls) => evaluate(`document.querySelector(${JSON.stringify(sel)}).classList.contains(${JSON.stringify(cls)})`);
        const urlParam = (name) => evaluate(`new URLSearchParams(location.search).get(${JSON.stringify(name)})`);
        // Reveal as drawn: the cells ringed as the next merge (source, then destination), the
        // numbers on the badges, the numbers drawn as the next step, and any arrow.
        const revealDrawn = () => evaluate(`(() => {
            const cell = (x, y) => Math.round((y - 58) / 108) * ${shape.cols} + Math.round((x - 58) / 108);
            const v = (el, name) => Number(el.getAttribute(name));
            const nums = (sel) => [...document.querySelectorAll(sel)].map((t) => Number(t.textContent));
            return {
                rings: [...document.querySelectorAll('#board .sumbreak-reveal-ring')].map((r) => cell(v(r, 'x') + v(r, 'width') / 2, v(r, 'y') + v(r, 'height') / 2)),
                numbers: nums('#board .sumbreak-reveal-num'),
                next: nums('#board .sumbreak-reveal-num.next'),
                arrows: document.querySelectorAll('#board .sumbreak-arrow').length,
            };
        })()`);
        // What Reveal should draw when `move` is the next of `merges` remaining merges.
        const planned = (move, merges) => ({
            rings: move ? [move.from, move.to] : [],
            numbers: Array.from({ length: merges }, (_, k) => k + 1),
            next: move ? [1] : [],
            arrows: 0,
        });
        const ringed = (drawn) => ({ from: drawn.rings[0], to: drawn.rings[1] });
        // A tile the open hint calls "ringed in red" has a red ring, and only then; every
        // multiplier or adder it names is drawn as a tile.
        const refRingsMatch = async () => {
            const says = await text('#hint-banner'), rings = await count('#board .sumbreak-ref-ring');
            assert.equal(rings > 0, /ringed in red/.test(says), `red rings ${rings} for: ${says}`);
            if (/the two \d+s ringed in red/.test(says)) assert.equal(rings, 2, 'two tiles ringed in red');
            assert.equal(await count('#hint-banner .sumbreak-chip'), (says.match(/×\d+|\+\d+/g) || []).length, `wildcards drawn as tiles in: ${says}`);
            assert.equal(await count('#hint-banner .sumbreak-chip.add'), (says.match(/\+\d+/g) || []).length, `adders drawn as orange tiles in: ${says}`);
        };
        // The page chrome a player sees, to compare with the other LinkedIn-style puzzles.
        const layoutOf = () => evaluate(`(() => {
            const label = (el) => { const l = el.querySelector('[data-i18n]'); return l ? l.dataset.i18n : el.textContent.trim(); };
            return {
                toolbar: [...document.querySelectorAll('.game-toolbar .toolbar-group')].map((g) => g.querySelector('.toolbar-label').dataset.i18n),
                actions: [...document.querySelectorAll('.game-toolbar .toolbar-action .btn')].map((b) => b.id + ':' + label(b)),
                row: [...document.querySelectorAll('.action-row .btn')].map((b) => b.id + ':' + label(b) + ':' + b.dataset.i18nTitle),
                status: [...document.querySelectorAll('.status-row > .status-item')].map((s) => (s.querySelector('.timer') ? 'timer' : [...s.classList].filter((c) => c !== 'status-item' && c !== 'active').join('.'))),
                below: [...document.querySelectorAll('.board-wrap ~ *')].filter((el) => !el.classList.contains('sumbreak-sr')).map((el) => el.className.split(' ')[0]),
            };
        })()`);
        const mouse = (type, p, held) => cdp.send('Input.dispatchMouseEvent', {
            type, x: p.x, y: p.y, button: held || type !== 'mouseMoved' ? 'left' : 'none', buttons: held ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1,
        });
        const click = async (i) => { const p = await point(i); await mouse('mouseMoved', p); await mouse('mousePressed', p, true); await mouse('mouseReleased', p); };
        const dragPath = async (a, b, during) => {
            await mouse('mouseMoved', a); await mouse('mousePressed', a, true);
            for (let k = 1; k <= 6; k++) await mouse('mouseMoved', { x: a.x + ((b.x - a.x) * k) / 6, y: a.y + ((b.y - a.y) * k) / 6 }, true);
            if (during) await during();
            await mouse('mouseReleased', b);
        };
        const drag = async (from, to, during) => dragPath(await point(from), await point(to), during);
        // The screen point `rows` and `cols` cells (fractions allowed) from the centre of cell i.
        const offset = async (i, rows, cols) => {
            const a = await point(i), n = await point(i % shape.cols ? i - 1 : i + 1), pitch = Math.abs(n.x - a.x);
            return { x: a.x + cols * pitch, y: a.y + rows * pitch };
        };
        const dragBy = async (from, rows, cols) => dragPath(await point(from), await offset(from, rows, cols));
        const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1, radiusX: 4, radiusY: 4, force: 1 }] : [] });
        const tapTouch = async (i) => { const p = await point(i); await touch('touchStart', p); await touch('touchEnd'); await pause(30); };
        const dragTouchPath = async (a, b) => {
            await touch('touchStart', a);
            for (let k = 1; k <= 6; k++) await touch('touchMove', { x: a.x + ((b.x - a.x) * k) / 6, y: a.y + ((b.y - a.y) * k) / 6 });
            await touch('touchEnd');
        };
        const dragTouch = async (from, to) => dragTouchPath(await point(from), await point(to));
        const VK = { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Enter: 13, Escape: 27, z: 90 };
        const key = async (k, modifiers = 0) => {
            const params = { key: k, code: k.length === 1 ? 'Key' + k.toUpperCase() : k, windowsVirtualKeyCode: VK[k], modifiers };
            await cdp.send('Input.dispatchKeyEvent', Object.assign({ type: 'rawKeyDown' }, params));
            await cdp.send('Input.dispatchKeyEvent', Object.assign({ type: 'keyUp' }, params));
        };
        const cursorTo = async (i) => {
            for (let k = 0; k < Math.max(shape.rows, shape.cols); k++) { await key('ArrowUp'); await key('ArrowLeft'); }
            for (let r = 0; r < Math.floor(i / shape.cols); r++) await key('ArrowDown');
            for (let c = 0; c < i % shape.cols; c++) await key('ArrowRight');
        };
        const sumbreakPage = (difficulty, seed) => `/games/sumbreak.html?diff=${difficulty}&seed=${seed.toString(36)}`;
        const ready = (ms) => waitFor(`document.querySelectorAll('#board .sumbreak-tile').length > 0 && !document.getElementById('new-game-btn').disabled && !document.getElementById('reset-btn').disabled`, 'puzzle ready', ms);
        const play = async (moves, board) => { let b = board; for (const m of moves) { await click(m.from); await click(m.to); b = R.applyMerge(b, m); } return b; };

        // ---------- layout: the same page chrome as the other LinkedIn-style puzzles ----------
        await open('/games/tango.html');
        await waitFor(`document.querySelector('#board').childElementCount > 0`, 'tango board', 20000);
        const tango = await layoutOf();
        const { p, start, solver, lonely, losing, dead, solution, away } = pick;
        await open(sumbreakPage(p.difficulty, p.seed));
        await ready();
        await until(() => workers() === 2, 'the puzzle and the next one are made in workers');
        const page = await layoutOf();
        const firstTwo = (rows) => rows.map((s) => s.split(':').slice(0, 2).join(':'));
        assert.deepEqual(page.toolbar, tango.toolbar.filter((g) => g !== 'boardSize'), 'toolbar: difficulty only, which picks the board shape');
        assert.deepEqual(page.actions, tango.actions, 'toolbar actions: new game and share');
        assert.deepEqual(firstTwo(page.row), firstTwo(tango.row), 'action row: undo, reset, hint, reveal');
        assert.equal(page.row[3], tango.row[3], 'reveal uses the shared solution-overlay wording');
        assert.deepEqual(page.status, tango.status, 'status row: timer, warning, win');
        assert.deepEqual(page.below, tango.below, 'below the board: hint banner, then how to play');
        assert.equal(await evaluate(`!!document.getElementById('size-seg')`), false, 'no board size selector');
        assert.equal(await evaluate(`document.querySelectorAll('.game-footer [data-i18n="sumbreakHelpWildHtml"] .sumbreak-chip').length`), 7, 'one line explains ×2, ×4 and +1 to +5 tiles, drawn as tiles');
        assert.equal(await evaluate(`document.querySelectorAll('.game-footer [data-i18n="sumbreakHelpWildHtml"] .sumbreak-chip.add').length`), 3, 'the adders in it are orange');
        assert.equal(await evaluate(`document.querySelector('#difficulty-seg .active').dataset.value`), p.difficulty);
        assert.equal(await urlParam('size'), null);
        for (const gone of ['sumbreak-analysis', 'sumbreak-feedback', 'sumbreak-win', 'sumbreak-dead', 'sumbreak-next', 'sumbreak-level', 'sumbreak-code', 'sumbreak-tiles']) {
            assert.equal(await evaluate(`!!document.getElementById('${gone}')`), false, `#${gone} is gone`);
        }
        await expectBoard(start, 'browser and Node generate the same puzzle for a seed');
        assert.equal(await viewBox(), viewBoxOf(start), `${start.rows}×${start.cols} viewBox`);
        assert.ok(Math.abs(await proportions() - (start.cols * 108 + 8) / (start.rows * 108 + 8)) < 0.02, 'a rectangular board keeps its proportions');
        assert.equal(await disabled('#undo-btn'), true);
        assert.equal(await pressed('#reveal-btn'), 'false');
        assert.equal(await hidden('#sumbreak-dead-pill'), true);
        assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'), 'no horizontal overflow at 1100px');
        await shot('start');

        // ---------- desktop: mouse ----------
        await click(lonely);
        assert.match(await live(), /has no equal neighbour/);
        assert.equal(await count('#board .sumbreak-tile.selected'), 0);
        assert.equal(await count('#board .sumbreak-tile.nope'), 1, 'a tile with no partner shakes');

        const m0 = solution[0];
        await click(m0.from);
        assert.equal(await count('#board .sumbreak-tile.selected'), 1);
        assert.equal(await count('#board .sumbreak-target'), R.legalMoves(start).filter((m) => m.from === m0.from).length, 'every valid destination is highlighted');
        assert.ok((await count('#board .sumbreak-tile.dim')) > 0, 'other tiles are dimmed');
        assert.match(await live(), /^Selected \d+\./);
        await shot('selected');
        await click(m0.from);
        assert.equal(await count('#board .sumbreak-tile.selected'), 0);
        assert.equal(await live(), 'Selection cleared.');

        await click(m0.from); await click(m0.to);
        const ghost = await count('#board .sumbreak-ghost');
        const after0 = R.applyMerge(start, m0);
        await expectBoard(after0, 'tap-tap merge');
        assert.equal(await count('#board .sumbreak-slot.empty'), 1);
        assert.equal(await count('#board .sumbreak-hole'), 1);
        assert.match(await live(), /^Merged into \d+\.$/);
        assert.equal(await disabled('#undo-btn'), false);

        await clickEl('#undo-btn');
        await expectBoard(start, 'undo button');
        assert.equal(await live(), 'Last merge undone.');

        let lifted = 0;
        await drag(m0.from, m0.to, async () => { lifted = await count('#board .sumbreak-tile.lifted'); });
        assert.equal(lifted, 1, 'the dragged tile follows the pointer');
        await expectBoard(after0, 'drag merge');
        await key('z', 2);
        await expectBoard(start, 'Ctrl+Z');

        // Fingers overshoot, drift and stop short: the drag's direction picks the target.
        const toward = [Math.floor(m0.to / start.cols) - Math.floor(m0.from / start.cols), (m0.to % start.cols) - (m0.from % start.cols)];
        for (const [what, rows, cols] of [
            ['past its target', toward[0] * 1.8, toward[1] * 1.8],
            ['askew', toward[0] + toward[1] * 0.45, toward[1] + toward[0] * 0.45],
            ['short of its target', toward[0] * 0.45, toward[1] * 0.45],
        ]) {
            await dragBy(m0.from, rows, cols);
            await expectBoard(after0, `a drag ${what} merges into it`);
            await key('z', 2);
            await expectBoard(start, `undo the drag ${what}`);
        }
        await dragBy(m0.from, away[0], away[1]);
        await expectBoard(start, 'a drag away from every partner does nothing');
        assert.equal(await count('#board .sumbreak-tile.selected'), 0, 'a failed drop restores the earlier selection');
        assert.equal(await live(), 'Selection cleared.');
        {
            const a = await point(m0.from), b = await point(m0.to);
            const dragBack = async () => {
                await mouse('mouseMoved', a); await mouse('mousePressed', a, true);
                await mouse('mouseMoved', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, true);
                await mouse('mouseMoved', a, true); await mouse('mouseReleased', a);
            };
            await dragBack();
            assert.equal(await count('#board .sumbreak-tile.selected'), 0, 'a drag brought back to its own cell leaves nothing selected');
            assert.equal(await count('#board .sumbreak-target'), 0, 'and no target highlighted');
            assert.equal(await count('#board .sumbreak-tile.dim'), 0, 'and nothing dimmed');
            assert.equal(await live(), 'Selection cleared.');
            await click(m0.from);
            await dragBack();
            assert.equal(await count('#board .sumbreak-tile.selected'), 1, 'it keeps a selection made before it');
            await click(m0.from);
            assert.equal(await count('#board .sumbreak-tile.selected'), 0);
        }

        // ---------- keyboard ----------
        await evaluate('document.getElementById("board").focus()');
        await key('ArrowUp');
        assert.equal(await count('#board .sumbreak-cursor'), 1, 'keyboard cursor appears');
        await cursorTo(m0.from); await key('Enter');
        assert.equal(await count('#board .sumbreak-tile.selected'), 1);
        assert.match(await text('#sumbreak-live'), /Row \d, column \d: \d+, selected/);
        await key('Escape');
        assert.equal(await count('#board .sumbreak-tile.selected'), 0);
        await cursorTo(m0.from); await key('Enter'); await cursorTo(m0.to);
        assert.match(await text('#sumbreak-live'), /can merge here/);
        await key('Enter');
        await expectBoard(after0, 'keyboard merge');

        // ---------- reset ----------
        const m1 = solution[1], after1 = R.applyMerge(after0, m1);
        await click(m1.from); await click(m1.to);
        await expectBoard(after1, 'second merge');
        await clickEl('#reset-btn');
        await expectBoard(start, 'reset');
        assert.equal(await live(), 'Back to the start.');
        await clickEl('#undo-btn');
        await expectBoard(after1, 'reset can be undone');
        await clickEl('#reset-btn');

        // ---------- hints: press to show one explained merge, press again to hide ----------
        const step = Reasoning.nextStep(R, start, { solver });
        await clickEl('#hint-btn');
        assert.equal(await hidden('#hint-banner'), false);
        assert.equal(await count('#hint-banner .hint-tier'), 0, 'no badges, as in the other puzzles');
        assert.equal(await hasClass('#hint-banner', 'error'), false);
        const hintSays = await text('#hint-banner');
        assert.ok(hintSays.length > 20, 'the hint explains itself');
        assert.ok((await count('#board .sumbreak-hint-ring')) > 0, 'the hint highlights the pair');
        if (['lone', 'forced-pair'].includes(step.technique)) assert.match(hintSays, /\b(top|bottom|left|right) \d/, 'the two tiles of a pair are named by position');
        await refRingsMatch();
        assert.ok((await count('#board line.sumbreak-arrow.move')) > 0, 'the hint shows the merge');
        assert.equal(await count('#board line.sumbreak-arrow.refuted'), (step.eliminated || []).length ? 1 : 0, 'at most one failing merge is drawn');
        await shot('hint');
        await clickEl('#hint-btn');
        assert.equal(await hidden('#hint-banner'), true, 'pressing Hint again hides it');
        assert.equal(await count('#board .sumbreak-hint-ring'), 0);
        await clickEl('#hint-btn');
        await click(step.move.from); await click(step.move.to);
        await expectBoard(R.applyMerge(start, step.move), 'following the hint');
        assert.equal(await hidden('#hint-banner'), true, 'a merge clears the hint');
        await clickEl('#reset-btn');

        // A losing merge: nothing tells on it until the player asks; the hint explains why
        // and how far to go back.
        await click(losing.from); await click(losing.to);
        assert.equal(await hidden('#sumbreak-dead-pill'), true, 'a lost position with moves left is not announced');
        await clickEl('#hint-btn');
        assert.equal(await hasClass('#hint-banner', 'error'), true);
        assert.match(await text('#hint-banner'), /can no longer be solved/);
        assert.match(await text('#hint-banner'), /Undo the last merge to get back on track\./);
        await shot('lost-hint');
        await clickEl('#undo-btn');
        await expectBoard(start, 'undo back to the solvable start');
        assert.equal(await hidden('#hint-banner'), true);

        // ---------- dead end ----------
        let b = await play(dead, start);
        await expectBoard(b, 'dead-end line');
        assert.equal(await hidden('#sumbreak-dead-pill'), false);
        assert.equal(await text('#sumbreak-dead-pill'), 'No merges left');
        assert.match(await live(), /nothing can merge/);
        await shot('dead-end');
        await clickEl('#undo-btn');
        assert.equal(await hidden('#sumbreak-dead-pill'), true);
        await clickEl('#reset-btn');
        await expectBoard(start, 'reset after a dead end');

        // ---------- reveal: the next merge as an arrow, the rest as numbered merges ----------
        await clickEl('#reveal-btn');
        assert.equal(await pressed('#reveal-btn'), 'true');
        assert.deepEqual(await revealDrawn(), planned(p.solution[0], solution.length),
            'every merge is numbered, and step 1 of the learned line is ringed and drawn stronger');
        await shot('reveal');
        await click(m0.from); await click(m0.to);
        const afterM0 = R.applyMerge(start, m0), followed = await revealDrawn(), followedNext = ringed(followed);
        assert.equal(solver.analyze(afterM0).moves.find((m) => m.from === followedNext.from && m.to === followedNext.to)?.outcome, 'win',
            'the rings follow the position to a winning merge');
        assert.deepEqual(followed, planned(followedNext, solution.length - 1), 'the numbering restarts from the position');
        await clickEl('#undo-btn');
        await click(losing.from); await click(losing.to);
        assert.deepEqual(await revealDrawn(), planned(null, 0), 'nothing to draw once the position is lost');
        assert.equal(await text('#sumbreak-dead-pill'), 'No solution from here');
        await clickEl('#hint-btn');
        await clickEl('#reveal-btn');
        assert.equal(await pressed('#reveal-btn'), 'false');
        assert.equal(await hidden('#sumbreak-dead-pill'), true, 'the lost warning belongs to Reveal');
        assert.equal(await hidden('#hint-banner'), true, 'toggling Reveal hides the hint');
        assert.equal(await count('#board .sumbreak-reveal-badge, #board .sumbreak-reveal-ring'), 0);
        await clickEl('#reset-btn');

        // ---------- win, undo out of the win, new game ----------
        b = await play(solution, start);
        await expectBoard(b, 'solution replay');
        assert.equal(await hidden('#win-message'), false, 'You Win! in the status row');
        assert.equal(await live(), 'Solved! One tile left.');
        assert.equal(await hasClass('#board', 'won'), true);
        assert.equal(await disabled('#hint-btn'), true);
        assert.equal(await disabled('#reveal-btn'), true);
        await shot('win');
        await key('z', 2);
        assert.equal(await hidden('#win-message'), true, 'undo leaves the win state');
        assert.equal(await disabled('#hint-btn'), false);
        const fin = solution[solution.length - 1];
        await clickEl('#reveal-btn');
        const last = await revealDrawn(), byCell = (x, y) => x - y;
        assert.deepEqual([...last.rings].sort(byCell), [fin.from, fin.to].sort(byCell), 'the rings are on the last two tiles');
        assert.deepEqual(last, planned(ringed(last), 1), 'the last merge is step 1 of 1');
        await clickEl('#reveal-btn');
        await click(fin.to); await click(fin.from);
        assert.equal(await hidden('#win-message'), false, 'the final merge works in either direction');
        const beforeNew = workers();
        await clickEl('#new-game-btn');
        await waitFor(`document.getElementById('win-message').hidden && new URLSearchParams(location.search).get('seed') !== '${p.seed.toString(36)}'`, 'new game');
        await ready();
        const nextSeed = parseInt(await urlParam('seed'), 36);
        await expectBoard(R.parse(Gen.generate({ difficulty: p.difficulty, seed: nextSeed }).board), 'the new puzzle matches its shared seed');
        await until(() => workers() === beforeNew + 1, 'the following puzzle is prepared');
        await pause(300);
        assert.equal(workers(), beforeNew + 1, 'New Game takes the prepared puzzle instead of making one');

        // ---------- difficulty picks the board: hard is 4×4 or 4×5, started as soon as it is picked ----------
        const beforeHard = workers();
        await clickEl('#difficulty-seg [data-value="hard"]');
        await until(() => workers() === beforeHard + 1, 'picking Hard starts making a hard puzzle');
        await clickEl('#new-game-btn');
        await waitFor(`new URLSearchParams(location.search).get('diff') === 'hard'`, 'hard puzzle', 60000);
        await ready();
        const hardSeed = parseInt(await urlParam('seed'), 36);
        const hard = R.parse(Gen.generate({ difficulty: 'hard', seed: hardSeed }).board);
        await expectBoard(hard, 'hard puzzle matches its seed');
        assert.ok(Gen.SHAPES.hard.some(([rows, cols]) => rows === hard.rows && cols === hard.cols), `hard is ${hard.rows}×${hard.cols}`);
        assert.equal(await viewBox(), viewBoxOf(hard));
        assert.equal(await urlParam('size'), null, 'links carry difficulty and seed only');
        await until(() => workers() === beforeHard + 2, 'the next hard puzzle is prepared');
        await pause(300);
        assert.equal(workers(), beforeHard + 2, 'New Game waits for the hard puzzle already being made');

        // ---------- ×2 and ×4 tiles: merge with any touching number, either way, and must be used ----------
        const { start: mulStart, into, onto } = mulPick, mulCell = into.to;
        const intoFactor = mulStart.cells[into.to].factor, ontoFactor = mulStart.cells[onto.from].factor;
        // The page also starts making the next medium puzzle, so allow for the two sharing the CPU.
        const loadBudget = 3 * mulPick.ms + 3000;
        let t0 = Date.now();
        await open(sumbreakPage('medium', mulPick.p.seed));
        await ready(loadBudget + 1000);
        const loadMs = Date.now() - t0;
        await expectBoard(mulStart, 'a medium puzzle with a ×4 tile matches its seed');
        assert.ok(loadMs < loadBudget, `a medium puzzle loads in time (${loadMs} ms, Node ${mulPick.ms} ms)`);
        await shot('mul');
        await evaluate('document.getElementById("board").focus()');
        await key('ArrowUp'); await cursorTo(mulCell);
        assert.match(await live(), /: ×4$/, 'the keyboard cursor reads out a ×4 tile');
        await click(into.from);
        assert.equal(await count('#board .sumbreak-target'), R.legalMoves(mulStart).filter((m) => m.from === into.from).length);
        await click(into.to);
        const source = mulStart.cells[into.from].value, intoBoard = R.applyMerge(mulStart, into);
        await expectBoard(intoBoard, 'a number dragged onto a ×4');
        assert.equal(intoBoard.cells[into.to].value, intoFactor * source, `${source} onto ×4 makes ${intoFactor * source} in the ×4 cell`);
        assert.equal(await live(), `Merged into ${intoFactor * source}.`);
        await clickEl('#undo-btn');
        await expectBoard(mulStart, 'undo a ×4 merge');
        await click(onto.from);
        assert.equal(await live(), `Selected ×${ontoFactor}. Tap a highlighted neighbour to merge into it.`);
        const numberNeighbours = R.neighbors(mulStart, onto.from).filter((j) => mulStart.cells[j].type === 'num');
        assert.equal(await count('#board .sumbreak-target'), numberNeighbours.length, 'a multiplier can merge onto every touching number');
        await shot('mul-selected');
        await click(onto.to);
        const dest = mulStart.cells[onto.to].value, ontoBoard = R.applyMerge(mulStart, onto);
        await expectBoard(ontoBoard, `a ×${ontoFactor} merged onto a number`);
        assert.equal(ontoBoard.cells[onto.to].value, ontoFactor * dest, `×${ontoFactor} onto ${dest} multiplies it in place`);
        await clickEl('#reset-btn');
        t0 = Date.now();
        await clickEl('#hint-btn');
        const hintMs = Date.now() - t0;
        assert.equal(await hidden('#hint-banner'), false);
        assert.ok(hintMs < 3000, `a medium hint answers quickly (${hintMs} ms)`);
        await refRingsMatch();
        await shot('hint-mul');
        await clickEl('#hint-btn');
        t0 = Date.now();
        await clickEl('#reveal-btn');
        const revealMs = Date.now() - t0;
        assert.deepEqual(await revealDrawn(), planned(mulPick.p.solution[0], 15), 'a medium reveal draws all 15 merges, multipliers included');
        assert.ok(revealMs < 3000, `a medium reveal answers quickly (${revealMs} ms)`);
        await shot('reveal-mul');
        await clickEl('#reveal-btn');
        const mulWin = await play(mulPick.p.solution, mulStart);
        await expectBoard(mulWin, 'a solution using every multiplier');
        assert.equal(await hidden('#win-message'), false, 'solved once the multipliers are used up');
        noErrors('sumbreak multiplier tiles');

        // ---------- +1 to +5 tiles: add to any touching number, either way, and must be used ----------
        const { start: addStart, into: addInto, onto: addOnto } = addPick;
        await open(sumbreakPage('easy', addPick.p.seed));
        await ready();
        await expectBoard(addStart, 'an easy puzzle with an adder matches its seed');
        await shot('add');
        const intoAmount = addStart.cells[addInto.to].amount, addend = addStart.cells[addInto.from].value;
        await click(addInto.from);
        await click(addInto.to);
        await expectBoard(R.applyMerge(addStart, addInto), 'a number merged onto an adder');
        assert.equal(await live(), `Merged into ${addend + intoAmount}.`, `${addend} onto +${intoAmount} makes ${addend + intoAmount}`);
        await clickEl('#undo-btn');
        await expectBoard(addStart, 'undo an adder merge');
        const ontoAmount = addStart.cells[addOnto.from].amount, addDest = addStart.cells[addOnto.to].value;
        await click(addOnto.from);
        assert.equal(await live(), `Selected +${ontoAmount}. Tap a highlighted neighbour to merge into it.`);
        const addNeighbours = R.neighbors(addStart, addOnto.from).filter((j) => addStart.cells[j] && addStart.cells[j].type === 'num');
        assert.equal(await count('#board .sumbreak-target'), addNeighbours.length, 'an adder can merge onto every touching number');
        await shot('add-selected');
        await click(addOnto.to);
        await expectBoard(R.applyMerge(addStart, addOnto), `+${ontoAmount} merged onto a number`);
        assert.equal(await live(), `Merged into ${addDest + ontoAmount}.`, `+${ontoAmount} onto ${addDest} adds in place`);
        await clickEl('#reset-btn');
        await clickEl('#hint-btn');
        assert.equal(await hidden('#hint-banner'), false);
        await refRingsMatch();
        await shot('hint-add');
        await clickEl('#hint-btn');
        await clickEl('#reveal-btn');
        assert.deepEqual(await revealDrawn(), planned(addPick.p.solution[0], R.tileCount(addStart) - 1), 'reveal draws every merge, adders included');
        await shot('reveal-add');
        await clickEl('#reveal-btn');
        await expectBoard(await play(addPick.p.solution, addStart), 'a solution using the adder');
        assert.equal(await hidden('#win-message'), false, 'solved once the adder is used up');
        noErrors('sumbreak adder tiles');

        // ---------- a milestone puzzle: the cells its build never reached start empty ----------
        const { p: holeP, start: holeStart } = holePick;
        await open(sumbreakPage('hard', holeP.seed));
        await ready();
        await expectBoard(holeStart, 'a hard puzzle that starts with empty cells matches its seed');
        assert.equal(await count('#board .sumbreak-hole'), holeStart.rows * holeStart.cols - R.tileCount(holeStart), 'its empty cells are drawn like emptied ones');
        await clickEl('#hint-btn');
        assert.equal(await hasClass('#hint-banner', 'error'), false);
        await refRingsMatch();
        await shot('holes-hint');
        await clickEl('#hint-btn');
        await expectBoard(await play(holeP.solution, holeStart), 'a solution from a board with empty cells');
        assert.equal(await hidden('#win-message'), false, 'solved from a board that started with empty cells');
        noErrors('sumbreak milestone puzzle');

        // ---------- a Hard search step: the hint shows a winning merge and says no technique explains it ----------
        const { p: searchP, start: searchStart, step: searchStep } = searchPick;
        await open(sumbreakPage('hard', searchP.seed));
        await ready();
        await expectBoard(searchStart, 'a hard puzzle that starts with a search step matches its seed');
        t0 = Date.now();
        await clickEl('#hint-btn');
        const searchMs = Date.now() - t0;
        assert.equal(await hidden('#hint-banner'), false);
        assert.equal(await hasClass('#hint-banner', 'error'), false, 'a search step still shows a merge');
        const searchSays = await text('#hint-banner');
        assert.ok(searchSays.startsWith(searchStep.pair ? 'The highlighted pair must merge.' : 'No simple deduction applies here.'), `a search hint says so (${searchSays})`);
        assert.ok(searchMs < 3000 + 3 * searchPick.ms, `a hard search hint answers in time (${searchMs} ms, Node ${searchPick.ms} ms)`);
        await shot('hint-search');
        await clickEl('#hint-btn');
        noErrors('sumbreak search hint');

        // An old link with a board size opens the puzzle for its difficulty and seed, and the
        // size drops out of the address.
        await open(`/games/sumbreak.html?size=4&diff=easy&seed=${(12345).toString(36)}`);
        await ready();
        await expectBoard(R.parse(Gen.generate({ difficulty: 'easy', seed: 12345 }).board), 'an old link ignores its size');
        assert.equal(await urlParam('size'), null, 'the stale size is dropped from the address');
        assert.equal(await urlParam('seed'), (12345).toString(36));

        // The page was first games/fuse.html; that address forwards with its query and fragment.
        await cdp.send('Page.navigate', { url: base + `/games/fuse.html?diff=easy&seed=${(4321).toString(36)}#again` });
        const end = Date.now() + 15000;
        for (let at = null; at !== '/games/sumbreak.html#again'; await pause(40)) {
            if (Date.now() > end) throw new Error('Timed out waiting for the fuse.html redirect');
            try { at = await evaluate('location.pathname + location.hash'); } catch (_) { /* mid-navigation */ }
        }
        await ready();
        await expectBoard(R.parse(Gen.generate({ difficulty: 'easy', seed: 4321 }).board), 'the old address opens the same puzzle');
        assert.equal(await urlParam('seed'), (4321).toString(36));
        noErrors('the fuse.html redirect');

        // Without a worker (blocked here) puzzles are made on the main thread.
        blocked.add(WORKER);
        await open(sumbreakPage('easy', 777));
        await ready();
        await expectBoard(R.parse(Gen.generate({ difficulty: 'easy', seed: 777 }).board), 'a puzzle made without a worker');
        blocked.delete(WORKER);
        noErrors('sumbreak without a worker');
        await open(sumbreakPage(p.difficulty, p.seed));
        await ready();

        // ---------- language ----------
        assert.equal(await evaluate('document.title'), 'Sumbreak · GameBox');
        await clickEl('#lang-toggle [data-lang="zh"]');
        assert.equal(await text('.game-title'), 'Sumbreak', 'the name has no Chinese translation');
        assert.equal(await text('#reset-btn'), '重設');
        assert.equal(await text('#hint-btn'), '提示');
        assert.equal(await text('#reveal-btn'), '解答');
        await clickEl('#hint-btn');
        assert.match(await text('#hint-banner'), /[\u4e00-\u9fff]/);
        // Chinese copy has no ASCII spaces next to Chinese text; ×2, ×4 and +1 to +5 are set apart as tiles instead.
        const spaced = /[\u4e00-\u9fff，。：；] | [\u4e00-\u9fff，。：；]/;
        assert.doesNotMatch(await text('#hint-banner'), spaced, 'no spaces in the Chinese hint');
        const help = await evaluate(`[...document.querySelectorAll('.game-footer li')].map((li) => li.textContent)`);
        for (const line of help) assert.doesNotMatch(line, spaced, `no spaces in the Chinese help: ${line}`);
        assert.equal(await count('.game-footer .sumbreak-chip'), 7, 'the Chinese help draws ×2, ×4 and +1 to +5 as tiles');
        await shot('zh-hint');
        await clickEl('#lang-toggle [data-lang="en"]');
        assert.match(await text('#hint-banner'), /^[\x20-\x7e]+$/, 'the open hint follows the language');
        await clickEl('#lang-toggle [data-lang="zh"]');
        await open(sumbreakPage(p.difficulty, p.seed));
        await ready();
        await expectBoard(start, 'reload in Chinese');
        assert.equal(await text('#reset-btn'), '重設', 'game strings apply on a fresh load in Chinese');
        await play(dead, start);
        assert.equal(await text('#sumbreak-dead-pill'), '無法再合併');
        await clickEl('#lang-toggle [data-lang="en"]');
        assert.equal(await text('#sumbreak-dead-pill'), 'No merges left', 'the warning follows the language');
        noErrors('sumbreak desktop');

        // Reduced motion: merges apply without the sliding ghost, and nothing shakes.
        await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
        await open(sumbreakPage(p.difficulty, p.seed));
        await ready();
        await expectBoard(start, 'reduced-motion start');
        await click(lonely);
        assert.equal(await count('#board .sumbreak-tile.nope'), 0);
        await click(m0.from); await click(m0.to);
        assert.equal(await count('#board .sumbreak-ghost'), 0);
        await expectBoard(after0, 'reduced-motion merge');
        await cdp.send('Emulation.setEmulatedMedia', { features: [] });
        noErrors('sumbreak reduced motion');

        // A plain visit starts at the shared default difficulty, medium.
        await open('/games/sumbreak.html');
        await ready();
        assert.equal(await urlParam('diff'), 'medium');
        assert.equal(await urlParam('size'), null);
        noErrors('sumbreak defaults');

        // ---------- mobile: touch, layout ----------
        for (const width of [375, 320]) {
            await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 740, deviceScaleFactor: 2, mobile: true });
            await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
            const fits = async (board, what) => {
                await evaluate('document.getElementById("board").scrollIntoView({ block: "center" })');
                const layout = await evaluate(`(() => {
                    const r = document.getElementById('board').getBoundingClientRect();
                    const parts = [...document.querySelectorAll('.game-topbar *')], rights = parts.map((e) => e.getBoundingClientRect().right);
                    const bar = Math.max(...rights), widest = parts[rights.indexOf(bar)];
                    const culprit = widest ? widest.tagName.toLowerCase() + (widest.id ? '#' + widest.id : '') + (widest.className && typeof widest.className === 'string' ? '.' + widest.className.trim().split(/\s+/).join('.') : '') : '';
                    return { overflow: document.documentElement.scrollWidth - innerWidth, inner: innerWidth, bar, culprit, width: r.width, left: r.left, right: r.right };
                })()`);
                assert.ok(layout.overflow <= 0, `no horizontal overflow at ${width}px, ${what} (${layout.overflow})`);
                assert.equal(layout.inner, width, `nothing widens the page past ${width}px, ${what}`);
                assert.ok(layout.bar <= width - 8, `the top bar fits at ${width}px (right edge ${Math.round(layout.bar)}, ${layout.culprit})`);
                assert.ok(layout.left >= 0 && layout.right <= width, `board fits at ${width}px, ${what}`);
                assert.ok((layout.width / (board.cols * 108 + 8)) * 100 >= 44, `cells stay at least 44px wide at ${width}px, ${what}`);
            };
            await open(sumbreakPage('medium', mulPick.p.seed));
            await ready(loadBudget + 1000);
            await fits(mulStart, '4×4');
            await shot('mobile-4x4-' + width);
            await open(sumbreakPage('hard', widePick.p.seed));
            await ready();
            await expectBoard(widePick.start, `a hard 4×5 puzzle at ${width}px`);
            await fits(widePick.start, '4×5');
            await shot('mobile-4x5-' + width);
            await open(sumbreakPage(p.difficulty, p.seed));
            await ready();
            await expectBoard(start, `mobile start at ${width}px`);
            await fits(start, `${start.rows}×${start.cols}`);
            await tapTouch(m0.from);
            assert.equal(await count('#board .sumbreak-tile.selected'), 1, 'touch selects');
            await shot('mobile-' + width);
            await tapTouch(m0.to);
            await expectBoard(after0, `touch tap-tap merge at ${width}px`);
            await dragTouch(m1.from, m1.to);
            await expectBoard(after1, `touch drag merge at ${width}px`);
            await clickEl('#undo-btn');
            await expectBoard(after0, 'undo on mobile');
            const t1 = [Math.floor(m1.to / start.cols) - Math.floor(m1.from / start.cols), (m1.to % start.cols) - (m1.from % start.cols)];
            await dragTouchPath(await point(m1.from), await offset(m1.from, t1[0] * 1.4 + t1[1] * 0.3, t1[1] * 1.4 + t1[0] * 0.3));
            await expectBoard(after1, `a touch drag past its target and askew merges at ${width}px`);
            await clickEl('#undo-btn');
            await expectBoard(after0, 'undo on mobile');
            noErrors('sumbreak mobile ' + width);
        }
        // The top bar comes from the shared puzzle styles, so check it on the other pages too.
        for (const id of SMOKE) {
            await open(`/games/${id}.html`);
            await waitFor(`(() => { const b = document.querySelector('#board'); return !!b && (b.tagName === 'CANVAS' || b.childElementCount > 0); })()`, id + ' board', 20000);
            const bar = await evaluate(`({ inner: innerWidth, right: Math.max(...[...document.querySelectorAll('.game-topbar *')].map((e) => e.getBoundingClientRect().right)) })`);
            assert.equal(bar.inner, 320, `${id} is no wider than a 320px phone`);
            assert.ok(bar.right <= 312, `${id} top bar fits at 320px (right edge ${Math.round(bar.right)})`);
            noErrors(id + ' at 320px');
        }
        await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
        await cdp.send('Emulation.clearDeviceMetricsOverride');

        // ---------- launcher card ----------
        await open('/index.html');
        await waitFor(`document.querySelector('a.game-card[href="./games/sumbreak.html"]')`, 'Sumbreak launcher card');
        const card = await evaluate(`(() => {
            const a = document.querySelector('a.game-card[href="./games/sumbreak.html"]');
            return { name: a.querySelector('.game-name').textContent, tagline: a.querySelector('.game-tagline').textContent,
                playable: !a.querySelector('.badge-wip'), icon: !!a.querySelector('.game-icon svg') };
        })()`);
        assert.deepEqual(card, { name: 'Sumbreak', tagline: 'Pair them up. End with one.', playable: true, icon: true });
        noErrors('launcher');
        const opened = cdp.once('Page.loadEventFired');
        await clickEl('a.game-card[href="./games/sumbreak.html"]');
        await opened;
        assert.equal(await evaluate('location.pathname'), '/games/sumbreak.html', 'the launcher card opens Sumbreak without a WIP gate');
        await ready(30000);
        noErrors('Sumbreak from the launcher');

        // ---------- other puzzle pages still load cleanly ----------
        for (const id of SMOKE) {
            await open(`/games/${id}.html`);
            await waitFor(`(() => { const b = document.querySelector('#board'); return !!b && (b.tagName === 'CANVAS' || b.childElementCount > 0); })()`, id + ' board', 20000);
            await pause(800);
            noErrors(id);
        }
        console.log(`sumbreak browser: ok (${p.difficulty} ${start.rows}×${start.cols} seed ${p.seed.toString(36)}, ${solution.length}-merge solution, ghost frames ${ghost}; ` +
            `medium ×4 seed ${mulPick.p.seed} load ${loadMs} ms (Node ${mulPick.ms} ms), hint ${hintMs} ms, reveal ${revealMs} ms; easy adder seed ${addPick.p.seed}; hard with empty cells seed ${holePick.p.seed}; hard 4×5 seed ${widePick.p.seed}; ` +
            `hard search hint seed ${searchPick.p.seed} ${searchMs} ms (Node ${searchPick.ms} ms); smoke ${SMOKE.length} pages)`);
        if (shots) console.log(shots.join('\n'));
    } finally {
        if (cdp) cdp.close();
        if (browser && browser.exitCode === null) { const stopped = new Promise((resolve) => browser.once('exit', resolve)); browser.kill(); await stopped; }
        await new Promise((resolve) => server.close(resolve));
        try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch (_) { /* Chrome can briefly hold files */ }
    }
})().catch((err) => { console.error(err); process.exitCode = 1; });
