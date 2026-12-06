/**
 * Sumbreak — puzzle generator.
 *
 * Each difficulty draws a board shape from SHAPES (Easy 3×3 to 4×3, Medium and Hard 4×4; any
 * may carry ×2, ×4, +2 or +3 tiles), then:
 * 1. Reverse construction: start from one tile holding the target total and repeatedly undo
 *    a forward merge (REVERSE_OPS) until every cell is filled. Each step is checked to be the
 *    exact inverse of a legal forward merge, so the construction is a known solution. Boards
 *    without adders then have their numbers divided by the smallest, so they start from 1.
 *    Some Hard boards are built as milestones instead (milestoneBuild), stopping with a few
 *    cells still empty.
 * 2. Difficulty: Reasoning.trialMerges counts what trial and error costs a player who tries
 *    the smallest tiles first, skips visibly lost merges and undoes when stuck. The merges
 *    made and undone (`waste`) must fall in the tier's range (DIFFICULTY). For Medium and
 *    Hard, Reasoning.firstTryWin (a player who makes the obvious merges and otherwise guesses
 *    among merges that do not look lost) must also fall in range.
 * 3. Fairness: the easiest human path reaches one tile without exhaustive search, so every
 *    hint can explain itself, and no position on it needs more than SEARCH_BUDGET solver
 *    states to classify its merges (what one hint costs in the game).
 * Attempts are counted, never timed, so (difficulty, seed) always yields the same puzzle. When
 * no attempt fits the tier, a verified curated puzzle is returned instead.
 *
 * Exposed:
 *   window.PuzzleGenerators.sumbreak(difficulty, seed, onProgress) → Promise<puzzle>
 *   window.PuzzleGenerators.sumbreakInternals — generate (sync), judge, DIFFICULTY, SHAPES, …
 */
