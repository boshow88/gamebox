#!/usr/bin/env node
// Two versions of the site given the same input: for changes to how the code is arranged, which
// must leave every page exactly as it was.
//
//   git worktree add ../before main        (or any folder with the version from before)
//   node tools/compare/versions.js ../before [--only generators,pages,solve,addresses] [--games zip,beam]
//        [--seeds 2] [--actions 25] [--jobs 4] [--pictures <folder>]
//
//   generators  the same puzzles from the same seeds (tools/compare/generators.js)
//   pages       every page in both languages, on a phone and a computer: a fixed clock and fixed chance
//               (clock.js), then buttons, keys and strokes chosen by a seed. After every few presses it
//               compares the page's elements and texts, what is saved, the address, each canvas pixel by
//               pixel, every sound and every error; at the end a screenshot.
//   solve       puzzles solved to the end and undone (solve.js)
//               The year recap is only seen shut: its slides need a member (tools/recap/check.js).
//   addresses   shared links, right and wrong ones, old records and settings already in storage
// It needs no network: Firebase is not reached. Not in CI: there is no version before to compare with.
'use strict';
const fs = require('node:fs'), http = require('node:http'), path = require('node:path'), os = require('node:os');
const { execFile } = require('node:child_process'), { inflateSync } = require('node:zlib');
const { openChrome } = require('../helpers/chrome.js');

const args = process.argv.slice(2), option = (name, fallback) => { const i = args.indexOf('--' + name); return i < 0 ? fallback : args.splice(i, 2)[1]; };
const only = option('only', 'generators,pages,solve,addresses').split(','), games = option('games')?.split(','), jobs = Number(option('jobs', 4));
const seeds = Number(option('seeds', 1)), actions = Number(option('actions', 25)), pictures = option('pictures');
const roots = [path.resolve(args[0] || ''), path.resolve(args[1] || path.join(__dirname, '../..'))];
if (!args[0] || !fs.existsSync(path.join(roots[0], 'index.html'))) { console.error('Usage: versions.js <folder with the version before>'); process.exit(2); }
const wanted = game => !games || games.includes(game);

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', mp4: 'video/mp4', wasm: 'application/wasm' };
const serve = root => new Promise(done => {
    const server = http.createServer((request, response) => {
        const file = path.join(root, decodeURIComponent(new URL(request.url, 'http://x').pathname));
        fs.readFile(file.endsWith(path.sep) ? file + 'index.html' : file, (error, data) => {
            response.writeHead(error ? 404 : 200, { 'content-type': TYPES[path.extname(file).slice(1)] || 'application/octet-stream', 'cache-control': 'no-store' });
            response.end(error ? '' : data);
        });
    }).listen(0, '127.0.0.1', () => done(server));
});

