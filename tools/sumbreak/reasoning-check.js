/** node tools/sumbreak/reasoning-check.js — human techniques are sound under the exact rules,
 * hints never hide alternatives, and search is always labelled as search. */
'use strict';
const assert = require('node:assert/strict');
const Rules = require('../../js/games/sumbreak/rules.js');
const Solver = require('../../js/games/sumbreak/solver.js');
const Reasoning = require('../../js/games/sumbreak/reasoning.js');
const Gen = require('../../js/generators/sumbreak.js');
const R = Rules.DEFAULT;

const same = (a, b) => Rules.sameMove(a, b);
const winsOf = (a) => a.moves.filter((m) => m.outcome === 'win');
const rankOf = (s) => s.level * 1000 + (s.verifiedBySearch ? 100 : 0) + s.cost;
function replay(board, moves) {
    let b = board;
    for (const m of moves) { assert.ok(R.canMerge(b, m.from, m.to), 'chain move is legal'); b = R.applyMerge(b, m); }
    return b;
}

// Crafted positions with a known easiest step.
{
    const s = Reasoning.nextStep(R, R.parse('2 2'));
    assert.equal(s.technique, 'final');
    assert.equal(s.alternatives.length, 2, 'both final directions are offered');
}
{
    const s = Reasoning.nextStep(R, R.parse('2 2 4'));
    assert.equal(s.technique, 'lone');
    assert.deepEqual([s.move.from, s.move.to], [0, 1]);
    assert.equal(s.level, 1);
}
{
    const s = Reasoning.nextStep(R, R.parse('2 2/4 8'));
    assert.equal(s.technique, 'only-pair');
    assert.deepEqual([s.move.from, s.move.to], [1, 0]);
    assert.equal(s.direction, 'refuted');
    assert.equal(s.refuted[0].reason.id, 'dead-end');
}
{
    const s = Reasoning.nextStep(R, R.parse('2 . 2'));
    assert.equal(s.technique, 'dead-end');
    assert.equal(s.reason.id, 'dead-end');
}
{
    const s = Reasoning.nextStep(R, R.parse('2 2 1'));
    assert.equal(s.technique, 'unsolvable');
    assert.equal(s.reason.id, 'stuck');
    assert.equal(s.verifiedBySearch, false, 'the reason is a deduction, not a search result');
}
assert.equal(Reasoning.nextStep(R, R.parse('. 8')).technique, 'won');
assert.equal(Reasoning.explainDead(R, R.parse('4 4/8 16')), null);
assert.equal(Reasoning.refute(Reasoning.context(R), R.parse('2 2 4'), { from: 1, to: 0 }, 1).reason.id, 'dead-end');
// ×2 tiles. The 8's only partner is the ×2, yet merging them loses: the 4 has to use the ×2
// first, leaving an 8 beside the 8. So the 8 is not forced, but the 4 is: nothing else can
// turn the ×2 into a 4.
assert.deepEqual(Reasoning.forcedPairs(R, R.parse('8 x2 4')).map((p) => [p.technique, p.a, p.b]), [['forced-wild', 2, 1]]);
assert.deepEqual(Reasoning.forcedPairs(R, R.parse('8 x2 4'), true), []);
{
    const s = Reasoning.nextStep(R, R.parse('8 x2 4'));
    assert.equal(s.technique, 'eliminate');
    assert.deepEqual([s.move.from, s.move.to], [2, 1]);
}
{
    const s = Reasoning.nextStep(R, R.parse('16 x2'));
    assert.equal(s.technique, 'final');
    assert.equal(s.alternatives.length, 2, 'a ×2 finishes in either direction');
}
assert.equal(Reasoning.nextStep(R, R.parse('x2 x2')).technique, 'dead-end', 'two ×2 tiles alone are stuck');
assert.equal(Reasoning.mergeSize(R.parse('8 x2'), { from: 1, to: 0 }), 8, 'a ×2 merge is as big as its number');
assert.equal(Reasoning.mergeSize(R.parse('8 x2'), { from: 0, to: 1 }), 8);
// Adders likewise: the 4 has to use the +2 first to make a 6 beside the 6.
assert.deepEqual(Reasoning.forcedPairs(R, R.parse('6 +2 4')).map((p) => [p.technique, p.a, p.b]), [['forced-wild', 2, 1]]);
{
    const s = Reasoning.nextStep(R, R.parse('6 +2 4'));
    assert.equal(s.technique, 'eliminate');
    assert.deepEqual([s.move.from, s.move.to], [2, 1]);
}
assert.equal(Reasoning.mergeSize(R.parse('5 +3'), { from: 1, to: 0 }), 5, 'an adder merge is as big as its number');
// A wildcard as the only partner is forced once nothing else can fill it: the 5 beside the +2
// would make 7, so the 3 must take the +2, toward it (a 5 at the edge would touch nothing).
{
    const pairs = Reasoning.forcedPairs(R, R.parse('3 +2 5'));
    assert.deepEqual(pairs.map((p) => [p.technique, p.a, p.b]), [['forced-wild', 0, 1]]);
    assert.deepEqual(Reasoning.forcedPairs(R, R.parse('3 +2 5'), true), [], 'not at a glance');
    const s = Reasoning.candidates(R, R.parse('3 +2 5')).find((c) => c.technique === 'forced-wild');
    assert.deepEqual([s.move.from, s.move.to, s.level], [0, 1, 2]);
}
// A smaller neighbour that can never grow into the value drops out: the 4 beside the left 5
// only doubles or takes the +2 (6, 8, 10, …), so the 5s must merge, toward the 4.
{
    const board = R.parse('+2 4 5 5/. 4 . .');
    assert.ok(Reasoning.forcedPairs(R, board).some((p) => p.technique === 'forced-reach' && p.a === 2 && p.b === 3));
    const s = Reasoning.candidates(R, board).find((c) => c.technique === 'forced-reach');
    assert.deepEqual([s.move.from, s.move.to, s.level], [3, 2, 3]);
}
// LinkedIn's Sumbreak of 6 Dec 2026: after the first merge the 3 touches only a +2 that
// nothing else can fill. Reasoning alone solves it.
{
    const path = Reasoning.humanPath(R, R.parse('. 1 3 ./1 1 +2 5/1 +2 6 +2/. 50 +2 24'), { stopAtSearch: true });
    assert.equal(path.complete, true, 'reasoning solves the LinkedIn board');
    assert.equal(path.steps[1].technique, 'forced-wild');
    assert.deepEqual([path.steps[1].move.from, path.steps[1].move.to], [2, 6]);
}

