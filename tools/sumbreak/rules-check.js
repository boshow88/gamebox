/** node tools/sumbreak/rules-check.js — tile model, merge rules, status and solvability invariants. */
'use strict';
const assert = require('node:assert/strict');
const Rules = require('../../js/games/sumbreak/rules.js');
const Gen = require('../../js/generators/sumbreak.js');
const R = Rules.DEFAULT;

// Parsing, tokens and canonical keys.
const b0 = R.parse('1 1 2/2 4 ./# 8 8');
assert.equal(b0.rows, 3); assert.equal(b0.cols, 3);
assert.equal(R.serialize(b0), '1 1 2/2 4 ./# 8 8');
assert.equal(R.key(b0), '1,1,2,2,4,.,#,8,8,');
assert.equal(b0.cells[5], R.EMPTY);
assert.equal(b0.cells[6], R.BLOCK);
assert.equal(R.num(4), R.num(4), 'number tiles are interned');
assert.equal(R.num(3).value, 3, 'any positive integer');
assert.throws(() => R.num(0), RangeError);
assert.throws(() => R.num(1.5), RangeError);
assert.throws(() => R.parse('1 x/2 2'), SyntaxError);
assert.throws(() => R.parse('1 1/2'), RangeError);
assert.deepEqual(R.fromRows([[2, 0], ['#', null]]).cells, [R.num(2), R.EMPTY, R.BLOCK, R.EMPTY]);
assert.notEqual(R.key(R.parse('2 ./2 #')), R.key(R.parse('2 #/2 .')), 'blocked and empty cells have different keys');

// A merge doubles the destination and permanently empties the source; direction matters.
const pair = R.parse('2 2 4');
const right = R.applyMerge(pair, { from: 0, to: 1 }), left = R.applyMerge(pair, { from: 1, to: 0 });
assert.equal(R.serialize(right), '. 4 4');
assert.equal(R.serialize(left), '4 . 4');
assert.equal(R.serialize(pair), '2 2 4', 'applyMerge does not mutate its input');
assert.equal(R.status(right), 'playing');
assert.equal(R.status(left), 'dead-end');
assert.equal(R.serialize(R.applyMerge(right, { from: 1, to: 2 })), '. . 8');
assert.equal(R.status(R.parse('. . 8')), 'won');

// Illegal merges.
const g = R.parse('2 4 2/2 . 1/# 1 1');
for (const [from, to, why] of [
    [0, 1, 'unequal'], [0, 2, 'not adjacent'], [0, 4, 'diagonal'], [0, 0, 'self'], [3, 4, 'empty destination'],
    [4, 3, 'empty source'], [6, 3, 'blocked source'], [3, 6, 'blocked destination'], [0, 99, 'out of range'], [-1, 0, 'out of range'],
]) {
    assert.equal(R.canMerge(g, from, to), false, why);
    assert.throws(() => R.applyMerge(g, { from, to }), RangeError, why);
}
assert.equal(R.canMerge(g, 0, 3), true);
assert.equal(R.canMerge(g, 7, 8), true);
assert.equal(R.canMerge(g, 5, 8), true);
assert.deepEqual(R.legalMoves(g).map(Rules.moveKey).sort(), ['0>3', '3>0', '5>8', '7>8', '8>5', '8>7']);

// Diagonal adjacency is a rules option, not a different engine.
const K = Rules.createRules({ adjacency: 'king' });
assert.equal(K.canMerge(K.parse('2 ./. 2'), 0, 3), true);
assert.equal(R.canMerge(R.parse('2 ./. 2'), 0, 3), false);
assert.equal(K.neighbors(K.parse('1 1 1/1 1 1/1 1 1'), 4).length, 8);
assert.throws(() => Rules.createRules({ adjacency: 'hex' }), RangeError);

// Status: won / dead-end / playing / invalid. A playing board can still be unsolvable.
assert.equal(R.status(R.parse('. 16/. .')), 'won');
assert.equal(R.status(R.parse('2 4/4 2')), 'dead-end');
assert.equal(R.status(R.parse('. ./. .')), 'invalid');
assert.equal(R.status(R.parse('2 2 1')), 'playing');
assert.ok(R.findContradiction(R.parse('2 2 1')), 'a playing board can already be provably unsolvable');

