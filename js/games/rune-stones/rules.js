/* Rune Stones: what the runes, cards and shields do, for a board of either side. Pure: no page, no
   sound, chance only from the `rng` handed in. A board is an array of cells, row by row, COLS wide;
   a cell is anything with `el` (its element) and `enhanced`, or null. */
(function (root, factory) {
    'use strict';
    const rules = factory();
    if (typeof module === 'object' && module.exports) module.exports = rules;
    else root.RuneRules = rules;
})(typeof window === 'object' ? window : globalThis, function () {
    'use strict';

    const COLS = 6, RUN = 3, BIG = 5;       // a run of 3 clears; a group of 5 or more is a big one
    const ELEMENTS = ['fire', 'water', 'wood', 'light', 'dark', 'heart'];
    const ATTACK_ELEMENTS = ['fire', 'water', 'wood', 'light', 'dark'];
    const WEIGHTS = { fire: 1, water: 1, wood: 1, light: 1, dark: 1, heart: 0.75 };
    const WEIGHT_TOTAL = ELEMENTS.reduce((s, e) => s + WEIGHTS[e], 0);
    const BALANCE = {
        spinTime: 6, baseDamage: 12, heartHeal: 30, comboStep: 0.25, enhancedMult: 1.5,
    };
    const DUEL = {
        rows: 5, hp: 3000, maxRounds: 30,
        energy: 10, maxHand: 10, drawCost: 1,   // one mixed hand; draw pulls from the current phase's pool
    };
    const SHORTER = 0.7;                        // what a Shorten card does to spin time; a Fast card undoes one

    const int = (rng, lo, hi) => Math.floor(rng() * (hi - lo)) + lo;     // as js/shell-core.js

    // Elemental multiplier grid: RESTRAINT[attacker][defender]. Not a simple triangle, so a
    // grid is clearer to tune. (Water>Fire>Wood>Water, Light<->Dark, Spirit/Steel; Spirit/Steel resist light/dark.)
    const RESTRAINT = {
        water: { water: 1.0, fire: 1.5, wood: 0.5, light: 1.0, dark: 1.0, yao: 1.0, steel: 1.0 },
        fire:  { water: 0.5, fire: 1.0, wood: 1.5, light: 1.0, dark: 1.0, yao: 1.0, steel: 1.0 },
        wood:  { water: 1.5, fire: 0.5, wood: 1.0, light: 1.0, dark: 1.0, yao: 1.0, steel: 1.0 },
        light: { water: 1.0, fire: 1.0, wood: 1.0, light: 1.0, dark: 1.5, yao: 0.5, steel: 1.0 },
        dark:  { water: 1.0, fire: 1.0, wood: 1.0, light: 1.5, dark: 1.0, yao: 0.5, steel: 1.0 },
        yao:   { water: 1.0, fire: 1.0, wood: 1.0, light: 1.0, dark: 1.0, yao: 1.5, steel: 0.5 },
        steel: { water: 1.0, fire: 1.0, wood: 1.0, light: 0.5, dark: 0.5, yao: 1.5, steel: 0.5 },
    };
    function restraint(atk, def) { return (RESTRAINT[atk] && RESTRAINT[atk][def]) || 1; }

    // ---- cards ----

    // Card pools (data-driven). type = phase it's played in; cat = behaviour;
    // cost = energy; weight = draw weight within its pool. Cards are generated so the
    // pool can grow freely. The game gives them their names.
    const CARDS = {};
    (function buildCards() {
        let ord = 0;
        const D = (id, o) => { o.order = ord++; CARDS[id] = o; };
        // ---- DEFENSE POOL (shields the rival's spin must satisfy, + slow) ----
        for (const el of ELEMENTS) {
            D('ban_' + el, { type: 'defense', cost: 2, weight: 2, cat: 'ban', el });
            D('need_' + el, { type: 'defense', cost: 2, weight: 2, cat: 'need', el });
            D('nEnh_' + el, { type: 'defense', cost: 6, weight: 1, cat: 'needEnhEl', el });
        }
        D('ban_rand', { type: 'defense', cost: 2, weight: 4, cat: 'banRand' });
        D('ban_pick', { type: 'defense', cost: 4, weight: 4, cat: 'banPick' });
        D('need_rand', { type: 'defense', cost: 2, weight: 4, cat: 'needRand' });
        D('need_pick', { type: 'defense', cost: 4, weight: 4, cat: 'needPick' });
        D('nEnh_any', { type: 'defense', cost: 4, weight: 6, cat: 'needEnhAny' });
        D('nEnh_rand', { type: 'defense', cost: 6, weight: 2, cat: 'needEnhRand' });
        D('nEnh_pick', { type: 'defense', cost: 8, weight: 2, cat: 'needEnhPick' });
        [[8, 7, 4], [7, 5, 8], [6, 3, 8], [5, 2, 6]].forEach(([n, cost, weight]) => D('cmin' + n, { type: 'defense', cost, weight, cat: 'comboMin', n }));
        [[4, 2, 6], [3, 4, 8], [2, 6, 8], [1, 8, 4]].forEach(([n, cost, weight]) => D('fmax' + n, { type: 'defense', cost, weight, cat: 'firstMax', n }));
        D('slow', { type: 'defense', cost: 3, weight: 15, cat: 'slow' });
        // ---- ATTACK POOL (reshape your board / break shields / more time) ----
        for (const from of ELEMENTS) for (const to of ELEMENTS) if (from !== to) D('tr_' + from + '_' + to, { type: 'enhance', cost: 3, weight: 1, cat: 'transmute', from, to });
        for (const el of ELEMENTS) {
            D('trTo_' + el, { type: 'enhance', cost: 5, weight: 2, cat: 'transToPick', from: el });
            D('trFr_' + el, { type: 'enhance', cost: 5, weight: 2, cat: 'transFromPick', to: el });
            D('ench_' + el, { type: 'enhance', cost: 5, weight: 3, cat: 'enchEl', el });
        }
        D('tr_both', { type: 'enhance', cost: 7, weight: 4, cat: 'transBoth' });
        D('ench_rand', { type: 'enhance', cost: 6, weight: 6, cat: 'enchRand' });
        D('ench_pick', { type: 'enhance', cost: 7, weight: 4, cat: 'enchPick' });
        D('fast', { type: 'enhance', cost: 4, weight: 15, cat: 'fast' });
        D('brk_rand', { type: 'enhance', cost: 5, weight: 10, cat: 'breakRand' });
        D('brk_pick', { type: 'enhance', cost: 8, weight: 5, cat: 'breakPick' });
    })();
    const POOLS = { defense: [], enhance: [] };
    for (const id in CARDS) POOLS[CARDS[id].type].push(id);

    // A card from the pool of one type ('defense' or 'enhance'), by weight.
    function drawCard(rng, type) {
        const ids = POOLS[type];
        let total = 0; for (const id of ids) total += CARDS[id].weight;
        let x = rng() * total;
        for (const id of ids) { x -= CARDS[id].weight; if (x <= 0) return id; }
        return ids[ids.length - 1];
    }
    function startingHand(rng) { return ['defense', 'defense', 'enhance', 'enhance'].map(type => drawCard(rng, type)); }

    // The shield a defence card lays (null for Shorten). `el`: the colour of one that lets you pick, or picks by chance.
    function shieldOf(id, el) {
        const c = CARDS[id];
        switch (c.cat) {
            case 'need': case 'needRand': case 'needPick': return { type: 'element', mode: 'contains', elements: [el || c.el] };
            case 'ban': case 'banRand': case 'banPick': return { type: 'element', mode: 'ban', elements: [el || c.el] };
            case 'needEnhAny': return { type: 'enhanced' };
            case 'needEnhEl': case 'needEnhRand': case 'needEnhPick': return { type: 'enhancedEl', elements: [el || c.el] };
            case 'comboMin': return { type: 'combo', mode: 'min', n: c.n };
            case 'firstMax': return { type: 'firstWave', mode: 'max', n: c.n };
            default: return null;
        }
    }
    function shieldUnmet(shield, stats) {
        if (!shield) return false;
        switch (shield.type) {
            case 'enhanced': return stats.enhancedCleared <= 0;
            case 'enhancedEl': return !shield.elements.some((el) => stats.enhancedEls.has(el));
            case 'combo': return shield.mode === 'min' ? stats.combos < shield.n : stats.combos > shield.n;
            case 'firstWave': return shield.mode === 'min' ? stats.firstWave < shield.n : stats.firstWave > shield.n;
            case 'element':
                if (shield.mode === 'ban') return shield.elements.some((el) => stats.elements.has(el));
                return !shield.elements.every((el) => stats.elements.has(el));
            default: return false;
        }
    }
    function blocked(shields, stats) { return shields.some((s) => shieldUnmet(s, stats)); }
    function sameShield(a, b) { return !!a && !!b && a.type === b.type && a.mode === b.mode && a.n === b.n && (a.elements || []).join(',') === (b.elements || []).join(','); }

    // ---- the board ----

    function randomElement(rng) {
        let x = rng() * WEIGHT_TOTAL;
        for (const el of ELEMENTS) { x -= WEIGHTS[el]; if (x <= 0) return el; }
        return 'fire';
    }

    // The groups a board clears: [{ el, cells }]. `runOf(el)` is how many in a row that element needs.
    function matches(board, runOf) {
        const rows = board.length / COLS, matched = new Array(board.length).fill(false);
        const elAt = i => (board[i] ? board[i].el : null);
        function line(start, step, count) {
            for (let from = 0; from < count;) {
                const el = elAt(start + from * step);
                let to = from + 1; while (to < count && el != null && elAt(start + to * step) === el) to++;
                if (el != null && to - from >= (runOf ? runOf(el) : RUN)) for (let k = from; k < to; k++) matched[start + k * step] = true;
                from = to;
            }
        }
        for (let r = 0; r < rows; r++) line(r * COLS, 1, COLS);
        for (let c = 0; c < COLS; c++) line(c, COLS, rows);
        const groups = [];
        for (let idx = 0; idx < board.length; idx++) {
            if (!matched[idx]) continue;
            const el = board[idx].el, stack = [idx], cells = [];
            matched[idx] = false;
            while (stack.length) {
                const cur = stack.pop();
                cells.push(cur);
                for (const near of [cur - COLS, cur + COLS, cur % COLS ? cur - 1 : -1, cur % COLS < COLS - 1 ? cur + 1 : -1])
                    if (near >= 0 && matched[near] && board[near].el === el) { matched[near] = false; stack.push(near); }
            }
            groups.push({ el, cells });
        }
        return groups;
    }

    // A full board without a match to begin with. `fresh(i)` makes the cell for place i, `element()` its element.
    function fill(board, element, fresh, runOf) {
        for (let i = 0; i < board.length; i++) board[i] = fresh(i);
        for (let turn = 0; turn < 200; turn++) {
            const groups = matches(board, runOf);
            if (!groups.length) break;
            for (const g of groups) for (const i of g.cells) board[i].el = element();
        }
        return board;
    }

    // Empty places fill from above: what is there falls, `fresh(i, above)` makes each new cell, the `above`th
    // over the board's edge. Then one of the new ones becomes an enhanced rune of each element in `forged`.
    function fall(board, fresh, forged, rng) {
        const rows = board.length / COLS, added = [];
        for (let c = 0; c < COLS; c++) {
            let write = rows - 1;
            for (let r = rows - 1; r >= 0; r--) {
                const i = r * COLS + c, w = write * COLS + c;
                if (board[i] == null) continue;
                if (w !== i) { board[w] = board[i]; board[i] = null; }
                write--;
            }
            for (let r = write, above = 1; r >= 0; r--, above++) { board[r * COLS + c] = fresh(r * COLS + c, above); added.push(r * COLS + c); }
        }
        for (const el of forged) {
            if (!added.length) break;
            const cell = board[added.splice(int(rng, 0, added.length), 1)[0]];
            cell.el = el; cell.enhanced = true;
        }
    }

    // What a spin did, from the groups it cleared: [{ el, count, enhanced, wave }].
    function spinResult(groups) {
        const stats = { combos: groups.length, firstWave: 0, enhancedCleared: 0, elements: new Set(), enhancedEls: new Set() };
        let dmg = 0, heal = 0;
        for (const g of groups) {
            if (g.wave === 0) stats.firstWave++;
            stats.enhancedCleared += g.enhanced;
            stats.elements.add(g.el);
            if (g.enhanced > 0) stats.enhancedEls.add(g.el);
            const worth = g.count + g.enhanced * (BALANCE.enhancedMult - 1);
            if (g.el === 'heart') heal += worth * BALANCE.heartHeal; else dmg += worth * BALANCE.baseDamage;
        }
        const comboMult = groups.length ? 1 + BALANCE.comboStep * (groups.length - 1) : 0;
        return { stats, dmg: Math.round(dmg * comboMult), heal: Math.round(heal * comboMult) };
    }

    // ---- what cards do to a board ----

    function transmute(board, from, to) { for (const cell of board) if (cell && cell.el === from) cell.el = to; }
    function enchantRandom(board, n, rng) {
        const plain = [];
        board.forEach((cell, i) => { if (cell && !cell.enhanced) plain.push(i); });
        for (; n > 0 && plain.length; n--) board[plain.splice(int(rng, 0, plain.length), 1)[0]].enhanced = true;
    }

    return { COLS, BIG, ELEMENTS, ATTACK_ELEMENTS, BALANCE, DUEL, SHORTER, CARDS, restraint, drawCard, startingHand,
        shieldOf, blocked, sameShield, randomElement, matches, fill, fall, spinResult, transmute, enchantRandom };
});
