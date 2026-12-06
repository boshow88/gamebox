/** node tools/sumbreak/generator-check.js — reproducible, verified, correctly tiered puzzles. */
'use strict';
const assert = require('node:assert/strict');
const Rules = require('../../js/games/sumbreak/rules.js');
const Solver = require('../../js/games/sumbreak/solver.js');
const Reasoning = require('../../js/games/sumbreak/reasoning.js');
const Gen = require('../../js/generators/sumbreak.js');
const R = Rules.DEFAULT;

function replay(board, moves) {
    let b = board;
    for (const m of moves) { assert.ok(R.canMerge(b, m.from, m.to), 'solution move is legal'); b = R.applyMerge(b, m); }
    return b;
}
const shapeOf = (board) => `${board.rows}×${board.cols}`;
const wildCount = (board) => board.cells.filter(R.isWildcard).length;
const wildsOf = (board) => board.cells.filter(R.isWildcard).map(R.token).sort();
const tokensOf = (wilds) => wilds.map((w) => R.token(typeof w === 'number' ? R.mul(w) : w)).sort();
const hasAdder = (board) => board.cells.some((c) => c && c.type === 'add');
const finalOf = (board, moves) => { const b = replay(board, moves); return b.cells[R.tiles(b)[0]].value; };
const mostWilds = (tier, cells) => Math.max(0, ...(Gen.WILD_COUNTS[tier][cells] || []).filter((m) => m[1] > 0).map((m) => m[0]));
const milestoneOf = (tier, cells) => (Gen.WILD_COUNTS[tier][cells] || []).find((m) => m[2] === 'milestone' && m[1] > 0);
const emptyLine = (board) => {
    const row = (r) => Array.from({ length: board.cols }, (_, c) => board.cells[r * board.cols + c]);
    const col = (c) => Array.from({ length: board.rows }, (_, r) => board.cells[r * board.cols + c]);
    return [...Array.from({ length: board.rows }, (_, r) => row(r)), ...Array.from({ length: board.cols }, (_, c) => col(c))]
        .some((line) => line.every((cell) => cell === R.EMPTY));
};
// Milestone builds: as many tiles as asked or at least MILESTONE.tiles[0], no row or column
// empty, exactly the adders asked for, no common factor, and a solution that merges down to
// the final tile in which a number fresh from an adder merge always meets an equal number
// before it meets another adder.
function checkMilestone(built, final, wilds, tiles, label) {
    const board = built.board;
    assert.ok(R.tileCount(board) >= Gen.MILESTONE.tiles[0] && R.tileCount(board) <= tiles, `${label}: ${R.tileCount(board)} tiles`);
    assert.equal(emptyLine(board), false, `${label}: no row or column starts empty`);
    assert.deepEqual(wildsOf(board), tokensOf(wilds), `${label}: the adders asked for`);
    assert.equal(Gen.commonFactor(board), 1, `${label}: no common factor`);
    let b = board;
    const fresh = new Set();
    for (const m of built.solution) {
        assert.ok(R.canMerge(b, m.from, m.to), `${label}: solution move is legal`);
        const adder = b.cells[m.from].type === 'add' || b.cells[m.to].type === 'add';
        if (adder) assert.ok(!fresh.has(m.from) && !fresh.has(m.to), `${label}: no adder ladder`);
        fresh.delete(m.from);
        fresh.delete(m.to);
        if (adder) fresh.add(m.to);
        b = R.applyMerge(b, m);
    }
    assert.equal(R.tileCount(b), 1, `${label}: the solution wins`);
    assert.equal(b.cells[R.tiles(b)[0]].value, final, `${label}: down to the final tile`);
}

