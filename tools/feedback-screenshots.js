/* Phone screenshots of the feedback dialogs, for eyeballing their layout. Uses the
 * same local fake accounts as tools/feedback-browser-check.js; never touches Firebase.
 *   node tools/feedback-screenshots.js [/path/to/chrome] [--out=dir] [--width=390]
 * Writes composer / my feedback (with a reply opened) / admin inbox, in Chinese and
 * English, to .cache/screenshots/ by default. CI: the "screenshots" workflow.
 */
'use strict';
const fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { accountStub, fixedClock } = require('./helpers/feedback-browser-fixtures.js');
const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const chrome = args.find(a => !a.startsWith('--')) || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out = path.resolve(root, (args.find(a => a.startsWith('--out=')) || '--out=.cache/screenshots').slice(6));
const width = Number((args.find(a => a.startsWith('--width=')) || '--width=390').slice(8));
const pause = ms => new Promise(r => setTimeout(r, ms));

const day = 86400000, now = Date.UTC(2026, 10, 3, 12);
const seed = [
    { id: 'm1', uid: 'player-a', kind: 'bug', game: 'hashi', text: '手機上 Hashi 的橋有時候點不到，尤其是靠近邊邊的島。另外提示按鈕在小螢幕上會跟計時器重疊。', at: now - 3 * day, replyVersion: 1, unread: true,
        reply: { text: '謝謝回報！邊緣的點擊範圍已經放大，計時器重疊也修好了，下次更新就會看到。', by: 'admin-1', at: now - day } },
    { id: 'm2', uid: 'player-a', kind: 'idea', game: null, text: '希望可以有深色／淺色主題切換。', at: now - 6 * day, replyVersion: 1, unread: false, resolved: true,
        reply: { text: '已經在規劃中。', by: 'admin-1', at: now - 5 * day } },
    { id: 'm3', uid: 'player-a', kind: 'other', game: 'sudoku', text: 'Sudoku is great, thanks!', at: now - 9 * day, replyVersion: 0, unread: false },
    { id: 'o1', uid: 'player-b', kind: 'bug', game: 'darts', text: '線上對戰時對手斷線後，房間一直卡在等待中，要重新整理才能離開。', at: now - 2 * day, replyVersion: 0, unread: false, adminUnread: true },
    { id: 'o2', uid: 'player-c', kind: 'idea', game: 'impressions', text: 'Could the colour rounds show how far off my guess was, maybe as a small swatch next to the target?', at: now - 4 * day, replyVersion: 0, unread: false, adminUnread: true },
];

(async () => {
    fs.mkdirSync(out, { recursive: true });
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://localhost'); let body, type = 'text/javascript';
        if (url.pathname === '/js/net/net.js') body = accountStub;
        else {
            const file = path.resolve(root, '.' + url.pathname);
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
            body = fs.readFileSync(file);
            if (file.endsWith('.html')) { type = 'text/html'; body = body.toString().replace('<head>', '<head>' + fixedClock); }
            else if (file.endsWith('.css')) type = 'text/css';
            else if (file.endsWith('.svg')) type = 'image/svg+xml';
        }
        res.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(body);
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const origin = 'http://127.0.0.1:' + server.address().port;
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'gamebox-feedback-shots-'));
    const browser = spawn(chrome, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
        '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--user-data-dir=' + profile, 'about:blank']);
    let socket;
    try {
        let log = '', exited = null;
        browser.stderr.on('data', d => { log += d; });
        browser.on('exit', code => { exited = code; });
        browser.on('error', e => { exited = e.message; });
        const portFile = path.join(profile, 'DevToolsActivePort');
        for (let i = 0; i < 600 && !fs.existsSync(portFile) && exited === null; i++) await pause(50);
        if (!fs.existsSync(portFile)) throw Error('Chrome did not start (' + (exited ?? 'timeout') + '): ' + log.slice(-1500));
        const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
        const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page');
        socket = new WebSocket(target.webSocketDebuggerUrl);
        await new Promise((ok, fail) => { socket.addEventListener('open', ok, { once: true }); socket.addEventListener('error', fail, { once: true }); });
        let id = 0; const pending = new Map();
        socket.addEventListener('message', e => { const m = JSON.parse(String(e.data)), p = pending.get(m.id); if (!p) return; pending.delete(m.id); m.error ? p.fail(Error(m.error.message)) : p.ok(m.result); });
        const send = (method, params = {}) => new Promise((ok, fail) => { const n = ++id; pending.set(n, { ok, fail }); socket.send(JSON.stringify({ id: n, method, params })); });
        const evaluate = async expr => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || expr); return r.result.value; };
        const until = async (expr, label) => { for (let i = 0; i < 300; i++) { if (await evaluate(expr)) return; await pause(30); } throw Error('Timed out: ' + label); };
        const shot = async name => {
            await pause(450);   // let dialog entrance animations finish
            const { data } = await send('Page.captureScreenshot', { format: 'png' });
            fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(data, 'base64')); console.log('wrote', path.join(out, name + '.png'));
        };
        await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 2, mobile: true });
        await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

        async function open(query) {
            await send('Page.navigate', { url: origin + '/index.html?' + query });
            await until('document.readyState === "complete" && !!document.getElementById("drawer-feedback")', 'launcher');
            await pause(300);
        }
        for (const locale of ['zh', 'en']) {
            await send('Page.navigate', { url: origin + '/favicon.svg' });
            await evaluate(`localStorage.setItem('feedback-browser-fixture', ${JSON.stringify(JSON.stringify(seed))}); true`);

            await open(`locale=${locale}&testAccount=player-a`);
            await evaluate('document.getElementById("drawer-feedback").click()');
            await until('!!document.querySelector("[data-feedback-composer]")', 'composer');
            await evaluate(`document.querySelector('.feedback-input').value = ${JSON.stringify(locale === 'zh' ? '首頁的遊戲卡片在手機上可以再大一點嗎？' : 'Could the game cards be a bit bigger on phones?')}; true`);
            await shot(`${locale}-1-composer`);

            await open(`locale=${locale}&testAccount=player-a`);
            await until('!document.getElementById("drawer-feedback-mine").hidden', 'my feedback entry');
            await evaluate('document.getElementById("drawer-feedback-mine").click()');
            await until('document.querySelectorAll(".fb-item").length >= 3', 'my feedback');
            await shot(`${locale}-2-mine`);
            await evaluate('const r = document.querySelector(".feedback-reply"); if (r) r.open = true; true');
            await shot(`${locale}-3-mine-reply-open`);

            await open(`locale=${locale}&testAccount=admin-1&admin=1`);
            await until('!document.getElementById("drawer-feedback-admin").hidden', 'admin entry');
            await evaluate('document.getElementById("drawer-feedback-admin").click()');
            await until('document.querySelectorAll(".fb-item").length >= 3', 'admin inbox');
            await shot(`${locale}-4-admin`);
            await evaluate('const r = document.querySelector(".feedback-admin-reply"); if (r) r.open = true; true');
            await shot(`${locale}-5-admin-reply-open`);
        }
    } finally {
        if (socket) socket.close();
        browser.kill();
        server.close();
        try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* Chrome may still hold files */ }
    }
})().catch(e => { console.error(e); process.exit(1); });
