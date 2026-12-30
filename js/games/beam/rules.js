/* Beam's match: how long a round's parts last, who loses a life, when it is over, how the shared
   difficulty drifts, and how strong a CPU is. Pure: `random` is Math.random or a seeded one.
   A match is the room's `game`; `tally`, `nextRound` and `walkover` answer the changes to write to the room
   (tools/beam/rules-check.js). */
(function (root, factory) {
    'use strict';
    const rules = factory(typeof module === 'object' && module.exports ? require('./puzzle.js') : root.BeamPuzzle);
    if (typeof module === 'object' && module.exports) module.exports = rules;
    else root.BeamRules = rules;
})(typeof window === 'object' ? window : globalThis, function (P) {
    'use strict';
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

    // ---- a round's clock ----
    // Long online matches gradually speed up so they always resolve: after ACCEL_START
    // rounds, memorize + answer times shrink each round (memorize faster than answer),
    // with NO floor. If a match somehow drags to SUDDEN_DEATH_ROUND, even a tie starts
    // costing a life: a guaranteed end.
    const ANSWER_SEC = 6.0, RESULT_SEC = 1.25, ACCEL_START = 10, MEMO_DECAY = 0.95, ANSWER_DECAY = 0.96, SUDDEN_DEATH_ROUND = 50;
    // Seconds of each part of a round: { count, memo, answer, replay, result }.
    function clock(round, puzzle) {
        const faster = decay => (round <= ACCEL_START ? 1 : Math.pow(decay, round - ACCEL_START));
        return {
            count: round <= 1 ? 3 : 2,
            memo: clamp(1.2 + 0.12 * (puzzle.bounces + puzzle.mirrors), 1.2, 3.2) * faster(MEMO_DECAY),
            answer: ANSWER_SEC * faster(ANSWER_DECAY),
            replay: 0.5 + 0.09 * puzzle.bounces,
            result: RESULT_SEC,
        };
    }
    const PARTS = [['memorize', 'memo'], ['answer', 'answer'], ['reveal', 'replay'], ['result', 'result']];
    // The part of the round `sec` seconds after it began, and the seconds into it (`ts`).
    function phaseAt(times, sec) {
        if (sec < times.count) return { phase: 'countdown', remain: times.count - sec };
        let ts = sec - times.count;
        for (const [phase, length] of PARTS) { if (ts < times[length]) return { phase, ts }; ts -= times[length]; }
        return { phase: 'await' };
    }

    // ---- difficulty ----
    // A shared "centre" level that drifts with the group's results, plus per-round jitter. Steps are
    // multiplicative (bigger strides at higher difficulty) and lean slightly lenient (down a touch faster than up).
    const LEVEL_MIN = 1, LEVEL_MAX = 38, START_LEVEL = 5;    // level 1 → 2×2 (floor), level 37 → 20×20 (ceiling)
    const levelUp = c => clamp(c * 1.05 + 0.5, LEVEL_MIN, LEVEL_MAX), levelDown = c => clamp((c - 0.7) / 1.07, LEVEL_MIN, LEVEL_MAX);
    const centreOf = game => (game.center != null ? game.center : START_LEVEL);
    // Standard median: the middle value, or the AVERAGE of the two middle values for an even count.
    function median(values) {
        const a = values.slice().sort((x, y) => x - y), m = a.length >> 1;
        return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
    }
    // Opening difficulty trails the field: the CPU strengths' median, nudged down a little, so the
    // first rounds aren't brutal (then the shared adaptive level drifts from there). No CPUs → START_LEVEL.
    function openingLevel(strengths) { return strengths.length ? clamp(Math.floor(median(strengths) * 0.85), LEVEL_MIN, LEVEL_MAX) : START_LEVEL; }

    // ---- CPUs ----
    // Each CPU has a STRENGTH s; its correct-rate on a puzzle of difficulty L is a negative-logistic:
    // P = 1 / (1 + e^(-BOT_K*(s - L))): far below its strength → ~100%, far above → ~0%, equal → 50%.
    // Difficulty is a 16-notch scale (4 tiers × 4 steps); each notch sets the CPUs' [mean, std]. Solo sets ONE
    // notch for all 3 rivals (and records a best placement per notch); online sets a notch PER CPU.
    // A small BOT_K + modest spread keeps most rounds a genuine contest (no "A always right, B always wrong" split).
    const BOT_K = 0.7;
    const NOTCHES = [
        [2.4, 0.5], [3.0, 0.6], [3.6, 0.7], [4.2, 0.8],         // easy
        [5.1, 0.9], [5.7, 1.0], [6.4, 1.1], [7.1, 1.2],         // normal
        [8.3, 1.3], [9.3, 1.4], [10.3, 1.5], [11.3, 1.6],       // hard
        [12.6, 1.7], [13.7, 1.8], [14.8, 1.9], [16.0, 2.0],     // insane
    ];
    const NOTCH_MAX = NOTCHES.length - 1, TIERS = ['easy', 'normal', 'hard', 'insane'];
    const notch = n => clamp(n | 0, 0, NOTCH_MAX);
    const tier = n => TIERS[Math.floor(notch(n) / 4)];
    function strength(n, random) {
        const [mean, std] = NOTCHES[notch(n)], u = 1 - random(), v = 1 - random();
        return clamp(mean + std * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v), Math.max(1, mean - 2.5 * std), mean + 2.5 * std);
    }
    // The port a CPU of this strength taps.
    function botPort(puzzle, power, level, random) {
        if (random() < 1 / (1 + Math.exp(-BOT_K * (power - level)))) return puzzle.exit;
        const wrong = P.ports(puzzle.N).filter(p => !P.samePort(p, puzzle.entry) && !P.samePort(p, puzzle.exit));
        return wrong.length ? wrong[(random() * wrong.length) | 0] : puzzle.exit;
    }

    // ---- lives and places ----
    const alive = (game, ids) => ids.filter(id => (game.alive || {})[id] !== false);

    // Settle a round. `ids` is everyone in join order, `here(id)` whether they are still connected.
    function tally(game, ids, here, exit) {
        const hp = { ...game.hp }, living = { ...game.alive }, ranks = { ...game.rankByUid }, results = {};
        const before = alive(game, ids), present = before.filter(here), gone = before.filter(id => !here(id));
        for (const id of present) results[id] = P.samePort((game.answers || {})[id], exit) ? 1 : 0;
        const wrong = present.filter(id => !results[id]), mixed = wrong.length > 0 && wrong.length < present.length;
        // Only MIXED rounds deal damage (all-hit or all-miss is harmless), but in sudden death
        // (a very long match) even a tie drains every survivor, to force an end.
        const hurt = mixed ? wrong : game.round >= SUDDEN_DEATH_ROUND ? present : [];
        for (const id of hurt) hp[id] = (hp[id] || 0) - 1;
        const out = hurt.filter(id => hp[id] <= 0).concat(gone);        // who left the room or dropped is out at once
        const remaining = before.filter(id => !out.includes(id)), over = remaining.length <= 1, winner = (over && remaining[0]) || null;
        for (const id of out) { living[id] = false; ranks[id] = remaining.length + 1; }     // out in the same round is a tie (1, 2, 2, 4)
        if (winner) ranks[winner] = 1;
        // Aim for a modest minority to miss. Too many → easier; too few → harder:
        //   easier if misses >= ceil(N/2)   (e.g. N=8 → 4+)
        //   harder if misses <= floor(N/5)  (e.g. N=8 → 0–1)
        //   else hold                       (e.g. N=8 → 2–3, the sweet spot)
        // Using misses (not HP losses) makes an all-wrong round correctly read as "too hard".
        let center = centreOf(game);
        if (present.length >= 2) {
            if (wrong.length >= Math.ceil(present.length / 2)) center = levelDown(center);
            else if (wrong.length <= Math.floor(present.length / 5)) center = levelUp(center);
        }
        return {
            'game.hp': hp, 'game.alive': living, 'game.results': results, 'game.revealedRound': game.round, 'game.rankByUid': ranks,
            'game.center': center, 'game.settledRound': game.round,
            // Publish the pending result so a replacement host can finish the reveal.
            'game.pending': over ? { winner, endReason: gone.length ? 'left' : 'normal' } : null,
        };
    }
    function nextRound(game, random) {
        const center = centreOf(game), spread = center * 0.1 + 0.5;     // scales with the centre (min ±0.5)
        return { 'game.round': game.round + 1, 'game.level': clamp(center + (random() * 2 - 1) * spread, LEVEL_MIN, LEVEL_MAX),
            'game.answers': {}, 'game.results': {}, 'game.revealedRound': 0, 'game.pending': null };
    }
    // The end of a match whose result was pending.
    function finish(pending) {
        return { 'game.status': 'over', 'game.winner': pending.winner || null, 'game.endReason': pending.endReason || 'normal', status: 'lobby' };
    }
    // Everyone but (at most) one of those still in it has gone: the match ends now. Null while it goes on.
    function walkover(game, ids, here) {
        const before = alive(game, ids), present = before.filter(here), winner = present[0] || null;
        if (present.length > 1 || before.length < 2) return null;
        const living = { ...game.alive }, ranks = { ...game.rankByUid }; let place = before.length;
        for (const id of before) if (id !== winner) { living[id] = false; ranks[id] = place--; }
        if (winner) ranks[winner] = 1;
        return { 'game.alive': living, 'game.rankByUid': ranks, ...finish({ winner, endReason: 'left' }) };
    }

    return { SUDDEN_DEATH_ROUND, START_LEVEL, NOTCH_MAX, clock, phaseAt, openingLevel, tier, strength, botPort, tally, nextRound, finish, walkover };
});
