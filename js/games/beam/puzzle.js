/* Beam's puzzles: a grid of mirrors, one laser in, one way out. Pure, and measured in cells: the game lays
   it out on its canvas. A port is a place on the border: { r, c, side }, with r, c the cell it touches.
   Everyone in a room makes the round's puzzle for themselves from the room's seed, so what `make` answers
   for a seed, round and level must never change (tools/beam/rules-check.js holds it to that). */
(function (root, factory) {
    'use strict';
    const puzzle = factory();
    if (typeof module === 'object' && module.exports) module.exports = puzzle;
    else root.BeamPuzzle = puzzle;
})(typeof window === 'object' ? window : globalThis, function () {
    'use strict';

    const EMPTY = 0, SLASH = 1, BACK = 2;                       // a cell: nothing, / or \
    const U = 0, D = 1, L = 2, R = 3;                           // a side of the grid, or a way to go
    const DR = [-1, 1, 0, 0], DC = [0, 0, -1, 1], OPP = [D, U, R, L];
    const TURN = { [SLASH]: [R, L, D, U], [BACK]: [L, R, U, D] };
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

    const samePort = (a, b) => a && b && a.r === b.r && a.c === b.c && a.side === b.side;
    function ports(N) {
        const out = [];
        for (let c = 0; c < N; c++) out.push({ r: 0, c, side: U }, { r: N - 1, c, side: D });
        for (let r = 0; r < N; r++) out.push({ r, c: 0, side: L }, { r, c: N - 1, side: R });
        return out;
    }
    // Follow a laser: { exit, bounces, path } with the cells it crosses, or null when it never comes out.
    function trace(grid, N, entry) {
        const path = []; let r = entry.r, c = entry.c, dir = OPP[entry.side], bounces = 0;
        for (let step = 0; step <= 4 * N * N; step++) {
            path.push(r * N + c);
            const mirror = grid[r * N + c];
            if (mirror !== EMPTY) { bounces++; dir = TURN[mirror][dir]; }
            const nr = r + DR[dir], nc = c + DC[dir];
            if (nr < 0 || nc < 0 || nr >= N || nc >= N) return { exit: { r, c, side: dir }, bounces, path };
            r = nr; c = nc;
        }
        return null;
    }
    function scatter(N, M, rng) {
        const grid = new Int8Array(N * N), order = Array.from(grid, (_, i) => i);
        for (let j = order.length - 1; j > 0; j--) { const k = (rng() * (j + 1)) | 0; [order[j], order[k]] = [order[k], order[j]]; }
        for (let m = 0; m < M; m++) grid[order[m]] = rng() < 0.5 ? SLASH : BACK;
        return grid;
    }
    // Every laser that comes out somewhere other than where it went in.
    function lasers(grid, N) {
        const out = [];
        for (const entry of ports(N)) { const way = trace(grid, N, entry); if (way && !samePort(way.exit, entry)) out.push({ entry, ...way }); }
        return out;
    }

    // --- anti-metagame laser pick -------------------------------------------------------------
    // So a player can't guess the exit from the start point, we down-weight lasers whose exit
    // port is near the straight-opposite of the entry (the "straight-through" leak). The
    // suppression is SELF-CALIBRATING: measure this (N,M)'s base "distance-to-opposite" profile
    // and flatten it toward its fair share: strong at sparse boards, gentle at dense ones. The
    // base is measured with a FIXED seed → identical on every client, so online stays in sync.
    function ringIndex(p, N) {                  // clockwise ring: top L→R, right T→B, bottom R→L, left B→T
        return p.side === U ? p.c : p.side === R ? N + p.r : p.side === D ? 2 * N + (N - 1 - p.c) : 3 * N + (N - 1 - p.r);
    }
    function offStraight({ entry, exit }, N) {  // how far round the ring the exit is from straight across
        const across = { r: entry.side === U ? N - 1 : entry.side === D ? 0 : entry.r, c: entry.side === L ? N - 1 : entry.side === R ? 0 : entry.c, side: OPP[entry.side] };
        const d = Math.abs(ringIndex(exit, N) - ringIndex(across, N)); return Math.min(d, 4 * N - d);
    }
    const fairShare = (N, d) => ((d === 0 || d === 2 * N) ? 1 : 2) / (4 * N);
    const profiles = {};
    function profile(makeRng, N, M) {
        const key = N + 'x' + M; if (profiles[key]) return profiles[key];
        const rng = makeRng((N * 131 + M * 911 + 20261) >>> 0), share = new Float64Array(2 * N + 1); let total = 0;
        for (let i = 0; i < 1000; i++) for (const laser of lasers(scatter(N, M, rng), N)) { share[offStraight(laser, N)]++; total++; }
        return (profiles[key] = share.map(n => (total ? n / total : 0)));
    }

    // Difficulty is driven by a continuous `level`. The PRIMARY lever is mirror COMPLEXITY (how
    // many mirrors you must memorise: grid size + count). The bounce count stays varied (not tuned
    // to a target); the valid lasers are only weighted so the EXIT can't be read off the entry.
    function size(level) {
        level = Math.max(1, level);
        const N = clamp(2 + Math.floor((level - 1) / 2), 2, 20), cells = N * N;        // 2×2 floor → 20×20 ceiling
        const density = clamp(0.12 + 0.009 * level, 0.12, 0.42);        // grows gently; size + bots carry the difficulty
        return { N, M: clamp(Math.round(cells * density), 1, Math.floor(cells * 0.45)) };
    }
    // The puzzle of a round: { N, grid, mirrors, entry, exit, bounces, path }. `makeRng` is GameBoxCore.rng.make.
    function make(makeRng, seed, round, level) {
        const rng = makeRng((seed + round * 7919) >>> 0), { N, M } = size(level);
        for (let attempt = 0; attempt < 80; attempt++) {
            const grid = scatter(N, M, rng), choices = lasers(grid, N);
            if (!choices.length) continue;
            const base = profile(makeRng, N, M);
            const weights = choices.map((laser) => { const d = offStraight(laser, N); return Math.min(1, fairShare(N, d) / Math.max(base[d], 1e-6)); });
            const target = rng() * weights.reduce((sum, w) => sum + w, 0); let reached = 0;
            const pick = weights.findIndex(w => target <= (reached += w));
            return { N, grid, mirrors: M, ...choices[pick < 0 ? choices.length - 1 : pick] };
        }
        const grid = new Int8Array(N * N), entry = ports(N)[0];         // never seen: a board without a mirror
        return { N, grid, mirrors: 0, entry, ...trace(grid, N, entry) };
    }

    return { EMPTY, SLASH, BACK, U, D, L, R, DR, DC, OPP, samePort, ports, make };
});
