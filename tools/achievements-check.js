/* node tools/achievements-check.js: the shared list of achievements (js/achievements.js).
   Every one is complete in both languages, belongs to a game that exists and loads the list;
   and has a badge; earning happens once, keeps the game's other records and syncs; `soon` ones
   are not counted until earned; Sleigh Express earns, and has released, exactly what the list says;
   and Prime Zuma has one for each of its worlds and names the right number of endless styles and boards. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..'), read = file => fs.readFileSync(path.join(root, file), 'utf8');

const store = new Map(), document = { documentElement: { lang: 'en' } };
let syncs = 0;
const window = { addEventListener() {}, CloudSync: { sync() { syncs++; } } };
vm.runInNewContext(read('js/achievements.js'), { window, document, JSON, Object,
    localStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) } });
const A = window.GameBoxAchievements, plain = value => JSON.parse(JSON.stringify(value));

for (const [game, all] of Object.entries(A.all)) {
    assert.equal(new Set(all.map(a => a.id)).size, all.length, game + ': ids are unique');
    for (const a of all) for (const lang of ['en', 'zh']) assert(a[lang]?.length === 2 && a[lang].every(Boolean), `${game} ${a.id}: a name and a condition in ${lang}`);
    for (const a of all) assert.match(read(`js/games/${game}/badges/${a.id}.svg`), /^<svg [^>]*viewBox="0 0 120 120"/, `${game} ${a.id}: a badge of its own`);
    const page = read(`games/${game}.html`);
    assert(page.includes('js/achievements.js') && page.includes('css/achievements.css'), game + "'s page loads the list and its style");
}

const KEY = 'arcadeGames:scores:sleigh', ids = () => plain(A.list('sleigh')).filter(a => !a.soon).map(a => a.id);
store.set(KEY, JSON.stringify({ best: { reach1: 7, default: 100 }, recent: [{ score: 1 }] }));
assert.deepEqual(ids(), ['dragon', 'night1'], 'Only achievements within reach are not marked as coming later');
assert.equal(plain(A.list('sleigh')).length, A.all.sleigh.length, 'and every one is listed');
assert.equal(A.count('sleigh'), '0 / 2');
assert.equal(A.earn('sleigh', 'dragon'), true, 'Earned');
assert.equal(A.earn('sleigh', 'dragon'), false, 'only once');
assert.equal(syncs, 1, 'and synced once');
assert.deepEqual(JSON.parse(store.get(KEY)), { best: { reach1: 7, default: 100, ach_dragon: 1 }, recent: [{ score: 1 }] }, 'Other records are kept');
A.earn('sleigh', 'phoenix');
assert.deepEqual(ids(), ['dragon', 'night1', 'phoenix'], 'One earned early counts as within reach');
assert.equal(A.count('sleigh'), '2 / 3');
assert.deepEqual(plain(A.latest()), { game: 'sleigh', id: 'phoenix' }, 'The last one earned here');
store.delete('gamebox:latest-achievement'); A.earn('prime-zuma', 'world1'); A.earn('sleigh', 'night1');
assert.deepEqual([plain(A.latest()), A.count()], [{ game: 'sleigh', id: 'night1' }, '4 / ' + (3 + A.all['prime-zuma'].length)], 'whichever game it is from');
store.delete('arcadeGames:scores:prime-zuma'); store.set('gamebox:latest-achievement', 'prime-zuma/world1');
assert.deepEqual(plain(A.latest()), { game: 'sleigh', id: 'phoenix' }, 'and never one this player has not');
document.documentElement.lang = 'zh-Hant';
assert.equal(A.name('sleigh', 'dragon'), '冰龍', 'Names follow the language of the page');
store.set(KEY, 'not json');
assert.equal(A.count('sleigh'), '0 / 2', 'Damaged storage counts as nothing earned');

const game = read('js/games/sleigh/game.js'), table = name => vm.runInNewContext('(' + game.match(new RegExp(name + ' = (\\{[^}]*\\})'))[1] + ')');
const beats = Object.values(table('ACH_BEATS')), nights = Object.values(table('ACH_NIGHT')), released = Number(game.match(/const RELEASED = (\d+)/)[1]);
assert.deepEqual([...beats, ...nights].sort(), plain(A.all.sleigh.map(a => a.id)).sort(), 'Sleigh Express earns every achievement listed');
assert.deepEqual(plain(A.all.sleigh.filter(a => !a.soon).map(a => a.id)).sort(), [...beats.slice(0, released), ...nights.slice(0, released)].sort(), 'Those of released nights, and only those, are within reach');

// Prime Zuma: one for each world, telling exactly its levels.
const levels = { window: {} };
vm.runInNewContext(read('js/games/prime-zuma-levels.js'), levels);
const data = levels.window.PrimeZumaData;
assert.deepEqual(plain(A.all['prime-zuma'].filter(a => a.id.startsWith('world')).map(a => [a.id, a.en[1], a.zh[1]])), Array.from({ length: data.worlds }, (_, i) => {
    const name = at => `${i + 1}-${data.level(i + 1, at).label}`;
    return ['world' + (i + 1), `${name(0)} to ${name(data.levelsPerWorld(i + 1) - 1)}`, `${name(0)}～${name(data.levelsPerWorld(i + 1) - 1)}`];
}), 'Prime Zuma has one for every world, naming its first and last level');
const styles = Object.keys(data.ENDLESS).length, boards = data.FIELDS.length, everywhere = A.all['prime-zuma'].find(a => a.id === 'everywhere');
assert.deepEqual(plain([everywhere.en[1], everywhere.zh[1]]), [`${styles} styles on ${boards} boards`, `${styles}種玩法×${boards}個場地`], 'and counts the endless styles and boards');
console.log('PASS: achievements are complete, earned once, synced, and match what Sleigh Express has released and the worlds of Prime Zuma.');
