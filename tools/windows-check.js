/* Every window on the site fades in and out ("Windows" in docs/DEV.md), in real headless Chrome.
   css/page-transition.css gives every <dialog> the fade, so what goes wrong is a script that takes the
   element away at once, or a style of its own that replaces the fade. A file that opens a window
   fails this until WINDOWS says how to open and close it. All of it twice: as Chrome is, and told that
   it lacks `overlay` in CSS, like Safari and Firefox, where js/window-fade.js does the closing. A third
   time on a phone, where a finger on the window must not scroll the page behind it. Offline.
     node tools/windows-check.js [/path/to/chrome] */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { openChrome } = require('./helpers/chrome.js');
const { serveSite } = require('./helpers/site-server.js');

const root = path.resolve(__dirname, '..'), read = file => fs.readFileSync(path.join(root, file), 'utf8');

// A window that is already in the page: its script only calls showModal() and close().
const inPage = (file, page, id) => ({ file, page, ready: `!!document.getElementById('${id}')`, open: `document.getElementById('${id}').showModal()`, close: `document.getElementById('${id}').close()`, box: '#' + id });
const startsOpen = w => ({ ...w, ready: `document.querySelector('${w.box}').open`, before: w.close, between: `!document.querySelector('${w.box}').getClientRects().length` });
const WINDOWS = [
    { file: 'js/overlays.js', page: 'index.html', ready: `document.querySelectorAll('.game-card').length > 5`, open: `document.getElementById('footer-feedback').click()`,
        // The page stalls just then: the fade is still seen, however late its first frame comes.
        close: `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); for (const t = performance.now(); performance.now() - t < 600;);`, box: '.wip-gate', leaving: '.wip-gate-exiting' },
    { file: 'js/game-preview.js', page: 'index.html', ready: `document.querySelectorAll('.game-card').length > 5`, open: `document.querySelector('.game-card').click()`, close: `document.querySelector('.game-preview-close').click()`, box: '.game-preview' },
    { file: 'js/announcement-bell.js', page: 'index.html', ready: `document.querySelectorAll('.game-card').length > 5`, open: `document.querySelector('.news-bell').click()`, close: `document.querySelector('.news-close').click()`, box: '.news' },
    { file: 'js/announcement-bell.js', page: 'games/sudoku.html', ready: `!!document.querySelector('.news-bell')`, open: `document.querySelector('.news-bell').click()`, close: `document.querySelector('.news-close').click()`, box: '.news' },
    { file: 'js/site-footer.js', page: 'games/sudoku.html', ready: `!!document.querySelector('.site-footer')`, open: `document.getElementById('footer-feedback').click()`, close: `document.querySelector('.feedback-window .btn').click()`, box: '.feedback-window' },
    { file: 'js/shell-core.js', page: 'games/sudoku.html', ready: `!!window.GameBoxCore`, open: `window.question = GameBoxCore.ask({ title: 'Restart?', message: 'Lost.', cancel: 'Keep', confirm: 'Restart' })`, close: `question.close()`, box: '.ask' },
    { file: 'js/achievements.js', page: 'games/prime-zuma.html', ready: `!!document.querySelector('.ach-open')`, open: `document.querySelector('.ach-open').click()`, close: `document.querySelector('.ach-close').click()`, box: '.ach-dialog' },
    { file: 'js/achievements.js', page: 'games/prime-zuma.html', ready: `!!document.querySelector('.ach-open')`, before: `document.querySelector('.ach-open').click()`, open: `document.querySelector('.ach-dialog .ach:not(.soon)').click()`,
        close: `document.querySelector('.ach-near').click()`, box: '.ach-near', leaving: '.ach-near-shade', entering: '.ach-near-shade' },
    { file: 'js/games/recap/overlay.js', page: 'index.html', ready: `!!window.GameBoxRecapOverlay`, before: `document.body.insertAdjacentHTML('beforeend', '<a id="recap-try" href="/recap-page">x</a>'); GameBoxRecapOverlay.bind(document.getElementById('recap-try'))`,
        open: `document.getElementById('recap-try').click()`, close: `document.querySelector('.recap-overlay iframe').recap.close()`, box: '.recap-overlay' },
    { file: 'js/games/recap/viewer.js', page: 'docs/analytics/preview.html', ready: `!!window.GameBoxRecapViewer && !!window.GameBoxRecapSamples`,
        before: `document.body.insertAdjacentHTML('beforeend', '<div id="slides"></div>'); GameBoxRecapViewer.show(document.getElementById('slides'), GameBoxRecapSamples.input(GameBoxRecapSamples.FICTIONAL[0], true), 'zh', { page: n => 'Page ' + n, close: 'Close' })`,
        between: `!!document.querySelector('#slides button')`, open: `document.querySelector('#slides button').click()`, close: `document.querySelector('.recap-dialog button').click()`, box: '.recap-dialog' },
    { file: 'js/admin/kit.js', page: 'docs/analytics/preview.html', ready: `!!window.GameBoxAdmin`, open: `GameBoxAdmin.confirm({ title: 'Delete?', text: 'Gone.', yes: 'Delete', no: 'Cancel' })`, close: `document.querySelector('.admin-ask button').click()`, box: '.admin-ask' },
    // These two start with their room open.
    startsOpen(inPage('js/games/beam-lobby.js', 'games/beam.html', 'beam-lobby')),
    startsOpen(inPage('js/games/darts/lobby.js', 'games/darts.html', 'lobby')),
    inPage('js/games/darts/history.js', 'games/darts.html', 'history-dialog'),
    inPage('js/games/impressions/online.js', 'games/impressions.html', 'impressions-lobby'),
    // Its script needs a birthday and a blown-out cake (tools/birthday-browser-check.js): here its style alone.
    { ...inPage('js/games/birthday.js', 'games/birthday.html', 'finale'), ready: 'true', before: `document.body.insertAdjacentHTML('beforeend', '<dialog id="finale" class="birthday-finale">x</dialog>')` },
    { file: 'js/net/room-lobby.mjs', page: 'games/trash-toss.html', ready: 'true', before: `import('/js/net/room-lobby.mjs').then(m => { window.room = m.createRoomLobby().element; })`, between: `!!window.room`,
        open: `room.hidden = false`, close: `room.hidden = true`, box: '.room-lobby' },
];

