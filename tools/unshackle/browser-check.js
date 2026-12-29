/** node tools/unshackle/browser-check.js [chrome-path] [case-name ...]
 * Regressions in the real page, in a headless Chrome this script starts and stops itself.
 * Serves only this checkout; every other host is unreachable, so no real service is contacted.
 * Real touch acquisition and materials are covered by input-check.js. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const devtoolsPort = require('../helpers/devtools-port.js');

const root = path.resolve(__dirname, '..', '..');
const [chrome = '/usr/bin/google-chrome', ...only] = process.argv.slice(2);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const FREE = 'size=12&diff=easy&seed=5&mode=free&fv=6', CLASSIC = 'size=12&diff=easy&seed=5', MATCH = 'size=12&diff=easy&seed=0&mode=match&mv=3';
// The page exports no state: read it from the renderer, in the test tab only.
const HOOK = `(() => { let api; Object.defineProperty(window, 'UnshackleView', { configurable: true, get: () => api, set(value) {
    api = value; const create = api.create;
    api.create = canvas => { const view = create(canvas), render = view.render;
        view.render = (state, picking) => { window.__state = state; window.__view = view; return render(state, picking); }; return view; };
} }); })();`;

let socket, session, targetId, base, serial = 0, workerBlocked = false;
const pending = new Map(), errors = [];
function call(method, params = {}, sessionId = session) {
    return new Promise((resolve, reject) => {
        pending.set(++serial, { resolve, reject });
        socket.send(JSON.stringify({ id: serial, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
}
async function evaluate(expression) {
    const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
}
async function wait(expression, timeout = 60000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) { if (await evaluate(expression)) return; await pause(25); }
    throw new Error('Timed out: ' + expression);
}
const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
const settled = "document.readyState === 'complete' && document.querySelector('.puzzle-progress')?.hidden && !document.querySelector('#new-game-btn').disabled";
async function open(query, { origin = base, ready = settled } = {}) {
    // A fresh tab per scenario: emulated touches never carry over.
    if (targetId) await call('Target.closeTarget', { targetId }, null);
    targetId = (await call('Target.createTarget', { url: 'about:blank' }, null)).targetId;
    session = (await call('Target.attachToTarget', { targetId, flatten: true }, null)).sessionId;
    await call('Runtime.enable'); await call('Page.enable'); await call('Page.bringToFront');
    await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 3 });
    await call('Page.addScriptToEvaluateOnNewDocument', { source: HOOK });
    await call('Page.navigate', { url: `${origin}/games/unshackle.html?${query}` });
    await wait(ready);
    await evaluate('document.querySelector("#board")?.scrollIntoView({ block: "center" }); new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))');
}
const touch = (type, points = []) => call('Input.dispatchTouchEvent', { type, touchPoints: points });
/** A visible point on a piece, with its pull direction on screen; turns the view until there is one. */
const pointOn = id => evaluate(`(() => {
    const view = __view, M = UnshackleEngine.math, canvas = document.querySelector('#board'), piece = __state.pieces[${id} - 1];
    for (let turn = 0; turn < 40; turn++) {
        view.render(__state);
        const box = canvas.getBoundingClientRect(), a = view.project(piece.knob), b = view.project(M.add(piece.knob, piece.dir));
        const spacing = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / spacing, uy = (b.y - a.y) / spacing;
        if (spacing >= 12) for (const segment of piece.segments) {
            const q = view.project(M.mul(M.add(segment.a, segment.b), 0.5)), x = box.x + q.x, y = box.y + q.y;
            if (document.elementFromPoint(x, y) !== canvas || document.elementFromPoint(x + ux * 100, y + uy * 100) === null) continue;
            if (view.pick(q.x, q.y, __state) === ${id}) return { x, y, ux, uy };
        }
        view.rotate(0.29, 0.17);
    }
    throw new Error('No visible point on piece ${id}');
})()`);
/** Drag a piece along its axis: a first move picks it up, the second carries it. */
async function drag(id, distance) {
    const p = await pointOn(id), at = d => [{ id: 1, x: p.x + p.ux * d, y: p.y + p.uy * d }];
    await touch('touchStart', at(0)); await touch('touchMove', at(10)); await touch('touchMove', at(10 + distance)); await touch('touchEnd');
}
async function pull(id) {
    await click(`#piece-${id}`);
    await wait(`__state.removed.has(${id}) && !__state.animation`);
}