const PATHS = { home: 'index.html', panel: 'docs/analytics/preview.html' };   // the panel shows its sample numbers
const PUZZLES = { queens: [7, 8], tango: [6, 8], sudoku: [6, 9], nonogram: [7, 10], guards: [8, 10], hashi: [7, 9], patches: [6, 8], zip: [6, 7] };
const START = {   // how a run begins where the shell's own button does not start it
    'prime-zuma': `document.querySelector('.pz-lvl').click()`,
    'beam': `document.querySelector('#mode-solo-btn').click(); document.querySelector('#lobby-start-btn').click()`,
    'darts': `(document.querySelector('#lobby').open || document.querySelector('#settings-btn').click()); document.querySelector('#lobby-start-btn').click()`,
};
const RECORDS = {   // what an older visit left behind
    'puzzleGames:solves:queens': { byBucket: { '8x8:medium': 3 }, best: { '8x8:medium': 61234 }, recent: [{ t: 1790000000000, size: 8, difficulty: 'medium', elapsedMs: 61234 }] },
    'puzzleGames:solves:sudoku': { byBucket: { '9x9:hard': 1 }, recent: [] },
    'arcadeGames:scores:bulletStorm': { best: { default: 1234 }, recent: [{ t: 1790000000000, mode: 'default', score: 1234 }] },
    'arcadeGames:scores:sleigh': { best: { default: 5000 }, recent: [] },
    'arcadeGames:scores:primeZuma': { best: { clear_1: 1 }, recent: [] },
    'arcadeGames:scores:colourLadder': { best: { default: 800 }, recent: [] }, 'gamebox:muted': 1,
};
const names = fs.readdirSync(path.join(roots[1], 'games')).filter(file => file.endsWith('.html')).map(file => file.slice(0, -5));
const scenes = [];
if (only.includes('pages')) for (const game of ['home', 'panel', ...names].filter(wanted)) for (let s = 1; s <= seeds; s++) for (const [lang, phone] of [['en', false], ['zh', true]]) scenes.push({ game, lang, phone, seed: s * 7919 + (phone ? 1 : 0), actions, query: game === 'panel' ? '?sample' : '' });
if (only.includes('solve')) for (const [game, sizes] of Object.entries(PUZZLES)) if (wanted(game)) sizes.forEach((size, i) => { for (let s = 0; s < seeds; s++) scenes.push({ game, lang: i ? 'zh' : 'en', phone: !!i, seed: 40 + s, solve: [size, ['easy', 'medium', 'hard'][(i + s) % 3], 777 + s], query: `?size=${size}&diff=${['easy', 'medium', 'hard'][(i + s) % 3]}&seed=${(777 + s).toString(36)}` }); });
if (only.includes('addresses')) {
    for (const [game, sizes] of Object.entries(PUZZLES)) if (wanted(game)) for (const query of [`?size=${sizes[1]}&diff=hard&seed=abc`, `?size=${sizes[0] + 0}&diff=easy&seed=0`, `?size=11&diff=medium&seed=zz9`, `?diff=hard`, `?size=${sizes[1]}`, `?seed=k3`, `?size=99&diff=easy&seed=1`, `?size=8&diff=silly&seed=1`, `?size=8&diff=easy&seed=-!`]) scenes.push({ game, query, lang: 'en', seed: 3, actions: 2 });
    for (const [game, query] of [['sumbreak', '?diff=hard&seed=abc'], ['sumbreak', '?diff=hard'], ['unshackle', '?size=48&diff=hard&seed=abc'], ['unshackle', '?size=12&diff=easy&seed=abc'], ['night-market', '?fun=old']]) if (wanted(game)) scenes.push({ game, query, lang: 'en', seed: 3, actions: 2 });
    for (const game of ['home', ...names].filter(wanted)) scenes.push({ game, records: true, lang: 'zh', phone: true, seed: 5, actions: 3 });
}
const title = s => `${s.game}${s.query || ''} ${s.lang} ${s.phone ? 'phone' : 'computer'} ${s.solve ? 'solve ' + s.solve.join(' ') : s.records ? 'old records' : 'seed ' + s.seed}`;

