/**
 * Sumbreak — puzzle generator.
 *
 * Each difficulty draws a board shape from SHAPES (Easy 3×3 or 3×4, Medium 4×4, Hard 4×4 or 4×5; any
 * may carry ×2, ×4 or +1 to +5 tiles), then:
 * 1. Reverse construction: start from one tile holding the target total and repeatedly undo
 *    a forward merge (REVERSE_OPS) until every cell is filled. Each step is checked to be the
 *    exact inverse of a legal forward merge, so the construction is a known solution. Boards
 *    without adders then have their numbers divided by the smallest, so they start from 1.
 *    Some Medium and Hard boards are built as milestones instead (milestoneBuild), stopping
 *    with a few cells still empty.
 * 2. Difficulty: Reasoning.trialMerges counts what trial and error costs a player who tries
 *    the smallest tiles first, skips visibly lost merges and undoes when stuck. The merges
 *    made and undone (`waste`) must fall in the tier's range (DIFFICULTY), and so must
 *    Reasoning.firstTryWin (a player who makes the obvious merges and otherwise guesses
 *    among merges that do not look lost).
 * 3. Fairness: on Easy and Medium the easiest human path reaches one tile without exhaustive
 *    search, so every hint can explain itself, and no position on it needs more than
 *    SEARCH_BUDGET solver states to classify its merges (what one hint costs in the game).
 *    Hard allows steps no technique explains, whose hints show a winning merge found by
 *    search, within HINT_BUDGET states per position.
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
    // +5 meets 1 to 75), so its sum stays at most 16 times that. Without a limit adders meet
    // numbers in the hundreds (445 and +3); a tight one (+3 meeting 1 to 9) leaves families such
    // as 5 or 7 almost nothing to meet.
    const ADD_REACH = 15;

    // Wildcard tiles as [tile, weight]: each one a board gets is drawn from these, so a board
    // can mix them. Multipliers are ×2 twice as often as ×4; adders are +1 to +5 (LinkedIn's
    // Sumbreak uses +2 and +3), together drawn as often as multipliers. More amounts add
    // variety, not difficulty: each tier's first-try chances stay as they were with +2 and +3.
    const WILDCARDS = [[R.mul(2), 10], [R.mul(4), 5], [R.add(1), 3], [R.add(2), 3], [R.add(3), 3], [R.add(4), 3], [R.add(5), 3]];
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
    // some size, with exactly the wildcards `wilds` and `tiles` tiles (a few cells start
    // empty), and the solution that built it; null when the build gets stuck with more than
    // MILESTONE.holes[1] cells empty, leaves a wildcard unplaced, gives an adder board with a common
    // factor, or leaves a whole row or column empty (that board plays like a smaller one).
    // Only active tiles split: halving one keeps a half as a milestone, never split again,
    // with chance MILESTONE.keep (else both halves roll on), and a wildcard steps an active
    // number up (an adder only within `reach`, by default ADD_REACH). The number a wildcard
    // splits off halves before it takes another, so no ladders such as 17, 19, 21. When no
    // active tile can split, the milestones may split again. Boards without adders are
    // normalized.
    function milestoneBuild(rng, rows, cols, final, wilds, tiles, reach) {
        reach = reach || ADD_REACH;
        let board = R.createBoard(rows, cols, new Array(rows * cols).fill(R.EMPTY));
        const startCell = Math.floor(rng() * board.cells.length);
        board.cells[startCell] = R.num(final);
        const active = new Set([startCell]), stepped = new Set(), left = wilds.slice(), solution = [];
        const adders = wilds.some((w) => w.type === 'add');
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
                    const fits = w && !stepped.has(d) && (w.type === 'add'
                        ? c.value > w.amount && c.value <= (reach + 1) * w.amount
                        : c.value % w.factor === 0);
                    if (fits) {
                        const u = R.num(w.type === 'add' ? c.value - w.amount : c.value / w.factor);
                        wildOpts.push({ wild: true, d, s, atD: u, atS: w, grows: d }, { wild: true, d, s, atD: w, atS: u, grows: s });
                    }
                    if (c.value % 2 === 0) halfOpts.push({ d, s, atD: R.num(c.value / 2), atS: R.num(c.value / 2) });
                }
            };
            active.forEach(optionsAt);
            if (!wildOpts.length && !halfOpts.length) R.tiles(board).filter((i) => !active.has(i)).forEach(optionsAt);
            const opts = wantWild && wildOpts.length ? wildOpts : halfOpts.length ? halfOpts : wildOpts;
            if (!opts.length) {
                if (!left.length && R.tileCount(board) >= rows * cols - MILESTONE.holes[1]) break;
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
        if (left.length || (adders && commonFactor(board) > 1) || emptyLine(board)) return null;
        return { board: normalize(board), solution };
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
    // Board shapes per difficulty as [rows, cols, weight]. Only boards of 4×4 and up reach the
    // waste Medium and Hard need (tools/sumbreak/calibrate.js). Hard also takes 4×5: its
    // candidates are harder (a median first-try chance of 4% against 11% on 4×4) and qualify
    // on 1.6% of attempts against 0.9%, so at two thirds of the weight it serves about half of
    // Hard. Medium stays 4×4, where it is several times faster. Boards are never taller than
    // wide: a phone then shows the difficulty buttons, the board and the hint together, with
    // cells still over 44 px at 320 px, and on a computer the board is no taller than a square.
    const SHAPES = {
        easy: [[3, 3, 2], [3, 4, 2]],
        medium: [[4, 4, 1]],
        hard: [[4, 4, 3], [4, 5, 2]],
    };
    // Final tile exponents (the last tile is 2^e before normalizing) by cell count, and how
    // many wildcard tiles each tier's boards get, by cell count as [count, weight] or
    // [count, weight, kind]: 'twin' draws one adder and places it count times, 'milestone'
    // builds with milestoneBuild (MILESTONE_DRAWS). Each multiplier raises the exponent
    // (`lift`), which keeps the other tiles in range and the construction from running out of
    // tiles to split. A 4×4 board qualifies for Medium about 1.2% of the time without
    // wildcards, 4% with one and 5.5% with two, so Medium draws none most often to keep
    // about a sixth of its puzzles free of them, with two wildcards in about a third. Odd
    // parts settle what each of two different adders does, but two equal ones leave which
    // takes which tile open, the only adder choice a player has to think through, so Medium
    // also draws them on their own, for about one in nine of its puzzles. Hard's weights are
    // explained at WILD_COUNTS.
    const EXPONENTS = { 9: [4, 5, 6, 7], 12: [6, 7, 8], 16: [7, 8, 9], 20: [7, 8, 9] };
    // On boards with an adder the final tile is odd × 2^e, the odd part drawn as [odd, weight]
    // among those sharing no factor with some adder (not 3 when every adder is +3, which
    // builds only boards with a common factor), and e drops by ⌊log2 odd⌋ so the tile stays
    // about as large (96, 160, 224, …). Without adders an odd part would only scale every
    // number, which normalizing undoes. 5 and 7 qualify less often than 1, so they are drawn
    // twice as often and end about as many adder puzzles; 3 and 5, skipped beside +3 or +5
    // alone, end fewer. 9 and up rarely qualify and put numbers in the hundreds on the board.
    const ODD_PARTS = [[1, 1], [3, 1], [5, 2], [7, 2]];
    // A [count, weight, 'milestone'] entry builds with milestoneBuild, which leaves `holes`
    // cells empty and builds from the smallest odd × 2^e of at least `final`, or twice that, its
    // wildcards, adder reach and odd parts drawn as the tier's MILESTONE_DRAWS say. Medium's
    // draw three adders like LinkedIn's: about 3.5% of such 4×4 attempts qualify, at a
    // first-try chance of 2/6/14% (p10/p50/p90) against 3/11/18% for Medium's other boards, so
    // at weight 8 they serve about a third of Medium. Hard's draw any wildcards, and adders
    // reach far enough for LinkedIn's 48 and +2 and odd parts up to its 25 (in 100).
    const MILESTONE = { holes: [2, 4], keep: 0.7, final: 48 };
    const MILESTONE_DRAWS = {
        medium: { wilds: ADDERS, reach: ADD_REACH, odds: ODD_PARTS },
        hard: { wilds: WILDCARDS, reach: 25, odds: Array.from({ length: 13 }, (_, i) => [2 * i + 1, 1]) },
    };
    // A board's wildcards all come from one flavor, as [weight, type]: a type keeps only those
    // tiles (multipliers alone, as in LinkedIn's daily of 21 Dec 2026, or adders alone, as in
    // its earlier ones), null draws from both. Drawn independently, four wildcards are all
    // multipliers one time in sixteen. Pure boards qualify for Hard on 2.7% of attempts
    // against 1.2% for mixed ones, so at these weights Hard's boards with three or more
    // wildcards mix 41% of the time and hold multipliers alone 32% and adders alone 27%, at
    // the same first-try chances (full 4×4 boards of three or more multipliers alone went
    // from 2 to 13 in 300). On Easy and Medium boards rarely mix (1% and 12%), so they draw
    // from both and their seeds give the same puzzles.
    const FLAVORS = { hard: [[9, null], [2, 'mul'], [2, 'add']] };
    // Hard takes every number of wildcards the builds can place (on 4×4 neither places 9),
    // each entry weighted against how often its attempts qualify (a third of full builds with
    // three wildcards, under 1% with eight, 0.06% of milestone builds with eight), so each count
    // from one to eight ends 8–19% of Hard's puzzles and none about 3%. About three quarters
    // are milestone boards, and a third mix multipliers and adders (FLAVORS). 4×5 is weighted the same way
    // from its own rates (a quarter of full builds with three or four wildcards, 0.4% of
    // milestone builds with eight), but its full builds stop at five: with six to eight, a
    // candidate's first-try chance takes seconds, and such builds took two thirds of Hard's
    // time for a tenth of its puzzles. Milestone builds place six to eight there at twice the
    // weight instead.
    const WILD_COUNTS = {
        easy: { 9: [[0, 1], [1, 1]], 12: [[0, 2], [1, 1], [2, 1]] },
        medium: { 16: [[0, 11], [1, 3], [2, 3], [2, 2, 'twin'], [3, 8, 'milestone']] },
        hard: {
            16: [
                [0, 11], [1, 9], [2, 3], [3, 2], [4, 2], [5, 4], [6, 5], [7, 8], [8, 10],
                [1, 86, 'milestone'], [2, 22, 'milestone'], [3, 14, 'milestone'], [4, 10, 'milestone'],
                [5, 14, 'milestone'], [6, 21, 'milestone'], [7, 78, 'milestone'], [8, 615, 'milestone'],
            ],
            20: [
                [0, 3], [1, 5], [2, 3], [3, 2], [4, 2], [5, 4],
                [1, 24, 'milestone'], [2, 13, 'milestone'], [3, 6, 'milestone'], [4, 11, 'milestone'],
                [5, 16, 'milestone'], [6, 48, 'milestone'], [7, 118, 'milestone'], [8, 284, 'milestone'],
            ],
        },
    };
    // The last tile has at most four digits, which fit a tile; Hard's full boards with many
    // multipliers would otherwise reach six (458752 with eight wildcards).
    const MAX_TILE = 9999;
    // Per tier: the waste (merges made and undone by trial and error, Reasoning.trialMerges)
    // and the first-try win chance in % (Reasoning.firstTryWin). Waste tells Easy from the
    // rest; the first-try chance tells Medium from Hard, since a player who makes the obvious
    // merges skips most of the trial and error. `search` allows steps no technique explains.
    // The gaps keep the tiers clearly apart.
    const DIFFICULTY = {
        easy: { min: 3, max: 40, firstTry: { min: 25, max: 100 } },
        medium: { min: 80, max: Infinity, firstTry: { min: 0, max: 20 } },
        hard: { min: 80, max: Infinity, firstTry: { min: 0, max: 5 }, search: true },
    };
    // About 10% of Easy attempts qualify, 3% of Medium's and 1.6% of Hard's (63 attempts on
    // average, at most 280 over 300 seeds), so each runs out and serves a curated puzzle about
    // once in a million puzzles or less.
    const ATTEMPTS = { easy: 150, medium: 800, hard: 2000 };
    // Boards solvable by reasoning stay under ~2700 states per position (tools/sumbreak/calibrate.js
    // --cost); boards that need search often run far past it.
    const SEARCH_BUDGET = 5000;
    // Hard's search steps cost hints more: on its puzzles' paths a hint from scratch explores at
    // most ~14k states (up to 2.5 s in Node on 4×4, 7 s on 4×5; the game's solver, which learns
    // the stored solution, took at most 2 s on 4×5). Capping each position well inside the
    // game solver's 300000 keeps any board whose hint would run it out from being served.
    const HINT_BUDGET = 50000;
    // Hard candidates' first-try chance takes 400 solver states at p50 and 11k at p99, but some
    // boards (all one number, or many multipliers) take up to 100k and 20 s. Skipping those
    // past this budget loses about 3% of the boards that would qualify. The budget holds for
    // the solver's calls too (Solver limit), since one position on a 4×5 board with eight
    // wildcards ran to 50k states and 14 s. A Hard puzzle takes at most ~9 s (p90 3.9 s).
    const FIRST_TRY_BUDGET = 10000;

    // Metrics when `board` belongs to `difficulty`, else null. The cheap trial count runs first,
    // then the human path and the first-try chance for boards still in range: the path first
    // when it may not search (the cheaper of the two), else the first-try chance, since nearly
    // every board's path completes once search is allowed. Counting stops just past the range,
    // so for Medium and Hard `waste` reads "at least". A known `solution` only speeds up the
    // search.
    function judge(board, difficulty, solution) {
        const range = DIFFICULTY[difficulty], minimum = R.tileCount(board) - 1;
        const cap = minimum + (range.max === Infinity ? range.min : range.max + 1);
        const waste = Reasoning.trialMerges(R, board, cap) - minimum;
        if (waste < range.min || waste > range.max) return null;
        const solver = Solver.createSolver(R, { maxStates: range.search ? HINT_BUDGET : SEARCH_BUDGET });
        if (solution) solver.learn(board, solution);
        const inRange = (chance) => chance >= range.firstTry.min && chance <= range.firstTry.max;
        let chance = range.search ? 100 * Reasoning.firstTryWin(R, board, solver, FIRST_TRY_BUDGET) : null;
        if (chance !== null && !inRange(chance)) return null;
        const exhausted = solver.stats().exhausted;
        const path = Reasoning.humanPath(R, board, { stopAtSearch: !range.search, solver });
        if (!path.complete || solver.stats().exhausted > exhausted) return null;
        if (chance === null) chance = 100 * Reasoning.firstTryWin(R, board, solver);
        if (!inRange(chance)) return null;
        const metrics = { waste, maxLevel: path.maxLevel, wilds: R.tiles(board).filter((i) => R.isWildcard(board.cells[i])).length, firstTry: Math.round(chance * 10) / 10 };
        if (range.search) metrics.searchSteps = path.searchSteps;
        return metrics;
    }
    // The last tile `solution` leaves.
    function finalTile(board, solution) {
        const end = solution.reduce((b, m) => R.applyMerge(b, m), board);
        return end.cells[R.tiles(end)[0]].value;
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
            const draws = kind === 'milestone' ? MILESTONE_DRAWS[difficulty] : null;
            let pool = draws ? draws.wilds : WILDCARDS;
            if (count && kind !== 'twin' && FLAVORS[difficulty]) {
                const type = pickWeighted(rng, FLAVORS[difficulty], (f) => f[0])[1], kept = pool.filter(([w]) => !type || w.type === type);
                if (kept.length) pool = kept;
            }
            const wilds = kind === 'twin'
                ? Array(count).fill(pickWeighted(rng, ADDERS, (w) => w[1])[0])
                : Array.from({ length: count }, () => pickWeighted(rng, pool, (w) => w[1])[0]);
            const exponent = EXPONENTS[cells][Math.floor(rng() * EXPONENTS[cells].length)] + lift(wilds);
            const amounts = wilds.filter((w) => w.type === 'add').map((w) => w.amount);
            const odds = (draws ? draws.odds : ODD_PARTS).filter(([o]) => amounts.some((k) => gcd(o, k) === 1));
            const odd = amounts.length ? pickWeighted(rng, odds, (o) => o[1])[0] : 1;
            const style = styles[Math.floor(rng() * styles.length)];
            let built;
            if (kind === 'milestone') {
                let final = odd;
                while (final < MILESTONE.final) final *= 2;
                if (rng() < 0.5) final *= 2;
                const tiles = rows * cols - MILESTONE.holes[1] + Math.floor(rng() * (MILESTONE.holes[1] - MILESTONE.holes[0] + 1));
                built = milestoneBuild(rng, rows, cols, final, wilds, tiles, draws.reach);
            } else built = reverseBuild(rng, rows, cols, exponent - Math.floor(Math.log2(odd)), style, wilds, odd);
            if (built && finalTile(built.board, built.solution) > MAX_TILE) built = null;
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
            '2 1 1/1 1 4/1 1 4', '1 2 8 16/1 2 4 8/1 1 4 16', '8 4 2/4 x2 1/4 4 1',
            '2 2 4/16 x4 1/32 2 2', '14 +2 12/56 7 7/112 7 7', '4 16 16 2/4 8 x2 2/1 1 2 4',
        ],
        medium: [
            '16 16 8 8/16 16 8 4/16 4 4 4/4 2 1 1', '1 1 1 2/1 4 4 x2/2 4 4 8/2 2 4 8',
            '4 4 2 1/4 4 2 1/4 16 2 2/4 8 4 2', 'x2 8 8 2/2 4 4 2/2 8 2 2/1 1 1 1',
            '4 x2 4 4/4 8 16 2/2 2 4 1/4 2 2 1', '8 2 1 1/8 x2 2 2/16 16 4 2/x2 16 8 2',
            '11 11 3 3/48 +2 6 6/24 12 12 6/24 12 6 6',
        ],
        hard: [
            '2 2 4 8/1 1 2 2/1 1 2 1/1 1 2 1', '8 1 1 ./8 2 2 ./32 x2 1 1/64 2 1 1',
            '64 32 32 32/16 16 16 32/x4 1 2 2/2 2 2 2', '40 40 40 40/40 40 +2 20/20 160 9 x2/20 80 40 40',
            '28 7 7 14/14 56 14 12/7 112 x2 +2/7 x4 56 56', '44 4 +2 1/22 +2 +3 1/44 9 . ./22 11 11 .',
            '+2 28 x2 7/13 +3 x4 7/3 5 7 ./+2 . . .', '+3 +3 . ./9 6 11 ./21 x2 +3 1/+2 1 +3 x4',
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
        TIERS, SHAPES, EXPONENTS, ODD_PARTS, MILESTONE, MILESTONE_DRAWS, FLAVORS, WILD_COUNTS, MAX_TILE, WILDCARDS, ADDERS, ADD_REACH, OFF_FAMILY, DIFFICULTY, ATTEMPTS, SEARCH_BUDGET, HINT_BUDGET, FIRST_TRY_BUDGET, CURATED, REVERSE_OPS, STYLES,
        makeRng, normalize, commonFactor, reverseBuild, milestoneBuild, finalTile, lift, judge, generate, generatePuzzle,
    };
});