// Every reachable state of generated boards: every candidate step on a solvable board wins,
// every refuted merge loses, explainDead never fires on a solvable board, and nextStep only
// recommends winning merges with all equivalent alternatives listed.
// A third of the 3×3 boards carry wildcard tiles; the last is a 3×4 board.
const rng = Gen.makeRng(4242), styles = Object.keys(Gen.STYLES), exps = Gen.EXPONENTS[9];
const techniques = {}, reasons = {}, mixes = [[2], [R.add(2)], [4], [2, R.add(3)], [R.add(3)], [4, 2]];
let states = 0, unsolvableStates = 0, unexplained = 0, mulStates = 0, addStates = 0;
for (let n = 0; n < 19; n++) {
    const cols = n === 18 ? 4 : 3, muls = n % 3 === 2 ? mixes[(n - 2) / 3] : [];
    let built = null;
    for (let tries = 0; !built && tries < 20; tries++) {
        built = Gen.reverseBuild(rng, 3, cols, (cols === 4 ? 6 : exps[n % exps.length]) + Gen.lift(muls), styles[n % styles.length], muls);
    }
    if (!built) continue;
    const solver = Solver.createSolver(R);
    const seen = new Set();
    const stack = [built.board];
    while (stack.length) {
        const b = stack.pop(), k = R.key(b);
        if (seen.has(k)) continue;
        seen.add(k);
        if (R.tileCount(b) < 2) continue;
        states++;
        if (b.cells.some((c) => c && c.type === 'mul')) mulStates++;
        if (b.cells.some((c) => c && c.type === 'add')) addStates++;
        const exact = solver.analyze(b);
        const outcome = (m) => { const hit = exact.moves.find((x) => same(x, m)); return hit ? hit.outcome : 'lose'; };
        const dead = Reasoning.explainDead(R, b);
        if (exact.status === 'solvable') {
            assert.equal(dead, null, 'explainDead on solvable ' + R.serialize(b));
            for (const p of Reasoning.forcedPairs(R, b)) {
                assert.ok([{ from: p.a, to: p.b }, { from: p.b, to: p.a }].some((m) => outcome(m) === 'win'), `${p.technique} pair on ${R.serialize(b)}`);
            }
            const valid = Reasoning.candidates(R, b).filter((s) => !s.verifiedBySearch || s.alternatives.every((m) => outcome(m) === 'win'));
            for (const step of valid) {
                assert.equal(outcome(step.move), 'win', `${step.technique} on ${R.serialize(b)}`);
                for (const r of step.refuted || []) assert.equal(outcome(r.move), 'lose', `refuted by ${r.reason.id} on ${R.serialize(b)}`);
                for (const alt of step.alternatives || []) assert.equal(outcome(alt), 'win');
                if (step.technique === 'trial') assert.equal(R.status(replay(b, step.chain)), 'won', 'trial chain wins');
            }
            const step = Reasoning.nextStep(R, b, { solver });
            // The easiest valid candidate; trials only count when nothing below level 5 holds.
            const easy = valid.filter((s) => s.level < 5);
            const expected = (easy.length ? easy : valid).sort((x, y) => rankOf(x) - rankOf(y))[0];
            if (R.tileCount(b) === 2) assert.equal(step.technique, 'final');
            else if (expected) assert.deepEqual([step.technique, step.move], [expected.technique, expected.move], 'nextStep picks the easiest valid step on ' + R.serialize(b));
            else assert.equal(step.technique, 'search');
            techniques[step.technique] = (techniques[step.technique] || 0) + 1;
            for (const r of step.refuted || []) reasons[r.reason.id] = (reasons[r.reason.id] || 0) + 1;
            assert.equal(step.validated, true);
            assert.equal(outcome(step.move), 'win', `nextStep ${step.technique} on ${R.serialize(b)}`);
            const wins = winsOf(exact);
            if (step.technique === 'search') {
                assert.equal(step.level, Reasoning.SEARCH);
                assert.equal(step.verifiedBySearch, true);
                assert.equal(step.alternatives.length, wins.length, 'search lists every winning merge');
            } else {
                assert.ok(step.level <= 5);
            }
            if (step.technique === 'free') {
                assert.equal(step.verifiedBySearch, true);
                assert.equal(step.alternatives.length, wins.length, 'a free choice lists every winning merge');
            }
            if (step.technique === 'eliminate') assert.equal(wins.length, 1, 'elimination leaves exactly one winning merge');
            if (step.technique === 'only-pair') assert.ok(wins.every((m) => [m.from, m.to].sort().join() === step.pair.slice().sort().join()));
        } else {
            unsolvableStates++;
            const step = Reasoning.nextStep(R, b, { solver });
            assert.ok(['unsolvable', 'dead-end'].includes(step.technique));
            assert.equal(step.move, undefined, 'no merge is recommended on a lost board');
            if (step.technique === 'unsolvable' && !step.reason) { unexplained++; assert.equal(step.verifiedBySearch, true); assert.equal(step.level, Reasoning.SEARCH); }
        }
        for (const m of R.legalMoves(b)) stack.push(R.applyMerge(b, m));
    }
}
assert.ok(states > 2000, `states checked (${states})`);
assert.ok(mulStates > 300, `states with a multiplier checked (${mulStates})`);
assert.ok(addStates > 100, `states with an adder checked (${addStates})`);
for (const id of ['final', 'lone', 'only-pair', 'forced-pair', 'trial', 'search']) assert.ok(techniques[id] > 0, `technique ${id} exercised`);
for (const id of ['dead-end', 'stuck']) assert.ok(reasons[id] > 0, `reason ${id} exercised`);

