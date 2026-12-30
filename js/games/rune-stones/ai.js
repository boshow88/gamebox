/* Rune Stones: the computer rival. It has a board, a hand and energy like yours, really spins, and reasons
   about what cards DO: changing the costs, counts or weights in rules.js only changes what it happens to
   draw. There is no cap on how many cards it plays; a weaker level chooses worse, not fewer.
   Pure, like rules.js. Each turn is handed what the rival may know and answers what it did. */
(function (root, factory) {
    'use strict';
    const ai = factory(typeof module === 'object' && module.exports ? require('./rules.js') : root.RuneRules);
    if (typeof module === 'object' && module.exports) module.exports = ai;
    else root.RuneAI = ai;
})(typeof window === 'object' ? window : globalThis, function (R) {
    'use strict';
    const { COLS, ELEMENTS, ATTACK_ELEMENTS, CARDS, DUEL } = R;

    // Difficulty, the ONLY place to tune the rival.
    //   beamW / beamD   beam-search width × depth for the real spin at baseline spin time.
    //                   Tuned so with NO cards played, average combos land at ~2 (easy) /
    //                   ~4 (normal) / ~7 (hard). Fast cards grow it, your Shorten shrinks it.
    //   evalW / evalD   beam used only to JUDGE card plays. Bigger = it foresees more
    //                   accurately which shields it can out-spin vs. must break.
    //   skill           quality of its choices (card + target). 1 = always the best option;
    //                   lower = more often takes a weaker (but still helpful) play / target.
    const LEVELS = {
        easy:   { beamW: 1,  beamD: 2,  evalW: 2, evalD: 4, skill: 0.2  },
        normal: { beamW: 3,  beamD: 5,  evalW: 3, evalD: 5, skill: 0.6  },
        hard:   { beamW: 10, beamD: 11, evalW: 6, evalD: 8, skill: 0.97 },
    };
    const int = (rng, lo, hi) => Math.floor(rng() * (hi - lo)) + lo;     // as js/shell-core.js
    const clone = board => board.map(cell => (cell ? { el: cell.el, enhanced: cell.enhanced } : null));
    const plainCell = rng => ({ el: R.randomElement(rng), enhanced: false });

    function newBoard(rng) { return R.fill(new Array(COLS * DUEL.rows), () => R.randomElement(rng), () => plainCell(rng)); }

    // ---- spinning ----

    // Let a board clear itself out (it changes); answers what the spin was worth.
    function resolve(board, rng) {
        const cleared = [];
        for (let wave = 0; wave < 40; wave++) {
            const groups = R.matches(board); if (!groups.length) break;
            const forged = [];
            for (const g of groups) {
                let enhanced = 0; for (const i of g.cells) { if (board[i].enhanced) enhanced++; board[i] = null; }
                cleared.push({ el: g.el, count: g.cells.length, enhanced, wave });
                if (g.cells.length >= R.BIG) forged.push(g.el);
            }
            R.fall(board, () => plainCell(rng), forged, rng);
        }
        return R.spinResult(cleared);
    }
    function neighbours(i) {
        const c = i % COLS, out = [];
        if (i >= COLS) out.push(i - COLS); if (i < COLS * (DUEL.rows - 1)) out.push(i + COLS);
        if (c > 0) out.push(i - 1); if (c < COLS - 1) out.push(i + 1);
        return out;
    }
    // Beam-search core: keep the `width` best drag-path prefixes at each of `depth` steps,
    // scoring each prefix by the spin it would produce (combos first, then damage, never a
    // shield-blocked one). Returns the best spin's result and the board it settles to.
    function search(board, shields, width, depth, rng) {
        let paths = board.map((_, i) => ({ board, at: i })), best = null;
        for (let d = 0; d < depth; d++) {
            const longer = [];
            for (const path of paths) for (const next of neighbours(path.at)) {
                const moved = clone(path.board); [moved[path.at], moved[next]] = [moved[next], moved[path.at]];
                const settled = clone(moved), result = resolve(settled, rng);
                const key = (R.blocked(shields, result.stats) ? -1e9 : 0) + result.stats.combos * 1000 + result.dmg;
                if (!best || key > best.key) best = { key, result, settled };
                longer.push({ key, board: moved, at: next });
            }
            paths = longer.sort((x, y) => y.key - x.key).slice(0, width);
        }
        return best;
    }
    // How far it looks tracks its spin time: timeMult 1 is the calibrated baseline (no cards → ~2/4/7
    // combos). Clamped so stacks can't explode the search (depth floor 2 lets the easy level's short
    // spin actually land fewer combos).
    function reach(width, depth, timeMult) {
        const m = Math.max(0.3, Math.min(2.2, timeMult));
        return [Math.max(1, Math.round(width * m)), Math.max(2, Math.round(depth * (0.7 + 0.3 * m)))];
    }
    // The real spin: { board (settled), stats, dmg, heal }. A blocked one still answers what it would have done.
    function spin({ rng, level, board, shields, timeMult }) {
        const { beamW, beamD } = LEVELS[level], best = search(board, shields, ...reach(beamW, beamD, timeMult), rng);
        return { board: best.settled, ...best.result };
    }
    // What a spin from here would be worth (a blocked one is awful). Used to rank card plays.
    function judge({ board, shields, timeMult }, level, rng) {
        const { evalW, evalD } = LEVELS[level], [width, depth] = reach(evalW, evalD, timeMult);
        const { result } = search(board, shields, Math.max(2, width), Math.max(4, depth), rng);
        return R.blocked(shields, result.stats) ? -1e6 + result.stats.combos : result.dmg + result.heal * 0.3;
    }

    // ---- its hand ----

    // Draw a little to vary its options: keep drawing while it has no affordable card of this phase, plus
    // a small tendency for extra variety, but always leave energy to actually play. Returns the energy left.
    function draw(hand, type, energy, rng) {
        for (let guard = 0; guard < 6 && energy > DUEL.drawCost + 2; guard++) {
            const canAct = hand.some((id) => CARDS[id].type === type && CARDS[id].cost <= energy);
            if (canAct && rng() > 0.35) break;
            if (hand.length >= DUEL.maxHand) {      // drop one to cycle: prefer the other phase's, else the priciest
                let drop = hand.findIndex((id) => CARDS[id].type !== type);
                if (drop < 0) drop = hand.reduce((m, id, i) => (CARDS[id].cost > CARDS[hand[m]].cost ? i : m), 0);
                hand.splice(drop, 1);
            }
            hand.push(R.drawCard(rng, type)); energy -= DUEL.drawCost;
        }
        return energy;
    }
    // The best of a sorted list, or, the less skill the more often, any of it.
    const choose = (list, level, rng) => (rng() < LEVELS[level].skill ? list[0] : list[int(rng, 0, list.length)]);

    // ---- defence ----

    // Defence-card value given your board: demand the colour you're short on, forbid the one
    // you're flooded with, prize hard combo / first-wave / enhanced gates.
    function defenceValue(c, count, cells, round) {
        const scarce = ATTACK_ELEMENTS.slice().sort((x, y) => count[x] - count[y]), low = scarce[0], high = scarce[scarce.length - 1];
        switch (c.cat) {
            case 'need': return { v: 40 + (cells / 6 - count[c.el]) * 6, el: c.el };
            case 'ban': return { v: 40 + (count[c.el] - cells / 6) * 6, el: c.el };
            case 'needRand': case 'needPick': return { v: 55, el: low };
            case 'banRand': case 'banPick': return { v: 55, el: high };
            case 'needEnhAny': return { v: 60 };
            case 'needEnhEl': return { v: 58, el: c.el };
            case 'needEnhRand': case 'needEnhPick': return { v: 62, el: low };
            case 'comboMin': return { v: 35 + c.n * 9 };
            case 'firstMax': return { v: 80 - c.n * 10 };
            case 'slow': return { v: 48 + Math.min(12, round * 2) };
            default: return { v: 0 };
        }
    }
    // Draw, then play defence cards onto you while energy lasts: shields that read off your board (`target`)
    // and Shorten. `hand` changes. Answers { shields, slows }: the caller shows them when the attack begins.
    function defend({ rng, level, hand, target, round }) {
        let energy = draw(hand, 'defense', DUEL.energy, rng), slows = 0;
        const shields = [], laid = shield => shields.some((s) => R.sameShield(s, shield));
        const count = {}; for (const el of ELEMENTS) count[el] = 0;
        for (const cell of target) if (cell) count[cell.el]++;
        for (let guard = 0; guard < 8; guard++) {
            const options = [];
            hand.forEach((id, at) => {
                const c = CARDS[id]; if (c.type !== 'defense' || c.cost > energy) return;
                const value = defenceValue(c, count, target.length, round);
                if (value.v > 0) options.push({ at, id, v: value.v, el: value.el });
            });
            if (!options.length) break;
            const pick = choose(options.sort((x, y) => y.v - x.v), level, rng), id = pick.id;
            if (CARDS[id].cat === 'slow') slows++;
            else {
                let el = pick.el;
                if (el && rng() > LEVELS[level].skill) el = ATTACK_ELEMENTS[int(rng, 0, ATTACK_ELEMENTS.length)];   // weak: wrong target
                let shield = R.shieldOf(id, el);
                if (el && laid(shield)) {   // colour already covered → shift to a free one, else drop
                    const free = ATTACK_ELEMENTS.map((e) => R.shieldOf(id, e)).filter((s) => !laid(s));
                    shield = free.length ? free[int(rng, 0, free.length)] : null;
                }
                if (shield && !laid(shield)) shields.push(shield);
            }
            energy -= CARDS[id].cost; hand.splice(pick.at, 1);
            if (energy < 2) break;      // a little slack is left
        }
        return { shields, slows };
    }

    // ---- attack ----

    // Every way to play one attack card from `now` ({ board, shields, timeMult }), each as what it leads to.
    function plays(id, now, rng) {
        const c = CARDS[id], faster = { ...now, timeMult: now.timeMult / R.SHORTER };
        const reshaped = change => { const board = clone(now.board); change(board); return { ...now, board }; };
        const turned = (from, to) => reshaped((board) => R.transmute(board, from, to));
        const enchanted = el => reshaped((board) => { let n = 3; for (const cell of board) if (n && cell && cell.el === el && !cell.enhanced) { cell.enhanced = true; n--; } });
        const others = el => ELEMENTS.filter((e) => e !== el);
        switch (c.cat) {
            case 'fast': return [faster];
            case 'breakRand': case 'breakPick': {
                const broken = now.shields.map((_, i) => ({ ...now, shields: now.shields.filter((__, k) => k !== i) }));
                return now.timeMult < 1 ? broken.concat(faster) : broken;   // break can also undo a Shorten
            }
            case 'enchRand': return [reshaped((board) => R.enchantRandom(board, 3, rng))];
            case 'enchEl': return [enchanted(c.el)];
            case 'enchPick': return ELEMENTS.map(enchanted);
            case 'transmute': return [turned(c.from, c.to)];
            case 'transToPick': return others(c.from).map((to) => turned(c.from, to));
            case 'transFromPick': return others(c.to).map((from) => turned(from, c.to));
            case 'transBoth': {   // its most-abundant colour as source, any target
                const count = {}; for (const cell of now.board) if (cell) count[cell.el] = (count[cell.el] || 0) + 1;
                const from = ELEMENTS.slice().sort((x, y) => (count[y] || 0) - (count[x] || 0))[0];
                return others(from).map((to) => turned(from, to));
            }
            default: return [];
        }
    }
    // Draw, then play attack cards: each time it simulates every way it could play each affordable card
    // (break one of your shields, change its own board, or spin longer) and plays one that raises its
    // expected damage, for as long as one does. `hand` changes. Answers the board, shields and spin time
    // it goes into its spin with, and the cards `played`.
    function prepare({ rng, level, hand, board, shields, timeMult }) {
        let energy = draw(hand, 'enhance', DUEL.energy, rng), now = { board: clone(board), shields, timeMult };
        const played = [];
        for (let guard = 0; guard < 12; guard++) {
            const base = judge(now, level, rng), least = base > 0 ? base * 0.12 + 10 : 1, options = [];
            hand.forEach((id, at) => {
                if (CARDS[id].type !== 'enhance' || CARDS[id].cost > energy) return;
                let best = null;
                for (const then of plays(id, now, rng)) {
                    const gain = judge(then, level, rng) - base;
                    if (!best || gain > best.gain) best = { at, id, then, gain };
                }
                if (best && best.gain >= least) options.push(best);
            });
            if (!options.length) break;
            const pick = choose(options.sort((x, y) => y.gain - x.gain), level, rng);
            now = pick.then;
            energy -= CARDS[pick.id].cost; played.push(pick.id); hand.splice(pick.at, 1);
        }
        return { ...now, played };
    }

    return { LEVELS, newBoard, defend, prepare, spin };
});