// Blocked cells are not tiles, not empty, never merge and never count toward the win.
const blocked = R.parse('# 8/. #');
assert.equal(R.tileCount(blocked), 1);
assert.equal(R.status(blocked), 'won');
assert.equal(R.numberTotal(R.parse('# 8/4 4')), 16);
assert.equal(R.tileGroups(R.parse('2 # 2')).length, 2, 'a blocked cell separates groups');
assert.ok(R.contradictions(R.parse('2 # 2')).some((c) => c.id === 'split'));

// ×2 tiles: a tile of their own that merges with any touching number, in either direction,
// and doubles it. Two ×2 tiles never merge, and a ×2 counts as a tile until it is used.
// A ×4 works the same way and quadruples.
const mb = R.parse('8 x2 4/. ×2 .');
assert.equal(R.serialize(mb), '8 x2 4/. x2 .', '× and x both parse');
assert.equal(R.key(mb), '8,x2,4,.,x2,.,');
assert.equal(mb.cells[1], R.mul(2), 'multipliers are interned');
assert.equal(R.mul(2), Rules.mul(2));
assert.throws(() => R.mul(3), RangeError);
assert.throws(() => R.mul(1), RangeError);
assert.throws(() => R.parse('x3 2'), RangeError);
assert.equal(R.serialize(R.applyMerge(mb, { from: 0, to: 1 })), '. 16 4/. x2 .', '8 onto ×2 leaves 16 in the ×2 cell');
assert.equal(R.serialize(R.applyMerge(mb, { from: 1, to: 0 })), '16 . 4/. x2 .', '×2 onto 8 doubles it in place');
assert.equal(R.serialize(R.applyMerge(mb, { from: 1, to: 2 })), '8 . 8/. x2 .', 'any number, equal or not');
assert.equal(R.serialize(R.applyMerge(mb, { from: 2, to: 1 })), '8 8 ./. x2 .');
assert.equal(R.canMerge(mb, 1, 4), false, 'two ×2 tiles never merge');
assert.equal(R.canMerge(mb, 4, 1), false);
assert.equal(R.canMerge(mb, 0, 2), false, 'not adjacent');
assert.equal(R.serialize(R.applyMerge(R.parse('x4 2'), { from: 1, to: 0 })), '8 .', '2 onto ×4 leaves 8 in the ×4 cell');
assert.equal(R.serialize(R.applyMerge(R.parse('x4 2'), { from: 0, to: 1 })), '. 8', '×4 onto 2 quadruples it in place');
assert.equal(R.canMerge(R.parse('x2 x4'), 0, 1), false, 'a ×2 and a ×4 never merge');
assert.deepEqual(R.partners(R.parse('8 x4/16 4'), 3), [1], 'a ×4 is a possible partner too');
assert.equal(R.tileCount(mb), 4);
assert.equal(R.status(R.parse('16 x2')), 'playing', 'a ×2 left over still has to be used');
assert.equal(R.status(R.parse('16 . x2')), 'dead-end');
assert.equal(R.status(R.parse('x2 x2')), 'dead-end');
assert.equal(R.status(R.applyMerge(R.parse('16 x2'), { from: 1, to: 0 })), 'won');
assert.equal(R.numbersOnly(mb), false);
assert.equal(R.numeric(mb), true);
assert.equal(R.numberTotal(mb), null, 'no fixed total while a ×2 is on the board');
assert.deepEqual(R.partners(R.parse('8 x2/8 16'), 0).sort(), [1, 2], 'a ×2 is always a possible partner');
assert.deepEqual(R.partners(R.parse('8 x2/16 4'), 3), [1], 'not a larger number');
const has = (text, id) => R.contradictions(R.parse(text)).some((c) => c.id === id);
assert.ok(has('2 4/. 4', 'stuck') && !has('2 4/x2 4', 'stuck'), 'a ×2 neighbour is a partner');
assert.ok(has('2 2 2/8 4 .', 'odd-group') && !has('2 2 2/8 x2 .', 'odd-group'), 'a ×2 can absorb the odd one');
assert.ok(has('2 2 8/4 4 .', 'subtotal') && !has('2 2 8/4 4 x2', 'subtotal'), 'a ×2 touching the group can skip a value');
assert.ok(has('2 2 8 x2/4 4 . .', 'subtotal'), 'a ×2 elsewhere keeps the group closed');
assert.ok(has('4 16 4/. 8 .', 'half') && !has('4 16 4/x2 8 .', 'half'), 'no half rule while a ×2 is on the board');
assert.ok(!has('2 2 2/8 x4 .', 'odd-group') && !has('2 2 8/4 4 x4', 'subtotal'), 'a ×4 touching the group counts like a ×2');

