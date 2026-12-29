/** Real launcher/browser checks with a local account stub. Never loads Firebase. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { startChrome, dumpPage } = require('./helpers/chrome.js'), chromeResult = require('./helpers/chrome-result.js');
const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const chrome = args.find(arg => !arg.startsWith('--')) || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const cakeScreenshot = args.includes('--cake-screenshot');
const homeScreenshot = args.includes('--home-screenshot');
const screenshot = args.includes('--screenshot') || cakeScreenshot || homeScreenshot;
const screenshotPath = path.join(os.tmpdir(), cakeScreenshot ? 'gamebox-birthday-cake.png' : homeScreenshot ? 'gamebox-birthday-entry.png' : 'gamebox-birthday-notice.png');
const { accountStub, fixedClock, runner, transformSource } = require('./helpers/birthday-browser-fixtures.js');

(async () => {
    const server = http.createServer((request, response) => {
        const url = new URL(request.url, 'http://localhost'); let body, type = 'text/javascript';
        if (url.pathname === '/__birthday-check') { body = runner; type = 'text/html'; }
        else if (url.pathname === '/js/net/net.js') body = accountStub;
        else {
            const file = path.resolve(root, '.' + url.pathname);
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { response.writeHead(404); response.end(); return; }
            body = fs.readFileSync(file);
            if (transformSource) body = transformSource(file, body);
            if (cakeScreenshot && url.pathname === '/games/birthday.html') body = body.toString().replace('</body>', '<script>setTimeout(() => { document.getElementById("birthday-start").click(); }, 200);</script></body>');
            if (file.endsWith('.html')) { type = 'text/html'; if (['/index.html', '/games/birthday.html'].includes(url.pathname)) body = body.toString().replace('<head>', '<head>' + fixedClock); }
            else if (file.endsWith('.css')) type = 'text/css';
            else if (file.endsWith('.svg')) type = 'image/svg+xml';
        }
        response.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' }); response.end(body);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        const flags = ['--window-size=1100,1000', '--explicitly-allowed-ports=' + server.address().port];
        if (args.includes('--reduced-motion')) flags.push('--force-prefers-reduced-motion');
        const url = 'http://127.0.0.1:' + server.address().port + (screenshot ? (homeScreenshot ? '/index.html?testAccount=screenshot&suppressAuto=1' : '/games/birthday.html?testAccount=screenshot') + (args.includes('--zh') ? '&locale=zh' : '') : '/__birthday-check');
        if (screenshot) {
            const output = await dumpPage({ bin: chrome, flags: [...flags, '--screenshot=' + screenshotPath], url, budget: 2500 });
            assert(output.includes(homeScreenshot ? 'birthday-entry' : 'birthday-notice') && fs.existsSync(screenshotPath)); console.log(screenshotPath);
        } else {
            // Real frame time is required for hold-to-blow; virtual-time dumps can
            // starve requestAnimationFrame while advancing polling timers.
            browser = await startChrome({ bin: chrome, flags, url });
            const result = await chromeResult(browser, url, 60000);
            assert(result.startsWith('PASS:'), result); console.log(result);
        }
    } finally {
        await browser?.close();
        await new Promise(resolve => server.close(resolve));
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
