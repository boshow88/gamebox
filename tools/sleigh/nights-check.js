/* How far a player has come in Sleigh Express (js/games/sleigh/nights.js).
     node tools/sleigh/nights-check.js */
'use strict';
const assert = require('node:assert/strict');
const N = require('../../js/games/sleigh/nights.js'), World = require('../../js/games/sleigh/world.js');
const player = (...won) => ({ insider: false, has: id => won.includes(id) }), insider = { insider: true, has: () => false }, all = player(...Object.values(N.BEATS), ...Object.values(N.FLOWN));
const open = who => N.NIGHTS.filter(n => N.isOpen(n, who));

// Nights: the first to everyone, those being built only to insiders, whatever a player has won.
assert.deepEqual(open(player()), [1]); assert.deepEqual(open(insider), N.NIGHTS);
assert.deepEqual(open(all), N.NIGHTS.filter(n => n === 1 || n <= N.RELEASED && World.nights[n].route.every(f => !f.wip)));

for (const n of N.NIGHTS) {
    const points = N.points(n), fights = points.filter(p => p.boss);
    assert.deepEqual(fights.map(p => p.fight), World.nights[n].route.map((f, i) => i), 'every fight of the night is a point, in order');
    assert.equal(points.length - fights.length, World.nights[n].final ? 0 : World.stages.length, 'and every district');
    for (const who of [player(), insider]) {
        const met = N.met(n, who); assert(met.every(i => who.insider || !points[i].wip)); if (who.insider) assert.equal(met.length, points.length);
        // Reaching a point offers it, and never one further on; what was chosen is kept while it is there.
        for (let reach = 0; reach <= points.length + 1; reach++) {
            const starts = N.starts(n, reach, who); assert(starts.every(i => met.includes(i) && i < Math.max(1, reach)));
            for (let chosen = 0; chosen < points.length; chosen++) {
                const start = N.startAt(n, chosen, reach, who);
                assert(start <= chosen && (start === 0 || starts.includes(start))); if (starts.includes(chosen)) assert.equal(start, chosen);
            }
        }
        for (const i of met) { const next = N.after(n, i, who); assert(next > i && (next === points.length || met.includes(next))); }
    }
}
// What a night did for the first time.
const first = N.points(1).findIndex(p => p.boss), end = N.points(1).length;
assert.deepEqual(N.firsts(1, -1, all), { beaten: null, unlocked: null }, 'nothing new');
assert.deepEqual(N.firsts(1, 0, all), { beaten: null, unlocked: null }, 'every night starts at its first point');
assert.deepEqual(N.firsts(1, first, all), { beaten: null, unlocked: first }, 'reaching a boss unlocks starting at it');
assert.deepEqual(N.firsts(1, N.after(1, first, all), all), { beaten: first, unlocked: N.after(1, first, all) });
assert.deepEqual(N.firsts(1, end, all), { beaten: end - 1, unlocked: null }, 'dawn is no starting point');
console.log('PASS: Sleigh Express nights: which are open, where one may start, and what is new');
