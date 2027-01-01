/**
 * Sleigh Express — 3D simulation only (no DOM, no WebGL), so Node checks can play it.
 *
 * World axes: x across the route, y up, z along the route. The sleigh flies forward
 * on its own; the player steers it within a box: |x| ≤ X_MAX across, and a band of
 * heights Y_MIN..Y_MAX raised by the district's `lift`, so that the room above the
 * rooftops stays the same as the buildings grow taller (band()).
 *
 * There are four nights (NIGHTS). Each of the first three is five stages: each flies over
 * a district until its presents are delivered (its quota, filled faster by truer throws),
 * then ends with a boss (js/games/sleigh/bosses.js) that stays until it is beaten; the
 * fifth's boss is followed by the night's great boss, in an arena of its own. The last
 * night is fights only. The sleigh has a bar of HP; a collision costs some of it by
 * what was hit (DAMAGE), the heart after each district and each boss gives some back,
 * and at zero the night is over. There is no score: the page keeps how far each night
 * has got (its starting points) and achievements.
 *
 * Aiming is automatic and needs no steering: a present flies to the ring's target unless
 * something hard is in the way (blockedAt). A chimney picks up a ring only as it comes into range, LEAD seconds before
 * its perfect moment, and only while no other ring is running and RING_GAP after the
 * last, so chimneys already close never pick one up and rings come now and then. The
 * ring runs on time like a boss weak point's: rainbow right at LEAD, gold around that,
 * green around both, too early before; a shot just after it runs out is late. A miss
 * leaves the ring running, but reloads for MISS_COOLDOWN per
 * miss in a row (up to MISS_MAX); a hit reloads for COOLDOWN and resets that. So timing
 * pays and holding the button does not. Presents are unlimited. During a boss the ring
 * is on its lit weak point instead.
 *
 * Everything that moves comes straight down the route (birds, planes, boss attacks) or
 * hangs still; nothing slides sideways or up and down, except what some bosses send
 * after the sleigh, which steers until it is close (`homing`; with `level`, across
 * only), and tossed snowballs, which rise and hang in place. Flying things spread over the
 * whole band, leaning toward the top where no rooftop threatens, so no height is a
 * haven. Smoking chimneys get no ring, and flying through their smoke column clouds the
 * view for a moment (`haze`) without costing health.
 */