// +k tiles: wildcards like ×2 that add k instead, in either direction. No two wildcards merge.
const ab = R.parse('5 +3 4/. x2 +2');
assert.equal(R.serialize(ab), '5 +3 4/. x2 +2');
assert.equal(ab.cells[1], R.add(3), 'adders are interned');
assert.equal(R.add(3), Rules.add(3));
assert.throws(() => R.add(0), RangeError);
assert.throws(() => R.parse('+0 2'), RangeError);
assert.ok(R.isWildcard(R.add(2)) && R.isWildcard(R.mul(2)) && !R.isWildcard(R.num(2)) && !R.isWildcard(R.EMPTY));
assert.equal(R.serialize(R.applyMerge(ab, { from: 0, to: 1 })), '. 8 4/. x2 +2', '5 onto +3 leaves 8 in the +3 cell');
assert.equal(R.serialize(R.applyMerge(ab, { from: 1, to: 0 })), '8 . 4/. x2 +2', '+3 onto 5 adds to it in place');
assert.equal(R.serialize(R.applyMerge(ab, { from: 1, to: 2 })), '5 . 7/. x2 +2', 'any number');
assert.equal(R.serialize(R.applyMerge(ab, { from: 5, to: 2 })), '5 +3 6/. x2 .');
assert.equal(R.canMerge(ab, 1, 4), false, 'an adder and a multiplier never merge');
assert.equal(R.canMerge(ab, 4, 5), false);
assert.equal(R.canMerge(R.parse('+2 +3'), 0, 1), false, 'two adders never merge');
assert.equal(R.numeric(ab), true);
assert.equal(R.numberTotal(ab), null, 'no fixed total while an adder is on the board');
assert.deepEqual(R.partners(R.parse('8 +2/16 4'), 3), [1], 'an adder is a possible partner');
assert.ok(has('3 6/. 4', 'stuck') && !has('3 6/+2 4', 'stuck'), 'an adder neighbour is a partner');
assert.ok(has('3 3 3/8 4 .', 'odd-group') && !has('3 3 3/8 +2 .', 'odd-group'), 'an adder can absorb the odd one');
assert.ok(has('3 3 12/6 6 .', 'subtotal') && !has('3 3 12/6 6 +3', 'subtotal'), 'groups of 3s and 6s fill up 12s');
assert.ok(!has('2 6 8/2 . .', 'subtotal'), 'a group holding a number that doubles past v is not checked');
assert.ok(has('4 16 4/. 8 .', 'half') && !has('4 16 4/+2 8 .', 'half'), 'no half rule while an adder is on the board');

// Random play: every merge doubles the number involved (or multiplies it by the multiplier,
// or adds the adder), removes exactly one tile, empties its source for good, and never
// touches an empty or blocked cell; the number total only changes when a wildcard is used.
// Reverse-built solutions replay to one tile.
const numberSum = (b) => b.cells.reduce((s, c) => s + (c && c.type === 'num' ? c.value : 0), 0);
const rng = Gen.makeRng(99), mixes = [[], [2], [4], [2, 4], [2, 2], [R.add(2)], [R.add(3)], [2, R.add(3)], [R.add(1)], [R.add(4), R.add(5)]];
let mulMerges = 0, x4Merges = 0, addMerges = 0;
for (let n = 0; n < 640; n++) {
    const rows = 2 + Math.floor(rng() * 2), wilds = mixes[n % mixes.length];
    const built = Gen.reverseBuild(rng, rows, 3, 3 + Math.floor(rng() * 4) + Gen.lift(wilds), ['even', 'mixed', 'deep'][n % 3], wilds);
    if (!built) continue;
    const tokens = (cells) => cells.map((w) => R.token(typeof w === 'number' ? R.mul(w) : w)).sort();
    assert.deepEqual(tokens(built.board.cells.filter(R.isWildcard)), tokens(wilds), 'the requested wildcards');
    let replay = built.board;
    for (const m of built.solution) replay = R.applyMerge(replay, m);
    assert.equal(R.status(replay), 'won', 'the construction is a solution');
    let b = built.board;
    const emptied = new Set();
    while (R.status(b) === 'playing') {
        const moves = R.legalMoves(b);
        for (const m of moves) {
            assert.ok(R.isTile(b.cells[m.from]) && R.isTile(b.cells[m.to]));
            assert.ok(!emptied.has(m.from) && !emptied.has(m.to));
            assert.ok(b.cells[m.from].type === 'num' || b.cells[m.to].type === 'num', 'two wildcards never merge');
        }
        const m = moves[Math.floor(rng() * moves.length)], next = R.applyMerge(b, m);
        const src = b.cells[m.from], dst = b.cells[m.to], number = src.type === 'num' ? src.value : dst.value;
        const wild = R.isWildcard(src) ? src : R.isWildcard(dst) ? dst : null;
        const made = !wild ? 2 * number : wild.type === 'mul' ? wild.factor * number : number + wild.amount;
        assert.equal(next.cells[m.to].value, made);
        if (wild && wild.type === 'mul') mulMerges++;
        if (wild && wild.factor === 4) x4Merges++;
        if (wild && wild.type === 'add') addMerges++;
        assert.equal(numberSum(next), numberSum(b) - (wild ? number : 2 * number) + made);
        assert.equal(R.tileCount(next), R.tileCount(b) - 1);
        assert.equal(next.cells[m.from], R.EMPTY);
        emptied.add(m.from);
        for (const i of emptied) assert.equal(next.cells[i], R.EMPTY);
        b = next;
    }
}
assert.ok(mulMerges > 100 && x4Merges > 50, `multiplier merges were played (${mulMerges}, ${x4Merges} with ×4)`);
assert.ok(addMerges > 100, `adder merges were played (${addMerges})`);