// Forced pairs past a glance against exact search: a few random merges into built boards with
// one to four wildcards, and at every solvable position each such pair merges now in some
// direction and still wins.
const deepPairs = { 'forced-wild': 0, 'forced-reach': 0 };
{
    const rng2 = Gen.makeRng(77), W = [R.mul(2), R.mul(4), R.add(2), R.add(3)];
    for (let n = 0; n < 2500; n++) {
        const [rows, cols] = [[3, 3], [3, 4], [4, 3], [4, 4]][n % 4];
        const wilds = Array.from({ length: 1 + Math.floor(rng2() * 4) }, () => W[Math.floor(rng2() * W.length)]);
        const odd = wilds.some((w) => w.type === 'add') ? [1, 3, 5, 7][Math.floor(rng2() * 4)] : 1;
        const exponent = { 9: 5, 12: 6, 16: 7 }[rows * cols] + Gen.lift(wilds) - Math.floor(Math.log2(odd));
        const built = Gen.reverseBuild(rng2, rows, cols, exponent, styles[n % styles.length], wilds, odd);
        if (!built) continue;
        let b = built.board;
        for (let k = Math.floor(rng2() * 6); k > 0 && R.legalMoves(b).length; k--) {
            const moves = R.legalMoves(b);
            b = R.applyMerge(b, moves[Math.floor(rng2() * moves.length)]);
        }
        const pairs = Reasoning.forcedPairs(R, b).filter((p) => p.technique in deepPairs);
        if (!pairs.length) continue;
        const solver = Solver.createSolver(R, { maxStates: 300000 });
        if (solver.isSolvable(b) !== true) continue;
        for (const p of pairs) {
            deepPairs[p.technique]++;
            const dirs = [{ from: p.a, to: p.b }, { from: p.b, to: p.a }].filter((m) => R.canMerge(b, m.from, m.to));
            assert.ok(dirs.some((m) => solver.classify(b, m) === 'win'), `${p.technique} pair ${p.a}–${p.b} on ${R.serialize(b)}`);
        }
    }
    assert.ok(deepPairs['forced-wild'] > 30 && deepPairs['forced-reach'] > 30, `deep forced pairs checked (${JSON.stringify(deepPairs)})`);
}