// A puzzle text belongs to `tier`, recomputed without the generator's shortcuts: the board
// starts full in one of the tier's shapes (or, from a tier's milestone builds, with
// MILESTONE.tiles tiles, its adders and no row or column empty), with no more wildcards than
// the tier allows there, the waste (merges a smallest-first player makes and undoes) and the
// first-try chance are in range, and reasoning alone solves it.
function checkBoard(text, tier, label) {
    const board = R.parse(text);
    assert.ok(Gen.SHAPES[tier].some(([rows, cols]) => rows === board.rows && cols === board.cols), `${label}: ${shapeOf(board)} is a ${tier} shape`);
    if (R.tileCount(board) < board.rows * board.cols) {
        const milestone = milestoneOf(tier, board.rows * board.cols);
        assert.ok(milestone, `${label}: starts full`);
        assert.ok(R.tileCount(board) >= Gen.MILESTONE.tiles[0] && R.tileCount(board) <= Gen.MILESTONE.tiles[1], `${label}: ${R.tileCount(board)} tiles`);
        assert.ok(board.cells.filter(R.isWildcard).length === milestone[0] && board.cells.filter(R.isWildcard).every((c) => c.type === 'add'), `${label}: ${milestone[0]} adders`);
        assert.equal(emptyLine(board), false, `${label}: no row or column starts empty`);
    }
    const wilds = wildCount(board);
    assert.ok(wilds <= mostWilds(tier, board.rows * board.cols), `${label}: ${wilds} wildcards on ${shapeOf(board)}`);
    assert.ok(board.cells.every((c) => c === R.EMPTY || c.type === 'num' || Gen.WILDCARDS.some(([w]) => c === w)), `${label}: only numbers, ×2, ×4, +2 and +3 tiles`);
    if (!hasAdder(board)) {
        const values = board.cells.filter((c) => c.type === 'num').map((c) => c.value);
        assert.ok(values.every(Rules.isPowerOfTwo), `${label}: without adders every number is a power of two`);
        assert.equal(Math.min(...values), 1, `${label}: the smallest number is 1`);
    } else assert.equal(Gen.commonFactor(board), 1, `${label}: numbers and adders share no factor`);
    const range = Gen.DIFFICULTY[tier], minimum = R.tileCount(board) - 1;
    const waste = Reasoning.trialMerges(R, board, minimum + (range.max === Infinity ? range.min : range.max + 1)) - minimum;
    assert.ok(waste >= range.min && waste <= range.max, `${label}: waste ${waste} within ${tier}`);
    const path = Reasoning.humanPath(R, board, { stopAtSearch: true });
    assert.equal(path.complete, true, `${label}: solved by reasoning alone`);
    assert.equal(path.searchSteps, 0);
    let firstTry = null;
    if (range.firstTry) {
        firstTry = 100 * Reasoning.firstTryWin(R, board, Solver.createSolver(R));
        assert.ok(firstTry >= range.firstTry.min && firstTry <= range.firstTry.max, `${label}: first-try ${firstTry.toFixed(1)}% within ${tier}`);
    }
    return { board, waste, firstTry };
}

// Reverse operations are exact inverses of legal forward merges, on every shape and with
// every wildcard, and a build places exactly the wildcards asked for.
{
    const rng = Gen.makeRng(31), styles = Object.keys(Gen.STYLES);
    const mixes = [[], [2], [4], [2, 2], [2, 4], [4, 4], [R.add(2)], [R.add(3)], [R.add(3), 2], [R.add(2), R.add(3)]];
    let checked = 0, adders = 0;
    for (let n = 0; n < 200; n++) {
        const [rows, cols] = [[3, 3], [3, 4], [4, 3], [4, 4]][n % 4], wilds = mixes[n % mixes.length], odd = [1, 3, 5][n % 3];
        const exps = Gen.EXPONENTS[rows * cols];
        const built = Gen.reverseBuild(rng, rows, cols, exps[n % exps.length] + Gen.lift(wilds), styles[n % 3], wilds, odd);
        if (!built) continue;
        checked++;
        if (hasAdder(built.board)) adders++;
        assert.equal(R.tileCount(built.board), rows * cols);
        assert.deepEqual(wildsOf(built.board), tokensOf(wilds));
        assert.equal(R.status(replay(built.board, built.solution)), 'won');
        assert.equal(Rules.oddPart(finalOf(built.board, built.solution)), hasAdder(built.board) ? odd : 1, `the final tile is ${odd} times a power of two until normalizing`);
        if (hasAdder(built.board)) assert.equal(Gen.commonFactor(built.board), 1, `adder builds share no factor (${R.serialize(built.board)})`);
        const next = R.applyMerge(built.board, built.solution[0]);
        for (const op of Gen.REVERSE_OPS) {
            for (const o of op.options(next)) {
                assert.equal(R.key(R.applyMerge(o.prior, o.move)), R.key(next));
                const added = o.prior.cells.filter((c, i) => c !== next.cells[i] && R.isWildcard(c));
                assert.deepEqual(added, op.wild ? [op.wild] : [], `${op.id} adds its wildcard tile only when marked`);
            }
        }
    }
    assert.ok(checked > 120 && adders > 40, `reverse builds checked (${checked}, ${adders} with adders)`);
    assert.deepEqual(Gen.reverseBuild(Gen.makeRng(5), 3, 3, 6, 'mixed', 2), Gen.reverseBuild(Gen.makeRng(5), 3, 3, 6, 'mixed', [2, 2]), 'a count means that many ×2 tiles');
    const undo = (wild, text) => Gen.REVERSE_OPS.find((op) => op.wild === wild).options(R.parse(text)).map((o) => R.serialize(o.prior)).sort();
    assert.deepEqual(undo(R.mul(2), '. 8'), ['4 x2', 'x2 4'], 'a ×2 merge is undone in both directions');
    assert.deepEqual(undo(R.mul(4), '. 8'), ['2 x4', 'x4 2'], 'a ×4 merge is undone in both directions');
    assert.deepEqual(undo(R.mul(4), '. 2'), [], 'a ×4 needs a number of at least 4 to split');
    assert.deepEqual(undo(R.add(3), '. 8'), ['+3 5', '5 +3'], 'a +3 merge is undone in both directions');
    assert.deepEqual(undo(R.add(2), '. 3'), ['+2 1', '1 +2']);
    assert.deepEqual(undo(R.add(3), '. 3'), [], 'a +3 needs a number above 3 to split');
    assert.deepEqual(undo(R.add(3), '. 12'), ['+3 9', '9 +3']);
    const top = (Gen.ADD_REACH + 1) * 3;
    assert.deepEqual(undo(R.add(3), `. ${top}`), [`+3 ${top - 3}`, `${top - 3} +3`]);
    assert.deepEqual(undo(R.add(3), `. ${top + 1}`), [], `a +3 only meets numbers up to ${Gen.ADD_REACH} times what it adds`);
    assert.equal(Gen.commonFactor(R.parse('3 6/+3 12')), 3);
    assert.equal(Gen.commonFactor(R.parse('3 6/+2 x2')), 1);
    assert.equal(Gen.commonFactor(R.parse('4 x2/+2 8')), 2);
    for (let n = 0; n < 20; n++) {
        assert.equal(Gen.reverseBuild(Gen.makeRng(n), 3, 3, 4, styles[n % 3], [R.add(3)], 3), null, 'odd 3 with only +3 builds no servable board');
    }
}

