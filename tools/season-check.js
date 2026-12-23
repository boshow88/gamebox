/** node tools/season-check.js: seasonal dates in js/shell-core.js and that no game page opts out of the shell. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const values = new Map();
const localStorage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, String(v)), removeItem: k => values.delete(k) };
const sandbox = { window: {}, localStorage, Date, URL };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/shell-core.js'), 'utf8'), sandbox);
const { season } = sandbox.window.GameBoxCore;

assert.equal(season(new Date(2026, 11, 23, 23, 59, 59)), null, 'Dec 23 is an ordinary day');
assert.equal(season(new Date(2026, 11, 24, 0, 0)), 'christmas', 'Christmas starts at local midnight on Dec 24');
assert.equal(season(new Date(2026, 11, 25, 23, 59, 59)), 'christmas');
assert.equal(season(new Date(2026, 11, 26, 0, 0)), null, 'Christmas ends after Dec 25');
assert.equal(season(new Date(2027, 10, 24, 12)), null, 'Only December counts');
localStorage.setItem('gamebox:season-preview', 'christmas');
assert.equal(season(new Date(2026, 6, 1)), 'christmas', 'The preview flag shows a season on any date');
localStorage.setItem('gamebox:season-preview', 'not-a-season');
assert.equal(season(new Date(2026, 6, 1)), null, 'Unknown preview values are ignored');

// Every real game page decorates through the shared shell, so none can miss the season.
const games = fs.readdirSync(path.join(__dirname, '../games')).filter(f => f.endsWith('.html'));
for (const file of games) {
    const html = fs.readFileSync(path.join(__dirname, '../games', file), 'utf8');
    if (/<script>\s*location\.replace\(/.test(html) || file === 'birthday.html') continue;
    assert(html.includes('js/shell-core.js') && html.includes('class="game-topbar'), file + ' loads the shell and has a topbar');
}
assert(fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8').includes('js/shell-core.js'), 'The launcher shares the season check');
console.log('PASS: seasonal dates, preview flag, and every game page and the launcher share the season decoration.');