// Lower level caps never invent deductions: they fall back to search (or easier steps).
{
    let built = null;
    for (let seed = 5; !built; seed++) built = Gen.reverseBuild(Gen.makeRng(seed), 3, 3, 6, 'deep');
    const capped = Reasoning.humanPath(R, built.board, { maxLevel: 2 });
    assert.ok(capped.steps.every((s) => s.level <= 2 || s.level === Reasoning.SEARCH));
}

// Trial merges recomputed from the definition: smallest first (the number a wildcard changes
// counts for a wildcard merge; board order among equals), skipping results with a dead end or a
// level <= 2 contradiction, undoing when stuck, remembering failed positions.
function trialReference(board) {
    const failed = new Set();
    let merges = 0;
    const size = (b, m) => (R.isWildcard(b.cells[m.from]) ? b.cells[m.to].value : b.cells[m.from].value);
    const solve = (b) => {
        if (R.tileCount(b) === 1) return true;
        if (failed.has(R.key(b))) return false;
        const options = R.legalMoves(b).map((m, i) => ({ i, value: size(b, m), next: R.applyMerge(b, m) }))
            .filter((o) => { const d = Reasoning.explainDead(R, o.next); return !d || d.level > 2; })
            .sort((x, y) => x.value - y.value || x.i - y.i);
        for (const o of options) { merges++; if (solve(o.next)) return true; }
        failed.add(R.key(b));
        return false;
    };
    solve(board);
    return merges;
}