// Crafted contradictions, each with the evidence the hints explain.
const expect = (text, id, check) => {
    const found = R.contradictions(R.parse(text)).find((c) => c.id === id);
    assert.ok(found, `${id} on ${text}`);
    if (check) check(found);
};
expect('2 4/. 4', 'stuck', (c) => assert.deepEqual(c.cells, [0]));
expect('4 1 4/. 2 .', 'stuck');
expect('2 . 2/. 2 .', 'stuck');
expect('2 2 2/8 4 .', 'odd-group', (c) => assert.equal(c.cells.length, 3));
expect('4 2 4/8 4 8', 'rivals', (c) => assert.equal(c.partner, 1));
expect('4 x2 4/8 16 8', 'rivals', (c) => assert.equal(c.partner, 1));
expect('2 2 . 4 4', 'split');
expect('2 2 8/4 4 .', 'subtotal', (c) => { assert.equal(c.below, 8); assert.equal(c.sum, 12); });
expect('4 16 4/. 8 .', 'half', (c) => assert.deepEqual(c.cells, [1]));
expect('3 +2/4 5', 'odd-parts', (c) => { assert.equal(c.parts, 3); assert.equal(c.adders, 1); assert.equal(c.cells.length, 2); });
expect('3 x2/6 4', 'odd-parts', (c) => assert.deepEqual(c.cells, [3]));
assert.ok(!has('3 +2/4 8', 'odd-parts') && !has('3 6/+2 x2', 'odd-parts'), 'one adder joins two odd parts; a multiplier joins none');
expect('5 +2/4 8', 'adder-sum', (c) => { assert.deepEqual(c.cells, [0]); assert.equal(c.sum, 5); assert.equal(c.amount, 2); assert.equal(c.value, 7); });
assert.ok(!has('5 +3/8 2', 'adder-sum'), '5 and +3 make 8');
assert.ok(!has('1 1/+1 3', 'adder-sum'), 'either odd part may be the one the adder takes');
assert.ok(!has('5 +2/4 x2', 'adder-sum') && !has('5 +2/+3 4', 'adder-sum'), 'only with one adder and no multiplier');
expect('2 x2 8', 'budget', (c) => { assert.equal(c.total, 10); assert.equal(c.added, 0); assert.deepEqual(c.factors, [2]); assert.deepEqual(c.parts, [1]); });
expect('7 +2/x2 4', 'budget', (c) => { assert.equal(c.total, 11); assert.equal(c.added, 2); assert.deepEqual(c.parts, [1, 7]); });
expect('4 x4 2', 'budget');
assert.ok(!has('4 4 x2', 'budget') && !has('4 8 x2', 'budget') && !has('2 x4 2/4 . .', 'budget'), 'the multiplier fills the gap to a power of two');
assert.ok(!has('2 x2 6', 'budget') && !has('5 +3/+2 4', 'budget'), 'only with exactly one adder per odd part but one');
assert.equal(R.findContradiction(R.parse('4 4/8 16')), null);

