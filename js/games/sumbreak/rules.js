/* Sumbreak: tile types, board model, merge rules and solvability invariants shared by play,
 * the exact solver, hints and generation. No DOM. */
(function (root, factory) {
    'use strict';
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.SumbreakRules = factory();
})(typeof window === 'object' ? window : globalThis, function () {
    'use strict';

    // A cell is EMPTY (permanently vacated), a non-tile occupant such as BLOCK, or a tile.
    // Tiles are immutable objects; number tiles are interned so equal tiles share identity.
    const EMPTY = null;
    const BLOCK = Object.freeze({ type: 'block' });

    function isPowerOfTwo(n) {
        if (!Number.isInteger(n) || n < 1) return false;
        while (n % 2 === 0) n /= 2;
        return n === 1;
    }

    const NUMBERS = new Map();
    function num(value) {
        if (!Number.isInteger(value) || value < 1) throw new RangeError('Number tiles hold a positive integer: ' + value);
        let tile = NUMBERS.get(value);
        if (!tile) { tile = Object.freeze({ type: 'num', value }); NUMBERS.set(value, tile); }
        return tile;
    }
    // Wildcard tiles merge with any touching number, in either direction: a multiplier (×2, ×4)
    // multiplies it and an adder (+2, +3) adds to it. Two wildcards never merge.
    const MULTIPLIERS = new Map();
    function mul(factor) {
        if (!isPowerOfTwo(factor) || factor < 2) throw new RangeError('A multiplier tile multiplies by a power of two above 1: ' + factor);
        let tile = MULTIPLIERS.get(factor);
        if (!tile) { tile = Object.freeze({ type: 'mul', factor }); MULTIPLIERS.set(factor, tile); }
        return tile;
    }
    const ADDERS = new Map();
    function add(amount) {
        if (!Number.isInteger(amount) || amount < 1) throw new RangeError('An adder tile adds a positive integer: ' + amount);
        let tile = ADDERS.get(amount);
        if (!tile) { tile = Object.freeze({ type: 'add', amount }); ADDERS.set(amount, tile); }
        return tile;
    }
    function isWildcard(cell) { return !!cell && (cell.type === 'mul' || cell.type === 'add'); }
    // The odd number left after dividing out every factor of two.
    function oddPart(n) {
        while (n % 2 === 0) n /= 2;
        return n;
    }

    // Each tile type owns its token (used for canonical keys and serialization) and parser.
    // `tile: false` marks occupants that are neither empty nor mergeable and never count
    // toward the win (blocked cells).
    const TILE_TYPES = {
        num: { tile: true, token: (t) => String(t.value), parse: (s) => (/^\d+$/.test(s) ? num(Number(s)) : undefined) },
        mul: { tile: true, token: (t) => 'x' + t.factor, parse: (s) => { const m = /^[x×](\d+)$/i.exec(s); return m ? mul(Number(m[1])) : undefined; } },
        add: { tile: true, token: (t) => '+' + t.amount, parse: (s) => { const m = /^\+(\d+)$/.exec(s); return m ? add(Number(m[1])) : undefined; } },
        block: { tile: false, token: () => '#', parse: (s) => (s === '#' ? BLOCK : undefined) },
    };

    // Merge handlers keyed `<source type>><destination type>`; each returns the tile left at
    // the destination, or null when the pair cannot merge. Every caller goes through
    // `mergeResult`, so play, search, hints and generation share one definition. A wildcard
    // and a number merge in either direction; two wildcards never merge.
    const MERGES = {
        'num>num': (src, dst) => (src.value === dst.value ? num(dst.value * 2) : null),
        'num>mul': (src, dst) => num(src.value * dst.factor),
        'mul>num': (src, dst) => num(dst.value * src.factor),
        'num>add': (src, dst) => num(src.value + dst.amount),
        'add>num': (src, dst) => num(dst.value + src.amount),
    };

    const ADJACENCY = {
        orthogonal: [[-1, 0], [1, 0], [0, -1], [0, 1]],
        king: [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]],
    };

    function createRules(config) {
        const cfg = Object.assign({ adjacency: 'orthogonal' }, config);
        if (!ADJACENCY[cfg.adjacency]) throw new RangeError('Unknown adjacency: ' + cfg.adjacency);
        const types = Object.assign({}, TILE_TYPES, cfg.tileTypes);
        const merges = Object.assign({}, MERGES, cfg.merges);
        const offsets = ADJACENCY[cfg.adjacency];
        const neighborCache = new Map();

        function typeOf(cell) {
            const type = cell && types[cell.type];
            if (cell && !type) throw new TypeError('Unknown tile type: ' + cell.type);
            return type;
        }
        function isTile(cell) { return !!cell && typeOf(cell).tile; }
        function token(cell) { return cell === EMPTY ? '.' : typeOf(cell).token(cell); }
        function parseToken(text) {
            const s = String(text).trim();
            if (s === '.' || s === '' || s === '0') return EMPTY;
            for (const name in types) {
                const tile = types[name].parse && types[name].parse(s);
                if (tile !== undefined) return tile;
            }
            throw new SyntaxError('Unknown cell token: ' + s);
        }

        // Neighbour lists of a rows × cols grid, cached per shape.
        function gridNeighbors(rows, cols) {
            const id = rows + 'x' + cols;
            let table = neighborCache.get(id);
            if (!table) {
                table = [];
                for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
                    const list = [];
                    for (const [dr, dc] of offsets) {
                        const rr = r + dr, cc = c + dc;
                        if (rr >= 0 && rr < rows && cc >= 0 && cc < cols) list.push(rr * cols + cc);
                    }
                    table.push(list);
                }
                neighborCache.set(id, table);
            }
            return table;
        }

        // A board with `board`'s grid and new cells.
        function withCells(board, cells) { return { rows: board.rows, cols: board.cols, cells }; }

        function createBoard(rows, cols, cells) {
            if (!(rows >= 1 && cols >= 1) || cells.length !== rows * cols) throw new RangeError('Board dimensions do not match its cells');
            for (const cell of cells) if (cell !== EMPTY) typeOf(cell);
            return { rows, cols, cells: cells.slice() };
        }
        // Rows of numbers (0/null/'.' = empty, '#' = blocked, 'x2' / '+3' = wildcard) or tile objects.
        function fromRows(grid) {
            const rows = grid.length, cols = grid[0].length, cells = [];
            for (const row of grid) {
                if (row.length !== cols) throw new RangeError('Ragged board');
                for (const v of row) cells.push(v && typeof v === 'object' ? v : parseToken(v == null ? '.' : v));
            }
            return createBoard(rows, cols, cells);
        }
        // `1 1 2/2 x2 ./# 8 +3` — rows separated by '/', cells by spaces or commas.
        function parse(text) { return fromRows(String(text).trim().split('/').map((row) => row.trim().split(/[\s,]+/))); }
        function serialize(board) {
            const out = [];
            for (let r = 0; r < board.rows; r++) out.push(board.cells.slice(r * board.cols, (r + 1) * board.cols).map(token).join(' '));
            return out.join('/');
        }
        function key(board) {
            let k = '';
            for (const cell of board.cells) k += token(cell) + ',';
            return k;
        }

        function neighbors(board, i) { return gridNeighbors(board.rows, board.cols)[i]; }
        function adjacent(board, a, b) { return neighbors(board, a).includes(b); }

        function mergeResult(src, dst) {
            if (!isTile(src) || !isTile(dst)) return null;
            const handler = merges[src.type + '>' + dst.type];
            return handler ? handler(src, dst) || null : null;
        }
        function canMerge(board, from, to) {
            return Number.isInteger(from) && Number.isInteger(to) && from !== to
                && from >= 0 && to >= 0 && from < board.cells.length && to < board.cells.length
                && adjacent(board, from, to) && mergeResult(board.cells[from], board.cells[to]) !== null;
        }
        function applyMerge(board, move) {
            if (!move || !canMerge(board, move.from, move.to)) throw new RangeError('Illegal merge ' + JSON.stringify(move));
            const cells = board.cells.slice();
            cells[move.to] = mergeResult(board.cells[move.from], board.cells[move.to]);
            cells[move.from] = EMPTY;
            return withCells(board, cells);
        }
        function legalMoves(board) {
            const moves = [];
            for (let from = 0; from < board.cells.length; from++) {
                if (!isTile(board.cells[from])) continue;
                for (const to of neighbors(board, from)) if (mergeResult(board.cells[from], board.cells[to])) moves.push({ from, to });
            }
            return moves;
        }
        function tiles(board) {
            const out = [];
            for (let i = 0; i < board.cells.length; i++) if (isTile(board.cells[i])) out.push(i);
            return out;
        }
        function tileCount(board) {
            let n = 0;
            for (const cell of board.cells) if (isTile(cell)) n++;
            return n;
        }
        // 'won' = exactly one tile; 'dead-end' = several tiles and no legal merge. A
        // 'playing' board may still be unsolvable — only the solver can tell.
        function status(board) {
            const n = tileCount(board);
            if (n === 0) return 'invalid';
            if (n === 1) return 'won';
            return legalMoves(board).length ? 'playing' : 'dead-end';
        }
        function numbersOnly(board) {
            for (const cell of board.cells) if (isTile(cell) && cell.type !== 'num') return false;
            return true;
        }
        // Only numbers and wildcards: the tiles the number invariants understand. Every merge
        // among them leaves a larger number than either it started from.
        function numeric(board) {
            for (const cell of board.cells) if (isTile(cell) && cell.type !== 'num' && !isWildcard(cell)) return false;
            return true;
        }
        // Sum of number tiles; null when other tile types are present (no sum invariant).
        function numberTotal(board) {
            if (!numbersOnly(board)) return null;
            let total = 0;
            for (const cell of board.cells) if (isTile(cell)) total += cell.value;
            return total;
        }
        // Neighbours of the number tile at `i` that it could ever merge with: numbers no larger
        // (larger ones never shrink) and wildcards. Empty cells stay empty, a number cell only
        // grows or empties, and only a wildcard's cell can take a new value, so no other
        // neighbour can ever become a partner.
        function partners(board, i) {
            const v = board.cells[i].value;
            return neighbors(board, i).filter((j) => {
                const c = board.cells[j];
                return isTile(c) && (isWildcard(c) || (c.type === 'num' && c.value <= v));
            });
        }
        // Connected groups of tile cells, optionally treating `without` as removed.
        function tileGroups(board, without) {
            const seen = new Uint8Array(board.cells.length), groups = [];
            for (const start of tiles(board)) {
                if (seen[start] || start === without) continue;
                const group = [start];
                seen[start] = 1;
                for (let k = 0; k < group.length; k++) {
                    for (const j of neighbors(board, group[k])) {
                        if (!seen[j] && j !== without && isTile(board.cells[j])) { seen[j] = 1; group.push(j); }
                    }
                }
                groups.push(group);
            }
            return groups;
        }

        // A connected group of number tiles matching `inGroup`, grown from `start`, and whether
        // a wildcard touches it.
        function numberGroup(board, start, inGroup, seen) {
            const group = [start];
            let touched = false;
            seen.add(start);
            for (let k = 0; k < group.length; k++) {
                for (const j of neighbors(board, group[k])) {
                    const c = board.cells[j];
                    if (!isTile(c)) continue;
                    if (isWildcard(c)) touched = true;
                    else if (!seen.has(j) && c.type === 'num' && inGroup(c.value)) { seen.add(j); group.push(j); }
                }
            }
            return { group, touched };
        }

        // Necessary conditions for solvability. Each returns evidence when a board with at
        // least two tiles can provably never reach a single tile, else null. They are used to
        // prune exact search and to explain hints, so each must be sound under these rules.
        // `numeric` conditions rely on number tiles only growing and only merging with an
        // equal tile or a wildcard; they are skipped when other tile types are present.
        const CONDITIONS = [
            {
                // A number with no possible partner (see `partners`) can never merge.
                id: 'stuck', numeric: true,
                check(board, ts) {
                    for (const i of ts) {
                        if (board.cells[i].type === 'num' && !partners(board, i).length) return { cells: [i], value: board.cells[i].value };
                    }
                    return null;
                },
            },
            {
                // Two equal numbers whose only possible partner is the same tile: whichever merges
                // with it first leaves that cell empty or larger, leaving the other with nothing.
                id: 'rivals', numeric: true,
                check(board, ts) {
                    const claims = new Map();
                    for (const i of ts) {
                        if (board.cells[i].type !== 'num') continue;
                        const v = board.cells[i].value, p = partners(board, i);
                        if (p.length !== 1) continue;
                        const claim = p[0] + ':' + v, prior = claims.get(claim);
                        if (prior !== undefined) return { cells: [prior, i], partner: p[0], value: v };
                        claims.set(claim, i);
                    }
                    return null;
                },
            },
            {
                // The smallest numbers can only merge with each other or a wildcard, and no new
                // ones appear, so a connected group of them that no wildcard touches must pair
                // off within itself: it needs an even count.
                id: 'odd-group', numeric: true,
                check(board, ts) {
                    let min = Infinity;
                    for (const i of ts) if (board.cells[i].type === 'num') min = Math.min(min, board.cells[i].value);
                    const seen = new Set();
                    for (const start of ts) {
                        const c = board.cells[start];
                        if (c.type !== 'num' || c.value !== min || seen.has(start)) continue;
                        const { group, touched } = numberGroup(board, start, (v) => v === min, seen);
                        if (group.length % 2 && !touched) return { cells: group, value: min };
                    }
                    return null;
                },
            },
            {
                // Empty cells are permanent and tiles never move except into a neighbour, so
                // separated groups of tiles can never meet. Holds for every tile type.
                id: 'split', numeric: false,
                check(board) {
                    const groups = tileGroups(board);
                    return groups.length > 1 ? { cells: [].concat(...groups), groups } : null;
                },
            },
            {
                // Numbers below v only merge with equal (hence also below-v) neighbours, so when
                // each one is v halved some number of times it doubles up to exactly v before it
                // can leave its group, and each connected group of below-v numbers must add up to
                // a multiple of v. A group holding any other number (3 doubles past 8) is not
                // checked, and neither is one a wildcard touches, since that could change one of
                // them; no new wildcard can come to touch it. v runs over doublings of the
                // smallest number of each odd part; for the overall smallest it starts at 4×,
                // as 2× is the odd-group rule.
                id: 'subtotal', numeric: true,
                check(board, ts) {
                    let total = 0, plus = 0, boost = 1;
                    const least = new Map();
                    for (const i of ts) {
                        const c = board.cells[i];
                        if (c.type === 'num') {
                            total += c.value;
                            const o = oddPart(c.value);
                            if (!(least.get(o) <= c.value)) least.set(o, c.value);
                        } else if (c.type === 'mul') boost *= c.factor;
                        else plus += c.amount;
                    }
                    const top = (total + plus) * boost, min = Math.min(...least.values());
                    for (const s of [...least.values()].sort((a, b) => a - b)) {
                        for (let v = s * (s === min ? 4 : 2); v <= top; v *= 2) {
                            const seen = new Set();
                            for (const start of ts) {
                                const c = board.cells[start];
                                if (c.type !== 'num' || c.value >= v || seen.has(start)) continue;
                                const { group, touched } = numberGroup(board, start, (x) => x < v, seen);
                                if (touched || !group.every((j) => isPowerOfTwo(v / board.cells[j].value))) continue;
                                const sum = group.reduce((acc, j) => acc + board.cells[j].value, 0);
                                if (sum % v) return { cells: group, sum, below: v };
                            }
                        }
                    }
                    return null;
                },
            },
            {
                // A tile worth half the total can only take part in the final merge, so every
                // other tile must combine without passing through its cell. Needs a fixed
                // total: skipped while a wildcard is on the board.
                id: 'half', numeric: true,
                check(board, ts) {
                    const total = numberTotal(board);
                    if (ts.length < 3 || total === null) return null;
                    for (const i of ts) {
                        if (board.cells[i].value * 2 !== total) continue;
                        const groups = tileGroups(board, i);
                        if (groups.length > 1) return { cells: [i], groups, value: board.cells[i].value, total };
                    }
                    return null;
                },
            },
            {
                // Equal merges and multipliers (powers of two) keep a number's odd part (3 in
                // 12), and an adder merge changes it for one tile only, so it removes at most
                // one of the odd parts on the board. Every number ends in one tile, so each odd
                // part but one needs an adder of its own.
                id: 'odd-parts', numeric: true,
                check(board, ts) {
                    const parts = new Map();
                    let adders = 0;
                    for (const i of ts) {
                        const c = board.cells[i];
                        if (c.type === 'add') adders++;
                        else if (c.type === 'num') {
                            const o = oddPart(c.value);
                            if (!parts.has(o)) parts.set(o, []);
                            parts.get(o).push(i);
                        }
                    }
                    if (parts.size - 1 <= adders) return null;
                    const groups = [...parts.values()].sort((a, b) => b.length - a.length);
                    return { cells: [].concat(...groups.slice(1)), parts: parts.size, adders };
                },
            },
            {
                // With one adder, no multiplier and numbers of two odd parts, the adder has to
                // take all the numbers of one part merged into a single tile, worth their total
                // since only equal merges come before it, and turn it into the other part.
                id: 'adder-sum', numeric: true,
                check(board, ts) {
                    let adder = null;
                    const parts = new Map();
                    for (const i of ts) {
                        const c = board.cells[i];
                        if (c.type === 'mul') return null;
                        if (c.type === 'add') {
                            if (adder) return null;
                            adder = c;
                            continue;
                        }
                        const o = oddPart(c.value);
                        if (!parts.has(o)) parts.set(o, { cells: [], sum: 0 });
                        parts.get(o).cells.push(i);
                        parts.get(o).sum += c.value;
                    }
                    if (!adder || parts.size !== 2) return null;
                    const [[oa, a], [ob, b]] = [...parts.entries()];
                    if (oddPart(a.sum + adder.amount) === ob || oddPart(b.sum + adder.amount) === oa) return null;
                    const few = a.cells.length <= b.cells.length ? a : b;
                    return { cells: few.cells, sum: few.sum, amount: adder.amount, value: few.sum + adder.amount };
                },
            },
            {
                // Equal merges keep the total of the numbers; an adder adds its amount and a
                // multiplier adds the number it meets, (factor − 1) times over, so the last tile is
                // the total plus those gains. With exactly one adder per odd part but one, each
                // adder must take a part's last tile into another part, so no merge makes a new
                // odd part: the last tile, and every number a multiplier meets, has one of the
                // odd parts on the board now, times a power of two. Numbers only grow, so what a
                // multiplier meets is no smaller than the smallest number now, and it can at most
                // multiply the whole total, which bounds the last tile.
                id: 'budget', numeric: true,
                check(board, ts) {
                    const parts = new Set(), factors = [];
                    let total = 0, adders = 0, added = 0, min = Infinity;
                    for (const i of ts) {
                        const c = board.cells[i];
                        if (c.type === 'add') { adders++; added += c.amount; }
                        else if (c.type === 'mul') factors.push(c.factor);
                        else { total += c.value; parts.add(oddPart(c.value)); min = Math.min(min, c.value); }
                    }
                    if (!parts.size || parts.size - 1 !== adders || factors.length > 2) return null;
                    const base = total + added, top = factors.reduce((p, f) => p * f, base);
                    const meets = (v) => v >= min && parts.has(oddPart(v));
                    const gain = (rest, f) => rest > 0 && rest % (f - 1) === 0 && meets(rest / (f - 1));
                    const reach = (rest) => {
                        if (!factors.length) return rest === 0;
                        if (factors.length === 1) return gain(rest, factors[0]);
                        const [f, g] = factors;
                        for (const p of parts) {
                            for (let v = p; (f - 1) * v < rest; v *= 2) if (v >= min && gain(rest - (f - 1) * v, g)) return true;
                        }
                        return false;
                    };
                    for (const q of parts) {
                        for (let last = q; last <= top; last *= 2) if (last >= base && reach(last - base)) return null;
                    }
                    const cells = ts.filter((i) => board.cells[i].type === 'num');
                    return { cells, total, added, factors, parts: [...parts].sort((a, b) => a - b) };
                },
            },
        ].concat(cfg.conditions || []);

        // All failing conditions (`all`) or the first one, in CONDITIONS order.
        function contradictions(board, all) {
            const ts = tiles(board), found = [];
            if (ts.length < 2) return found;
            const plain = numeric(board);
            for (const cond of CONDITIONS) {
                if (cond.numeric && !plain) continue;
                const evidence = cond.check(board, ts);
                if (evidence) {
                    found.push(Object.assign({ id: cond.id }, evidence));
                    if (!all) break;
                }
            }
            return found;
        }
        function findContradiction(board) { return contradictions(board, false)[0] || null; }

        return {
            adjacency: cfg.adjacency, EMPTY, BLOCK, num, mul, add, isWildcard,
            isTile, token, parseToken, createBoard, withCells, fromRows, parse, serialize, key,
            neighbors, adjacent, mergeResult, canMerge, applyMerge, legalMoves,
            tiles, tileCount, status, numbersOnly, numeric, numberTotal, partners, tileGroups,
            contradictions: (board) => contradictions(board, true), findContradiction,
            conditionIds: CONDITIONS.map((c) => c.id),
        };
    }

    function sameMove(a, b) { return !!a && !!b && a.from === b.from && a.to === b.to; }
    function moveKey(m) { return m.from + '>' + m.to; }

    return { EMPTY, BLOCK, num, mul, add, isWildcard, isPowerOfTwo, oddPart, TILE_TYPES, MERGES, ADJACENCY, createRules, DEFAULT: createRules(), sameMove, moveKey };
});
