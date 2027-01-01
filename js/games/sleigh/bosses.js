/**
 * Sleigh Express — the bosses (simulation only, driven by js/games/sleigh/world.js, whose
 * night routes say which fights where and under what name).
 *
 * A boss keeps a fixed distance ahead of the sleigh, over open ground, its own arena or,
 * for a fight over its district (the route's `over`), the district itself (buildings
 * and towers stay, no chimney gets a ring, a few birds but no aircraft come). One weak point
 * lights at a time and can be shot from anywhere; its ring shrinks with time: perfect
 * LIT_PERFECT seconds after it lights. A hit closes that weak point and the next lights
 * after GAP; a miss leaves it lit. There is no time limit: the boss falls or the sleigh
 * does. The ice dragon has two bars of health (`first`, then `hp`), fighting
 * differently on each.
 *
 * Attacks come straight down the route toward the sleigh or hang still, so a dodge is
 * "be somewhere else when it arrives". The ice dragon is the exception: on its first
 * bar its lunge steers a little after the sleigh until close, on its
 * second its beam follows the sleigh, slower than the sleigh can fly, and its wisps
 * steer after it until they close in. Each volley
 * leaves room within reach of the sleigh, keeping in mind the volley still on its way,
 * and volleys cover the whole flying band (which rises with the district, run.lift) so
 * no height is a haven.
 */