// Every contradiction is sound: brute force agrees the board is unsolvable.
function bruteSolvable(b) {
    if (R.tileCount(b) === 1) return true;
    return R.legalMoves(b).some((m) => bruteSolvable(R.applyMerge(b, m)));
}
let checked = 0, checkedMul = 0, checkedAdd = 0, checkedOdd = 0, budgetMul = 0, budgetAdd = 0;
const checkedById = {};
const powers = [1, 1, 1, 2, 2, 2, 4, 4, 8, 16], mixed = [1, 1, 2, 2, 3, 3, 4, 5, 6, 6, 8, 12];
const wildcards = [R.mul(2), R.mul(4), R.add(1), R.add(2), R.add(3), R.add(4), R.add(5)];
for (let n = 0; n < 12000; n++) {
    const rows = 2 + Math.floor(rng() * 2), cols = 2 + Math.floor(rng() * 2), wildRate = n % 2 ? 0.15 : 0;
    const values = n % 3 ? powers : mixed, cells = [];
    for (let i = 0; i < rows * cols; i++) {
        const r = rng();
        cells.push(r < 0.2 ? R.EMPTY : r < 0.2 + wildRate ? wildcards[Math.floor(rng() * wildcards.length)] : R.num(values[Math.floor(rng() * values.length)]));
    }
    if (!cells.some((c) => c !== R.EMPTY)) continue;
    const b = R.createBoard(rows, cols, cells);
    if (R.tileCount(b) > 7) continue;
    for (const c of R.contradictions(b)) {
        assert.equal(bruteSolvable(b), false, `${c.id} claimed on solvable ${R.serialize(b)}`);
        checked++;
        checkedById[c.id] = (checkedById[c.id] || 0) + 1;
        if (c.id === 'budget' && c.factors.length) budgetMul++;
        if (c.id === 'budget' && c.added) budgetAdd++;
        if (b.cells.some((x) => x && x.type === 'mul')) checkedMul++;
        if (b.cells.some((x) => x && x.type === 'add')) checkedAdd++;
        if (b.cells.some((x) => x && x.type === 'num' && !Rules.isPowerOfTwo(x.value))) checkedOdd++;
    }
}
assert.ok(checked > 1000, `contradictions were exercised (${checked})`);
assert.ok(checkedMul > 500, `contradictions were exercised with ×2 and ×4 tiles (${checkedMul})`);
assert.ok(checkedAdd > 500, `contradictions were exercised with adders (${checkedAdd})`);
assert.ok(checkedOdd > 500, `contradictions were exercised with numbers other than powers of two (${checkedOdd})`);
for (const id of R.conditionIds) assert.ok(checkedById[id] > 20, `${id} was cross-checked (${JSON.stringify(checkedById)})`);
assert.ok(budgetMul > 20 && budgetAdd > 20, `budget was cross-checked with multipliers (${budgetMul}) and adders (${budgetAdd})`);

// Extensibility: a test-only tile type plugs into the same validation. Number-specific
// conditions switch off once other tile types are present; connectivity still applies.
const STAR = Object.freeze({ type: 'star' });
const X = Rules.createRules({
    tileTypes: { star: { tile: true, token: () => '*', parse: (s) => (s === '*' ? STAR : undefined) } },
    merges: { 'num>star': (src) => src, 'star>num': (src, dst) => dst },
});
const xb = X.parse('* 2 4/. . 8');
assert.equal(X.serialize(xb), '* 2 4/. . 8');
assert.equal(X.canMerge(xb, 0, 1), true);
assert.equal(X.canMerge(xb, 1, 2), false);
assert.equal(X.serialize(X.applyMerge(xb, { from: 1, to: 0 })), '2 . 4/. . 8');
assert.equal(X.numbersOnly(xb), false);
assert.equal(X.numberTotal(xb), null);
assert.equal(X.contradictions(xb).some((c) => c.id === 'stuck'), false, 'number-specific rules are skipped');
assert.equal(X.findContradiction(X.parse('* . 2')).id, 'split');
assert.throws(() => R.parse('*'), SyntaxError, 'the default rules do not know test-only tiles');

console.log(`sumbreak rules: ok (${checked} contradiction claims cross-checked, ${checkedMul} with multipliers, ${checkedAdd} with adders, ${checkedOdd} with other numbers, ${checkedById['odd-parts']} odd-parts, ${checkedById['adder-sum']} adder-sum, ${checkedById.budget} budget (${budgetMul} with multipliers, ${budgetAdd} with adders); ${mulMerges} random multiplier merges, ${x4Merges} with ×4; ${addMerges} adder merges)`);
