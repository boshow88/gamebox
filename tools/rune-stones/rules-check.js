/* Rune Stones' rules and its computer rival (js/games/rune-stones/rules.js, ai.js).
     node tools/rune-stones/rules-check.js */
'use strict';
const assert = require('node:assert/strict');
const R = require('../../js/games/rune-stones/rules.js'), AI = require('../../js/games/rune-stones/ai.js');

function random(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const LETTERS = { f: 'fire', w: 'water', o: 'wood', l: 'light', d: 'dark', h: 'heart' };
// Rows as letters; a capital is an enhanced rune, a dot an empty place.
const board = (...rows) => rows.join('').split('').map(x => (x === '.' ? null : { el: LETTERS[x.toLowerCase()], enhanced: x !== x.toLowerCase() }));
const groups = (cells, runOf) => R.matches(cells, runOf).map(g => g.el + ':' + g.cells.slice().sort((a, b) => a - b));

// Three in a row clear; runs of one colour that touch are one group; two do not clear.
assert.deepEqual(groups(board('fffwol', 'wolwoo', 'olwolw')), ['fire:0,1,2']);
assert.deepEqual(groups(board('fffwol', 'fwlwoo', 'flwolw')), ['fire:0,1,2,6,12'], 'an L is one group');
assert.deepEqual(groups(board('fffwww')), ['fire:0,1,2', 'water:3,4,5'], 'a run ends with its row');
assert.deepEqual(groups(board('wolfff', 'fflowo')), ['fire:3,4,5'], 'and does not go on in the next one');
assert.deepEqual(groups(board('ffwoll'), el => (el === 'light' ? 2 : 3)), ['light:4,5'], 'a power-up lets one colour clear in twos');

// What is above falls, in order; the new cells come from above; a big clear forges an enhanced rune among them.
const falling = board('fwoldh', '.w.ldh', 'f.oldh'), made = [];
R.fall(falling, (i, above) => { made.push([i, above]); return { el: 'heart', enhanced: false }; }, ['dark'], () => 0);
assert.deepEqual(falling.map(c => c.el[0]).join(''), 'dhhldhfwwldhfwwldh'); assert.equal(falling[0].enhanced, true);
assert.deepEqual(made, [[0, 1], [1, 1], [2, 1]]);

// Damage: 12 a rune, half as much again for an enhanced one, a quarter more for each combo after the first. Hearts heal.
const result = R.spinResult([{ el: 'fire', count: 3, enhanced: 1, wave: 0 }, { el: 'heart', count: 3, enhanced: 0, wave: 1 }]);
assert.deepEqual([result.dmg, result.heal], [Math.round(3.5 * 12 * 1.25), Math.round(3 * 30 * 1.25)]);
assert.deepEqual([R.spinResult([]).dmg, R.spinResult([]).heal], [0, 0]);

// Every defence card but Shorten lays a shield, and each shield stops the spin that breaks it and lets the other through.
const stats = { combos: 5, firstWave: 2, enhancedCleared: 1, elements: new Set(['fire', 'heart']), enhancedEls: new Set(['fire']) };
const stops = (id, el) => R.blocked([R.shieldOf(id, el)], stats);
for (const [id, el, stopped] of [['ban_fire', , true], ['ban_dark', , false], ['need_dark', , true], ['need_fire', , false], ['ban_pick', 'fire', true], ['need_rand', 'fire', false],
    ['nEnh_any', , false], ['nEnh_fire', , false], ['nEnh_pick', 'dark', true], ['cmin5', , false], ['cmin6', , true], ['fmax2', , false], ['fmax1', , true]]) assert.equal(stops(id, el), stopped, id);
for (const id in R.CARDS) if (R.CARDS[id].type === 'defense') assert.equal(!R.shieldOf(id, 'fire'), id === 'slow', id);

// The rival keeps to the rules it is given: its energy, its hand, and boards that start without a match.
for (const level in AI.LEVELS) {
    let combos = 0; const GAMES = 30;
    for (let seed = 1; seed <= GAMES; seed++) {
        const rng = random(seed * 101), mine = AI.newBoard(rng), target = AI.newBoard(rng), hand = R.startingHand(rng);
        assert.deepEqual(groups(mine), [], 'a new board has no match'); assert.equal(mine.length, 30);
        combos += AI.spin({ rng, level, board: mine, shields: [], timeMult: 1 }).stats.combos;
        const cost = ids => ids.reduce((sum, id) => sum + R.CARDS[id].cost, 0);
        const { shields, slows } = AI.defend({ rng, level, hand, target, round: 3 });
        shields.forEach((s, i) => assert(!shields.slice(i + 1).some(other => R.sameShield(s, other)), 'no shield twice'));
        assert(shields.length + slows <= 5 && hand.every(id => R.CARDS[id]));
        const before = JSON.stringify(mine), full = Array.from({ length: R.DUEL.maxHand }, () => R.drawCard(rng, 'enhance')), had = full.slice();
        const turn = AI.prepare({ rng, level, hand: full, board: mine, shields, timeMult: 1 });
        assert.equal(JSON.stringify(mine), before, 'the board it was shown is not changed under the player');
        assert(cost(turn.played) <= R.DUEL.energy, 'it plays what it can pay'); assert(full.length + turn.played.length <= R.DUEL.maxHand);
        assert(had.length >= full.length && turn.shields.length <= shields.length);
    }
    const average = combos / GAMES, [least, most] = { easy: [1, 3.2], normal: [3, 5.5], hard: [5.5, 9] }[level];
    assert(average >= least && average <= most, `${level}: ${average} combos a spin, meant ${least} to ${most}`);
}
console.log('PASS: Rune Stones matches, falls, damage, shields, and a rival that keeps to them at every level');