// Every file that opens a window is on the list, and none takes a window away before it has faded.
const files = ['index.html', 'docs/analytics/preview.html', ...fs.readdirSync(path.join(root, 'games')).map(f => 'games/' + f), ...fs.readdirSync(path.join(root, 'js'), { recursive: true }).map(f => 'js/' + f.replaceAll('\\', '/'))].filter(f => /\.(html|m?js)$/.test(f));
const wrong = [];
for (const file of files) {
    const source = read(file);
    if (/\.showModal\(|aria-modal="true"|'aria-modal', 'true'/.test(source) && !WINDOWS.some(w => w.file === file)) wrong.push(`${file} opens a window: add to WINDOWS in tools/windows-check.js how to open and close it.`);
    for (const [, name] of source.matchAll(/\b(\w+)\.showModal\(/g)) source.split('\n').forEach((line, i) => {
        if (new RegExp(`\\b${name}\\.remove\\(\\)`).test(line) && !/getAnimations\(\)|\/\* faded already \*\//.test(line)) wrong.push(`${file}:${i + 1} takes the window away before it has faded. Remove it when ${name}.getAnimations() have finished ("Windows" in docs/DEV.md).`);
    });
}
assert.deepEqual(wrong, []);

// Notes every fade that plays to its end on an element that can be seen, and its `way`, 'in' or 'out'.
// Found when the page changes, not by `animationstart`: on a busy machine a whole fade can pass between
// two frames, and that event then comes when it is over, or never.
const RECORD = `window.FIREBASE_CONFIG = { projectId: 'p', apiKey: 'k' }; window.__fades = [];
const shut = el => el.hidden || el.matches('.wip-gate-exiting') || (el.localName === 'dialog' && !el.open);
const known = new WeakSet(), note = (a, out) => {
    if (known.has(a)) return; known.add(a);
    const { target: el, pseudoElement } = a.effect, frames = a.effect.getKeyframes();
    if (!el || pseudoElement || !frames.some(f => 'opacity' in f) || !el.getClientRects().length) return;
    const way = (out ?? shut(el)) ? 'out' : 'in';
    const { endTime } = a.effect.getComputedTiming(), played = () => window.__fades.push({ el, way }); let start = Infinity;
    a.ready.then(() => { start = a.startTime ?? Infinity; }, () => {});
    // At its very end Chrome may take the closed window away first, and call the fade cancelled. Cut short is no fade.
    a.finished.then(played, () => { if (document.timeline.currentTime - start >= endTime) played(); });
};
new MutationObserver(() => document.getAnimations().forEach(a => note(a))).observe(document, { subtree: true, childList: true, attributes: true });
const animate = Element.prototype.animate;
Element.prototype.animate = function (frames, options) { const made = animate.call(this, frames, options); note(made, Array.isArray(frames) && Number(frames.at(-1).opacity) === 0); return made; };`;

(async () => {
    const site = await serveSite({ answer: url => url.pathname === '/recap-page' ? { body: '<!DOCTYPE html><script>window.GameBoxRecapPage = {};</script>', type: 'text/html' } : undefined, keep: true });
    const base = site.base + '/';
    const NO_OVERLAY = `CSS.supports = (supports => (...asked) => asked[0] !== 'overlay' && supports(...asked))(CSS.supports.bind(CSS));`;
    async function all(scripts, as, phone) {
    const page = await openChrome({ bin: process.argv[2], scripts: [RECORD, ...scripts], flags: ['--mute-audio', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
    const run = code => page.run(`(() => { ${code}; })()`);
    try {
        await page.send('Emulation.setDeviceMetricsOverride', { width: phone ? 393 : 1100, height: phone ? 760 : 800, deviceScaleFactor: 1, mobile: !!phone });
        if (phone) {
            await page.send('Emulation.setTouchEmulationEnabled', { enabled: true });
            await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: 'none' }, { name: 'pointer', value: 'coarse' }] });
        }
        // A finger moves 200px from (x, y), `way` 1 down or -1 up: how far does the page go?
        const swipe = async ({ x, y }, way) => {
            await page.run(`document.body.style.minHeight = '300vh'; scrollTo({ top: 300, behavior: 'instant' })`);
            for (let gone = 0; gone <= 200; gone += 20) await page.send('Input.dispatchTouchEvent', { type: gone ? 'touchMove' : 'touchStart', touchPoints: [{ x, y: y + way * gone }] });
            await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            return page.run('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(Math.abs(300 - Math.round(scrollY))))))', true);
        };
        const BESIDE = { x: 3, y: 700 };       // on no game's play field, which would keep the finger to itself
        for (const w of WINDOWS) {
            const name = `${w.box} (${w.file}) on ${w.page}${as}`, faded = (what, way) => `window.__fades.some(f => f.way === '${way}' && f.el.matches('${what}'))`;
            const seen = `[...document.querySelectorAll('${w.box}')].some(el => el.getClientRects().length)`;
            await page.navigate(base + w.page); await page.until(w.ready, name + ' is ready');
            if (w.before) await run(w.before);
            if (w.between) await page.until(w.between, name + ' can be opened');
            assert.equal(await page.run(seen), false, name + ' is closed at first');
            await run(w.open); await page.until(seen, name + ' opens');
            await page.until(faded(w.entering || w.box, 'in'), name + ' fades in');
            // Closed only when it is quite there, as a player would.
            await page.until(`[...document.querySelectorAll('${w.box}')].every(el => el.getAnimations({ subtree: true }).every(a => a.playState !== 'running' || a.effect.getComputedTiming().iterations === Infinity))`, name + ' is there');
            if (phone) {
                const head = await page.run(`(() => { const r = [...document.querySelectorAll('${w.box}')].find(el => el.getClientRects().length).getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(Math.max(r.y, 0) + 14) }; })()`);
                assert.deepEqual([await swipe(head, 1), await swipe(BESIDE, -1)], [0, 0], name + ': a finger on the window, or beside it, leaves the page behind where it is');
            }
            await run('window.__fades.length = 0;' + w.close);
            await page.until(faded(w.leaving || w.box, 'out'), name + ' fades out');
            await page.until(`!${seen}`, name + ' is gone');
            assert.equal(await page.run(`[...document.querySelectorAll('${w.box}')].some(el => el.matches('[open], .window-leaving'))`), false, name + ' is closed for good');
            // The same finger does move the page once no window is open.
            if (phone && !await page.run(`!!document.querySelector('dialog:modal')`)) assert(await swipe(BESIDE, -1) > 100, name + ': the page scrolls again once it is closed');
        }
    } finally { await page.close(); }
    }
    try {
        await Promise.all([all([], ''), all([NO_OVERLAY], ', without `overlay`'), all([], ', on a phone', true)]);
        console.log(`PASS: ${WINDOWS.length} windows fade in and out, with and without \`overlay\` in CSS; every file that opens one is among them; behind an open one a finger does not move the page`);
    } finally { await site.close(); }
})().catch(error => { console.error(error); process.exit(1); });