const cases = {
    // The generator scripts are already on the page, so losing the worker (offline, a failed
    // request, or a file:// page) must not lose the mode.
    async 'worker-fallback'() {
        workerBlocked = true;
        try {
            await open(CLASSIC); await click('[data-mode="free"]'); await click('#new-game-btn'); await wait(settled);
            assert.equal(await evaluate('__state.mode'), 'free', 'New Game works when the worker script cannot load');
        } finally { workerBlocked = false; }
        await open(FREE, { origin: pathToFileURL(root).href });
        assert.equal(await evaluate('window.__state?.puzzle?.seed'), 5, 'The page works from file://');
        await open(FREE); const viaWorker = await evaluate('__state.puzzle.fingerprint');
        await open(FREE, { origin: pathToFileURL(root).href });
        assert.equal(await evaluate('__state.puzzle.fingerprint'), viaWorker, 'Same board with and without the worker');
    },
    // Dragging the third loop out must play the same feeding animation as tapping it.
    async 'drag-feeding'() {
        const played = {};
        for (const how of ['tap', 'drag']) {
            await open(MATCH);
            for (const id of await evaluate('PuzzleGenerators.unshackleMatch.solve(__state.puzzle, new Set()).solution')) {
                if (!await evaluate(`PuzzleGenerators.unshackleMatch.pullPlan(__state.puzzle, __state.removed, ${id}).matching`)) { await pull(id); continue; }
                await evaluate(`window.__feeding = new Promise(done => { let start; (function look(now) {
                    const feeding = __state.animation?.feeding; if (feeding && start === undefined) start = now;
                    if (start !== undefined && !feeding) done(now - start); else requestAnimationFrame(look); })(performance.now()); }); 0`);
                if (how === 'tap') await click(`#piece-${id}`); else await drag(id, 80);
                played[how] = await evaluate('__feeding'); break;
            }
        }
        assert(played.drag > 900 && played.tap > 900, `Feeding lasts 1100 ms either way, got ${JSON.stringify(played)}`);
    },
    // Lifting one of three fingers leaves a different pair; its spacing is not a pinch.
    async 'third-finger'() {
        await open(CLASSIC);
        const box = await evaluate('(({ x, y, width, height }) => ({ x, y, width, height }))(document.querySelector("#board").getBoundingClientRect())');
        const finger = (id, x) => ({ id, x: box.x + x, y: box.y + box.height - 60 });
        const unit = '(() => { const at = p => __view.project(p).x, o = at([0,0,0]); return Math.hypot(at([1,0,0]) - o, at([0,1,0]) - o, at([0,0,1]) - o); })()';
        const before = await evaluate(unit), [a, b, c] = [finger(1, 20), finger(2, 60), finger(3, 330)];
        await touch('touchStart', [a]); await touch('touchStart', [a, b]); await touch('touchStart', [a, b, c]);
        await touch('touchEnd', [a]); await touch('touchMove', [b, finger(3, 329)]); await pause(100);
        const after = await evaluate(unit); await touch('touchCancel');
        assert(Math.abs(after / before - 1) < 0.02, `Zoom jumped ${(after / before).toFixed(2)}x`);
    },
    // A pull interrupted by Reset never happened, so there is nothing to undo.
    async 'reset-during-pull'() {
        await open(CLASSIC);
        const [first, second] = await evaluate('__state.puzzle.solution');
        // Both clicks in one go: on a busy machine the pull would be over before the reset. Reset
        // asks first once a piece is out; the answer is given at once for the same reason.
        const answering = () => evaluate(`window.__reset = () => {
            document.querySelector('#reset-btn').click();
            const yes = document.querySelector('dialog.ask[open] [data-ask="lose"]');
            if (yes) { yes.disabled = false; yes.click(); }
        }; 0`);
        await answering();
        const cut = id => evaluate(`(document.querySelector('#piece-${id}').click(), [!!__state.animation, __reset()][0])`);
        assert(await cut(first));
        assert.equal(await evaluate('document.querySelector("#undo-btn").disabled'), true, 'No empty undo step after the first pull');
        await pull(first); assert(await cut(second));
        await click('#undo-btn'); assert.deepEqual(await evaluate('[...__state.removed]'), [first], 'Undo takes back the reset');
        await click('#undo-btn'); assert.deepEqual(await evaluate('[...__state.removed]'), [], 'The next undo takes back the pull');
        await open(FREE); await answering();
        const relay = await evaluate('__state.puzzle.relays[0]');
        await evaluate(`__state.positions[${relay.a} - 1] = ${relay.offset}`);   // B is now free to leave
        await evaluate(`addEventListener('pointerup', () => setTimeout(() => { window.__cut = !!__state.animation; __reset(); }), { once: true })`);
        await drag(relay.b, 80); await wait('window.__cut !== undefined'); assert(await evaluate('__cut'));
        assert.equal(await evaluate('document.querySelector("#undo-btn").disabled'), true, 'No empty undo step in Continuous slide');
    },
    // Switching language re-renders the whole hint, including the direction inside it.
    async 'hint-language'() {
        await open(FREE);
        const text = () => evaluate('document.querySelector("#unlock-feedback").textContent');
        await click('[data-lang="en"]'); await click('#hint-btn'); assert.match(await text(), /Toward cap|Away from cap|Pull out/);
        await click('[data-lang="zh"]'); assert.doesNotMatch(await text(), /[a-z]{3}/i);
    },
    // A context menu swallows the release, so a secondary button must not hold a piece.
    async 'secondary-button'() {
        await open(CLASSIC);
        const at = await evaluate('(() => { const b = document.querySelector("#piece-3"); b.scrollIntoView({ block: "center" }); const r = b.getBoundingClientRect(); return { x: r.x + 9, y: r.y + 9 }; })()');
        await call('Input.dispatchMouseEvent', { type: 'mousePressed', ...at, button: 'right', buttons: 2, clickCount: 1 });
        assert.equal(await evaluate('__state.grabbed'), null); assert.equal(await evaluate('document.querySelector("#hint-btn").disabled'), false);
    },
    // The clock waits for the picture, also when the context went away during generation.
    async 'context-lost-while-generating'() {
        await open('size=48&diff=hard&seed=5&mode=match&mv=3', { ready: "document.querySelector('.puzzle-progress')?.hidden === false" });
        await evaluate('window.__gl = document.querySelector("#board").getContext("webgl").getExtension("WEBGL_lose_context"); __gl.loseContext()');
        await wait("document.querySelector('.puzzle-progress').hidden"); await pause(1600);
        assert.equal(await evaluate('document.querySelector("#timer").textContent'), '00:00');
        await evaluate('__gl.restoreContext()'); await wait('document.querySelector("#timer").textContent !== "00:00"', 5000);
    },
    // Letting go of one piece must not rebuild the meshes of the other 47.
    async 'release-meshes'() {
        await open('size=48&diff=hard&seed=0&mode=free&fv=6');
        await evaluate('(() => { const gl = document.querySelector("#board").getContext("webgl"), create = gl.createBuffer; window.__buffers = 0; gl.createBuffer = () => { __buffers++; return create.call(gl); }; })()');
        const { a } = await evaluate('__state.puzzle.relays[0]');
        await drag(a, 30); assert(await evaluate(`__state.positions[${a} - 1] > 0`), 'The piece moved');
        assert.equal(await evaluate('__buffers'), 2, 'One body and one cap');
        await click('#undo-btn'); assert.equal(await evaluate(`__state.positions[${a} - 1]`), 0);
        assert.equal(await evaluate('__buffers'), 4, 'Undo rebuilds only the piece it moves back');
    },
};

