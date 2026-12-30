/* A page works only when it has something to do. Every page is opened as an iPhone and
 *   left alone     nothing asks for screen refreshes, draws, or writes the text that is there already
 *   paused         the same for the arcade games, after a run has begun
 *   played         what stands around the game (score, lives) is written when it changes, not at
 *                  every frame
 * and no script waits by keeping the processor busy. Each was found on the live site on
 * 30 December 2026, heating phones for nothing: Tangle drew one unchanged picture 60 times a
 * second, the puzzle clock wrote the same second 60 times, Night Market spun when it was slow.
 *
 *   node tools/quiet-check.js [/path/to/chrome] [page ...] [--part 1/2] [--root checkout]
 * Pages come from the games folder, so a new game is in from its first day. There is no list of
 * exceptions on purpose: work that goes on for good while nobody touches the page must stop.
 * A failure names the lines that keep working.
 */
'use strict';
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const { openChrome } = require('./helpers/chrome.js');

const args = process.argv.slice(2), option = name => { const at = args.indexOf(name); return at < 0 ? null : args.splice(at, 2)[1]; };
const root = path.resolve(option('--root') || path.join(__dirname, '..')), [part, parts] = (option('--part') || '1/1').split('/').map(Number);
const bin = args.find(a => a.includes('/')), only = args.filter(a => !a.includes('/'));
const click = selector => `document.querySelector(${JSON.stringify(selector)}).click()`;

// How a run begins, for the arcade games without the shell's own start button.
const START = {
    'prime-zuma': click('.pz-lvl'),
    'beam': click('#mode-solo-btn') + ';' + click('#lobby-start-btn'),
    'darts': `document.querySelector('#lobby').open || ${click('#settings-btn')};` + click('#lobby-start-btn'),
};
// Times a second, over a second and a half. A clock that shows seconds needs one; watching for
// the end of something may take a few timers. None of it needs the screen's 60.
const REST = { refresh: 3, picture: 3, text: 3, timer: 20 }, PLAY = { text: 6 };
const SPAN = 1500, PLAYED = 5000;   // a run may begin with a countdown

const SPY = `(() => {
    let events = [], since = performance.now(), drawn = false;
    const site = () => ((new Error().stack || '').split('\\n').slice(2).map(l => (/\\/((?:js|games|docs)\\/[^?:)]+)[^:]*:(\\d+)/.exec(l) || []).slice(1).join(':')).find(Boolean)) || 'the page';
    const note = (kind, from) => { const now = performance.now(); events.push([now, kind, from]); if (events.length > 4000) events = events.filter(e => now - e[0] < ${PLAYED}); };
    const wrap = (object, name, make) => { const native = object[name]; if (native) object[name] = make(native); };
    wrap(window, 'requestAnimationFrame', native => f => { const from = site(); return native.call(window, t => { note('refresh', from); f(t); }); });
    for (const name of ['setTimeout', 'setInterval']) wrap(window, name, native => (f, ms, ...a) => { if (typeof f !== 'function') return native.call(window, f, ms); const from = site(); return native.call(window, () => { note('timer', from); f(...a); }, ms); });
    // All the drawing done in one go is one picture.
    const draw = native => function (...a) { if (!drawn) { drawn = true; note('picture', site()); queueMicrotask(() => { drawn = false; }); } return native.apply(this, a); };
    for (const name of ['fill', 'stroke', 'fillRect', 'clearRect', 'drawImage', 'fillText', 'putImageData']) wrap(CanvasRenderingContext2D.prototype, name, draw);
    for (const kind of ['WebGLRenderingContext', 'WebGL2RenderingContext']) for (const name of ['clear', 'drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) if (window[kind]) wrap(window[kind].prototype, name, draw);
    const html = nodes => [...nodes].map(n => n.outerHTML ?? n.data).join('');
    new MutationObserver(list => { for (const m of list) {
        const same = m.type === 'characterData' ? m.oldValue === m.target.data : m.removedNodes.length && m.addedNodes.length && html(m.removedNodes) === html(m.addedNodes);
        const e = m.target.nodeType === 3 ? m.target.parentElement : m.target; if (same) note('text', e ? '<' + e.tagName.toLowerCase() + (e.id ? ' id=' + e.id : e.className ? ' class=' + e.className : '') + '>' : 'text');
    } }).observe(document, { subtree: true, childList: true, characterData: true, characterDataOldValue: true });
    window.__quiet = {
        begin() { events = []; since = performance.now(); return true; },
        // What is over its limit in the last while, with where it comes from. null: too early to say.
        busy(limits, span = ${SPAN}) {
            const now = performance.now(); if (now - since < span) return null;
            const over = {};
            for (const [kind, most] of Object.entries(limits)) {
                const mine = events.filter(e => e[1] === kind && now - e[0] < span); if (mine.length <= most * span / 1000) continue;
                const from = {}; for (const e of mine) from[e[2]] = (from[e[2]] || 0) + 1;
                over[kind] = { aSecond: Math.round(mine.length / span * 1000), from: Object.entries(from).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]) };
            }
            return over;
        },
    };
    let api;
    Object.defineProperty(window, 'ArcadeCommon', { configurable: true, get: () => api, set(value) { api = value; const create = value.shell.create; value.shell.create = opts => window.__shell = create(opts); } });
})();`;