(function (root) {
    'use strict';
    // A ring's timing grades: green within WIN_BEFORE / WIN_AFTER of the perfect moment,
    // gold within PERFECT_T, rainbow within RAINBOW_T (about four times tighter).
    var LIT_PERFECT = 1.55, WIN_BEFORE = 0.34, WIN_AFTER = 0.3, PERFECT_T = 0.11, RAINBOW_T = 0.025, GAP = 0.9;
    function grade(t) { return Math.abs(t) <= RAINBOW_T ? 'rainbow' : Math.abs(t) <= PERFECT_T ? 'perfect' : 'window'; }
    // The flying box; must match world.js (tools/sleigh/rules-check.js checks).
    var X_MAX = 22, Y_MIN = 6, Y_MAX = 28;
    // How fast a pilot is counted on to move across when lining up with a gap: about half
    // the sleigh's top speed, leaving room for reaction and easing in.
    var SIDESTEP = 10;
    // Soldiers stand at most SOLDIER_STEP apart (2 × 1.3 wide, so too close to slip
    // between) out to SOLDIER_SPAN either side, leaving two openings OPENING[0]..OPENING[1]
    // across with at least one soldier between them.
    var SOLDIER_STEP = 2.9, SOLDIER_SPAN = 26.1, OPENING = [6.2, 8.6];

    function range(r, a, b) { return a + r() * (b - a); }
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    function ramp(b, slow, fast) { return slow - (slow - fast) * (1 - b.hp / b.max); }
    // The flying band, raised with the district's rooftops.
    function lo(run) { return Y_MIN + (run.lift || 0); }
    function hi(run) { return Y_MAX + (run.lift || 0); }
    // Somewhere the sleigh can reach before the next volley lands, kept clear of it.
    function safeSpot(run, b, reach) {
        return { x: clamp(run.x + range(b.rng, -reach, reach), -X_MAX + 2, X_MAX - 2), y: clamp(run.y + range(b.rng, -reach * 0.7, reach * 0.7), lo(run) + 2, hi(run) - 2) };
    }
    // A volley of about `count` across the band, clear of one safe spot up to `reach`
    // away. It spreads a little past the band's edges (more pieces to match), so the
    // edges are as crowded as the middle rather than half as.
    function scatter(run, b, kind, count, size, closing, clearR, reach) {
        var safe = safeSpot(run, b, reach || 4), out = (kind === 'icicle' ? ICICLE_HALF : size) + 0.5, h = hi(run) - lo(run);
        count = Math.round(count * (2 * X_MAX + 2 * out) * (h + 2 * out) / (2 * X_MAX * h));
        for (var i = 0, tries = 0; i < count && tries < count * 8; tries++) {
            var x = range(b.rng, -X_MAX - out, X_MAX + out), y = range(b.rng, lo(run) - out, hi(run) + out);
            if (Math.hypot(x - safe.x, y - safe.y) < clearR) continue;
            run.hazards.push(projectile(b, kind, x, y, b.z - 6, run.speed - closing, size));
            i++;
        }
    }
    function block(b, x, y, size, vz) {
        return { kind: 'block', shape: 'box', x: x, y: y, z: b.z - 6, vz: vz, hx: size, hy: size, hz: size, tint: Math.floor(b.rng() * 6), spin: b.rng() * 6 };
    }
    // A wall of separate toy blocks across the whole band, with slits too narrow for even
    // the sleigh's small size but enough to glimpse what follows. Three openings of 2×2
    // blocks that never touch, even at a corner, each with at least a whole row and
    // column of blocks between it and the wall's edges, so none sits at the band's edge.
    // No boss throws it at present; it is kept for a stronger one (the wind-up teddy
    // dropped it to be gentler).
    var LATTICE_X = 3.6, LATTICE_Y = 3.4, LATTICE_HALF = 1.65, LATTICE_NX = 13, LATTICE_NY = 7;
    var OPENINGS = [[2, 2], [2, 2], [2, 2]];
    function lattice(run, b, vz) {
        var nx = LATTICE_NX, ny = LATTICE_NY, x0 = -LATTICE_X * (nx - 1) / 2, y0 = lo(run) + 0.4, id = Math.floor(b.rng() * 1e9);
        // Place the openings one by one, each at a random spot inside the outer ring of
        // blocks (columns 2..nx-3, rows 1..ny-2) a block's width from every other; when
        // one no longer fits, start the layout over.
        var hole, placed = 0;
        for (var attempt = 0; attempt < 30 && placed < OPENINGS.length; attempt++) {
            hole = new Array(nx * ny).fill(false); placed = 0;
            OPENINGS.forEach(function (s) {
                var spots = [];
                for (var ci = 2; ci + s[0] <= nx - 2; ci++) for (var cj = 1; cj + s[1] <= ny - 1; cj++) spots.push([ci, cj, b.rng()]);
                spots.sort(function (p, q) { return p[2] - q[2]; });
                var spot = spots.find(function (p) {
                    for (var i = p[0] - 1; i <= p[0] + s[0]; i++) for (var j = p[1] - 1; j <= p[1] + s[1]; j++) {
                        if (i >= 0 && i < nx && j >= 0 && j < ny && hole[i * ny + j]) return false;
                    }
                    return true;
                });
                if (!spot) return;
                for (var a = spot[0]; a < spot[0] + s[0]; a++) for (var c = spot[1]; c < spot[1] + s[1]; c++) hole[a * ny + c] = true;
                placed++;
            });
        }
        for (var i = 0; i < nx; i++) for (var j = 0; j < ny; j++) {
            if (hole[i * ny + j]) continue;
            var h = block(b, x0 + i * LATTICE_X, y0 + j * LATTICE_Y, LATTICE_HALF, vz);
            h.lattice = id; h.still = true;
            run.hazards.push(h);
        }
    }
    // RAILS_AFTER seconds behind its towers, two rails of blocks right across the band (4.4
    // thick): one about where the sleigh flies, the other well above or below it, leaving
    // room between and around them. Towers and rails stand on a grid of whole blocks
    // (BLOCK across) whose outermost columns and rows sit astride the band's edges, half
    // in and half out, so one at an edge never looks like it leaves room beyond it; a
    // rail is RAIL_BLOCKS whole blocks long, a tower whole blocks tall.
    var RAILS_AFTER = 0.9, RAIL_HALF = 2.2, BLOCK = 2 * RAIL_HALF, RAIL_BLOCKS = 13;
    function gridRows(run) {
        var rows = [];
        for (var y = lo(run); y <= hi(run) + 1e-9; y += BLOCK) rows.push(y);
        return rows;
    }
    function gridColumns() {
        var columns = [];
        for (var x = -X_MAX; x <= X_MAX + 1e-9; x += BLOCK) columns.push(x);
        return columns;
    }
    // The block wall hides much of the view and pins the way through to its openings, so
    // it comes with room either side: it waits until whatever came before will be past
    // the sleigh WALL_CALM before the wall gets there (WALL_CLOSING), and nothing more
    // is thrown until it has.
    var WALL_CALM = 1.5, WALL_CLOSING = 18;
    // When (boss time) the last of what the boss has thrown will be past the sleigh, and
    // how long a wall takes to reach it (both with half a unit to spare for the sleigh).
    function clearAt(run, b) {
        return run.hazards.reduce(function (t, h) {
            var reach = h.hz || h.r || 0;
            return h.boss && h.z + reach > run.z - 0.5 ? Math.max(t, b.time + (h.z + reach - run.z + 0.5) / (run.speed - h.vz)) : t;
        }, b.time);
    }
    function wallTravel(b) { return (b.dist - 6 - LATTICE_HALF - 0.5) / WALL_CLOSING; }
    // The bear's aimed blocks: their size and how fast they close in.
    var AIMED_HALF = 1.8, AIMED_CLOSING = 24, AIMED_EVERY = 0.5;
    function rails(run, b) {
        var rows = gridRows(run), near = run.y + range(b.rng, -1.5, 1.5);
        var first = rows.reduce(function (p, y) { return Math.abs(y - near) < Math.abs(p - near) ? y : p; }, rows[0]);
        var others = rows.filter(function (y) { return Math.abs(y - first) >= 2 * BLOCK - 1e-9; });
        var second = others[Math.floor(b.rng() * others.length)];
        [first, second].forEach(function (y) {
            run.hazards.push({ kind: 'rail', shape: 'box', x: 0, y: y, z: b.z - 6, vz: run.speed - 18, hx: RAIL_BLOCKS * RAIL_HALF, hy: RAIL_HALF, hz: RAIL_HALF, seed: Math.floor(b.rng() * 1e6) });
        });
    }
    // The mech snowman hovers MECH_HOVER below the band's floor, so its body stands across
    // the band at any height. Its grid barrage: machined snowballs on every other point
    // of a checkerboard drawn afresh for each barrage (`gridWave`): true squares, anywhere
    // from GRID_CELL[0] to GRID_CELL[1] across, shifted by any amount, and spread a square
    // past the band on every side so it always covers the band whole; the balls GRID_FILL
    // of a square's side, closing at GRID_CLOSING. Each wave of a barrage is on the points the
    // last left empty, with GRID_CLEAR between the back of one and the front of the next
    // as they reach the sleigh (so the gap allows for how thick they are). Its sweep: a line of them SWEEP_STEP apart (SWEEP_R,
    // too close to slip between), a column up the whole band and past it sliding across at
    // SWEEP_SPEED as it closes at SWEEP_CLOSING, so it ends up where it was aimed (`end`),
    // anywhere across the band (`sweep` can also slide a row up or down, unused for now).
    var MECH_HOVER = 9, GRID_CELL = [5.8, 8.6], GRID_FILL = 0.45, GRID_CLOSING = 16, GRID_CLEAR = 0.77;
    var SWEEP_R = 1.5, SWEEP_STEP = 2.9, SWEEP_SPEED = 6, SWEEP_CLOSING = 16, SWEEP_AGAIN = 0.9;
    function gridWave(b) {
        var cw = range(b.rng, GRID_CELL[0], GRID_CELL[1]), ch = cw;
        return { cw: cw, ch: ch, ox: b.rng() * cw, oy: b.rng() * ch, parity: b.rng() < 0.5 ? 0 : 1, r: GRID_FILL * Math.min(cw, ch), id: Math.floor(b.rng() * 1e9) };
    }
    function grid(run, b, g) {
        for (var i = 0; -X_MAX - g.cw + g.ox + i * g.cw <= X_MAX + g.cw; i++) for (var j = 0; lo(run) - g.ch + g.oy + j * g.ch <= hi(run) + g.ch; j++) {
            if ((i + j) % 2 !== g.parity) continue;
            var ball = projectile(b, 'ironball', -X_MAX - g.cw + g.ox + i * g.cw, lo(run) - g.ch + g.oy + j * g.ch, b.z - 6, run.speed - GRID_CLOSING, g.r);
            ball.cell = [i, j]; ball.wave = g.id;
            run.hazards.push(ball);
        }
    }
    // A sweep along `axis` ('x': a column sliding across; 'y': a row sliding up or down)
    // the way `dir`, to end at `end`.
    function sweep(run, b, axis, dir, end) {
        var t = (b.z - 6 - run.z) / SWEEP_CLOSING, from = end - dir * SWEEP_SPEED * t, id = Math.floor(b.rng() * 1e9);
        var a = axis === 'x' ? lo(run) - SWEEP_R : -X_MAX - SWEEP_R, z = axis === 'x' ? hi(run) + SWEEP_R : X_MAX + SWEEP_R;
        for (var p = a; p <= z + 1e-9; p += SWEEP_STEP) {
            run.hazards.push({ kind: 'ironball', shape: 'sphere', x: axis === 'x' ? from : p, y: axis === 'x' ? p : from, z: b.z - 6, vz: run.speed - SWEEP_CLOSING, r: SWEEP_R, glide: true,
                vx: axis === 'x' ? dir * SWEEP_SPEED : 0, vy: axis === 'y' ? dir * SWEEP_SPEED : 0, axis: axis, end: end, column: id, spin: b.rng() * 6 });
        }
    }
    function projectile(b, kind, x, y, z, vz, size) {
        if (kind === 'icicle') return { kind: kind, shape: 'box', x: x, y: y, z: z, vz: vz, hx: ICICLE_HALF, hy: ICICLE_HALF, hz: 2.4 };
        return { kind: kind, shape: 'sphere', x: x, y: y, z: z, vz: vz, r: size, spin: b.rng() * 6 };
    }
    // The dragon's mouth, relative to its origin (models.js dragonBody), how long
    // it takes aim (BEAM_AIM) and burns (BEAM_BURN), and how fast its beam swings after
    // the sleigh while it takes aim and while it burns. With
    // it come SHAFTS thinner shafts of ice (SHAFT_R) whose places are fixed when the
    // warning starts; they never move.
    // The ice dragon is drawn and hits at DRAGON_SCALE times its model (its mouth, body and
    // lunge box with it).
    var DRAGON_SCALE = 1.2, MOUTH = scaled([[0, 3.6, -9.8]], DRAGON_SCALE)[0], BEAM_AIM = 1.8, BEAM_BURN = 2, BEAM_AIM_SPEED = 2.8, BEAM_BURN_SPEED = 2.2, ICICLE_HALF = 1, SHAFTS = 3, SHAFT_R = 0.78;
    // Icicles a second, and seconds between beams and between wisps, unhurt to nearly
    // beaten (all thinned once the first night became the way in: the dragon still
    // presses hardest, but most players should see its dawn).
    var ICICLE_RATE = [10.2, 17.85], BEAM_EVERY = [9, 6.5], WISP_EVERY = [3.6, 2.2];
    function shaftSpots(run, b) {
        var spots = [];
        for (var tries = 0; spots.length < SHAFTS && tries < 60; tries++) {
            var p = { x: range(b.rng, -X_MAX + 1, X_MAX - 1), y: range(b.rng, lo(run) + 1, hi(run) - 1) };
            if (Math.hypot(p.x - run.x, p.y - run.y) < 5 || spots.some(function (q) { return Math.hypot(q.x - p.x, q.y - p.y) < 6; })) continue;
            spots.push(p);
        }
        return spots;
    }
    // Whether (x, y, z) is inside a burning beam or shaft: the beam runs from the dragon's
    // mouth back past the sleigh, the shafts from just in front of the dragon.
    function burning(b, x, y, z) {
        var beam = b && b.beam;
        if (!beam || b.time < beam.fire) return false;
        if (z < mouth(b)[2] && Math.abs(x - beam.x) < BEAM_R && Math.abs(y - beam.y) < BEAM_R) return true;
        return z < b.z - 4 && beam.shafts.some(function (s) { return Math.abs(x - s.x) < SHAFT_R && Math.abs(y - s.y) < SHAFT_R; });
    }
    // The black sleigh is drawn and hits at RIVAL_SCALE times the sleigh model; its charge
    // rushes back along the route at CHARGE_SPEED, its presents at PRESENT_SPEED. It flies
    // closer than the other bosses, so its coal closes more slowly (COAL_CLOSING), taking
    // about as long to arrive as the dragon's icicles.
    var RIVAL_SCALE = 1.7, RIVAL_HALF = [1.8 * RIVAL_SCALE, 1.3 * RIVAL_SCALE], RIVAL_DIST = 52, CHARGE_SPEED = 50, PRESENT_SPEED = 47, COAL_CLOSING = 24;
    // The dragon's first bar: big moves in turn (never two lunges running), with a thinner
    // stream of icicles (ICICLE_FIRST a second) between and through them. Ice twisters:
    // columns TWISTER_HALF across from the ground to far above the band (TWISTER_TOP),
    // a couple in a row, each set down near where the sleigh is and coming straight on.
    // A lunge: a warning, then
    // a rush back along the route at LUNGE_SPEED (faster than the black sleigh's charge),
    // steering after the sleigh at up to LUNGE_TURN until LUNGE_COMMIT away, its body
    // DRAGON_HALF across around DRAGON_MID above its origin. Between bars it rests
    // BAR_REST.
    // Wing slashes on both bars, one now and then rather than in volleys (SLASH_EVERY
    // seconds apart, unhurt to nearly beaten, on each bar; on the first only in its calm
    // spells, CALM): each a flat blade of ice
    // flashed from a wing that flies down the route (closing at SLASH_CLOSING), a line
    // SLASH_W either side of its middle and SLASH_LEN either way: so long its ends are
    // never in sight. They are not aimed at the sleigh but fall around it: each passes
    // anywhere up to SLASH_NEAR from where the sleigh was as it left, evenly (so only
    // now and then right through it, and the band's edges are no safer than its
    // middle), at any angle but along the way it was flying. Its cut lingers
    // SLASH_LINGER where it passed (`trail` behind the blade), so crossing the line just
    // after the blade goes by hurts too.
    var ICICLE_FIRST = [4.6, 7.65], TWISTER_HALF = 2.2, TWISTER_CLOSING = 16, TWISTER_TOP = 40;
    var SLASH_EVERY = [[1.65, 1.18], [2.65, 2]], SLASH_CLOSING = 38, SLASH_LEN = 140, SLASH_W = 0.42, SLASH_NEAR = 6, SLASH_LINGER = 0.18;
    function slash(b, run, events) {
        var heading = Math.atan2(run.vy, run.vx), moving = Math.hypot(run.vx, run.vy) > 2, a = 0;
        for (var tries = 0; tries < 8; tries++) { a = range(b.rng, 0, Math.PI); if (!moving || Math.abs(Math.sin(a - heading)) > 0.5) break; }
        var d = range(b.rng, -SLASH_NEAR, SLASH_NEAR), x = clamp(run.x, -X_MAX, X_MAX), y = clamp(run.y, lo(run), hi(run));
        b.flashSide = -b.flashSide; b.flashAt = b.time;
        run.hazards.push({ kind: 'slash', shape: 'line', x: x - Math.sin(a) * d, y: y + Math.cos(a) * d, ax: Math.cos(a), ay: Math.sin(a), len: SLASH_LEN, w: SLASH_W,
            z: b.z - 6, vz: run.speed - SLASH_CLOSING, hz: 0.3, trail: SLASH_LINGER * SLASH_CLOSING, aimed: true });
        events.push({ type: 'throw', what: 'slash' });
        var every = SLASH_EVERY[b.bar - 1];
        b.slashAt = b.time + ramp(b, every[0], every[1]) * range(b.rng, 0.7, 1.3);
    }
    var LUNGE_SPEED = 63, LUNGE_TURN = 5.6, LUNGE_COMMIT = 18, DRAGON_HALF = scaled([[3.2, 2.6]], DRAGON_SCALE)[0], DRAGON_MID = DRAGON_SCALE, DRAGON_BODY = scaled([[-10, 7]], DRAGON_SCALE)[0], BAR_REST = 2.4;
    function toward(v, goal, step) { return v + clamp(goal - v, -step, step); }
    // The second night's last boss: the Frost Phoenix, a great ice bird over open snow at
    // dawn, hovering high and swaying, with two bars of health; on the second it is reborn
    // in ice fire (brighter, quicker). Nothing it throws is aimed at the sleigh: each move
    // covers the whole band and leaves a way through that has to be read. In turn, never
    // the same twice running, with calm spells between (BIRD_CALM, per bar, unhurt to
    // nearly beaten):
    // - a frost-fire pinwheel: PIN_LAYERS layers PIN_EVERY apart, each PIN_SPOKES spokes
    //   (`spoke`, lines PIN_W either side) from where it is out past the band, evenly round,
    //   closing at PIN_CLOSING, each layer turned PIN_TURN on from the last (one way or the
    //   other), so where they pass the sleigh the spokes sweep round and the way through is
    //   to keep in a gap between two as it turns (more spokes once reborn);
    // - a crystal curtain: CURTAIN_WAVES walls of falling ice crystals CURTAIN_EVERY apart,
    //   taller than the band and right across it, closing at CURTAIN_CLOSING, each with one
    //   opening, the first within CURTAIN_NEAR across of the sleigh, the openings following a
    //   gentle curve (`curtainPath`) that drifts from wall to wall at up to CURTAIN_DRIFT, so
    //   the way through sweeps across and has to be followed, wide at the way in and easing
    //   narrower, then slowly wider again (`curtainWidth`);
    // - FANS sweeps (per bar) of big glowing ice feathers FAN_EVERY apart, each FAN_FEATHERS feathers
    //   fanning out from its breast to land FAN_GAP apart along a line right across the
    //   band (flat, standing or slanted, never the same way twice running) through anywhere
    //   in it, not where the sleigh is, closing at FAN_CLOSING;
    // - reborn only, frost comets: COMET_VOLLEYS volleys, each of COMETS spots anywhere in
    //   the band (COMET_APART apart, picked without regard to the sleigh), at which, COMET_WARN
    //   after it rears back glowing, crystals of COMET_R fly, closing at COMET_CLOSING,
    //   COMET_AGAIN between.
    // Throughout, big glowing icicles (`crystal`, RAIN_RATE a second, more once reborn)
    // drift slowly in from any side, RAIN_DRIFT across over their way, to cross the band
    // anywhere, every spot of it (and a margin round it) as likely as any other, so no spot
    // is a haven. Reborn, its calms shorten
    // and its curtains drift faster. It is drawn and hits at BIRD_SCALE times its model.
    var BIRD_DIST = 57, BIRD_CALM = [[0.55, 0.45], [0.3, 0.25]], BIRD_SCALE = 2.1;
    var PIN_LAYERS = 12, PIN_EVERY = 0.45, PIN_SPOKES = [4, 5], PIN_W = 0.75, PIN_LEN = 40, PIN_TURN = 0.3, PIN_CLOSING = 27;
    var CURTAIN_WAVES = [9, 10], CURTAIN_EVERY = 0.6, CURTAIN_GAP = [14, 9.5, 11.5], CURTAIN_NARROW = 0.4, CURTAIN_DRIFT = [7, 8], CURTAIN_BEND = [14, 20], CURTAIN_NEAR = 7, CURTAIN_CLOSING = 22.5, CURTAIN_SPAN = 26;
    var FANS = [6, 7], FAN_EVERY = 0.45, FAN_FEATHERS = 18, FAN_GAP = 2.9, FAN_CLOSING = 19, FEATHER_R = 1.25;
    var COMETS = 7, COMET_VOLLEYS = 6, COMET_R = 1.7, COMET_APART = 10, COMET_WARN = 0.85, COMET_AGAIN = 0.5, COMET_CLOSING = 27;
    var RAIN_RATE = [[9, 11], [16, 19]], RAIN_CLOSING = 25, RAIN_DRIFT = [2.5, 5], CRYSTAL_R = 1, BIRD_MOVES = { pinwheel: 1.5, curtain: 1.2, fans: 1, comets: 1 };
    var FAN_WAYS = [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4];
    function featherSweep(b, run, events) {
        var ways = FAN_WAYS.filter(function (a) { return a !== b.fanWay; }), a = b.fanWay = ways[Math.floor(b.rng() * ways.length)];
        var from = [b.x, b.y - 0.7, b.z - 6.5], t = (from[2] - run.z) / FAN_CLOSING;
        var px = range(b.rng, -X_MAX + 2, X_MAX - 2), py = range(b.rng, lo(run) + 2, hi(run) - 2);
        for (var k = -(FAN_FEATHERS - 1) / 2; k <= (FAN_FEATHERS - 1) / 2; k++) {
            var tx = px + Math.cos(a) * k * FAN_GAP, ty = py + Math.sin(a) * k * FAN_GAP;
            run.hazards.push({ kind: 'feather', shape: 'sphere', x: from[0], y: from[1], z: from[2], vz: run.speed - FAN_CLOSING, r: FEATHER_R,
                glide: true, vx: (tx - from[0]) / t, vy: (ty - from[1]) / t, spin: Math.atan2(ty - from[1], tx - from[0]) });
        }
        events.push({ type: 'throw', what: 'feathers' });
    }
    function cometVolley(b, run, events) {
        var spots = [];
        for (var tries = 0; spots.length < COMETS && tries < 300; tries++) {
            var s = { x: range(b.rng, -X_MAX + 1, X_MAX - 1), y: range(b.rng, lo(run) + 1, hi(run) - 1) };
            if (spots.some(function (p) { return Math.hypot(p.x - s.x, p.y - s.y) < COMET_APART; })) continue;
            spots.push(s);
        }
        b.comets = { fire: b.time + COMET_WARN, spots: spots };
        events.push({ type: 'aim', comets: true });
    }
    function pinwheel(b, run, k) {
        var p = b.pin, n = PIN_SPOKES[b.bar - 1];
        for (var i = 0; i < n; i++) {
            var a = p.turn + p.dir * k * PIN_TURN + i * Math.PI * 2 / n, half = PIN_LEN / 2;
            run.hazards.push({ kind: 'spoke', shape: 'line', x: p.x + Math.cos(a) * half, y: p.y + Math.sin(a) * half, z: b.z - 6, vz: run.speed - PIN_CLOSING, hz: 0.4,
                ax: Math.cos(a), ay: Math.sin(a), len: half, w: PIN_W, hub: [p.x, p.y], pin: p.id, layer: k, axle: i === 0 });
        }
    }
    // A curtain's opening follows a gentle curve from wall to wall: a stretch of a sine wave
    // CURTAIN_BEND high, starting at `at` (heading inward from near a side), its slope never
    // more than the opening may drift between walls; narrowed till every wall's opening is
    // well inside the band (CURTAIN_ROOM), and held there if it still would not be.
    var CURTAIN_ROOM = X_MAX - 1 - CURTAIN_GAP[0] / 2;
    function curtainPath(c, k) { return clamp(c.at + c.amp * (Math.sin(c.ph + k * c.step) - Math.sin(c.ph)), -CURTAIN_ROOM, CURTAIN_ROOM); }
    function curtainCurve(b, run, bar) {
        var most = CURTAIN_DRIFT[bar] * CURTAIN_EVERY, slope = range(b.rng, 0.75, 1);
        var c = { at: clamp(run.x + range(b.rng, -CURTAIN_NEAR, CURTAIN_NEAR), -CURTAIN_ROOM, CURTAIN_ROOM), amp: range(b.rng, CURTAIN_BEND[0], CURTAIN_BEND[1]), ph: b.rng() * Math.PI * 2,
            n: (b.curtain ? b.curtain.n : 0) + 1, id: 0, walls: CURTAIN_WAVES[bar] };
        var way = Math.abs(c.at) > X_MAX / 2 ? -Math.sign(c.at) * Math.sign(Math.cos(c.ph)) : b.rng() < 0.5 ? -1 : 1;
        var fits = function () {
            for (var k = 0; k < CURTAIN_WAVES[bar]; k++) if (Math.abs(c.at + c.amp * (Math.sin(c.ph + k * c.step) - Math.sin(c.ph))) > CURTAIN_ROOM) return false;
            return true;
        };
        c.step = way * most / c.amp * slope;
        for (var tries = 0; tries < 12 && !fits(); tries++) {
            c.step = -c.step;
            if (fits()) break;
            c.amp *= 0.8;
        }
        c.gap = c.at;
        return c;
    }
    // The opening of wall `k` of `n`: CURTAIN_GAP[0] across at the first, easing to CURTAIN_GAP[1]
    // at the wall about CURTAIN_NARROW of the way along, then slowly out to CURTAIN_GAP[2] at the
    // last.
    function curtainWidth(k, n) {
        var m = clamp(Math.round(CURTAIN_NARROW * (n - 1)), 1, n - 2), ease = function (v) { return (1 - Math.cos(Math.PI * v)) / 2; };
        return k <= m ? CURTAIN_GAP[0] + (CURTAIN_GAP[1] - CURTAIN_GAP[0]) * ease(k / m) : CURTAIN_GAP[1] + (CURTAIN_GAP[2] - CURTAIN_GAP[1]) * ease((k - m) / (n - 1 - m));
    }
    function curtainWall(b, run) {
        var c = b.curtain, h = hi(run) + 2, half = curtainWidth(c.id, c.walls) / 2;
        [[-CURTAIN_SPAN, c.gap - half], [c.gap + half, CURTAIN_SPAN]].forEach(function (p) {
            if (p[1] - p[0] < 0.5) return;
            run.hazards.push({ kind: 'curtain', shape: 'box', x: (p[0] + p[1]) / 2, y: h / 2, z: b.z - 6, vz: run.speed - CURTAIN_CLOSING, hx: (p[1] - p[0]) / 2, hy: h / 2, hz: 0.5, h: h,
                curtain: c.n, wall: c.id, gapAt: c.gap, seed: Math.floor(b.rng() * 1e6) });
        });
    }
    // The second night's gingerbread man, over open snow with the town at a distance,
    // fluttering about on little wings with a hop. His three sweets each come on their own
    // clock (GINGER_EVERY, unhurt to nearly beaten, give or take a fifth; his canes far
    // more often and far less evenly, CANE_EVERY), so they cross one another all the time
    // rather than taking turns: MINIS little gingerbread men on little wings, let go one
    // after another over about MINI_TIME, spread about one spot, where the sleigh was as
    // the first left (MINI_SPREAD), each swaying across and up and down about its line
    // (MINI_SWAY) with a quicker flutter on top (MINI_JITTER, a `jitter`), so they flit
    // every which way, closing slowly enough to be followed (MINI_CLOSING); a squeeze of
    // his bottle of syrup in his right hand, or of the piping bag of cream in his left, each
    // on its own clock (and a second crossing it SYRUP_CROSS later once he is hurt, at a
    // well different slant): a ribbon of it, SYRUP_DROPS drops SYRUP_R round let go
    // one after another over SYRUP_TIME, each closing at SYRUP_CLOSING to its place along
    // a line SYRUP_LEN long through a spot within SYRUP_NEAR of where the sleigh was, at any
    // slant, waving SYRUP_WAVE either side of it, too close together to slip between, so
    // the ribbon sweeps across from one end to the other as it comes: get off its line, or
    // cross it where it has already passed; and small candy canes one at a time, not at the
    // sleigh but each flying straight in to spin like a propeller (CANE_SPIN, either way at
    // random) about a spot anywhere in the band or up to CANE_MARGIN outside it, every spot as
    // likely as any other, so no place is safer than another, CANE_LEN either side of its
    // middle, CANE_W thick, its crook a curl CANE_HOOK round at one end (`hook`): watch
    // which way each will lie when it gets there and be off its line.
    var GINGER_DIST = 48, GINGER_SCALE = 1.35, GINGER_EVERY = { minis: [5.2, 4], syrup: [3.8, 2.85], cream: [3.8, 2.85], canes: [0.53, 0.35] }, GINGER_FIRST = { minis: 1, syrup: 2.4, cream: 4.4, canes: 1.8 };
    var MINIS = 10, MINI_TIME = 3.6, MINI_R = 0.8, MINI_CLOSING = 9.8, MINI_SWAY = [3, 1.7, 1.2], MINI_JITTER = [0.9, 0.7, 2.6], MINI_SPREAD = [11, 7];
    var SYRUP_DROPS = 44, SYRUP_R = 0.75, SYRUP_TIME = 1.2, SYRUP_CLOSING = 22, SYRUP_LEN = 54, SYRUP_NEAR = 2.5, SYRUP_WAVE = 1.6, SYRUP_CROSS = 0.7;
    var CANE_EVERY = [0.35, 1.65], CANE_MARGIN = 3, CANE_LEN = 5.4, CANE_W = 0.48, CANE_HOOK = 1.55, CANE_SPIN = 0.7, CANE_CLOSING = 15;
    // A flock of his little men, let go one at a time by `release` (a flock may still be
    // coming as the next sets out).
    function gingerlings(b, run, events) {
        b.flocks.push({ at: [clamp(run.x, -X_MAX, X_MAX), clamp(run.y, lo(run), hi(run))], left: MINIS, next: b.time, id: Math.floor(b.rng() * 1e9) });
        events.push({ type: 'throw', what: 'gingerlings' });
    }
    function release(b, run) {
        b.flocks = b.flocks.filter(function (f) { flit(b, run, f); return f.left > 0; });
    }
    function flit(b, run, f) {
        while (f.left > 0 && b.time >= f.next) {
            var cx = clamp(f.at[0] + range(b.rng, -MINI_SPREAD[0], MINI_SPREAD[0]), -X_MAX, X_MAX), cy = clamp(f.at[1] + range(b.rng, -MINI_SPREAD[1], MINI_SPREAD[1]), lo(run), hi(run)), ph = b.rng() * 6.28, ph2 = b.rng() * 6.28;
            var fq = MINI_SWAY[2] * range(b.rng, 0.8, 1.2), f2 = MINI_JITTER[2] * range(b.rng, 0.8, 1.2);
            run.hazards.push({ kind: 'gingerling', shape: 'sphere', x: cx + MINI_SWAY[0] * Math.sin(ph) + MINI_JITTER[0] * Math.sin(ph2), y: cy + MINI_SWAY[1] * Math.cos(ph) + MINI_JITTER[1] * Math.cos(ph2),
                z: b.z - 4, vz: run.speed - MINI_CLOSING, r: MINI_R, weave: true, cx: cx, cy: cy, wx: MINI_SWAY[0], wy: MINI_SWAY[1], freq: fq, ph: ph,
                jitter: { wx: MINI_JITTER[0], wy: MINI_JITTER[1], freq: f2, ph: ph2 }, age: 0, aimed: true, spin: ph, flock: f.id });
            f.left--;
            f.next += MINI_TIME / (MINIS - 1) * range(b.rng, 0.4, 1.6);
        }
    }
    // A squeeze of syrup (or of cream, `kind`): its ribbon's spot and slant are set as it
    // starts pouring (`pour`); `after` a crossing one starts.
    function syrup(b, run, events, after, kind) {
        var a = range(b.rng, 0, Math.PI), last = b.ribbons.filter(function (r) { return r.kind === kind; }).pop();
        if (last) { for (var tries = 0; tries < 30 && Math.abs(Math.sin(a - last.slant)) < 0.85; tries++) a = range(b.rng, 0, Math.PI); }
        b.ribbons.push({ start: b.time + (after || 0), slant: a, way: b.rng() < 0.5 ? -1 : 1, wave: b.rng() * 6.28, i: 0, id: Math.floor(b.rng() * 1e9), kind: kind });
        if (!after) events.push({ type: 'throw', what: kind });
    }
    function pour(b, run) {
        b.ribbons = b.ribbons.filter(function (r) {
            while (r.i < SYRUP_DROPS && b.time >= r.start + r.i * SYRUP_TIME / (SYRUP_DROPS - 1)) {
                if (!r.i) {
                    r.at = [clamp(run.x, -X_MAX, X_MAX) + range(b.rng, -SYRUP_NEAR, SYRUP_NEAR), clamp(run.y, lo(run), hi(run)) + range(b.rng, -SYRUP_NEAR, SYRUP_NEAR)];
                    b.squeeze = b.squeeze || {};
                    b.squeeze[r.kind] = { start: b.time, end: b.time + SYRUP_TIME };
                }
                var u = r.way * (r.i / (SYRUP_DROPS - 1) - 0.5) * SYRUP_LEN, w = SYRUP_WAVE * Math.sin(r.wave + r.i * 0.3);
                var tx = r.at[0] + Math.cos(r.slant) * u - Math.sin(r.slant) * w, ty = r.at[1] + Math.sin(r.slant) * u + Math.cos(r.slant) * w;
                var from = [b.x + (r.kind === 'cream' ? -3 : 3) * b.scale, b.y - 0.5 * b.scale, b.z - 2], t = (from[2] - run.z) / SYRUP_CLOSING;
                run.hazards.push({ kind: r.kind, shape: 'sphere', x: from[0], y: from[1], z: from[2], vz: run.speed - SYRUP_CLOSING, r: SYRUP_R, glide: true, vx: (tx - from[0]) / t, vy: (ty - from[1]) / t,
                    ribbon: r.id, rank: r.i, turn: r.slant, at: r.at, aimed: true });
                r.i++;
            }
            return r.i < SYRUP_DROPS;
        });
    }
    function cane(b, run, events) {
        var x0 = clamp(run.x, -X_MAX, X_MAX), y0 = clamp(run.y, lo(run), hi(run));
        var s = [range(b.rng, -X_MAX - CANE_MARGIN, X_MAX + CANE_MARGIN), range(b.rng, lo(run) - CANE_MARGIN, hi(run) + CANE_MARGIN)];
        var from = [b.x + (b.rng() < 0.5 ? -1 : 1) * 3 * b.scale, b.y - 0.5 * b.scale, b.z - 3], t = (from[2] - run.z) / CANE_CLOSING, a = b.rng() * Math.PI;
        run.hazards.push({ kind: 'cane', shape: 'line', x: from[0], y: from[1], z: from[2], vz: run.speed - CANE_CLOSING, hz: CANE_W, glide: true, vx: (s[0] - from[0]) / t, vy: (s[1] - from[1]) / t,
            len: CANE_LEN, w: CANE_W, hook: CANE_HOOK, turn: a, twirl: (b.rng() < 0.5 ? -1 : 1) * CANE_SPIN, ax: Math.cos(a), ay: Math.sin(a), at: [x0, y0] });
        events.push({ type: 'throw', what: 'cane' });
    }
    function iceCrystal(b, run) {
        var out = CRYSTAL_R + 0.5, tx = range(b.rng, -X_MAX - out, X_MAX + out), ty = range(b.rng, lo(run) - out, hi(run) + out);
        var a = b.rng() * Math.PI * 2, d = range(b.rng, RAIN_DRIFT[0], RAIN_DRIFT[1]), x = tx - Math.cos(a) * d, y = ty - Math.sin(a) * d, z = b.z - 6, t = (z - run.z) / RAIN_CLOSING;
        run.hazards.push({ kind: 'crystal', shape: 'sphere', x: x, y: y, z: z, vz: run.speed - RAIN_CLOSING, r: CRYSTAL_R, glide: true, vx: (tx - x) / t, vy: (ty - y) / t, spin: b.rng() * 6 });
    }
    function scaled(points, k) { return points.map(function (p) { return p.map(function (v) { return v * k; }); }); }
    // The second night's bird squad, over the countryside: its own leader, a great golden
    // eagle crowned with holly, with a pair of each of the districts' birds about it, one
    // either side: owls on top (OWL_AT), sparrows, starlings, crows and geese (SQUAD: kind,
    // place, size, side), weak at the eagle's crown and breast and the sparrows (SQUAD_WEAK), keeping SQUAD_DIST give or take SQUAD_SWAY. Each
    // of its moves is one kind of bird's own. In turn, never the same twice running (weighted
    // by SQUAD_MOVES, SQUAD_COUNT of each, the more once hurt, SQUAD_AGAIN apart, never two at
    // the same moment), each set off so that its first reaches the sleigh SQUAD_GAP after
    // the last of the one before has gone by (`squadClear`, `squadTravel`), so no two moves
    // ever arrive together and none is needed to bridge another:
    // - murmurations of starlings, small clouds of CLOUD_BIRDS (`squadbird`, `weave` hazards
    //   each fluttering CLOUD_SWAY about its own place in an ellipse CLOUD_RX by CLOUD_RY,
    //   spread CLOUD_DEPTH deep) drifting across the band at CLOUD_DRIFT (its middle a
    //   `drift`), each from the other side from the last, so each ends up anywhere in the
    //   band and the way out is away from where it is heading; every SPARROW_EVERY-th of the
    //   run is instead a little flock of sparrows straight at the sleigh (`sparrows`);
    // - V formations of geese (`squadbird`), V_BIRDS each, the arms spreading back from the
    //   point any of the four ways, V_SPACING apart (loosely, as live birds fly: V_LOOSE),
    //   the point anywhere in the band or up to V_MARGIN outside it, every spot as likely as
    //   any other and none chasing the sleigh, so every place is as dangerous as any other
    //   and the way out is past a point rather than across an arm;
    // - a mob of crows after the sleigh (`mob`);
    // - or owls swooping without a sound (`owl`).
    // The mech bird squad sends clouds and Vs too (MB_COUNT of them, MB_AGAIN apart), in tin
    // (`mechstarling`, `mechgoose`), its clouds a rigid lattice (MECH_GRID, centred on the
    // middle) rather than a flutter. Clouds and Vs fly in from SQUAD_FAR ahead, out of the
    // haze like any bird, a cloud taking CLOUD_TIME to get here and a V V_TIME.
    var SQUAD_DIST = 51, SQUAD_SWAY = 3, SQUAD_GAP = [0.6, 0.4], SQUAD_FAR = 130;
    var OWL_AT = [4.6, 7.6, 0.5], SQUAD = [['eagle', [0, 0, 0], 4.5, 0]].concat([['owl', OWL_AT, 1.6], ['sparrow', [9.2, 6.6, 1], 1.4], ['starling', [12, 3, 1.5], 1.2], ['crow', [11, -1.2, 2], 1.3], ['goose', [8, -5, 1], 1.8]]
        .reduce(function (all, p) { return all.concat([-1, 1].map(function (side) { return [p[0], [side * p[1][0], p[1][1], p[1][2]], p[2], side]; })); }, []));
    function owlPlace(b, side) { return [b.x + side * OWL_AT[0], b.y + OWL_AT[1], b.z + OWL_AT[2]]; }
    var SQUAD_WEAK = [[0, 4.3, -3.7], [0, 0, -3.3], [-9.2, 6.6, -0.1], [9.2, 6.6, -0.1]];
    var CLOUD_BIRDS = 22, CLOUD_RX = 4, CLOUD_RY = 2.9, CLOUD_SWAY = 0.8, CLOUD_FREQ = [2, 3.2], CLOUD_DRIFT = 6, CLOUD_R = 0.6, CLOUD_TIME = 3.4, CLOUD_DEPTH = 3;
    var V_BIRDS = 9, V_SPACING = 2.6, V_SPREAD = 0.6, V_R = 1, V_TIME = 2.4, V_LOOSE = [0.7, 0.2, 1.4], V_MARGIN = 2;
    var SQUAD_MOVES = { cloud: 1, vee: 1, mob: 1.1, owl: 1 }, SQUAD_COUNT = { cloud: [11, 14], vee: [17, 22], mob: [7, 9], owl: [7, 8] }, SQUAD_AGAIN = { cloud: 0.2, vee: 0.16, mob: 0.25, owl: 0.42 }, MECH_GRID = 1.5;
    var MB_COUNT = { cloud: [36, 42], vee: [25, 33] }, MB_AGAIN = { cloud: 0.104, vee: 0.117 };
    var MOB_R = 0.75, MOB_LAT = 8, MOB_TURN = 11, MOB_COMMIT = 9, MOB_CLOSING = 24, MOB_LEAD = 0.2, MOB_OFF = 2.5;
    // A little flock of sparrows, as the districts' are: SPARROW_FLOCK of them SPARROW_R round,
    // packed within SPARROW_SPREAD of their middle (across, up and down, in depth), flying in
    // together from SQUAD_FAR straight at where the sleigh is as they set off, from anywhere
    // across the band, arriving in SPARROW_TIME: get out of their way.
    var SPARROW_EVERY = 4, SPARROW_FLOCK = [6, 9], SPARROW_R = 0.45, SPARROW_SPREAD = [2.4, 1.4, 2], SPARROW_TIME = 3.1;
    // An owl swoops without a sound, the squad's two by turns, either one first: its eyes
    // blaze in its place for OWL_WARN, then, a hunter, it dives straight at where the sleigh
    // will be up to OWL_LEAD on at the pace it is going (kept in the band), within OWL_OFF
    // of it, OWL_R round, closing at OWL_CLOSING, and another takes its place OWL_BACK after
    // (before that side's next turn): be aside when it comes, and not just where you were
    // heading.
    var OWL_WARN = 0.35, OWL_LEAD = 0.8, OWL_OFF = 0.7, OWL_R = 1.6, OWL_CLOSING = 41, OWL_BACK = 0.4;
    // When (boss time) all that is flying will be past the sleigh, with half a unit to
    // spare, an owl still waiting to swoop counted from when it dives.
    function squadClear(run, b) {
        return run.hazards.reduce(function (t, h) {
            var left = h.z + (h.hz || h.r || 0) - run.z + 0.5;
            if (left <= 0) return t;
            if (h.swoop && !h.swoop.to) return Math.max(t, h.swoop.at + left / OWL_CLOSING);
            return run.speed > h.vz ? Math.max(t, b.time + left / (run.speed - h.vz)) : t;
        }, b.time);
    }
    // How long after a squad's move (`r`: its kind and how many) is set off its first reaches
    // the sleigh (soonest) and its last (latest, after the last is let go), and how long it
    // takes to let them all go.
    function squadFirst(b, r) {
        var mech = b.kind === 'mechBirds', again = mech ? 0 : SQUAD_AGAIN.cloud;
        if (r.move === 'cloud') return mech ? CLOUD_TIME : Math.min(CLOUD_TIME * (1 - CLOUD_DEPTH / 2 / SQUAD_FAR), ((r.left - 2) % SPARROW_EVERY + SPARROW_EVERY) % SPARROW_EVERY * again + SPARROW_TIME * (1 - SPARROW_SPREAD[2] / SQUAD_FAR));
        return { vee: V_TIME, owl: (mech ? SPOT_TRACK + SPOT_LOCK : OWL_WARN) + (b.dist - SQUAD_SWAY + OWL_AT[2]) / (mech ? DIVE_CLOSING : OWL_CLOSING), mob: (b.dist - SQUAD_SWAY - 4) / MOB_CLOSING,
            lanes: LANE_FAR / LANE_CLOSING, crows: CROW_FAR / CROW_CLOSING }[r.move];
    }
    function squadLast(b, r) {
        var mech = b.kind === 'mechBirds';
        return { cloud: CLOUD_TIME * (1 + (mech ? 0 : CLOUD_DEPTH / 2 / SQUAD_FAR)), vee: V_TIME * (1 + (4 * 3 + V_LOOSE[2]) / SQUAD_FAR),
            owl: (mech ? r.left * (SPOT_TRACK + SPOT_LOCK) : OWL_WARN) + (b.dist + SQUAD_SWAY + OWL_AT[2]) / (mech ? DIVE_CLOSING : OWL_CLOSING), mob: (b.dist + SQUAD_SWAY - 4) / MOB_CLOSING,
            lanes: (LANE_FAR + 1.2) / LANE_CLOSING, crows: CROW_FAR / CROW_CLOSING }[r.move];
    }
    function squadSpan(b, r) {
        if (r.move === 'crows') return (r.left / 2 - 1) * CROW_EVERY + CROW_PAIR;
        if (r.move === 'owl' && b.kind === 'mechBirds') return 0;
        return (r.left - 1) * (b.kind === 'mechBirds' ? { lanes: LANE_AGAIN, cloud: MB_AGAIN.cloud, vee: MB_AGAIN.vee }[r.move] : SQUAD_AGAIN[r.move]);
    }
    // The two squads' moves follow one another by when they reach the sleigh, not when they
    // are let go. Each is planned (`squadPlan`: its kind, never the same twice running,
    // weighted by `moves`, and how many) as soon as the one before has begun, and set off so
    // that its first gets here `gap` after the last of the one before will have gone by
    // (`ends`), so a slow one (the mech squad's lanes) is let go while the one before is still
    // being sent; as it is about to set off it waits, if need be, for what is already flying
    // (`squadClear`). What each lets go carries its move's number (`run`). `sq`: the squad's
    // moves, counts, gap and how it lets each go (`launch`, returning the time to the next).
    function squadPlan(b, sq, prev) {
        var hurt = b.hp <= b.max / 2, moves = Object.keys(sq.moves).filter(function (m) { return m !== b.last; }), total = moves.reduce(function (s, m) { return s + sq.moves[m]; }, 0);
        var roll = b.rng() * total, pick = moves.find(function (m) { roll -= sq.moves[m]; return roll < 0; }) || moves[moves.length - 1];
        var r = { move: pick, left: sq.count(pick, hurt), id: (b.runId = (b.runId || 0) + 1) };
        r.next = prev ? Math.max(prev.next + 0.3, prev.ends + ramp(b, sq.gap[0], sq.gap[1]) - squadFirst(b, r)) : b.time + 0.3;
        r.ends = r.next + squadSpan(b, r) + squadLast(b, r) + 0.1;
        b.last = pick;
        return r;
    }
    function squad(b, run, events, sq) {
        b.runs = b.runs || [];
        if (!b.runs.length && b.time >= b.nextAt) b.runs.push(squadPlan(b, sq, null));
        b.runs.slice().forEach(function (r) {
            if (r.done || b.time < r.next) return;
            if (!r.started) {
                var ready = squadClear(run, b) + ramp(b, sq.gap[0], sq.gap[1]) - squadFirst(b, r);
                if (ready > b.time + 1e-9) { r.ends += ready - r.next; r.next = ready; return; }
                r.started = true; r.side = b.rng() < 0.5 ? -1 : 1;
                if (r.move === 'mob') b.mobCried = false;
                b.runs.push(squadPlan(b, sq, r));
            }
            var before = run.hazards.length, wait = sq.launch(b, run, events, r);
            for (var i = before; i < run.hazards.length; i++) run.hazards[i].run = r.id;
            if (--r.left > 0 && wait) r.next += wait; else r.done = true;
        });
        b.runs = b.runs.filter(function (r) { return !r.done; });
        var going = b.runs.filter(function (r) { return r.started; })[0];
        b.doing = going ? going.move : null;
    }
    // The mech bird squad's lanes (LANES high, LANE_HOLES openings each, LANE_HOLE across,
    // at least LANE_APART between, LANE_SLIDE, coming in from LANE_FAR at LANE_CLOSING): see
    // MB_GAP.
    var LANES = 3, LANE_HOLES = 2, LANE_HOLE = [9.5, 8.5], LANE_APART = 5, LANE_SLIDE = [4, 5], LANE_FAR = 100, LANE_CLOSING = 18, LANE_AGAIN = 2;
    function lanes(b, run, events) {
        var hurt = b.hp <= b.max / 2, h = (hi(run) - lo(run)) / LANES, t = LANE_FAR / LANE_CLOSING, dir = b.rng() < 0.5 ? -1 : 1, id = Math.floor(b.rng() * 1e9);
        var slide = LANE_SLIDE[hurt ? 1 : 0], hole = LANE_HOLE[hurt ? 1 : 0], far = X_MAX + slide * t + 12;
        for (var k = 0; k < LANES; k++, dir = -dir) {
            var ends = [];
            for (var tries = 0; ends.length < LANE_HOLES && tries < 100; tries++) {
                var e = range(b.rng, -X_MAX + hole / 2, X_MAX - hole / 2);
                if (ends.every(function (o) { return Math.abs(o - e) >= hole + LANE_APART; })) ends.push(e);
            }
            ends.sort(function (p, q) { return p - q; });
            var y = lo(run) + h * (k + 0.5), edges = [-far];
            ends.forEach(function (e) { var at = e - dir * slide * t; edges.push(at - hole / 2, at + hole / 2); });
            edges.push(far);
            for (var i = 0; i < edges.length; i += 2) {
                run.hazards.push({ kind: 'flock', tin: true, shape: 'box', x: (edges[i] + edges[i + 1]) / 2, y: y, z: run.z + LANE_FAR, vz: run.speed - LANE_CLOSING, hx: (edges[i + 1] - edges[i]) / 2, hy: h / 2 + 0.02, hz: 1.2,
                    glide: true, vx: dir * slide, vy: 0, lane: k, wave: id, holesAt: ends, seed: Math.floor(b.rng() * 1e6) });
            }
        }
        events.push({ type: 'throw', what: 'lanes' });
        return b.time + t;
    }
    function cloud(b, run, events, side) {
        var t = CLOUD_TIME, closing = SQUAD_FAR / CLOUD_TIME, id = Math.floor(b.rng() * 1e9);
        var ex = range(b.rng, -X_MAX + CLOUD_RX, X_MAX - CLOUD_RX), ey = range(b.rng, lo(run) + CLOUD_RY, hi(run) - CLOUD_RY), a = range(b.rng, -0.5, 0.5);
        var vx = side * CLOUD_DRIFT * Math.cos(a), vy = CLOUD_DRIFT * Math.sin(a), tin = b.kind === 'mechBirds', spots = [];
        // Tin birds keep to a rigid lattice, MECH_GRID apart and side by side about the
        // middle, not fluttering.
        if (tin) {
            var nx = Math.floor(CLOUD_RX / MECH_GRID), ny = Math.floor(CLOUD_RY / MECH_GRID);
            for (var ix = -nx; ix <= nx; ix++) for (var iy = -ny; iy <= ny; iy++) {
                var gx = ix * MECH_GRID, gy = iy * MECH_GRID;
                if ((gx / CLOUD_RX) * (gx / CLOUD_RX) + (gy / CLOUD_RY) * (gy / CLOUD_RY) <= 1) spots.push([gx, gy, 0]);
            }
        }
        else for (var i = 0; i < CLOUD_BIRDS; i++) { var r = Math.sqrt(b.rng()), q = b.rng() * Math.PI * 2; spots.push([Math.cos(q) * r * CLOUD_RX, Math.sin(q) * r * CLOUD_RY, range(b.rng, -CLOUD_DEPTH / 2, CLOUD_DEPTH / 2)]); }
        spots.forEach(function (s) {
            var ox = s[0], oy = s[1], dz = s[2], tt = t + dz / closing;
            run.hazards.push({ kind: 'squadbird', bird: tin ? 'mechstarling' : 'starling', shape: 'sphere', z: run.z + SQUAD_FAR + dz, vz: run.speed - closing, r: CLOUD_R, cloud: id,
                weave: true, age: 0, cx: ex - vx * tt + ox, cy: ey - vy * tt + oy, wx: tin ? 0 : CLOUD_SWAY, wy: tin ? 0 : CLOUD_SWAY, freq: range(b.rng, CLOUD_FREQ[0], CLOUD_FREQ[1]), ph: b.rng() * 6.28,
                drift: [vx, vy], x: 0, y: 0, phase: tin ? 0 : b.rng() * 6, heading: [ex, ey], lattice: tin });
            var h = run.hazards[run.hazards.length - 1];
            h.x = h.cx + h.wx * Math.sin(h.ph); h.y = h.cy + h.wy * Math.cos(h.ph);
        });
        events.push({ type: 'throw', what: 'cloud' });
    }
    // A little flock of sparrows straight at where the sleigh is (see SPARROW_EVERY ..
    // SPARROW_TIME), all at one pace.
    function sparrows(b, run, events) {
        var n = SPARROW_FLOCK[0] + Math.floor(b.rng() * (SPARROW_FLOCK[1] - SPARROW_FLOCK[0] + 1)), id = Math.floor(b.rng() * 1e9);
        var to = [clamp(run.x, -X_MAX, X_MAX), clamp(run.y, lo(run), hi(run))], from = [range(b.rng, -X_MAX, X_MAX), range(b.rng, lo(run), hi(run))], t = SPARROW_TIME;
        var vx = (to[0] - from[0]) / t, vy = (to[1] - from[1]) / t, s = SPARROW_SPREAD;
        for (var i = 0; i < n; i++) {
            var ox = range(b.rng, -s[0], s[0]), oy = range(b.rng, -s[1], s[1]), dz = range(b.rng, -s[2], s[2]);
            run.hazards.push({ kind: 'squadbird', bird: 'sparrow', shape: 'sphere', x: from[0] + ox - vx * dz / (SQUAD_FAR / t), y: from[1] + oy - vy * dz / (SQUAD_FAR / t), z: run.z + SQUAD_FAR + dz,
                vz: run.speed - SQUAD_FAR / t, r: SPARROW_R, glide: true, vx: vx, vy: vy, aimed: true, sparrows: id, at: to, phase: b.rng() * 6 });
        }
        events.push({ type: 'throw', what: 'sparrows' });
    }
    // Owls (see OWL_WARN .. OWL_BACK): the one on `side` lit up in its place; `swoop` keeps it
    // there while it waits and sends any whose wait is up diving at the sleigh.
    function owl(b, run, events, side) {
        var p = owlPlace(b, side);
        b.owlBack = b.owlBack || {}; b.owlBack[side] = b.time + OWL_WARN + OWL_BACK;
        run.hazards.push({ kind: 'squadbird', bird: 'owl', shape: 'sphere', x: p[0], y: p[1], z: p[2], vz: run.speed, r: OWL_R,
            glide: true, vx: 0, vy: 0, aimed: true, silent: true, swoop: { at: b.time + OWL_WARN, side: side }, phase: b.rng() * 6 });
        events.push({ type: 'throw', what: 'owl' });
    }
    function swoop(b, run) {
        run.hazards.forEach(function (h) {
            if (!h.swoop || h.swoop.to) return;
            var p = owlPlace(b, h.swoop.side);
            h.x = p[0]; h.y = p[1]; h.z = p[2];
            if (b.time < h.swoop.at) return;
            var a = b.rng() * Math.PI * 2, d = OWL_OFF * Math.sqrt(b.rng()), t = (h.z - run.z) / OWL_CLOSING;
            h.swoop.lead = range(b.rng, 0, OWL_LEAD);
            h.swoop.aim = [clamp(clamp(run.x, -X_MAX, X_MAX) + run.vx * h.swoop.lead, -X_MAX, X_MAX), clamp(clamp(run.y, lo(run), hi(run)) + run.vy * h.swoop.lead, lo(run), hi(run))];
            h.swoop.to = [h.swoop.aim[0] + Math.cos(a) * d, h.swoop.aim[1] + Math.sin(a) * d];
            h.vz = run.speed - OWL_CLOSING; h.vx = (h.swoop.to[0] - h.x) / t; h.vy = (h.swoop.to[1] - h.y) / t;
        });
    }
    // A mob of crows (SQUAD_COUNT, more once hurt), SQUAD_AGAIN apart, each setting off from
    // about the squad and steering after the sleigh (`homing`, up to MOB_LAT, turning at
    // MOB_TURN) until MOB_COMMIT short of it, then flying straight, closing at MOB_CLOSING;
    // clever birds, each leads it a little and aims a little off (up to MOB_LEAD, MOB_OFF),
    // so they come from every side and keeping still or flying steadily is no escape.
    function mob(b, run, events) {
        var x = b.x + range(b.rng, -8, 8), y = b.y + range(b.rng, -4, 4);
        run.hazards.push({ kind: 'squadbird', bird: 'crow', shape: 'sphere', x: x, y: y, z: b.z - 4, vz: run.speed - MOB_CLOSING, r: MOB_R,
            homing: true, vx: 0, vy: 0, lat: MOB_LAT, turn: MOB_TURN, commit: MOB_COMMIT, aimed: true, mob: true, phase: b.rng() * 6,
            lead: range(b.rng, 0, MOB_LEAD), off: [range(b.rng, -MOB_OFF, MOB_OFF), range(b.rng, -MOB_OFF, MOB_OFF)] });
        if (!b.mobCried) { b.mobCried = true; events.push({ type: 'throw', what: 'mob' }); }
    }
    // A V formation of geese, its point anywhere in the band or up to V_MARGIN outside it.
    function vee(b, run, events) {
        var ax = range(b.rng, -X_MAX - V_MARGIN, X_MAX + V_MARGIN), ay = range(b.rng, lo(run) - V_MARGIN, hi(run) + V_MARGIN), tin = b.kind === 'mechBirds';
        var way = Math.floor(b.rng() * 4) * Math.PI / 2, id = Math.floor(b.rng() * 1e9);
        // Live birds keep a V loosely (tin ones exactly): each strays V_LOOSE across its arm,
        // along it (a share of its place) and in depth.
        for (var i = 0; i < V_BIRDS; i++) {
            var k = Math.ceil(i / 2), side = i % 2 ? 1 : -1, a = way + side * V_SPREAD, j = tin || !k ? [0, 0, 0] : [range(b.rng, -1, 1) * V_LOOSE[0], range(b.rng, -1, 1) * V_LOOSE[1], range(b.rng, -1, 1) * V_LOOSE[2]];
            var out = V_SPACING * k * (1 + j[1]);
            run.hazards.push({ kind: 'squadbird', bird: (tin ? 'mech' : '') + 'goose', shape: 'sphere', x: ax + Math.cos(a) * out - Math.sin(a) * j[0], y: ay + Math.sin(a) * out + Math.cos(a) * j[0], z: run.z + SQUAD_FAR + k * 3 + j[2],
                vz: run.speed - SQUAD_FAR / V_TIME, r: V_R, vee: id, way: way, rank: k, apex: [ax, ay], phase: b.rng() * 6 });
        }
        events.push({ type: 'throw', what: 'vee' });
    }

    // The Yule Cat, a black cat (drawn at CAT_SCALE) bounding from roof to roof (a hop
    // CAT_HOP long, its temper's `jump` high and `hopX` across, up to CAT_HOP_Z nearer or
    // further, rising and falling with the roofs under it at CAT_SETTLE), in two tempers
    // (`CATS`: calm spells, moves and how many of each, how big its yarn, how lively its
    // hops). Landing hard by one of the district's giant pines (`topple`), it shoves it
    // over. On the second night (`yuleCat`, over the forest village, in a little Santa
    // hat) it is playful and its hops modest: mostly yarn balls (a few, more once hurt, each
    // over a spot within YARN_SPREAD across of the sleigh and flung up to bounce high off the
    // floor of the band under YARN_G as balls do, topping out anywhere from YARN_TOP under
    // the top of the band to YARN_OVER over it, so the top of the band is no haven, only
    // ever straight up and down, closing at YARN_CLOSING YARN_GAP apart) and webs of yarn,
    // now and then a swipe of one claw, everything it throws coming on at its temper's `pace`
    // of the usual speed, and
    // it never pounces. On the third (`rageCat`, over the town, tangled in a string of
    // Christmas lights) it is the raging one: in turn, never the same twice running and
    // seldom a pounce, with calm spells between, a pounce (POUNCE_WARN as it crouches and
    // eyes where the sleigh is, then a lunge back along the route at POUNCE_SPEED in an arc
    // POUNCE_ARC high, to GRAB_DIST in front of where the sleigh was; there it reaches out a
    // paw and swipes, grabbing for GRAB_TIME GRAB_HALF either way of that spot, and backs off
    // home at BACK_SPEED); its fur shot out in rings of needles (`bristle`); a spire of the
    // town struck at the sleigh (`smashSpire`); or a swipe of its claws, `lines` parallel
    // scratches `gap` apart at any slant, the middle one within CLAW_NEAR of the sleigh,
    // closing at CLAW_CLOSING, `swipes` of them (more once hurt) CLAW_AGAIN apart at well
    // different slants, its claws `fierce`: full speed and drawn jagged and red.
    var CAT_SCALE = 0.62, CAT_DIST = 46, CAT_HOP = 0.9, CAT_HOP_Z = 5, CAT_MID = 9 * CAT_SCALE, CAT_SETTLE = 6;
    var CATS = {
        yuleCat: { calm: [1.13, 0.85], pace: 0.75, moves: [['yarn', 1.35], ['web', 1.7], ['claw', 0.6]], yarns: [[2, 3], [3, 4]], yarnR: 1.9, webs: [[5, 6], [6, 7]],
            claw: { lines: [1, 1], gap: 6.5, swipes: [2, 3] }, jump: 4, hopX: [4, 10], lively: 0.5 },
        rageCat: { calm: [0.85, 0.65], moves: [['pounce', 0.4], ['bristle', 1.2], ['spire', 1], ['claw', 1.5]],
            claw: { lines: [3, 3], gap: 4.6, swipes: [3, 4] }, jump: 7, hopX: [6, 16], lively: 1 }
    };
    // Raging, it bristles (BRISTLE_WARN, puffed up with a hiss) and shoots its fur out in
    // rings of needles (`needle`, NEEDLE_R round, NEEDLES evenly round, the ring turned
    // anyhow), each spreading out from its body as it comes, to arrive round it through
    // about where the sleigh is (within BRISTLE_OFF; BRISTLE_MIN round at the least, so near
    // the middle of the cat they close up), BRISTLE_RINGS of them (more once hurt)
    // BRISTLE_AGAIN apart, closing at NEEDLE_CLOSING: be inside or outside each ring as it
    // arrives, or slip between two needles.
    var BRISTLE_WARN = 0.6, BRISTLE_RINGS = [2, 3], BRISTLE_AGAIN = 0.45, BRISTLE_OFF = 2, BRISTLE_MIN = 1.5, NEEDLES = 18, NEEDLE_R = 0.8, NEEDLE_CLOSING = 26;
    var STRAND_W = 0.35, WEB_OVER = 4, WEB_CLOSING = 20, WEB_NEAR = 3, WEB_BESIDE = 10, WEB_TRIES = 40;
    var POUNCE_SPEED = 48, POUNCE_ARC = 3, POUNCE_WARN = 1, GRAB_DIST = 17, GRAB_TIME = 0.45, GRAB_HALF = [2.8, 2.8], BACK_SPEED = 30;
    var YARN_CLOSING = 18, YARN_G = 16, YARN_TOP = 1.5, YARN_OVER = 1.5, YARN_SPREAD = 9, YARN_GAP = 6;
    var TREE_W = 1.5, TREE_DONE = 9, TOPPLE_X = 12, TOPPLE_Z = 10, TOPPLE_AGAIN = 1.5, TOPPLE_LIE = [0.35, 0.9];
    var SPIRE_REACH = 20, SPIRE_NEAR = 30, SPIRE_CHUNKS = 7, SPIRE_GAP = 2.6, SPIRE_R = 1.3, SPIRE_CLOSING = 24;
    var CLAW_W = 0.45, CLAW_LEN = 26, CLAW_NEAR = 2.5, CLAW_CLOSING = 36, CLAW_AGAIN = 0.6;
    function claw(b, run, events, c) {
        var a = range(b.rng, 0, Math.PI), lines = c.lines[1] > c.lines[0] && b.rng() < 0.5 * (1 - b.hp / b.max) ? c.lines[1] : c.lines[0];
        if (b.clawSlant !== undefined) { for (var tries = 0; tries < 8 && Math.abs(Math.sin(a - b.clawSlant)) < 0.6; tries++) a = range(b.rng, 0, Math.PI); }
        b.clawSlant = a;
        var d = range(b.rng, -CLAW_NEAR, CLAW_NEAR), x = clamp(run.x, -X_MAX, X_MAX), y = clamp(run.y, lo(run), hi(run));
        for (var i = 0; i < lines; i++) {
            var off = d + (i - (lines - 1) / 2) * c.gap;
            run.hazards.push({ kind: 'claw', shape: 'line', x: x - Math.sin(a) * off, y: y + Math.cos(a) * off, ax: Math.cos(a), ay: Math.sin(a), len: CLAW_LEN, w: CLAW_W,
                z: b.z - 6 - Math.abs(i - (lines - 1) / 2) * 0.6, vz: run.speed - CLAW_CLOSING * (b.pace || 1), hz: 0.3, aimed: true, fierce: !b.pace || b.pace >= 1 });
        }
        events.push({ type: 'throw', what: 'claw' });
    }
    // One ring of its fur's needles, from the middle of its body, spreading to arrive round
    // it through about where the sleigh is.
    function bristleRing(b, run, events) {
        var cx = b.x, cy = b.y + CAT_MID, z0 = b.z - 3, x = clamp(run.x, -X_MAX, X_MAX), y = clamp(run.y, lo(run), hi(run));
        var r = Math.max(BRISTLE_MIN, Math.hypot(x - cx, y - cy) + range(b.rng, -BRISTLE_OFF, BRISTLE_OFF)), t = (z0 - run.z) / NEEDLE_CLOSING, turn = b.rng() * Math.PI * 2, id = Math.floor(b.rng() * 1e9);
        for (var i = 0; i < NEEDLES; i++) {
            var a = turn + i * Math.PI * 2 / NEEDLES;
            run.hazards.push({ kind: 'needle', shape: 'sphere', x: cx, y: cy, z: z0, vz: run.speed - NEEDLE_CLOSING, r: NEEDLE_R, glide: true, vx: Math.cos(a) * r / t, vy: Math.sin(a) * r / t,
                aimed: true, ring: id, from: [cx, cy], reach: r, at: [x, y] });
        }
        events.push({ type: 'throw', what: 'needles' });
    }
    // A line across the band picked evenly among all those that cross it: its slant and its
    // distance from the band's middle (along its normal) each even, picked again if it misses
    // the band, so every spot of the band is as likely to be crossed as any other; returned
    // as its middle and half length between the band's edges, WEB_OVER more at either end
    // so it runs on out of the band.
    function webLine(rng, band) {
        var cy = (band[0] + band[1]) / 2, hx = X_MAX, hy = (band[1] - band[0]) / 2, far = Math.hypot(hx, hy);
        for (var tries = 0; tries < 100; tries++) {
            var a = rng() * Math.PI, p = (rng() * 2 - 1) * far, nx = Math.cos(a), ny = Math.sin(a), dx = -ny, dy = nx, ox = nx * p, oy = ny * p, t0 = -Infinity, t1 = Infinity;
            [[ox, dx, hx], [oy, dy, hy]].forEach(function (k) {
                if (Math.abs(k[1]) < 1e-9) { if (Math.abs(k[0]) > k[2]) t0 = Infinity; return; }
                var u = (-k[2] - k[0]) / k[1], v = (k[2] - k[0]) / k[1];
                t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
            });
            if (t0 >= t1) continue;
            var tm = (t0 + t1) / 2;
            return { x: ox + dx * tm, y: cy + oy + dy * tm, ax: dx, ay: dy, len: (t1 - t0) / 2 + WEB_OVER };
        }
        return { x: 0, y: cy, ax: 1, ay: 0, len: hx + WEB_OVER };
    }
    // How far one web line runs beside another: the length of it inside the band that is
    // within WEB_NEAR of the other.
    function webBeside(l, m) {
        var half = l.len - WEB_OVER, d = (l.x - m.x) * m.ay - (l.y - m.y) * m.ax, k = l.ax * m.ay - l.ay * m.ax;
        if (Math.abs(k) < 1e-9) return Math.abs(d) < WEB_NEAR ? 2 * half : 0;
        var u = (-WEB_NEAR - d) / k, v = (WEB_NEAR - d) / k;
        return Math.max(0, Math.min(half, Math.max(u, v)) - Math.max(-half, Math.min(u, v)));
    }
    // The lines of a web: `n` `webLine`s, each picked again while it runs beside one before
    // it for more than WEB_BESIDE (either along the other), so none lie so close that the
    // gap between is no way through, while lines crossing at a good angle are left alone
    // and every spot stays as likely to be crossed; the least crowded of WEB_TRIES if none
    // will do.
    function webLines(rng, band, n) {
        var lines = [];
        while (lines.length < n) {
            var best = null, least = Infinity;
            for (var tries = 0; tries < WEB_TRIES && least > WEB_BESIDE; tries++) {
                var l = webLine(rng, band), most = lines.reduce(function (s, m) { return Math.max(s, webBeside(l, m), webBeside(m, l)); }, 0);
                if (most < least) { least = most; best = l; }
            }
            lines.push(best);
        }
        return lines;
    }
    // A web of yarn, woven every which way: `n` strands of it (`strand`, lines STRAND_W
    // either side, each a colour of the cat's yarn), along `webLines`, closing at
    // WEB_CLOSING: slip through between them.
    function yarnWeb(b, run, events, n) {
        var lines = webLines(b.rng, [lo(run), hi(run)], n);
        for (var i = 0; i < n; i++) {
            var l = lines[i];
            run.hazards.push({ kind: 'strand', shape: 'line', x: l.x, y: l.y, ax: l.ax, ay: l.ay, len: l.len, w: STRAND_W,
                z: b.z - 6 - i * 0.5, vz: run.speed - WEB_CLOSING * (b.pace || 1), hz: 0.3, tint: Math.floor(b.rng() * 4), aimed: true });
        }
        events.push({ type: 'throw', what: 'web' });
    }
    // Each yarn ball (of radius `r`) is batted out over its spot and flung up to top out
    // between YARN_TOP under the top of the band and YARN_OVER over it, every bounce after as high,
    // straight up and down.
    function yarns(b, run, events, counts, r) {
        var many = counts[b.hp <= b.max / 2 ? 1 : 0], n = many[0] + Math.floor(b.rng() * (many[1] - many[0] + 1)), floor = lo(run) + r, top = hi(run) - r;
        for (var i = 0; i < n; i++) {
            var z = b.z - 4 - i * YARN_GAP, tx = clamp(run.x + range(b.rng, -YARN_SPREAD, YARN_SPREAD), -X_MAX, X_MAX);
            var y = clamp(b.y + CAT_MID * 0.5, floor + 1, top), peak = range(b.rng, hi(run) - YARN_TOP, hi(run) + YARN_OVER);
            run.hazards.push({ kind: 'yarn', shape: 'sphere', x: tx, y: y, z: z, vz: run.speed - YARN_CLOSING * (b.pace || 1), r: r,
                glide: true, bounce: true, gravity: YARN_G, band: [lo(run), hi(run)], vx: 0, vy: Math.sqrt(Math.max(0, 2 * YARN_G * (peak - y))), tint: Math.floor(b.rng() * 4), spin: b.rng() * 6, path: [] });
        }
        events.push({ type: 'throw', what: 'yarn' });
    }
    // Landing by one of the district's giant pines (within TOPPLE_X across and TOPPLE_Z
    // along, at most one every TOPPLE_AGAIN, and only one still far enough off to be
    // seen falling), it shoves it over: the pine, standing on the ground, falls about its
    // foot toward the middle of the route as the sleigh nears (`fall`, down TREE_DONE
    // short of it), to lie TOPPLE_LIE up from flat, its whole height long; the way past is
    // above it or beyond its tip.
    function topple(b, run, events) {
        if (b.time < (b.toppleAt || 0)) return;
        var p = run.pillars.find(function (q) { return q.kind === 'tree' && Math.abs(q.z - b.z) < TOPPLE_Z && Math.abs(q.x - b.x) < TOPPLE_X && q.z - run.z > TREE_DONE + 12; });
        if (!p) return;
        run.pillars.splice(run.pillars.indexOf(p), 1);
        run.throwers = run.throwers.filter(function (t) { return t.post !== p; });
        var side = p.x > 0 ? 1 : -1, lie = range(b.rng, TOPPLE_LIE[0], TOPPLE_LIE[1]), len = p.top / 2, from = Math.PI / 2, to = side > 0 ? Math.PI - lie : lie;
        run.hazards.push({ kind: 'fallentree', shape: 'line', x: p.x, y: len, z: p.z, vz: 0, hz: TREE_W, len: len, w: TREE_W, turn: from, ax: 0, ay: 1,
            fall: { px: p.x, py: 0, from: from, to: to, done: TREE_DONE, span: p.z - run.z - TREE_DONE - 4 }, side: side });
        b.toppleAt = b.time + TOPPLE_AGAIN;
        events.push({ type: 'throw', what: 'tree' });
    }
    // Raging, it reaches out and strikes one of the town's spires within SPIRE_REACH across,
    // not yet past it and no nearer the sleigh than SPIRE_NEAR: the spire snaps off near its foot and comes at the sleigh in
    // SPIRE_CHUNKS blocks (`spireblock`, SPIRE_R round), still roughly stacked SPIRE_GAP
    // apart, about where the sleigh is, closing at SPIRE_CLOSING; the way past is to one
    // side of the column. False if there is no spire near.
    function smashSpire(b, run, events) {
        var p = run.pillars.find(function (q) { return q.kind === 'spire' && Math.abs(q.x - b.x) < SPIRE_REACH && q.z - run.z > SPIRE_NEAR && q.z - run.z < b.dist + 10; });
        if (!p) return false;
        run.pillars.splice(run.pillars.indexOf(p), 1);
        run.throwers = run.throwers.filter(function (t) { return t.post !== p; });
        var base = p.top - SPIRE_CHUNKS * SPIRE_GAP, x0 = clamp(run.x, -X_MAX, X_MAX), y0 = clamp(run.y, lo(run) + 2, hi(run) - 2), t = (p.z - 1 - run.z) / SPIRE_CLOSING, mid = (SPIRE_CHUNKS - 1) / 2;
        for (var i = 0; i < SPIRE_CHUNKS; i++) {
            var sy = base + (i + 0.5) * SPIRE_GAP, tx = x0 + range(b.rng, -1.2, 1.2), ty = clamp(y0 + (i - mid) * SPIRE_GAP * 0.85 + range(b.rng, -0.5, 0.5), lo(run) - 2, hi(run) + 2);
            run.hazards.push({ kind: 'spireblock', shape: 'sphere', x: p.x, y: sy, z: p.z - 1, vz: run.speed - SPIRE_CLOSING, r: SPIRE_R, glide: true, vx: (tx - p.x) / t, vy: (ty - sy) / t,
                spin: b.rng() * 6, tip: i === SPIRE_CHUNKS - 1, aimed: true });
        }
        b.swat = { x: p.x, y: base + SPIRE_GAP, z: p.z, start: b.time, end: b.time + 0.45 };
        events.push({ type: 'throw', what: 'spire' });
        return true;
    }
    // The second night's mech bird squad: the bird squad rebuilt in tin and brass. In turn,
    // each set off so that its first reaches the sleigh MB_GAP after the last of the one
    // before has gone by (`squadClear`, `squadTravel`; its lanes, slow to arrive, set off
    // while the move before is still coming): lanes of tin birds (`flock`, `tin`) stacked LANES
    // high and touching to fill the band, each with LANE_HOLES openings LANE_HOLE across
    // and at least LANE_APART apart, sliding across at LANE_SLIDE (each lane the other way
    // from the one under it) as they close at LANE_CLOSING, the openings ending up anywhere
    // in the band, so the way through is into an opening at your height or across to
    // another's: a choice, but none of them easy (two waves once hurt, LANE_AGAIN apart,
    // narrower and quicker), its little birds tin sparrows; pincers of tin crows (`crows`):
    // CROW_PAIRS pairs (more once hurt), CROW_EVERY apart, the two of a pair CROW_PAIR apart,
    // one from either side of the sleigh, CROW_WIDE across from it and CROW_FAR ahead,
    // CROW_R round, each steering after it at up to CROW_LAT until CROW_COMMIT short of it,
    // then flying straight, closing at CROW_CLOSING; clever birds, each leads it (`lead`, up
    // to CROW_LEAD seconds of where it is heading) and aims a little off (`off`, up to
    // CROW_OFF), so they close in from both sides on where it is going: up, down or a sudden
    // stop gets out of the pincer; the tin owl's searchlight dives (`spot`); or, as the bird
    // squad does, a murmuration of tin starlings or V formations of tin geese (MB_MOVES weighs
    // them all).
    var MB_GAP = [0.6, 0.4], MB_MOVES = { lanes: 1.3, crows: 1, cloud: 0.8, vee: 0.8, owl: 0.6 };
    var CROW_PAIRS = [5, 6], CROW_EVERY = 0.64, CROW_PAIR = 0.15, CROW_WIDE = 16, CROW_FAR = 55, CROW_R = 1.1, CROW_LAT = 14, CROW_TURN = 18, CROW_COMMIT = 11, CROW_CLOSING = 24, CROW_LEAD = 0.8, CROW_OFF = 0.6;
    function crow(b, run, events, side) {
        var x = clamp(clamp(run.x, -X_MAX, X_MAX) + side * CROW_WIDE, -X_MAX - 8, X_MAX + 8), y = clamp(run.y + range(b.rng, -4, 4), lo(run), hi(run)), z = run.z + CROW_FAR;
        run.hazards.push({ kind: 'squadbird', bird: 'mechcrow', shape: 'sphere', x: x, y: y, z: z, vz: run.speed - CROW_CLOSING, r: CROW_R,
            homing: true, vx: -side * CROW_LAT / 2, vy: 0, lat: CROW_LAT, turn: CROW_TURN, commit: CROW_COMMIT, aimed: true, crow: side,
            lead: range(b.rng, 0, CROW_LEAD), off: [range(b.rng, -CROW_OFF, CROW_OFF), range(b.rng, -CROW_OFF, CROW_OFF)], phase: b.rng() * 6 });
        events.push({ type: 'throw', what: 'crow', at: [x, y, z] });
    }
    // The tin owls' searchlights, one each: two spots of light SPOT_R round (an owl's reach and
    // the sleigh's) make for the sleigh, one for where it is and one for where it will be
    // SPOT_LEAD on at the pace it is going (SPOT_LEADS, kept in the band; `spotMarks`: never
    // less than SPOT_APART across from one another, so the owls come side by side rather than
    // through each other, with a slow sleigh still in both), at SPOT_SPEED, slower than it can fly, for SPOT_TRACK (the first pair starting within SPOT_NEAR of it), then
    // stop together and go red for SPOT_LOCK, and both owls dive at once from their places in
    // the squad, each straight at the light on its own side (`spotOf`), so their ways never
    // cross, MECH_OWL_R round, closing at DIVE_CLOSING, back in place DIVE_BACK after (before
    // the next dive): neither stopping nor flying straight on is a way out, so turn aside as
    // they go red. DIVES such pairs one after another, each light setting off from where it
    // last stopped.
    var DIVES = [3, 4], SPOT_R = 2.6, SPOT_SPEED = 15, SPOT_TRACK = 1.05, SPOT_LEAD = 0.7, SPOT_LEADS = [0, SPOT_LEAD], SPOT_APART = 3.4, SPOT_LOCK = 0.2, SPOT_NEAR = 8, DIVE_CLOSING = 76, MECH_OWL_R = 2.2, DIVE_BACK = 0.4;
    // The light the owl on `side` has: the left one of the two or the right.
    function spotOf(s, side) { var l = s.lights, first = l[0].x <= l[1].x; return l[(side < 0) === first ? 0 : 1]; }
    function setSpot(b, lights, left, id, run) {
        b.spot = { lights: lights, lockAt: b.time + SPOT_TRACK, diveAt: b.time + SPOT_TRACK + SPOT_LOCK, left: left, id: id, run: run };
    }
    // Where each of the two lights is making for: the left one for the mark further left, so
    // they never cross; marks too close are spread either side of their middle.
    function spotMarks(run, lights) {
        var marks = SPOT_LEADS.map(function (lead) { return [clamp(run.x + run.vx * lead, -X_MAX, X_MAX), clamp(run.y + run.vy * lead, lo(run), hi(run))]; }).sort(function (p, q) { return p[0] - q[0]; });
        if (marks[1][0] - marks[0][0] < SPOT_APART) {
            var mid = clamp((marks[0][0] + marks[1][0]) / 2, -X_MAX + SPOT_APART / 2, X_MAX - SPOT_APART / 2);
            marks[0][0] = mid - SPOT_APART / 2; marks[1][0] = mid + SPOT_APART / 2;
        }
        return lights[0].x <= lights[1].x ? marks : marks.reverse();
    }
    function aimSpot(b, run, dt, events) {
        var s = b.spot;
        if (b.time < s.lockAt) {
            var marks = spotMarks(run, s.lights);
            s.lights.forEach(function (l, i) {
                var dx = marks[i][0] - l.x, dy = marks[i][1] - l.y, d = Math.hypot(dx, dy), step = Math.min(d, SPOT_SPEED * dt);
                if (d > 1e-9) { l.x += dx / d * step; l.y += dy / d * step; }
            });
            return;
        }
        if (!s.locked) { s.locked = true; events.push({ type: 'throw', what: 'lock' }); }
        if (b.time < s.diveAt) return;
        b.owlBack = b.owlBack || {};
        [-1, 1].forEach(function (side) {
            var l = spotOf(s, side), from = owlPlace(b, side), t = (from[2] - run.z) / DIVE_CLOSING;
            run.hazards.push({ kind: 'squadbird', bird: 'mechowl', shape: 'sphere', x: from[0], y: from[1], z: from[2], vz: run.speed - DIVE_CLOSING, r: MECH_OWL_R,
                glide: true, vx: (l.x - from[0]) / t, vy: (l.y - from[1]) / t, aimed: true, dive: s.id, side: side, at: [l.x, l.y], run: s.run });
            b.owlBack[side] = b.time + t + DIVE_BACK;
        });
        events.push({ type: 'throw', what: 'dive' });
        if (s.left > 1) setSpot(b, s.lights.map(function (l) { return { x: l.x, y: l.y }; }), s.left - 1, s.id + 1, s.run); else b.spot = null;
    }
    // The two squads' moves for `squad`: how many of each, and letting one go (the time to
    // the next, none when the move is all let go at once).
    var BIRD_SQUAD = {
        moves: SQUAD_MOVES, gap: SQUAD_GAP,
        count: function (pick, hurt) { return SQUAD_COUNT[pick][hurt ? 1 : 0]; },
        launch: function (b, run, events, r) {
            if (r.move === 'cloud') { if (r.left % SPARROW_EVERY === 2) sparrows(b, run, events); else cloud(b, run, events, r.side = -r.side); }
            else if (r.move === 'vee') vee(b, run, events);
            else if (r.move === 'owl') owl(b, run, events, r.side = -r.side);
            else mob(b, run, events);
            return SQUAD_AGAIN[r.move];
        },
    };
    var MECH_SQUAD = {
        moves: MB_MOVES, gap: MB_GAP,
        count: function (pick, hurt) { return pick === 'lanes' ? (hurt ? 2 : 1) : pick === 'crows' ? 2 * CROW_PAIRS[hurt ? 1 : 0] : pick === 'owl' ? DIVES[hurt ? 1 : 0] : MB_COUNT[pick][hurt ? 1 : 0]; },
        launch: function (b, run, events, r) {
            if (r.move === 'owl') {
                setSpot(b, SPOT_LEADS.map(function () {
                    var a = b.rng() * Math.PI * 2, d = SPOT_NEAR * Math.sqrt(b.rng());
                    return { x: clamp(run.x + Math.cos(a) * d, -X_MAX, X_MAX), y: clamp(run.y + Math.sin(a) * d, lo(run), hi(run)) };
                }), r.left, Math.floor(b.rng() * 1e6) * 10, r.id);
                events.push({ type: 'throw', what: 'spot' });
                return 0;
            }
            if (r.move === 'lanes') lanes(b, run, events);
            else if (r.move === 'cloud') cloud(b, run, events, r.side = -r.side);
            else if (r.move === 'vee') vee(b, run, events);
            else crow(b, run, events, r.left % 2 ? 1 : -1);
            return { lanes: LANE_AGAIN, cloud: MB_AGAIN.cloud, vee: MB_AGAIN.vee }[r.move] || ((r.left - 1) % 2 ? CROW_PAIR : CROW_EVERY - CROW_PAIR);
        },
    };
    // The second night's mech soldier squad: the nutcracker captain and two of his men,
    // built anew, each flying a toy biplane MS_FLY above the floor of the band (drawn at
    // MS_SCALE, his men MS_FLANK either side). Their soldiers come on from far off (set down
    // TOWER_FAR ahead, anywhere across, TOWER_X; one every TOWER_EVERY or so, give or take two
    // fifths, of each kind as often as TOWER_KINDS weighs it), each riding a carrier (a
    // tracked chassis and a piston up to its feet), its body from SOLDIER_FOOT of the way up
    // to the floor of the band (FOOT_MIN at the least) to SOLDIER_TOP above the band
    // (`soldiertower`, a box from the ground up, SOLDIER_HALF either side,
    // CHARGER_HALF for a charger), so every soldier fills the band's height and fires from the
    // same height:
    // - a gunner (red, the most) and a musician (blue) come on at SOLDIER_CLOSING of
    //   the sleigh's speed (their carriers drive on the way the sleigh flies) and act as they
    //   pass the squad, having warned GUN_WARN before; what they send stands still where it
    //   was let go, so it comes on at the sleigh's own speed, drawing away from them:
    //   - the gunner opens a hatch in its chest on a barrel, fires NUTS walnuts (`walnut`,
    //     NUT_R): one at a spot near the sleigh (GUN_AIMED of the time right at it, within
    //     GUN_TRUE, else anywhere within GUN_SPREAD) and the rest scattered within GUN_SCATTER
    //     of it, GUN_APART apart at the least; then draws the barrel back in;
    //   - the musician drops its jaw and puts out a trumpet, blows WAVES rings of sound at
    //     once (more once hurt; `wave`, `ring`s WAVE_W either side of their line), round where
    //     the trumpet's bell is and never following, sized WAVE_RATIO to one another (the
    //     outer half as wide again as the inner) and widening together (the inner from WAVE_R0
    //     at WAVE_GROW), then takes the trumpet back in: be inside, outside or between them;
    // - a charger (green, a giant) rides at the sleigh all the way from far off, RUN_SPEED
    //   faster than the ground goes by, steering after it across only (`level` homing, at
    //   most CHARGE_LAT, turning at CHARGE_TURN) until CHARGE_COMMIT short, then straight on.
    // Every WALL_EVERY or so (the first at WALL_FIRST) the squad calls its soldiers into a
    // wall (`callWall`): no more come meanwhile; every soldier still WALL_NEAR or more ahead
    // flies back on its carrier's jets over WALL_GATHER to a place in a row right across the
    // route in front of the squad (WALL_STEP apart), all but a gap WALL_GAP across inside the
    // band (narrower once hurt) within WALL_REACH across of where the sleigh is, so it is in
    // sight and within reach, stowing what it held; places left over are filled by
    // soldiers flying in fast from far off, and any not needed fly off to the side, ever
    // faster (WALL_LEAVE, LEAVE_ACCEL), till they are out of sight; the squad sounds its
    // charge as it calls the wall, and once the row is formed and WALL_HOLD on it charges at
    // the sleigh at WALL_CLOSING and new soldiers come on again: be at the gap.
    var MS_DIST = 58, MS_SCALE = 0.9, MS_FLANK = 6.5, MS_FLY = 7, MS_CALM = [1.9, 1.35];
    var TOWER_FAR = 130, TOWER_EVERY = [0.6, 0.465], TOWER_X = 24, SOLDIER_TOP = 2, SOLDIER_FOOT = 0.45, FOOT_MIN = 3, SOLDIER_HALF = 1.6, CHARGER_HALF = 2.1, SOLDIER_CLOSING = 0.8, TOWER_KINDS = [['gunner', 2.52], ['musician', 1.8], ['charger', 0.525]];
    var GUN_WARN = 0.6, GUN_AIMED = 0.25, GUN_TRUE = 1, GUN_SPREAD = 5, GUN_SCATTER = 6.6, GUN_APART = 3.2, NUTS = 6, NUT_R = 0.8;
    var WAVES = [1, 2], WAVE_RATIO = { 1: [1], 2: [1, 1.5] }, WAVE_R0 = 3.5, WAVE_GROW = 2, WAVE_W = 0.3;
    var RUN_SPEED = 7, CHARGE_TURN = 10, CHARGE_LAT = 5, CHARGE_COMMIT = 17;
    var WALL_FIRST = 9, WALL_EVERY = [14, 11], WALL_NEAR = 5, WALL_GATHER = 1.6, WALL_HOLD = 0.35, WALL_STEP = 3.6, WALL_GAP = [8.5, 7.5], WALL_REACH = 15, WALL_CLOSING = 42, WALL_LEAVE = 30, LEAVE_ACCEL = 40, WALL_LIFT = 5;
    var BURSTS = [3, 3], BURST = 5, BURST_EVERY = 0.45, BURST_SPREAD = 1.8, GOLD_R = 0.8, GOLD_CLOSING = 22;
    function soldierTower(b, run) {
        var total = 0, roll, top = hi(run) + SOLDIER_TOP;
        TOWER_KINDS.forEach(function (k) { total += k[1]; });
        roll = b.rng() * total;
        var kind = (TOWER_KINDS.find(function (k) { roll -= k[1]; return roll < 0; }) || TOWER_KINDS[0])[0], charger = kind === 'charger', half = charger ? CHARGER_HALF : SOLDIER_HALF;
        var t = { kind: charger ? 'charger' : 'soldiertower', soldier: kind, shape: 'box', x: range(b.rng, -TOWER_X, TOWER_X), y: top / 2, z: run.z + TOWER_FAR, vz: charger ? -RUN_SPEED : run.speed * (1 - SOLDIER_CLOSING),
            hx: half, hy: top / 2, hz: half, top: top, base: Math.max(FOOT_MIN, (lo(run) - 1) * SOLDIER_FOOT), shots: 0, seed: Math.floor(b.rng() * 1e6), ph: b.rng() * 6 };
        if (charger) Object.assign(t, { homing: true, level: true, vx: 0, vy: 0, lat: CHARGE_LAT, turn: CHARGE_TURN, commit: CHARGE_COMMIT, aimed: true });
        run.hazards.push(t);
        return t;
    }
    // A gunner or musician as it nears the squad: its warning, then its walnuts or rings as it
    // passes.
    function man(b, run, t, events, hurt) {
        if (t.formation || t.leaving || t.shots) return;
        var near = t.z - run.z, k = (t.top - t.base) / 20;
        if (!t.warnAt && near <= b.dist + GUN_WARN * (run.speed - t.vz)) { t.warnAt = run.time; t.waves = WAVES[hurt ? 1 : 0]; }
        if (!t.warnAt || near > b.dist) return;
        t.shots = 1; t.firedAt = run.time;
        if (t.soldier === 'gunner') {
            var chest = [t.x, t.base + 11 * k, t.z - 1.6], d = b.rng() < GUN_AIMED ? GUN_TRUE * b.rng() : GUN_SPREAD * Math.sqrt(b.rng()), a = b.rng() * Math.PI * 2;
            var tx = clamp(run.x, -X_MAX, X_MAX) + Math.cos(a) * d, ty = clamp(clamp(run.y, lo(run), hi(run)) + Math.sin(a) * d, lo(run), hi(run)), time = (chest[2] - run.z) / run.speed, spots = [[tx, ty]];
            for (var tries = 0; spots.length < NUTS && tries < 200; tries++) {
                var sa = b.rng() * Math.PI * 2, sd = Math.sqrt(b.rng()) * GUN_SCATTER, sp = [tx + Math.cos(sa) * sd, ty + Math.sin(sa) * sd];
                if (spots.every(function (q) { return Math.hypot(q[0] - sp[0], q[1] - sp[1]) >= GUN_APART; })) spots.push(sp);
            }
            for (var i = 0; i < spots.length; i++) {
                var px = spots[i][0], py = spots[i][1];
                run.hazards.push({ kind: 'walnut', shape: 'sphere', x: chest[0], y: chest[1], z: chest[2], vz: 0, r: NUT_R, glide: true, vx: (px - chest[0]) / time, vy: (py - chest[1]) / time,
                    spin: b.rng() * 6, aimed: true, from: t.seed, at: [tx, ty] });
            }
            events.push({ type: 'throw', what: 'gunner', at: chest });
        } else {
            var bell = [t.x, t.base + 14.6 * k, t.z - 3.4];
            WAVE_RATIO[t.waves].forEach(function (q, i) {
                run.hazards.push({ kind: 'wave', shape: 'ring', x: bell[0], y: bell[1], z: bell[2], vz: 0, r: WAVE_R0 * q, grow: WAVE_GROW * q, w: WAVE_W, hz: 0.4, from: t.seed, rank: i });
            });
            events.push({ type: 'throw', what: 'horn' });
        }
    }
    // The wall called in: its places and gap, who takes each place (the nearest soldiers,
    // matched in order across; fill-ins from far off; the rest away to the side).
    function callWall(b, run, events, hurt) {
        var gap = WALL_GAP[hurt ? 1 : 0], g = clamp(clamp(run.x, -X_MAX, X_MAX) + range(b.rng, -WALL_REACH, WALL_REACH), -X_MAX + gap / 2 + 1, X_MAX - gap / 2 - 1), places = [];
        for (var x = g - gap / 2 - SOLDIER_HALF; x >= -X_MAX - 4; x -= WALL_STEP) places.unshift(x);
        for (x = g + gap / 2 + SOLDIER_HALF; x <= X_MAX + 4; x += WALL_STEP) places.push(x);
        var men = run.hazards.filter(function (h) { return (h.kind === 'soldiertower' || h.kind === 'charger') && !h.leaving && !h.formation && h.z - run.z >= WALL_NEAR; }).sort(function (p, q) { return p.z - q.z; });
        var keep = men.slice(0, places.length);
        men.slice(places.length).forEach(function (h) { h.leaving = Math.sign(h.x) || 1; h.leaveV = WALL_LEAVE; h.vz = run.speed; h.homing = false; h.vx = 0; h.shots = 1; h.stowAt = run.time; });
        while (keep.length < places.length) { var t = soldierTower(b, run); t.fill = true; keep.push(t); }
        keep.sort(function (p, q) { return p.x - q.x; });
        var row = b.dist - 6, arrive = run.time + WALL_GATHER + WALL_HOLD + row / WALL_CLOSING;
        keep.forEach(function (h, i) {
            Object.assign(h, { kind: 'soldiertower', formation: { from: [h.x, h.z - run.z], to: [places[i], row], arrive: arrive }, homing: false, level: false, vx: 0, vy: 0, vz: run.speed, hx: SOLDIER_HALF, hz: SOLDIER_HALF, shots: 1, stowAt: run.time });
        });
        b.wall = { start: b.time, charge: b.time + WALL_GATHER + WALL_HOLD, men: keep, gap: [g - gap / 2, g + gap / 2], warned: true };
        events.push({ type: 'throw', what: 'wall' }, { type: 'charge' });
    }
    // Soldiers not needed in a row fly off to the side, ever faster, until well outside
    // anything the view can see at their distance.
    function leave(run, dt) {
        var any = false;
        run.hazards.forEach(function (h) {
            if (!h.leaving) return;
            h.leaveV += LEAVE_ACCEL * dt; h.x += h.leaving * h.leaveV * dt;
            h.lift = Math.min(WALL_LIFT, (h.lift || 0) + 3 * WALL_LIFT * dt); h.flying = true;
            if (Math.abs(h.x) > X_MAX + 2 * h.hx + 1.1 * (h.z - run.z + 2)) h.gone = any = true;
        });
        if (any) run.hazards = run.hazards.filter(function (h) { return !h.gone; });
    }
    function moveWall(b, run, dt, events) {
        var w = b.wall, u = clamp((b.time - w.start) / WALL_GATHER, 0, 1), e = u * u * (3 - 2 * u);
        w.men.forEach(function (h) {
            h.x = h.formation.from[0] + (h.formation.to[0] - h.formation.from[0]) * e;
            h.z = run.z + h.formation.from[1] + (h.formation.to[1] - h.formation.from[1]) * e;
            h.lift = WALL_LIFT * Math.sin(Math.PI * u); h.flying = u < 1;
        });
        if (b.time < w.charge) return;
        w.men.forEach(function (h) { h.vz = run.speed - WALL_CLOSING; h.charging = true; h.flying = true; h.lift = 0; });
        b.wall = null; b.towerAt = b.time;
        b.wallAt = b.time + ramp(b, WALL_EVERY[0], WALL_EVERY[1]);
        events.push({ type: 'throw', what: 'wallCharge' });
    }
    // One of the three's turn: a row of BURST golden walnuts across where the sleigh is.
    function goldBurst(b, run, events, who) {
        var gun = [b.x + who * MS_FLANK * MS_SCALE + 2.2 * MS_SCALE, b.y + 11 * MS_SCALE * (who ? 0.75 : 1), b.z - 4 * MS_SCALE], x0 = clamp(run.x, -X_MAX, X_MAX), y0 = clamp(run.y, lo(run), hi(run)), turn = b.rng() * Math.PI * 2;
        for (var i = 0; i < BURST; i++) {
            var off = (i - (BURST - 1) / 2) * BURST_SPREAD, tx = x0 + Math.cos(turn) * off, ty = y0 + Math.sin(turn) * off, time = (gun[2] - i * 0.3 - run.z) / GOLD_CLOSING;
            run.hazards.push({ kind: 'goldnut', shape: 'sphere', x: gun[0], y: gun[1], z: gun[2] - i * 0.3, vz: run.speed - GOLD_CLOSING, r: GOLD_R, glide: true, vx: (tx - gun[0]) / time, vy: (ty - gun[1]) / time,
                spin: b.rng() * 6, aimed: true, burst: b.burstId, at: [x0, y0] });
        }
        b.shot = { who: who, at: b.time };
        events.push({ type: 'throw', what: 'goldnuts', at: gun });
    }
    // The third night's Krampus, on open ground with the forest village at a distance: a hulking
    // horned beast on goat's legs, hung with chains and cowbells, a birch switch in one hand
    // and a wicker basket on his back, stomping from side to side (KR_SWAY). In turn, never
    // the same twice running, with calm spells between (KR_CALM):
    // - his chains (`chain`, `swing` lines CHAIN_W either side), CHAINS one after another
    //   CHAIN_EVERY apart (once hurt, each with another CHAIN_APART across swinging the
    //   other way), each hanging from CHAIN_TOP above the band anywhere across it, long
    //   enough to sweep the whole band below, swinging CHAIN_AMP either way of straight
    //   down at CHAIN_FREQ as it closes at CHAIN_CLOSING: watch its swing and be on the
    //   other side when it comes;
    // - his cowbells (`bell`, BELL_R), BELLS of them (more once hurt) BELL_EVERY apart, each
    //   flung at where the sleigh is as it leaves, or a little (up to BELL_LEAD seconds)
    //   along the way it is going, closing at BELL_CLOSING: keep moving, and not steadily;
    // - lashes of his birch switch (`birch`, lines ROD_W either side), LASHES of them (more
    //   once hurt) LASH_EVERY apart, each RODS rods fanned evenly over a quarter turn from a
    //   corner just outside the band (never the same corner twice running) right across
    //   it, closing at LASH_CLOSING: slip between two where they spread widest.
    var KR_DIST = 53, KR_SCALE = 1.25, KR_CALM = [0.9, 0.65], KR_SWAY = 8, KR_MOVES = ['chains', 'bells', 'birch'];
    var CHAINS = [2, 3], CHAIN_EVERY = 1.1, CHAIN_W = 0.6, CHAIN_TOP = 6, CHAIN_AMP = 0.6, CHAIN_FREQ = 1.5, CHAIN_CLOSING = 15, CHAIN_APART = 14;
    var BELLS = [7, 9], BELL_R = 1.1, BELL_EVERY = 0.28, BELL_CLOSING = 30, BELL_LEAD = 0.5;
    var LASHES = [3, 4], LASH_EVERY = 0.9, RODS = 9, ROD_W = 0.35, ROD_LEN = 60, LASH_CLOSING = 20;
    var CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    function chain(b, run, px, ph) {
        var py = hi(run) + CHAIN_TOP, half = (py - lo(run) + 2) / 2, s = { px: px, py: py, mid: -Math.PI / 2, amp: CHAIN_AMP, freq: CHAIN_FREQ, ph: ph }, a = s.mid + s.amp * Math.sin(ph);
        run.hazards.push({ kind: 'chain', shape: 'line', x: px + Math.cos(a) * half, y: py + Math.sin(a) * half, z: b.z - 6, vz: run.speed - CHAIN_CLOSING, hz: 0.6, len: half, w: CHAIN_W,
            turn: a, ax: Math.cos(a), ay: Math.sin(a), swing: s, age: 0 });
    }
    function chains(b, run, events, hurt) {
        var px = range(b.rng, -X_MAX + 4, X_MAX - 4), ph = b.rng() * Math.PI * 2;
        chain(b, run, px, ph);
        if (hurt) chain(b, run, clamp(px + (px > 0 ? -1 : 1) * CHAIN_APART, -X_MAX + 2, X_MAX - 2), ph + Math.PI);
        events.push({ type: 'throw', what: 'chain' });
    }
    function cowbell(b, run, events) {
        var lead = range(b.rng, 0, BELL_LEAD), tx = clamp(run.x + run.vx * lead, -X_MAX, X_MAX), ty = clamp(run.y + run.vy * lead, lo(run), hi(run)), from = [b.x - 4.8 * KR_SCALE, b.y + 9 * KR_SCALE, b.z - 4], t = (from[2] - run.z) / BELL_CLOSING;
        run.hazards.push({ kind: 'bell', shape: 'sphere', x: from[0], y: from[1], z: from[2], vz: run.speed - BELL_CLOSING, r: BELL_R, glide: true, vx: (tx - from[0]) / t, vy: (ty - from[1]) / t, spin: b.rng() * 6, aimed: true });
        events.push({ type: 'throw', what: 'bell' });
    }
    function lash(b, run, events) {
        var ks = [0, 1, 2, 3].filter(function (k) { return k !== b.corner; }), k = b.corner = ks[Math.floor(b.rng() * ks.length)], c = CORNERS[k];
        var hx = c[0] * (X_MAX + 3), hy = c[1] < 0 ? lo(run) - 3 : hi(run) + 3, base = Math.atan2(-c[1], -c[0]) - Math.PI / 4, u = b.rng(), half = ROD_LEN / 2;
        for (var i = 0; i < RODS; i++) {
            var a = base + (i + u) * Math.PI / 2 / RODS;
            run.hazards.push({ kind: 'birch', shape: 'line', x: hx + Math.cos(a) * half, y: hy + Math.sin(a) * half, z: b.z - 6 - i * 0.15, vz: run.speed - LASH_CLOSING, hz: 0.3,
                ax: Math.cos(a), ay: Math.sin(a), len: half, w: ROD_W, hub: [hx, hy], lash: b.lashes = (b.lashes || 0) + (i ? 0 : 1) });
        }
        events.push({ type: 'throw', what: 'birch' });
    }
    // The Yule Cat in either temper (see CAT_DIST .. TREE_DONE, CATS); its weak points are
    // its brow, the bell on its collar and its front paws.
    function catKind(kind) {
        var c = CATS[kind];
        return {
            dist: CAT_DIST,
            weak: scaled([[0, 16.2, -8.5], [0, 10.2, -9.1], [-2.6, 1.4, -6.9], [2.6, 1.4, -6.9]], CAT_SCALE),
            move: function (b, run, dt) {
                b.roofs = true; b.base = b.base || 0;
                b.base += ((b.ground || 0) - b.base) * Math.min(1, CAT_SETTLE * dt);
                if (b.charge === 'rush' || b.charge === 'grab') {
                    var p = clamp((b.from.dist - b.dist) / (b.from.dist - GRAB_DIST), 0, 1);
                    b.x = b.from.x + (b.target.x - b.from.x) * p; b.y = b.from.y + (b.target.y - CAT_MID - b.from.y) * p + POUNCE_ARC * Math.sin(Math.PI * p);
                    return;
                }
                if (b.charge === 'back') {
                    var q = clamp((b.dist - GRAB_DIST) / (CAT_DIST - GRAB_DIST), 0, 1);
                    b.y = b.base + (b.target.y - CAT_MID - b.base) * (1 - q) + POUNCE_ARC * Math.sin(Math.PI * q);
                    return;
                }
                if (b.charge || b.bristle) { b.y = b.base; return; }
                if (!b.hop || b.time >= b.hop.end) {
                    var dx = (b.rng() < 0.5 ? -1 : 1) * range(b.rng, c.hopX[0], c.hopX[1]), to = b.x + dx;
                    if (Math.abs(to) > 17) to = b.x - dx;
                    b.hop = { from: b.x, to: clamp(to, -17, 17), fromD: b.dist, toD: CAT_DIST + range(b.rng, -CAT_HOP_Z, CAT_HOP_Z), start: b.time, end: b.time + CAT_HOP, landed: !!b.hop };
                }
                var k = (b.time - b.hop.start) / CAT_HOP;
                b.x = b.hop.from + (b.hop.to - b.hop.from) * k; b.y = b.base + c.jump * Math.sin(Math.PI * k);
                b.dist = b.hop.fromD + (b.hop.toD - b.hop.fromD) * k;
            },
            step: function (b, run, dt, events) {
                var hurt = b.hp <= b.max / 2;
                b.pace = c.pace || 1;
                // Landing: the pines near where it lands go over.
                if (b.hop && b.hop.landed) {
                    b.hop.landed = false;
                    run.decor.forEach(function (d) { if (!d.fallAt && Math.abs(d.z - b.z) < 12 && Math.abs(d.x - b.x) < 20) { d.fallAt = run.time; d.fallWay = d.x < b.x ? -1 : 1; } });
                    events.push({ type: 'stomp', at: [b.x, b.y, b.z - 3] });
                    topple(b, run, events);
                }
                if (b.charge === 'warn' && b.time >= b.chargeAt) {
                    b.charge = 'rush'; b.from = { x: b.x, y: b.y, dist: b.dist };
                    events.push({ type: 'throw', what: 'pounce' });
                } else if (b.charge === 'rush') {
                    b.dist = Math.max(GRAB_DIST, b.dist - POUNCE_SPEED * dt);
                    if (b.dist === GRAB_DIST) { b.charge = 'grab'; b.grabEnd = b.time + GRAB_TIME; b.x = b.target.x; b.y = b.target.y - CAT_MID; events.push({ type: 'throw', what: 'grab' }); }
                } else if (b.charge === 'grab') { if (b.time >= b.grabEnd) b.charge = 'back'; }
                else if (b.charge === 'back') {
                    b.dist = Math.min(CAT_DIST, b.dist + BACK_SPEED * dt);
                    if (b.dist === CAT_DIST) { b.charge = null; b.hop = null; b.nextAt = b.time + ramp(b, c.calm[0], c.calm[1]); }
                }
                if (b.claws && b.time >= b.clawAt) { b.claws--; b.clawAt = b.time + CLAW_AGAIN; claw(b, run, events, c.claw); }
                if (b.bristle && b.time >= b.bristle.next) {
                    bristleRing(b, run, events);
                    if (--b.bristle.left) b.bristle.next = b.time + BRISTLE_AGAIN;
                    else { b.bristle = null; b.hop = null; b.nextAt = b.time + ramp(b, c.calm[0], c.calm[1]); }
                }
                if (b.charge || b.bristle || b.time < b.nextAt) return;
                var moves = c.moves.filter(function (m) { return m[0] !== b.last; }), total = moves.reduce(function (s, m) { return s + m[1]; }, 0), roll = b.rng() * total, pick = moves[moves.length - 1][0];
                for (var i = 0; i < moves.length; i++) { roll -= moves[i][1]; if (roll < 0) { pick = moves[i][0]; break; } }
                b.last = pick;
                if (pick === 'pounce') {
                    b.charge = 'warn'; b.target = { x: clamp(run.x, -X_MAX, X_MAX), y: clamp(run.y, lo(run), hi(run)) }; b.chargeAt = b.time + POUNCE_WARN; b.lit = -1;
                    events.push({ type: 'charge' });
                    return;
                }
                if (pick === 'bristle') {
                    b.bristle = { start: b.time, next: b.time + BRISTLE_WARN, left: BRISTLE_RINGS[hurt ? 1 : 0] };
                    events.push({ type: 'throw', what: 'hiss' });
                    return;
                }
                var webs = c.webs && c.webs[hurt ? 1 : 0];
                if (pick === 'spire' && !smashSpire(b, run, events)) pick = 'claw';
                if (pick === 'yarn') yarns(b, run, events, c.yarns, c.yarnR);
                else if (pick === 'web') yarnWeb(b, run, events, webs[0] + Math.floor(b.rng() * (webs[1] - webs[0] + 1)));
                else if (pick === 'claw') { b.clawSlant = undefined; claw(b, run, events, c.claw); b.claws = c.claw.swipes[hurt ? 1 : 0] - 1; b.clawAt = b.time + CLAW_AGAIN; }
                b.nextAt = b.time + ramp(b, c.calm[0], c.calm[1]);
            },
            // Its grab reaches the spot it pounced at, right in front of it.
            hits: function (b, box) {
                return b.charge === 'grab' && box.x1 > b.target.x - GRAB_HALF[0] && box.x0 < b.target.x + GRAB_HALF[0] && box.y1 > b.target.y - GRAB_HALF[1] && box.y0 < b.target.y + GRAB_HALF[1];
            },
        };
    }
    var KINDS = {
        // The third night's Krampus (see KR_DIST .. LASH_CLOSING); his weak points are his
        // face, the big cowbell on his chest and the two at his shoulders.
        krampus: {
            dist: KR_DIST,
            scale: KR_SCALE,
            weak: scaled([[0, 17.2, -3.4], [0, 11.2, -3.7], [-3.4, 13.6, -3], [3.4, 13.6, -3]], KR_SCALE),
            move: function (b, run, dt) {
                var k = Math.min(1, 2 * dt);
                b.x += (KR_SWAY * Math.sin(b.time * 0.35) - b.x) * (dt ? k : 1);
                b.y = 0.5 * Math.abs(Math.sin(b.time * 2.2));
            },
            step: function (b, run, dt, events) {
                var hurt = b.hp <= b.max / 2;
                if (b.doing && b.time >= b.next) {
                    if (b.doing === 'chains') chains(b, run, events, hurt); else if (b.doing === 'bells') cowbell(b, run, events); else lash(b, run, events);
                    if (--b.left) b.next = b.time + (b.doing === 'chains' ? CHAIN_EVERY : b.doing === 'bells' ? BELL_EVERY : LASH_EVERY);
                    else { b.doing = null; b.nextAt = b.time + ramp(b, KR_CALM[0], KR_CALM[1]); }
                }
                if (!b.doing && b.time >= b.nextAt) {
                    var moves = KR_MOVES.filter(function (m) { return m !== b.last; }), pick = moves[Math.floor(b.rng() * moves.length)];
                    b.last = b.doing = pick; b.next = b.time + 0.3;
                    b.left = (pick === 'chains' ? CHAINS : pick === 'bells' ? BELLS : LASHES)[hurt ? 1 : 0];
                }
            },
        },
        // The second night's mech soldier squad (see MS_DIST .. GOLD_CLOSING); its weak
        // points are the captain's face and his popgun's sight, and his two men's chests.
        mechSoldiers: {
            dist: MS_DIST,
            weak: scaled([[0, 15.5, -1.2], [2.4, 12.4, -5.6], [-MS_FLANK, 8.6, -1], [MS_FLANK, 8.6, -1]], MS_SCALE),
            move: function (b, run, dt) {
                var k = Math.min(1, 2 * dt);
                b.x += (7 * Math.sin(b.time * 0.4) - b.x) * (dt ? k : 1);
                b.y += (lo(run) + MS_FLY + 1.2 * Math.sin(b.time * 1.3) - b.y) * (dt ? k : 1);
            },
            step: function (b, run, dt, events) {
                var hurt = b.hp <= b.max / 2;
                leave(run, dt);
                if (b.wall) moveWall(b, run, dt, events);
                else if (b.time >= (b.wallAt || WALL_FIRST)) callWall(b, run, events, hurt);
                else if (b.time >= (b.towerAt || 0)) {
                    soldierTower(b, run);
                    b.towerAt = b.time + ramp(b, TOWER_EVERY[0], TOWER_EVERY[1]) * range(b.rng, 0.6, 1.4);
                }
                run.hazards.forEach(function (t) { if (t.kind === 'soldiertower') man(b, run, t, events, hurt); });
                if (b.wall) return;
                if (b.bursts) {
                    if (b.time < b.burstAt) return;
                    goldBurst(b, run, events, [0, -1, 1][b.bursts.done % 3]);
                    b.bursts.done++;
                    b.burstAt = b.time + BURST_EVERY;
                    if (b.bursts.done >= b.bursts.n) { b.bursts = null; b.nextAt = b.time + ramp(b, MS_CALM[0], MS_CALM[1]); }
                    return;
                }
                if (b.time < (b.nextAt || 1.5)) return;
                b.bursts = { n: BURSTS[hurt ? 1 : 0], done: 0 }; b.burstAt = b.time; b.burstId = Math.floor(b.rng() * 1e9);
            },
        },
        yuleCat: catKind('yuleCat'),
        rageCat: catKind('rageCat'),
        // The second night's bird squad (see SQUAD_DIST .. MOB_OFF), weak at SQUAD_WEAK.
        birds: {
            dist: SQUAD_DIST,
            weak: SQUAD_WEAK,
            move: function (b, run, dt) {
                var k = Math.min(1, 3 * dt);
                b.x += (8 * Math.sin(b.time * 0.45) - b.x) * (dt ? k : 1);
                b.y += (lo(run) + 12 + 1.5 * Math.sin(b.time * 1.1) - b.y) * (dt ? k : 1);
                b.dist = SQUAD_DIST + SQUAD_SWAY * Math.sin(b.time * 0.35);
            },
            step: function (b, run, dt, events) {
                swoop(b, run);
                squad(b, run, events, BIRD_SQUAD);
            },
        },
        // The second night's mech bird squad (see MB_GAP .. DIVE_BACK), flying as the bird
        // squad does, with its weak points.
        mechBirds: {
            dist: SQUAD_DIST,
            weak: SQUAD_WEAK,
            move: function (b, run, dt) {
                var k = Math.min(1, 3 * dt);
                b.x += (8 * Math.sin(b.time * 0.45) - b.x) * (dt ? k : 1);
                b.y += (lo(run) + 12 + 1.5 * Math.sin(b.time * 1.1) - b.y) * (dt ? k : 1);
                b.dist = SQUAD_DIST + SQUAD_SWAY * Math.sin(b.time * 0.35);
            },
            step: function (b, run, dt, events) {
                if (b.spot) aimSpot(b, run, dt, events);
                squad(b, run, events, MECH_SQUAD);
            },
        },
        // The second night's gingerbread man (see GINGER_DIST .. CANE_CLOSING).
        gingerbread: {
            dist: GINGER_DIST,
            scale: GINGER_SCALE,
            weak: scaled([[0, 2.4, -1.4], [-3.1, -0.4, -0.9], [3.1, -0.4, -0.9], [0, -1.0, -1.0]], GINGER_SCALE),
            move: function (b, run, dt) {
                var k = Math.min(1, 3 * dt);
                b.x += (10 * Math.sin(b.time * 0.6) - b.x) * (dt ? k : 1);
                b.y += (lo(run) + 13.5 + 2 * Math.abs(Math.sin(b.time * 1.7)) - b.y) * (dt ? k : 1);
            },
            step: function (b, run, dt, events) {
                var hurt = b.hp <= b.max / 2;
                b.sweets = b.sweets || { minis: GINGER_FIRST.minis, syrup: GINGER_FIRST.syrup, cream: GINGER_FIRST.cream, canes: GINGER_FIRST.canes };
                b.ribbons = b.ribbons || []; b.flocks = b.flocks || [];
                Object.keys(b.sweets).forEach(function (m) {
                    if (b.time < b.sweets[m]) return;
                    if (m === 'minis') gingerlings(b, run, events);
                    else if (m === 'syrup' || m === 'cream') { syrup(b, run, events, 0, m); if (hurt) syrup(b, run, events, SYRUP_CROSS, m); }
                    else cane(b, run, events);
                    b.sweets[m] = b.time + ramp(b, GINGER_EVERY[m][0], GINGER_EVERY[m][1]) * (m === 'canes' ? range(b.rng, CANE_EVERY[0], CANE_EVERY[1]) : range(b.rng, 0.8, 1.2));
                });
                release(b, run);
                pour(b, run);
            },
        },
        // The second night's last boss, the Frost Phoenix (see BIRD_DIST .. RAIN_RATE).
        icebird: {
            dist: BIRD_DIST,
            weak: scaled([[0, -0.6, -2.2], [-6.2, 1.0, 0.6], [6.2, 1.0, 0.6], [0, 3.1, -4.7]], BIRD_SCALE),
            move: function (b, run, dt) {
                var k = Math.min(1, 3 * dt);
                b.x += (8 * Math.sin(b.time * 0.5) - b.x) * (dt ? k : 1);
                b.y += (lo(run) + 12.5 + 2.2 * Math.sin(b.time * 0.8) - b.y) * (dt ? k : 1);
            },
            step: function (b, run, dt, events) {
                var bar = b.bar - 1, calm = ramp(b, BIRD_CALM[bar][0], BIRD_CALM[bar][1]);
                b.flow += dt * ramp(b, RAIN_RATE[bar][0], RAIN_RATE[bar][1]);
                for (; b.flow >= 1; b.flow--) iceCrystal(b, run);
                if (b.comets && b.time >= b.comets.fire) {
                    var from = [b.x, b.y - 1, b.z - 6], t = (from[2] - run.z) / COMET_CLOSING;
                    b.comets.spots.forEach(function (s) {
                        run.hazards.push({ kind: 'comet', shape: 'sphere', x: from[0], y: from[1], z: from[2], vz: run.speed - COMET_CLOSING, r: COMET_R, glide: true, vx: (s.x - from[0]) / t, vy: (s.y - from[1]) / t, spin: b.rng() * 6 });
                    });
                    events.push({ type: 'throw', what: 'comets' });
                    b.comets = null;
                }
                if (b.doing && b.time >= b.next) {
                    if (b.doing === 'pinwheel') { pinwheel(b, run, PIN_LAYERS - b.left); b.next = b.time + PIN_EVERY; }
                    else if (b.doing === 'curtain') {
                        var c = b.curtain;
                        c.gap = curtainPath(c, c.id);
                        curtainWall(b, run);
                        c.id++; b.next = b.time + CURTAIN_EVERY;
                    } else if (b.doing === 'comets') { cometVolley(b, run, events); b.next = b.time + COMET_WARN + COMET_AGAIN; }
                    else { featherSweep(b, run, events); b.next = b.time + FAN_EVERY; }
                    if (!--b.left) { b.doing = null; b.nextAt = b.time + calm + (b.last === 'pinwheel' ? 0.6 : b.last === 'comets' ? COMET_WARN : 0); }
                }
                if (!b.doing && b.time >= b.nextAt) {
                    // Each move reaches the sleigh only once the last has gone by.
                    var moves = Object.keys(BIRD_MOVES).filter(function (m) { return m !== b.last && (bar || m !== 'comets'); }), total = moves.reduce(function (s, m) { return s + BIRD_MOVES[m]; }, 0);
                    var roll = b.rng() * total, pick = moves.find(function (m) { roll -= BIRD_MOVES[m]; return roll < 0; }) || moves[moves.length - 1];
                    b.last = b.doing = pick;
                    b.next = Math.max(b.time + 0.3, clearAt(run, b) + 0.4 - (b.dist - 6) / (pick === 'curtain' ? CURTAIN_CLOSING : pick === 'pinwheel' ? PIN_CLOSING : FAN_CLOSING));
                    if (pick === 'pinwheel') {
                        b.left = PIN_LAYERS;
                        b.pin = { x: clamp(b.x, -X_MAX + 6, X_MAX - 6), y: clamp(b.y - 1, lo(run) + 4, hi(run) - 4), turn: b.rng() * Math.PI * 2, dir: b.rng() < 0.5 ? -1 : 1, id: (b.pin ? b.pin.id : 0) + 1 };
                        events.push({ type: 'throw', what: 'pinwheel' });
                    } else if (pick === 'curtain') {
                        b.left = CURTAIN_WAVES[bar];
                        b.curtain = curtainCurve(b, run, bar);
                        events.push({ type: 'throw', what: 'curtain' });
                    } else if (pick === 'comets') { b.left = COMET_VOLLEYS; b.next = b.time + 0.3; }
                    else b.left = FANS[bar];
                }
            },
        },
        // Stage 1: stands in the snowfield and heaves a few big snowballs of all sizes at a
        // time anywhere in the band, always leaving a spot to dodge to; once hurt, one
        // comes at the sleigh.
        snowman: {
            dist: 65, scale: 1.1,
            weak: scaled([[-8, 17, -1.5], [8, 17, -1.5], [0, 22.5, -3.4], [0, 13, -4.6]], 1.1),
            step: function (b, run, dt, events) {
                if (b.time < b.attackAt) return;
                var hurt = b.hp <= b.max / 2, n = 6, safe = null, first = range(b.rng, 2.2, 3.4);
                for (var k = 0; k < 8; k++) {
                    var a = range(b.rng, 0, Math.PI * 2);
                    safe = { x: clamp(run.x + Math.cos(a) * 7.5, -X_MAX + 1, X_MAX - 1), y: clamp(run.y + Math.sin(a) * 6.5, lo(run) + 1, hi(run) - 1) };
                    if (Math.hypot(safe.x - run.x, safe.y - run.y) >= first + 3.6) break;
                }
                var balls = hurt ? [{ x: clamp(run.x + range(b.rng, -1.2, 1.2), -X_MAX, X_MAX), y: clamp(run.y + range(b.rng, -1, 1), lo(run), hi(run)), r: first }] : [];
                for (var tries = 0; balls.length < n && tries < 80; tries++) {
                    var r = range(b.rng, 1.6, 4.9), p = { x: range(b.rng, -X_MAX - r, X_MAX + r), y: range(b.rng, lo(run) - r, hi(run) + r), r: r };
                    if (Math.hypot(p.x - safe.x, p.y - safe.y) < p.r + 3 || balls.some(function (q) { return Math.hypot(q.x - p.x, q.y - p.y) < q.r + p.r; })) continue;
                    balls.push(p);
                }
                balls.forEach(function (p) { run.hazards.push(projectile(b, 'snowball', p.x, p.y, b.z - 8, run.speed - 24, p.r)); });
                events.push({ type: 'throw', what: 'snowballs' });
                b.attackAt = b.time + ramp(b, 1.8, 1.3);
            },
        },
        // After downtown: a mech snowman hovering on a jet (MECH_HOVER) and swaying side to
        // side. It takes turns between its grid barrage (two waves, three once hurt, on a
        // checkerboard of its own each time, each wave on the points the last left empty,
        // so the way through is to step across to a neighbouring point) and its sweep
        // (a column up the whole band sliding across, either way; once hurt, another from the
        // other side SWEEP_AGAIN after it), with calm spells between.
        mechSnowman: {
            dist: 65, scale: 1.18,
            weak: scaled([[-8.4, 16.4, -3.3], [8.4, 16.4, -3.3], [0, 22.8, -3.5], [0, 12.4, -4.9]], 1.18),
            move: function (b, run) { b.x = 6 * Math.sin(b.time * 0.4); b.y = lo(run) - MECH_HOVER + 0.8 * Math.sin(b.time * 1.3); },
            step: function (b, run, dt, events) {
                var hurt = b.hp <= b.max / 2;
                if (b.sweepAgain && b.time >= b.sweepAgain.at) { sweep(run, b, 'x', b.sweepAgain.dir, range(b.rng, -X_MAX, X_MAX)); events.push({ type: 'throw', what: 'sweep' }); b.sweepAgain = null; }
                if (b.wave) {
                    if (b.time < b.wave.next) return;
                    var g = b.wave.grid;
                    grid(run, b, g);
                    events.push({ type: 'throw', what: 'grid' });
                    if (!--b.wave.left) { b.wave = null; b.attackAt = b.time + ramp(b, 1.8, 1.3); return; }
                    // The next wave: the same checkerboard, on the points this one left empty.
                    b.wave.grid = Object.assign({}, g, { parity: 1 - g.parity, id: Math.floor(b.rng() * 1e9) });
                    b.wave.next = b.time + GRID_CLEAR + 2 * g.r / GRID_CLOSING;
                    return;
                }
                if (b.time < b.attackAt) return;
                var pick = b.last === 'grid' ? 'sweep' : b.last === 'sweep' ? 'grid' : b.rng() < 0.5 ? 'grid' : 'sweep';
                b.last = pick;
                if (pick === 'grid') { b.wave = { grid: gridWave(b), left: hurt ? 3 : 2, next: b.time }; return; }
                var dir = b.rng() < 0.5 ? -1 : 1;
                sweep(run, b, 'x', dir, range(b.rng, -X_MAX, X_MAX));
                events.push({ type: 'throw', what: 'sweep' });
                if (hurt) b.sweepAgain = { at: b.time + SWEEP_AGAIN, dir: -dir };
                b.attackAt = b.time + ramp(b, 1.4, 1.05) + (hurt ? SWEEP_AGAIN : 0);
            },
        },
        // Stage 2: the captain drums while rows of giant nutcracker soldiers march down the
        // route shoulder to shoulder, taller than the band, each row leaving two openings of
        // varying widths across it, at uneven intervals. While a row is still on its way,
        // each of the next row's gaps is no further from the matching gap of that row (the
        // first from the sleigh when none is) than a pilot can cover at SIDESTEP in the time
        // between the two (less a moment to react), and never more than 16 across.
        nutcracker: {
            dist: 58, scale: 1.25,
            weak: scaled([[0, 10, -1.8], [0, 21.5, -0.5], [-5.5, 14, -0.8], [5.5, 16.5, -0.8]], 1.25),
            step: function (b, run, dt, events) {
                if (b.time < b.attackAt) return;
                var h = hi(run) + 2, closing = 14, at = b.time + (b.z - 6 - run.z) / closing;
                var prev = b.row && b.time < b.row.at ? b.row : null;
                var reach = prev ? clamp(SIDESTEP * (at - prev.at - 0.7), 4, 16) : 12;
                var near = function (from) { return range(b.rng, Math.max(-X_MAX + 2, from - reach), Math.min(X_MAX - 2, from + reach)); };
                var widths = [range(b.rng, OPENING[0], OPENING[1]), range(b.rng, OPENING[0], OPENING[1])];
                var gaps = [near(prev ? prev.gaps[0] : run.x)];
                // The second opening keeps a soldier's width (and a slit) from the first.
                var apart = (widths[0] + widths[1]) / 2 + 2.9;
                for (var tries = 0; gaps.length < 2 && tries < 40; tries++) {
                    var g = prev && tries < 20 ? near(prev.gaps[1]) : range(b.rng, -X_MAX + 2, X_MAX - 2);
                    if (Math.abs(g - gaps[0]) >= apart) gaps.push(g);
                }
                if (gaps.length < 2) gaps.push(gaps[0] + (gaps[0] < 0 ? apart : -apart));
                // The second opening moves (by at most half a step) so the soldiers between
                // the two stand exactly SOLDIER_STEP apart, like the rest of the rank,
                // rather than squeezed together.
                var l = gaps[0] < gaps[1] ? 0 : 1, r = 1 - l, between = (gaps[r] - widths[r] / 2) - (gaps[l] + widths[l] / 2);
                var fill = 2.6 + Math.max(0, Math.round((between - 2.6) / SOLDIER_STEP)) * SOLDIER_STEP;
                if (r === 1) gaps[1] = gaps[0] + widths[0] / 2 + fill + widths[1] / 2; else gaps[1] = gaps[0] - widths[0] / 2 - fill - widths[1] / 2;
                var soldier = function (x) { run.hazards.push({ kind: 'soldier', shape: 'box', x: x, y: h / 2, z: b.z - 6, vz: run.speed - closing, hx: 1.3, hy: h / 2, hz: 1, h: h }); };
                // Ranks march out from the outer edges of the two openings, and across
                // from one opening to the other.
                for (var x = gaps[l] - widths[l] / 2 - 1.3; x > -SOLDIER_SPAN - 1.3; x -= SOLDIER_STEP) soldier(x);
                for (x = gaps[r] + widths[r] / 2 + 1.3; x < SOLDIER_SPAN + 1.3; x += SOLDIER_STEP) soldier(x);
                for (x = gaps[l] + widths[l] / 2 + 1.3; x < gaps[r] - widths[r] / 2; x += SOLDIER_STEP) soldier(x);
                b.row = { gaps: gaps, widths: widths, at: at };
                events.push({ type: 'throw', what: 'row' });
                b.attackAt = b.time + ramp(b, 2.35, 1.8) * range(b.rng, 0.65, 1.35);
            },
        },
        // Stage 3: a wind-up teddy bear with a toy box of tricks, never the same twice
        // running: aimed blocks (its eyes glow as it stares at the sleigh, then throws
        // straight at where it is, again and again), a scatter of loose blocks, towers of
        // blocks to weave between followed by two rails of blocks to duck or climb past,
        // (and, only for a bear given b.walls, a see-through wall of blocks, alone:
        // WALL_CALM).
        bear: {
            dist: 58,
            weak: [[0, 27.2, -0.3], [-7.4, 9.8, -3.6], [7.4, 9.8, -3.6], [0, 8.6, -6.2]],
            step: function (b, run, dt, events) {
                if (b.rails && b.time >= b.rails) { b.rails = 0; rails(run, b); events.push({ type: 'throw', what: 'blocks' }); }
                if (b.wallAt) {
                    if (b.time < b.wallAt) return;
                    b.wallAt = 0;
                    lattice(run, b, run.speed - WALL_CLOSING);
                    events.push({ type: 'throw', what: 'blocks' });
                    b.attackAt = b.time + wallTravel(b) + 0.2;
                    return;
                }
                if (b.aim) {
                    if (b.time < b.aim.next) return;
                    var thrown = block(b, clamp(run.x, -X_MAX, X_MAX), clamp(run.y, lo(run), hi(run)), AIMED_HALF, run.speed - AIMED_CLOSING);
                    thrown.aimed = true;
                    run.hazards.push(thrown);
                    events.push({ type: 'throw', what: 'aimed' });
                    b.aim.left--; b.aim.next = b.time + AIMED_EVERY;
                    if (!b.aim.left) { b.aim = null; b.attackAt = b.time + ramp(b, 1.8, 1.2); }
                    return;
                }
                if (b.time < b.attackAt || b.rails) return;
                // Towers and rails come on their own, now and then the rails right behind
                // the towers (`stacks`).
                var options = [['aim', 2.2], ['scatter', 2], ['towers', 1.3], ['rails', 0.9], ['stacks', 0.6]].concat(b.walls ? [['wall', 1.6]] : []).filter(function (o) { return o[0] !== b.last; });
                var total = options.reduce(function (s, o) { return s + o[1]; }, 0), roll = b.rng() * total, pick = options[0][0];
                for (var i = 0, at = 0; i < options.length; i++) { at += options[i][1]; if (roll < at) { pick = options[i][0]; break; } }
                b.last = pick;
                b.attackAt = b.time + ramp(b, 3, 2.1);
                if (pick === 'wall') { b.wallAt = Math.max(b.time, clearAt(run, b) + WALL_CALM - wallTravel(b)); return; }
                if (pick === 'aim') {
                    b.aim = { next: b.time + 1, left: 2 + (b.rng() < 0.5 ? 1 : 0) };
                    events.push({ type: 'aim' });
                    return;
                }
                if (pick === 'scatter') {
                    var safe = safeSpot(run, b, 4);
                    for (var n = 0, tries = 0; n < 12 && tries < 150; tries++) {
                        var s = range(b.rng, 1.2, 2.4), x = range(b.rng, -X_MAX - s, X_MAX + s), y = range(b.rng, lo(run) - s, hi(run) + s);
                        if (Math.abs(x - safe.x) < s + 3 && Math.abs(y - safe.y) < s + 2.6) continue;
                        run.hazards.push(block(b, x, y, s, run.speed - 26)); n++;
                    }
                } else if (pick === 'rails') rails(run, b);
                else {
                    var gap = clamp(run.x + range(b.rng, -7, 7), -X_MAX + 3, X_MAX - 3), placed = [], half = Math.ceil((hi(run) + 2) / BLOCK) * BLOCK / 2, columns = gridColumns();
                    for (var t = 0; t < 30 && placed.length < 4; t++) {
                        var tx = columns[Math.floor(b.rng() * columns.length)];
                        if (Math.abs(tx - gap) < 6 || placed.some(function (p) { return Math.abs(p - tx) < 7.5; })) continue;
                        placed.push(tx);
                        run.hazards.push({ kind: 'stack', shape: 'box', x: tx, y: half, z: b.z - 6, vz: run.speed - 18, hx: 2.2, hy: half, hz: 2.2, seed: Math.floor(b.rng() * 1e6) });
                    }
                    if (pick === 'stacks') b.rails = b.time + RAILS_AFTER;
                }
                events.push({ type: 'throw', what: 'blocks' });
            },
        },
        // Stage 4: a big rival black sleigh racing over the city (its towers and smoke
        // stay). It throws coal and releases crows; every few seconds it lines up with the
        // sleigh, with a warning, and fires a quick stream of presents, each at where the
        // sleigh is as it leaves, or, less often and once worn a little, charges back
        // along the route at where the sleigh was.
        rival: {
            dist: RIVAL_DIST,
            weak: scaled([[-1.1, 1.3, -0.6], [1.1, 1.3, -0.6], [0, 2.8, 0.4]], RIVAL_SCALE),
            move: function (b, run, dt) {
                var aim = b.charge === 'warn' ? b.target : b.volley ? { x: run.x, y: clamp(run.y, lo(run) + 1, hi(run) - 1) } : null;
                if (aim) { b.x += (aim.x - b.x) * Math.min(1, 8 * dt); b.y += (aim.y - b.y) * Math.min(1, 8 * dt); return; }
                if (b.charge) return;
                b.x += (run.x - b.x) * Math.min(1, 0.6 * dt);
                b.y += (clamp(run.y, lo(run) + 3, hi(run) - 4) - b.y) * Math.min(1, 0.5 * dt);
            },
            step: function (b, run, dt, events) {
                var rest = ramp(b, 3.8, 2.7);
                if (b.charge === 'warn' && b.time >= b.chargeAt) b.charge = 'rush';
                else if (b.charge === 'rush') { b.dist -= CHARGE_SPEED * dt; if (b.dist < -16) { b.charge = 'return'; b.dist = 80; } }
                else if (b.charge === 'return') { b.dist = Math.max(RIVAL_DIST, b.dist - 25 * dt); if (b.dist === RIVAL_DIST) { b.charge = null; b.specialAt = b.time + rest; } }
                if (b.charge) return;
                if (b.volley) {
                    if (b.time >= b.volley.fire && b.time >= b.volley.next) {
                        run.hazards.push({ kind: 'present', shape: 'box', x: clamp(run.x, -X_MAX, X_MAX), y: clamp(run.y, lo(run), hi(run)), z: b.z - 6,
                            vz: run.speed - PRESENT_SPEED, hx: 0.55, hy: 0.55, hz: 0.55, spin: b.rng() * 6 });
                        events.push({ type: 'throw', what: 'present' });
                        b.volley.next = b.time + 0.24;
                        if (!--b.volley.left) { b.volley = null; b.specialAt = b.time + rest; b.attackAt = Math.max(b.attackAt, b.time + 0.8); }
                    }
                    return;
                }
                if (b.time >= b.specialAt) {
                    if (b.hp <= b.max * 0.8 && b.rng() < 0.35) {
                        b.charge = 'warn'; b.target = { x: run.x, y: run.y }; b.chargeAt = b.time + 1; b.lit = -1;
                        events.push({ type: 'charge' });
                    } else {
                        b.volley = { fire: b.time + 0.9, next: 0, left: b.hp > b.max / 2 ? 6 : 8 };
                        events.push({ type: 'volley' });
                    }
                    return;
                }
                // Coal in small handfuls, three times as often as a big volley would come.
                if (b.time >= b.attackAt) {
                    scatter(run, b, 'coal', Math.round((8.8 + 2.4 * (1 - b.hp / b.max)) / 3), 1.6, COAL_CLOSING, 5.2, 7);
                    events.push({ type: 'throw', what: 'coal' });
                    b.attackAt = b.time + ramp(b, 1, 0.75) / 3;
                }
                if (b.time >= b.crowAt) {
                    var cx = range(b.rng, -X_MAX + 3, X_MAX - 3), cy = range(b.rng, lo(run) + 2, hi(run) - 1);
                    for (var i = 0; i < 6; i++) run.hazards.push({ kind: 'crow', shape: 'sphere', x: cx + range(b.rng, -2.2, 2.2), y: cy + range(b.rng, -1.5, 1.5), z: b.z - 4 + range(b.rng, -2, 2), vz: 0, r: 0.55, phase: b.rng() * 6 });
                    events.push({ type: 'throw', what: 'crows' });
                    b.crowAt = b.time + range(b.rng, 2.5, 3.5);
                }
            },
            hits: function (b, box) {
                return b.charge === 'rush' && box.x1 > b.x - RIVAL_HALF[0] && box.x0 < b.x + RIVAL_HALF[0] && box.y1 > b.y - RIVAL_HALF[1] && box.y0 < b.y + RIVAL_HALF[1]
                    && box.z1 > b.z - 4 * RIVAL_SCALE && box.z0 < b.z + 3 * RIVAL_SCALE;
            },
        },
        // Stage 5: an ice dragon over the open snowfield at dawn, with two bars of health.
        // On the first (firstBar): ice twisters and a lunge, in turn, with a thin stream of
        // icicles and frequent wing slashes. On the second, a steady stream of glowing
        // icicles and slashes now and then; now and then it hovers, takes aim at the
        // sleigh and breathes a beam of ice down the
        // route for a few seconds, swinging after the sleigh, but slower than it can fly,
        // while thinner shafts of ice stand where it fixed them at the warning; and it
        // sends wisps of ice, one at a time, that steer after the sleigh until they are
        // close, then fly straight on.
        dragon: {
            dist: 60, scale: DRAGON_SCALE,
            weak: scaled([[0, -1.5, -2.2], [-7, 1.5, 0], [7, 1.5, 0], [0, 4, -6.5]], DRAGON_SCALE),
            move: function (b, run, dt) {
                var k = Math.min(1, 3 * dt);
                if (b.charge === 'warn') { b.x += (b.target.x - b.x) * Math.min(1, 6 * dt); b.y += (b.target.y - DRAGON_MID - b.y) * Math.min(1, 6 * dt); return; }
                if (b.charge === 'rush') {
                    if (b.dist > LUNGE_COMMIT) { b.x = toward(b.x, clamp(run.x, -X_MAX, X_MAX), LUNGE_TURN * dt); b.y = toward(b.y, run.y - DRAGON_MID, LUNGE_TURN * dt); }
                    return;
                }
                if (b.beam) { b.x += (b.beam.x - MOUTH[0] - b.x) * Math.min(1, 6 * dt); b.y += (b.beam.y - MOUTH[1] - b.y) * Math.min(1, 6 * dt); return; }
                b.x += (9 * Math.sin(b.time * 0.45) - b.x) * (dt ? k : 1);
                b.y += (lo(run) + 11 + 3 * Math.sin(b.time * 0.7) - b.y) * (dt ? k : 1);
            },
            step: function (b, run, dt, events) {
                if (b.bar < b.bars) return firstBar(b, run, dt, events);
                if (b.beam) {
                    if (!b.beam.burning && b.time >= b.beam.fire) { b.beam.burning = true; events.push({ type: 'throw', what: 'beam' }); }
                    var swing = (b.time < b.beam.fire ? BEAM_AIM_SPEED : BEAM_BURN_SPEED) * dt;
                    b.beam.x = toward(b.beam.x, clamp(run.x, -X_MAX, X_MAX), swing);
                    b.beam.y = toward(b.beam.y, clamp(run.y, lo(run), hi(run)), swing);
                    if (b.time >= b.beam.end) { b.beam = null; b.beamAt = b.time + ramp(b, BEAM_EVERY[0], BEAM_EVERY[1]); b.attackAt = b.time + 0.8; }
                    return;
                }
                if (b.time >= b.beamAt) {
                    b.beam = { x: clamp(run.x, -X_MAX, X_MAX), y: clamp(run.y, lo(run), hi(run)), fire: b.time + BEAM_AIM, end: b.time + BEAM_AIM + BEAM_BURN, shafts: shaftSpots(run, b) };
                    events.push({ type: 'beam' });
                    return;
                }
                if (b.time >= b.slashAt) slash(b, run, events);
                // Icicles in a steady stream, more as it tires, each anywhere across the band
                // and a little past its edges.
                if (b.time >= b.attackAt) {
                    b.flow += dt * (ICICLE_RATE[0] + (ICICLE_RATE[1] - ICICLE_RATE[0]) * (1 - b.hp / b.max));
                    var out = ICICLE_HALF + 0.5;
                    for (; b.flow >= 1; b.flow--) run.hazards.push(projectile(b, 'icicle', range(b.rng, -X_MAX - out, X_MAX + out), range(b.rng, lo(run) - out, hi(run) + out), b.z - 6, run.speed - 32, 0));
                    if (b.time >= b.tinkleAt) { events.push({ type: 'throw', what: 'icicles' }); b.tinkleAt = b.time + 0.35; }
                }
                // Wisps one at a time, now and then.
                if (b.time >= b.wispAt) {
                    run.hazards.push({ kind: 'wisp', shape: 'sphere', x: b.x + range(b.rng, -6, 6), y: b.y + 2, z: b.z - 8, vz: run.speed - 20, r: 0.9,
                        homing: true, vx: 0, vy: 0, lat: 7.5, turn: 12, commit: 14 });
                    events.push({ type: 'throw', what: 'wisps' });
                    b.wispAt = b.time + ramp(b, WISP_EVERY[0], WISP_EVERY[1]) * range(b.rng, 0.6, 1.4);
                }
            },
            // Its body while it lunges; the beam along its current line, and the shafts
            // where they stand.
            hits: function (b, box) {
                if (b.charge === 'rush') {
                    return box.x1 > b.x - DRAGON_HALF[0] && box.x0 < b.x + DRAGON_HALF[0] && box.y1 > b.y + DRAGON_MID - DRAGON_HALF[1] && box.y0 < b.y + DRAGON_MID + DRAGON_HALF[1]
                        && box.z1 > b.z + DRAGON_BODY[0] && box.z0 < b.z + DRAGON_BODY[1];
                }
                var beam = b.beam;
                if (!beam || b.time < beam.fire) return false;
                var on = function (x, y, r) { return box.x1 > x - r && box.x0 < x + r && box.y1 > y - r && box.y0 < y + r; };
                return on(beam.x, beam.y, BEAM_R) || beam.shafts.some(function (s) { return on(s.x, s.y, SHAFT_R); });
            },
        },
    };
    var BEAM_R = 1.26;
    // The ice dragon's first bar (see ICICLE_FIRST .. BAR_REST).
    // Slashes never share the way with twisters: they come only in the calm spells between
    // big moves (CALM seconds, unhurt to nearly beaten, from when the last twister has
    // passed or the lunge is back), and a twister waits for the last blade to pass.
    // A set of twisters is two with chance TWISTER_PAIR, else one.
    var CALM = [4.3, 3.2], TWISTER_PAIR = 0.275;
    function ahead(run, kind) { return run.hazards.some(function (h) { return h.kind === kind && h.z + (h.hz || 0) > run.z - 1; }); }
    function firstBar(b, run, dt, events) {
        var home = KINDS.dragon.dist, calm = ramp(b, CALM[0], CALM[1]);
        if (b.charge === 'warn' && b.time >= b.chargeAt) { b.charge = 'rush'; events.push({ type: 'throw', what: 'lunge' }); }
        else if (b.charge === 'rush') { b.dist -= LUNGE_SPEED * dt; if (b.dist < -22) { b.charge = 'return'; b.dist = 95; } }
        else if (b.charge === 'return') { b.dist = Math.max(home, b.dist - 30 * dt); if (b.dist === home) { b.charge = null; b.nextAt = b.time + calm; } }
        if (b.charge) return;
        if (!b.doing && b.time >= b.slashAt) slash(b, run, events);
        if (b.doing === 'twister' && b.left && b.time >= b.next && !ahead(run, 'slash')) {
            var top = hi(run) + TWISTER_TOP;
            run.hazards.push({ kind: 'twister', shape: 'box', x: clamp(run.x + range(b.rng, -4, 4), -X_MAX + 2, X_MAX - 2), y: top / 2, z: b.z - 6, vz: run.speed - TWISTER_CLOSING,
                hx: TWISTER_HALF, hy: top / 2, hz: TWISTER_HALF, aimed: true, spin: b.rng() * 6, band: [lo(run), hi(run)] });
            events.push({ type: 'throw', what: 'twister' });
            b.left--; b.next = b.time + range(b.rng, 1.4, 1.8);
        }
        if (b.doing === 'twister' && !b.left) b.doing = 'passing';
        if (b.doing === 'passing' && !ahead(run, 'twister')) { b.doing = null; b.nextAt = b.time + calm; b.slashAt = Math.max(b.slashAt, b.time + 0.3); }
        if (!b.doing && b.time >= b.nextAt) {
            var pick = b.last !== 'lunge' && b.rng() < 0.5 ? 'lunge' : 'twister';
            b.last = pick;
            if (pick === 'lunge') { b.charge = 'warn'; b.target = { x: run.x, y: run.y }; b.chargeAt = b.time + 1; b.lit = -1; events.push({ type: 'charge' }); return; }
            b.doing = pick; b.left = b.rng() < TWISTER_PAIR ? 2 : 1; b.next = b.time + 0.3;
        }
        // Icicles, a thinner stream than on its second bar.
        if (b.time >= b.attackAt) {
            b.flow += dt * (ICICLE_FIRST[0] + (ICICLE_FIRST[1] - ICICLE_FIRST[0]) * (1 - b.hp / b.max));
            var out = ICICLE_HALF + 0.5;
            for (; b.flow >= 1; b.flow--) run.hazards.push(projectile(b, 'icicle', range(b.rng, -X_MAX - out, X_MAX + out), range(b.rng, lo(run) - out, hi(run) + out), b.z - 6, run.speed - 32, 0));
            if (b.time >= b.tinkleAt) { events.push({ type: 'throw', what: 'icicles' }); b.tinkleAt = b.time + 0.35; }
        }
    }

    // `bar` (a debugging aid) starts a boss with more than one bar of health on a later one.
    // `fight` (its place on a night's route) names it (`name`; a boss still being built,
    // `wip`, is another standing in for it) and gives its health: `hp`, and `first` for
    // a first bar.
    function create(kind, run, rng, bar, fight) {
        var k = KINDS[kind], f = fight, first = f.first, full = f.hp;
        var bars = first ? 2 : 1, now = Math.min(bars, bar || 1), hp = now < bars ? first : full;
        var b = { kind: kind, name: f.name || kind, wip: !!f.wip, hp: hp, max: hp, full: full, bar: now, bars: bars, dist: k.dist, weak: k.weak, scale: k.scale || 1, x: 0, y: 0, z: run.z + k.dist, rng: rng,
            time: 0, lit: -1, litAt: 0, nextLightAt: 1.2, attackAt: 2, crowAt: 4, chargeAt: 0, charge: null, target: null, lastLit: -1, aim: null, last: null,
            row: null, rails: 0, wallAt: 0, beam: null, beamAt: 7, wispAt: 4, flow: 0, tinkleAt: 0, volley: null, specialAt: 5,
            doing: null, left: 0, next: 0, nextAt: 4, slashAt: 2.5, flashAt: -9, flashSide: 1, fanWay: null, night: run.night || 1 };
        if (k.move) k.move(b, run, 0);
        return b;
    }
    // A boss whose bar has just run out goes on to its next one, if it has one, after a
    // rest; returns whether it did.
    function nextBar(b) {
        if (b.bar >= b.bars) return false;
        var k = KINDS[b.kind];
        b.bar++; b.hp = b.max = b.full; b.barAt = b.time;
        b.charge = null; b.dist = k.dist; b.doing = null; b.left = 0; b.lit = -1; b.flow = 0;
        b.nextLightAt = b.attackAt = b.time + BAR_REST; b.wispAt = b.time + BAR_REST + 1.5; b.beamAt = b.time + BAR_REST + 4.5; b.slashAt = b.time + BAR_REST + 1;
        return true;
    }
    function weakPos(b, i) { var w = b.weak[i]; return [b.x + w[0], b.y + w[1], b.z + w[2]]; }
    function mouth(b) { return [b.x + MOUTH[0], b.y + MOUTH[1], b.z + MOUTH[2]]; }
    function step(b, run, dt, events) {
        var k = KINDS[b.kind];
        b.time += dt;
        if (k.move) k.move(b, run, dt);
        b.z = run.z + b.dist;
        if (!b.charge) {
            if (b.lit < 0 && b.time >= b.nextLightAt) {
                var next;
                do { next = Math.floor(b.rng() * b.weak.length); } while (b.weak.length > 1 && next === b.lastLit);
                b.lit = b.lastLit = next; b.litAt = b.time;
            }
            if (b.lit >= 0 && b.time - b.litAt > LIT_PERFECT + WIN_AFTER) { b.lit = -1; b.nextLightAt = b.time + GAP; }
        }
        k.step(b, run, dt, events);
    }
    function lock(b) {
        if (b.lit < 0 || b.charge) return null;
        var e = b.time - b.litAt;
        return { type: 'weak', ref: b, index: b.lit, pos: weakPos(b, b.lit), k: (LIT_PERFECT - e) / LIT_PERFECT, end: -WIN_AFTER / LIT_PERFECT,
            phase: e < LIT_PERFECT - WIN_BEFORE ? 'early' : grade(e - LIT_PERFECT), off: e - LIT_PERFECT };
    }
    function consume(b) { b.lit = -1; b.nextLightAt = b.time + GAP; }
    // Gold counts half again, rainbow double.
    function damage(phase) { return phase === 'rainbow' ? 2 : phase === 'perfect' ? 1.5 : 1; }
    function hit(b, phase) { b.hp = Math.max(0, b.hp - damage(phase)); return b.hp === 0; }
    function hitsSleigh(b, box) { var k = KINDS[b.kind]; return !!(k.hits && k.hits(b, box)); }

    var api = { create: create, step: step, lock: lock, consume: consume, hit: hit, nextBar: nextBar, damage: damage, hitsSleigh: hitsSleigh, weakPos: weakPos, mouth: mouth, grade: grade, burning: burning,
        constants: { LIT_PERFECT: LIT_PERFECT, WIN_BEFORE: WIN_BEFORE, WIN_AFTER: WIN_AFTER, PERFECT_T: PERFECT_T, RAINBOW_T: RAINBOW_T, GAP: GAP,
            X_MAX: X_MAX, Y_MIN: Y_MIN, Y_MAX: Y_MAX, SIDESTEP: SIDESTEP, SOLDIER_STEP: SOLDIER_STEP, OPENING: OPENING, BEAM_AIM: BEAM_AIM, RAIL_HALF: RAIL_HALF, AIMED_HALF: AIMED_HALF, AIMED_CLOSING: AIMED_CLOSING, BEAM_R: BEAM_R, BEAM_AIM_SPEED: BEAM_AIM_SPEED, BEAM_BURN_SPEED: BEAM_BURN_SPEED,
            SHAFTS: SHAFTS, SHAFT_R: SHAFT_R, RIVAL_SCALE: RIVAL_SCALE, RIVAL_HALF: RIVAL_HALF, RIVAL_DIST: RIVAL_DIST, CHARGE_SPEED: CHARGE_SPEED, PRESENT_SPEED: PRESENT_SPEED,
            TWISTER_HALF: TWISTER_HALF, TWISTER_TOP: TWISTER_TOP, CALM: CALM, SLASH_EVERY: SLASH_EVERY, SLASH_CLOSING: SLASH_CLOSING, SLASH_LEN: SLASH_LEN, SLASH_W: SLASH_W, SLASH_NEAR: SLASH_NEAR, SLASH_LINGER: SLASH_LINGER, WALL_CALM: WALL_CALM,
            DRAGON_SCALE: DRAGON_SCALE, GINGER_SCALE: GINGER_SCALE, KR_SCALE: KR_SCALE, LUNGE_SPEED: LUNGE_SPEED, LUNGE_TURN: LUNGE_TURN, LUNGE_COMMIT: LUNGE_COMMIT, DRAGON_HALF: DRAGON_HALF, DRAGON_MID: DRAGON_MID, DRAGON_BODY: DRAGON_BODY, BAR_REST: BAR_REST, ICICLE_RATE: ICICLE_RATE, ICICLE_FIRST: ICICLE_FIRST,
            GINGER_DIST: GINGER_DIST, GINGER_EVERY: GINGER_EVERY, GINGER_FIRST: GINGER_FIRST, MINIS: MINIS, MINI_R: MINI_R, MINI_CLOSING: MINI_CLOSING, MINI_SWAY: MINI_SWAY, MINI_JITTER: MINI_JITTER, MINI_SPREAD: MINI_SPREAD, MINI_TIME: MINI_TIME,
            SYRUP_DROPS: SYRUP_DROPS, SYRUP_R: SYRUP_R, SYRUP_TIME: SYRUP_TIME, SYRUP_CLOSING: SYRUP_CLOSING, SYRUP_LEN: SYRUP_LEN, SYRUP_NEAR: SYRUP_NEAR, SYRUP_WAVE: SYRUP_WAVE, SYRUP_CROSS: SYRUP_CROSS,
            CANE_EVERY: CANE_EVERY, CANE_LEN: CANE_LEN, CANE_W: CANE_W, CANE_HOOK: CANE_HOOK, CANE_SPIN: CANE_SPIN, CANE_CLOSING: CANE_CLOSING, CANE_MARGIN: CANE_MARGIN,
            BIRD_SCALE: BIRD_SCALE, BIRD_DIST: BIRD_DIST, BIRD_CALM: BIRD_CALM, FANS: FANS, FAN_EVERY: FAN_EVERY, FAN_FEATHERS: FAN_FEATHERS, FAN_GAP: FAN_GAP, FAN_CLOSING: FAN_CLOSING, FEATHER_R: FEATHER_R,
            PIN_LAYERS: PIN_LAYERS, PIN_EVERY: PIN_EVERY, PIN_SPOKES: PIN_SPOKES, PIN_W: PIN_W, PIN_LEN: PIN_LEN, PIN_TURN: PIN_TURN, PIN_CLOSING: PIN_CLOSING, CURTAIN_BEND: CURTAIN_BEND, CURTAIN_NEAR: CURTAIN_NEAR, RAIN_DRIFT: RAIN_DRIFT,
            COMETS: COMETS, COMET_VOLLEYS: COMET_VOLLEYS, COMET_R: COMET_R, COMET_APART: COMET_APART, COMET_WARN: COMET_WARN, COMET_AGAIN: COMET_AGAIN, COMET_CLOSING: COMET_CLOSING,
            CURTAIN_WAVES: CURTAIN_WAVES, CURTAIN_EVERY: CURTAIN_EVERY, CURTAIN_GAP: CURTAIN_GAP, CURTAIN_NARROW: CURTAIN_NARROW, curtainWidth: curtainWidth, CURTAIN_DRIFT: CURTAIN_DRIFT, CURTAIN_CLOSING: CURTAIN_CLOSING, CURTAIN_SPAN: CURTAIN_SPAN,
            RAIN_RATE: RAIN_RATE, RAIN_CLOSING: RAIN_CLOSING, CRYSTAL_R: CRYSTAL_R,
            MB_GAP: MB_GAP, SQUAD_GAP: SQUAD_GAP, MB_MOVES: MB_MOVES,
            KR_DIST: KR_DIST, KR_CALM: KR_CALM, KR_SWAY: KR_SWAY, KR_MOVES: KR_MOVES, CHAINS: CHAINS, CHAIN_EVERY: CHAIN_EVERY, CHAIN_W: CHAIN_W, CHAIN_TOP: CHAIN_TOP, CHAIN_AMP: CHAIN_AMP, CHAIN_FREQ: CHAIN_FREQ, CHAIN_CLOSING: CHAIN_CLOSING, CHAIN_APART: CHAIN_APART,
            BELLS: BELLS, BELL_R: BELL_R, BELL_EVERY: BELL_EVERY, BELL_CLOSING: BELL_CLOSING, BELL_LEAD: BELL_LEAD, LASHES: LASHES, LASH_EVERY: LASH_EVERY, RODS: RODS, ROD_W: ROD_W, ROD_LEN: ROD_LEN, LASH_CLOSING: LASH_CLOSING,
            CROW_PAIRS: CROW_PAIRS, CROW_EVERY: CROW_EVERY, CROW_PAIR: CROW_PAIR, CROW_WIDE: CROW_WIDE, CROW_FAR: CROW_FAR, CROW_R: CROW_R, CROW_LAT: CROW_LAT, CROW_TURN: CROW_TURN, CROW_COMMIT: CROW_COMMIT, CROW_CLOSING: CROW_CLOSING, CROW_LEAD: CROW_LEAD, CROW_OFF: CROW_OFF,
            LANE_HOLES: LANE_HOLES, LANE_APART: LANE_APART, squadClear: squadClear, squadFirst: squadFirst, squadLast: squadLast,
            DIVES: DIVES, SPOT_R: SPOT_R, SPOT_SPEED: SPOT_SPEED, SPOT_TRACK: SPOT_TRACK, SPOT_LEAD: SPOT_LEAD, SPOT_LEADS: SPOT_LEADS, SPOT_APART: SPOT_APART, spotOf: spotOf, spotMarks: spotMarks, SPOT_LOCK: SPOT_LOCK, SPOT_NEAR: SPOT_NEAR, DIVE_CLOSING: DIVE_CLOSING, MECH_OWL_R: MECH_OWL_R, DIVE_BACK: DIVE_BACK,
            SPARROW_EVERY: SPARROW_EVERY, SPARROW_FLOCK: SPARROW_FLOCK, SPARROW_R: SPARROW_R, SPARROW_SPREAD: SPARROW_SPREAD, SPARROW_TIME: SPARROW_TIME,
            OWL_AT: OWL_AT, owlPlace: owlPlace, OWL_BACK: OWL_BACK, OWL_WARN: OWL_WARN, OWL_LEAD: OWL_LEAD, OWL_OFF: OWL_OFF, OWL_R: OWL_R, OWL_CLOSING: OWL_CLOSING,
            MS_DIST: MS_DIST, MS_CALM: MS_CALM, MS_SCALE: MS_SCALE, MS_FLY: MS_FLY, MS_FLANK: MS_FLANK, TOWER_FAR: TOWER_FAR, TOWER_EVERY: TOWER_EVERY, TOWER_X: TOWER_X, SOLDIER_TOP: SOLDIER_TOP, SOLDIER_HALF: SOLDIER_HALF, CHARGER_HALF: CHARGER_HALF, SOLDIER_CLOSING: SOLDIER_CLOSING, TOWER_KINDS: TOWER_KINDS,
            GUN_WARN: GUN_WARN, GUN_AIMED: GUN_AIMED, GUN_TRUE: GUN_TRUE, GUN_SPREAD: GUN_SPREAD, GUN_SCATTER: GUN_SCATTER, GUN_APART: GUN_APART, WALL_REACH: WALL_REACH, NUTS: NUTS, NUT_R: NUT_R, WAVES: WAVES, WAVE_RATIO: WAVE_RATIO, WAVE_R0: WAVE_R0, WAVE_GROW: WAVE_GROW, WAVE_W: WAVE_W,
            RUN_SPEED: RUN_SPEED, CHARGE_TURN: CHARGE_TURN, CHARGE_LAT: CHARGE_LAT, CHARGE_COMMIT: CHARGE_COMMIT, WALL_FIRST: WALL_FIRST, WALL_EVERY: WALL_EVERY, WALL_NEAR: WALL_NEAR, WALL_GATHER: WALL_GATHER, WALL_HOLD: WALL_HOLD, WALL_STEP: WALL_STEP, WALL_GAP: WALL_GAP, WALL_CLOSING: WALL_CLOSING, WALL_LEAVE: WALL_LEAVE, LEAVE_ACCEL: LEAVE_ACCEL, WALL_LIFT: WALL_LIFT, SOLDIER_FOOT: SOLDIER_FOOT, FOOT_MIN: FOOT_MIN,
            BURSTS: BURSTS, BURST: BURST, BURST_EVERY: BURST_EVERY, BURST_SPREAD: BURST_SPREAD, GOLD_R: GOLD_R, GOLD_CLOSING: GOLD_CLOSING,
            CAT_SCALE: CAT_SCALE, CAT_DIST: CAT_DIST, CAT_HOP: CAT_HOP, CAT_HOP_Z: CAT_HOP_Z, CAT_MID: CAT_MID, CAT_SETTLE: CAT_SETTLE, POUNCE_SPEED: POUNCE_SPEED, POUNCE_ARC: POUNCE_ARC, POUNCE_WARN: POUNCE_WARN, GRAB_DIST: GRAB_DIST, GRAB_TIME: GRAB_TIME, GRAB_HALF: GRAB_HALF, BACK_SPEED: BACK_SPEED,
            BRISTLE_WARN: BRISTLE_WARN, BRISTLE_RINGS: BRISTLE_RINGS, BRISTLE_AGAIN: BRISTLE_AGAIN, BRISTLE_OFF: BRISTLE_OFF, BRISTLE_MIN: BRISTLE_MIN, NEEDLES: NEEDLES, NEEDLE_R: NEEDLE_R, NEEDLE_CLOSING: NEEDLE_CLOSING,
            CATS: CATS, STRAND_W: STRAND_W, WEB_OVER: WEB_OVER, WEB_CLOSING: WEB_CLOSING, WEB_NEAR: WEB_NEAR, WEB_BESIDE: WEB_BESIDE, webLines: webLines, TOPPLE_X: TOPPLE_X, TOPPLE_Z: TOPPLE_Z, TOPPLE_AGAIN: TOPPLE_AGAIN, TOPPLE_LIE: TOPPLE_LIE, SPIRE_REACH: SPIRE_REACH, SPIRE_NEAR: SPIRE_NEAR, SPIRE_CHUNKS: SPIRE_CHUNKS, SPIRE_GAP: SPIRE_GAP, SPIRE_R: SPIRE_R, SPIRE_CLOSING: SPIRE_CLOSING, YARN_CLOSING: YARN_CLOSING, YARN_G: YARN_G, YARN_TOP: YARN_TOP, YARN_OVER: YARN_OVER, YARN_SPREAD: YARN_SPREAD, TREE_W: TREE_W, TREE_DONE: TREE_DONE,
            YARN_GAP: YARN_GAP, CLAW_W: CLAW_W, CLAW_LEN: CLAW_LEN, CLAW_NEAR: CLAW_NEAR, CLAW_CLOSING: CLAW_CLOSING, CLAW_AGAIN: CLAW_AGAIN,
            SQUAD: SQUAD, SQUAD_WEAK: SQUAD_WEAK, SQUAD_SWAY: SQUAD_SWAY, V_LOOSE: V_LOOSE, SQUAD_DIST: SQUAD_DIST, CLOUD_BIRDS: CLOUD_BIRDS, CLOUD_RX: CLOUD_RX, CLOUD_RY: CLOUD_RY, CLOUD_SWAY: CLOUD_SWAY, CLOUD_DRIFT: CLOUD_DRIFT, CLOUD_R: CLOUD_R, CLOUD_TIME: CLOUD_TIME, SQUAD_FAR: SQUAD_FAR, CLOUD_DEPTH: CLOUD_DEPTH, LANES: LANES, LANE_HOLE: LANE_HOLE, LANE_SLIDE: LANE_SLIDE, LANE_CLOSING: LANE_CLOSING, LANE_AGAIN: LANE_AGAIN,
            SQUAD_MOVES: SQUAD_MOVES, SQUAD_COUNT: SQUAD_COUNT, SQUAD_AGAIN: SQUAD_AGAIN, MB_COUNT: MB_COUNT, MB_AGAIN: MB_AGAIN, V_MARGIN: V_MARGIN, LANE_FAR: LANE_FAR, MECH_GRID: MECH_GRID, MOB_R: MOB_R, MOB_LAT: MOB_LAT, MOB_TURN: MOB_TURN, MOB_COMMIT: MOB_COMMIT, MOB_CLOSING: MOB_CLOSING, MOB_LEAD: MOB_LEAD, MOB_OFF: MOB_OFF,
            V_BIRDS: V_BIRDS, V_SPACING: V_SPACING, V_SPREAD: V_SPREAD, V_R: V_R, V_TIME: V_TIME,
            MECH_HOVER: MECH_HOVER, GRID_CELL: GRID_CELL, GRID_FILL: GRID_FILL, GRID_CLOSING: GRID_CLOSING, GRID_CLEAR: GRID_CLEAR, SWEEP_R: SWEEP_R, SWEEP_STEP: SWEEP_STEP, SWEEP_SPEED: SWEEP_SPEED, SWEEP_CLOSING: SWEEP_CLOSING, SWEEP_AGAIN: SWEEP_AGAIN,
            LATTICE_X: LATTICE_X, LATTICE_Y: LATTICE_Y, LATTICE_HALF: LATTICE_HALF, LATTICE_NX: LATTICE_NX, LATTICE_NY: LATTICE_NY, OPENINGS: OPENINGS.length } };
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.SleighBosses = api;
})(typeof window !== 'undefined' ? window : this);