async function main() {
    const server = http.createServer((request, response) => {
        const { pathname } = new URL(request.url, 'http://local'), file = path.join(root, decodeURIComponent(pathname));
        if (!file.startsWith(root + path.sep) || (workerBlocked && pathname.endsWith('/free-worker.js'))) { response.writeHead(503).end(); return; }
        fs.readFile(file, (error, content) => {
            if (error) { response.writeHead(404).end(); return; }
            response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
            response.end(content);
        });
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); base = `http://127.0.0.1:${server.address().port}`;
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'unshackle-check-'));
    const browser = spawn(chrome, ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check',
        '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1',
        '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
    const closed = new Promise(resolve => browser.once('close', resolve));
    try {
        let port;
        for (const end = Date.now() + 20000; !port && Date.now() < end;) { await pause(50); port = devtoolsPort(path.join(profile, 'DevToolsActivePort')); }
        assert(port, 'Chrome did not publish its debugging port');
        socket = new WebSocket(`ws://127.0.0.1:${port[0]}${port[1]}`);
        socket.onmessage = ({ data }) => {
            const message = JSON.parse(data);
            if (message.id) {
                const task = pending.get(message.id); pending.delete(message.id);
                if (message.error) task.reject(new Error(JSON.stringify(message.error))); else task.resolve(message.result);
            } else if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
        };
        await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
        for (const name of only) assert(cases[name], `Unknown case ${name}; choose from: ${Object.keys(cases).join(', ')}`);
        for (const [name, run] of Object.entries(cases)) {
            if (only.length && !only.includes(name)) continue;
            try { await run(); assert.deepEqual(errors.splice(0), [], 'No browser exceptions'); console.log('PASS ' + name); }
            catch (error) { process.exitCode = 1; console.error(`FAIL ${name}: ${error.message}`); }
        }
    } finally {
        socket?.close(); browser.kill(); await closed;
        server.closeAllConnections(); server.close();
        fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
