/** Real launcher/browser checks with a local account stub. Never loads Firebase. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startChrome, dumpPage } = require('./helpers/chrome.js'), chromeResult = require('./helpers/chrome-result.js');
const { serveSite } = require('./helpers/site-server.js');
const args = process.argv.slice(2);
const chrome = args.find(arg => !arg.startsWith('--')) || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const cakeScreenshot = args.includes('--cake-screenshot');
const homeScreenshot = args.includes('--home-screenshot');
const screenshot = args.includes('--screenshot') || cakeScreenshot || homeScreenshot;
const screenshotPath = path.join(os.tmpdir(), cakeScreenshot ? 'gamebox-birthday-cake.png' : homeScreenshot ? 'gamebox-birthday-entry.png' : 'gamebox-birthday-notice.png');
const fixtures = require('./helpers/birthday-browser-fixtures.js'), { accountStub, fixedClock, runner } = fixtures;

(async () => {
    const site = await serveSite({
        answer: url => url.pathname === '/__birthday-check' ? { body: runner, type: 'text/html' } : url.pathname === '/js/net/net.js' ? { body: accountStub } : undefined,
        edit(file, body) {
            if (fixtures.transformSource) body = fixtures.transformSource(file, body).toString();
            if (cakeScreenshot && file === 'games/birthday.html') body = body.replace('</body>', '<script>setTimeout(() => { document.getElementById("birthday-start").click(); }, 200);</script></body>');
            return ['index.html', 'games/birthday.html'].includes(file) ? body.replace('<head>', '<head>' + fixedClock) : body;
        },
    });
    let browser;
    try {
        const flags = ['--window-size=1100,1000', '--explicitly-allowed-ports=' + site.port];
        if (args.includes('--reduced-motion')) flags.push('--force-prefers-reduced-motion');
        const url = site.base + (screenshot ? (homeScreenshot ? '/index.html?testAccount=screenshot&suppressAuto=1' : '/games/birthday.html?testAccount=screenshot') + (args.includes('--zh') ? '&locale=zh' : '') : '/__birthday-check');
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
        await site.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