// First-try chance recomputed from the definition: the first obvious pair (the only pair
// that can merge; else, on boards of numbers and wildcards, a number whose one possible
// partner, an equal number or a smaller one or a wildcard, is an equal number) merges, a lone
// tile into its partner and otherwise in a direction not visibly lost; with no obvious pair,
// any merge not visibly lost, all equally likely. No undo.
function firstTryReference(board) {
    const memo = new Map();
    const lost = (b) => { const d = Reasoning.explainDead(R, b); return !!d && d.level <= 2; };
    const fine = (b, moves) => { const ok = moves.filter((m) => !lost(R.applyMerge(b, m))); return ok.length ? ok : moves; };
    const both = (b, x, y) => [{ from: x, to: y }, { from: y, to: x }].filter((m) => R.canMerge(b, m.from, m.to));
    function obvious(b) {
        const legal = R.legalMoves(b), pairs = new Set(legal.map((m) => Math.min(m.from, m.to) + ':' + Math.max(m.from, m.to)));
        if (pairs.size === 1) { const [x, y] = [...pairs][0].split(':').map(Number); return fine(b, both(b, x, y)); }
        if (!b.cells.every((c) => !R.isTile(c) || c.type === 'num' || R.isWildcard(c))) return null;
        for (let x = 0; x < b.cells.length; x++) {
            const c = b.cells[x];
            if (!c || c.type !== 'num') continue;
            const near = R.neighbors(b, x).filter((j) => R.isTile(b.cells[j]));
            const partners = near.filter((j) => R.isWildcard(b.cells[j]) || b.cells[j].value <= c.value);
            if (partners.length !== 1 || b.cells[partners[0]].type !== 'num' || b.cells[partners[0]].value !== c.value) continue;
            return near.length === 1 ? [{ from: x, to: partners[0] }] : fine(b, both(b, x, partners[0]));
        }
        return null;
    }
    function chance(b) {
        const n = R.tileCount(b);
        if (n === 1) return 1;
        const k = R.key(b);
        if (memo.has(k)) return memo.get(k);
        const moves = obvious(b) || fine(b, R.legalMoves(b));
        const p = moves.length ? moves.reduce((s, m) => s + chance(R.applyMerge(b, m)), 0) / moves.length : 0;
        memo.set(k, p);
        return p;
    }
    return chance(board);
}

