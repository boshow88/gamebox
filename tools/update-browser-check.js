/**
 * Tabs left open move on to the newest version (keepCurrent in js/shell-core.js): at once
 * when nobody has touched the page, never during a round, in a room or over a dialog, and
 * once at most. First the rules on a small page, whose clock and intervals the driver
 * moves, then every real page. Every other host is unreachable.
 *
 *   node tools/update-browser-check.js <chrome>
 *   node tools/update-browser-check.js --engine webkit    (or firefox: needs Playwright)
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const { startChrome } = require('./helpers/chrome.js'), { SLOW } = require('./helpers/page-actions.js');
const root = path.resolve(__dirname, '..');
const engine = process.argv.includes('--engine') ? process.argv[process.argv.indexOf('--engine') + 1] : null;
const chrome = process.argv[2] || 'google-chrome';
const PAGES = ['index.html', ...fs.readdirSync(path.join(root, 'games')).filter(name => name.endsWith('.html')).map(name => 'games/' + name)]
    .filter(name => fs.readFileSync(path.join(root, name), 'utf8').includes('js/shell-core.js"'));
const DAY = 86_400_000, FIRST = Date.parse('2026-12-21T06:00:00Z');

// What every page gets: a name for the check, a hidden state the driver sets, no real statistics.
const PRELUDE = `<script>
window.GAMEBOX_UPDATE_CHECK = true;
window.GAMEBOX_STATS_TARGET = { base: 'https://stats.test/', projectId: 'demo' };
Object.defineProperty(document, 'hidden', { get: () => parent.world.hidden });
parent.world.loads++;
</script>`;
const CLOCK = `<script>{
const world = parent.world, send = window.fetch;
world.timers = []; world.loading = true; world.pending = 0;   // a reload drops its requests
Date.now = () => world.now;
window.setInterval = (run, every) => world.timers.push({ run, every, next: world.now + every });
window.clearInterval = id => { if (id) world.timers[id - 1].next = Infinity; };
window.fetch = (...all) => { world.asked++; world.pending++; return send(...all).finally(() => { world.pending--; }); };
addEventListener('pagehide', () => { world.loading = true; });
addEventListener('load', () => { world.loading = false; });
}</script>`;
const small = analytics => '<!doctype html><title>small</title>' + PRELUDE + CLOCK + '<input id="text"><dialog id="dialog">x</dialog><script src="/version.js"></script>'
    + (analytics ? '<script src="/js/site-analytics.js" data-analytics-page="queens"></script>' : '') + '<script src="/js/shell-core.js"></script>';

async function driver(PAGES, FIRST, DAY) {
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const MIN = 60_000, results = {}, real = {};
    let view;
    window.world = {};
    const site = query => fetch('/site?' + query, { cache: 'no-store' });
    const inside = () => view.contentWindow;
    const touch = () => inside().dispatchEvent(new Event('pointerdown'));
    const hide = hidden => { world.hidden = hidden; view.contentDocument.dispatchEvent(new Event('visibilitychange')); };
    // Lets requests, and a reload they lead to, finish.
    async function settle() {
        let calm = 0;
        for (let turn = 0; calm < 4 && turn < 600; turn++) { await wait(5); calm = world.pending || world.loading ? 0 : calm + 1; }
    }
    async function pass(ms) {
        for (const end = world.now + ms; world.now < end;) {
            world.now += 15_000;
            const asked = world.asked;
            for (const timer of [...world.timers]) if (timer.next <= world.now) { timer.next += timer.every; timer.run(); }
            if (world.asked !== asked) await settle();
        }
        await settle();
    }
    async function open(url) {
        if (view) view.remove();
        localStorage.clear(); sessionStorage.clear();
        Object.assign(world, { loads: 0, hidden: false, now: FIRST + 7 * DAY, timers: [], asked: 0, pending: 0, loading: true });
        view = document.createElement('iframe');
        view.src = url;
        document.body.append(view);
        if (['/small', '/bare', '/before'].includes(url)) await settle();
    }
    let version = 0;
    const deploy = () => site('version=' + ++version);
    // The browser has kept the page's files from the deploy before: what a restored tab runs.
    const keep = () => Promise.all(['/version.js', '/js/site-analytics.js', '/js/shell-core.js', '/js/firebase-config.js', '/js/net/analytics-auth.mjs'].map(file => fetch(file, { cache: 'reload' })));
    async function scenario(name, run, url = '/small') {
        await deploy(); await keep();
        const steps = [];
        // Where a reload is due, a busy machine gets a few seconds to make it.
        await run(async due => {
            for (let turn = 0; due && world.loads < due && turn < 100; turn++) await wait(50);
            await settle();
            steps.push(world.loads);
        }, url);
        results[name] = steps;
    }
    const away = async () => { hide(true); await pass(11 * MIN); hide(false); await settle(); };

    await scenario('current', async (note, url) => { await open(url); await note(); await away(); await note(); });
    await scenario('restored', async (note, url) => {
        await deploy(); await open(url); await note(2); await pass(MIN); await note(2);
    });
    // The same file, compressed for one request and not for the other.
    await scenario('compressed', async (note, url) => { await site('version=' + version + '&weak=1'); await open(url); await note(); await away(); await note(); });
    // Another tab has already renewed the kept files; this page still runs the old ones.
    await scenario('otherTab', async (note, url) => { await open(url); await deploy(); await keep(); await away(); await note(2); });
    // The GitHub address gives deploy times instead, a few seconds apart between its servers.
    await scenario('twoServers', async (note, url) => {
        await site('version=1&time=' + FIRST); await keep(); await site('version=1&time=' + (FIRST + 2000)); await open(url); await note(); await away(); await note();
        await site('version=1&time=' + (FIRST + DAY)); await away(); await note(2);
    });
    await scenario('back', async (note, url) => { await open(url); touch(); await deploy(); await away(); await note(2); results.version = [inside().VERSION, version]; });
    await scenario('round', async (note, url) => {
        await open(url); await deploy();
        const run = inside().GameBoxAnalytics.createRun({ outcomes: true });
        touch(); run.start(); await away(); await note();
        run.pause(); await pass(5 * MIN); await note();
        run.start(); touch(); run.settle(); run.finish(); await pass(MIN); await note();
        await pass(1.5 * MIN); await note(2);
    });
    await scenario('room', async (note, url) => {
        const { createRoomSession } = await import('/js/net/rooms.mjs');
        await open(url); await deploy();
        const session = createRoomSession({ config: {}, watch: () => () => {}, leave: async () => {} });
        session.attach('AB12'); inside().GameBoxInRoom = window.GameBoxInRoom; await away(); await note();
        await session.leave(); inside().GameBoxInRoom = window.GameBoxInRoom; await pass(MIN); await note(2);
    });
    await scenario('dialog', async (note, url) => {
        await open(url); await deploy(); view.contentDocument.getElementById('dialog').showModal(); touch(); await pass(65 * MIN); await note();
        view.contentDocument.getElementById('dialog').close(); await pass(MIN); await note(2);
    });
    await scenario('writing', async (note, url) => {
        await open(url); await deploy();
        const text = view.contentDocument.getElementById('text');
        text.value = 'half'; text.dispatchEvent(new Event('input', { bubbles: true })); await away(); await note();
        text.value = ''; await pass(MIN); await note(2);
    });
    await scenario('staysOld', async (note, url) => { await site('version=' + version + '&head=' + (version + 1)); version++; await open(url); await pass(20 * MIN); await away(); await note(2); });
    await scenario('blockedUntouched', async (note, url) => { await open(url); await deploy(); await away(); await note(2); }, '/bare');
    await scenario('blockedUsed', async (note, url) => { await open(url); touch(); await deploy(); await away(); await pass(10 * MIN); await note(); }, '/bare');
    // A page from before all this renews the files it kept when it asks for the sign-in module.
    for (const [name, url] of [['before', '/before'], ['since', '/small']]) await scenario(name, async note => {
        await open(url); const old = version;
        await deploy();
        await inside().eval("import('/js/net/analytics-auth.mjs')"); await pass(MIN); await note();
        // The module arrives, then loads another that asks for the files: give that real time.
        const kept = async () => (await inside().fetch('/version.js', { cache: 'force-cache' })).text();
        for (let turn = 0; turn < 40 && (await kept()) !== `window.VERSION = ${version};`; turn++) await wait(name === 'before' ? 50 : 10);
        results[name + 'Kept'] = [await kept(), `window.VERSION = ${name === 'before' ? version : old};`];
    });
    for (const page of PAGES) {
        await fetch('/js/shell-core.js'); await deploy();              // every page runs this one: kept from the deploy before
        await open('/' + page);
        for (let turn = 0; world.loads < 2 && turn < 160; turn++) await wait(50);
        await wait(150);
        real[page] = world.loads;
    }
    await fetch('/results', { method: 'POST', body: JSON.stringify({ results, real }) });
}

(async () => {
    let stamp = { version: 0, head: 0, time: 0, weak: false };
    const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
    let report;
    const reported = new Promise(resolve => { report = resolve; });
    const server = http.createServer((request, response) => {
        const url = new URL(request.url, 'http://localhost'), name = url.pathname;
        const send = (body, type, headers = {}) => {
            response.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
            response.end(request.method === 'HEAD' ? undefined : body);
        };
        if (name === '/results') {
            let body = '';
            request.on('data', chunk => { body += chunk; });
            request.on('end', () => { send('ok', 'text/plain'); report(body); });
            return;
        }
        if (name === '/') return send('<!doctype html><body><script>(' + driver + ')(' + [PAGES, FIRST, DAY].map(value => JSON.stringify(value))
            + ').catch(error => fetch("/results", { method: "POST", body: "ERROR " + error.stack }));</script>', 'text/html');
        if (name === '/site') {
            const number = name => Number(url.searchParams.get(name));
            stamp = { version: number('version'), head: number('head') || number('version'), time: number('time'), weak: url.searchParams.has('weak') };
            return send('ok', 'text/plain');
        }
        // Every file of ours names its version and may be reused without asking: as in a tab
        // the browser brings back, and for ten minutes on GitHub Pages.
        const kept = { 'Cache-Control': 'max-age=600', ...(stamp.time ? { 'Last-Modified': new Date(stamp.time).toUTCString() }
            : { ETag: (stamp.weak ? 'W/' : '') + '"deploy-' + (request.method === 'HEAD' ? stamp.head : stamp.version) + '"' }) };
        if (name === '/version.js') return send('window.VERSION = ' + stamp.version + ';', 'text/javascript', kept);
        const page = name === '/small' || name === '/bare' ? small(name === '/small')
            : name === '/before' ? small(false).replace(/<script src="\/js\/shell-core.js"><\/script>/, '<script>window.GameBoxAnalytics = {};</script>') : null;
        const file = path.join(root, name);
        if (!page && (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())) { response.writeHead(404); response.end(); return; }
        const extension = page ? '.html' : path.extname(file);
        if (extension !== '.html') return send(fs.readFileSync(file), TYPES[extension] || 'application/octet-stream', /js$|css$/.test(extension) ? kept : {});
        send(page || fs.readFileSync(file, 'utf8').replace(/<head>/, '<head>' + PRELUDE), 'text/html');
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    let text, timer, diagnostics = '';
    try {
        const port = server.address().port;
        const late = new Promise(resolve => { timer = setTimeout(resolve, 90_000 * SLOW); });
        if (engine) {
            // A profile of its own, or WebKit keeps no files; a dead proxy against other hosts,
            // because Playwright's own routing would turn the cache off.
            const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'gamebox-update-browser-'));
            const other = await require('playwright')[engine].launchPersistentContext(profile, { proxy: { server: 'http://127.0.0.1:1', bypass: '127.0.0.1' } });
            try {
                const page = await other.newPage();
                page.on('pageerror', error => { diagnostics += error.message + '\n'; });
                await page.goto('http://127.0.0.1:' + port + '/');
                text = await Promise.race([reported, late]);
            } finally { clearTimeout(timer); await other.close(); fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
        } else {
            const browser = await startChrome({ bin: chrome, flags: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--explicitly-allowed-ports=' + port], url: 'http://127.0.0.1:' + port + '/' });
            try { text = await Promise.race([reported, late, browser.exited]); } finally { clearTimeout(timer); diagnostics = browser.noise(); await browser.close(); }
        }
    } finally {
        server.closeAllConnections();
        server.close();
    }
    assert.ok(typeof text === 'string' && text.startsWith('{'), String(text).slice(0, 1500) + diagnostics.slice(-1500));
    const { results, real } = JSON.parse(text);
    if (process.argv.includes('--show')) console.log(results, real);
    // Page loads after each step: one more is one reload.
    assert.deepEqual(results.current, [1, 1], 'the newest version is left alone');
    assert.deepEqual(results.compressed, [1, 1], 'a compressed copy is the same version');
    assert.deepEqual(results.otherTab, [2], 'files another tab renewed do not hide that this page is old');
    assert.deepEqual(results.twoServers, [1, 1, 2], 'the same deploy, stamped seconds apart, is not a new version; a later one is');
    assert.deepEqual(results.restored, [2, 2], 'an old copy reloads as it opens, once');
    assert.deepEqual(results.back, [2], 'back after a while');
    assert.equal(...results.version, 'the reload runs the new scripts, not ones kept for ten minutes');
    assert.deepEqual(results.round, [1, 1, 1, 2], 'a round, paused or not, then its result, are left alone until it is quiet');
    for (const name of ['room', 'dialog', 'writing']) assert.deepEqual(results[name], [1, 2], name);
    assert.deepEqual(results.staysOld, [2], 'a copy that stays old does not loop');
    assert.deepEqual([results.blockedUntouched, results.blockedUsed], [[2], [1]], 'without the statistics script only an unused page reloads');
    assert.deepEqual(results.before, [1], 'an older page has the new files for its next load, undisturbed');
    assert.deepEqual(results.since, [1], 'a page that updates itself needs none of that');
    for (const [kept, due] of [results.beforeKept, results.sinceKept]) assert.equal(kept, due);
    assert.deepEqual(real, Object.fromEntries(PAGES.map(page => [page, 2])), 'every page');
    console.log(`PASS: an open tab moves on to the newest version, never over a round, room, dialog or text; ${PAGES.length} pages`);
})().catch(error => { console.error(error); process.exit(1); });