// Milestone builds hold their shape over many draws, and a build that would leave a row or
// column empty is dropped rather than served.
{
    const rng = Gen.makeRng(41);
    let built = 0;
    for (let n = 0; n < 300; n++) {
        const final = [48, 56, 80, 64, 112, 160][n % 6], tiles = Gen.MILESTONE.tiles[0] + (n % 3);
        const wilds = [0, 1, 2].map(() => R.add(rng() < 0.5 ? 2 : 3));
        const b = Gen.milestoneBuild(rng, 4, 4, final, wilds, tiles);
        if (!b) continue;
        built++;
        checkMilestone(b, final, wilds, tiles, `milestone build ${n}`);
    }
    assert.ok(built > 100, `milestone builds checked (${built}/300)`);
    assert.equal(emptyLine(R.parse('1 1 . ./2 . . ./2 . . ./4 . . .')), true);
    assert.equal(emptyLine(R.parse('1 . . ./. 1 . ./. . 1 ./. . . 1')), false);
}

// Normalizing (dividing every number by the smallest) keeps the puzzle: the same merges,
// contradictions, solvability, waste and reasoning path.
{
    const rng = Gen.makeRng(57), styles = Object.keys(Gen.STYLES);
    const scale = (b, f) => R.withCells(b, b.cells.map((c) => (c && c.type === 'num' ? R.num(c.value * f) : c)));
    const outline = (b) => {
        const path = Reasoning.humanPath(R, b, { stopAtSearch: true });
        return {
            moves: R.legalMoves(b).map(Rules.moveKey), contradictions: R.contradictions(b).map((c) => c.id),
            solvable: Solver.createSolver(R).isSolvable(b), waste: Reasoning.trialMerges(R, b, 400),
            path: path.steps.map((s) => s.technique + ':' + Rules.moveKey(s.move)), complete: path.complete,
        };
    };
    let checked = 0;
    for (let n = 0; n < 40; n++) {
        const [rows, cols] = [[3, 3], [3, 4], [4, 3]][n % 3], muls = n % 2;
        const exps = Gen.EXPONENTS[rows * cols];
        const built = Gen.reverseBuild(rng, rows, cols, exps[n % exps.length] + muls, styles[n % 3], muls);
        if (!built) continue;
        checked++;
        const b = built.board, big = scale(b, 1 << (1 + (n % 3)));
        assert.equal(Math.min(...b.cells.filter((c) => c.type === 'num').map((c) => c.value)), 1, 'builds are normalized');
        assert.equal(R.key(Gen.normalize(big)), R.key(b), 'normalize undoes scaling');
        assert.deepEqual(outline(big), outline(b), `scaling keeps the puzzle (${R.serialize(b)})`);
    }
    assert.ok(checked > 30, `normalized builds checked (${checked})`);
    assert.equal(R.serialize(Gen.normalize(R.parse('8 x2/. 16'))), '1 x2/. 2');
    assert.equal(R.serialize(Gen.normalize(R.parse('4 +2/. 8'))), '4 +2/. 8', 'dividing would change what an adder adds');
}