const CLOCK = fs.readFileSync(path.join(__dirname, 'clock.js'), 'utf8'), SOLVE = fs.readFileSync(path.join(__dirname, 'solve.js'), 'utf8');
async function play(page, port, scene, open) {
    const origin = `http://127.0.0.1:${port}`, store = { 'gamebox:lang': scene.lang, ...(scene.records ? RECORDS : {}) };
    await page.send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' });
    if (page.script) await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: page.script });
    page.script = (await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `if (!sessionStorage.length && !localStorage.length) for (const [k, v] of Object.entries(${JSON.stringify(store)})) localStorage.setItem(k, JSON.stringify(v));\n${CLOCK}` })).identifier;
    await page.send('Emulation.setDeviceMetricsOverride', scene.phone ? { width: 390, height: 780, deviceScaleFactor: 1, mobile: true } : { width: 1200, height: 860, deviceScaleFactor: 1, mobile: false });
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: !!scene.phone });
    await page.navigate(`${origin}/${PATHS[scene.game] || `games/${scene.game}.html`}${scene.query || ''}`);
    const settle = async () => { let calm = 0; for (let i = 0; i < 400 && calm < 3; i++) { calm = open.size ? 0 : calm + 1; await page.run('__compare.paint()', true); } };
    const seen = [], look = async what => seen.push({ what, ...await page.run('__compare.look()', true) });
    await page.run(`window.__compare ? 0 : (() => { throw Error('the clock is missing') })()`);
    for (let i = 0; i < 6; i++) { await settle(); await page.run('__compare.run(200)', true); }
    await page.run('__compare.ready()', true); await look('opened');
    if (scene.solve) {
        await page.run(SOLVE);
        const won = await page.run(`__compare.solve(${JSON.stringify(scene.game)}, ${scene.solve[0]}, ${JSON.stringify(scene.solve[1])}, ${scene.solve[2]})`, true);
        seen.won = won; await look(won ? 'solved' : 'NOT solved');
        for (const id of ['undo-btn', 'hint-btn', 'hint-btn', 'reveal-btn', 'reveal-btn', 'reset-btn', 'undo-btn', 'share-btn', 'new-game-btn']) { await page.run(`(async () => { document.getElementById('${id}')?.click(); await __compare.run(1200); document.querySelector('dialog.ask[open] [data-ask="lose"]')?.click(); await __compare.run(200); await __compare.ready(); })()`, true); await look('after ' + id); }
    } else {
        const rounds = Math.ceil(scene.actions / 5);
        if (!scene.query && !scene.records) { await page.run(`(async () => { try { ${START[scene.game] || `document.getElementById('overlay-btn')?.click()`} } catch (e) { } await __compare.run(1500); })()`, true); await settle(); await look('begun'); }
        for (let i = 0; i < rounds; i++) {
            const did = await page.run(`__compare.monkey(${scene.seed * 1000 + i}, ${Math.min(5, scene.actions - i * 5)})`, true);
            await settle(); await page.run('__compare.run(100)', true); await look(did);
        }
    }
    await page.run('__compare.motion()'); await page.run('__compare.paint()', true);
    seen.picture = (await page.send('Page.captureScreenshot', { format: 'png' })).data;
    return seen;
}
// PNG to pixels, 8-bit RGB(A), as Chrome writes it.
function pixels(base64) {
    const file = Buffer.from(base64, 'base64'), width = file.readUInt32BE(16), height = file.readUInt32BE(20), n = file[25] === 6 ? 4 : 3, parts = [];
    for (let at = 8; at < file.length;) { const size = file.readUInt32BE(at); if (file.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(file.subarray(at + 8, at + 8 + size)); at += size + 12; }
    const raw = inflateSync(Buffer.concat(parts)), line = width * n, out = Buffer.alloc(line * height);
    for (let y = 0; y < height; y++) for (let x = 0, type = raw[y * (line + 1)]; x < line; x++) {
        const a = x < n ? 0 : out[y * line + x - n], b = y ? out[(y - 1) * line + x] : 0, c = x < n || !y ? 0 : out[(y - 1) * line + x - n], p = a + b - c;
        const guess = [0, a, b, (a + b) >> 1, Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c][type];
        out[y * line + x] = raw[y * (line + 1) + 1 + x] + guess;
    }
    return { width, height, n, data: out };
}
// The page as a whole is painted by a graphics card, never twice quite alike: the last bits of a colour,
// or a handful of pixels on the edge of a line.
const ROUNDING = 8, EDGE = 12;
function unlike(a, b) {
    if (a === b) return 0;
    const p = pixels(a), q = pixels(b);
    if (p.width !== q.width || p.height !== q.height || p.n !== q.n) return 'its size';
    let count = 0, most = 0; const box = [Infinity, Infinity, 0, 0];
    for (let i = 0; i < p.data.length; i += p.n) {
        const by = Math.max(Math.abs(p.data[i] - q.data[i]), Math.abs(p.data[i + 1] - q.data[i + 1]), Math.abs(p.data[i + 2] - q.data[i + 2]));
        if (by <= ROUNDING) continue;
        const x = i / p.n % p.width, y = Math.floor(i / p.n / p.width);
        count++; most = Math.max(most, by); box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
    }
    return count > EDGE && `${count} pixels by up to ${most} of 255, between ${box}`;
}
function difference(old, now) {
    for (let i = 0; i < Math.max(old.length, now.length); i++) for (const part of ['address', 'errors', 'saved', 'page', 'title', 'pictures', 'sound', 'clock']) {
        const a = old[i]?.[part], b = now[i]?.[part]; if (a === b) continue;
        const x = String(a).split('\n'), y = String(b).split('\n'), k = x.findIndex((line, j) => line !== y[j]), at = k < 0 ? x.length : k;
        return `${part} differs at step ${i} (${now[i]?.what?.slice(0, 160)})\n      before: ${x.slice(Math.max(0, at - 1), at + 2).join(' ⏎ ').slice(0, 400)}\n      now:    ${y.slice(Math.max(0, at - 1), at + 2).join(' ⏎ ').slice(0, 400)}`;
    }
    const count = unlike(old.picture, now.picture);
    return count ? `the last picture differs in ${count}` : '';
}

(async () => {
    const wrong = [], begun = Date.now();
    let same = 0, looks = 0, puzzles = 0, solved = 0, tried = 0;
    if (only.includes('generators')) {
        const queue = ['tango', 'unshackle', 'queens', 'hashi', 'sumbreak', 'nonogram', 'guards', 'patches', 'zip', 'sudoku'].filter(wanted).flatMap(game => [[game, 0], [game, 1]]), got = {};
        await Promise.all(Array.from({ length: Math.max(2, Math.floor(os.cpus().length / 2)) }, async () => {
            for (let next; (next = queue.shift());) { const [game, i] = next; got[game + i] = await new Promise(done => execFile(process.execPath, [path.join(__dirname, 'generators.js'), roots[i], game, String(['tango', 'unshackle'].includes(game) ? seeds : seeds * 4)], { maxBuffer: 1e8 }, (error, out, noise) => done(error ? 'failed: ' + noise : out))); }
        }));
        for (const key of Object.keys(got).filter(k => k.endsWith('0'))) {
            const a = got[key].trim().split('\n'), b = got[key.slice(0, -1) + '1'].trim().split('\n'), k = a.findIndex((line, i) => line !== b[i]);
            puzzles += b.length; if (k >= 0 || a.length !== b.length || a[0].startsWith('failed')) wrong.push(`generator ${key.slice(0, -1)}: ${a[k] || a[0]} | ${b[k] || b[0]}`);
        }
        console.log(`generators: ${puzzles} puzzles compared`);
    }
    const servers = await Promise.all(roots.map(serve)), ports = servers.map(s => s.address().port), queue = [...scenes].sort((a, b) => (b.solve ? 0 : b.actions || 0) - (a.solve ? 0 : a.actions || 0));
    await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => {
        let page, open;
        const begin = async () => {
            page = await openChrome({ graphics: 'angle', flags: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--hide-scrollbars', '--force-device-scale-factor=1'] });
            open = new Set(); await page.send('Network.enable'); await page.send('Animation.enable'); await page.send('Animation.setPlaybackRate', { playbackRate: 0 });
            page.on('Network.requestWillBeSent', p => { if (p.request.url.startsWith('http')) open.add(p.requestId); });
            for (const end of ['loadingFinished', 'loadingFailed']) page.on('Network.' + end, p => open.delete(p.requestId));
        };
        await begin();
        for (let scene; (scene = queue.shift());) {
            const started = Date.now(); let said = '';
            try {
                const [old, now] = [await play(page, ports[0], scene, open), await play(page, ports[1], scene, open)];
                said = difference(old, now); looks += now.length;
                if (scene.solve) { tried++; if (old.won && now.won) solved++; else said ||= 'the puzzle was not solved, so winning was not compared'; }
                if (pictures && said) { fs.mkdirSync(pictures, { recursive: true }); [old, now].forEach((s, i) => fs.writeFileSync(path.join(pictures, title(scene).replace(/[^\w-]+/g, '-') + (i ? '-now' : '-before') + '.png'), Buffer.from(s.picture, 'base64'))); }
            } catch (error) { said = 'could not be compared: ' + error.message.slice(0, 400); await page.close(); await begin(); }
            page.take();
            if (said) wrong.push(`${title(scene)}: ${said}`); else same++;
            console.log(`${said ? 'DIFFERS' : 'same   '} ${title(scene)} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
        }
        await page.close();
    }));
    servers.forEach(s => { s.closeAllConnections(); s.close(); });
    if (wrong.length) console.log('\n' + wrong.map(text => '  ' + text).join('\n'));
    console.log(`\n${puzzles} puzzles, ${scenes.length} runs over ${new Set(scenes.map(s => s.game)).size} pages, ${looks} moments looked at, ${solved}/${tried} puzzles solved: ${wrong.length} differ (${Math.round((Date.now() - begun) / 1000)} s)`);
    process.exit(wrong.length ? 1 : 0);
})();
