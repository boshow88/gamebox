'use strict';
// The one way to start Chrome in tools/. tools/ci/check-rules.mjs fails any other
// file that starts its own, so a flag Chrome needs is added here, once, for every check.
//
//   const page = await openChrome({ bin, flags, scripts, graphics });   one page, ready to drive
//       page.send(method, params)  a DevTools command       page.on(event, f)  listen to one
//       page.run(expr, await?)     evaluate; an exception in the page is thrown here
//       page.value(expr)           the same, promises awaited, undefined while the page cannot answer
//       page.navigate(url)         resolves on load         page.wait(ms)
//       page.errors                exceptions and console errors; page.take() empties the list
//       page.until / press / tap   see page-actions.js
//       page.close()
//   const chrome = await startChrome({ bin, flags, url, graphics });     for a check with its own client
//       chrome.port, chrome.endpoint, chrome.noise(), chrome.process, chrome.profile, chrome.close()
//       await chrome.connect(options)      DevTools for the whole browser: pages of its own, by session
//       await chrome.connectPage(options)  DevTools for its first page (or the one at options.url)
//   const cdp = await connect(address, { limit });                       a Chrome started elsewhere
//       cdp.send(method, params, sessionId)   cdp.evaluate(expr, sessionId)   promises awaited, exceptions thrown
//       cdp.on(event, f(params, sessionId)), cdp.off, cdp.once(event), cdp.close()
//       limit: a command not answered after so many ms fails, and says which
//   const html = await dumpPage({ bin, flags, url, budget, timeout });   the page after `budget` ms of virtual time
//
// graphics: every mode can draw WebGL without a graphics card. 'basic' (default) paints pages
// in plain software and is light; 'angle' runs the whole page through the software GPU, for
// games that are WebGL themselves.
//
// GAMEBOX_SLOW=4 slows every page four times (run.mjs --slow): what passes only on a fast
// machine fails here, before it fails on GitHub's.
//
// Chrome goes when the tool goes, also when the tool is killed outright: it holds a pipe
// from us and quits when that closes.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawn } = require('node:child_process');
const devtoolsPort = require('./devtools-port.js');
const actions = require('./page-actions.js'), { SLOW } = actions;

// The checks' own fixed version when it has been downloaded, else the machine's Chrome.
const pinned = require('./pinned-chrome.js').pinnedChrome();
const CHROME = process.env.CHROME || (pinned.installed ? pinned.bin : '/usr/bin/google-chrome');
const START_MS = 60000;   // a cold GitHub machine has taken over 15 s
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
// English whatever the machine speaks: a page follows the browser's language on a first visit. On
// Windows the sandbox may not read a Chrome unpacked from a zip: the network service then crashes
// as Chrome starts, and the page it was started with never loads.
const SAME = ['--lang=en-US', '--accept-lang=en-US,en', ...(process.platform === 'win32' ? ['--disable-features=NetworkServiceSandbox'] : [])];
const GRAPHICS = {
    basic: ['--disable-gpu', '--enable-unsafe-swiftshader'],
    angle: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    hardware: [],   // the machine's own card, for measuring by hand
};

function launch({ bin, flags = [], url = 'about:blank', graphics = 'basic', debug = true }) {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'gamebox-chrome-'));
    // Chrome's own temporary files go in there too, unless that makes its socket's path too long.
    const env = process.platform === 'linux' && profile.length < 40 ? { ...process.env, TMPDIR: profile } : process.env;
    const child = spawn(bin || CHROME, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
        ...SAME, ...GRAPHICS[graphics], '--user-data-dir=' + profile,
        ...(debug ? ['--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--remote-debugging-pipe'] : []),
        ...flags, url], { windowsHide: true, env, stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'] });
    let noise = '', output = '', ended = false;
    const exited = new Promise(resolve => {
        child.once('exit', () => { ended = true; resolve(); });
        child.once('error', error => { noise += error.message; ended = true; resolve(); });
    });
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { noise = (noise + chunk).slice(-20000); });   // noise() leaves out a machine without a desktop bus
    for (const pipe of [child.stdio[3], child.stdio[4]]) { pipe.on('error', () => {}); pipe.unref?.(); }
    child.stdio[4].resume();
    // Chrome's helper processes write for a moment after it has gone, so once may not be enough.
    const clean = () => {
        try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* still being written; Windows: still open */ }
        return !fs.existsSync(profile);
    };
    const stop = () => process.exit(130);   // cleans up in leave()
    // A check that ends without close().
    const leave = () => {
        child.kill('SIGKILL');
        const rest = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
        rest(200);
        for (let i = 0; i < 20 && !clean(); i++) rest(100);
    };
    process.once('SIGINT', stop); process.once('SIGTERM', stop); process.once('exit', leave);
    const close = async () => {
        process.off('SIGINT', stop); process.off('SIGTERM', stop);
        child.kill();
        const hard = setTimeout(() => child.kill('SIGKILL'), 5000);
        await exited; clearTimeout(hard);
        for (let i = 0; i < 50 && !clean(); i++) await wait(100);   // on purpose: files, not a page
        process.off('exit', leave);   // only now: a check may call process.exit() without waiting for close()
    };
    return { child, profile, exited, close, ended: () => ended, noise: () => noise.split('\n').filter(line => !/dbus|XNNPACK/i.test(line)).join('\n'), output: () => output };
}