// Generated puzzles: deterministic per seed, verified, and in the requested tier.
const SEEDS = { easy: 8, medium: 8, hard: 8 };
const timings = {}, wastes = {}, chances = {}, shapes = {}, wildCounts = {}, served = new Set(), twins = new Set(), holed = new Set();
let generated = 0, total = 0;
for (const tier of Gen.TIERS) {
    const boards = new Set();
    timings[tier] = []; wastes[tier] = []; chances[tier] = []; shapes[tier] = new Set(); wildCounts[tier] = new Set();
    for (let seed = 1; seed <= SEEDS[tier]; seed++) {
        const t0 = Date.now();
        const p = Gen.generate({ difficulty: tier, seed });
        timings[tier].push(Date.now() - t0);
        total++;
        assert.deepEqual(Gen.generate({ difficulty: tier, seed }), p, 'same seed, same puzzle');
        assert.equal(p.game, 'fuse');
        assert.equal(p.difficulty, tier);
        assert.equal(p.seed, seed);
        assert.equal(p.id, `fuse-${tier}-${seed.toString(36)}`);
        assert.ok(p.attempts >= 1 && p.attempts <= Gen.ATTEMPTS[tier]);
        const { board, waste, firstTry } = checkBoard(p.board, tier, `${tier}#${seed}`);
        assert.equal(p.rows, board.rows);
        assert.equal(p.cols, board.cols);
        assert.equal(R.status(replay(board, p.solution)), 'won', 'the stored solution replays');
        const finalOdd = Rules.oddPart(finalOf(board, p.solution));
        if (hasAdder(board)) assert.ok(Gen.ODD_PARTS.some(([o]) => o === finalOdd), `${tier}#${seed}: with an adder the final tile's odd part is from ODD_PARTS (${finalOdd})`);
        else assert.equal(finalOdd, 1, `${tier}#${seed}: without adders the final tile is a power of two`);
        assert.equal(p.metrics.wilds, wildCount(board));
        if (Gen.DIFFICULTY[tier].max !== Infinity) assert.equal(p.metrics.waste, waste);
        else assert.ok(waste >= p.metrics.waste, `${tier} waste is counted up to the threshold`);
        if (firstTry !== null) {
            assert.equal(p.metrics.firstTry, Math.round(firstTry * 10) / 10, 'the first-try chance does not depend on the solver budget');
            chances[tier].push(firstTry);
        } else assert.equal(p.metrics.firstTry, undefined);
        if (p.source === 'generated') generated++;
        boards.add(p.board);
        wastes[tier].push(Reasoning.trialMerges(R, board, 5000) - (R.tileCount(board) - 1));
        shapes[tier].add(shapeOf(board) + (wildCount(board) ? ' wild' : ''));
        wildCounts[tier].add(wildCount(board));
        const ws = wildsOf(board);
        for (const w of ws) served.add(w);
        if (ws.length === 2 && ws[0] === ws[1] && hasAdder(board)) twins.add(tier);
        if (R.tileCount(board) < board.rows * board.cols) {
            holed.add(tier);
            const tiles = R.tileCount(board);
            checkMilestone({ board, solution: p.solution }, finalOf(board, p.solution), board.cells.filter(R.isWildcard), tiles, `${tier}#${seed}`);
        }
    }
    assert.equal(boards.size, SEEDS[tier], `${tier}: seeds give different puzzles`);
}
assert.equal(generated, total, `generated rather than curated (${generated}/${total})`);
const big = Gen.generate({ difficulty: 'easy', seed: 4294967295 });
assert.equal(big.id, `fuse-easy-${(4294967295).toString(36)}`);
assert.equal(big.seed, 4294967295);