// Human path: the replayable easiest-step walk. Trial merges: as defined, at least the
// minimum on a solvable board, reproducible, capped, and finite on lost boards.
let backtracked = 0, guessed = 0, overBudget = 0;
for (let n = 0; n < 40; n++) {
    const wilds = n % 3 === 0 ? [[2, 4, R.add(2), R.add(3)][(n / 3) % 4]] : [];
    const built = Gen.reverseBuild(rng, 3, 3, exps[n % exps.length] + Gen.lift(wilds), styles[(n + 1) % styles.length], wilds);
    if (!built) continue;
    const path = Reasoning.humanPath(R, built.board);
    assert.equal(path.complete, true);
    assert.equal(R.status(replay(built.board, path.steps.map((s) => s.move))), 'won');
    assert.equal(path.steps.length, R.tileCount(built.board) - 1);
    assert.equal(path.maxLevel, Math.max(...path.steps.map((s) => s.level)));
    assert.equal(path.searchSteps, path.steps.filter((s) => s.level === Reasoning.SEARCH).length);
    const stopped = Reasoning.humanPath(R, built.board, { stopAtSearch: true });
    assert.equal(stopped.complete, path.searchSteps === 0);
    const merges = Reasoning.trialMerges(R, built.board);
    assert.equal(merges, trialReference(built.board), 'trial merges follow the definition on ' + R.serialize(built.board));
    assert.ok(merges >= R.tileCount(built.board) - 1);
    if (merges > R.tileCount(built.board) - 1) backtracked++;
    assert.equal(Reasoning.trialMerges(R, built.board), merges, 'reproducible');
    assert.equal(Reasoning.trialMerges(R, built.board, 3), Math.min(3, merges), 'capped');
    const chance = Reasoning.firstTryWin(R, built.board);
    assert.ok(Math.abs(chance - firstTryReference(built.board)) < 1e-12, 'first-try chance follows the definition on ' + R.serialize(built.board));
    assert.equal(Reasoning.firstTryWin(R, built.board, Solver.createSolver(R, { maxStates: 20 })), chance, 'a solver only prunes');
    const capped = Reasoning.firstTryWin(R, built.board, Solver.createSolver(R), 5);
    assert.ok(Number.isNaN(capped) || capped === chance, 'a state budget gives the chance or NaN');
    if (Number.isNaN(capped)) overBudget++;
    assert.equal(Reasoning.firstTryWin(R, built.board, Solver.createSolver(R), 1e9), chance, 'a large state budget changes nothing');
    if (chance < 1) guessed++;
}
assert.ok(overBudget > 0, 'a small state budget gives up on some boards');
assert.ok(backtracked > 0, 'some boards need undoing');
assert.ok(guessed > 0, 'some boards can be lost on the first try');
assert.equal(Reasoning.firstTryWin(R, R.parse('2 2')), 1);
assert.equal(Reasoning.firstTryWin(R, R.parse('4 2 2')), 1, 'the only pair merges the way that is not visibly lost');
assert.equal(Reasoning.firstTryWin(R, R.parse('2 2 1')), 0);
assert.equal(Reasoning.firstTryWin(R, R.parse('x2 2 2')), 1, 'the lone 2 merges into its partner first');
assert.equal(Reasoning.firstTryWin(R, R.parse('2 2/2 2')), 1, 'every first merge leaves a winnable pair');
assert.equal(Reasoning.humanPath(R, R.parse('2 2 1')).complete, false);
assert.equal(Reasoning.humanPath(R, R.parse('2 2 1')).steps.length, 0);
assert.equal(Reasoning.trialMerges(R, R.parse('2 2')), 1);
assert.equal(Reasoning.trialMerges(R, R.parse('4 2 2')), 2, 'the 2s merge toward the 4, then the 4s');
assert.equal(Reasoning.trialMerges(R, R.parse('2 2 1')), 0, 'every merge is visibly lost');
assert.equal(Reasoning.visiblyLost(R, R.parse('2 2 1')), true);
assert.equal(Reasoning.visiblyLost(R, R.parse('2 . 2')), true, 'nothing can merge');
assert.equal(Reasoning.visiblyLost(R, R.parse('2 2 . 4 4')), false, 'a split needs a closer look (level 3)');
assert.equal(Reasoning.visiblyLost(R, R.parse('8')), false);

// Other tile types: number-specific techniques stay silent, every hint still wins, and
// anything not explained by generic techniques is labelled search.
const STAR = Object.freeze({ type: 'star' });
const X = Rules.createRules({
    tileTypes: { star: { tile: true, token: () => '*', parse: (t) => (t === '*' ? STAR : undefined) } },
    merges: { 'num>star': (src) => src, 'star>num': (src, dst) => dst },
});
const generic = new Set(['final', 'only-pair', 'eliminate', 'free', 'trial', 'search']);
let starSteps = 0;
for (const text of ['2 * 2/4 4 8', '* 1 1/2 * 4', '4 4 */8 * 16', '1 1 */2 4 *', '* 2 2/* 4 8']) {
    const board = X.parse(text);
    const solver = Solver.createSolver(X);
    let b = board;
    while (X.status(b) === 'playing') {
        const exact = solver.analyze(b);
        const step = Reasoning.nextStep(X, b, { solver });
        if (exact.status !== 'solvable') { assert.ok(['unsolvable', 'unknown'].includes(step.technique)); break; }
        if (!X.numbersOnly(b)) assert.ok(generic.has(step.technique), `${step.technique} with special tiles on ${X.serialize(b)}`);
        assert.equal(exact.moves.find((m) => same(m, step.move)).outcome, 'win');
        starSteps++;
        b = X.applyMerge(b, step.move);
    }
}
assert.ok(starSteps > 5, `special-tile steps exercised (${starSteps})`);

console.log(`sumbreak reasoning: ok (${states} states, ${mulStates} with a multiplier, ${addStates} with an adder, ${unsolvableStates} lost, ${unexplained} lost without a deduction; ` +
    `next steps ${JSON.stringify(techniques)}; refutations ${JSON.stringify(reasons)}; deep forced pairs ${JSON.stringify(deepPairs)}; first-try reference on 40 boards, ${guessed} losable)`);
