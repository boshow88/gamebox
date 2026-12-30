/* A hint belongs to the board it was given for: in every puzzle a new puzzle takes the old one's hint away.
     node tools/puzzle-hint-check.js <chrome> */
'use strict';
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { openChrome } = require('./helpers/chrome.js');
const GAMES = ['queens', 'tango', 'sudoku', 'zip', 'nonogram', 'guards', 'hashi', 'patches'];
const shown = `!document.getElementById('hint-banner').hidden`;

async function check(game) {
    const page = await openChrome({ bin: process.argv[2] });
    try {
        await page.navigate(pathToFileURL(path.join(__dirname, `../games/${game}.html`)) + '?size=8&diff=easy&seed=5');
        await page.until(`document.querySelector('#board').childElementCount > 0 && !document.getElementById('hint-btn').disabled`, game + ': a board');
        await page.run(`document.getElementById('hint-btn').click()`);
        await page.until(shown, game + ': a hint');
        const before = await page.value('location.search');
        await page.run(`document.getElementById('new-game-btn').click()`);
        await page.until(`location.search !== ${JSON.stringify(before)}`, game + ': another puzzle');
        assert.equal(await page.value(shown), false, game + ': the last puzzle\'s hint is still there');
    } finally { page.close(); }
}
(async () => {
    const answers = await Promise.allSettled(GAMES.map(check)), wrong = answers.filter(answer => answer.status === 'rejected');
    if (wrong.length) throw new Error(wrong.map(answer => answer.reason.message).join('\n'));
    console.log('PASS: a new puzzle takes the last one\'s hint away in all eight puzzles with hints');
})().catch(error => { console.error(error.message); process.exit(1); });
