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
const { season, seasonFor, nextSeasonChange, seasonDelay } = sandbox.window.GameBoxCore;

// Christmas runs from 04:00 on Dec 23 up to 04:00 on Dec 26, local time, every year.
assert.equal(season(new Date(2026, 11, 23, 3, 59, 59)), null, 'Before 04:00 on Dec 23 is ordinary');
assert.equal(season(new Date(2026, 11, 23, 4, 0)), 'christmas', 'Christmas starts at 04:00 on Dec 23');
assert.equal(season(new Date(2026, 11, 26, 3, 59, 59)), 'christmas', 'and runs through the small hours of Dec 26');
assert.equal(season(new Date(2026, 11, 26, 4, 0)), null, 'ending at 04:00 on Dec 26');
assert.equal(season(new Date(2027, 11, 24, 12)), 'christmas', 'every year');
assert.equal(season(new Date(2027, 10, 24, 12)), null, 'Only those days count');
// It is checked again just past its next start or end, and at least once a day.
assert.equal(+nextSeasonChange(new Date(2026, 11, 23, 3, 0)), +new Date(2026, 11, 23, 4, 0));
assert.equal(+nextSeasonChange(new Date(2026, 11, 24, 12)), +new Date(2026, 11, 26, 4, 0));
assert.equal(+nextSeasonChange(new Date(2026, 11, 27)), +new Date(2027, 11, 23, 4, 0));
assert.equal(seasonDelay(new Date(2026, 11, 23, 3, 0)), 3600000 + 50);
assert.equal(seasonDelay(new Date(2026, 6, 1)), 86400000);
// A page's own default season shows whenever no holiday is on; a holiday wins.
assert.equal(seasonFor(new Date(2026, 6, 1), 'christmas'), 'christmas', 'A page wears its default season out of season');
assert.equal(seasonFor(new Date(2026, 6, 1), undefined), null);
assert.equal(seasonFor(new Date(2026, 6, 1), 'not-a-season'), null, 'Unknown defaults are ignored');
assert.equal(seasonFor(new Date(2026, 11, 24, 12), 'christmas'), 'christmas');
localStorage.setItem('gamebox:season-preview', 'christmas');
assert.equal(season(new Date(2026, 6, 1)), 'christmas', 'The preview flag shows a season on any date');
localStorage.setItem('gamebox:season-preview', 'not-a-season');
assert.equal(season(new Date(2026, 6, 1)), null, 'Unknown preview values are ignored');
localStorage.removeItem('gamebox:season-preview');
// Sleigh Express wears Christmas all year when no other holiday is on.
assert(fs.readFileSync(path.join(__dirname, '../games/sleigh.html'), 'utf8').includes('data-default-season="christmas"'), 'Sleigh Express defaults to Christmas');

// Every real game page decorates through the shared shell, so none can miss the season.
const games = fs.readdirSync(path.join(__dirname, '../games')).filter(f => f.endsWith('.html'));
for (const file of games) {
    const html = fs.readFileSync(path.join(__dirname, '../games', file), 'utf8');
    if (/<script>\s*location\.replace\(/.test(html) || ['birthday.html', 'recap.html'].includes(file)) continue;
    assert(html.includes('js/shell-core.js') && html.includes('class="game-topbar'), file + ' loads the shell and has a topbar');
}
assert(fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8').includes('js/shell-core.js'), 'The launcher shares the season check');
console.log('PASS: seasonal time windows and re-checks, page default seasons, preview flag, and every game page and the launcher share the season decoration.');