(function (root) {
    'use strict';
    var Bosses = typeof module === 'object' && module.exports ? require('./bosses.js') : root.SleighBosses;
    var AHEAD = 170, BEHIND = 14, CHUNK = 12, FIELD = 30;
    // Steering: `input.steer` (-1..1 each way, the player) sets a velocity the sleigh eases
    // into at ACCEL, topping out at DRIFT across and 0.85 × DRIFT up and down; `input.aim` (a
    // spot, the test bots) closes on it at FOLLOW, topping out at AIM_DRIFT (the speed the
    // checks were measured at, so they stay comparable).
    var X_MAX = 22, Y_MIN = 6, Y_MAX = 28, FOLLOW = 4.5, DRIFT = 24, AIM_DRIFT = 18, ACCEL = 18, LIFT_RATE = 2;
    // The sleigh hits as almost a point, at the middle of the first-person view: whatever
    // crosses the middle of the view hits, and nothing else does. Everything that can
    // hurt it has a real size of its own.
    var HALF_W = 0.25, HALF_H = 0.25, BACK = 0.4, FRONT = 0.4;
    // A shot within LATE seconds after a ring runs out counts as thrown late at it. For
    // SHOWN seconds after a boss falls or a district's presents are all delivered nothing
    // can hurt the sleigh: the camera is out looking back at Santa, so the player cannot
    // see where it is going.
    var SHOWN = 3.2;
    var INVULN = 1.5, STUN = 0.3, COOLDOWN = 0.4, MISS_COOLDOWN = 0.7, MISS_MAX = 2.8, GIFT_TIME = 0.25, LATE = 0.35;
    // Health is a bar of HP. A knock costs DAMAGE by what did it, bigger things more, a
    // typical one a little under a third of the bar (as if it held three and a half);
    // later bosses hit no harder, they are only harder to dodge.
    var HP = 100, DAMAGE = { tossed: 20, sparrow: 22, starling: 22, crystal: 22, syrup: 22, cream: 22, crow: 25, flock: 25, squadbird: 25, yarn: 25, claw: 25, needle: 25, walnut: 25, rocket: 25, coal: 25, present: 25, feather: 25, gingerling: 25, strand: 22, bell: 25, birch: 25, icicle: 27, chain: 30, comet: 33, wisp: 27, goose: 27, slash: 27, cane: 27, spoke: 27, curtain: 30,
        owl: 30, block: 30, ironball: 30, fallentree: 33, soldiertower: 33, charger: 30, wave: 25, goldnut: 25, spireblock: 30, yuleCat: 35, rageCat: 35, snowball: 33, stack: 33, rail: 33, soldier: 33, twister: 33, balloon: 33, roof: 33, dragon: 35, plane: 38, blimp: 40, pillar: 40, rival: 40, jet: 43 };
    function damageOf(kind, thing) { return thing && thing.thrown ? DAMAGE.tossed : DAMAGE[kind] || 30; }
    // Smoke clouds the view for SMOKE_HAZE seconds after the sleigh leaves it.
    var CHIMNEY = 0.55, CHIMNEY_H = 1.4, SMOKE_R = 1.2, SMOKE_HAZE = 1.1;
    // A chimney's ring runs on time, the same as a boss weak point's (bosses.js):
    // it starts LEAD seconds before the sleigh is PERFECT_DZ short of it, whatever the
    // speed, on chimneys within RING_SIDE across of the sleigh (in view), and then only
    // RING_GAP seconds after the last ring ended.
    var T = Bosses.constants, LEAD = T.LIT_PERFECT, PERFECT_DZ = 34, RING_SIDE = 14, RING_GAP = [2, 3.5];
    // A district is flown until its bar of presents is full: each delivery fills FILL by
    // its grade (green 1, gold 1.5, rainbow 2) toward the district's quota (NIGHTS), so the truer the throws, the
    // sooner the sleigh is through.
    var FILL = { window: 1, perfect: 1.5, rainbow: 2 };
    var COLORS = ['#8a4a42', '#4a6a7e', '#6a578a', '#3a6d5e', '#9a7a48', '#7a4a6a', '#4a5c8c', '#8a6040'];

    // Per stage: speed, the share of flying things aimed at the sleigh, the chance of a
    // snowball thrower on each house or giant pine, how far the band
    // rises over its rooftops (the city and downtown
    // fly high over tall blocks, as if the ground fell away), buildings per chunk and
    // their mix, trees, pillar groups, how often each obstacle appears ([min, max]
    // seconds) and smoking chimneys.
    // The village has nothing tall to weave around, so it has the most birds of all.
    // Each night flies them with its own spacing: flying things come FLIGHT[night] times
    // as far apart as listed (the first night's a little sparser, later nights' thicker),
    // snowball throwers that many times rarer, and a share AIMED[night] more of them
    // straight at the sleigh.
    // The first night eases its later districts more (EASE1 per district on top), so it
    // ends gentler, and its first district (half a lesson) the most.
    var FLIGHT = { 1: 1.12, 2: 0.9, 3: 0.8 }, AIMED = { 1: 0, 2: 0.02, 3: 0.04 }, EASE1 = [1.33, 1.04, 1.09, 1.15, 1.22];
    function flight(run) { return (FLIGHT[run.night] || 1) * (run.night === 1 ? EASE1[run.stage] : 1); }
    var STAGES = [
        { id: 'country', aimed: 0.08, lift: 0, houses: 4, mix: [['cottage', 1]], trees: 7, smoke: 0,
            hazards: { sparrows: [0.35, 0.55], owl: [0.75, 1.15], geese: [1.1, 1.6], murmuration: [3.5, 5], skein: [4.5, 6.5] } },
        { id: 'forest', aimed: 0.09, throwers: 0.21, lift: 1, houses: 3, mix: [['cottage', 0.8], ['townhouse', 0.2]], trees: 14, smoke: 0.06,
            pillars: { kinds: ['tree'], every: [55, 80], count: [1, 2] }, hazards: { sparrows: [0.43, 0.64], owl: [0.85, 1.28], geese: [1.06, 1.57], murmuration: [3.8, 5.5], skein: [4.25, 5.95] } },
        { id: 'town', aimed: 0.1, throwers: 0.26, lift: 3, houses: 6, mix: [['townhouse', 0.45], ['apartment', 0.3], ['cottage', 0.25]], trees: 6, smoke: 0.07, eave: [7, 9],
            pillars: { kinds: ['spire', 'spire', 'tree'], every: [55, 80], count: [1, 2] }, hazards: { sparrows: [0.64, 0.95], owl: [1.63, 2.42], geese: [1.16, 1.8], plane: [1.32, 1.96], balloon: [2.27, 3.17], murmuration: [5.28, 7.39], skein: [5.81, 7.92] } },
        { id: 'city', aimed: 0.11, throwers: 0.28, lift: 13, houses: 7, mix: [['apartment', 0.75], ['townhouse', 0.25]], trees: 2, smoke: 0.07, eave: [14.5, 19.5],
            pillars: { kinds: ['tower', 'tower', 'mast'], every: [50, 75], count: [1, 2] }, hazards: { sparrows: [0.64, 0.95], owl: [1.63, 2.42], geese: [1.06, 1.54], plane: [1.01, 1.48], jet: [1.8, 2.53], blimp: [2.27, 3.17], murmuration: [5.28, 7.39] } },
        { id: 'downtown', aimed: 0.12, throwers: 0.35, lift: 19, houses: 7, mix: [['apartment', 0.85], ['townhouse', 0.15]], trees: 1, smoke: 0.07, eave: [20.5, 25.5],
            pillars: { kinds: ['tower', 'tower', 'mast'], every: [45, 70], count: [1, 2] }, hazards: { crows: [0.44, 0.69], geese: [0.77, 1.13], plane: [0.7, 1.01], jet: [1.23, 1.76], blimp: [1.63, 2.24], balloon: [1.89, 2.42], murmuration: [3.96, 5.72] } },
    ];
    // A night's `route` lists its fights in order (`run.route`, `run.fight` the one under
    // way or to come): the boss (`boss`, a kind in bosses.js) under its own name (`name`),
    // the district it comes after (`stage`), whether it fights over that district
    // (`over`: its houses and towers go on, but none of its birds) or over open ground that
    // keeps the district's look at a distance (`placeScenery`), an arena of its own
    // (`arena`, ARENAS) if it has one, its health (`hp`, and `first` for a first bar),
    // and whether it is still being built (`wip`: another boss stands in for it under its
    // name, and only a `preview` run meets it; others skip it), and how fast the sleigh
    // flies during it (`speed`). A night's `districts` give each district, in order, the
    // presents its bar takes to fill (`quota`, in deliveries at a green 1) and how fast the
    // sleigh flies over it (`speed`). A night with `final` has no districts: fights only,
    // each in its arena. Every fight's health, every bar's quota and every speed is set
    // here and only here.
    var NIGHTS = {
        1: { mood: 'clear',
            districts: [{ quota: 20, speed: 18 }, { quota: 20, speed: 20 }, { quota: 20, speed: 22.5 }, { quota: 20, speed: 24.5 }, { quota: 20, speed: 27 }],
            route: [
            { name: 'snowman', boss: 'snowman', stage: 0, hp: 16, speed: 16 },
            { name: 'nutcracker', boss: 'nutcracker', stage: 1, hp: 24, speed: 18 },
            { name: 'bear', boss: 'bear', stage: 2, hp: 28, speed: 19 },
            { name: 'rival', boss: 'rival', stage: 3, over: true, hp: 22, speed: 26 },
            { name: 'mechSnowman', boss: 'mechSnowman', stage: 4, hp: 28, speed: 21 },
            { name: 'dragon', boss: 'dragon', stage: 4, arena: 'lake', first: 22, hp: 22, speed: 18 }] },
        2: { mood: 'aurora',
            districts: [{ quota: 25, speed: 19 }, { quota: 25, speed: 21 }, { quota: 25, speed: 23.5 }, { quota: 25, speed: 25.5 }, { quota: 25, speed: 28 }],
            route: [
            { name: 'birds', boss: 'birds', stage: 0, over: true, hp: 28, speed: 17 },
            { name: 'yuleCat', boss: 'yuleCat', stage: 1, over: true, hp: 30, speed: 16 },
            { name: 'gingerbread', boss: 'gingerbread', stage: 2, hp: 26, speed: 20 },
            { name: 'mechSoldiers', boss: 'mechSoldiers', stage: 3, hp: 28, speed: 16 },
            { name: 'mechBirds', boss: 'mechBirds', stage: 4, hp: 32, speed: 22 },
            { name: 'icebird', boss: 'icebird', stage: 4, arena: 'canyon', first: 24, hp: 24, speed: 20 }] },
        3: { mood: 'blizzard',
            districts: [{ quota: 30, speed: 20 }, { quota: 30, speed: 22 }, { quota: 30, speed: 24.5 }, { quota: 30, speed: 26.5 }, { quota: 30, speed: 29 }],
            route: [
            { name: 'treant', boss: 'snowman', stage: 0, hp: 31, speed: 18, wip: true },
            { name: 'krampus', boss: 'krampus', stage: 1, hp: 34, speed: 18 },
            { name: 'rageCat', boss: 'rageCat', stage: 2, over: true, hp: 34, speed: 18 },
            { name: 'mechTeddy', boss: 'bear', stage: 3, hp: 36, speed: 20, wip: true },
            { name: 'mechSleigh', boss: 'rival', stage: 4, over: true, hp: 32, speed: 26, wip: true },
            { name: 'iceQueen', boss: 'dragon', stage: 4, arena: 'palace', first: 20, hp: 20, speed: 20, wip: true }] },
        4: { mood: 'aurora', final: true, route: [
            { name: 'santa2', boss: 'rival', stage: 4, arena: 'northpole', hp: 30, speed: 24, wip: true },
            { name: 'dragonPlus', boss: 'dragon', stage: 4, arena: 'northpole', first: 32, hp: 32, speed: 20, wip: true },
            { name: 'icebirdPlus', boss: 'icebird', stage: 4, arena: 'northpole', first: 32, hp: 32, speed: 22, wip: true },
            { name: 'iceQueenPlus', boss: 'dragon', stage: 4, arena: 'northpole', first: 26, hp: 26, speed: 22, wip: true },
            { name: 'crazySanta', boss: 'rival', stage: 4, arena: 'northpole', hp: 60, speed: 26, wip: true }] },
    };
    // The district under way on a run's night (the last night's fights take the last
    // district's look but have no bar), and how fast the sleigh should be flying now: the
    // district's speed while its presents are delivered, the fight's from when it starts,
    // and otherwise (a heart waiting, dawn) as it was.
    function districtOf(run) { var d = NIGHTS[run.night].districts; return d ? d[run.stage] : null; }
    function quotaOf(run) { var d = districtOf(run); return d ? d.quota : Infinity; }
    function speedOf(run) {
        if (run.phase === 'travel' && districtOf(run)) return districtOf(run).speed;
        if (run.phase === 'boss' && run.route[run.fight]) return run.route[run.fight].speed;
        return run.speed;
    }
    // A night's fights, in order: all of them for a preview, else those built. Each keeps
    // its place on the whole route (`at`).
    function routeOf(night, preview) {
        return NIGHTS[night].route.map(function (f, i) { return Object.assign({ at: i }, f); }).filter(function (f) { return preview || !f.wip; });
    }
    // A great boss's arena: open ground of its own, the band at `lift`. The sleigh is
    // taken there under a whiteout (`arenaTo`): ARENA_SWAP after it starts, the world
    // ahead is swapped for the arena's (`run.arena`), and the boss comes ARENA_AFTER on.
    var ARENAS = { lake: { lift: 0 }, canyon: { lift: 0 }, palace: { lift: 0 }, northpole: { lift: 0 } }, ARENA_SWAP = 0.7, ARENA_AFTER = 2.4;
    // Open ground keeps its district's look at a distance: houses (churches and towers
    // where it has them) or a pine wood set back SCENERY either side, nothing in the way.
    var SCENERY = [36, 64];
    // Health comes back only from hearts: one after each district's presents are all
    // delivered and after each beaten boss but the last (`rest`). It (`run.mend`) keeps
    // pace MEND_AHEAD in front of the sleigh, a little above it, with a ring of its own
    // timed like a weak point's (lit MEND_LIGHT after the view is back, again GAP after
    // each ring runs out): shot on green it gives back MEND.window, gold MEND.perfect,
    // rainbow MEND.rainbow; shot too early, the ring runs on. Meanwhile the sky is calm
    // and the ground ahead open (but a district whose boss fights over it, as the black
    // sleigh's city, carries on), and the way on waits until it is taken (`onward`): the
    // boss MEND_AFTER later, or after a boss the next district or the next fight.
    // A heart gets one throw: one too early, too late or stopped sends it flying away
    // (`gone`, for MEND_GONE) with nothing given back, and the way on opens all the same;
    // left alone it waits as long as the player likes. The night's first heart is the
    // exception (`retry`): a miss there leaves it waiting, its ring running on.
    // A heart is summoned once the view is back from Santa (`at`): it rushes in from
    // MEND_FAR beyond its place over MEND_ARRIVE, easing to a stop, and its ring lights
    // MEND_LIGHT after it arrives.
    var MEND = { window: 20, perfect: 30, rainbow: 45 }, MEND_AHEAD = 26, MEND_LIGHT = 0.4, MEND_AFTER = 2.5, MEND_GONE = 0.9, MEND_FAR = 90, MEND_ARRIVE = 0.5;
    function fightOf(run) { return run.route[Math.min(run.fight, run.route.length - 1)]; }
    function bossOf(run) { return fightOf(run).boss; }
    function band(run) { return [Y_MIN + run.lift, Y_MAX + run.lift]; }
    function liftOf(run) { return run.arena ? ARENAS[run.arena].lift : STAGES[run.stage].lift; }

    function mulberry32(seed) {
        var a = seed >>> 0;
        return function () {
            a = a + 0x6D2B79F5 | 0;
            var t = Math.imul(a ^ a >>> 15, 1 | a);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }
    function range(r, a, b) { return a + r() * (b - a); }
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    function overlap(a0, a1, b0, b1) { return a0 <= b1 && b0 <= a1; }
    function pick(r, mix) { var roll = r(), at = 0; for (var i = 0; i < mix.length; i++) { at += mix[i][1]; if (roll < at) return mix[i][0]; } return mix[mix.length - 1][0]; }

    // ---------------- Layout ----------------
    function roofAt(b, x) {
        if (b.roof === 'flat') return b.eave;
        var xc = (b.x0 + b.x1) / 2, half = (b.x1 - b.x0) / 2;
        return b.eave + b.roofH * Math.max(0, 1 - Math.abs(x - xc) / half);
    }
    function pillarHalfAt(p, y) {
        if (p.kind === 'spire') return y < p.top - 7 ? 1.2 : Math.max(0, 1.2 * (p.top - y) / 7);
        if (p.kind === 'tree') return Math.max(0, 3.2 * (1 - y / p.top));
        return y < p.top ? p.half : 0;
    }
    function blocked(run, x0, x1, z0, z1, margin) {
        return run.buildings.some(function (b) { return overlap(x0 - margin, x1 + margin, b.x0, b.x1) && overlap(z0 - margin, z1 + margin, b.z0, b.z1); })
            || run.pillars.some(function (p) { var h = Math.max(p.half, 3.2); return overlap(x0 - margin, x1 + margin, p.x - h, p.x + h) && overlap(z0 - margin, z1 + margin, p.z - h, p.z + h); });
    }
    function placeBuilding(run, kind, stage, x, z, far) {
        var r = run.rng, b = { kind: kind, stage: stage.id, color: COLORS[Math.floor(r() * COLORS.length)], seed: Math.floor(r() * 1e9),
            roof: 'gable', roofH: 0, chimneys: [], lit: false };
        var w, len, eave = stage.eave || [7, 9];
        if (kind === 'cottage') { w = range(r, 6, 7.5); len = range(r, 6, 8); b.eave = range(r, 3, 4); b.roofH = range(r, 2, 2.6); }
        else if (kind === 'townhouse') { w = range(r, 5.5, 6.5); len = range(r, 5, 6.5); b.eave = range(r, 5, 7); b.roofH = range(r, 1.8, 2.4); }
        else if (kind === 'apartment') { w = range(r, 7, 9); len = range(r, 8, 11); b.eave = range(r, eave[0], eave[1]); b.roof = 'flat'; }
        else { w = 7; len = 9; b.eave = 6; b.roofH = 3; }
        b.x0 = x - w / 2; b.x1 = x + w / 2; b.z0 = z; b.z1 = z + len;
        if (blocked(run, b.x0, b.x1, b.z0, b.z1, 1.5)) return null;
        function chimney(cx, cz) {
            var base = roofAt(b, cx);
            // Smoke rises past the top of the band, so it is no safer to fly high over it.
            b.chimneys.push({ x: cx, z: cz, base: base, top: base + CHIMNEY_H, smokeTop: Y_MAX + stage.lift + 2, building: b, done: false, seen: false, smoke: !far && r() < stage.smoke });
        }
        if (kind === 'cottage' || kind === 'townhouse') chimney(r() < 0.5 ? b.x0 + w * 0.28 : b.x1 - w * 0.28, z + len * (r() < 0.5 ? 0.3 : 0.7));
        else if (kind === 'apartment') {
            var n = stage.id !== 'town' && r() < 0.5 ? 3 : 2, along = r() < 0.5;
            for (var i = 0; i < n; i++) { var f = (i + 0.5) / n; chimney(along ? x : b.x0 + w * f, along ? z + len * f : z + len / 2); }
        }
        run.buildings.push(b);
        return b;
    }
    function placePillars(run, stage, z0) {
        var r = run.rng, spec = stage.pillars;
        var gap = range(r, -8, 8), width = range(r, 7, 9), n = spec.count[0] + Math.floor(r() * (spec.count[1] - spec.count[0] + 1));
        for (var i = 0, tries = 0; i < n && tries < 20; tries++) {
            var kind = spec.kinds[Math.floor(r() * spec.kinds.length)];
            var p = { kind: kind, x: range(r, -X_MAX - 3, X_MAX + 3), z: z0 + range(r, 2, CHUNK - 2),
                half: kind === 'tower' ? range(r, 2.6, 3.4) : kind === 'mast' ? 0.4 : kind === 'spire' ? 1.2 : 3.2,
                top: Y_MAX + stage.lift + (kind === 'tower' ? 8 : kind === 'mast' ? 6 : kind === 'tree' ? 8 : -1) };
            var reach = kind === 'spire' ? 3.6 : Math.max(p.half, 1.2);
            if (Math.abs(p.x - gap) < width / 2 + reach) continue;
            if (run.pillars.some(function (q) { return Math.abs(q.x - p.x) < 9 && Math.abs(q.z - p.z) < 9; })) continue;
            if (blocked(run, p.x - reach, p.x + reach, p.z - 4.5, p.z + 4.5, 1)) continue;
            // A spire rises from the middle of its church's roof.
            if (kind === 'spire' && !placeBuilding(run, 'church', stage, p.x, p.z - 4.5)) continue;
            run.pillars.push(p);
            i++;
        }
    }
    // From the forest on, now and then someone waits on a roof, at a high-rise window
    // (on a little ledge), up a giant pine, or partway up a spire, tower or mast (the
    // district's `throwers` chance each) to throw a snowball as the sleigh comes into
    // view. Only those near the route. One at a window or up a post (`post`) clings on
    // with the hand on its `hold` side (-1 or 1 across), on the post's side toward the
    // middle of the route.
    function placeThrower(run, stage, b, post) {
        var r = run.rng;
        if (!stage.throwers || r() >= stage.throwers / flight(run)) return;
        var t = { coat: Math.floor(r() * 4), thrown: false, at: 0, ledge: false, cling: false, hold: 1, post: post || null };
        if (post) {
            var side = post.x > 0 ? -1 : 1, low = band(run)[0];
            t.cling = true; t.hold = -side;
            if (post.kind === 'tree') { t.x = post.x + side * 1.8; t.y = post.top * range(r, 0.3, 0.5); t.z = post.z - 1.2; }
            else { t.x = post.x + side * (post.half + 0.3); t.y = range(r, Math.max(9, low - 6), Math.min(low + 4, (post.kind === 'spire' ? post.top - 7 : post.top) - 3)); t.z = post.z - post.half * 0.4; }
        } else if (b.roof === 'flat' && r() < 0.6) { t.x = range(r, b.x0 + 0.8, b.x1 - 0.8); t.y = b.eave * range(r, 0.45, 0.9); t.z = b.z0 - 0.4; t.ledge = true; t.cling = true; t.hold = r() < 0.5 ? -1 : 1; }
        else { t.x = range(r, b.x0 + 0.8, b.x1 - 0.8); t.y = roofAt(b, t.x); t.z = b.z0 + 1; }
        if (Math.abs(t.x) <= X_MAX + 6) run.throwers.push(t);
    }
    // A thrower tosses a few small snowballs (THROW_BALLS, THROW_R) straight up as the
    // sleigh comes within THROW_AT, scattering up to THROW_SPREAD either way, paying no
    // mind to the sleigh. They fly up and out to an apex somewhere in the band in
    // THROW_RISE, hang there for THROW_HANG, sagging only THROW_SAG, then fall: still
    // hanging when the sleigh gets there, and staying where they were tossed along the
    // route.
    var THROW_AT = 70, THROW_R = 0.36, THROW_BALLS = [3, 5], THROW_SPREAD = 7, THROW_RISE = 0.7, THROW_HANG = 3.4, THROW_SAG = 1.2, THROW_G = 9;
    function tossAt(h, t) {
        var e = Math.min(1, t / THROW_RISE), out = 1 - (1 - e) * (1 - e);
        var hang = Math.max(0, Math.min(t - THROW_RISE, THROW_HANG)), fall = Math.max(0, t - THROW_RISE - THROW_HANG);
        return [h.from[0] + (h.apex[0] - h.from[0]) * out, h.from[1] + (h.apex[1] - h.from[1]) * out - THROW_SAG * hang / THROW_HANG - THROW_G * fall * fall / 2];
    }
    function throwSnowballs(run, events) {
        var r = run.rng, b = band(run);
        run.throwers.forEach(function (t) {
            if (t.thrown || t.z - run.z > THROW_AT) return;
            t.thrown = true; t.at = run.time;
            // One found already close (a new district, or during a fight) keeps still.
            if (run.phase !== 'travel' || t.z - run.z < THROW_AT - 20) return;
            var n = THROW_BALLS[0] + Math.floor(r() * (THROW_BALLS[1] - THROW_BALLS[0] + 1)), from = [t.x, t.y + 2.4];
            for (var k = 0; k < n; k++) {
                run.hazards.push({ kind: 'snowball', shape: 'sphere', x: from[0], y: from[1], z: t.z - range(r, 0.5, 4), vz: 0, r: THROW_R, spin: r() * 6, thrown: true,
                    from: from, apex: [t.x + range(r, -THROW_SPREAD, THROW_SPREAD), range(r, b[0] + THROW_SAG, b[1] + 1.5)], age: 0 });
            }
            events.push({ type: 'throw', what: 'snowball' });
        });
    }
    // Which layout a chunk gets: an arena's, once there; else the current stage's district
    // while its presents are delivered; then for the boss, open ground or the district
    // again for a boss that fights over it; open ground while a heart waits, but for the
    // district going on under its own boss.
    // Where open ground last began (`openFrom`): a boss that fights over it waits for the
    // sleigh to get there.
    function overDistrict(run) { return !run.arena && !!fightOf(run).over; }
    function fillChunk(run, z0) {
        var stage = STAGES[run.stage], r = run.rng, over = overDistrict(run);
        var open = run.arena || (run.phase === 'travel' ? false : run.mend ? run.beaten || !over : !over);
        if (open && !run.wasOpen) run.openFrom = z0;
        run.wasOpen = open;
        if (run.arena) { arenaChunk(run, z0); return; }
        if (open) placeScenery(run, stage, z0);
        else {
            if (stage.pillars && z0 >= run.nextGate) {
                placePillars(run, stage, z0);
                run.nextGate = z0 + range(r, stage.pillars.every[0], stage.pillars.every[1]);
            }
            for (var k = 0, placed = 0; k < stage.houses * 3 && placed < stage.houses; k++) {
                var house = placeBuilding(run, pick(r, stage.mix), stage, range(r, -FIELD, FIELD), z0 + range(r, 0, CHUNK - 2));
                if (house) { placed++; placeThrower(run, stage, house); }
            }
            run.pillars.forEach(function (p) { if (p.z >= z0 && p.z < z0 + CHUNK) placeThrower(run, stage, null, p); });
        }
        var trees = open ? 4 : stage.trees;
        for (var t = 0; t < trees; t++) {
            var tx = range(r, -38, 38), tz = z0 + range(r, 0, CHUNK);
            if (!blocked(run, tx - 1.4, tx + 1.4, tz - 1.4, tz + 1.4, 0.5)) run.decor.push({ x: tx, z: tz, size: range(r, 0.8, 1.5), spin: r() * 6 });
        }
    }
    // The district at a distance (SCENERY either side): its houses, with the town's
    // churches and the city's towers, or the forest's pines; no smoke and no one on them.
    function placeScenery(run, stage, z0) {
        var r = run.rng, side = function () { return (r() < 0.5 ? -1 : 1) * range(r, SCENERY[0], SCENERY[1]); };
        for (var k = 0, placed = 0; k < stage.houses * 2 && placed < Math.ceil(stage.houses / 2); k++) {
            if (placeBuilding(run, pick(r, stage.mix), stage, side(), z0 + range(r, 0, CHUNK - 2), true)) placed++;
        }
        if (stage.pillars && r() < 0.35) {
            var kind = stage.pillars.kinds[Math.floor(r() * stage.pillars.kinds.length)], p = { kind: kind, x: side(), z: z0 + range(r, 2, CHUNK - 2),
                half: kind === 'tower' ? range(r, 2.6, 3.4) : kind === 'mast' ? 0.4 : kind === 'spire' ? 1.2 : 3.2, top: Y_MAX + stage.lift + (kind === 'tower' ? 8 : kind === 'mast' ? 6 : kind === 'tree' ? 8 : -1) };
            if (!blocked(run, p.x - 4, p.x + 4, p.z - 4.5, p.z + 4.5, 1) && (kind !== 'spire' || placeBuilding(run, 'church', stage, p.x, p.z - 4.5, true))) run.pillars.push(p);
        }
        for (var t = 0; t < (stage.id === 'forest' ? 10 : 3); t++) {
            var tx = side(), tz = z0 + range(r, 0, CHUNK);
            if (!blocked(run, tx - 1.4, tx + 1.4, tz - 1.4, tz + 1.4, 0.5)) run.decor.push({ x: tx, z: tz, size: range(r, 1, 1.8), spin: r() * 6 });
        }
    }
    // An arena's ground: the frozen lake ringed with a pine wood on its far shores, thick
    // and of all sizes, a few tall ones standing out; the canyon walled in by its cliffs
    // (drawn, M.canyonTile), nothing growing; the ice palace's hall and the North Pole's
    // village drawn too (M.palaceTile, M.northPoleTile), nothing loose on them.
    function arenaChunk(run, z0) {
        var r = run.rng, lake = run.arena === 'lake', n = lake ? 10 : 0;
        for (var t = 0; t < n; t++) run.decor.push({ x: (r() < 0.5 ? -1 : 1) * range(r, lake ? 52 : 30, lake ? 84 : 72), z: z0 + range(r, 0, CHUNK), size: lake && r() < 0.2 ? range(r, 2.2, 3) : range(r, 1, 1.9), spin: r() * 6 });
    }
    function heightUnder(b, xa, xb, za, zb) {
        var h = -Infinity;
        if (overlap(xa, xb, b.x0, b.x1) && overlap(za, zb, b.z0, b.z1)) h = roofAt(b, clamp((b.x0 + b.x1) / 2, Math.max(xa, b.x0), Math.min(xb, b.x1)));
        b.chimneys.forEach(function (c) {
            if (overlap(xa, xb, c.x - CHIMNEY, c.x + CHIMNEY) && overlap(za, zb, c.z - CHIMNEY, c.z + CHIMNEY)) h = Math.max(h, c.top);
        });
        return h;
    }
    function surfaceBelow(run, x, z) {
        var y = 0;
        run.buildings.forEach(function (b) { y = Math.max(y, heightUnder(b, x - 0.2, x + 0.2, z - 0.2, z + 0.2)); });
        return y;
    }
    // ---------------- Obstacles ----------------
    // Nothing solid within the given half-extents (plus a little room) around (x, y, z).
    function spotFree(run, x, y, z, rx, ry, rz) {
        if (run.pillars.some(function (p) { return Math.abs(p.z - z) < p.half + rz + 2 && Math.abs(p.x - x) < pillarHalfAt(p, y - ry) + rx + 1.5; })) return false;
        return !run.buildings.some(function (b) { return heightUnder(b, x - rx, x + rx, z - rz, z + rz) > y - ry - 1.5; });
    }
    // Where something flying is centred: across the whole band and as far past its sides
    // as the thing's own reach (`out`), so the edges are as crowded as the middle; and
    // from `pad` above the band's floor to `out` past its ceiling, so the top of the band
    // is no safer than the middle.
    // A share of them (the district's `aimed`) come instead straight at where the sleigh is
    // as they appear, so flying on without dodging never works.
    function airX(run, r, out) { return run.aiming ? run.x + range(r, -1.5, 1.5) : range(r, -X_MAX - out, X_MAX + out); }
    function airY(run, r, pad, out) { var b = band(run); return run.aiming ? clamp(run.y + range(r, -1, 1), b[0] + 1, b[1]) : range(r, b[0] + pad, b[1] + out); }
    // How far a bird in a formation strays from its place, as live birds do: across, up and
    // down, along, and how far out along its arm (a share).
    function loose(r) { return [range(r, -0.4, 0.4), range(r, -0.35, 0.35), range(r, -0.7, 0.7), range(r, 0.85, 1.15)]; }
    function spawnHazard(run, kind) {
        var r = run.rng, z = run.z + AHEAD - 30, list = [], top = band(run)[1];
        run.aiming = r() < STAGES[run.stage].aimed + (AIMED[run.night] || 0);
        if (kind === 'sparrows' || kind === 'crows') {
            // A flock flies at the sleigh, all at one pace.
            var cx = airX(run, r, 2.9), cy = airY(run, r, 2, 1.9), n = 10 + Math.floor(r() * 5), pace = kind === 'crows' ? -range(r, 6, 11) : -range(r, 4, 10);
            for (var i = 0; i < n; i++) list.push({ kind: kind === 'crows' ? 'crow' : 'sparrow', shape: 'sphere', x: cx + range(r, -2.4, 2.4), y: cy + range(r, -1.4, 1.4), z: z + range(r, -2, 2), vz: pace, r: kind === 'crows' ? 0.55 : 0.45, phase: r() * 6 });
        } else if (kind === 'owl') list.push({ kind: 'owl', shape: 'sphere', x: airX(run, r, 1), y: airY(run, r, 2, 1), z: z, vz: -3, r: 1.0, phase: r() * 6 });
        else if (kind === 'geese') {
            var gx = airX(run, r, 5), gy = airY(run, r, 3, 0.6);
            for (var g = 0; g < 7; g++) { var row = Math.ceil(g / 2), s = g % 2 ? 1 : -1, j = loose(r); list.push({ kind: 'goose', shape: 'sphere', x: gx + s * row * 1.5 * j[3] + j[0], y: gy + j[1], z: z + row * 1.4 + j[2], vz: -14, r: 0.6, phase: r() * 6 }); }
        }
        // A great cloud of starlings (crows downtown) flying at the sleigh: too thick to
        // slip through, so it has to be flown around.
        else if (kind === 'murmuration') {
            var bird = run.stage === 4 ? 'crow' : 'starling', mx = airX(run, r, 6.5), my = airY(run, r, 3, 2.6), m = 24 + Math.floor(r() * 9), drift = -range(r, 4, 8);
            for (var j = 0; j < m; j++) {
                var a = range(r, 0, Math.PI * 2), d = Math.sqrt(r());
                list.push({ kind: bird, shape: 'sphere', x: mx + Math.cos(a) * d * 6.5, y: my + Math.sin(a) * d * 2.6, z: z + range(r, -3, 3), vz: drift, r: bird === 'crow' ? 0.55 : 0.45, phase: r() * 6 });
            }
        }
        // A long skein of geese, nearly level: over or under it, or round the end.
        else if (kind === 'skein') {
            var kx = airX(run, r, 9), ky = airY(run, r, 3, 0.6);
            for (var q = 0; q < 13; q++) { var rank = Math.ceil(q / 2), side = q % 2 ? 1 : -1, jq = loose(r); list.push({ kind: 'goose', shape: 'sphere', x: kx + side * rank * 1.5 * jq[3] + jq[0], y: ky + rank * 0.15 + jq[1], z: z + rank * 1.4 + jq[2], vz: -14, r: 0.6, phase: r() * 6 }); }
        }
        else if (kind === 'plane') list.push({ kind: 'plane', shape: 'box', x: airX(run, r, 2.4), y: airY(run, r, 3, 0.6), z: z, vz: -36, hx: 2.4, hy: 0.6, hz: 3.2 });
        else if (kind === 'jet') list.push({ kind: 'jet', shape: 'box', x: airX(run, r, 5), y: range(r, top - 7, top + 1), z: z, vz: -24, hx: 5, hy: 1, hz: 4.5 });
        else if (kind === 'balloon') list.push({ kind: 'balloon', shape: 'sphere', x: airX(run, r, 2.6), y: airY(run, r, 3, 2.6), z: z, vz: 0, r: 2.6, tint: Math.floor(r() * 3) });
        else if (kind === 'blimp') list.push({ kind: 'blimp', shape: 'box', x: airX(run, r, 2), y: range(r, top - 11, top + 2), z: z, vz: 0, hx: 2, hy: 2, hz: 6 });
        if (run.aiming) list.forEach(function (h) { h.aimed = true; });
        run.aiming = false;
        list = list.filter(function (h) { return h.r ? spotFree(run, h.x, h.y, h.z, h.r, h.r, h.r) : spotFree(run, h.x, h.y, h.z, h.hx, h.hy, h.hz); });
        run.hazards.push.apply(run.hazards, list);
    }
    // A present stops at the first hard thing on its way from the sleigh to its target:
    // a building (other than the target's own), a tower, spire, mast or giant pine, or the
    // dragon's burning beam. No other boss attack stops one. Returns where, or null.
    function blockedAt(run, from, to, own) {
        var d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], len = Math.hypot(d[0], d[1], d[2]), n = Math.ceil(len / 0.6);
        var z0 = Math.min(from[2], to[2]), z1 = Math.max(from[2], to[2]);
        var x0 = Math.min(from[0], to[0]), x1 = Math.max(from[0], to[0]), low = Math.min(from[1], to[1]);
        var houses = run.buildings.filter(function (b) { return b !== own && b.z1 >= z0 && b.z0 <= z1 && b.x1 >= x0 && b.x0 <= x1 && b.eave + b.roofH > low; });
        var posts = run.pillars.filter(function (q) { var r = Math.max(q.half, 3.2); return q.z + r >= z0 && q.z - r <= z1 && q.x + r >= x0 && q.x - r <= x1 && q.top > low; });
        var boss = run.boss, beam = boss && boss.beam && boss.time >= boss.beam.fire;
        if (!houses.length && !posts.length && !beam) return null;
        for (var i = 1; i < n; i++) {
            var k = i / n, x = from[0] + d[0] * k, y = from[1] + d[1] * k, z = from[2] + d[2] * k;
            if (houses.some(function (b) { return x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y < roofAt(b, x); })
                || posts.some(function (q) { var h = pillarHalfAt(q, y); return Math.abs(x - q.x) < h && Math.abs(z - q.z) < h; })
                || (beam && Bosses.burning(boss, x, y, z))) return [x, y, z];
        }
        return null;
    }
    // A `line` (the dragon's slash, a flat blade) is `w` thick and `len` either way from
    // (x, y) along (ax, ay); it hits what its middle line passes within w of, from the
    // blade back over its `trail` (the cut lingering where it passed).
    // Where a homing thing steers for: the sleigh, or (crows and their tin kin) where it
    // will be `lead` seconds on at its speed, `off` to one side.
    function homingAim(run, h) {
        if (!h.lead && !h.off) return [run.x, run.y];
        var o = h.off || [0, 0], k = h.lead || 0;
        return [run.x + run.vx * k + o[0], run.y + run.vy * k + o[1]];
    }
    // Where a `weave` is at `age` about its line (cx, cy): its sway (`wx`, `wy` at `freq`)
    // and any quicker flutter on top (`jitter`).
    function weaveAt(h, age) {
        var x = h.cx + h.wx * Math.sin(h.freq * age + h.ph), y = h.cy + h.wy * Math.cos(h.freq * age + h.ph), j = h.jitter;
        if (j) { x += j.wx * Math.sin(j.freq * age + j.ph); y += j.wy * Math.cos(j.freq * age + j.ph); }
        return [x, y];
    }
    // A pendulum's angle at `age`: `amp` either way of `mid`, at `freq`.
    function swingAt(s, age) { return s.mid + s.amp * Math.sin(s.freq * age + s.ph); }
    // A ball falling under `g` from height `y` at `vy`, bouncing back up off `floor` as fast
    // as it came down: its height and speed `t` later.
    function bounceAt(floor, g, y, vy, t) {
        for (var i = 0; i < 16; i++) {
            var hit = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * (y - floor)))) / g;
            if (hit >= t) return [y + vy * t - g * t * t / 2, vy - g * t];
            t -= hit; vy = Math.sqrt(Math.max(0, vy * vy + 2 * g * (y - floor))); y = floor;
        }
        return [y, vy];
    }
    // A line's `hook` (a candy cane's crook): a curl of radius `hook` beyond the `len` end,
    // to the left of its line, hitting along the curl (by its middle, from the line's).
    function hookAt(ax, ay, len, r) { return [ax * len - ay * r, ay * len + ax * r]; }
    // Where a hazard will be across the route in `t` seconds, on the course it is on: a line's middle, its
    // direction (`ax`, `ay`); the middle and radius of a ring; the middle of anything else. A slash, a cane where
    // its slant and spin will have taken it; a falling tree, down by then; a chain, where its swing will have
    // taken it; a tossed snowball, where it will hang; a weave, where its sway and its line's drift will have
    // taken it; a yarn ball, bouncing on the floor of its band. One still homing stays where it is: where it
    // turns is up to the sleigh (`homingAim`).
    function hazardAt(run, h, t) {
        if (h.shape === 'line') {
            var foot = h.fall || h.swing, a = h.fall ? h.fall.to : h.swing ? swingAt(h.swing, h.age + t) : h.twirl ? h.turn + h.twirl * t : Math.atan2(h.ay, h.ax);
            var ax = Math.cos(a), ay = Math.sin(a), glide = h.glide ? t : 0;
            return { x: foot ? foot.px + ax * h.len : h.x + (h.vx || 0) * glide, y: foot ? foot.py + ay * h.len : h.y + (h.vy || 0) * glide, ax: ax, ay: ay };
        }
        if (h.shape === 'ring') return { x: h.x, y: h.y, r: h.r + h.grow * t };
        var at = [h.x, h.y];
        if (h.thrown) at = tossAt(h, h.age + t);
        else if (h.weave) { at = weaveAt(h, h.age + t); if (h.drift) at = [at[0] + h.drift[0] * t, at[1] + h.drift[1] * t]; }
        else if (h.glide || h.homing && h.z - run.z <= h.commit) at = [h.x + h.vx * t, h.y + h.vy * t];
        if (h.bounce) at[1] = bounceAt(h.band[0] + h.r, h.gravity, h.y, h.vy, t)[0];
        return { x: at[0], y: at[1] };
    }
    // Whether the hazard, there (`at`, from hazardAt), takes in a sleigh at x, y: to within `room` more.
    function hazardCrosses(h, at, x, y, room) {
        var dx = x - at.x, dy = y - at.y;
        if (h.shape === 'line') {
            if (Math.abs(dx * at.ax + dy * at.ay) <= h.len + room && Math.abs(dx * at.ay - dy * at.ax) <= h.w + HALF_W + room) return true;
            if (!h.hook) return false;
            var k = hookAt(at.ax, at.ay, h.len, h.hook);
            return Math.abs(Math.hypot(dx - k[0], dy - k[1]) - h.hook) <= h.w + HALF_W + room;
        }
        if (h.shape === 'ring') return Math.abs(Math.hypot(dx, dy) - at.r) <= h.w + HALF_W + room;
        if (h.shape === 'sphere') return Math.hypot(Math.max(0, Math.abs(dx) - HALF_W), Math.max(0, Math.abs(dy) - HALF_H)) < h.r + room;
        // A mech soldier's piston has it at its last height by the time it gets here.
        return Math.abs(dx) < h.hx + HALF_W + room && (h.rise ? y - HALF_H - room < h.rise.to : Math.abs(dy) < h.hy + HALF_H + room);
    }
    function hazardHits(h, box) {
        if (h.shape === 'sphere') return boxSphere(box, h.x, h.y, h.z, h.r);
        // A `ring` (a mech musician's sound) hurts along its rim, `w` either side of radius `r`.
        if (h.shape === 'ring') {
            if (!overlap(box.z0, box.z1, h.z - h.hz, h.z + h.hz)) return false;
            var d = Math.hypot((box.x0 + box.x1) / 2 - h.x, (box.y0 + box.y1) / 2 - h.y);
            return Math.abs(d - h.r) <= h.w + (box.x1 - box.x0) / 2;
        }
        if (h.shape === 'line') {
            if (!overlap(box.z0, box.z1, h.z - h.hz, h.z + h.hz + (h.trail || 0))) return false;
            var cx = (box.x0 + box.x1) / 2 - h.x, cy = (box.y0 + box.y1) / 2 - h.y, along = cx * h.ax + cy * h.ay, half = (box.x1 - box.x0) / 2;
            if (Math.abs(along) <= h.len && Math.abs(cx * h.ay - cy * h.ax) <= h.w + half) return true;
            if (!h.hook) return false;
            var k = hookAt(h.ax, h.ay, h.len, h.hook);
            return Math.abs(Math.hypot(cx - k[0], cy - k[1]) - h.hook) <= h.w + half;
        }
        return overlap(box.x0, box.x1, h.x - h.hx, h.x + h.hx) && overlap(box.y0, box.y1, h.y - h.hy, h.y + h.hy) && overlap(box.z0, box.z1, h.z - h.hz, h.z + h.hz);
    }

    // ---------------- Run ----------------
    // A fresh night (1 to 4); `opts.preview` meets the bosses still being built too.
    function create(seed, night, opts) {
        var n = NIGHTS[night] ? night : 1;
        var run = { seed: seed >>> 0, rng: mulberry32(seed), night: n, route: routeOf(n, !!(opts && opts.preview)), fight: 0, districts: !NIGHTS[n].final, arena: null, arenaTo: null, arenaAt: 0,
            time: 0, z: 0, speed: NIGHTS[n].districts ? NIGHTS[n].districts[0].speed : NIGHTS[n].route[0].speed, over: false, dead: false, cleared: false,
            stage: 0, phase: 'travel', phaseTime: 0, endAt: 0, boss: null, bossTime: 0, lift: STAGES[0].lift,
            x: 0, y: 14, vx: 0, vy: 0, tx: 0, ty: 14, bounce: 0, stun: 0, invuln: 0, haze: 0, cooldown: 0, reload: 0, misses: 0, hp: HP,
            fill: 0, beaten: false, bossAt: Infinity, wasOpen: false, openFrom: 0, delivered: 0, perfect: 0, rainbow: 0, bossesDown: 0, hits: 0, shots: 0,
            built: 20, nextGate: 0, lock: null, late: null, shownUntil: 0, ringAt: 3, nextGift: 0, aimRng: mulberry32((seed ^ 0x5bd1e995) >>> 0),
            buildings: [], pillars: [], decor: [], throwers: [], gifts: [], hazards: [], spawnAt: {}, mend: null, hearts: 0 };
        startStage(run);
        // A night of fights only starts at its first, as at a boss start.
        if (!run.districts) jumpToFight(run, 0);
        return run;
    }
    // A district's flight: its bar of presents empty, its flying things on their way.
    function startStage(run) {
        var stage = STAGES[run.stage], r = run.rng;
        run.phase = 'travel'; run.phaseTime = 0; run.fill = 0; run.beaten = false; run.bossAt = Infinity;
        run.spawnAt = {};
        Object.keys(stage.hazards).forEach(function (k) { run.spawnAt[k] = range(r, 2, flight(run) * stage.hazards[k][1]); });
    }
    function muzzle(run) { return [run.x, run.y + 0.4, run.z + 0.8]; }
    function ownBuilding(lock) { return lock.type === 'chimney' ? lock.ref.building : null; }
    function sleighBox(run) {
        return { x0: run.x - HALF_W, x1: run.x + HALF_W, y0: run.y - HALF_H, y1: run.y + HALF_H, z0: run.z - BACK, z1: run.z + FRONT };
    }
    function boxSphere(box, x, y, z, r) {
        var dx = x - clamp(x, box.x0, box.x1), dy = y - clamp(y, box.y0, box.y1), dz = z - clamp(z, box.z0, box.z1);
        return dx * dx + dy * dy + dz * dz <= r * r;
    }
    // Seconds until the sleigh is at the perfect distance from c (negative once past).
    function untilPerfect(run, c) { return (c.z - run.z - PERFECT_DZ) / run.speed; }
    function chimneyLock(run, c) {
        var t = untilPerfect(run, c);
        return { type: 'chimney', ref: c, pos: [c.x, c.top + 0.4, c.z], k: t / LEAD, end: -T.WIN_AFTER / LEAD,
            phase: t > T.WIN_BEFORE ? 'early' : Bosses.grade(t), off: -t };
    }
    // Where a present actually lands: right on target on gold or rainbow, a touch off on
    // green (more the further from gold), and well off when early or late. Only the look
    // of it; a green present still delivers.
    function landing(run, pos, lock) {
        var off = !lock ? range(run.aimRng, 3, 4.5) : lock.phase === 'window' ? 0.25 + 0.5 * clamp((Math.abs(lock.off) - T.PERFECT_T) / (T.WIN_BEFORE - T.PERFECT_T), 0, 1) : lock.phase === 'early' ? range(run.aimRng, 3, 4.5) : 0;
        var a = range(run.aimRng, 0, Math.PI * 2);
        return [pos[0] + Math.cos(a) * off, pos[1] + Math.sin(a) * off * 0.7, pos[2]];
    }
    // Every chimney is looked at once, as it crosses LEAD seconds out; it gets the ring
    // only if none is running then and the last one ended RING_GAP ago. Ones already
    // inside the line (a fresh district, or passed during a boss) are marked without one,
    // and so are houses of the district before, still ahead for a while after the heart
    // of a boss that fought over them leads on: the new bar fills only in its own district.
    function findLock(run) {
        if (run.mend) return !run.mend.flying && !run.mend.gone && run.time >= run.mend.litAt && run.time >= run.shownUntil ? mendLock(run) : null;
        var lock = run.lock, cur = run.phase === 'travel' && lock && lock.type === 'chimney' && !lock.ref.done && untilPerfect(run, lock.ref) >= -T.WIN_AFTER ? lock.ref : null;
        if (lock && lock.type === 'chimney' && !cur) restRings(run);
        run.buildings.forEach(function (b) {
            var own = b.stage === STAGES[run.stage].id;
            b.chimneys.forEach(function (c) {
                var t = untilPerfect(run, c);
                if (c.seen || t > LEAD) return;
                c.seen = true;
                if (!cur && own && run.phase === 'travel' && run.time >= run.ringAt && t > LEAD - 0.25 && !c.smoke && Math.abs(c.x - run.x) <= RING_SIDE) cur = c;
            });
        });
        if (run.phase === 'boss') return run.boss ? Bosses.lock(run.boss) : null;
        return cur ? chimneyLock(run, cur) : null;
    }
    // When a boss falls or a district's presents are all delivered, the stretch the sleigh
    // flies while the camera is out and for a moment after (`d` ahead; after a district,
    // all the way out to AHEAD) is cleared of what stands in the way: towers and masts
    // come down (with anyone on them), smoke stops, throwers there keep their snowballs,
    // and birds and aircraft about fly off. So nothing is waiting right in front when the
    // view comes back (the black sleigh fights over the city), and nothing left over from
    // a district already done can still knock the sleigh.
    function clearAhead(run, d) {
        var z1 = run.z + d, gone = run.pillars.filter(function (p) { return p.z + p.half >= run.z && p.z - p.half <= z1; });
        run.pillars = run.pillars.filter(function (p) { return gone.indexOf(p) < 0; });
        run.throwers = run.throwers.filter(function (t) { return gone.indexOf(t.post) < 0; });
        run.buildings.forEach(function (b) { b.chimneys.forEach(function (c) { if (c.z >= run.z && c.z <= z1) c.smoke = false; }); });
        run.throwers.forEach(function (t) { if (t.z <= z1 + 20) t.thrown = true; });
        run.hazards = run.hazards.filter(function (h) { return h.z < run.z || h.z > z1 + 40; });
    }
    function restRings(run) { run.ringAt = run.time + range(run.rng, RING_GAP[0], RING_GAP[1]); }
    function collide(run, kind, events, thing) {
        if (run.invuln > 0 || run.over || run.time < run.shownUntil) return;
        // Invincible (a debugging aid): the knock and the flash, but no health lost.
        var damage = damageOf(kind, thing);
        if (!run.god) run.hp = Math.max(0, run.hp - damage);
        run.hits++;
        run.invuln = INVULN; run.stun = STUN;
        if (kind === 'roof') run.bounce = 0.3;
        events.push({ type: 'hit', kind: kind, aimed: !!(thing && thing.aimed), damage: damage, hp: run.hp });
        if (run.hp <= 0) { run.over = true; run.dead = true; run.lock = null; events.push({ type: 'dead' }); }
    }
    // Nothing of the district's own flies during a fight, even one over its houses.
    function spawn(run) {
        var r = run.rng, stage = STAGES[run.stage];
        while (run.built < run.z + AHEAD) { fillChunk(run, run.built); run.built += CHUNK; }
        if (run.phase !== 'travel') return;
        Object.keys(stage.hazards).forEach(function (k) {
            if (run.phaseTime < run.spawnAt[k]) return;
            spawnHazard(run, k);
            run.spawnAt[k] = run.phaseTime + flight(run) * range(r, stage.hazards[k][0], stage.hazards[k][1]);
        });
    }
    function step(run, dt, input) {
        var events = [];
        if (run.over) return events;
        input = input || {};
        run.time += dt; run.phaseTime += dt;
        if (run.phase === 'clear' && run.time >= run.endAt) { run.over = true; run.cleared = true; events.push({ type: 'end' }); return events; }
        run.cooldown = Math.max(0, run.cooldown - dt);
        run.stun = Math.max(0, run.stun - dt);
        run.invuln = Math.max(0, run.invuln - dt);

        // A shot is judged against the lock the player saw, i.e. before anything moves. One
        // that something hard stops is a miss. One with no ring at all (not even one that
        // just ran out) costs nothing: there was nothing to miss.
        if (input.fire && run.cooldown === 0 && run.stun === 0) {
            var lock = run.lock, from = muzzle(run), stop = lock ? blockedAt(run, from, lock.pos, ownBuilding(lock)) : null, good = !!lock && lock.phase !== 'early' && !stop;
            var idle = !lock && !(run.late && run.time <= run.late.until);
            // A heart gets one throw (but the night's first): a miss at it sends it away.
            var atHeart = lock ? lock.type === 'mend' : !idle && run.late.mend;
            if (atHeart && !good && run.mend && !run.mend.retry && !run.mend.gone) { run.mend.gone = run.time; events.push({ type: 'heartLost', at: [run.mend.x, run.mend.y, run.mend.z] }); }
            run.shots++;
            if (!idle) run.misses = good ? 0 : run.misses + 1;
            run.cooldown = run.reload = good || idle ? COOLDOWN : Math.min(MISS_MAX, MISS_COOLDOWN * run.misses);
            if (good) {
                if (lock.type === 'weak') Bosses.consume(lock.ref); else if (lock.type === 'mend') lock.ref.flying = true; else restRings(run);
                run.gifts.push({ id: run.nextGift++, from: from, to: landing(run, lock.pos, lock), t: 0, dur: GIFT_TIME, target: lock, phase: lock.phase });
                run.lock = null;
            } else if (stop) run.gifts.push({ id: run.nextGift++, from: from, to: stop, t: 0, dur: GIFT_TIME, target: null, blocked: true });
            else if (lock) run.gifts.push({ id: run.nextGift++, from: from, to: landing(run, lock.pos, lock), t: 0, dur: GIFT_TIME, target: null, early: true });
            // Just after a ring ran out: thrown at it, but late.
            else if (run.late && run.time <= run.late.until) run.gifts.push({ id: run.nextGift++, from: from, to: landing(run, run.late.pos, null), t: 0, dur: GIFT_TIME, target: null, late: true });
            else run.gifts.push({ id: run.nextGift++, from: from, to: [run.x, surfaceBelow(run, run.x, run.z + 14), run.z + 14], t: 0, dur: GIFT_TIME, target: null });
            events.push({ type: 'shoot', miss: !good });
        }

        if (run.arenaTo && run.time >= run.arenaAt) swapArena(run);
        var stage = STAGES[run.stage];
        run.speed += clamp(speedOf(run) - run.speed, -2 * dt, 2 * dt);
        run.z += run.speed * dt;
        run.lift += clamp(liftOf(run) - run.lift, -LIFT_RATE * dt, LIFT_RATE * dt);
        var lo = Y_MIN + run.lift, hi = Y_MAX + run.lift, easeIn = Math.min(1, ACCEL * dt), wantY;
        if (input.steer) {
            run.vx += (clamp(input.steer.x, -1, 1) * DRIFT - run.vx) * easeIn;
            wantY = run.vy + (clamp(input.steer.y, -1, 1) * DRIFT * 0.85 - run.vy) * easeIn;
            run.tx = run.x; run.ty = run.y;
        } else {
            if (input.aim) { run.tx = clamp(input.aim.x, -X_MAX, X_MAX); run.ty = clamp(input.aim.y, lo, hi); }
            run.vx = clamp((run.tx - run.x) * FOLLOW, -AIM_DRIFT, AIM_DRIFT);
            wantY = clamp((run.ty - run.y) * FOLLOW, -AIM_DRIFT * 0.85, AIM_DRIFT * 0.85);
        }
        if (run.bounce > 0) { run.bounce = Math.max(0, run.bounce - dt); run.vy = 9; }
        else run.vy = wantY;
        var nx = clamp(run.x + run.vx * dt, -X_MAX, X_MAX), ny = clamp(run.y + run.vy * dt, lo, hi);
        if (nx !== run.x + run.vx * dt) run.vx = 0;
        if (ny !== run.y + run.vy * dt) run.vy = 0;
        run.x = nx; run.y = ny;

        // A waiting heart keeps pace; a ring that runs out starts again after GAP (it waits
        // as long as the player likes). One missed flies up and away for MEND_GONE, and the
        // way on opens as if it had been taken.
        if (run.mend && run.mend.gone) {
            var lost = run.mend;
            lost.y += 14 * dt; lost.z += 30 * dt;
            if (run.time - lost.gone >= MEND_GONE) { run.mend = null; onward(run, events); }
        } else if (run.mend) {
            var m = run.mend, ease = Math.min(1, 1.5 * dt), come = clamp((run.time - m.at) / MEND_ARRIVE, 0, 1);
            m.x += (clamp(run.x * 0.6, -X_MAX + 2, X_MAX - 2) - m.x) * ease; m.y += (clamp(run.y + 2.5, lo + 2, hi - 1) - m.y) * ease;
            m.z = run.z + MEND_AHEAD + MEND_FAR * (1 - come) * (1 - come);
            if (come === 1 && !m.here) { m.here = true; events.push({ type: 'heartIn', at: [m.x, m.y, m.z] }); }
            if (!m.flying && run.time - m.litAt > T.LIT_PERFECT + T.WIN_AFTER) m.litAt = run.time + T.GAP;
        }
        if (run.phase === 'rest' && !run.mend && run.time >= run.bossAt && (overDistrict(run) || run.z >= run.openFrom)) {
            run.phase = 'boss'; run.phaseTime = 0; run.bossTime = 0; run.lock = null;
            run.boss = Bosses.create(bossOf(run), run, mulberry32(run.seed * 31 + run.stage + (run.night - 1) * 977 + inStage(run) * 97), run.bar, fightOf(run));
            events.push({ type: 'boss', kind: run.boss.kind, name: run.boss.name, fight: run.fight, place: fightOf(run).at });
        }
        if (run.phase === 'boss' && run.boss) {
            var thrown = run.hazards.length;
            run.bossTime += dt;
            // One that walks the rooftops (the Yule Cat) learns how high they are under it,
            // looking a little behind it for the houses coming.
            var bb = run.boss;
            if (bb.roofs) { bb.ground = 0; run.buildings.forEach(function (o) { bb.ground = Math.max(bb.ground, heightUnder(o, bb.x - 4, bb.x + 4, bb.z - 7, bb.z + 10)); }); }
            Bosses.step(run.boss, run, dt, events);
            for (var i = thrown; i < run.hazards.length; i++) run.hazards[i].boss = true;
        }

        spawn(run);
        throwSnowballs(run, events);
        var cut = run.z - BEHIND;
        run.throwers = run.throwers.filter(function (t) { return t.z > cut; });
        run.buildings = run.buildings.filter(function (b) { return b.z1 > cut; });
        run.pillars = run.pillars.filter(function (p) { return p.z + p.half > cut; });
        run.decor = run.decor.filter(function (d) { return d.z > cut; });
        run.hazards.forEach(function (h) {
            h.z += h.vz * dt;
            if (h.thrown) { h.age += dt; var at = tossAt(h, h.age); h.x = at[0]; h.y = at[1]; }
            // A wisp steers after the sleigh, then flies straight once it is close; a
            // `level` one the same, only across.
            if (h.homing) {
                if (h.z - run.z > h.commit) {
                    var aim = homingAim(run, h);
                    h.vx += clamp(clamp((aim[0] - h.x) * 2, -h.lat, h.lat) - h.vx, -h.turn * dt, h.turn * dt);
                    if (!h.level) h.vy += clamp(clamp((aim[1] - h.y) * 2, -h.lat, h.lat) - h.vy, -h.turn * dt, h.turn * dt);
                }
                h.x += h.vx * dt; h.y += h.vy * dt;
            }
            // A `glide` (the phoenix's feathers and embers, the gingerbread man's syrup and
            // canes) keeps a straight slant; a `weave` (his little gingerbread men) sways
            // across and up and down about its line (`weaveAt`), which may itself `drift`
            // (the bird squad's murmurations). A `twirl` (his canes) turns its line (`turn`,
            // `ax`/`ay`) about its middle as it goes.
            else if (h.glide) { h.x += h.vx * dt; h.y += h.vy * dt; }
            else if (h.weave) { h.age += dt; if (h.drift) { h.cx += h.drift[0] * dt; h.cy += h.drift[1] * dt; } var wv = weaveAt(h, h.age); h.x = wv[0]; h.y = wv[1]; }
            if (h.twirl) { h.turn += h.twirl * dt; h.ax = Math.cos(h.turn); h.ay = Math.sin(h.turn); }
            if (h.grow) h.r += h.grow * dt;
            // A `bounce` (the Yule Cat's yarn balls) glides, falling under its `gravity`, and
            // bounces off the floor of the band it was thrown in (`band`) as a ball does
            // (exactly, from where it is and how fast it goes: `bounceAt`); it leaves a
            // `path` of where it has been as the sleigh sees it (how far ahead it then was), a
            // strand of yarn trailing behind it.
            if (h.bounce) {
                var by = bounceAt(h.band[0] + h.r, h.gravity, h.y - h.vy * dt, h.vy, dt), ahead = h.z - run.z;
                h.y = by[0]; h.vy = by[1];
                if (!h.path.length || h.path[h.path.length - 1][2] - ahead >= 1.2) { h.path.push([h.x, h.y, ahead]); if (h.path.length > 12) h.path.shift(); }
            }
            // A `rise` (a mech soldier on its piston) stands from the ground to its `top`,
            // which moves from `from` to `to` by how near it is, as a `fall` turns.
            if (h.rise) {
                var q = h.rise, u = clamp(1 - (h.z - run.z - q.done) / q.span, 0, 1);
                h.top = q.from + (q.to - q.from) * u * u * (3 - 2 * u); h.hy = h.top / 2; h.y = h.top / 2;
            }
            // A `fall` (a tree the Yule Cat pushes over) turns about its foot (`px`, `py`)
            // from `from` to `to` as it comes, by how near it is: down `done` short of the
            // sleigh, starting `span` before that.
            if (h.fall) {
                var f = h.fall, k = clamp(1 - (h.z - run.z - f.done) / f.span, 0, 1);
                h.turn = f.from + (f.to - f.from) * k * k * (3 - 2 * k); h.ax = Math.cos(h.turn); h.ay = Math.sin(h.turn);
                h.x = f.px + h.ax * h.len; h.y = f.py + h.ay * h.len;
            }
            // A `swing` (Krampus's chain) hangs from its `px`, `py` and swings to and fro as
            // a pendulum does (`swingAt`).
            if (h.swing) {
                var s = h.swing;
                h.age += dt; h.turn = swingAt(s, h.age); h.ax = Math.cos(h.turn); h.ay = Math.sin(h.turn);
                h.x = s.px + h.ax * h.len; h.y = s.py + h.ay * h.len;
            }
        });
        // Something that just flew past close by (for a whoosh), but an owl, which flies
        // without a sound.
        run.hazards.forEach(function (h) {
            if (h.passed || h.z + (h.hz || h.r || 0) > run.z - BACK) return;
            h.passed = true;
            if (!h.silent && Math.max(Math.abs(h.x - run.x) - (h.hx || h.r || 0), Math.abs(h.y - run.y) - (h.hy || h.r || 0)) < 1.2) events.push({ type: 'whoosh', kind: h.kind });
        });
        run.hazards = run.hazards.filter(function (h) { return h.z + (h.hz || h.r || 0) > cut; });
        var before = run.lock;
        run.lock = findLock(run);
        if (before && !run.lock) run.late = { pos: before.pos, until: run.time + LATE, mend: before.type === 'mend' };
        if (run.lock) run.lock.blocked = !!blockedAt(run, muzzle(run), run.lock.pos, ownBuilding(run.lock));

        run.gifts = run.gifts.filter(function (g) {
            g.t += dt;
            if (g.t < g.dur) return true;
            var lock = g.target;
            if (!lock) events.push({ type: 'miss', at: g.to, reason: g.blocked ? 'blocked' : g.early ? 'early' : g.late ? 'late' : 'none' });
            else if (lock.type === 'mend') {
                var m = run.mend, gain = MEND[g.phase], heal = run.hp < HP;
                run.hp = Math.min(HP, run.hp + gain);
                if (g.phase !== 'window') run.perfect++;
                if (g.phase === 'rainbow') run.rainbow++;
                events.push({ type: 'heart', at: [m.x, m.y, m.z], heal: heal, hp: run.hp, phase: g.phase, gain: gain });
                run.mend = null; onward(run, events);
            }
            else if (lock.type === 'chimney') {
                var c = lock.ref, fill = run.phase === 'travel' ? Math.min(FILL[g.phase], quotaOf(run) - run.fill) : 0;
                c.done = true; c.building.lit = true;
                run.delivered++;
                if (g.phase !== 'window') run.perfect++;
                if (g.phase === 'rainbow') run.rainbow++;
                run.fill += fill;
                events.push({ type: 'deliver', at: [c.x, c.top, c.z], phase: g.phase, perfect: g.phase !== 'window', fill: fill, stage: run.stage });
                // The last present in: the district is done, and shown as a boss beaten is.
                if (run.phase === 'travel' && run.fill >= quotaOf(run)) {
                    run.shownUntil = run.time + SHOWN;
                    clearAhead(run, Math.max(run.speed * (SHOWN + 2.5), AHEAD));
                    rest(run); events.push({ type: 'filled', stage: run.stage });
                }
            } else if (run.boss === lock.ref) {
                var boss = lock.ref, was = boss.hp, down = Bosses.hit(boss, g.phase);
                if (g.phase !== 'window') run.perfect++;
                if (g.phase === 'rainbow') run.rainbow++;
                events.push({ type: 'bossHit', at: g.to, phase: g.phase, perfect: g.phase !== 'window', hp: boss.hp, max: boss.max, damage: was - boss.hp });
                // Everything it threw goes down with it, at the end of a bar as when it falls.
                var gone = down ? run.hazards.filter(function (h) { return h.boss; }) : [], debris = gone.map(function (h) { return [h.x, h.y, h.z]; });
                if (down) run.hazards = run.hazards.filter(function (h) { return !h.boss; });
                if (down && Bosses.nextBar(boss)) events.push({ type: 'bossBar', kind: boss.kind, bar: boss.bar, at: [boss.x, boss.y, boss.z], debris: debris });
                else if (down) {
                    run.bossesDown++; run.shownUntil = run.time + SHOWN;
                    clearAhead(run, run.speed * (SHOWN + 2.5));
                    events.push({ type: 'bossDown', kind: boss.kind, name: boss.name, at: [boss.x, boss.y, boss.z], debris: debris, fight: run.fight, place: fightOf(run).at });
                    run.boss = null; run.lock = null;
                    if (++run.fight >= run.route.length) { run.phase = 'clear'; run.endAt = run.time + 3; }
                    else { run.beaten = true; rest(run); }
                }
            }
            return false;
        });

        var box = sleighBox(run), under = -Infinity;
        run.buildings.forEach(function (b) { under = Math.max(under, heightUnder(b, box.x0, box.x1, box.z0, box.z1)); });
        if (under > box.y0) collide(run, 'roof', events);
        if (run.pillars.some(function (p) { var h = pillarHalfAt(p, box.y0); return h > 0 && overlap(box.x0, box.x1, p.x - h, p.x + h) && overlap(box.z0, box.z1, p.z - h, p.z + h); })) collide(run, 'pillar', events);
        // Smoke only clouds the view: entering it says so, and the haze lasts SMOKE_HAZE
        // after leaving.
        run.haze = Math.max(0, run.haze - dt);
        if (run.buildings.some(function (b) {
            return b.chimneys.some(function (c) { return c.smoke && box.y1 > c.top && box.y0 < c.smokeTop && overlap(box.x0, box.x1, c.x - SMOKE_R, c.x + SMOKE_R) && overlap(box.z0, box.z1, c.z - SMOKE_R, c.z + SMOKE_R); });
        })) {
            if (!run.haze) events.push({ type: 'smoke' });
            run.haze = SMOKE_HAZE;
        }
        var struck = run.hazards.find(function (h) { return hazardHits(h, box); });
        if (struck) collide(run, struck.kind, events, struck);
        if (run.boss && Bosses.hitsSleigh(run.boss, box)) collide(run, run.boss.kind, events);
        return events;
    }
    // Start a fresh run at another stage, or at its boss (a starting point the player has
    // reached), on a later bar of its health if it has more than one (a debugging aid).
    // The ground ahead is cleared so the new district builds from here, with nothing tall
    // (pines, spires, towers, masts) in the first START_CLEAR seconds of the route: the
    // player has only just taken hold, as when the view comes back after a beaten boss
    // (whose stretch is cleared). A gate's pillars stand up to 2 short of its chunk. A
    // boss start skips the district's flight, and with it the heart after it.
    var START_CLEAR = 3;
    function jumpTo(run, stage, boss, bar) {
        var i = 0;
        while (i < run.route.length - 1 && run.route[i].stage < stage) i++;
        if (boss) { jumpToFight(run, i, bar); return; }
        run.fight = i; run.arena = null;
        startAt(run, stage, bar);
    }
    // Start at the night's fight `i` (its place on `run.route`), in its arena if it has one.
    function jumpToFight(run, i, bar) {
        var f = run.route[i];
        run.fight = i; run.arena = f.arena || null;
        startAt(run, f.stage, bar);
        run.speed = f.speed;
        approach(run, 0.5);
    }
    function startAt(run, stage, bar) {
        run.stage = stage; run.speed = districtOf(run) ? districtOf(run).speed : run.route[run.fight].speed; run.arenaTo = null; run.lift = liftOf(run); run.bar = bar || 1;
        run.y = run.ty = 14 + run.lift;
        startStage(run);
        run.buildings = []; run.pillars = []; run.decor = []; run.throwers = []; run.hazards = []; run.lock = null; run.mend = null; run.wasOpen = false;
        run.built = run.z + 20; run.nextGate = run.z + run.speed * START_CLEAR + 2; run.ringAt = run.time + 3;
    }
    // Which of its place's fights this is (0 for the first after the district, or the
    // first in an arena).
    function inStage(run) {
        var n = 0, here = run.route[run.fight];
        for (var i = run.fight - 1; i >= 0 && run.route[i].stage === run.stage && (run.route[i].arena || null) === (here.arena || null); i--) n++;
        return n;
    }
    // Off to an arena: a whiteout starts at once (`arena` event); at its height the world
    // ahead becomes the arena's, the band taking its height with the sleigh kept at the
    // same place in it.
    function enterArena(run, id, events) {
        run.arenaTo = id; run.arenaAt = run.time + ARENA_SWAP;
        events.push({ type: 'arena', id: id });
    }
    function swapArena(run) {
        var rise = ARENAS[run.arenaTo].lift - run.lift;
        run.arena = run.arenaTo; run.arenaTo = null;
        run.buildings = []; run.pillars = []; run.decor = []; run.throwers = []; run.hazards = [];
        run.built = run.z - BEHIND; run.wasOpen = true; run.openFrom = run.z;
        run.lift += rise; run.y += rise; run.ty += rise;
    }
    // A district delivered or a boss beaten: calm (`rest`, nothing new flying) with a heart
    // waiting ahead. Taken, it leads on (`onward`): into the next district once the
    // district's fights are done, else to the next fight (through the whiteout into its
    // arena if it has one), whose boss arrives `after` seconds on (`approach`).
    function rest(run) {
        run.phase = 'rest'; run.phaseTime = 0; run.bossAt = Infinity; run.lock = null;
        var at = Math.max(run.time, run.shownUntil);
        run.mend = { x: run.x, y: run.y + 2.5, z: run.z + MEND_AHEAD + MEND_FAR, at: at, litAt: at + MEND_ARRIVE + MEND_LIGHT, flying: false, retry: !run.hearts++ };
    }
    function approach(run, after) { run.phase = 'rest'; run.phaseTime = 0; run.bossAt = run.time + after; }
    function onward(run, events) {
        var next = run.route[run.fight];
        if (run.districts && next.stage > run.stage) {
            run.stage++; startStage(run);
            events.push({ type: 'stage', index: run.stage, id: STAGES[run.stage].id });
            return;
        }
        run.stage = next.stage; run.beaten = false;
        if (next.arena && next.arena !== run.arena) { enterArena(run, next.arena, events); approach(run, ARENA_SWAP + ARENA_AFTER); }
        else approach(run, MEND_AFTER);
    }
    // The heart's ring, as a lock: timed like a weak point's.
    function mendLock(run) {
        var m = run.mend, e = run.time - m.litAt;
        return { type: 'mend', ref: m, pos: [m.x, m.y, m.z], k: (T.LIT_PERFECT - e) / T.LIT_PERFECT, end: -T.WIN_AFTER / T.LIT_PERFECT,
            phase: e < T.LIT_PERFECT - T.WIN_BEFORE ? 'early' : Bosses.grade(e - T.LIT_PERFECT), off: e - T.LIT_PERFECT };
    }
    // How far through the night, 0 at dusk to 1 at dawn (for the sky).
    function progress(run) {
        if (!run.districts) return run.phase === 'clear' ? 1 : Math.min(1, (run.fight + (run.phase === 'boss' ? 0.85 * Math.min(1, run.bossTime / 45) : 0)) / run.route.length);
        var within = run.phase === 'travel' ? 0.65 * run.fill / quotaOf(run) : run.phase === 'boss' ? 0.65 + 0.35 * Math.min(1, run.bossTime / 30) : run.phase === 'clear' || run.beaten ? 1 : 0.65;
        return Math.min(1, (run.stage + within) / STAGES.length);
    }

    var api = { create: create, step: step, progress: progress, hookAt: hookAt, bounceAt: bounceAt, weaveAt: weaveAt, swingAt: swingAt, quotaOf: quotaOf, speedOf: speedOf, homingAim: homingAim, jumpTo: jumpTo, jumpToFight: jumpToFight, nights: NIGHTS, routeOf: routeOf, arenas: ARENAS, fightOf: fightOf, band: band, untilPerfect: untilPerfect, heightUnder: heightUnder, pillarHalfAt: pillarHalfAt, surfaceBelow: surfaceBelow,
        roofAt: roofAt, muzzle: muzzle, hazardHits: hazardHits, hazardAt: hazardAt, hazardCrosses: hazardCrosses, blockedAt: blockedAt, tossAt: tossAt, stages: STAGES,
        constants: { FILL: FILL, X_MAX: X_MAX, Y_MIN: Y_MIN, Y_MAX: Y_MAX, DRIFT: DRIFT, AIM_DRIFT: AIM_DRIFT, ACCEL: ACCEL, HALF_W: HALF_W, HALF_H: HALF_H, BACK: BACK, FRONT: FRONT, HP: HP, DAMAGE: DAMAGE,
            COOLDOWN: COOLDOWN, MISS_COOLDOWN: MISS_COOLDOWN, MISS_MAX: MISS_MAX, CHIMNEY: CHIMNEY, CHIMNEY_H: CHIMNEY_H, SMOKE_R: SMOKE_R, SMOKE_HAZE: SMOKE_HAZE, START_CLEAR: START_CLEAR, MEND: MEND, MEND_GONE: MEND_GONE, MEND_FAR: MEND_FAR, MEND_ARRIVE: MEND_ARRIVE, MEND_AHEAD: MEND_AHEAD, MEND_LIGHT: MEND_LIGHT, MEND_AFTER: MEND_AFTER,
            LEAD: LEAD, THROW_AT: THROW_AT, THROW_RISE: THROW_RISE, THROW_HANG: THROW_HANG, THROW_SPREAD: THROW_SPREAD, SHOWN: SHOWN, PERFECT_DZ: PERFECT_DZ, RING_SIDE: RING_SIDE, RING_GAP: RING_GAP, AHEAD: AHEAD,
            ARENA_SWAP: ARENA_SWAP, ARENA_AFTER: ARENA_AFTER, SCENERY: SCENERY, FLIGHT: FLIGHT, AIMED: AIMED, EASE1: EASE1 } };
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.SleighWorld = api;
})(typeof window !== 'undefined' ? window : this);