// Tiers really differ: Easy's waste stays below Medium's, Medium's first-try chance above
// Hard's, and the shapes are each tier's.
assert.ok(Math.max(...wastes.easy) < Math.min(...wastes.medium), `easy below medium (${wastes.easy} / ${wastes.medium})`);
assert.ok(Math.min(...chances.medium) > Math.max(...chances.hard), `medium first-try above hard (${chances.medium.map(Math.round)} / ${chances.hard.map(Math.round)})`);
assert.ok(shapes.easy.has('3×3') && [...shapes.easy].some((s) => s !== '3×3'), `easy shapes ${[...shapes.easy]}`);
for (const tier of ['medium', 'hard']) assert.ok(shapes[tier].has('4×4') && shapes[tier].has('4×4 wild') && shapes[tier].size === 2, `${tier} shapes ${[...shapes[tier]]}`);
for (const tier of Gen.TIERS) assert.ok([...shapes[tier]].some((s) => s.endsWith(' wild')), `${tier} serves wildcard tiles (${[...shapes[tier]]})`);
assert.ok(wildCounts.hard.has(2), `hard serves boards with two wildcards (${[...wildCounts.hard]})`);
assert.ok(twins.has('hard'), 'hard serves boards with two equal adders');
assert.deepEqual([...holed], ['hard'], 'only hard serves milestone boards, which start with empty cells');
assert.deepEqual([...served].sort(), Gen.WILDCARDS.map(([w]) => R.token(w)).sort(), `every wildcard is served (${[...served]})`);
// Curated fallbacks are valid members of their tier, and the fallback path is bounded.
for (const tier of Gen.TIERS) {
    const list = Gen.CURATED[tier];
    assert.ok(list.length >= 3);
    list.forEach((text, i) => {
        assert.equal(R.serialize(R.parse(text)), text, `curated ${tier}[${i}] is in canonical form`);
        const { board } = checkBoard(text, tier, `curated ${tier}[${i}]`);
        assert.ok(Gen.judge(board, tier, Solver.createSolver(R).solve(board)), `curated ${tier}[${i}] passes the generator's judge`);
    });
    let curated = 0;
    for (let seed = 1; seed <= 12; seed++) {
        const p = Gen.generate({ difficulty: tier, seed, attempts: 1 });
        assert.equal(p.attempts, 1);
        assert.equal(p.difficulty, tier);
        if (p.source === 'curated') {
            curated++;
            assert.equal(p.board, list[seed % list.length]);
            assert.equal(R.status(replay(R.parse(p.board), p.solution)), 'won');
            assert.ok(p.metrics, 'curated puzzles carry metrics');
            assert.deepEqual(Gen.generate({ difficulty: tier, seed, attempts: 1 }), p);
        }
    }
    assert.ok(curated > 0, `${tier}: one attempt sometimes falls back`);
}

// Unknown options fall back to supported ones instead of looping or throwing; an old size
// option is ignored.
const expert = Gen.generate({ difficulty: 'expert', seed: 3 });
assert.equal(expert.difficulty, 'medium');
assert.equal(expert.id, 'fuse-medium-3');
assert.deepEqual(Gen.generate({ size: 7, difficulty: 'easy', seed: 3 }), Gen.generate({ difficulty: 'easy', seed: 3 }));

// The async wrapper yields to the page and returns the same puzzle as the sync core.
(async () => {
    const progress = [];
    const p = await Gen.generatePuzzle('hard', 77, (f) => { progress.push(f); });
    assert.deepEqual(p, Gen.generate({ difficulty: 'hard', seed: 77 }));
    assert.ok(progress.every((f) => f > 0 && f <= 1));
    // A wait of about fifteen seconds is acceptable, and the page makes each difficulty's next
    // puzzle ahead of time (a worker); Hard may take longer.
    const worst = (tier) => Math.max(...timings[tier]);
    assert.ok(worst('easy') < 15000 && worst('medium') < 15000 && worst('hard') < 25000, `generation stays fast (worst ${Gen.TIERS.map(worst)} ms)`);
    const range = (xs) => `${Math.round(Math.min(...xs))}–${Math.round(Math.max(...xs))}`;
    const median = (xs) => xs.slice().sort((a, b) => a - b)[xs.length >> 1];
    console.log(`sumbreak generator: ok (${total} puzzles; waste easy ${range(wastes.easy)}, medium ${range(wastes.medium)}, hard ${range(wastes.hard)}; ` +
        `first-try medium ${range(chances.medium)}%, hard ${range(chances.hard)}%; median ms ${Gen.TIERS.map((t) => median(timings[t]))}, worst ${Gen.TIERS.map(worst)})`);
})().catch((err) => { console.error(err); process.exit(1); });