(function (root, factory) {
    'use strict';
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('../games/sumbreak/rules.js'), require('../games/sumbreak/solver.js'), require('../games/sumbreak/reasoning.js'));
    } else {
        const api = factory(root.SumbreakRules, root.SumbreakSolver, root.SumbreakReasoning);
        root.PuzzleGenerators = root.PuzzleGenerators || {};
        root.PuzzleGenerators.sumbreak = api.generatePuzzle;
        root.PuzzleGenerators.sumbreakInternals = api;
    }
})(typeof window === 'object' ? window : globalThis, function (Rules, Solver, Reasoning) {
    'use strict';

    const R = Rules.DEFAULT;

    // mulberry32. The generator owns its PRNG so seeds reproduce identically in the browser
    // and in Node checks (PuzzleCommon needs a DOM).
    function makeRng(seed) {
        let a = (seed >>> 0) || 1;
        return function () {
            a |= 0; a = (a + 0x6d2b79f5) | 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    function pickWeighted(rng, items, weight) {
        let total = 0;
        const ws = items.map((x) => { const w = Math.max(0, weight(x)); total += w; return w; });
        let r = rng() * total;
        for (let i = 0; i < items.length; i++) { r -= ws[i]; if (r < 0) return items[i]; }
        return items[items.length - 1];
    }

    // Each way a number tile w at d could have been made from two tiles at d and an empty
    // neighbour s by the merge s → d: { prior, move, value: w }. `make(w)` lists the
    // [tile at d, tile at s] pairs that merge into w.
    function splits(board, make) {
        const out = [];
        for (const d of R.tiles(board)) {
            const t = board.cells[d];
            if (t.type !== 'num') continue;
            const pairs = make(t.value);
            if (!pairs.length) continue;
            for (const s of R.neighbors(board, d)) {
                if (board.cells[s] !== R.EMPTY) continue;
                for (const [atD, atS] of pairs) {
                    const cells = board.cells.slice();
                    cells[d] = atD;
                    cells[s] = atS;
                    out.push({ prior: R.withCells(board, cells), move: { from: s, to: d }, value: t.value });
                }
            }
        }
        return out;
    }
    // Either order of a wildcard and the number it meets.
    const bothWays = (wild, v) => [[wild, R.num(v)], [R.num(v), wild]];
    // An adder only ever meets a number at most ADD_REACH times what it adds (+3 meets 1 to 45,
    // +2 meets 1 to 30), so its sum stays at most 48. Without a limit adders meet numbers in the
    // hundreds (445 and +3); a tight one (+3 meeting 1 to 9) leaves families such as 5 or 7
    // almost nothing to meet.
    const ADD_REACH = 15;

    // Wildcard tiles as [tile, weight]: each one a board gets is drawn from these, so a board
    // can mix them. Multipliers are ×2 twice as often as ×4; adders are +2 or +3, the ones
    // LinkedIn's Sumbreak uses.
    const WILDCARDS = [[R.mul(2), 4], [R.mul(4), 2], [R.add(2), 3], [R.add(3), 3]];
    const ADDERS = WILDCARDS.filter(([w]) => w.type === 'add');

    // Reverse operations. Each lists { prior, move } where applying the forward `move` to
    // `prior` yields `board`. New tile types extend generation by adding entries here; `wild`
    // is the wildcard tile an entry adds, or null.
    const REVERSE_OPS = [
        // Undo number + number: v at s merged into v at d.
        { id: 'split-number', wild: null, options: (board) => splits(board, (w) => (w % 2 ? [] : [[R.num(w / 2), R.num(w / 2)]])) },
        ...WILDCARDS.map(([wild]) => (wild.type === 'mul'
            // Undo a ×f merge, in either direction: v at s into ×f at d, or ×f at s into v at d.
            ? { id: 'split-x' + wild.factor, wild, options: (board) => splits(board, (w) => (w % wild.factor ? [] : bothWays(wild, w / wild.factor))) }
            // Undo a +k merge, in either direction.
            : { id: 'split-plus' + wild.amount, wild, options: (board) => splits(board, (w) => (w > wild.amount && w <= (ADD_REACH + 1) * wild.amount ? bothWays(wild, w - wild.amount) : [])) })),
    ];

    // Construction styles vary which tile is split next, giving different value profiles.
    const STYLES = {
        even: (o) => o.value,                 // split large tiles: many similar values
        mixed: () => 1,                       // uniform
        deep: (o) => 1 / Math.sqrt(o.value),  // split small tiles: long doubling chains
    };

    // Merges only compare numbers with each other or multiply them, so on a board without
    // adders dividing every number by the smallest gives the same puzzle, and such boards are
    // served starting from 1. Dividing would change what an adder adds, so boards with one stay
    // as built.
    function normalize(board) {
        if (board.cells.some((c) => c && c.type === 'add')) return board;
        const unit = Math.min(...R.tiles(board).map((i) => board.cells[i]).filter((c) => c.type === 'num').map((c) => c.value));
        if (!(unit > 1) || !Number.isFinite(unit)) return board;
        return R.withCells(board, board.cells.map((c) => (c && c.type === 'num' ? R.num(c.value / unit) : c)));
    }

    // A wildcard asked for by tile, or a multiplier by its factor.
    const asWild = (w) => (typeof w === 'number' ? R.mul(w) : w);
    // An adder's partner (w − k for +k) is usually the one number outside the final tile's odd
    // family (6 from 8 and +2 on a board of powers of two), which gives the adder merge away.
    // On boards with an adder, splitting such numbers is OFF_FAMILY times as likely, so the
    // partner is soon broken into pieces that have look-alikes elsewhere.
    const OFF_FAMILY = 8;

    const gcd = (a, b) => (b ? gcd(b, a % b) : a);
    // The largest whole number dividing every number and every adder's amount. Above 1 the
    // board plays like a smaller one (3, 6, 12 and +3 like 1, 2, 4 and +1), so such adder
    // boards are not served.
    const commonFactor = (board) => R.tiles(board).map((i) => board.cells[i])
        .map((c) => (c.type === 'num' ? c.value : c.type === 'add' ? c.amount : 0)).reduce(gcd, 0);

    // A full board built back from a final tile of odd × 2^exponent, with exactly the wildcard
    // tiles `wilds` (tiles, multiplier factors such as [2, 4], or a count of ×2 tiles), and the
    // solution that built it, normalized; null when the build gets stuck or gives an adder
    // board with a common factor. Each step adds the next wildcard with probability
    // (wildcards left) / (steps left), so they spread over the solution and adders meet numbers
    // of every size in their reach; when no tile can take it yet the step splits a number
    // instead and the wildcard waits.
    function reverseBuild(rng, rows, cols, exponent, style, wilds, odd) {
        odd = odd || 1;
        let board = R.createBoard(rows, cols, new Array(rows * cols).fill(R.EMPTY));
        board.cells[Math.floor(rng() * board.cells.length)] = R.num(odd * Math.pow(2, exponent));
        const solution = [], left = Array.isArray(wilds) ? wilds.map(asWild) : new Array(wilds || 0).fill(R.mul(2));
        const adders = left.some((w) => w.type === 'add');
        const weight = (o) => STYLES[style](o) * (adders && Rules.oddPart(o.value) !== odd ? OFF_FAMILY : 1);
        const optionsFor = (wild) => [].concat(...REVERSE_OPS.filter((op) => op.wild === wild).map((op) => op.options(board)));
        while (board.cells.includes(R.EMPTY)) {
            const steps = board.cells.filter((c) => c === R.EMPTY).length;
            if (left.length > steps) return null;
            let options = rng() * steps < left.length ? optionsFor(left[0]) : [];
            const placing = options.length > 0;
            if (!placing) options = optionsFor(null);
            if (!options.length) return null;
            const pick = pickWeighted(rng, options, weight);
            if (R.key(R.applyMerge(pick.prior, pick.move)) !== R.key(board)) throw new Error('Reverse operation does not invert a legal merge');
            board = pick.prior;
            solution.unshift(pick.move);
            if (placing) left.shift();
        }
        if (left.length || (adders && commonFactor(board) > 1)) return null;
        return { board: normalize(board), solution };
    }
    // A board built back from `final` the way LinkedIn's read, each number a snowball caught at
    // some size, with exactly the adders `wilds` and `tiles` tiles (a few cells start empty),
    // and the solution that built it; null when the build gets stuck before
    // MILESTONE.tiles[0] tiles, leaves an adder unplaced, has a common factor, or leaves a
    // whole row or column empty (that board plays like a smaller one). Only active tiles
    // split: halving one keeps a half as a milestone, never split again, with chance
    // MILESTONE.keep (else both halves roll on), and an adder steps an active number up. The
    // number an adder splits off halves before it takes another, so no ladders such as
    // 17, 19, 21. When no active tile can split, the milestones may split again.
    function milestoneBuild(rng, rows, cols, final, wilds, tiles) {
        let board = R.createBoard(rows, cols, new Array(rows * cols).fill(R.EMPTY));
        const startCell = Math.floor(rng() * board.cells.length);
        board.cells[startCell] = R.num(final);
        const active = new Set([startCell]), stepped = new Set(), left = wilds.slice(), solution = [];
        while (R.tileCount(board) < tiles) {
            const steps = tiles - R.tileCount(board);
            if (left.length > steps) return null;
            const wantWild = left.length > 0 && rng() * steps < left.length;
            const wildOpts = [], halfOpts = [];
            const optionsAt = (d) => {
                const c = board.cells[d], w = left[0];
                if (c.type !== 'num') return;
                for (const s of R.neighbors(board, d)) {
                    if (board.cells[s] !== R.EMPTY) continue;
                    if (w && !stepped.has(d) && c.value > w.amount && c.value <= (ADD_REACH + 1) * w.amount) {
                        const u = R.num(c.value - w.amount);
                        wildOpts.push({ wild: true, d, s, atD: u, atS: w, grows: d }, { wild: true, d, s, atD: w, atS: u, grows: s });
                    }
                    if (c.value % 2 === 0) halfOpts.push({ d, s, atD: R.num(c.value / 2), atS: R.num(c.value / 2) });
                }
            };
            active.forEach(optionsAt);
            if (!wildOpts.length && !halfOpts.length) R.tiles(board).filter((i) => !active.has(i)).forEach(optionsAt);
            const opts = wantWild && wildOpts.length ? wildOpts : halfOpts.length ? halfOpts : wildOpts;
            if (!opts.length) {
                if (!left.length && R.tileCount(board) >= MILESTONE.tiles[0]) break;
                return null;
            }
            const o = opts[Math.floor(rng() * opts.length)];
            const cells = board.cells.slice();
            cells[o.d] = o.atD;
            cells[o.s] = o.atS;
            const prior = R.withCells(board, cells), move = { from: o.s, to: o.d };
            if (R.key(R.applyMerge(prior, move)) !== R.key(board)) throw new Error('Reverse operation does not invert a legal merge');
            board = prior;
            solution.unshift(move);
            if (o.wild) {
                left.shift();
                active.delete(o.d);
                stepped.delete(o.d);
                active.add(o.grows);
                stepped.add(o.grows);
            } else {
                stepped.delete(o.d);
                const r = rng();
                if (r < MILESTONE.keep / 2) { active.delete(o.d); active.add(o.s); } else active.add(o.d);
                if (r >= MILESTONE.keep) active.add(o.s);
            }
            for (const i of [...active]) {
                const c = board.cells[i];
                if (c.type !== 'num' || (c.value % 2 && !left.length)) active.delete(i);
            }
        }
        if (left.length || commonFactor(board) > 1 || emptyLine(board)) return null;
        return { board, solution };
    }
    function emptyLine(board) {
        const lines = [];
        for (let r = 0; r < board.rows; r++) lines.push(Array.from({ length: board.cols }, (_, c) => r * board.cols + c));
        for (let c = 0; c < board.cols; c++) lines.push(Array.from({ length: board.rows }, (_, r) => r * board.cols + c));
        return lines.some((line) => line.every((i) => board.cells[i] === R.EMPTY));
    }

    // How much wildcards raise the final tile's exponent: one per ×2, two per ×4; adders add
    // only a little, so they raise nothing.
    const lift = (wilds) => wilds.map(asWild).reduce((s, w) => s + (w.type === 'mul' ? Math.log2(w.factor) : 0), 0);

    const TIERS = ['easy', 'medium', 'hard'];
    // Board shapes per difficulty as [rows, cols, weight]. Only 4×4 boards reach the waste
    // Medium and Hard need (tools/sumbreak/calibrate.js).
    const SHAPES = {
        easy: [[3, 3, 2], [3, 4, 1], [4, 3, 1]],
        medium: [[4, 4, 1]],
        hard: [[4, 4, 1]],
    };
    // Final tile exponents (the last tile is 2^e before normalizing) by cell count, and how
    // many wildcard tiles each tier's boards get, by cell count as [count, weight] or
    // [count, weight, 'twin'] (one adder drawn, placed count times). Each multiplier
    // raises the exponent (`lift`), which keeps the other tiles in range and the construction
    // from running out of tiles to split. A 4×4 board qualifies for Hard about 1.3% of the
    // time without wildcards, 3% with one and 5.5–6% with two, so Hard draws none most often
    // to keep about a fifth of its puzzles free of them, with two wildcards in about a third.
    // Medium would take several times longer with two (tools/sumbreak/calibrate.js). An adder
    // qualifies for Medium about half as often as a multiplier, and one wildcard about three
    // quarters as often as none, so Medium draws one wildcard 3:2 against none, which keeps
    // about half its puzzles free of wildcards and serves adders in about one in five. Odd
    // parts settle what each of two different adders does, but two equal ones leave which
    // takes which tile open, the only adder choice a player has to think through, so Hard
    // also draws them on their own, for about one in nine of its puzzles.
    const EXPONENTS = { 9: [4, 5, 6, 7], 12: [6, 7, 8], 16: [7, 8, 9] };
    // On boards with an adder the final tile is odd × 2^e, the odd part drawn as [odd, weight]
    // among those sharing no factor with some adder (not 3 when every adder is +3, which
    // builds only boards with a common factor), and e drops by ⌊log2 odd⌋ so the tile stays
    // about as large (96, 160, 224, …). Without adders an odd part would only scale every
    // number, which normalizing undoes. 5 and 7 qualify less often than 1, so they are drawn
    // twice as often and end about as many adder puzzles; 3, skipped beside +3 alone, ends
    // fewer. 9 and up rarely qualify and put numbers in the hundreds on the board.
    const ODD_PARTS = [[1, 1], [3, 1], [5, 2], [7, 2]];
    // A [count, weight, 'milestone'] entry draws count adders and builds with milestoneBuild,
    // which leaves `tiles` tiles and builds from the smallest odd × 2^e of at least `final`,
    // or twice that. About 3.5% of such 4×4 attempts qualify for Hard, at a first-try chance
    // of 2/7/15% (p10/p50/p90) against 3/10/17% for Hard's other boards, so at weight 8 they
    // serve about a third of Hard.
    const MILESTONE = { tiles: [12, 14], keep: 0.7, final: 48 };
    const WILD_COUNTS = {
        easy: { 9: [[0, 1], [1, 1]], 12: [[0, 2], [1, 1], [2, 1]] },
        medium: { 16: [[0, 2], [1, 3]] },
        hard: { 16: [[0, 11], [1, 3], [2, 3], [2, 2, 'twin'], [3, 8, 'milestone']] },
    };
    // Per tier: the waste (merges made and undone by trial and error, Reasoning.trialMerges)
    // and, for 4×4, the first-try win chance in % (Reasoning.firstTryWin). Waste tells Easy
    // from the rest; the first-try chance tells Medium from Hard, since a player who makes the
    // obvious merges skips most of the trial and error. The gaps keep the tiers clearly apart.
    const DIFFICULTY = {
        easy: { min: 0, max: 2 },
        medium: { min: 80, max: Infinity, firstTry: { min: 25, max: 70 } },
        hard: { min: 80, max: Infinity, firstTry: { min: 0, max: 20 } },
    };
    // About 3% of 4×4 attempts qualify for Medium or Hard, so either runs out and serves a
    // curated puzzle about once in ten thousand puzzles or less.
    const ATTEMPTS = { easy: 60, medium: 300, hard: 800 };
    // Boards solvable by reasoning stay under ~2700 states per position (tools/sumbreak/calibrate.js
    // --cost); boards that need search often run far past it.
    const SEARCH_BUDGET = 5000;

    // Metrics when `board` belongs to `difficulty`, else null. The cheap trial count runs first,
    // then the human path, then the first-try chance for boards still in range. Counting stops
    // just past the range, so for Medium and Hard `waste` reads "at least". A known `solution`
    // only speeds up the search.
    function judge(board, difficulty, solution) {
        const range = DIFFICULTY[difficulty], minimum = R.tileCount(board) - 1;
        const cap = minimum + (range.max === Infinity ? range.min : range.max + 1);
        const waste = Reasoning.trialMerges(R, board, cap) - minimum;
        if (waste < range.min || waste > range.max) return null;
        const solver = Solver.createSolver(R, { maxStates: SEARCH_BUDGET });
        if (solution) solver.learn(board, solution);
        const path = Reasoning.humanPath(R, board, { stopAtSearch: true, solver });
        if (!path.complete || solver.stats().exhausted) return null;
        const metrics = { waste, maxLevel: path.maxLevel, wilds: R.tiles(board).filter((i) => R.isWildcard(board.cells[i])).length };
        if (range.firstTry) {
            const chance = 100 * Reasoning.firstTryWin(R, board, solver);
            if (chance < range.firstTry.min || chance > range.firstTry.max) return null;
            metrics.firstTry = Math.round(chance * 10) / 10;
        }
        return metrics;
    }

    function puzzleFrom(board, difficulty, seed, extra) {
        return Object.assign({
            id: `fuse-${difficulty}-${(seed >>> 0).toString(36)}`,
            game: 'fuse', difficulty, seed: seed >>> 0, rows: board.rows, cols: board.cols,
            board: R.serialize(board),
        }, extra);
    }

    // Generator core: yields after every attempt so the async wrapper can keep the page
    // responsive; `generate` drives it synchronously.
    function* attempts(opts) {
        const difficulty = TIERS.includes(opts.difficulty) ? opts.difficulty : 'medium';
        const seed = opts.seed >>> 0, limit = opts.attempts || ATTEMPTS[difficulty];
        const rng = makeRng(seed ^ 0x9e3779b9), styles = Object.keys(STYLES), seen = new Set();
        for (let attempt = 1; attempt <= limit; attempt++) {
            const [rows, cols] = pickWeighted(rng, SHAPES[difficulty], (s) => s[2]);
            const cells = rows * cols, counts = WILD_COUNTS[difficulty][cells];
            const [count, , kind] = counts ? pickWeighted(rng, counts, (b) => b[1]) : [0];
            const wilds = kind === 'twin'
                ? Array(count).fill(pickWeighted(rng, ADDERS, (w) => w[1])[0])
                : Array.from({ length: count }, () => pickWeighted(rng, kind === 'milestone' ? ADDERS : WILDCARDS, (w) => w[1])[0]);
            const exponent = EXPONENTS[cells][Math.floor(rng() * EXPONENTS[cells].length)] + lift(wilds);
            const amounts = wilds.filter((w) => w.type === 'add').map((w) => w.amount);
            const odds = ODD_PARTS.filter(([o]) => amounts.some((k) => gcd(o, k) === 1));
            const odd = amounts.length ? pickWeighted(rng, odds, (o) => o[1])[0] : 1;
            const style = styles[Math.floor(rng() * styles.length)];
            let built;
            if (kind === 'milestone') {
                let final = odd;
                while (final < MILESTONE.final) final *= 2;
                if (rng() < 0.5) final *= 2;
                const tiles = MILESTONE.tiles[0] + Math.floor(rng() * (MILESTONE.tiles[1] - MILESTONE.tiles[0] + 1));
                built = milestoneBuild(rng, rows, cols, final, wilds, tiles);
            } else built = reverseBuild(rng, rows, cols, exponent - Math.floor(Math.log2(odd)), style, wilds, odd);
            if (built && !seen.has(R.key(built.board))) {
                seen.add(R.key(built.board));
                const metrics = judge(built.board, difficulty, built.solution);
                if (metrics) {
                    return puzzleFrom(built.board, difficulty, seed, { solution: built.solution, metrics, source: 'generated', attempts: attempt });
                }
            }
            yield attempt / limit;
        }
        return fallback(difficulty, seed, limit);
    }

    // Verified puzzles for each tier, drawn from generator output (tools/sumbreak/calibrate.js
    // lists candidates; tools/sumbreak/generator-check.js re-verifies them).
    const CURATED = {
        easy: [
            '1 2 4/1 2 2/1 1 2', '1 1 2 2/2 16 8 4/4 8 16 64', '8 4 2/8 4 1/16 4 1/8 4 4',
            '1 1 1/x2 2 1/16 8 1', '1 x2 4/1 2 4/4 4 8', '2 2 4/5 16 8/+3 8 16',
        ],
        medium: [
            '16 16 16 16/16 8 8 8/1 8 8 1/1 2 2 1', '2 2 4 4/1 2 16 x2/1 16 32 256/8 8 128 512',
            '1 1 4 4/2 2 16 8/1 4 4 4/1 4 4 4', '4 64 64 32/2 4 16 32/1 2 8 x2/1 2 8 8',
            '4 8 32 32/4 8 16 8/2 2 2 x2/1 1 2 2', '8 32 16 16/4 8 8 8/2 8 4 2/2 +3 5 2',
        ],
        hard: [
            '16 16 8 8/16 16 8 4/16 4 4 4/4 2 1 1', '1 1 1 2/1 4 4 x2/2 4 4 8/2 2 4 8',
            '4 4 2 1/4 4 2 1/4 16 2 2/4 8 4 2', 'x2 8 8 2/2 4 4 2/2 8 2 2/1 1 1 1',
            '4 x2 4 4/4 8 16 2/2 2 4 1/4 2 2 1', '8 2 1 1/8 x2 2 2/16 16 4 2/x2 16 8 2',
            '11 11 3 3/48 +2 6 6/24 12 12 6/24 12 6 6',
        ],
    };

    function fallback(difficulty, seed, tried) {
        const list = CURATED[difficulty];
        const board = R.parse(list[seed % list.length]), solution = Solver.createSolver(R).solve(board);
        return puzzleFrom(board, difficulty, seed, {
            solution, metrics: judge(board, difficulty, solution), source: 'curated', attempts: tried,
        });
    }

    function generate(opts) {
        const it = attempts(opts);
        for (;;) { const r = it.next(); if (r.done) return r.value; }
    }

    async function generatePuzzle(difficulty, seed, onProgress) {
        const it = attempts({ difficulty, seed });
        let last = Date.now();
        for (;;) {
            const r = it.next();
            if (r.done) return r.value;
            if (Date.now() - last > 40) {
                if (onProgress) await onProgress(r.value);
                await new Promise((resolve) => setTimeout(resolve, 0));
                last = Date.now();
            }
        }
    }

    return {
        TIERS, SHAPES, EXPONENTS, ODD_PARTS, MILESTONE, WILD_COUNTS, WILDCARDS, ADD_REACH, OFF_FAMILY, DIFFICULTY, ATTEMPTS, SEARCH_BUDGET, CURATED, REVERSE_OPS, STYLES,
        makeRng, normalize, commonFactor, reverseBuild, milestoneBuild, lift, judge, generate, generatePuzzle,
    };
});
