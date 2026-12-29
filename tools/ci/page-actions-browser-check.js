/* page.tap() of tools/helpers/page-actions.js presses what it was asked to press, also when the
 * page moves in the moment between looking and touching. It once pressed the button beside
 * Restart, said it had pressed Restart, and turned a run on GitHub red (docs/CI.md).
 *   node tools/ci/page-actions-browser-check.js [/path/to/chrome]
 */
'use strict';
const assert = require('node:assert/strict');
const { openChrome } = require('../helpers/chrome.js'), pageActions = require('../helpers/page-actions.js');

const PAGE = `<!doctype html><meta name="viewport" content="width=device-width"><style>body { margin: 0; padding-top: 200px } button { display: block; width: 200px; height: 40px }</style>
<button id="wanted"><span>wanted</span></button><button id="beside">beside</button>
<script>window.got = []; for (const type of ['pointerdown', 'touchstart', 'pointerup', 'touchend', 'click']) document.addEventListener(type, e => got.push(type + ' ' + e.target.closest('button')?.id));</script>`;

(async () => {
    const page = await openChrome({ bin: process.argv[2] });
    try {
        await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
        let moves = 0;
        // The page moves up one button after the tap has looked where to touch.
        const { tap } = pageActions({ evaluate: page.value, errors: page.errors, async send(method, params) {
            if (params.type === 'touchStart' && moves-- > 0) await page.run(`document.body.style.paddingTop = parseFloat(getComputedStyle(document.body).paddingTop) - 40 + 'px'; document.body.offsetTop`);
            return page.send(method, params);
        } });
        const EACH = ['pointerdown', 'touchstart', 'pointerup', 'touchend', 'click'].map(type => type + ' wanted').sort();
        for (const [what, times] of [['on a page that stands still', 0], ['when the page moves once', 1], ['when it moves twice', 2]]) {
            await page.navigate('data:text/html,' + encodeURIComponent(PAGE));
            moves = times;
            await tap('#wanted');
            assert.deepEqual((await page.run('got')).sort(), EACH, 'one whole tap on the button and nothing beside it ' + what);
        }
        await page.navigate('data:text/html,' + encodeURIComponent(PAGE));
        moves = 9;
        await assert.rejects(tap('#wanted'), /#wanted: no click after three taps; it moved away and the last touch was over beside/);
        assert.deepEqual(await page.run('got'), [], 'a page that never stands still gets no touch at all');
        moves = 0;
        await page.run("document.querySelector('#beside').click()");
        assert.deepEqual(await page.run('got'), ['click beside'], 'after a tap the page gets everything again');
    } finally { await page.close(); }
    console.log('PASS: a tap presses its own control or nothing');
})().catch(error => { console.error(error); process.exitCode = 1; });