const SAYS = { refresh: 'asks for every screen refresh', picture: 'keeps drawing', text: 'keeps writing what is there already', timer: 'keeps waking up by timers' };
const HOW = 'Work when something changes, then stop: see "Work only when something changes" in docs/DEV.md.';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const wrong = [];
// A page that does everything wrong. If it is not found out, neither is a real one.
const SAMPLE = `<!DOCTYPE html><canvas id="c"></canvas><p id="t"></p><script>
    const pen = document.getElementById('c').getContext('2d');
    (function loop() { pen.fillRect(0, 0, 9, 9); document.getElementById('t').textContent = '00:01'; requestAnimationFrame(loop); })();
    setInterval(() => {}, 16);
</script>`;

// Waiting by keeping the processor busy: while (performance.now() < end). Only the fallback for
// iPhones without video may (docs/night-market/engineering/heat-study.md), and it stops by itself
// when it cannot help, which video-out-browser.js checks.
function spinning() {
    const files = fs.readdirSync(path.join(root, 'js'), { recursive: true }).filter(f => /\.m?js$/.test(f)).map(f => 'js/' + f.replaceAll('\\', '/'))
        .concat(['index.html', ...fs.readdirSync(path.join(root, 'games')).filter(f => f.endsWith('.html')).map(f => 'games/' + f)]);
    for (const file of files) if (file !== 'js/games/night-market/ui/cpu-boost.js') fs.readFileSync(path.join(root, file), 'utf8').split('\n').forEach((line, i) => {
        if (/\bwhile\s*\([^;{]*\b(performance|Date)\s*\.\s*now\s*\(/.test(line)) wrong.push(`${file}:${i + 1} keeps the processor busy to let time pass. Use a timer.`);
    });
}

(async () => {
    const games = fs.readdirSync(path.join(root, 'games')).filter(f => f.endsWith('.html')).map(f => f.slice(0, -5)).sort();
    const all = ['home', 'admin', ...games], pages = only.length ? all.filter(p => only.includes(p)) : all.filter((_, i) => i % parts === part - 1);
    if (part === 1) spinning();
    const server = http.createServer((req, res) => {
        if (req.url === '/sample') return void res.writeHead(200, { 'content-type': 'text/html' }).end(SAMPLE);
        const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
        if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return void res.writeHead(404).end();
        res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
    });
    await new Promise(done => server.listen(0, '127.0.0.1', done));
    const base = 'http://127.0.0.1:' + server.address().port;
    const page = await openChrome({ bin, graphics: 'angle', scripts: [SPY], flags: ['--mute-audio', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
    try {
        await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
        await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
        await page.send('Emulation.setUserAgentOverride', { platform: 'iPhone', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' });
        await page.navigate(base + '/sample');
        const missed = `(b => b && ${JSON.stringify(Object.keys(REST))}.filter(kind => !b[kind]))(__quiet.busy(${JSON.stringify(REST)}))`;
        await page.until(`(m => m && !m.length)(${missed})`, 'the page that does everything wrong is found out', { state: missed });
        for (const name of pages) {
            const calm = async (when, limits) => {
                await page.run('__quiet.begin()');
                // It may finish what it was doing; what never ends fails.
                const ask = `__quiet.busy(${JSON.stringify(limits)}, ${limits === PLAY ? PLAYED : SPAN})`;
                let found = null;
                if (limits === PLAY) await page.until(`(window.__found = ${ask}) !== null`, name + ' is played for a while'), found = await page.run('__found');
                else await page.until(`(b => b && !Object.keys(b).length)(${ask})`, name, { timeout: 12000 }).catch(async () => { found = await page.run(ask); });
                for (const [kind, { aSecond, from }] of Object.entries(found || {})) wrong.push(`${name}, ${when}: ${SAYS[kind]}, ${aSecond} times a second (${from.join(', ')}).`);
            };
            await page.navigate(base + (name === 'home' ? '/index.html' : name === 'admin' ? '/docs/analytics/preview.html?sample' : `/games/${name}.html`));
            await calm('left alone', REST);
            if (await page.run('!!window.ArcadeCommon && !!window.__shell')) {
                await page.run(START[name] || click('#overlay-btn'));
                await page.until("__shell.state === 'playing'", `${name} is played (a new way to begin goes into START)`);
                await calm('played', PLAY);
                await page.run('__shell.pause()');
                if (await page.run("__shell.state !== 'playing'")) await calm('paused or over', REST);
            }
            console.log('looked at ' + name);
        }
    } finally { await page.close(); server.close(); }
    if (wrong.length) { console.error(wrong.map(w => 'WORKS FOR NOTHING  ' + w).join('\n') + '\n' + HOW); process.exit(1); }
    console.log(`PASS: ${pages.length} pages work only when something changes`);
})().catch(error => { console.error(error); process.exit(1); });