async function connect(address, { limit = 0 } = {}) {
    const socket = new WebSocket(address);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(Error('Chrome refused the DevTools connection')); });
    let id = 0;
    const pending = new Map(), listeners = new Map();
    const on = (name, f) => { listeners.set(name, [...(listeners.get(name) || []), f]); };
    const off = (name, f) => { listeners.set(name, (listeners.get(name) || []).filter(x => x !== f)); };
    socket.onmessage = event => {
        const m = JSON.parse(event.data);
        if (m.method) for (const f of listeners.get(m.method) || []) f(m.params, m.sessionId);
        const task = pending.get(m.id);
        if (task) { pending.delete(m.id); m.error ? task[1](Error(m.error.message)) : task[0](m.result); }
    };
    // A Chrome that is gone answers nothing: say so instead of waiting for ever.
    let gone = false;
    socket.onclose = () => { gone = true; for (const [, reject] of pending.values()) reject(Error('Chrome closed the connection')); pending.clear(); };
    const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
        if (gone) { reject(Error('Chrome closed the connection')); return; }
        const own = ++id, late = limit && setTimeout(() => {
            pending.delete(own);
            reject(Error(`Chrome did not answer ${method} within ${limit * SLOW / 1000} s` + (params.expression ? ': ' + String(params.expression).slice(0, 160) : '')));
        }, limit * SLOW);
        const done = f => value => { clearTimeout(late); f(value); };
        pending.set(own, [done(resolve), done(reject)]);
        socket.send(JSON.stringify({ id: own, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
    const once = name => new Promise(resolve => { const f = params => { off(name, f); resolve(params); }; on(name, f); });
    const evaluate = async (expression, sessionId) => {
        const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
        if (exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text);
        return result.value;
    };
    return { send, evaluate, on, off, once, close: () => socket.close() };
}

async function startChrome(options = {}) {
    const chrome = launch(options);
    let slower;
    const close = async () => { slower?.close(); await chrome.close(); };
    try {
        const file = path.join(chrome.profile, 'DevToolsActivePort');
        for (const end = Date.now() + START_MS; !devtoolsPort(file);) {
            if (chrome.ended() || Date.now() > end) throw Error('Chrome did not start: ' + chrome.noise().slice(-800));
            await wait(50);
        }
        const [port, endpoint] = devtoolsPort(file);
        if (SLOW > 1) {
            slower = await connect('ws://127.0.0.1:' + port + endpoint);
            // Attached after it exists: with auto-attach a page's own window.open never returns.
            let first;
            const slowed = new Promise(resolve => { first = resolve; });
            slower.on('Target.targetCreated', async ({ targetInfo }) => {
                if (targetInfo.type !== 'page') return;
                try {
                    const { sessionId } = await slower.send('Target.attachToTarget', { targetId: targetInfo.targetId, flatten: true });
                    await slower.send('Emulation.setCPUThrottlingRate', { rate: SLOW }, sessionId);
                    first();
                } catch { /* closed already */ }
            });
            await slower.send('Target.setDiscoverTargets', { discover: true });
            let late;
            await Promise.race([slowed, new Promise(resolve => { late = setTimeout(resolve, START_MS); })]);
            clearTimeout(late);
        }
        const connectPage = async ({ url, ...options } = {}) => {
            const target = await actions.until(async () => (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json())
                .find(item => item.type === 'page' && (!url || item.url === url)), 'the check’s page');
            return connect(target.webSocketDebuggerUrl, options);
        };
        return { process: chrome.child, profile: chrome.profile, port, endpoint, exited: chrome.exited, noise: chrome.noise, close,
            connect: options => connect('ws://127.0.0.1:' + port + endpoint, options), connectPage };
    } catch (error) { await close(); throw error; }
}

async function openChrome({ scripts = [], ...options } = {}) {
    const chrome = await startChrome(options);
    let cdp;
    const close = async () => { cdp?.close(); await chrome.close(); };
    try {
        cdp = await chrome.connectPage();
        const { send, on, off } = cdp, errors = [];
        on('Runtime.exceptionThrown', p => errors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text));
        on('Runtime.consoleAPICalled', p => { if (p.type === 'error') errors.push(p.args.map(a => a.value ?? a.description).join(' ')); });
        const ask = (expression, awaitPromise) => send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
        const run = async (expression, awaitPromise = false) => {
            const r = await ask(expression, awaitPromise);
            if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
            return r.result.value;
        };
        const value = async expression => { const r = await ask(expression, true); return r.exceptionDetails ? undefined : r.result.value; };
        const navigate = async url => {
            const loaded = new Promise(resolve => { const f = () => { off('Page.loadEventFired', f); resolve(); }; on('Page.loadEventFired', f); });
            await send('Page.navigate', { url });
            await loaded;
        };
        await send('Page.enable'); await send('Runtime.enable');
        for (const source of scripts) await send('Page.addScriptToEvaluateOnNewDocument', { source });
        return { send, run, value, navigate, wait, on, errors, take: () => errors.splice(0), pid: chrome.process.pid, close,
            ...actions({ evaluate: value, send, errors }) };
    } catch (error) { await close(); throw error; }
}

async function dumpPage({ budget = 20000, timeout = 60000, flags = [], ...options }) {
    const chrome = launch({ ...options, debug: false, flags: [...flags, '--dump-dom', '--virtual-time-budget=' + budget] });
    const late = setTimeout(() => chrome.child.kill('SIGKILL'), timeout);
    await chrome.exited; clearTimeout(late);
    const html = chrome.output(), noise = chrome.noise();
    await chrome.close();
    if (!html) throw Error('Chrome gave no page within ' + timeout / 1000 + ' s: ' + noise.slice(-800));
    return html;
}

// Whether an argument is the path to a Chrome rather than the name of a game; Windows writes it with \.
const isPath = argument => /[\\/]/.test(argument);

module.exports = { openChrome, startChrome, connect, dumpPage, isPath, CHROME, SLOW };
