/* The mode buttons stay usable during a run and the panel covers the board between runs:
     a run's score is kept under what it was started as, and Space or Enter start nothing behind the panel.
     node tools/prime-zuma/panel-browser-check.js <chrome> */
'use strict';
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { openChrome } = require('../helpers/chrome.js');
const KEEP_SHELL = `(() => { let api; Object.defineProperty(window, 'ArcadeCommon', { configurable: true, get: () => api, set(value) {
    api = value; const create = value.shell.create; value.shell.create = opts => window.__shell = create(opts); } }); })()`;
const press = key => `for (const type of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(type, { key: ${JSON.stringify(key === 'Space' ? ' ' : key)}, code: ${JSON.stringify(key)}, bubbles: true, cancelable: true }))`;
const click = selector => `document.querySelector(${JSON.stringify(selector)}).click()`;

(async () => {
    const page = await openChrome({ bin: process.argv[2], scripts: [KEEP_SHELL] });
    try {
        await page.navigate(pathToFileURL(path.join(__dirname, '../../games/prime-zuma.html')).href);
        await page.until(`window.__shell && document.querySelector('.pz-lvl')`, 'the levels');
        const closed = async when => {
            for (const key of ['Space', 'Enter']) {
                await page.run(press(key));
                assert.deepEqual(await page.value(`[__shell.isPlaying(), document.getElementById('pz-panel').hidden]`), [false, false], key + ' ' + when);
            }
        };
        await closed('on the list of levels');
        await page.run(click('.pz-lvl'));
        assert.equal(await page.value('__shell.isPlaying()'), true, 'a level starts');
        await page.run(click('#mode-seg [data-mode="endless"]'));
        await page.run(`__shell.gameOver({ score: 4321, win: false })`);
        const kept = await page.value(`JSON.parse(localStorage.getItem('arcadeGames:scores:prime-zuma')).best`);
        assert.deepEqual(kept, { 'L1-1': 4321 }, 'the score belongs to the level that was played');
        await closed('on the result');
        console.log('PASS: Prime Zuma keeps a score under the level it was played on, and no key starts a run behind the panel');
    } finally { page.close(); }
})().catch(error => { console.error(error.message); process.exit(1); });
