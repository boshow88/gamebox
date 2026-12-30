/* Beam's puzzles and match rules (js/games/beam/puzzle.js, rules.js).
     node tools/beam/rules-check.js */
'use strict';
const assert = require('node:assert/strict'), crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const P = require('../../js/games/beam/puzzle.js'), R = require('../../js/games/beam/rules.js');

const page = { window: { matchMedia: () => ({ matches: false }), addEventListener() {} }, document: { readyState: 'loading', addEventListener() {}, documentElement: { classList: { add() {}, remove() {}, toggle() {} }, dataset: {} } }, localStorage: { getItem: () => null, setItem() {} }, navigator: {}, location: { search: '' }, URLSearchParams, Date, Math, JSON, setTimeout, clearTimeout, console };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../js/shell-core.js'), 'utf8'), page);
const makeRng = page.window.GameBoxCore.rng.make;

// Players in a room each make the round's puzzle for themselves, some from a page loaded before an update:
// a seed, round and level always give the same one.
const made = [];
for (let i = 0; i < 120; i++) {
    const level = 1 + i * 0.31, p = P.make(makeRng, 1000 + i * 7919, 1 + i % 9, level), port = q => [q.r, q.c, q.side];
    made.push([p.N, [...p.grid].join(''), port(p.entry), port(p.exit), p.bounces]);
    assert(!P.samePort(p.entry, p.exit)); assert.equal(p.mirrors, [...p.grid].filter(Boolean).length);
    assert.equal(p.path[0], p.entry.r * p.N + p.entry.c); assert.equal(p.path.at(-1), p.exit.r * p.N + p.exit.c, 'the laser leaves from the last cell it crosses');
    assert.equal(p.bounces, p.path.filter(at => p.grid[at]).length);
}
assert.equal(crypto.createHash('md5').update(JSON.stringify(made)).digest('hex'), '6fa1df512ccc6ac024270610ab37820c');

// A round's clock: longer to memorise more, faster from round 11, and every second of it in one part.
const puzzle = { bounces: 2, mirrors: 3 }, first = R.clock(1, puzzle), later = R.clock(20, puzzle);
assert.deepEqual([first.count, R.clock(2, puzzle).count, first.answer, R.clock(10, puzzle).answer], [3, 2, 6, 6]);
assert(later.memo < first.memo && later.answer < 6 && later.replay === first.replay); assert(Math.abs(first.memo - 1.8) < 1e-9);
assert.deepEqual([0, 3, 3 + first.memo, 9.01 + first.memo, 99].map(sec => R.phaseAt(first, sec).phase), ['countdown', 'memorize', 'answer', 'reveal', 'await']);

// Who loses a life.
const EXIT = { r: 0, c: 1, side: 0 }, WRONG = { r: 1, c: 1, side: 1 }, ids = ['a', 'b', 'c', 'd'], all = () => true;
const game = (hits, more) => ({ round: 3, center: 10, hp: { a: 2, b: 1, c: 1, d: 3 }, alive: { a: true, b: true, c: true, d: true }, rankByUid: {}, answers: Object.fromEntries(ids.map((id, i) => [id, hits[i] === '-' ? undefined : hits[i] === '1' ? EXIT : WRONG])), ...more });
let after = R.tally(game('1000'), ids, all, EXIT);
assert.deepEqual(after['game.hp'], { a: 2, b: 0, c: 0, d: 2 }, 'who missed loses a life when someone hit');
assert.deepEqual([after['game.rankByUid'], after['game.pending']], [{ b: 3, c: 3 }, null], 'out in the same round is the same place');
assert(after['game.center'] < 10, 'most missed: easier');
assert.deepEqual(R.tally(game('0-00'), ids, all, EXIT)['game.hp'], game('0-00').hp, 'nobody hit: nobody pays');
after = R.tally(game('1111'), ids, all, EXIT); assert.deepEqual(after['game.hp'], game('1111').hp); assert(after['game.center'] > 10, 'nobody missed: harder');
assert.deepEqual(R.tally(game('1111', { round: R.SUDDEN_DEATH_ROUND }), ids, all, EXIT)['game.hp'], { a: 1, b: 0, c: 0, d: 2 }, 'in sudden death a tie costs a life too');
after = R.tally(game('1000', { hp: { a: 1, b: 1, c: 1, d: 1 } }), ids, all, EXIT);
assert.deepEqual([after['game.pending'], after['game.rankByUid'].a], [{ winner: 'a', endReason: 'normal' }, 1]);
after = R.tally(game('1111'), ids, id => id === 'c', EXIT); assert.deepEqual(after['game.pending'], { winner: 'c', endReason: 'left' }, 'who has gone is out');
assert.equal(R.walkover(game('1111'), ids, id => id !== 'a'), null, 'a match goes on while two are left');
assert.deepEqual(R.walkover(game('1111'), ids, id => id === 'b')['game.rankByUid'], { a: 4, c: 3, d: 2, b: 1 });

// CPUs: a stronger notch hits more; difficulty opens below the field and stays in its range.
for (const [n, tier] of [[0, 'easy'], [5, 'normal'], [15, 'insane'], [99, 'insane']]) assert.equal(R.tier(n), tier);
const rng = makeRng(5), board = P.make(makeRng, 4, 1, 8), hits = n => { let hit = 0; for (let i = 0; i < 2000; i++) { const port = R.botPort(board, R.strength(n, rng), 8, rng); assert(!P.samePort(port, board.entry)); if (P.samePort(port, board.exit)) hit++; } return hit / 2000; };
const [weak, even, strong] = [hits(1), hits(8), hits(14)]; assert(weak < 0.1 && even > 0.4 && even < 0.7 && strong > 0.95, [weak, even, strong].join());
assert.deepEqual([R.openingLevel([]), R.openingLevel([10, 20]), R.openingLevel([1])], [R.START_LEVEL, 12, 1]);
for (const center of [1, 5, 38]) for (const chance of [0, 0.5, 0.999]) { const level = R.nextRound({ round: 1, center }, () => chance)['game.level']; assert(level >= 1 && level <= 38 && Math.abs(level - center) <= center * 0.1 + 0.5); }
console.log('PASS: Beam makes the same puzzles for the same seeds, and settles rounds, places, difficulty and CPUs by its rules');
