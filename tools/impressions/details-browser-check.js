/* The answer details of a finished Impressions round are written for players, in both
   languages: no names out of the code. And the recording panel for development is loaded
   by `?playtest=1` alone.
     node tools/impressions/details-browser-check.js [Chrome] [folder for pictures] */
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { openChrome } = require('../helpers/chrome.js'), { serveSite } = require('../helpers/site-server.js');
const [bin, pictures] = process.argv.slice(2);

const only = (ids, id) => { const weights = Object.fromEntries(ids.map(x => [x, x === id ? 1 : 0])); return { easy: weights, hard: weights }; };
const HUES = ['single', 'hue2', 'hue3', 'hue4'], GROUPS = ['single', 'multi2', 'multi3'];
const ROUNDS = [
    { name: 'dots', config: { categoryMode: 'quantity', quantity: { variantSelectionVersion: 0 } }, en: [/Dots/, /Combined error: [\d.]+%/], zh: [/點點/, /整體誤差: [\d.]+%/] },
    { name: 'shapes', config: { categoryMode: 'quantity', quantity: { variantSelectionVersion: 1, multi: { weights: only(GROUPS, 'multi3') } } }, en: [/Circles/, /Squares/, /Triangles/], zh: [/圓形/, /方形/, /三角形/] },
    { name: 'color', config: { categoryMode: 'color' }, en: [/Color error: \d/], zh: [/顏色誤差: \d/] },
    { name: 'hues', config: { categoryMode: 'color', color: { version: 1, variantSelectionVersion: 1, weights: only(HUES, 'hue4') } }, en: [/A \d+\.\d\d° · B/, /Combined color error: \d/, /Color error: A \d/], zh: [/A \d+\.\d\d° · B/, /整體顏色誤差: \d/, /顏色誤差: A \d/] },
];
const CODE = /[{}"]|RMS|Oklab|single|circle\b|square\b|triangle\b|undefined|impressions/;

(async () => {
    const asked = [], site = await serveSite({
        answer(url) { asked.push(url.pathname); },
        edit(file, body) {
            if (!file.endsWith('impressions/game.js')) return body;
            const boot = "create({ root: document.getElementById('impressions-game') });"; assert(body.includes(boot));
            return body.replace(boot, "window.__view = create({ root: document.getElementById('impressions-game'), now: () => window.__now, seedSource: () => 42 });");
        } });
    const page = await openChrome({ bin, scripts: ['window.__now = 1000;'], flags: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
    const at = time => page.run(`(() => { window.__now = ${time}; __view.tick(); return __view.snapshot(); })()`);
    try {
        await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
        await page.navigate(site.base + '/games/impressions.html');
        await page.until('!!window.__view', 'the game');
        for (const round of ROUNDS) for (const lang of ['en', 'zh']) {
            await page.run(`ArcadeCommon.i18n.setLocale('${lang}'); __view.setPracticeConfig(${JSON.stringify({ challengeVersion: 0, selectionVersion: 3, categoryWeights: { color: 0, quantity: 0, pitch: 0, [round.config.categoryMode]: 2 }, ...round.config })});`);
            assert(await page.run('__view.start(42)'), round.name);
            const question = await page.run('__view.snapshot()'); await at(question.timeline.answerAt);
            await page.run(`document.getElementById('impressions-action').click(); document.getElementById('impressions-result-recent').click();`);
            const text = await page.run(`document.getElementById('impressions-result-detail-body').innerText`), what = `${round.name}, ${lang}: ${text}`;
            for (const wanted of round[lang]) assert.match(text, wanted, what);
            assert.doesNotMatch(text, CODE, what);
            assert(await page.run('document.documentElement.scrollWidth <= innerWidth + 1'), what);
            if (pictures) {
                await page.run(`document.getElementById('impressions-result-detail-body').scrollIntoView({ block: 'end', behavior: 'instant' })`);
                fs.writeFileSync(path.join(pictures, `${round.name}-${lang}.png`), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
            }
            await page.run(`document.getElementById('impressions-result-close').click()`); await at(question.timeline.deadline + 100000);
        }
        const panel = '!!document.getElementById("impressions-playtest")', file = '/tools/impressions/playtest-controls.js';
        assert(!asked.includes(file) && !await page.run(panel), 'A player never loads the recording panel');
        await page.navigate(site.base + '/games/impressions.html?playtest=1');
        await page.until(panel, 'the recording panel'); assert(asked.includes(file));
        assert.deepEqual(page.errors.filter(error => !/ERR_NAME_NOT_RESOLVED/.test(error)), []);
        console.log(`PASS: details of ${ROUNDS.length} kinds of round in both languages, and the recording panel only on request`);
    } finally { page.close(); await site.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
