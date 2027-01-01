/** node tools/sleigh/rules-check.js [--table | --bosses | --stages | --escape | --balance | --columns]: Sleigh Express rules, bosses, survival and balance. */
'use strict';
const assert = require('node:assert/strict');
const S = require('../../js/games/sleigh/world.js');
const B = require('../../js/games/sleigh/bosses.js');
const C = S.constants, T = B.constants, DT = 1 / 60;

function chimneys(run) { return run.buildings.flatMap(b => b.chimneys); }
function at(run, x, y) { return { x0: x - C.HALF_W, x1: x + C.HALF_W, y0: y - C.HALF_H, y1: y + C.HALF_H, z0: run.z - C.BACK, z1: run.z + C.FRONT }; }
// Would the sleigh, sitting at (x, y), be hit by anything it meets between `from` and
// `until` seconds from now? Everything is judged by when the sleigh reaches it, still
// scenery included, so a route is only blamed for what it meets on the way. Planning
// one wave at a time, the way a player does, not one spot safe from every volley.
function danger(run, x, y, from, until, margin, early = 0) {
    const m = margin, W = C.HALF_W, H = C.HALF_H;
    // When the sleigh overlaps something spanning [z0, z1] that moves at vz.
    const meets = (z0, z1, vz, a, b) => { const v = run.speed - vz; return (z1 - run.z + C.BACK) / v >= a && (z0 - run.z - C.FRONT) / v <= b; };
    for (const b of run.buildings) if (meets(b.z0, b.z1, 0, from, until) && S.heightUnder(b, x - W - m, x + W + m, b.z0, b.z1) > y - H - m) return true;
    for (const p of run.pillars) if (meets(p.z - p.half, p.z + p.half, 0, from, until) && Math.abs(p.x - x) < S.pillarHalfAt(p, y - H - m) + W + m) return true;
    // Soldier rows, block walls and crystal curtains cross the whole route: line up early
    // with a gap in the next one still to pass (only that one; the one after comes later).
    const isBlocking = h => h.kind === 'soldier' || h.kind === 'rail' || h.kind === 'curtain' || h.kind === 'flock' || h.lattice;
    let nextBlock = Infinity;
    for (const h of run.hazards) if (isBlocking(h) && h.z + (h.hz || 0) > run.z - C.BACK) nextBlock = Math.min(nextBlock, h.z);
    for (const h of run.hazards) {
        // The mech soldiers' wall: where each will stand in the row and when the row gets
        // here, seen from the moment it is called (they fly to their places in plain sight).
        if (h.formation) {
            const t = h.charging ? Math.max(0, (h.z - run.z) / (run.speed - h.vz)) : h.formation.arrive - run.time;
            if (t <= until + 2 && t + 0.25 >= from && Math.abs(h.formation.to[0] - x) < h.hx + W + m) return true;
            continue;
        }
        const size = h.hz || h.r || 0, blocking = isBlocking(h);
        if (blocking && Math.abs(h.z - nextBlock) > 0.5) continue;
        if (!meets(h.z - size, h.z + size + (h.trail || 0), h.vz, blocking && early ? 0 : from, until + (blocking ? early : 0))) continue;
        // Where it will be by the time it gets here, and (a swinging chain, a bouncing yarn ball) while it passes.
        const v = run.speed - h.vz, reach = Math.max(0, (h.z - run.z) / v);
        if (!h.homing) {
            const pass = h.swing ? (h.hz + C.FRONT + C.BACK) / v / 2 : h.bounce ? h.r / v : 0;
            if ((pass ? [-1, -0.5, 0, 0.5, 1] : [0]).some(k => S.hazardCrosses(h, S.hazardAt(run, h, Math.max(0, reach + k * pass)), x, y, m))) return true;
            continue;
        }
        // A `level` homing thing drifts after the sleigh across (here, after this spot)
        // until it commits, then goes straight on.
        if (h.level) {
            const t = reach, far = Math.max(0, (h.z - run.z - h.commit) / v);
            const hx = h.x + Math.max(-h.lat * far, Math.min(h.lat * far, x - h.x)) + h.vx * (t - far);
            if (Math.abs(hx - x) < h.hx + W + m + 0.5) return true;
            continue;
        }
        // A wisp still steering will come at wherever the sleigh is: keep well clear of
        // its line once it commits, and of the sleigh's own spot until then.
        const aim = S.homingAim(run, h), at = h.z - run.z > h.commit ? { x: aim[0], y: aim[1] } : S.hazardAt(run, h, reach);
        if (S.hazardCrosses(h, at, x, y, m + 1.5)) return true;
    }
    // A charge (the dragon's lunge) rushes back along the route once the warning ends;
    // judged by when it gets here, so the bot can still leave the target zone in time.
    // The lunge may steer after this spot a little until it commits. The Yule Cat's
    // pounce stops short and grabs at where the sleigh was, for a moment.
    const boss = run.boss;
    if (boss && boss.kind === 'rageCat' && (boss.charge === 'warn' || boss.charge === 'rush' || boss.charge === 'grab')) {
        const wait = boss.charge === 'warn' ? Math.max(0, boss.chargeAt - boss.time) : 0;
        const enter = boss.charge === 'grab' ? 0 : wait + (boss.dist - T.GRAB_DIST) / T.POUNCE_SPEED, leave = boss.charge === 'grab' ? boss.grabEnd - boss.time : enter + T.GRAB_TIME;
        if (enter <= until && leave >= from && Math.abs(boss.target.x - x) < T.GRAB_HALF[0] + W + m + 0.5 && Math.abs(boss.target.y - y) < T.GRAB_HALF[1] + H + m + 0.5) return true;
    } else if (boss && boss.charge && boss.charge !== 'return' && boss.charge !== 'back') {
        const dragon = boss.kind === 'dragon', k = T.RIVAL_SCALE;
        const speed = dragon ? T.LUNGE_SPEED : T.CHARGE_SPEED, half = dragon ? T.DRAGON_HALF : T.RIVAL_HALF;
        const front = dragon ? -T.DRAGON_BODY[0] : 4 * k, back = dragon ? T.DRAGON_BODY[1] : 3 * k, mid = dragon ? T.DRAGON_MID : 0;
        const tx = boss.charge === 'warn' ? boss.target.x : boss.x, ty = boss.charge === 'warn' ? boss.target.y : boss.y + mid;
        const wait = boss.charge === 'warn' ? Math.max(0, boss.chargeAt - boss.time) : 0;
        const enter = wait + (boss.dist - C.FRONT - front) / speed, leave = wait + (boss.dist + C.BACK + back) / speed;
        const steer = dragon ? T.LUNGE_TURN * Math.max(0, (boss.dist - T.LUNGE_COMMIT) / speed) : 0;
        if (enter <= until && leave >= from && Math.abs(tx - x) < half[0] + W + m + 1 + steer && Math.abs(ty - y) < half[1] + H + m + 1 + steer) return true;
    }
    // The bear's aimed blocks go at wherever the sleigh is as each leaves: keep moving.
    if (boss && boss.aim) {
        const on = boss.aim.next - boss.time + (boss.dist - 6) / T.AIMED_CLOSING;
        if (on <= until && Math.abs(run.x - x) < T.AIMED_HALF + W + m + 0.6 && Math.abs(run.y - y) < T.AIMED_HALF + H + m + 0.6) return true;
    }
    // The mech soldiers' walnuts will fly at the spots their sights are on.
    if (boss && boss.nuts) {
        const on = boss.nuts.fire - boss.time + (boss.dist - 6) / T.NUT_CLOSING;
        if (on <= until && on + 0.3 >= from && boss.nuts.spots.some(s => Math.hypot(Math.max(0, Math.abs(s.x - x) - W), Math.max(0, Math.abs(s.y - y) - H)) < T.NUT_R + m)) return true;
    }
    // Its stream of presents goes at wherever the sleigh is: keep moving off its own spot.
    if (boss && boss.volley) {
        const on = boss.volley.fire - boss.time + (boss.dist - 6) / T.PRESENT_SPEED;
        if (on <= until && Math.abs(run.x - x) < 0.55 + W + m + 0.6 && Math.abs(run.y - y) < 0.55 + H + m + 0.6) return true;
    }
    // The dragon's beam burns from `fire` to `end`, swinging after the sleigh: keep clear
    // of where it is plus how far it can swing by then.
    if (boss && boss.beam) {
        const on = boss.beam.fire - boss.time, off = boss.beam.end - boss.time;
        const swing = T.BEAM_AIM_SPEED * Math.max(0, Math.min(on, until)) + T.BEAM_BURN_SPEED * Math.max(0, Math.min(until, off) - Math.max(0, on));
        if (on <= until && off >= from && Math.abs(boss.beam.x - x) < T.BEAM_R + W + m + swing && Math.abs(boss.beam.y - y) < T.BEAM_R + H + m + swing) return true;
        // Its shafts stand still where they were fixed.
        if (on <= until && off >= from && boss.beam.shafts.some(s => Math.abs(s.x - x) < T.SHAFT_R + W + m && Math.abs(s.y - y) < T.SHAFT_R + H + m)) return true;
    }
    return false;
}
// The sleigh closes on its target exponentially (rate 4.5/s): time to get within 0.3.
function travelTime(run, x, y) { return Math.log(Math.max(Math.hypot(x - run.x, y - run.y), 0.3) / 0.3) / 4.5 + 0.05; }
// Safe at the destination for the coming wave, and along the way there.
function safeRoute(run, x, y, skill) {
    const from = Math.max(travelTime(run, x, y), skill.react);
    if (danger(run, x, y, from, from + skill.window, skill.margin, skill.early)) return false;
    // The sleigh passes a fraction f of the way after -ln(1 - f) / 4.5 s (it closes in
    // exponentially), or later while its speed is capped.
    const d = Math.hypot(x - run.x, y - run.y);
    for (const f of [0.1, 0.25, 0.45, 0.65, 0.85]) {
        const px = run.x + (x - run.x) * f, py = run.y + (y - run.y) * f, t = Math.max(-Math.log(1 - f) / 4.5, f * d / C.AIM_DRIFT);
        if (danger(run, px, py, Math.max(0, t - 0.08), t + 0.15, skill.margin * 0.5)) return false;
    }
    return true;
}
// Something is about to arrive where the sleigh already is safe: hold position. Not
// against what follows the sleigh (the beam, a stream of presents, a charge's aim).
function brace(run, skill) {
    const b = run.boss;
    if (b && (b.beam || b.volley || b.nuts || b.comets || b.charge || b.aim || b.doing)) return false;
    return !danger(run, run.x, run.y, 0, 0.5, skill.margin) && danger(run, run.x, run.y, 0, 0.5, skill.margin + 4);
}
// The run as one plan sees it: only what can reach the sleigh within the plan's horizon
// (soldier rows, rails and block walls further, being lined up with early).
function nearby(run) {
    const ahead = (z, vz, s) => z - run.z < (run.speed - vz) * s + 8;
    const blocking = h => h.kind === 'soldier' || h.kind === 'rail' || h.kind === 'flock' || h.lattice;
    return Object.assign(Object.create(run), {
        hazards: run.hazards.filter(h => h.formation || ahead(h.z - (h.hz || h.r || 0), h.vz, blocking(h) ? 5 : 2.4)),
        buildings: run.buildings.filter(b => ahead(b.z0, 0, 2.4)),
        pillars: run.pillars.filter(p => ahead(p.z - p.half, 0, 2.4)),
    });
}
// skill: margin, how far ahead it looks, how often it replans, how noisy its hands are,
// and how far off its shooting is (seconds, roughly normal). Steering is only for
// dodging: presents (and the hearts' rings) reach their target from anywhere.
function player(skill) {
    let goal = null, planAt = 0, n = skill.seed || 1, ring = null, err = 0;
    // Hands wander rather than jitter: the sleigh drifts up to shake / 2 off where the
    // player means it to be, slowly, as a stick held by a person does.
    const hand = { x: 0, y: 0, tx: 0, ty: 0, at: 0 };
    const noise = () => { n = (n * 16807) % 2147483647; return n / 2147483647 - 0.5; };
    const jitter = () => (noise() + noise() + noise()) * 2 * skill.timing;
    return run => {
        const [lo, hi] = S.band(run);
        if (!goal || run.time >= planAt) {
            planAt = run.time + skill.replan;
            const want = { x: 0, y: (lo + hi) / 2 };
            // The cheapest safe spot: try them cheapest first.
            const seen = nearby(run), hold = brace(seen, skill), spots = [];
            for (let x = -C.X_MAX + 1; x <= C.X_MAX - 1; x += 1.5) for (let y = lo + 1; y <= hi - 1; y += 1.5) {
                if (hold && Math.hypot(x - run.x, y - run.y) > 1.5) continue;
                spots.push([Math.hypot(x - want.x, y - want.y) * 0.3 + Math.hypot(x - run.x, y - run.y) * 0.7, x, y]);
            }
            spots.sort((a, b) => a[0] - b[0]);
            const found = spots.find(s => safeRoute(seen, s[1], s[2], skill));
            goal = found ? { x: found[1], y: found[2] } : goal || { x: run.x, y: run.y };
        }
        // Aim for the perfect moment of each ring, off by a little on every try.
        const lock = run.lock, key = lock ? (lock.type === 'chimney' ? lock.ref : 'w' + lock.ref.litAt) : null;
        if (key !== ring) { ring = key; err = jitter(); }
        let fire = !!skill.spam;
        if (!fire && lock && !lock.blocked && run.cooldown === 0 && run.stun === 0 && lock.k * C.LEAD <= err) { fire = true; err = jitter(); }
        if (run.time >= hand.at) { hand.at = run.time + 0.6; hand.tx = noise() * skill.shake; hand.ty = noise() * skill.shake; }
        hand.x += (hand.tx - hand.x) * Math.min(1, DT * 3); hand.y += (hand.ty - hand.y) * Math.min(1, DT * 3);
        return { aim: { x: goal.x + hand.x, y: goal.y + hand.y }, fire };
    };
}
const expert = seed => player({ margin: 0.6, window: 0.9, early: 2.5, replan: 0.05, react: 0, shake: 0, timing: 0.03, seed });
const casual = seed => player({ margin: 0.2, window: 0.5, early: 0.8, replan: 0.45, react: 0.55, shake: 2.5, timing: 0.18, seed });
// Dodges like the expert but holds the button down.
const spammer = seed => player({ margin: 0.6, window: 0.9, early: 2.5, replan: 0.05, react: 0, shake: 0, timing: 0, spam: true, seed });
// Late, shaky and short-sighted.
const sloppy = seed => player({ margin: 0.1, window: 0.4, early: 0.5, replan: 0.5, react: 0.75, shake: 3, timing: 0.2, seed });
// How hard a boss presses is measured against two fair players, so that a move easy to
// dodge but frequent does not count for more than one seldom but hard to dodge:
// calm (reacting in a third of a second, a small margin, steady hands) and hurried (a
// little slower, shakier and shorter-sighted).
const calm = seed => player({ margin: 0.25, window: 0.6, early: 1.2, replan: 0.3, react: 0.45, shake: 1, timing: 0.12, seed });
const hurried = seed => player({ margin: 0.15, window: 0.5, early: 0.8, replan: 0.4, react: 0.6, shake: 1.5, timing: 0.16, seed });
function play(seed, bot, limit) {
    const run = S.create(seed), log = [];
    while (!run.over && run.time < (limit || 900)) log.push(...S.step(run, DT, bot(run)));
    return { run, log };
}
function arrive(run, x, y) { run.x = run.tx = x; run.y = run.ty = y; }
// Step until `done()` holds, failing (rather than hanging) after `seconds` of game time.
function stepUntil(run, input, done, label, seconds = 60) {
    for (let i = 0; !done(); i++) {
        assert(i < seconds * 60 && !run.over, 'Timed out waiting: ' + label);
        S.step(run, DT, typeof input === 'function' ? input() : input);
        run.invuln = Math.max(run.invuln, run.keepSafe ? 9 : 0);
    }
}
const near = (a, b) => Math.abs(a - b) < 1e-6;
// A bird squad's moves: when each thing let go will reach the sleigh, by its move (`run`),
// an owl still waiting to swoop counted from when it dives; and that each move's first
// arrives at least its squad's `gap` (the least, nearly beaten) after the last of the one
// before, give or take the odd frame.
function timeArrivals(run, b, timed, arrivals) {
    for (const h of run.hazards) {
        if (timed.has(h) || h.run === undefined) continue;
        timed.add(h);
        const left = h.z - run.z, at = h.swoop && !h.swoop.to ? h.swoop.at + left / T.OWL_CLOSING : b.time + left / (run.speed - h.vz);
        arrivals.set(h.run, (arrivals.get(h.run) || []).concat(at));
    }
}
function oneAfterAnother(arrivals, gap, who) {
    const ids = [...arrivals.keys()].sort((p, q) => p - q), gaps = ids.slice(1).map((id, i) => Math.min(...arrivals.get(id)) - Math.max(...arrivals.get(ids[i])));
    assert(ids.length >= 10 && gaps.every(g => g >= gap[1] - 0.1), 'The moves of ' + who + ' reach the sleigh one after another, a breath between, none together (' + gaps.map(g => g.toFixed(2)).join(' ') + ')');
}
// A building near enough the route to be in the way (open ground keeps the district's
// houses SCENERY off either side).
const inWay = b => b.x1 > -C.SCENERY[0] + 6 && b.x0 < C.SCENERY[0] - 6;
// Start at the first night's great boss (after downtown's own, the mech snowman).
const toDragon = (run, bar) => S.jumpToFight(run, run.route.findIndex(f => f.name === 'dragon'), bar);
const parked = run => ({ aim: { x: 0, y: (S.band(run)[0] + S.band(run)[1]) / 2 } });
// Run a stretch of a stage (or its boss, on a given bar of its health, held at 75% then
// 35% so both halves of the fight show), parked and unhurt, calling `each(run)` every
// frame. `fight` ({ night, name, preview }): that fight of a later night's route instead.
function stretch(stage, boss, seed, seconds, each, bot, bar, fight) {
    const run = S.create(seed, fight ? fight.night : 1, { preview: !!(fight && fight.preview) });
    const at = fight ? run.route.findIndex(f => f.name === fight.name) : -1;
    if (fight) S.jumpToFight(run, at, bar); else S.jumpTo(run, stage, boss, bar);
    run.god = true;
    const drive = bot ? bot(seed) : parked;
    for (let i = 0; i < 120; i++) { S.step(run, DT, drive(run)); run.invuln = 99; }
    if (bot) run.invuln = 0;
    const t0 = run.time;
    while (run.time - t0 < seconds && run.stage === stage && (boss || run.phase === 'travel') && (!fight || run.fight === at)) {
        const ev = S.step(run, DT, drive(run));
        if (!bot) run.invuln = 99;
        run.hp = C.HP;
        if (run.boss) run.boss.hp = Math.ceil(run.boss.max * (run.time - t0 < seconds / 2 ? 0.75 : 0.35));
        each(run, ev);
    }
    return run.time - t0;
}
// Would the sleigh at this box be hit right now, by anything?
function hitNow(run, box, near) {
    const list = near || run;
    if (list.hazards.some(h => S.hazardHits(h, box))) return true;
    if (list.pillars.some(p => { const h = S.pillarHalfAt(p, box.y0); return h > 0 && box.x0 <= p.x + h && p.x - h <= box.x1 && box.z0 <= p.z + p.half && p.z - p.half <= box.z1; })) return true;
    for (const b of list.buildings) {
        if (S.heightUnder(b, box.x0, box.x1, box.z0, box.z1) > box.y0) return true;
    }
    // A charge or lunge goes at wherever the sleigh is: left out of parked profiles.
    if (run.boss && list.noCharge && run.boss.charge) return false;
    return !!(run.boss && B.hitsSleigh(run.boss, box));
}
// What lies in the sleigh's slab of the route right now (everything else cannot hit it).
function slab(run) {
    const z0 = run.z - C.BACK - 3, z1 = run.z + C.FRONT + 3;
    return { hazards: run.hazards.filter(h => h.z + (h.hz || h.r) + (h.trail || 0) >= z0 && h.z - (h.hz || h.r) <= z1),
        pillars: run.pillars.filter(p => p.z + p.half >= z0 && p.z - p.half <= z1), buildings: run.buildings.filter(b => b.z1 >= z0 && b.z0 <= z1) };
}

// ---------------- Tuning reports ----------------
// Every boss fight, the ice dragon's two bars apart: name, stage, bar, and for a later
// night's own bosses which fight it is on that night's route.
const NIGHT2 = S.nights[2].route, onNight2 = name => NIGHT2.find(f => f.name === name);
const onRoute = (name, kind, bar) => [name, onNight2(kind).stage, bar || 1, { night: 2, name: kind }];
const DRAGON = { night: 1, name: 'dragon' };
const FIGHTS = [['snowman', 0, 1], ['nutcracker', 1, 1], ['bear', 2, 1], ['rival', 3, 1], ['mech snowman', 4, 1], ['dragon 1', 4, 1, DRAGON], ['dragon 2', 4, 2, DRAGON], onRoute('phoenix 1', 'icebird'), onRoute('phoenix 2', 'icebird', 2), onRoute('gingerbread', 'gingerbread'), onRoute('bird squad', 'birds'), onRoute('yule cat', 'yuleCat'), onRoute('mech soldiers', 'mechSoldiers'), onRoute('mech birds', 'mechBirds')];
const fight = name => FIGHTS.findIndex(f => f[0] === name);
// How hard each fight presses over both halves of it, hits per minute over thirty seeds
// (fewer swing too much to tell close fights apart; --seeds=N for more while tuning,
// --only=a,b for some fights), against a given dodger.
const option = name => (process.argv.find(a => a.startsWith('--' + name + '=')) || '').split('=')[1];
const PRESSURE_SEEDS = Array.from({ length: Number(option('seeds')) || 30 }, (_, i) => i + 1), ONLY = option('only') ? option('only').split(',') : null;
// What did the hitting, per fight, for the last bossPressure run.
const hitKinds = {};
function pressureOf(stage, bar, fight, who, by) {
    let hits = 0, time = 0;
    for (const seed of PRESSURE_SEEDS) time += stretch(stage, true, seed, 40, (run, ev) => ev.filter(e => e.type === 'hit').forEach(e => { const k = e.aimed ? 'aimed ' + e.kind : e.kind; hits++; if (by) by[k] = (by[k] || 0) + 1; }), who, bar, fight);
    return hits / time * 60;
}
function bossPressure(who) {
    return FIGHTS.map(([name, stage, bar, fight]) => ONLY && !ONLY.includes(name) ? NaN : pressureOf(stage, bar, fight, who, hitKinds[name] = {}));
}
// The second night: each of its bosses, once built or made stronger for it (STRONG), hits
// a sleigh that never moves, parked at STILL_SPOTS, at least STILL_FLOOR times a minute
// over them all and SPOT_FLOOR at each one, so standing still is never the answer and no
// one corner is a haven. How hard each presses the two fair
// players (calm and hurried) together is only reported (`--night2` prints its whole
// route against both): set from play, it is too unsteady from seed to seed, and the bots
// read some attacks too unlike a person, to hold a boss to.
const STRONG = ['icebird', 'gingerbread', 'birds', 'yuleCat', 'mechSoldiers', 'mechBirds'], STILL_FLOOR = 10, SPOT_FLOOR = 8, STILL_SPOTS = [[0, 0.5], [-12, 0.25], [12, 0.75], [-6, 0.8], [8, 0.2]];
// Hits a minute at each of STILL_SPOTS (over ten seeds).
function parkedPressure(f, bar) {
    return STILL_SPOTS.map(([sx, sy]) => {
        let hits = 0, time = 0;
        for (const seed of PRESSURE_SEEDS.slice(0, 10)) {
            const spot = () => run => { const [lo, hi] = S.band(run); return { aim: { x: sx, y: lo + (hi - lo) * sy } }; };
            time += stretch(f.stage, true, seed, 40, (run, ev) => { hits += ev.filter(e => e.type === 'hit').length; }, spot, bar, { night: 2, name: f.name, preview: true });
        }
        return hits / time * 60;
    });
}
// Every bar of a boss with more than one must meet it.
function night2Standard(f) {
    const where = { night: 2, name: f.name, preview: true };
    const per = (f.first ? [1, 2] : [1]).map(bar => { const spots = parkedPressure(f, bar); return { both: pressureOf(f.stage, bar, where, calm) + pressureOf(f.stage, bar, where, hurried), still: spots.reduce((s, v) => s + v, 0) / spots.length, least: Math.min(...spots) }; });
    return { fight: f.name + (f.wip ? ' (stand-in ' + f.boss + ')' : ''), both: per.map(p => p.both.toFixed(2)).join(' / '), 'never moving': per.map(p => p.still.toFixed(1)).join(' / '), 'least spot': per.map(p => p.least.toFixed(1)).join(' / '),
        meets: per.every(p => p.still >= STILL_FLOOR && p.least >= SPOT_FLOOR) };
}
// Hits a minute for a sleigh that never moves, in each district's flight.
function stillPressure() {
    return S.stages.map((stage, i) => {
        let hits = 0, time = 0, last = -9;
        for (const seed of PRESSURE_SEEDS.slice(0, 6)) {
            last = -9;
            time += stretch(i, false, seed, 55, run => { if (run.time - last >= 1.5 && hitNow(run, at(run, run.x, run.y))) { hits++; last = run.time; } });
        }
        return hits / time * 60;
    });
}
// The same for each district's flight, before its boss.
function stagePressure(who) {
    return S.stages.map((stage, i) => {
        let hits = 0, time = 0;
        for (const seed of PRESSURE_SEEDS.slice(0, 6)) time += stretch(i, false, seed, 55, (run, ev) => { if (ev.some(e => e.type === 'hit')) hits++; }, who);
        return hits / time * 60;
    });
}
function printPressure(casualHits, sloppyHits) {
    console.log('Boss pressure, hits/min over a fight (calm / hurried dodger):');
    FIGHTS.forEach(([k], i) => console.log('  ' + k.padEnd(11) + casualHits[i].toFixed(2).padStart(5) + ' / ' + sloppyHits[i].toFixed(2)));
}
// Can a pilot always get out of the way? Every ESC_STEP, record which spots of the band
// (a 1-unit grid) would be hit, the sleigh parked meanwhile. Then, for each moment, find
// the spots from which some path stays clear for the next HORIZON seconds moving at
// HUMAN speed (well under the sleigh's top speed, for reaction time). That share of the
// band is the room to escape; near zero means wherever you are, you will be hit.
const ESC_STEP = 0.1, HORIZON = 3, HUMAN = 0.55 * C.AIM_DRIFT;
function escapeRoom(stage, boss, seed, seconds, bar, fight) {
    const nx = 2 * C.X_MAX + 1, ny = C.Y_MAX - C.Y_MIN + 1, masks = [];
    let acc = 0;
    stretch(stage, boss, seed, seconds, run => {
        acc += DT;
        if (acc < ESC_STEP - 1e-9) return;
        acc -= ESC_STEP;
        const lo = S.band(run)[0], mask = new Uint8Array(nx * ny), near = slab(run);
        for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) mask[i * ny + j] = hitNow(run, at(run, -C.X_MAX + i, lo + j), near) ? 1 : 0;
        masks.push(mask);
    }, null, bar, fight);
    const steps = Math.round(HORIZON / ESC_STEP), reach = Math.max(1, Math.round(HUMAN * ESC_STEP)), room = [];
    for (let t = 0; t + steps < masks.length; t += 2) {
        let ok = masks[t + steps].map(v => 1 - v);
        for (let k = steps - 1; k >= 0; k--) {
            const m = masks[t + k], next = new Uint8Array(nx * ny);
            for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
                const c = i * ny + j;
                if (m[c]) continue;
                for (let d = 0; d <= reach && !next[c]; d++) {
                    if (ok[c] || (i - d >= 0 && ok[c - d * ny]) || (i + d < nx && ok[c + d * ny]) || (j - d >= 0 && ok[c - d]) || (j + d < ny && ok[c + d])) next[c] = 1;
                }
            }
            ok = next;
        }
        room.push(ok.reduce((s, v) => s + v, 0) / (nx * ny));
    }
    return room;
}
const ESCAPE_SEEDS = [1, 2];
function escapeReport() {
    const cases = S.stages.flatMap((stage, i) => [[stage.id, i, false, 1], ...FIGHTS.filter(f => f[1] === i).map(f => [f[0], i, true, f[2], f[3]])]);
    return cases.map(([name, i, boss, bar, fight]) => {
        const room = ESCAPE_SEEDS.flatMap(seed => escapeRoom(i, boss, seed, boss ? 40 : 55, bar, fight));
        return { at: name, min: Math.min(...room), squeezed: room.filter(v => v < 0.03).length / room.length,
            median: room.slice().sort((a, b) => a - b)[Math.floor(room.length / 2)] };
    });
}
function printEscape(rows) {
    console.log('Room to escape (share of the band with a clear path for 3 s at human speed):');
    rows.forEach(r => console.log('  ' + r.at.padEnd(11) + 'min ' + (r.min * 100).toFixed(1).padStart(5) + '%   median ' + (r.median * 100).toFixed(0).padStart(3) + '%   under 3%: ' + (r.squeezed * 100).toFixed(1) + '% of the time'));
}
// Whole nights on six seeds (--nights=N for more while tuning): an expert, a casual
// player and one who sits still holding the button, each by how far through the night
// it got (0 at dusk, 1 at dawn).
function balanceRows() {
    const far = run => +S.progress(run).toFixed(2);
    return Array.from({ length: Number(option('nights')) || 6 }, (_, i) => i + 1).map(seed => {
        const good = play(seed, expert(seed)).run, weak = play(seed, casual(seed)).run;
        const held = play(seed, run => ({ aim: { x: 0, y: (S.band(run)[0] + S.band(run)[1]) / 2 }, fire: true })).run;
        return { seed, expert: far(good), 'stage': good.stage + 1, cleared: good.cleared, hits: good.hits, delivered: good.delivered, minutes: +(good.time / 60).toFixed(1),
            casual: far(weak), 'casual stage': weak.stage + 1, 'casual dead': weak.dead, 'casual hits': weak.hits, held: far(held), 'held stage': held.stage + 1, 'held dead': held.dead };
    });
}
if (process.argv.includes('--bosses')) {
    const c = bossPressure(calm), kinds = JSON.parse(JSON.stringify(hitKinds));
    printPressure(c, bossPressure(hurried));
    [['calm', kinds], ['hurried', hitKinds]].forEach(([who, by]) => {
        console.log('What hit the ' + who + ' dodger:');
        FIGHTS.forEach(([k]) => { if (by[k] && Object.keys(by[k]).length) console.log('  ' + k.padEnd(11) + Object.entries(by[k]).map(([w, n]) => w + ' ' + n).join(', ')); });
    });
    process.exit(0);
}
if (process.argv.includes('--night2')) {
    console.log('The second night (the calm and hurried dodgers together, hits/min, for reference; never moving at least ' + STILL_FLOOR + ' over the five spots and ' + SPOT_FLOOR + ' at each):');
    console.table(NIGHT2.map(night2Standard));
    process.exit(0);
}
if (process.argv.includes('--stages')) {
    const c = stagePressure(casual), s = stagePressure(sloppy), still = stillPressure();
    console.log('District pressure, hits/min in flight (casual / sloppy dodger / never moving):');
    S.stages.forEach((st, i) => console.log('  ' + st.id.padEnd(11) + c[i].toFixed(2).padStart(5) + ' / ' + s[i].toFixed(2) + ' / ' + still[i].toFixed(1)));
    process.exit(0);
}
if (process.argv.includes('--balance')) { console.table(balanceRows()); process.exit(0); }
// Where whole nights of the casual player end, over --nights=N (24): per district (its
// flight, then its boss), the hits taken, health lost, hearts picked up while hurt, how
// many nights fell there, and what did the hitting.
if (process.argv.includes('--falls')) {
    const rows = S.stages.map(s => ({ at: s.id, hits: 0, lost: 0, hearts: 0, falls: 0, kinds: {} })), nights = Number(option('nights')) || 24;
    for (let seed = 1; seed <= nights; seed++) {
        const run = S.create(seed), bot = casual(seed);
        while (!run.over && run.time < 900) {
            const row = rows[run.stage], boss = run.phase === 'boss';
            for (const e of S.step(run, DT, bot(run))) {
                if (e.type === 'hit') { const k = (boss ? 'boss ' : '') + e.kind; row.hits++; row.lost += e.damage || 0; row.kinds[k] = (row.kinds[k] || 0) + 1; }
                if (e.type === 'heart' && e.heal) row.hearts++;
            }
        }
        if (run.dead) rows[run.stage].falls++;
    }
    console.log('Whole nights of the casual player (' + nights + '), per night, by district:');
    rows.forEach(r => console.log('  ' + r.at.padEnd(9) + ' falls ' + String(r.falls).padStart(3) + '   hits ' + (r.hits / nights).toFixed(2) + '   health lost ' + (r.lost / nights).toFixed(0).padStart(3) + '   hearts ' + (r.hearts / nights).toFixed(2)
        + '   ' + Object.entries(r.kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ' ' + (n / nights).toFixed(2)).join(', ')));
    process.exit(0);
}
if (process.argv.includes('--escape')) { printEscape(escapeReport()); process.exit(0); }

// ---------------- Rules ----------------
assert(C.X_MAX === T.X_MAX && C.Y_MIN === T.Y_MIN && C.Y_MAX === T.Y_MAX, 'The bosses use the same flying box as the world');
// A district is flown until its bar of presents is full: each delivery fills it by its
// grade, green 1, gold 1.5, rainbow 2 (the last only as far as full), and the district
// ends as it fills, not before.
{
    const a = play(7, expert(7), 150), b = play(7, expert(7), 150);
    assert(a.run.delivered === b.run.delivered && a.run.hp === b.run.hp && a.run.z === b.run.z, 'Same seed and inputs replay identically');
    assert.deepEqual([C.FILL.window, C.FILL.perfect, C.FILL.rainbow], [1, 1.5, 2], 'Green fills 1, gold 1.5, rainbow 2');
    let fill = 0, filled = 0, early = false;
    for (const e of a.log) {
        if (e.type === 'deliver' && e.stage === 0 && !filled) { assert.equal(e.fill, Math.min(C.FILL[e.phase], S.nights[1].districts[0].quota - fill), 'A delivery fills the bar by its grade'); fill += e.fill; }
        if (e.type === 'filled' && e.stage === 0) { filled++; assert.equal(fill, S.nights[1].districts[0].quota, 'The district ends as its bar fills'); }
        if (e.type === 'boss' && !filled) early = true;
    }
    assert(filled >= 1 && !early, 'Its boss comes only once the bar is full');
    // Each district's bar and speed, and each fight's speed, come from its night's table.
    const d0 = S.nights[1].districts[0], f0 = S.nights[1].route[0], keep = [d0.quota, d0.speed, f0.speed];
    d0.quota = 6; d0.speed = 15; f0.speed = 21;
    const own = S.create(7), ownBot = expert(7);
    let ownFill = 0, filledAt = null, travelSpeed = null, fightSpeed = null;
    while (!own.over && own.time < 150 && fightSpeed === null) {
        for (const e of S.step(own, DT, ownBot(own))) {
            if (e.type === 'deliver' && e.stage === 0 && filledAt === null) ownFill += e.fill;
            if (e.type === 'filled' && e.stage === 0) filledAt = ownFill;
        }
        if (own.phase === 'travel' && own.stage === 0) travelSpeed = own.speed;
        if (own.boss && own.boss.time > 4) fightSpeed = own.speed;
        own.hp = C.HP;
    }
    d0.quota = keep[0]; d0.speed = keep[1]; f0.speed = keep[2];
    assert(filledAt === 6 && travelSpeed === 15 && fightSpeed === 21, 'A district’s bar fills at its own quota and the sleigh flies at its speed, a fight at its own (' + [filledAt, travelSpeed, fightSpeed].join(', ') + ')');

    assert(a.log.some(e => e.phase === 'rainbow') && a.log.some(e => e.phase === 'perfect'), 'Both gold and rainbow come up');
    // Parked and never throwing, the district never ends.
    const run = S.create(4);
    run.god = true;
    for (let i = 0; i < 60 * 120; i++) { S.step(run, DT, parked(run)); run.invuln = 99; }
    assert(run.phase === 'travel' && run.stage === 0 && run.fill === 0, 'Without deliveries the district goes on and on');
}
// A whole night: stages and bosses in order, hazards moving only along the route (bar
// the dragon's wisps, which only steer until they close in), and every kind turning up.
{
    const run = S.create(3), seen = new Map(), bot = expert(3), log = [];
    while (!run.over) {
        log.push(...S.step(run, DT, bot(run)));
        run.hp = C.HP;
        for (const h of run.hazards) {
            if (!seen.has(h)) seen.set(h, [h.x, h.y]);
            const s = seen.get(h);
            if (h.homing) { if (h.z - run.z <= h.commit) { if (!h.line) h.line = [h.vx, h.vy]; assert(h.line[0] === h.vx && h.line[1] === h.vy, 'A wisp flies straight once close'); } continue; }
            if (h.thrown || h.glide) continue;
            assert(s[0] === h.x && s[1] === h.y, h.kind + ' never moves across or up and down');
        }
    }
    const kinds = new Set([...seen.keys()].map(h => h.kind));
    for (const k of ['sparrow', 'starling', 'owl', 'goose', 'crow', 'plane', 'balloon', 'jet', 'blimp', 'snowball', 'soldier', 'block', 'stack', 'rail', 'icicle', 'coal', 'present', 'wisp', 'twister', 'slash']) assert(kinds.has(k), k + ' appears');
    assert(run.cleared, 'The night can be flown to dawn');
    assert.deepEqual(log.filter(e => e.type === 'stage').map(e => e.id), ['forest', 'town', 'city', 'downtown'], 'Stages come in order');
    assert.deepEqual(log.filter(e => e.type === 'boss').map(e => e.name), S.routeOf(1).map(f => f.name), 'Each stage ends with its own boss, in order (those still being built left out)');
    assert.deepEqual(S.routeOf(1).map(f => f.name), ['snowman', 'nutcracker', 'bear', 'rival', 'mechSnowman', 'dragon'], 'The first night: snowman, nutcracker, teddy, black sleigh, mech snowman, then the dragon');
    assert(log.filter(e => e.type === 'bossBar').length === 1 && log.some(e => e.type === 'beam'), 'The ice dragon goes on to its second bar and breathes its beam');
    // Each district's presents, then a heart, its boss, a heart, the next district; dawn
    // after the dragon without one. The dragon is met in its arena, by way of a whiteout.
    const flow = log.filter(e => ['filled', 'heart', 'boss', 'bossDown', 'stage', 'arena'].includes(e.type)).map(e => e.type === 'arena' ? 'arena:' + e.id : e.type).join(' ');
    const leg = 'filled heart boss bossDown', want = [0, 1, 2, 3].map(() => leg + ' heart stage').concat(leg + ' heart arena:lake boss bossDown').join(' ');
    assert.equal(flow, want, 'A heart after each district and each boss but the last, and none else');
}
// Steering: the player's stick sets a velocity the sleigh eases into, up to top speed,
// and stops at the edges of the box.
{
    const run = S.create(2);
    run.god = true;
    for (let i = 0; i < 35; i++) { S.step(run, DT, { steer: { x: 1, y: 0 } }); run.invuln = 99; }
    assert(run.vx > C.DRIFT * 0.95 && run.x > 10 && run.x < C.X_MAX, 'Holding right speeds the sleigh up to top speed');
    for (let i = 0; i < 120; i++) { S.step(run, DT, { steer: { x: 1, y: 0 } }); run.invuln = 99; }
    assert(run.x === C.X_MAX && run.vx === 0, 'It stops at the edge of the box');
    for (let i = 0; i < 60; i++) { S.step(run, DT, { steer: { x: 0, y: 0 } }); run.invuln = 99; }
    assert(Math.abs(run.vx) < 0.1, 'Letting go, it comes to rest');
}
// The band rises with the rooftops: the room between the tallest roofs and the top of
// the band stays about the same in every district, and the band keeps its height.
{
    const room = S.stages.map((stage, i) => {
        const run = S.create(11);
        S.jumpTo(run, i, false);
        for (let k = 0; k < 60 * 12; k++) { S.step(run, DT, {}); run.invuln = 9; }
        const tops = run.buildings.flatMap(b => [b.eave + b.roofH, ...b.chimneys.map(c => c.top)]).sort((p, q) => p - q);
        const [lo, hi] = S.band(run);
        assert(near(hi - lo, C.Y_MAX - C.Y_MIN) && near(lo, C.Y_MIN + stage.lift), stage.id + ': the band has risen by its lift');
        return hi - tops[Math.floor(tops.length * 0.9)];
    });
    assert(Math.max(...room) - Math.min(...room) < 4, 'Room above the rooftops stays about the same (' + room.map(r => r.toFixed(1)).join(', ') + ')');
}
// No height is a haven: parked without dodging, the sleigh is hit about as often near
// the top of the band as lower down (the floor, skimming the roofs, is the worst). What
// is aimed at the sleigh is left out of these profiles: it comes wherever the sleigh is.
function steady(run) { const near = slab(run); near.hazards = near.hazards.filter(h => !h.aimed); near.noCharge = true; return near; }
function threatProfile(stage, seeds) {
    const xs = [-18, -12, -6, 0, 6, 12, 18], levels = 6, hits = new Array(levels).fill(0), last = new Map();
    let time = 0;
    for (const seed of seeds) {
        last.clear();
        time += stretch(stage, false, seed, 58, run => {
            const [lo, hi] = S.band(run), near = steady(run);
            for (let k = 0; k < levels; k++) for (const x of xs) {
                const key = k * 100 + x;
                if (run.time - (last.has(key) ? last.get(key) : -9) < 1.5) continue;
                if (hitNow(run, at(run, x, lo + 1 + (hi - lo - 2) * k / (levels - 1)), near)) { hits[k]++; last.set(key, run.time); }
            }
        });
    }
    return hits.map(h => h / xs.length / (time / 60));
}
// No column is a haven either: parked, the sleigh is hit at the band's edges about as
// often as in the middle, in every district and under every boss that scatters things.
function columnProfile(stage, boss, seeds, bar, fight) {
    const xs = [-21.5, -14, -7, 0, 7, 14, 21.5], heights = [0.3, 0.6, 0.9], hits = new Array(xs.length).fill(0), last = new Map();
    let time = 0;
    for (const seed of seeds) {
        last.clear();
        time += stretch(stage, boss, seed, boss ? 40 : 48, run => {
            const [lo, hi] = S.band(run), near = steady(run);
            xs.forEach((x, i) => heights.forEach((f, j) => {
                const key = i * 10 + j;
                if (run.time - (last.has(key) ? last.get(key) : -9) < 1.5) return;
                if (hitNow(run, at(run, x, lo + (hi - lo) * f), near)) { hits[i]++; last.set(key, run.time); }
            }));
        }, null, bar, fight);
    }
    return hits.map(h => h / heights.length / (time / 60));
}
const COLUMN_CASES = [...S.stages.map((s, i) => [s.id, i, false]), ['snowman', 0, true], ['bear', 2, true], ['rival', 3, true], ['mech snowman', 4, true], ['dragon 1', 4, true, 1, DRAGON], ['dragon 2', 4, true, 2, DRAGON], ['phoenix', onNight2('icebird').stage, true, 1, { night: 2, name: 'icebird' }]];
function columnReport() {
    return COLUMN_CASES.map(([at, stage, boss, bar, fight]) => {
        const p = columnProfile(stage, boss, [1, 2, 3, 4, 5, 6], bar, fight), edge = (p[0] + p[p.length - 1]) / 2, inner = p.slice(1, -1).reduce((s, v) => s + v, 0) / (p.length - 2);
        return { at, p, edge, inner };
    });
}
if (process.argv.includes('--columns')) {
    console.log('Threat by column, edge to edge (hits/min parked):');
    columnReport().forEach(r => console.log('  ' + r.at.padEnd(11) + r.p.map(v => v.toFixed(1).padStart(5)).join('') + '   edges ' + (r.edge / r.inner * 100).toFixed(0) + '% of the middle'));
    process.exit(0);
}
const columns = columnReport();
columns.forEach(r => assert(r.edge > 0.7 * r.inner, r.at + ': the edges of the band are no haven (' + r.p.map(v => v.toFixed(1)).join(', ') + ' hits/min)'));
const profiles = S.stages.map((stage, i) => threatProfile(i, [1, 2, 3, 4, 5, 6]));
profiles.forEach((p, i) => {
    const upper = p.slice(1), mean = upper.reduce((s, v) => s + v, 0) / upper.length;
    assert(Math.min(...upper) > 0.55 * mean && p[p.length - 1] > 0.7 * mean, S.stages[i].id + ': no height above the roofs is much safer (' + p.map(v => v.toFixed(1)).join(', ') + ' hits/min)');
});
// Nowhere to go: at human speed there is always some way out, and hardly ever only a
// sliver of one, in every stretch and every boss fight.
const escape = escapeReport();
// On the 1-unit grid, the narrowest way out (one soldier stepping out of line, about 2.8
// across for the sleigh) is two full columns of the band, 4.4%.
escape.forEach(r => assert(r.min > 0.03 && r.squeezed < 0.02, r.at + ': always a way out at human speed (min ' + (r.min * 100).toFixed(1) + '%, squeezed ' + (r.squeezed * 100).toFixed(1) + '% of the time)'));
// Rings: a chimney picks one up only as it comes into range in view, one at a time, full
// size, and then only a rest after the last; chimneys already close never get one.
{
    const run = S.create(4), starts = [];
    run.keepSafe = true;
    let last = null, ended = 0;
    stepUntil(run, { aim: { x: -10, y: 24 } }, () => {
        if (run.lock && run.lock.ref !== last) starts.push({ k: run.lock.k, side: Math.abs(run.lock.ref.x - run.x), rest: run.time - ended });
        if (!run.lock && last) ended = run.time;
        last = run.lock ? run.lock.ref : null;
        return run.phaseTime > 40;
    }, 'forty seconds of rings', 60);
    assert(starts.length >= 6 && starts.length <= 14, 'Rings come now and then, not all the time (' + starts.length + ' in 40 s)');
    assert(starts.every(s => s.k > 0.97), 'Every ring starts full size: no chimney already close picks one up');
    assert(starts.every(s => s.side <= C.RING_SIDE), 'Rings go to chimneys in view');
    assert(starts.slice(1).every(s => s.rest >= C.RING_GAP[0] - 0.05), 'There is a rest between rings');
}
// One chimney on its own near the middle, far enough ahead to start its ring from
// scratch, with the sleigh holding well off to the side and low.
function setUp(seed, minZ = 60) {
    const run = S.create(seed);
    S.step(run, DT, {});
    const c = chimneys(run).filter(c => c.z > minZ && !c.smoke && Math.abs(c.x) < 4)[0];
    run.buildings = run.buildings.filter(bd => bd === c.building || bd.z1 < c.z - 40 || bd.z0 > c.z + 6);
    run.lock = null; run.ringAt = 0;
    run.keepSafe = true;
    const side = c.x + (c.x > 0 ? -11 : 11);
    arrive(run, side, S.band(run)[0] + 1);
    return { run, c, hold: { aim: { x: side, y: S.band(run)[0] + 1 } } };
}
// A miss leaves the ring running but reloads longer, more so for misses in a row; a hit
// delivers from anywhere, reloads quickly and resets that.
{
    const { run, c, hold } = setUp(8);
    stepUntil(run, hold, () => run.lock && run.lock.ref === c, 'the chimney’s ring');
    assert.equal(run.lock.phase, 'early');
    const ev = S.step(run, DT, Object.assign({ fire: true }, hold));
    assert(ev.some(e => e.type === 'shoot' && e.miss) && near(run.cooldown, C.MISS_COOLDOWN), 'Too early misses and reloads longer');
    stepUntil(run, hold, () => run.cooldown === 0, 'the reload');
    assert(run.lock && run.lock.ref === c && run.lock.phase === 'early', 'The ring stays after a miss');
    S.step(run, DT, Object.assign({ fire: true }, hold));
    assert(near(run.cooldown, 2 * C.MISS_COOLDOWN), 'A second miss in a row reloads longer still');
    const again = setUp(4);
    stepUntil(again.run, again.hold, () => again.run.lock && again.run.lock.ref === again.c && again.run.lock.phase === 'perfect', 'the perfect moment');
    assert(Math.abs(again.run.x - again.c.x) > 8, 'The sleigh is nowhere near the chimney');
    again.run.misses = 2;
    const hit = S.step(again.run, DT, Object.assign({ fire: true }, again.hold));
    assert(hit.some(e => e.type === 'shoot' && !e.miss) && near(again.run.cooldown, C.COOLDOWN) && again.run.misses === 0, 'A hit reloads quickly and resets the misses');
    assert(!S.step(again.run, DT, Object.assign({ fire: true }, again.hold)).some(e => e.type === 'shoot'), 'Shots have a cooldown');
    for (let i = 0; i < 30; i++) hit.push(...S.step(again.run, DT, again.hold));
    assert(hit.some(e => e.type === 'deliver' && e.perfect) && again.c.done && again.c.building.lit, 'A perfect shot delivers from anywhere and lights the house');
    let shots = 0;
    for (let i = 0; i < 60 * 10; i++) { if (S.step(again.run, DT, Object.assign({ fire: true }, again.hold)).some(e => e.type === 'shoot')) shots++; again.run.invuln = 9; }
    assert(shots >= 4, 'Presents never run out');
}
// Grades: rainbow right at the perfect moment, two to three times tighter than gold, gold
// around it, green around both; gold counts double on a boss and rainbow triple. A
// present lands right on target on gold or rainbow, a touch off on green, well off when
// early; one thrown just after a ring runs out is late, and later still at nothing.
{
    assert(T.PERFECT_T / T.RAINBOW_T >= 3, 'Rainbow is at least three times tighter than gold');
    assert.deepEqual([0, T.RAINBOW_T + 0.01, T.PERFECT_T + 0.01].map(B.grade), ['rainbow', 'perfect', 'window']);
    assert.deepEqual(['window', 'perfect', 'rainbow'].map(p => { const b = { hp: 10 }; B.hit(b, p); return 10 - b.hp; }), [1, 1.5, 2], 'A boss takes 1, 1.5 or 2 by grade');
    const land = phase => {
        const { run, c, hold } = setUp(4);
        stepUntil(run, hold, () => run.lock && run.lock.ref === c && run.lock.phase === phase, 'a ' + phase + ' moment');
        const pos = run.lock.pos.slice();
        S.step(run, DT, Object.assign({ fire: true }, hold));
        const g = run.gifts[run.gifts.length - 1];
        return Math.hypot(g.to[0] - pos[0], g.to[1] - pos[1]);
    };
    assert(land('rainbow') < 1e-9 && land('perfect') < 1e-9, 'Gold and rainbow land right on target');
    const green = land('window'), early = land('early');
    assert(green >= 0.2 && green <= 0.8, 'Green lands a touch off (' + green.toFixed(2) + ')');
    assert(early >= 2.5, 'Early lands well off (' + early.toFixed(2) + ')');
    const { run, c, hold } = setUp(4);
    stepUntil(run, hold, () => run.lock && run.lock.ref === c, 'the chimney’s ring');
    stepUntil(run, hold, () => !run.lock, 'the ring to run out');
    const ev = S.step(run, DT, Object.assign({ fire: true }, hold));
    for (let i = 0; i < 30; i++) ev.push(...S.step(run, DT, hold));
    assert(ev.some(e => e.type === 'miss' && e.reason === 'late') && !c.done, 'Just after a ring runs out, a shot is late');
    stepUntil(run, hold, () => run.cooldown === 0, 'the reload');
    for (let i = 0; i < 30; i++) S.step(run, DT, hold);
    const misses = run.misses, after = S.step(run, DT, Object.assign({ fire: true }, hold));
    assert(run.misses === misses && near(run.cooldown, C.COOLDOWN), 'A throw with no ring at all costs nothing');
    for (let i = 0; i < 30; i++) after.push(...S.step(run, DT, hold));
    assert(after.some(e => e.type === 'miss' && e.reason === 'none'), 'Later still, it is thrown at nothing');
}
// Something hard in the way stops a present: the ring shows it, a shot then is a miss and
// the ring keeps running. Of the bosses' attacks only the dragon's burning beam does.
{
    const { run, c, hold } = setUp(8);
    stepUntil(run, hold, () => run.lock && run.lock.ref === c, 'the chimney’s ring');
    const from = S.muzzle(run), zt = c.z - 8, k = (zt - from[2]) / (c.z - from[2]);
    const tower = { kind: 'tower', x: from[0] + (c.x - from[0]) * k, z: zt, half: 3, top: 80 };
    run.pillars.push(tower);
    S.step(run, DT, hold);
    assert(run.lock && run.lock.blocked, 'A tower in the way greys the ring');
    stepUntil(run, hold, () => run.lock.phase === 'perfect', 'the perfect moment');
    const ev = S.step(run, DT, Object.assign({ fire: true }, hold));
    for (let i = 0; i < 30; i++) ev.push(...S.step(run, DT, hold));
    assert(ev.some(e => e.type === 'shoot' && e.miss) && ev.some(e => e.type === 'miss' && e.reason === 'blocked') && !c.done, 'A present thrown into it is stopped');
    assert(run.misses === 1, 'and counts as a miss');
    const dragon = S.create(8);
    toDragon(dragon, 2);
    dragon.keepSafe = true;
    stepUntil(dragon, { aim: { x: 5, y: S.band(dragon)[0] + 14 } }, () => dragon.boss && dragon.boss.beam && dragon.boss.time >= dragon.boss.beam.fire + 0.05, 'the beam to fire', 60);
    const beam = dragon.boss.beam;
    assert(S.blockedAt(dragon, [beam.x + 6, beam.y, dragon.z], [beam.x - 6, beam.y, dragon.z + 30], null), 'The burning beam stops a present');
    const shaft = beam.shafts[0];
    assert(S.blockedAt(dragon, [shaft.x, shaft.y + 5, dragon.z], [shaft.x, shaft.y - 5, dragon.z + 30], null), 'So does a shaft');
    const lane = [-18, -12, -6, 0, 6, 12, 18].map(x => [x, S.band(dragon)[0] + 4]).find(([x, y]) => !S.blockedAt(dragon, [x, y, dragon.z], [x, y, dragon.z + 30], null));
    dragon.hazards.push({ kind: 'icicle', shape: 'box', x: lane[0], y: lane[1], z: dragon.z + 15, vz: 0, hx: 0.8, hy: 0.8, hz: 2.4 });
    assert(!S.blockedAt(dragon, [lane[0], lane[1], dragon.z], [lane[0], lane[1], dragon.z + 30], null), 'Its icicles do not');
}
// Snowball throwers: none in the village, a few in the forest and more later. Each tosses
// a few small snowballs straight up, scattered about it, paying no mind to the sleigh:
// they stay where they were tossed along the route and are hanging in the band when
// the sleigh gets there.
{
    const tossed = [], people = new Set();
    const throws = S.stages.map((stage, i) => {
        const run = S.create(13);
        S.jumpTo(run, i, false);
        run.keepSafe = true;
        const seen = new Set();
        let handfuls = 0;
        stepUntil(run, { aim: { x: 0, y: S.band(run)[0] + 10 } }, () => {
            run.throwers.forEach(t => people.add(t));
            const fresh = run.hazards.filter(h => h.thrown && !seen.has(h));
            if (fresh.length) handfuls++;
            fresh.forEach(h => { seen.add(h); h.z0 = h.z; h.band = S.band(run); tossed.push(h); });
            run.hazards.forEach(h => { if (h.thrown && !h.met && h.z <= run.z) { h.met = h.age; h.at = [h.y, h.z]; } });
            return run.phaseTime > 45;
        }, 'forty-five seconds of a district', 60);
        return handfuls / 45 * 60;
    });
    assert(throws[0] === 0 && throws[1] > 0 && throws.slice(2).every(n => n > throws[1]), 'Throwers: none in the village, a few in the forest, more later (' + throws.map(n => n.toFixed(0)).join(', ') + ' a minute)');
    const met = tossed.filter(h => h.met);
    assert(met.length > 50 && met.every(h => h.at[1] === h.z0), 'A tossed snowball stays where it was tossed along the route');
    assert(met.every(h => h.met > C.THROW_RISE && h.met < C.THROW_RISE + C.THROW_HANG && h.at[0] >= h.band[0] - 0.5), 'It is hanging in the band when the sleigh gets there');
    assert(tossed.every(h => Math.abs(h.apex[0] - h.from[0]) <= C.THROW_SPREAD + 1e-9 && h.r < 0.4), 'Small, and scattered about the thrower rather than aimed');
    // Who throws: on a roof, standing; at a window or up a pine, spire, tower or mast,
    // clinging on with the hand toward what it holds.
    for (const seed of [1, 2]) for (const stage of [1, 2, 3]) {
        const run = S.create(seed);
        S.jumpTo(run, stage, false);
        run.keepSafe = true;
        stepUntil(run, { aim: { x: 0, y: S.band(run)[0] + 10 } }, () => { run.throwers.forEach(t => people.add(t)); return run.phaseTime > 45; }, 'a district’s throwers', 60);
    }
    const all = [...people], posts = new Set(all.filter(t => t.post).map(t => t.post.kind));
    assert(['tree', 'spire', 'tower', 'mast'].every(k => posts.has(k)), 'Throwers turn up on pines, spires, towers and masts (' + [...posts].join(', ') + ')');
    assert(all.filter(t => t.post).every(t => t.cling && Math.sign(t.post.x - t.x) === t.hold), 'One up a post clings on with the hand toward it');
    assert(all.some(t => t.ledge) && all.filter(t => t.ledge).every(t => t.cling) && all.some(t => !t.ledge && !t.post) && all.filter(t => !t.ledge && !t.post).every(t => !t.cling), 'One at a window clings on too; one on a roof stands');
}
// A beaten boss clears the stretch the sleigh flies while the camera is out and a little
// after: no tower, mast, smoke or thrower waits there when the view comes back.
{
    const run = S.create(7), hold = { aim: { x: 0, y: 30 } };
    S.jumpTo(run, 3, true);
    run.keepSafe = true;
    stepUntil(run, hold, () => run.boss && run.boss.time > 6 && run.lock && run.lock.phase === 'perfect' && run.pillars.length > 0, 'the black sleigh over the city');
    run.boss.hp = 1;
    for (let i = 0; i < 30 && run.boss; i++) S.step(run, DT, Object.assign({ fire: i === 0 }, hold));
    const reach = run.z + run.speed * (C.SHOWN + 2);
    assert(!run.boss && !run.pillars.some(p => p.z > run.z && p.z < reach), 'No tower or mast stands in the stretch ahead');
    assert(!chimneys(run).some(c => c.smoke && c.z > run.z && c.z < reach) && !run.throwers.some(t => !t.thrown && t.z < reach), 'and no smoke or thrower waits there');
}
// Smoking chimneys: never get a ring, and their smoke, all the way up the band, clouds
// the view for a moment but never costs health.
{
    const run = S.create(12);
    run.stage = 1;
    let smoky = null;
    for (let i = 0; i < 60 * 90 && !smoky; i++) { S.step(run, DT, {}); run.invuln = 9; smoky = chimneys(run).find(c => c.smoke && c.z > run.z + 40 && Math.abs(c.x) < C.X_MAX - 1); }
    assert(smoky, 'Smoking chimneys appear from the forest on');
    run.buildings = run.buildings.filter(bd => bd === smoky.building || bd.z1 < smoky.z - 40 || bd.z0 > smoky.z + 6);
    const top = S.band(run)[1];
    arrive(run, smoky.x, top); run.invuln = 0; run.hp = C.HP;
    let ringed = false, hurt = null, smoked = 0, hazy = 0;
    for (let i = 0; i < 60 * 20 && smoky.z > run.z - 2; i++) {
        run.hazards = [];
        const ev = S.step(run, DT, { aim: { x: smoky.x, y: top } });
        if (run.lock && run.lock.ref === smoky) ringed = true;
        hurt = hurt || ev.find(e => e.type === 'hit');
        smoked += ev.filter(e => e.type === 'smoke').length;
        hazy = Math.max(hazy, run.haze);
    }
    assert(!ringed, 'A smoking chimney never gets a ring');
    assert(!hurt && run.hp === C.HP, 'Its smoke costs no health, even at the top of the band');
    assert(smoked === 1 && hazy === C.SMOKE_HAZE, 'but clouds the view as the sleigh flies in');
    for (let i = 0; i < 60 * C.SMOKE_HAZE + 5; i++) { run.hazards = []; S.step(run, DT, { aim: { x: smoky.x - 6, y: top } }); }
    assert.equal(run.haze, 0, 'for a moment after it leaves');
}
// Health, damage and death: a bar that knocks take by what did it, bigger things more,
// a typical knock a little under a third of it.
{
    const run = S.create(5);
    S.step(run, DT, {});
    run.hazards.push({ kind: 'owl', shape: 'sphere', x: run.x, y: run.y, z: run.z + 1, vz: 0, r: 1 });
    const hit = S.step(run, DT, {}).find(e => e.type === 'hit');
    assert(hit && hit.damage === C.DAMAGE.owl && run.hp === C.HP - C.DAMAGE.owl, 'A bird costs some health');
    const d = C.DAMAGE, typical = Object.values(d).reduce((s, v) => s + v, 0) / Object.keys(d).length;
    assert(d.sparrow < d.owl && d.owl < d.plane && d.plane < d.jet && Math.abs(C.HP / typical - 3.5) < 0.4, 'Bigger things hit harder, a typical knock about a third of the bar');
    assert(d.icicle <= d.owl && d.coal <= d.owl && d.dragon < d.jet, 'Later bosses hit no harder than anything else');
    run.hazards.push({ kind: 'owl', shape: 'sphere', x: run.x, y: run.y, z: run.z + 1, vz: 0, r: 1 });
    assert(!S.step(run, DT, {}).some(e => e.type === 'hit'), 'Then a moment of safety');
    for (let i = 0; i < 9 && !run.over; i++) { run.invuln = 0; run.hazards.push({ kind: 'owl', shape: 'sphere', x: run.x, y: run.y, z: run.z + 1, vz: 0, r: 1 }); S.step(run, DT, {}); }
    assert(run.over && run.dead && run.hp === 0, 'Out of health ends the night');
}
// Once a district's presents are all delivered the sky goes calm (nothing new flying, no
// more rings) and a heart waits ahead with its ring; the ground ahead turns to open
// snowfield, but the city carries on under the black sleigh. Shot on gold it gives back
// MEND.perfect. The boss comes MEND_AFTER after it is taken, or over open snow later if
// need be, once the sleigh is over it and no house is still ahead. Beaten, a boss leaves
// another heart, and left alone that waits: no next district, nothing flying. A boss
// start brings no heart.
{
    const sure = run => ({ aim: { x: 0, y: (S.band(run)[0] + S.band(run)[1]) / 2 }, fire: !!(run.lock && run.lock.phase === 'perfect' && run.cooldown === 0) });
    const leg = (stage, seed) => {
        const run = S.create(seed), log = [];
        S.jumpTo(run, stage, false);
        run.god = true;
        let calmBroken = false, rings = 0, takenAt = null, ahead = null, filled = null, arrived = false;
        for (let i = 0; i < 60 * 240 && !(run.boss && run.boss.time > 1); i++) {
            const before = new Set(run.hazards), resting = run.phase === 'rest', ev = S.step(run, DT, sure(run));
            run.invuln = 99; run.hp = 50;
            if (resting && run.hazards.some(h => !before.has(h) && !h.boss)) calmBroken = true;
            if (run.phase === 'rest' && run.lock && run.lock.type === 'chimney') rings++;
            for (const e of ev) {
                if (e.type === 'filled') { ahead = run.built; filled = { shown: run.shownUntil - run.time, sky: run.hazards.filter(h => h.z > run.z).length, far: run.mend.z - run.z > C.MEND_AHEAD + 1 }; }
                if (e.type === 'heartIn') arrived = run.time >= run.shownUntil && Math.abs(run.mend.z - run.z - C.MEND_AHEAD) < 1e-6;
                if (e.type === 'heart') { takenAt = run.time; log.push(e); }
                if (e.type === 'boss') log.push({ type: 'boss', after: run.time - takenAt, houses: run.buildings.filter(b => b.z0 > run.z && inWay(b)).length, later: run.buildings.some(b => b.z0 >= ahead && inWay(b)) });
            }
        }
        return { run, log, calmBroken, rings, filled, arrived };
    };
    for (const [stage, seed] of [[0, 3], [1, 4], [3, 5]]) {
        const { run, log, calmBroken, rings, filled, arrived } = leg(stage, seed), id = S.stages[stage].id, city = stage === 3;
        assert(log.length === 2 && log[0].type === 'heart' && log[1].type === 'boss', id + ': delivered, then a heart, then the boss');
        assert(filled && filled.shown >= C.SHOWN - 1e-6 && filled.sky === 0, id + ': delivered, it is shown like a boss beaten: nothing can hurt the sleigh meanwhile, and nothing is left flying ahead');
        assert(filled.far && arrived, id + ': its heart is summoned once the view is back, rushing in from afar');
        assert(log[0].heal && log[0].gain === C.MEND.perfect, id + ': shot on gold the heart gives back ' + C.MEND.perfect);
        assert(!calmBroken && rings === 0, id + ': calm while it waits, no rings');
        assert(city ? log[1].later : !log[1].later, id + (city ? ': the city carries on under the black sleigh' : ': open snowfield ahead once delivered'));
        assert(log[1].after >= C.MEND_AFTER - 0.05 && (city ? log[1].after < C.MEND_AFTER + 0.1 : log[1].houses === 0), id + ': the boss ' + C.MEND_AFTER + ' s after the heart at the soonest (' + log[1].after.toFixed(2) + ' s), ' + (city ? 'over the city' : 'with no house ahead'));
    }
    const run = S.create(6);
    S.jumpTo(run, 1, true);
    run.god = true;
    stepUntil(run, () => sure(run), () => { assert(!run.mend || run.bossesDown, 'No heart at a boss start'); if (run.boss && run.boss.time > 3) run.boss.hp = Math.min(run.boss.hp, 0.5); return run.bossesDown > 0; }, 'the nutcracker falling', 120);
    const t0 = run.time;
    let spawned = false;
    while (run.time - t0 < 15) { const before = new Set(run.hazards); S.step(run, DT, parked(run)); run.invuln = 99; if (run.hazards.some(h => !before.has(h))) spawned = true; }
    assert(run.mend && run.phase === 'rest' && run.stage === 1 && !spawned, 'Left alone, a beaten boss’s heart waits: no next district, nothing flying');
}
// Rings run on time at every speed: gold LEAD seconds after the ring starts.
{
    for (const stage of [0, 4]) {
        const { run, c, hold } = setUp(4, C.PERFECT_DZ + C.LEAD * S.nights[1].districts[stage].speed + 20);
        // At that district's pace, the house one of its own (others get no ring).
        run.speed = S.nights[1].districts[stage].speed; run.stage = stage; c.building.stage = S.stages[stage].id;
        stepUntil(run, hold, () => run.lock && run.lock.ref === c, 'the chimney’s ring');
        const started = run.time;
        stepUntil(run, hold, () => run.lock.phase === 'perfect', 'the perfect moment');
        assert(Math.abs(run.time - started - (C.LEAD - T.PERFECT_T)) < 0.05, 'Stage ' + (stage + 1) + ': gold comes the same time after the ring starts');
    }
}
// Debugging aids: invincibility and starting at a later stage or boss.
{
    const run = S.create(2);
    run.god = true;
    S.step(run, DT, {});
    run.hazards.push({ kind: 'owl', shape: 'sphere', x: run.x, y: run.y, z: run.z + 1, vz: 0, r: 1 });
    assert(S.step(run, DT, {}).some(e => e.type === 'hit') && run.hp === C.HP, 'Invincible: the knock, but no heart lost');
    S.jumpTo(run, 3, true);
    const ev = [];
    for (let i = 0; i < 60; i++) ev.push(...S.step(run, DT, {}));
    assert(ev.some(e => e.type === 'boss' && e.kind === 'rival') && run.stage === 3, 'Jumping to the fourth boss starts the black sleigh');
    assert(near(run.lift, S.stages[3].lift), 'The band rises to the new district');
}
// A later start (a district, or the black sleigh over the city) has nothing tall in the
// first START_CLEAR seconds of the route, so the player has a moment to take hold; the
// district's pines, spires, towers and masts come soon after.
{
    let soon = 0, runs = 0;
    for (const [stage, boss] of [[1, false], [2, false], [3, false], [4, false], [3, true]]) for (let seed = 1; seed <= 40; seed++) {
        const run = S.create(seed);
        S.step(run, DT, {});
        S.jumpTo(run, stage, boss);
        S.step(run, DT, parked(run));
        const ahead = run.pillars.map(p => (p.z - p.half - run.z) / run.speed);
        assert(ahead.every(t => t > C.START_CLEAR), S.stages[stage].id + (boss ? '’s boss' : '') + ', seed ' + seed + ': nothing tall in the first ' + C.START_CLEAR + ' s of a later start');
        runs++; if (ahead.some(t => t < C.START_CLEAR + 1.5)) soon++;
    }
    assert(soon > runs * 0.8, 'and the district’s tall things come soon after (' + soon + ' of ' + runs + ')');
}
// The black sleigh fights over the city: buildings and towers stay, but none of its
// birds or aircraft come, and no chimney gets a ring. The other bosses fight over open
// snow.
{
    const birds = ['sparrow', 'starling', 'owl', 'goose', 'crow'], aircraft = ['plane', 'jet', 'balloon', 'blimp'];
    const count = (boss) => {
        const run = S.create(7), seen = new Set();
        S.jumpTo(run, 3, boss);
        run.keepSafe = true;
        let rings = 0, planes = 0;
        stepUntil(run, { aim: { x: 0, y: 20 } }, () => {
            if (run.lock && run.lock.type === 'chimney') rings++;
            run.hazards.forEach(h => { if (!h.boss && birds.includes(h.kind)) seen.add(h); if (aircraft.includes(h.kind)) planes++; });
            return boss ? run.boss && run.boss.time > 40 : run.phaseTime > 40;
        }, 'forty seconds of the city', 60);
        return { run, birds: seen.size, rings, planes };
    };
    const during = count(true), before = count(false);
    assert(during.run.buildings.length > 10 && during.run.buildings.every(b => b.stage === 'city'), 'The city stays under the black sleigh');
    assert(during.rings === 0 && during.planes === 0, 'No rings or aircraft during the fight');
    assert(during.birds === 0 && before.birds > 0, 'No birds either, though the city has them in flight (' + before.birds + ')');
    const lake = S.create(7);
    toDragon(lake);
    for (let i = 0; i < 60 * 8; i++) { S.step(lake, DT, { aim: { x: 0, y: 24 } }); lake.invuln = 9; }
    assert(lake.arena === 'lake' && lake.boss.kind === 'dragon' && lake.buildings.length === 0 && lake.pillars.length === 0 && lake.decor.every(d => Math.abs(d.x) >= 48), 'The ice dragon fights on its frozen lake, pines only on the far shores');
    for (const stage of [0, 2, 4]) {
        const open = S.create(7, 1, { preview: true });
        S.jumpTo(open, stage, true);
        for (let i = 0; i < 60 * 8; i++) { S.step(open, DT, { aim: { x: 0, y: 24 } }); open.invuln = 9; }
        assert(!open.arena && open.buildings.length > 0 && !open.buildings.some(inWay) && open.buildings.every(b => b.chimneys.every(c => !c.smoke)) && open.pillars.every(p => Math.abs(p.x) >= C.SCENERY[0]) && !open.throwers.length,
            S.stages[stage].id + ': its boss fights over open ground, the district’s houses (no smoke, no one on them) set back either side');
    }
}
// The bear's aimed blocks fly at where the sleigh was when it threw.
{
    const run = S.create(6);
    S.jumpTo(run, 2, true);
    run.keepSafe = true;
    let throws = 0, aimed = 0;
    for (let i = 0; i < 60 * 60 && throws < 4; i++) {
        const x = Math.sin(i / 50) * 9, y = S.band(run)[0] + 8 + Math.cos(i / 70) * 6;
        const before = new Set(run.hazards);
        S.step(run, DT, { aim: { x, y } }); run.invuln = 9;
        for (const h of run.hazards) if (!before.has(h) && h.kind === 'block' && h.aimed) {
            throws++;
            if (Math.abs(h.x - run.x) < 0.01 && Math.abs(h.y - run.y) < 0.01) aimed++;
        }
    }
    assert(throws >= 4 && aimed === throws, 'Aimed blocks fly straight at where the sleigh is as they are thrown');
}
// The block wall (thrown only by a bear given walls; the first night's does not): separate
// blocks with gaps too narrow to fly through (but there to see through), and three
// openings the sleigh fits, none touching another.
{
    const run = S.create(6);
    S.jumpTo(run, 2, true);
    run.keepSafe = true;
    for (let wall = 0; wall < 3; wall++) {
        let blocks = [];
        stepUntil(run, { aim: { x: 0, y: 16 } }, () => {
            if (run.boss) run.boss.walls = true;
            return (blocks = run.hazards.filter(h => h.lattice && h.z > run.z + 30)).length > 0;
        }, 'the block wall', 120);
        const id = blocks[0].lattice, [lo, hi] = S.band(run), step = 0.25, free = new Map();
        blocks = run.hazards.filter(h => h.lattice === id).map(h => Object.assign({}, h, { z: run.z + 1 }));
        for (let x = -C.X_MAX; x <= C.X_MAX + 1e-9; x += step) for (let y = lo; y <= hi + 1e-9; y += step) {
            if (!blocks.some(h => S.hazardHits(h, at(run, x, y)))) free.set(Math.round(x / step) + ',' + Math.round(y / step), true);
        }
        // Count the separate ways through (4-connected spots the sleigh fits).
        let ways = 0;
        const left = new Set(free.keys());
        while (left.size) {
            ways++;
            const queue = [left.values().next().value];
            left.delete(queue[0]);
            while (queue.length) {
                const [i, j] = queue.pop().split(',').map(Number);
                for (const k of [(i + 1) + ',' + j, (i - 1) + ',' + j, i + ',' + (j + 1), i + ',' + (j - 1)]) if (left.has(k)) { left.delete(k); queue.push(k); }
            }
        }
        assert.equal(ways, T.OPENINGS, 'The block wall leaves one separate way through per opening');
        const spots = [...free.keys()].map(k => k.split(',').map(n => Number(n) * step));
        assert(spots.every(([x, y]) => Math.abs(x) < C.X_MAX - 4 && y > lo + 2 && y < hi - 2), 'No opening sits at the edge of the band');
        stepUntil(run, { aim: { x: 0, y: 16 } }, () => !run.hazards.some(h => h.lattice === id), 'the wall to pass', 30);
    }
    const slit = T.LATTICE_X - 2 * T.LATTICE_HALF;
    assert(slit > 0.2 && slit < 2 * C.HALF_W, 'Its blocks stand apart, so the way ahead shows through, but too close for even the sleigh');
}
// The wall hides much of the view and pins the way through, so it comes alone: what the
// bear threw before is past the sleigh WALL_CALM before the wall gets there, and nothing
// after reaches it within WALL_CALM of the wall passing.
{
    let walls = 0, before = Infinity, after = Infinity;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
        const run = S.create(seed), arrive = new Map(), pass = new Map();
        S.jumpTo(run, 2, true);
        run.keepSafe = true;
        stepUntil(run, () => ({ aim: { x: Math.sin(run.time * 0.7) * 10, y: S.band(run)[0] + 11 } }), () => {
            if (run.boss) { run.boss.hp = Math.ceil(run.boss.max * (run.boss.time < 50 ? 0.75 : 0.35)); run.boss.walls = true; }
            for (const h of run.hazards) {
                if (!h.boss) continue;
                const reach = h.hz || h.r || 0;
                if (!arrive.has(h) && h.z - reach <= run.z + C.FRONT) arrive.set(h, run.time);
                if (!pass.has(h) && h.z + reach < run.z - C.BACK) pass.set(h, run.time);
            }
            return run.boss && run.boss.time > 100;
        }, 'a hundred seconds of the bear', 120);
        const wallsBy = new Map();
        for (const [h, t] of arrive) if (h.lattice) {
            const w = wallsBy.get(h.lattice) || { at: Infinity, gone: 0 };
            w.at = Math.min(w.at, t); w.gone = Math.max(w.gone, pass.get(h) || t);
            wallsBy.set(h.lattice, w);
        }
        for (const w of wallsBy.values()) {
            walls++;
            for (const [h, t] of arrive) {
                if (h.lattice) continue;
                if (t < w.at) before = Math.min(before, w.at - (pass.get(h) || t)); else after = Math.min(after, t - w.gone);
            }
        }
    }
    assert(walls >= 20 && before >= T.WALL_CALM - 0.05 && after >= T.WALL_CALM, 'The block wall comes alone (' + walls + ' walls; nothing within ' + before.toFixed(2) + ' s before it or ' + after.toFixed(2) + ' s after)');
}
// Bosses: the lit weak point can be shot from anywhere, its ring runs on time, a miss
// leaves it lit, a hit closes it, perfect counts double, and every boss can be beaten.
{
    const run = S.create(9);
    S.jumpTo(run, 0, true);
    run.keepSafe = true;
    stepUntil(run, {}, () => run.phase === 'boss', 'the snowman to come');
    const boss = run.boss, hold = { aim: { x: -C.X_MAX, y: S.band(run)[0] } };
    stepUntil(run, hold, () => run.lock && run.lock.k > 0.97, 'a weak point to light');
    assert.equal(run.lock.type, 'weak', 'A lit weak point is shot from anywhere');
    const lit = boss.lit;
    S.step(run, DT, Object.assign({ fire: true }, hold));
    assert(boss.lit === lit && run.lock && run.lock.index === lit, 'A miss leaves it lit');
    stepUntil(run, hold, () => !run.lock || (run.lock.phase === 'perfect' && run.cooldown === 0), 'the weak point’s perfect moment');
    assert(run.lock, 'It stays lit until its perfect moment');
    const hp = boss.hp;
    const ev = S.step(run, DT, Object.assign({ fire: true }, hold));
    assert.equal(boss.lit, -1, 'A hit closes the weak point');
    for (let i = 0; i < 30; i++) { ev.push(...S.step(run, DT, {})); run.invuln = 9; }
    assert(ev.some(e => e.type === 'bossHit' && e.perfect) && boss.hp === hp - 1.5, 'A gold hit counts half again');
}
// The first night's teddy never throws the block wall. Its towers and rails stand on a
// grid of whole blocks whose outermost columns and rows sit astride the band's edges:
// towers whole blocks tall, rails whole blocks long, two rails a row apart or more.
{
    const run = S.create(4);
    S.jumpTo(run, 2, true);
    run.keepSafe = true;
    let wall = false;
    const towers = new Set(), rails = new Set(), block = 2 * T.RAIL_HALF, whole = v => Math.abs(v / block - Math.round(v / block)) < 1e-6;
    stepUntil(run, () => ({ aim: { x: Math.sin(run.time * 0.7) * 10, y: S.band(run)[0] + 11 } }), () => {
        if (run.boss) run.boss.hp = Math.max(run.boss.hp, 2);
        wall = wall || run.hazards.some(h => h.lattice);
        run.hazards.forEach(h => { if (h.kind === 'stack') towers.add(h); if (h.kind === 'rail' && !rails.has(h)) { h.band = S.band(run); rails.add(h); } });
        return run.boss && run.boss.time > 100;
    }, 'a hundred seconds of the bear', 120);
    assert(!wall, 'The first night’s teddy throws no block wall');
    const xs = [...towers].map(h => h.x), ys = [...rails].map(h => h.y - h.band[0]);
    assert(towers.size >= 8 && xs.every(x => whole(x + C.X_MAX)) && [...towers].every(h => whole(2 * h.hy) && h.hx === T.RAIL_HALF) && xs.some(x => Math.abs(x) === C.X_MAX),
        'Towers stand on the grid’s columns (outermost ones astride the band’s edges), whole blocks tall');
    assert(rails.size >= 4 && ys.every(whole) && [...rails].every(h => whole(2 * h.hx) && h.hx > C.X_MAX + block && h.y >= h.band[0] - 1e-9 && h.y <= h.band[1] + 1e-9)
        && ys.some(y => Math.abs(y) < 1e-6 || Math.abs(y - (C.Y_MAX - C.Y_MIN)) < 1e-6), 'Rails lie along the grid’s rows (outermost ones astride the band’s edges), whole blocks long');
}
// The mech snowman (after downtown) hovers MECH_HOVER under the band, so its body stands
// across the band at any height. Its grid barrage: two waves (three once hurt) on a
// checkerboard of its own each barrage (squares of any size in GRID_CELL, shifted
// anywhere) covering the band whole and past it, its balls GRID_FILL of the squares,
// with room at an empty point, each wave on the points the last left empty and
// GRID_CLEAR clear of it as they reach the sleigh however thick; its sweep: a column up the
// whole band sliding across, either way, too close to slip between, at SWEEP_SPEED as it
// closes in to end up where it was aimed, anywhere across; once hurt, another from the
// other side SWEEP_AGAIN after it, never at the same moment.
{
    const run = S.create(9);
    S.jumpTo(run, 4, true);
    run.keepSafe = true;
    const waves = [], columns = new Map();
    let hovering = true;
    stepUntil(run, () => ({ aim: { x: Math.sin(run.time) * 10, y: S.band(run)[0] + 11 } }), () => {
        const b = run.boss;
        if (!b) return false;
        const [lo] = S.band(run), hurt = b.hp <= b.max / 2;
        if (Math.abs(b.y - (lo - T.MECH_HOVER)) > 0.81) hovering = false;
        b.hp = Math.min(b.hp, b.max * (b.time >= 40 ? 0.4 : 0.8));
        for (const h of run.hazards) {
            if (h.kind !== 'ironball' || h.seen) continue;
            const t = (h.z - run.z) / (run.speed - h.vz);
            h.seen = true;
            if (h.cell) { const w = waves.find(v => v.id === h.wave); if (w) w.balls.push(h); else waves.push({ id: h.wave, t: run.time, balls: [h], hurt, band: S.band(run) }); }
            if (h.column != null) { const c = columns.get(h.column) || { balls: [], t: run.time, hurt, band: S.band(run), lands: h.axis === 'x' ? h.x + h.vx * t : h.y + h.vy * t, h }; c.balls.push(h); columns.set(h.column, c); }
        }
        return b.time > 80;
    }, 'eighty seconds of the mech snowman', 100);
    assert(run.boss.kind === 'mechSnowman' && hovering && T.MECH_HOVER > 0 && 6 + 4.6 * 2 + 3.3 * 2 > T.MECH_HOVER + 4, 'It hovers with its body across the band, at downtown’s height');
    // Each wave: its squares from where its points fall (any filled point and the next one
    // along a row are two squares apart).
    const sizes = waves.map(w => {
        const row = w.balls.filter(h => h.cell[1] === w.balls[0].cell[1]).sort((p, q) => p.x - q.x), col = w.balls.filter(h => h.cell[0] === w.balls[0].cell[0]).sort((p, q) => p.y - q.y);
        return [(row[1].x - row[0].x) / 2, (col[1].y - col[0].y) / 2];
    });
    assert(waves.length >= 6 && waves.every((w, k) => {
        const [cw, ch] = sizes[k], xs = w.balls.map(h => h.x), ys = w.balls.map(h => h.y);
        return new Set(w.balls.map(h => (h.cell[0] + h.cell[1]) % 2)).size === 1 && cw >= T.GRID_CELL[0] - 1e-6 && cw <= T.GRID_CELL[1] + 1e-6 && Math.abs(ch - cw) < 1e-6
            && w.balls.every(h => near(h.r, T.GRID_FILL * cw)) && Math.min(...xs) <= -C.X_MAX && Math.max(...xs) >= C.X_MAX && Math.min(...ys) <= w.band[0] && Math.max(...ys) >= w.band[1];
    }), 'Each wave on every other point of a checkerboard of true squares of its own, covering the band whole (' + waves.length + ' waves)');
    assert(new Set(sizes.map(s => s[0].toFixed(1))).size >= 4 && new Set(waves.map(w => (w.balls[0].x % sizes[waves.indexOf(w)][0]).toFixed(1))).size >= 4, 'of any size and shifted anywhere');
    assert((1 - T.GRID_FILL) * T.GRID_CELL[0] > C.HALF_W + 2, 'with room at an empty point');
    const volleys = [];
    waves.forEach((w, i) => {
        const prev = waves[i - 1], gap = prev && T.GRID_CLEAR + (prev.balls[0].r + w.balls[0].r) / T.GRID_CLOSING;
        if (prev && Math.abs(w.t - prev.t - gap) < 0.03) {
            const same = near(sizes[i][0], sizes[i - 1][0]) && near(sizes[i][1], sizes[i - 1][1]) && near(w.balls[0].r, prev.balls[0].r);
            const parity = h => (h.cell[0] + h.cell[1]) % 2, grid = new Set(prev.balls.map(h => h.x.toFixed(3))), shifted = w.balls.every(h => !prev.balls.some(p => near(p.x, h.x) && near(p.y, h.y)));
            assert(same && parity(w.balls[0]) !== parity(prev.balls[0]) && shifted && w.balls.some(h => grid.has(h.x.toFixed(3))), 'Each wave of a barrage on the same checkerboard, on the points the last left empty');
            volleys[volleys.length - 1].push(w);
        } else volleys.push([w]);
    });
    assert(volleys.slice(0, -1).every(v => v.length === (v[0].hurt ? 3 : 2)) && volleys.some(v => v[0].hurt),
        'Two waves at a time, three once hurt, each GRID_CLEAR clear of the last however thick (' + volleys.map(v => v.length).join(' ') + ', the last perhaps cut short)');
    assert(new Set(volleys.map(v => sizes[waves.indexOf(v[0])][0].toFixed(2))).size >= 3, 'a checkerboard of its own each barrage');
    const lines = [...columns.values()], byTime = new Map();
    lines.forEach(c => byTime.set(c.t.toFixed(4), [...(byTime.get(c.t.toFixed(4)) || []), c]));
    assert(lines.length >= 4 && lines.every(c => {
        const across = c.h.axis === 'x', along = c.balls.map(h => across ? h.y : h.x).sort((p, q) => p - q), [a, z] = across ? c.band : [-C.X_MAX, C.X_MAX];
        return along[0] <= a && along[along.length - 1] >= z - T.SWEEP_STEP + T.SWEEP_R && Math.abs(across ? c.h.vx : c.h.vy) === T.SWEEP_SPEED && (across ? c.h.vy : c.h.vx) === 0;
    }) && lines.every(c => c.h.axis === 'x') && T.SWEEP_STEP - 2 * T.SWEEP_R < 2 * C.HALF_W, 'Its sweeps: a column up the whole band sliding across, too close to slip between');
    assert(lines.every(c => Math.abs(c.lands - c.h.end) < 0.3 && (c.h.axis === 'x' ? Math.abs(c.h.end) <= C.X_MAX : c.h.end >= c.band[0] && c.h.end <= c.band[1])), 'ending up where they were aimed, anywhere in the band');
    const sets = [...byTime.values()], pairs = lines.filter((c, i) => c.hurt && lines[i + 1] && Math.abs(lines[i + 1].t - c.t - T.SWEEP_AGAIN) < 0.05);
    assert(sets.every(g => g.length === 1) && new Set(lines.map(c => Math.sign(c.h.vx))).size === 2 && pairs.length >= 1
        && pairs.every(c => Math.sign(lines[lines.indexOf(c) + 1].h.vx) === -Math.sign(c.h.vx)), 'One column at a time, either way; once hurt, another from the other side just after (' + pairs.length + ')');
    const bot = expert(9);
    stepUntil(run, () => bot(run), () => { run.hp = C.HP; return !run.boss || run.boss.kind !== 'mechSnowman'; }, 'the mech snowman falling', 120);
}
// The nutcracker: two openings a row, landing all across the band, but while a row is
// still on its way, the next row's first gap is within reach of its first in the time
// between them.
{
    const run = S.create(3);
    S.jumpTo(run, 1, true);
    run.keepSafe = true;
    const rows = [], openings = [];
    stepUntil(run, () => ({ aim: { x: Math.sin(run.time) * 12, y: 16 } }), () => {
        if (run.boss && run.boss.row && rows[rows.length - 1] !== run.boss.row) {
            const row = run.boss.row, line = run.hazards.filter(h => h.kind === 'soldier' && Math.abs(h.z - (run.boss.z - 6)) < 0.5).sort((p, q) => p.x - q.x);
            const open = line.slice(1).map((h, i) => (h.x - h.hx) - (line[i].x + line[i].hx)).filter(w => w > 2 * C.HALF_W);
            assert(open.length === 2, 'Each row leaves two openings the sleigh fits (' + open.map(w => w.toFixed(1)).join(', ') + ')');
            openings.push(...open);
            rows.push(row);
        }
        return rows.length >= 12;
    }, 'twelve rows', 90);
    assert(openings.every(w => w >= T.OPENING[0] - 1e-9 && w <= T.OPENING[1] + 1e-9) && Math.max(...openings) - Math.min(...openings) > 0.5,
        'Each opening is ' + T.OPENING.join('–') + ' across, of varying width (' + openings.map(w => w.toFixed(1)).join(', ') + ')');
    for (let i = 1; i < rows.length; i++) {
        const gapTime = rows[i].at - rows[i - 1].at;
        assert(Math.abs(rows[i].gaps[0] - rows[i - 1].gaps[0]) <= Math.min(16, Math.max(4, T.SIDESTEP * (gapTime - 0.7))) + 1e-9, 'Back-to-back rows keep their gaps within reach');
    }
    const gaps = rows.map(r => r.gaps[0]), jumps = rows.slice(1).map((r, i) => Math.abs(r.gaps[0] - rows[i].gaps[0])), spacing = rows.slice(1).map((r, i) => r.at - rows[i].at);
    assert(Math.max(...gaps) - Math.min(...gaps) > 16 && Math.max(...jumps) > 8, 'Gaps range across the band and jump well apart');
    assert(Math.max(...spacing) - Math.min(...spacing) > 0.8, 'Rows come at uneven intervals');
    assert(T.SOLDIER_STEP - 2 * 1.3 < 2 * C.HALF_W, 'Soldiers stand too close for the sleigh to slip between');
}
// A beaten boss takes everything it threw down with it.
{
    const run = S.create(5), hold = { aim: { x: 0, y: 16 } };
    S.jumpTo(run, 1, true);
    run.keepSafe = true;
    stepUntil(run, hold, () => run.hazards.some(h => h.kind === 'soldier') && run.lock && run.lock.phase === 'perfect', 'soldiers marching and a gold ring');
    run.boss.hp = 1;
    const ev = [];
    for (let i = 0; i < 30; i++) ev.push(...S.step(run, DT, Object.assign({ fire: i === 0 }, hold)));
    const down = ev.find(e => e.type === 'bossDown');
    assert(down && down.debris.length > 0 && !run.hazards.some(h => h.boss || h.kind === 'soldier'), 'The soldiers still marching fall with their captain');
    // While the camera looks back at Santa, nothing can hurt the sleigh; then it can.
    run.keepSafe = false; run.invuln = 0;
    const owl = () => run.hazards.push({ kind: 'owl', shape: 'sphere', x: run.x, y: run.y, z: run.z + 1, vz: 0, r: 1 });
    owl();
    assert(!S.step(run, DT, hold).some(e => e.type === 'hit'), 'Nothing hurts the sleigh just after a boss falls');
    while (run.time < run.shownUntil) S.step(run, DT, hold);
    run.hazards = []; owl();
    assert(S.step(run, DT, hold).some(e => e.type === 'hit'), 'until the view is back');
}
// The ice dragon's beam: aimed at the sleigh, harmless until it fires, then burning along
// its line as it swings after the sleigh, slower than the sleigh can fly. Its thinner
// shafts stand where they were fixed at the warning, clear of the sleigh, and never move.
{
    const run = S.create(8);
    toDragon(run, 2);
    run.keepSafe = true;
    const [lo] = S.band(run);
    stepUntil(run, { aim: { x: 5, y: lo + 14 } }, () => run.boss && run.boss.beam, 'the beam', 60);
    const beam = run.boss.beam, fixed = JSON.stringify(beam.shafts);
    assert(Math.abs(beam.x - run.x) < 0.5 && Math.abs(beam.y - run.y) < 0.5, 'The beam is aimed at the sleigh');
    assert(Math.abs(beam.fire - run.boss.time - T.BEAM_AIM) < 0.02 && T.BEAM_AIM >= 1.8, 'It takes aim for a good while first');
    assert(beam.shafts.length === T.SHAFTS && beam.shafts.every(s => Math.hypot(s.x - run.x, s.y - run.y) >= 5) && T.SHAFT_R < T.BEAM_R, 'Its shafts, thinner, are fixed clear of the sleigh');
    assert(!B.hitsSleigh(run.boss, at(run, beam.x, beam.y)) && !beam.shafts.some(s => B.hitsSleigh(run.boss, at(run, s.x, s.y))), 'Harmless while it takes aim');
    stepUntil(run, { aim: { x: 5, y: lo + 14 } }, () => run.boss.time >= beam.fire + 0.05, 'the beam to fire');
    const aside = [[5, 0], [-5, 0], [0, 5], [0, -5]].find(([dx, dy]) => !beam.shafts.some(s => Math.abs(s.x - beam.x - dx) < T.SHAFT_R + 1 && Math.abs(s.y - beam.y - dy) < T.SHAFT_R + 1));
    assert(B.hitsSleigh(run.boss, at(run, beam.x, beam.y)) && !B.hitsSleigh(run.boss, at(run, beam.x + aside[0], beam.y + aside[1])), 'Then it burns along its line, and only there');
    assert(beam.shafts.every(s => B.hitsSleigh(run.boss, at(run, s.x, s.y))), 'and its shafts where they stand');
    const x0 = beam.x, t0 = run.boss.time;
    stepUntil(run, { aim: { x: -15, y: lo + 14 } }, () => run.boss.time >= t0 + 1, 'a second of burning');
    assert(beam.x < x0 - 1 && x0 - beam.x <= T.BEAM_BURN_SPEED * 1.02 + 1e-6, 'It swings after the sleigh at its own pace');
    assert(Math.abs(run.x - beam.x) > T.BEAM_R + 1, 'and the sleigh can outfly it');
    assert.equal(JSON.stringify(beam.shafts), fixed, 'The shafts never move');
}
// The ice dragon has two bars of health: the first running out takes what it threw down
// with it and brings on a full second after a rest; only the second's end beats it.
{
    const run = S.create(12), hold = { aim: { x: 0, y: 30 } };
    toDragon(run);
    run.keepSafe = true;
    stepUntil(run, hold, () => run.boss && run.boss.time > 4 && run.lock && run.lock.phase === 'perfect' && run.hazards.some(h => h.boss), 'the dragon’s first bar under way');
    const boss = run.boss;
    assert(boss.bar === 1 && boss.bars === 2, 'It starts on the first of two bars');
    boss.hp = 1;
    const ev = [];
    for (let i = 0; i < 30; i++) ev.push(...S.step(run, DT, Object.assign({ fire: i === 0 }, hold)));
    assert(ev.some(e => e.type === 'bossBar') && !ev.some(e => e.type === 'bossDown') && run.boss === boss && boss.bar === 2 && boss.hp === boss.max && boss.max > 1, 'Its first bar running out brings on a full second');
    assert(!run.hazards.some(h => h.boss), 'taking what it threw down with it, and resting a moment');
    stepUntil(run, hold, () => run.hazards.some(h => h.boss), 'its second bar’s attacks', 10);
    assert(boss.time - boss.nextLightAt > -0.1 && run.hazards.every(h => h.kind !== 'twister'), 'then fighting the second way');
}
// Its wing slashes, on both bars: each a blade flashed from a wing that flies down the
// route, in sight all the way, along a line around where the sleigh was as it left
// rather than through it (never along the way it was flying), so long its ends are
// never in sight, hurting only along that line; one at a time rather than in volleys,
// more often in the first bar's calm spells than on the second bar. On the first bar
// slashes and twisters never share the way: none is thrown while the other is on its
// way.
{
    const flashes = bar => {
        const run = S.create(5), seen = new Set(), flashed = [], spans = [];
        toDragon(run, bar);
        run.keepSafe = true;
        stepUntil(run, () => ({ aim: { x: Math.sin(run.time * 1.7) * 12, y: S.band(run)[0] + 11 + Math.cos(run.time * 1.7) * 7 } }), () => {
            if (run.boss) run.boss.hp = Math.ceil(run.boss.max * (run.boss.time < 30 ? 0.75 : 0.35));
            run.hazards.forEach(h => {
                if ((h.kind === 'slash' || h.kind === 'twister') && !seen.has(h)) { seen.add(h); spans.push({ h, from: run.time, to: Infinity }); }
                if (h.kind === 'slash' && !flashed.some(f => f.h === h)) flashed.push({ h, x: run.x, y: run.y, band: S.band(run), ahead: h.z - run.z, vx: run.vx, vy: run.vy, t: run.boss.time, flashAt: run.boss.flashAt });
            });
            spans.forEach(s => { if (s.to === Infinity && s.h.z + (s.h.hz || 0) < run.z - 1) s.to = run.time; });
            return run.boss && run.boss.time > 90;
        }, 'a minute and a half of the dragon', 110);
        return { run, flashed, spans };
    };
    const first = flashes(1), second = flashes(2), all = [...first.flashed, ...second.flashed], run = first.run;
    assert(all.every(f => f.flashAt === f.t && f.ahead > 30 && f.h.vz === run.speed - T.SLASH_CLOSING), 'Each slash leaves the dragon, flashed from a wing, flying straight down the route');
    // Not aimed but around the sleigh: each passes anywhere up to SLASH_NEAR from where it
    // was, evenly, so only now and then right through it.
    const miss = all.map(f => Math.abs((Math.max(-C.X_MAX, Math.min(C.X_MAX, f.x)) - f.h.x) * f.h.ay - (Math.max(f.band[0], Math.min(f.band[1], f.y)) - f.h.y) * f.h.ax));
    const wide = miss.filter(v => v > T.SLASH_NEAR / 2).length / miss.length, through = miss.filter(v => v < T.SLASH_W + C.HALF_W).length / miss.length;
    assert(all.length >= 60 && miss.every(v => v <= T.SLASH_NEAR + 1e-9) && wide > 0.35 && wide < 0.65 && through > 0.03 && through < 0.3, 'Around where the sleigh was, evenly, not at it (' + (wide * 100).toFixed(0) + '% beyond half way out, ' + (through * 100).toFixed(0) + '% right through it)');
    assert(all.every(f => Math.hypot(f.vx, f.vy) <= 2 || Math.abs(Math.sin(Math.atan2(f.h.ay, f.h.ax) - Math.atan2(f.vy, f.vx))) > 0.5), 'never along the way the sleigh was flying');
    // Its ends are beyond the edges of even a wide view (about 1.25 times as wide as it is
    // deep) as it leaves, wherever the sleigh has gone since.
    assert(all.every(f => T.SLASH_LEN > f.ahead * 1.3 + 2 * C.X_MAX + T.SLASH_NEAR), 'so long its ends stay out of sight');
    const gaps = r => r.flashed.slice(1).map((f, i) => f.t - r.flashed[i].t), mean = a => a.reduce((s, v) => s + v, 0) / a.length;
    const calmGaps = gaps(first).filter(g => g < 2.5), secondGaps = gaps(second).filter(g => g < 3);
    assert(calmGaps.length >= 10 && secondGaps.length >= 15 && mean(calmGaps) < mean(secondGaps), 'More often in the first bar’s calm spells than on the second bar (' + mean(calmGaps).toFixed(2) + ' s apart against ' + mean(secondGaps).toFixed(2) + ' s)');
    assert([first, second].every(r => Math.min(...gaps(r)) > 0.35), 'One at a time, never in a volley');
    const slashes = first.spans.filter(s => s.h.kind === 'slash'), twisters = first.spans.filter(s => s.h.kind === 'twister');
    assert(twisters.length >= 3 && slashes.every(s => twisters.every(t => s.to <= t.from || t.to <= s.from)), 'Slashes and twisters never share the way');
    const { h } = all[0], box = (x, y) => ({ x0: x - C.HALF_W, x1: x + C.HALF_W, y0: y - C.HALF_H, y1: y + C.HALF_H, z0: h.z - 0.2, z1: h.z + 0.2 });
    assert(S.hazardHits(h, box(h.x + h.ax * 30, h.y + h.ay * 30)) && !S.hazardHits(h, box(h.x - h.ay * 1.2, h.y + h.ax * 1.2)), 'A slash hurts along its line and nowhere else');
    // Its cut lingers SLASH_LINGER where the blade passed, then is gone.
    const behind = dz => ({ x0: h.x - C.HALF_W, x1: h.x + C.HALF_W, y0: h.y - C.HALF_H, y1: h.y + C.HALF_H, z0: h.z + dz - C.BACK, z1: h.z + dz + C.FRONT });
    const linger = T.SLASH_LINGER * T.SLASH_CLOSING;
    assert(T.SLASH_LINGER >= 0.15 && S.hazardHits(h, behind(linger * 0.8)) && !S.hazardHits(h, behind(linger + h.hz + C.BACK + 0.5)), 'Its cut lingers a moment where the blade passed, then is gone');
}
// Its twisters: from the ground to far above the band, set down near where the sleigh is
// and coming straight on.
{
    const run = S.create(6);
    toDragon(run);
    run.keepSafe = true;
    const track = new Map();
    stepUntil(run, () => ({ aim: { x: Math.sin(run.time * 0.8) * 14, y: S.band(run)[0] + 11 } }), () => {
        run.hazards.forEach(h => {
            if (h.kind !== 'twister') return;
            if (!track.has(h)) track.set(h, { y: h.y, x: h.x, band: S.band(run) });
        });
        return [...track.keys()].filter(h => h.z < run.z).length >= 6;
    }, 'six twisters', 200);
    const all = [...track.entries()];
    assert(all.every(([h, t]) => h.y === t.y && h.y - h.hy === 0 && h.y + h.hy >= t.band[1] + 30), 'A twister stands on the ground, reaches far above the band and never moves up or down');
    assert(all.every(([h, t]) => h.x === t.x), 'and comes straight on, never steering after the sleigh');
}
// Its lunge: a warning, then a rush back along the route faster than the black sleigh's
// charge, steering after the sleigh at up to LUNGE_TURN until LUNGE_COMMIT away.
{
    const run = S.create(9);
    toDragon(run);
    run.keepSafe = true;
    let warned = 0, lunges = 0, last = null, turn = 0, straight = true, speed = 0;
    stepUntil(run, () => ({ aim: { x: Math.sin(run.time * 1.3) * 12, y: S.band(run)[0] + 11 + Math.cos(run.time) * 5 } }), () => {
        const b = run.boss;
        if (!b) return false;
        if (b.charge === 'warn') warned++;
        if (b.charge === 'rush') {
            if (last) {
                const step = Math.max(Math.abs(b.x - last.x), Math.abs(b.y - last.y)) / DT;
                if (last.dist > T.LUNGE_COMMIT) turn = Math.max(turn, step); else if (step > 1e-9) straight = false;
                speed = (last.dist - b.dist) / DT;
            }
            last = { x: b.x, y: b.y, dist: b.dist };
        } else if (last) { lunges++; last = null; }
        return lunges >= 2;
    }, 'two lunges', 240);
    assert(warned > 50 && Math.abs(speed - T.LUNGE_SPEED) < 0.01 && T.LUNGE_SPEED > T.CHARGE_SPEED, 'The lunge comes after a warning, faster than the black sleigh’s charge');
    assert(turn > 0.5 && turn <= T.LUNGE_TURN + 1e-6 && straight, 'It steers after the sleigh a little, then flies straight once close');
}
// The black sleigh's presents: a warning, then a quick stream, each at where the sleigh
// is as it leaves. Its charge is the rarer move.
{
    let volleys = 0, charges = 0, presents = 0, aimed = 0;
    for (const seed of [4, 5, 6, 7, 8, 9]) {
        const run = S.create(seed);
        S.jumpTo(run, 3, true);
        run.keepSafe = true;
        let warned = false;
        for (let i = 0; i < 60 * 90; i++) {
            const before = new Set(run.hazards);
            const ev = S.step(run, DT, { aim: { x: Math.sin(i / 40) * 12, y: S.band(run)[0] + 10 + Math.cos(i / 55) * 6 } }); run.invuln = 9;
            if (run.boss) run.boss.hp = Math.ceil(run.boss.max * 0.6);
            volleys += ev.filter(e => e.type === 'volley').length; charges += ev.filter(e => e.type === 'charge').length;
            if (ev.some(e => e.type === 'volley')) warned = true;
            for (const h of run.hazards) if (!before.has(h) && h.kind === 'present') {
                presents++;
                if (Math.abs(h.x - run.x) < 0.01 && Math.abs(h.y - run.y) < 0.01) aimed++;
                assert(warned, 'Presents come only after a warning');
            }
        }
    }
    assert(volleys > charges && charges >= 1, 'Presents are its usual move, charges the rarer (' + volleys + ' / ' + charges + ')');
    assert(presents >= volleys * 4 && aimed === presents, 'Each present flies at where the sleigh is as it leaves');
}
// The Frost Phoenix ends the second night, in its own arena, with nothing flying but what
// it throws, and two bars of health. Nothing it throws is aimed, and it never charges. Its
// pinwheels come in PIN_LAYERS layers of PIN_SPOKES spokes, evenly round where it is and
// reaching past the band, each layer turned PIN_TURN on from the last, the same way
// through; its curtains are walls taller than the band right across it, each with one
// opening inside the band, wide at the way in, easing narrower, then slowly wider again,
// that drifts from wall to wall no faster than CURTAIN_DRIFT along a gentle curve, turning
// back at most once; its feather sweeps land
// FAN_GAP apart along lines right across the band, flat, standing or slanted (never the
// same way twice running), through anywhere in it rather than at the sleigh; icicles fall
// lightly throughout, to anywhere in the band as likely as anywhere else. Reborn on its
// second bar, they fall thicker and its pinwheels have more spokes. An expert beats it,
// and with it the night.
{
    const run = S.create(12, 2), last2 = run.route[run.route.length - 1], pins = new Map(), walls = new Map(), fans = new Map(), ways = [], falls = [];
    let early = false, bent = false, charged = false, embers = 0, alone = true, seenComet = false;
    assert(run.night === 2 && last2.boss === 'icebird' && last2.arena === 'canyon' && last2.first && last2.hp, 'The second night ends on the phoenix, with two bars, in its own arena');
    S.jumpToFight(run, run.route.length - 1);
    assert(run.arena === 'canyon' && S.band(run)[0] === C.Y_MIN + S.arenas.canyon.lift, 'A start at it starts in its arena');
    {
        const canyon = S.create(12, 2);
        S.jumpToFight(canyon, canyon.route.length - 1);
        for (let i = 0; i < 60 * 4; i++) { S.step(canyon, DT, { aim: { x: 0, y: 20 } }); canyon.invuln = 9; }
        assert(canyon.arena === 'canyon' && !canyon.buildings.length && !canyon.pillars.length && !canyon.decor.length, 'Its canyon is walled in by its cliffs alone, nothing standing on its floor');
    }
    stepUntil(run, () => ({ aim: { x: Math.sin(run.time * 1.3) * 12, y: S.band(run)[0] + 9 + Math.cos(run.time) * 5 } }), () => {
        const b = run.boss;
        if (!b) { if (run.hazards.length || run.mend) early = true; return false; }
        run.hp = C.HP;
        b.hp = Math.min(b.hp, b.max * 0.84);
        if (b.charge) charged = true;
        if (run.hazards.some(h => !h.boss)) alone = false;
        for (const h of run.hazards) {
            if (h.seen) { if (h.glide && (h.seen.vx !== h.vx || h.seen.vy !== h.vy)) bent = true; continue; }
            h.seen = { vx: h.vx, vy: h.vy };
            if (h.kind === 'spoke') pins.set(h.pin, [...(pins.get(h.pin) || []), h]);
            if (h.kind === 'curtain') walls.set(h.curtain + '/' + h.wall, [...(walls.get(h.curtain + '/' + h.wall) || []), h]);
            if (h.kind === 'comet') seenComet = true;
            if (h.kind === 'crystal') { embers++; const t = (h.z - run.z) / (run.speed - h.vz); falls.push([(h.x + h.vx * t) / C.X_MAX, (h.y + h.vy * t - S.band(run)[0]) / (S.band(run)[1] - S.band(run)[0])]); }
            if (h.kind !== 'feather') continue;
            const t = (h.z - run.z) / (run.speed - h.vz), key = b.time.toFixed(4);
            if (!fans.has(key)) fans.set(key, { at: [Math.max(-C.X_MAX, Math.min(C.X_MAX, run.x)), Math.max(S.band(run)[0], Math.min(S.band(run)[1], run.y))], land: [] });
            fans.get(key).land.push([h.x + h.vx * t, h.y + h.vy * t]);
        }
        return b.time > 80;
    }, 'eighty seconds of the phoenix', 100);
    assert(!early && run.boss.kind === 'icebird' && run.boss.bars === 2, 'Its boss is the phoenix, with two bars, nothing flying before it');
    assert(alone && !charged && !bent, 'Nothing flies at it but what it throws; it never charges; what glides goes straight');
    assert(embers > 0 && run.hazards.every(h => !h.aimed), 'Nothing it throws is aimed; a light fall of icicles throughout');
    // Icicles: anywhere in the band as likely as anywhere else (each half, side to side and
    // top to bottom, gets about half).
    const share = f => falls.filter(f).length / falls.length;
    assert(falls.length >= 120 && Math.abs(share(p => p[0] < 0) - 0.5) < 0.1 && Math.abs(share(p => p[1] < 0.5) - 0.5) < 0.1 && Math.abs(share(p => Math.abs(p[0]) < 0.5) - 0.5) < 0.12,
        'Its icicles fall anywhere in the band, evenly (' + falls.length + ')');
    // Pinwheels: layers of evenly spaced spokes round one middle, each turned the same way on.
    const wheels = [...pins.values()].slice(0, -1);
    assert(wheels.length >= 1 && wheels.every(spokes => {
        const n = T.PIN_SPOKES[0], layers = [...Array(T.PIN_LAYERS).keys()].map(k => spokes.filter(h => h.layer === k)), hub = spokes[0].hub;
        const angle = h => Math.atan2(h.ay, h.ax), turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
        const way = Math.sign(turn(angle(layers[0][0]), angle(layers[1][0])));
        return layers.every((l, k) => l.length === n && l.every((h, i) => h.hub[0] === hub[0] && h.hub[1] === hub[1] && near(h.x, hub[0] + h.ax * h.len) && near(h.y, hub[1] + h.ay * h.len) && h.len * 2 === T.PIN_LEN
                && Math.abs(Math.abs(turn(angle(l[0]), angle(h))) - Math.abs(turn(0, i * 2 * Math.PI / n))) < 1e-9)
            && (k === 0 || Math.abs(turn(angle(layers[k - 1][0]), angle(l[0])) - way * T.PIN_TURN) < 1e-9))
            && [[-C.X_MAX, S.band(run)[0]], [C.X_MAX, S.band(run)[0]], [-C.X_MAX, S.band(run)[1]], [C.X_MAX, S.band(run)[1]]].every(c => Math.hypot(c[0] - hub[0], c[1] - hub[1]) < T.PIN_LEN);
    }), 'Its pinwheels: layers of evenly spaced spokes round one middle reaching past the band, each turned on the same way (' + wheels.length + ')');
    // Curtains: right across the band but for one opening, drifting within reach, and far.
    const byWall = [...walls.entries()].map(([key, parts]) => ({ curtain: Number(key.split('/')[0]), wall: Number(key.split('/')[1]), parts: parts.sort((p, q) => p.x - q.x) }));
    assert(byWall.length >= 10, 'Crystal curtains, wall after wall (' + byWall.length + ' walls)');
    // Its opening: widest at the way in, narrowest a little before half way, then slowly
    // wider again, never back as wide as it came in.
    const widths = [...Array(T.CURTAIN_WAVES[0]).keys()].map(k => T.curtainWidth(k, T.CURTAIN_WAVES[0])), least = widths.indexOf(Math.min(...widths));
    assert(widths[0] === Math.max(...widths) && near(Math.min(...widths), T.CURTAIN_GAP[1]) && least > 0 && least < widths.length / 2 && near(widths[widths.length - 1], T.CURTAIN_GAP[2])
        && widths.every((w, k) => !k || (k <= least ? w < widths[k - 1] : w > widths[k - 1])) && widths[widths.length - 1] < widths[0],
        'Its opening is wide at the way in, eases narrower, then slowly wider again (' + widths.map(w => w.toFixed(1)).join(' ') + ')');
    let drift = 0, steps = 0;
    const turns = new Map();
    for (const w of byWall) {
        const p = w.parts, open = p.length === 2 ? [p[0].x + p[0].hx, p[1].x - p[1].hx] : null, top = p[0].y + p[0].hy;
        assert(open && near(open[1] - open[0], T.curtainWidth(w.wall, T.CURTAIN_WAVES[0])) && open[0] > -C.X_MAX && open[1] < C.X_MAX
            && p[0].x - p[0].hx <= -T.CURTAIN_SPAN + 1e-9 && p[1].x + p[1].hx >= T.CURTAIN_SPAN - 1e-9 && top > S.band(run)[1] + 1, 'Each wall right across and above the band, with one opening inside it, as wide as its place in the curtain has it');
        const next = byWall.find(o => o.curtain === w.curtain && o.wall === w.wall + 1);
        if (next) {
            const d = next.parts[0].gapAt - p[0].gapAt, t = turns.get(w.curtain) || { last: 0, flips: 0 };
            assert(Math.abs(d) <= T.CURTAIN_DRIFT[0] * T.CURTAIN_EVERY + 1e-9, 'Its opening drifts from wall to wall within reach');
            if (t.last && Math.abs(d) > 0.05 && Math.sign(d) !== Math.sign(t.last)) t.flips++;
            if (Math.abs(d) > 0.05) t.last = d;
            turns.set(w.curtain, t);
            drift += Math.abs(d); steps++;
        }
    }
    assert(drift / steps > 0.2 * T.CURTAIN_DRIFT[0] * T.CURTAIN_EVERY && [...turns.values()].every(t => t.flips <= 1),
        'Its opening sweeps across the band along a gentle curve, never zigzagging (' + (drift / steps).toFixed(2) + ' a wall)');
    // Feather sweeps: right across the band, through anywhere rather than at the sleigh.
    const vols = [...fans.values()];
    let through = 0;
    assert(vols.length >= 6 && vols.every(v => v.land.length === T.FAN_FEATHERS), 'Sweeps of ' + T.FAN_FEATHERS + ' feathers (' + vols.length + ' sweeps)');
    for (const v of vols) {
        const p = v.land, a = p[0], z = p[p.length - 1], len = Math.hypot(z[0] - a[0], z[1] - a[1]), dir = [(z[0] - a[0]) / len, (z[1] - a[1]) / len];
        assert(p.slice(1).every((q, i) => Math.abs(Math.hypot(q[0] - p[i][0], q[1] - p[i][1]) - T.FAN_GAP) < 0.02 * T.FAN_GAP) && len >= 2 * C.X_MAX, 'Each sweep lands its feathers ' + T.FAN_GAP + ' apart, right across the band');
        if (Math.abs((v.at[0] - a[0]) * dir[1] - (v.at[1] - a[1]) * dir[0]) < 1.5) through++;
        ways.push(Math.round((Math.atan2(dir[1], dir[0]) + Math.PI) / (Math.PI / 4)) % 4);
    }
    assert(through < vols.length / 2, 'Through anywhere in the band, not at the sleigh (' + through + ' of ' + vols.length + ' near it)');
    assert(ways.every((w, i) => i === 0 || w !== ways[i - 1]) && new Set(ways).size >= 3, 'Flat, standing and slanted, never the same way twice running (' + ways.join(' ') + ')');
    // Reborn: icicles fall thicker, and its pinwheels have more spokes.
    const reborn = S.create(13, 2);
    S.jumpToFight(reborn, reborn.route.length - 1, 2);
    let fallen = 0, more = 0, marked = null;
    const comets = [];
    stepUntil(reborn, () => ({ aim: { x: 0, y: S.band(reborn)[0] + 11 } }), () => {
        reborn.hp = C.HP;
        const b = reborn.boss;
        if (!b) return false;
        if (b.comets && marked !== b.comets) { marked = b.comets; comets.push({ spots: b.comets.spots.map(s => Object.assign({}, s)), warned: b.time, landed: [] }); }
        const layer = new Map();
        reborn.hazards.forEach(h => {
            if (h.kind === 'spoke') layer.set(h.pin + '/' + h.layer, (layer.get(h.pin + '/' + h.layer) || 0) + 1);
            if (h.seen) return;
            h.seen = true;
            if (h.kind === 'crystal') fallen++;
            if (h.kind === 'comet') { const t = (h.z - reborn.z) / (reborn.speed - h.vz); comets[comets.length - 1].landed.push({ x: h.x + h.vx * t, y: h.y + h.vy * t, at: b.time }); }
        });
        layer.forEach(n => { if (n === T.PIN_SPOKES[1]) more++; });
        return b.time > 60;
    }, 'a minute of the phoenix reborn', 80);
    assert(reborn.boss.bar === 2 && fallen / 60 > embers / 80 * 1.25 && more > 0 && T.PIN_SPOKES[1] > T.PIN_SPOKES[0], 'Reborn, its icicles fall thicker and its pinwheels have more spokes (' + (fallen / 60).toFixed(1) + ' against ' + (embers / 80).toFixed(1) + ' a second)');
    // Reborn only, its comets: spots spread over the band, picked as it rears back and struck
    // COMET_WARN later (no marks: the way out is to watch them come).
    const struck = comets.filter(c => c.landed.length);
    assert(!seenComet && struck.length >= 3 && struck.every(c => c.spots.length === T.COMETS && c.spots.every((s, i) => s.x >= -C.X_MAX && s.x <= C.X_MAX && c.spots.every((p, j) => i === j || Math.hypot(p.x - s.x, p.y - s.y) >= T.COMET_APART - 1e-9))
        && c.landed.length === T.COMETS && c.landed.every((l, i) => Math.hypot(l.x - c.spots[i].x, l.y - c.spots[i].y) < 0.5 && Math.abs(l.at - c.warned - T.COMET_WARN) < 2 * DT)),
        'Reborn only, frost comets strike spots across the band picked as it rears back (' + struck.length + ' volleys)');
    const bot = expert(12);
    stepUntil(run, () => bot(run), () => { run.hp = C.HP; return run.cleared; }, 'the phoenix falling, and dawn', 200);
}
// The nights: the first three fly the five districts, the second under the aurora and the
// third in a blizzard, each district thicker with flying things the later the night,
// and end with a great boss in its own arena; the last is fights only, all in its arena.
// Bosses still being built stand in under their own names, and only a preview meets them.
{
    assert.deepEqual([1, 2, 3, 4].map(n => S.nights[n].route.length), [6, 6, 6, 5], 'Six fights a night, five on the last');
    assert([1, 2, 3].every(n => S.nights[n].districts.length === 5 && S.nights[n].districts.every(d => d.quota > 0 && d.speed > 0)) && !S.nights[4].districts
        && [1, 2, 3, 4].every(n => S.nights[n].route.every(f => f.speed > 0)), 'Each district of a night sets its own quota and speed, and each fight its speed');
    assert.deepEqual([1, 2, 3, 4].map(n => S.nights[n].mood), ['clear', 'aurora', 'blizzard', 'aurora'], 'A clear night, the aurora, a blizzard, and the aurora again at the end');
    assert([1, 2, 3].every(n => S.nights[n].route.map(f => f.stage).join() === '0,1,2,3,4,4' && !S.nights[n].final) && S.nights[4].final,
        'One boss after each district and a great boss after the last; the last night has no districts');
    assert.deepEqual([1, 2, 3].map(n => S.nights[n].route[5].arena), ['lake', 'canyon', 'palace'], 'The great bosses: the dragon on its frozen lake, the phoenix in its canyon, the ice queen in her palace');
    assert(S.nights[4].route.every(f => f.arena === 'northpole') && S.nights[4].route.map(f => f.name).join() === 'santa2,dragonPlus,icebirdPlus,iceQueenPlus,crazySanta', 'The last night: Santa 2, the three great bosses made stronger, then Crazy Santa 2, all at the North Pole');
    assert.deepEqual([1, 2, 3].map(n => S.nights[n].route.filter(f => f.over).map(f => f.name)), [['rival'], ['birds', 'yuleCat'], ['rageCat', 'mechSleigh']], 'Those that fight over their district');
    assert(C.FLIGHT[1] > 1 && C.FLIGHT[2] < 1 && C.FLIGHT[3] < C.FLIGHT[2] && C.AIMED[3] > C.AIMED[2], 'Later nights’ districts are thicker with flying things, more of them aimed');
    assert([1, 2].every(n => S.routeOf(n).length === 6 && S.routeOf(n, true).every(f => !f.wip)), 'The first two nights are all built');
    assert(S.routeOf(3).every(f => !f.wip) && S.routeOf(3, true).some(f => f.wip) && S.routeOf(3, true).length === 6, 'Only a preview meets the bosses still being built');
}
// Whole nights, their bosses kept weak and an expert flying: the fights in order, each
// over its district's houses or over open ground with the district only at a distance
// (SCENERY either side); the great boss in its arena, reached by way of a whiteout, the
// band at the arena's height; after each district and boss but the last a heart keeping
// pace ahead with a ring of its own, nothing flying meanwhile, shot on gold giving back
// MEND.perfect (or on rainbow MEND.rainbow); only then on to the next district or fight,
// that boss MEND_AFTER after (over open ground once no house is left in the way, or
// ARENA_SWAP + ARENA_AFTER after for one in an arena); dawn after the last. Into the next
// district, houses of the one before still come by (after a boss that fought over them),
// but only the district's own get a ring or fill its bar.
const leftOver = new Map();
for (const night of [1, 2, 3, 4]) {
    const strays = new Set(), left = new Set();
    const run = S.create(4, night, { preview: true }), bot = expert(4), seen = [], gaps = [], scenes = [], gains = [], moves = [], arenas = [];
    let calmBroken = false, takenAt = null, mends = 0;
    while (!run.over && run.time < 1500) {
        if (run.boss && run.boss.time > 3 && run.boss.time <= 3 + DT) scenes.push([run.buildings.some(b => b.z0 > run.z && b.z0 < run.z + 100 && b.x1 > -C.SCENERY[0] + 6 && b.x0 < C.SCENERY[0] - 6), run.arena]);
        if (run.boss && run.boss.time > 3) run.boss.hp = Math.min(run.boss.hp, 0.5);
        const ev = S.step(run, DT, bot(run));
        run.hp = 50;
        if (run.mend && run.time >= run.shownUntil && run.hazards.some(h => h.z > run.z + 1)) calmBroken = true;
        if (run.phase === 'travel') {
            const old = c => c.building.stage !== S.stages[run.stage].id;
            if (run.lock && run.lock.type === 'chimney' && old(run.lock.ref)) strays.add(run.lock.ref);
            chimneys(run).forEach(c => { const t = S.untilPerfect(run, c); if (old(c) && !c.smoke && t > 0 && t < C.LEAD && Math.abs(c.x - run.x) <= C.RING_SIDE) left.add(c); });
        }
        for (const e of ev) {
            if (e.type === 'boss') {
                seen.push([e.name, run.stage]);
                if (takenAt !== null) gaps.push([run.time - takenAt, !run.route[run.fight].over, run.buildings.filter(b => b.z0 > run.z && b.x1 > -C.SCENERY[0] + 6 && b.x0 < C.SCENERY[0] - 6).length, !!run.route[run.fight].arena && run.route[run.fight - 1] && run.route[run.fight - 1].arena !== run.route[run.fight].arena]);
                takenAt = null;
            }
            if (e.type === 'heartIn' && run.time >= run.shownUntil && Math.abs(run.mend.z - run.z - C.MEND_AHEAD) < 1e-6) mends++;
            if (e.type === 'heart') { takenAt = run.time; gains.push([e.phase, e.gain]); }
            if (e.type === 'stage') moves.push(ev.some(x => x.type === 'heart'));
            if (e.type === 'arena') arenas.push([e.id, run.time]);
        }
        if (arenas.length && !arenas[arenas.length - 1][2] && run.arena) arenas[arenas.length - 1].push(run.time, S.band(run)[0], run.buildings.length);
    }
    const route = S.nights[night].route, label = 'Night ' + night + ': ';
    assert.deepEqual(seen, route.map(f => [f.name, f.stage]), label + 'its fights in order, after their districts (' + seen.map(s => s.join('@')).join(', ') + ')');
    assert.deepEqual(scenes.map(s => s[0]), route.map(f => !!f.over), label + 'each over its district’s houses, or open ground with the district at a distance');
    assert.deepEqual(scenes.map(s => s[1]), route.map(f => f.arena || null), label + 'each in its arena, if it has one');
    assert(moves.length === (night < 4 ? 4 : 0) && moves.every(Boolean), label + 'on to the next district only as the heart is taken (' + moves.join(', ') + ')');
    const transits = night < 4 ? 1 : 0;
    assert(arenas.length === transits && arenas.every(([id, at, there, lo, built]) => there - at > C.ARENA_SWAP - 0.05 && there - at < C.ARENA_SWAP + 0.05 && lo === C.Y_MIN + S.arenas[id].lift && built === 0),
        label + 'into the great boss’s arena by way of a whiteout, its ground swapped in at its height (' + JSON.stringify(arenas) + ')');
    assert(mends === (night < 4 ? 10 : 4) && !calmBroken, label + 'a heart after each district and boss but the last, keeping pace ahead, all calm till it is taken (' + mends + ')');
    assert(gains.length === mends && gains.every(([phase, gain]) => gain === C.MEND[phase] && phase !== 'early'), label + 'shot, it gives back by its grade (' + gains.map(g => g.join(' ')).join(', ') + ')');
    assert(gaps.every(([g, open, houses, transit]) => transit ? Math.abs(g - C.ARENA_SWAP - C.ARENA_AFTER) < 0.1 : g >= C.MEND_AFTER - 0.05 && (open ? houses === 0 : g < C.MEND_AFTER + 0.1)),
        label + 'the next boss comes ' + C.MEND_AFTER + ' s after the heart is taken (once no house is in the way), or after the whiteout into its arena (' + gaps.map(g => g[0].toFixed(2)).join(', ') + ')');
    assert(run.cleared, label + 'dawn after the last');
    assert(strays.size === 0, label + 'no ring on a house of the district before (' + strays.size + ' of ' + left.size + ' that came by)');
    leftOver.set(night, left.size);
}
assert(leftOver.get(2) > 0 && leftOver.get(3) > 0, 'Houses of the district before do come by after a boss that fought over them (' + [...leftOver.values()].join(', ') + ')');
assert(C.MEND.window < C.MEND.perfect && C.MEND.perfect < C.MEND.rainbow, 'The truer the shot, the more a heart gives back');
// Left alone, the heart waits: its ring runs out and lights again, and no boss comes;
// shot too early, the ring runs on. The district's houses run out behind, open ground
// ahead (with the district at a distance).
{
    const run = S.create(6);
    S.jumpTo(run, 0, true);
    let lit = 0, wasLit = false, early = false;
    while (run.fight === 0 || run.time < 1) {
        if (run.boss && run.boss.time > 3) run.boss.hp = Math.min(run.boss.hp, 0.5);
        S.step(run, DT, { aim: { x: 0, y: 14 }, fire: !!(run.lock && run.lock.phase === 'perfect' && run.cooldown === 0) });
        run.hp = 50;
    }
    const t0 = run.time;
    while (run.time - t0 < 20) {
        const fire = !early && !!(run.lock && run.lock.phase === 'early' && run.lock.k < 0.6 && run.cooldown === 0);
        const ev = S.step(run, DT, { aim: { x: 0, y: 14 }, fire });
        if (fire) { early = true; assert(ev.some(e => e.type === 'shoot' && e.miss) && run.mend && !run.mend.flying, 'Too early: a miss, and the heart stays'); }
        run.hp = 50;
        const on = !!(run.lock && run.lock.type === 'mend');
        if (on && !wasLit) lit++;
        wasLit = on;
        assert(!run.boss && run.mend, 'No boss while the heart waits');
    }
    assert(early && lit >= 6, 'Its ring lights again and again (' + lit + ' times in 20 s)');
    assert(!run.buildings.some(b => b.z1 > run.z && b.x1 > -C.SCENERY[0] + 6 && b.x0 < C.SCENERY[0] - 6) && run.buildings.some(b => b.z1 > run.z),
        'Waiting, it flies on over open ground, the district’s houses set back either side');
}
// Only the night's first heart forgives a miss: any later one waits as long as it is left
// alone, but a throw too early sends it flying away with nothing given back, and the way
// on opens all the same (the next fight comes).
{
    const run = S.create(6, 4, { preview: true }), sure = () => ({ aim: { x: 0, y: 14 }, fire: !!(run.lock && run.lock.phase === 'perfect' && run.cooldown === 0) });
    while (!(run.mend && run.fight === 2) && run.time < 300) {
        if (run.boss && run.boss.time > 3) run.boss.hp = Math.min(run.boss.hp, 0.5);
        S.step(run, DT, sure());
        run.hp = 50;
    }
    assert(run.mend && !run.mend.retry && run.hearts === 2, 'A second heart, not forgiving');
    const t0 = run.time;
    let lit = 0, wasLit = false;
    while (run.time - t0 < 10) {
        S.step(run, DT, { aim: { x: 0, y: 14 } });
        const on = !!(run.lock && run.lock.type === 'mend');
        if (on && !wasLit) lit++;
        wasLit = on;
    }
    assert(run.mend && !run.mend.gone && lit >= 3, 'Left alone, it waits, its ring lighting again and again');
    stepUntil(run, () => ({ aim: { x: 0, y: 14 } }), () => run.lock && run.lock.type === 'mend' && run.lock.phase === 'early' && run.lock.k < 0.6 && run.cooldown === 0, 'its ring, early', 10);
    const log = [], hp = run.hp;
    log.push(...S.step(run, DT, { aim: { x: 0, y: 14 }, fire: true }));
    for (let i = 0; i < 60 * 3 && !run.boss; i++) log.push(...S.step(run, DT, { aim: { x: 0, y: 14 } }));
    assert(log.some(e => e.type === 'heartLost') && !log.some(e => e.type === 'heart') && run.hp <= hp, 'Thrown at too early, it flies away with nothing given back');
    stepUntil(run, () => ({ aim: { x: 0, y: 14 } }), () => !!run.boss, 'the next fight after a lost heart', 20);
}
// The bird squad (first on the second night, over the countryside, none of the district's
// birds about), each move one kind of bird's: its murmurations are small clouds of
// CLOUD_BIRDS starlings, each fluttering about its place in an ellipse CLOUD_RX by
// CLOUD_RY, the whole cloud drifting across at CLOUD_DRIFT and arriving inside the band,
// one after another from opposite sides, never two at once; every SPARROW_EVERY-th of the
// run is instead a little flock of sparrows, all at one pace, from SQUAD_FAR straight at
// where the sleigh was as it set off, arriving in SPARROW_TIME, never with a cloud; its V
// formations of V_BIRDS geese come one at a time, their points anywhere in the band or
// just outside it, as likely in each half as the other and not at the sleigh, their arms
// spreading back about V_SPACING apart (each bird straying up to V_LOOSE), the point first,
// any of the four ways; its mobs are crows after the sleigh, steering until they commit;
// its two owls, silent and by turns, either one first, light up in their places for
// OWL_WARN, then dive at where the sleigh is heading (up to OWL_LEAD on), within OWL_OFF of it;
// its moves reach the sleigh one after another, SQUAD_GAP between, none together. An
// expert beats it.
{
    const run = S.create(5, 2);
    S.jumpToFight(run, run.route.findIndex(f => f.name === 'birds'));
    run.keepSafe = true;
    const clouds = new Map(), vees = new Map(), flocks = new Map(), owls = new Map(), mobs = [], arrivals = new Map(), timed = new Set();
    let mobSteers = false;
    stepUntil(run, () => ({ aim: { x: Math.sin(run.time * 0.9) * 12, y: S.band(run)[0] + 11 + Math.cos(run.time * 0.7) * 6 } }), () => {
        const b = run.boss;
        if (!b) return false;
        const hurt = b.hp <= b.max / 2, at = [Math.max(-C.X_MAX, Math.min(C.X_MAX, run.x)), Math.max(S.band(run)[0], Math.min(S.band(run)[1], run.y))];
        timeArrivals(run, b, timed, arrivals);
        for (const h of run.hazards) {
            if (h.mob && h.vx) mobSteers = true;
            if (h.swoop) {
                if (!owls.has(h)) owls.set(h, { born: b.time, side: h.swoop.side, strayed: 0, h });
                const o = owls.get(h), place = T.owlPlace(b, h.swoop.side);
                if (!h.swoop.to) o.strayed = Math.max(o.strayed, Math.hypot(h.x - place[0], h.y - place[1], h.z - place[2]));
                if (h.swoop.to && !o.dive) { const t = (h.z - run.z) / (run.speed - h.vz); o.dive = { time: b.time, land: [h.x + h.vx * t, h.y + h.vy * t], sleigh: at, vel: [run.vx, run.vy], band: S.band(run) }; }
            }
            if (h.seen) continue;
            h.seen = true;
            const t = (h.z - run.z) / (run.speed - h.vz);
            if (h.kind === 'squadbird' && h.cloud) {
                const c = clouds.get(h.cloud) || { birds: [], hurt, band: S.band(run), at: b.time };
                c.birds.push({ x: h.cx + h.drift[0] * t, y: h.cy + h.drift[1] * t, drift: h.drift, heading: h.heading, sway: h.wx, bird: h.bird });
                clouds.set(h.cloud, c);
            } else if (h.sparrows) {
                const f = flocks.get(h.sparrows) || { birds: [], at: b.time, sleigh: at, time: t };
                f.birds.push({ h, land: [h.x + h.vx * t, h.y + h.vy * t] }); flocks.set(h.sparrows, f);
            } else if (h.mob) mobs.push(h);
            else if (h.kind === 'squadbird' && !h.swoop) { const v = vees.get(h.vee) || { birds: [], at, band: S.band(run), time: b.time }; v.birds.push(h); vees.set(h.vee, v); }
        }
        b.hp = Math.min(b.hp, b.max * (b.time >= 45 ? 0.4 : 0.8));
        return b.time > 90;
    }, 'ninety seconds of the bird squad', 110);
    assert(run.boss.kind === 'birds' && run.route[run.fight].over && run.stage === 0, 'The bird squad fights over the countryside');
    const cs = [...clouds.values()];
    assert(cs.length >= 4 && cs.every(c => {
        const [ex, ey] = c.birds[0].heading, d = c.birds[0].drift;
        return c.birds.length === T.CLOUD_BIRDS && near(Math.hypot(d[0], d[1]), T.CLOUD_DRIFT) && Math.abs(ex) <= C.X_MAX - T.CLOUD_RX + 1e-9 && ey >= c.band[0] + T.CLOUD_RY - 1e-9 && ey <= c.band[1] - T.CLOUD_RY + 1e-9
            && c.birds.every(p => p.drift[0] === d[0] && p.drift[1] === d[1] && p.sway === T.CLOUD_SWAY && ((p.x - ex) / T.CLOUD_RX) ** 2 + ((p.y - ey) / T.CLOUD_RY) ** 2 <= 1.1);
    }) && cs.some((c, i) => cs[i + 1] && cs[i + 1].at - c.at < T.SQUAD_AGAIN.cloud + 0.1 && Math.sign(c.birds[0].drift[0]) !== Math.sign(cs[i + 1].birds[0].drift[0]))
        && cs.every((c, i) => !i || c.at - cs[i - 1].at > T.SQUAD_AGAIN.cloud - 0.02),
    'Its murmurations drift across as one, each bird in its place about the middle, arriving inside the band, one after another from opposite sides (' + cs.length + ' clouds)');
    assert(cs.every(c => c.birds.every(p => p.bird === 'starling')), 'Its murmurations are starlings');
    oneAfterAnother(arrivals, T.SQUAD_GAP, 'the bird squad');
    const fs = [...flocks.values()], spawns = [...cs.map(c => c.at), ...fs.map(f => f.at)].sort((p, q) => p - q);
    assert(fs.length >= 4 && fs.every(f => {
        const h0 = f.birds[0].h;
        return f.birds.length >= T.SPARROW_FLOCK[0] && f.birds.length <= T.SPARROW_FLOCK[1] && f.birds.every(({ h, land }) => h.bird === 'sparrow' && h.r === T.SPARROW_R && h.vx === h0.vx && h.vy === h0.vy && h.vz === h0.vz
            && Math.abs(land[0] - f.sleigh[0]) <= T.SPARROW_SPREAD[0] + 0.1 && Math.abs(land[1] - f.sleigh[1]) <= T.SPARROW_SPREAD[1] + 0.1) && near(h0.at[0], f.sleigh[0]) && near(h0.at[1], f.sleigh[1])
            && Math.abs(f.time - T.SPARROW_TIME) < 0.1;
    }) && spawns.every((s, i) => !i || s - spawns[i - 1] > T.SQUAD_AGAIN.cloud - 0.02),
        'Its runs of starlings are broken by little flocks of sparrows straight at where the sleigh was, all at one pace, never with a cloud (' + fs.length + ' flocks)');
    assert(mobs.length >= 2 * T.SQUAD_COUNT.mob[0] && mobSteers && mobs.every(h => h.bird === 'crow' && h.homing && h.aimed && h.commit === T.MOB_COMMIT), 'Its mobs of crows steer after the sleigh (' + mobs.length + ' crows)');
    // Each owl dives at where the sleigh would be its `lead` on (at most OWL_LEAD, kept in
    // the band), within OWL_OFF of it.
    const os = [...owls.values()].filter(o => o.dive), births = os.map(o => o.born), clampTo = (v, a, b) => Math.max(a, Math.min(b, v));
    const ahead = o => [clampTo(o.dive.sleigh[0] + o.dive.vel[0] * o.h.swoop.lead, -C.X_MAX, C.X_MAX), clampTo(o.dive.sleigh[1] + o.dive.vel[1] * o.h.swoop.lead, o.dive.band[0], o.dive.band[1])];
    assert(os.length >= 6 && os.every(o => o.h.bird === 'owl' && o.h.r === T.OWL_R && o.h.silent && o.strayed < 0.5
        && o.dive.time - o.born >= T.OWL_WARN - 1e-6 && o.dive.time - o.born < T.OWL_WARN + DT + 1e-6 && o.h.swoop.lead <= T.OWL_LEAD
        && Math.hypot(o.dive.land[0] - ahead(o)[0], o.dive.land[1] - ahead(o)[1]) <= T.OWL_OFF + 0.2)
        && os.some(o => o.h.swoop.lead > T.OWL_LEAD / 2 && Math.hypot(o.dive.vel[0], o.dive.vel[1]) > 5) && births.every((t, i) => !i || t - births[i - 1] > T.SQUAD_AGAIN.owl - 0.02),
        'Its owls light up in their places without a sound, then one at a time dive at about where the sleigh is heading (' + os.length + ')');
    assert(os.every((o, i) => !i || o.h.run !== os[i - 1].h.run || o.side === -os[i - 1].side), 'Its two owls take turns (' + os.map(o => o.side < 0 ? 'L' : 'R').join('') + ')');
    assert(T.OWL_BACK < 2 * T.SQUAD_AGAIN.owl - T.OWL_WARN, 'An owl is back in its place before its next turn');
    // Which goes first is left to chance.
    const kept = Object.assign({}, T.SQUAD_MOVES), first = [];
    Object.keys(kept).forEach(k => { T.SQUAD_MOVES[k] = k === 'owl' ? 1 : 1e-9; });
    for (let seed = 1; seed <= 16; seed++) {
        const other = S.create(seed, 2);
        S.jumpToFight(other, other.route.findIndex(f => f.name === 'birds'));
        other.god = true;
        stepUntil(other, () => parked(other), () => other.hazards.some(h => h.swoop), 'an owl', 20);
        first.push(other.hazards.find(h => h.swoop).swoop.side);
    }
    Object.assign(T.SQUAD_MOVES, kept);
    assert(Math.abs(first.reduce((s, v) => s + v, 0)) <= 10, 'Either owl may go first (' + first.map(v => v < 0 ? 'L' : 'R').join('') + ')');
    const vs = [...vees.values()];
    const L = T.V_LOOSE, off = (h, apex) => Math.hypot(h.x - apex.x, h.y - apex.y) - T.V_SPACING * h.rank;
    assert(vs.length >= 6 && vs.every(v => {
        const apex = v.birds.find(h => h.rank === 0), [ax, ay] = apex.apex;
        return v.birds.length === T.V_BIRDS && v.birds.every(h => h.bird === 'goose') && apex && near(apex.x, ax) && near(apex.y, ay) && !apex.aimed && Math.abs(ax) <= C.X_MAX + T.V_MARGIN && ay >= v.band[0] - T.V_MARGIN && ay <= v.band[1] + T.V_MARGIN && v.birds.every(h => {
            if (!h.rank) return true;
            const d = Math.hypot(h.x - apex.x, h.y - apex.y), least = T.V_SPACING * h.rank * (1 - L[1]), slack = Math.atan2(L[0], least);
            return d >= least - 1e-6 && d <= Math.hypot(T.V_SPACING * h.rank * (1 + L[1]), L[0]) + 1e-6 && h.z > apex.z
                && Math.abs(Math.cos(Math.atan2(h.y - apex.y, h.x - apex.x) - h.way)) > Math.cos(T.V_SPREAD + slack) - 1e-6;
        });
    }) && new Set(vs.map(v => v.birds[0].way.toFixed(2))).size >= 3 && vs.every(v => v.birds.some(h => h.rank && Math.abs(off(h, v.birds.find(o => !o.rank))) > 0.2)),
    'Its V formations of geese point anywhere in the band, arms spreading back any of the four ways, the point first, each bird keeping its place only loosely');
    const share = f => vs.filter(f).length / vs.length, apexes = vs.map(v => [v.birds[0].apex[0], (v.birds[0].apex[1] - v.band[0]) / (v.band[1] - v.band[0])]);
    assert(vs.length >= 60 && vs.every((v, i) => !i || v.time - vs[i - 1].time > T.SQUAD_AGAIN.vee - 0.02) && Math.abs(apexes.filter(a => a[0] < 0).length / vs.length - 0.5) < 0.12
        && Math.abs(apexes.filter(a => a[1] < 0.5).length / vs.length - 0.5) < 0.12 && share(v => Math.hypot(v.birds[0].apex[0] - v.at[0], v.birds[0].apex[1] - v.at[1]) < 2) < 0.15,
        'Its Vs come one at a time, their points spread evenly over the band rather than at the sleigh (' + vs.length + ')');
    const bot = expert(5);
    stepUntil(run, () => bot(run), () => { run.hp = C.HP; return !run.boss || run.boss.kind !== 'birds'; }, 'the bird squad falling', 150);
}
// The mech soldier squad (fourth on the second night, on open ground, flying well up in
// the band): its soldiers come on from TOWER_FAR ahead, anywhere across, each on a carrier,
// standing the band's height, the gunners far the most; gunners and musicians come on
// slower than the sleigh flies and act as they pass the squad, having warned GUN_WARN
// before, what they send standing still where it was let go: a gunner's NUTS walnuts in a
// row GUN_GAP apart about a spot near the sleigh (within GUN_SPREAD, often right at it, not
// always); a musician's WAVES rings at once round its trumpet, sized WAVE_RATIO to one
// another (the outer half as wide again as the inner) and widening together; a charger
// rides at the sleigh from far off, faster than the ground goes by, steering after it
// across. Now and then the squad calls a wall: no new soldiers meanwhile but fill-ins, every
// soldier WALL_NEAR or more ahead flies to a row right across in front of the squad,
// WALL_STEP apart but for one gap at least WALL_GAP across inside the band, firing nothing
// more, the charge is sounded as it is called and the row charges at WALL_CLOSING; any
// not needed fly off to the side without stopping till out of sight, and are gone. The
// soldiers stand from SOLDIER_FOOT of the way up to the band. The squad's golden walnuts come BURST at a time
// in a short row through where the sleigh was, the three taking turns. An expert beats it.
{
    const run = S.create(5, 2);
    S.jumpToFight(run, run.route.findIndex(f => f.name === 'mechSoldiers'));
    run.keepSafe = true;
    const towers = [], volleys = new Map(), rings = new Map(), chargers = [], bursts = [], shooters = [], walls = [], leavers = [];
    let flying = Infinity, steered = false, fixed = true, wall = null, spawnedInWall = false, firedInWall = false;
    stepUntil(run, () => ({ aim: { x: Math.sin(run.time * 0.9) * 12, y: S.band(run)[0] + 11 + Math.cos(run.time * 0.7) * 6 } }), () => {
        const b = run.boss;
        if (!b) return false;
        const at = [Math.max(-C.X_MAX, Math.min(C.X_MAX, run.x)), Math.max(S.band(run)[0], Math.min(S.band(run)[1], run.y))], band = S.band(run);
        flying = Math.min(flying, b.y - band[0]);
        if (b.shot && b.shot.at === b.time) shooters.push(b.shot.who);
        if (b.wall && !wall) { wall = { w: b.wall, hurt: b.hp <= b.max / 2, band, start: b.time, x0: at[0] }; walls.push(wall); }
        if (wall && !b.wall && !wall.row) {
            const men = wall.w.men;
            wall.row = { z: men.map(h => h.z - run.z), xs: men.map(h => h.x).sort((p, q) => p - q), charging: men.every(h => h.charging && h.vz === run.speed - T.WALL_CLOSING), dist: b.dist, warned: wall.w.warned };
            wall = null;
        }
        // Those sent away keep flying outward until they are out of sight, then are gone.
        leavers.forEach(l => {
            if (l.gone) return;
            if (!run.hazards.includes(l.h)) { l.gone = run.time; l.hidden = Math.abs(l.x) - C.X_MAX - l.h.hx > l.d + 1.2; return; }
            if (Math.abs(l.h.x) <= Math.abs(l.x)) l.stalled = true;
            l.x = l.h.x; l.d = l.h.z - run.z;
        });
        for (const h of run.hazards) if (h.leaving && !leavers.some(l => l.h === h)) leavers.push({ h, since: run.time, x: h.x, d: h.z - run.z });
        for (const h of run.hazards) {
            if ((h.kind === 'soldiertower' || h.kind === 'charger') && !h.seen) {
                h.seen = true;
                towers.push({ h, ahead: h.z - run.z, x: h.x, tall: 2 * h.hy, top: band[1] + T.SOLDIER_TOP, base: Math.max(T.FOOT_MIN, (band[0] - 1) * T.SOLDIER_FOOT), kind: h.soldier, vz: h.vz, hx: h.hx });
                if (wall && !h.fill) spawnedInWall = true;
            }
            if (h.kind === 'walnut' && !h.seen) {
                h.seen = true;
                const t = (h.z - run.z) / (run.speed - h.vz), tower = towers.find(o => o.h.seed === h.from).h;
                if (tower.formation) firedInWall = true;
                const v = volleys.get(h.from) || { land: [], at: h.at, sleigh: at, warned: run.time - tower.warnAt, near: tower.z - run.z, dist: b.dist, vz: h.vz };
                v.land.push([h.x + h.vx * t, h.y + h.vy * t]); volleys.set(h.from, v);
            }
            if (h.kind === 'wave') {
                if (!h.seen) {
                    h.seen = { x: h.x, y: h.y, r: h.r, time: run.time };
                    const tower = towers.find(o => o.h.seed === h.from).h, r = rings.get(h.from) || { list: [], waves: tower.waves, near: tower.z - run.z, dist: b.dist, warned: run.time - tower.warnAt };
                    if (tower.formation) firedInWall = true;
                    r.list.push(h); rings.set(h.from, r);
                }
                if (h.x !== h.seen.x || h.y !== h.seen.y || !near(h.r, h.seen.r + h.grow * (run.time - h.seen.time))) fixed = false;
            }
            if (h.kind === 'charger') { if (!h.counted) { h.counted = true; chargers.push(h); } if (h.vx && !h.formation) steered = true; }
            if (h.kind === 'goldnut' && !h.seen) {
                h.seen = true;
                const t = (h.z - run.z) / (run.speed - h.vz), last = bursts[bursts.length - 1];
                const nut = { land: [h.x + h.vx * t, h.y + h.vy * t], at: h.at, sleigh: at };
                if (last && last.time === run.time) last.nuts.push(nut); else bursts.push({ time: run.time, nuts: [nut] });
            }
        }
        b.hp = Math.min(b.hp, b.max * (b.time >= 45 ? 0.4 : 0.8));
        return b.time > 90;
    }, 'ninety seconds of the mech soldier squad', 110);
    assert(run.boss.kind === 'mechSoldiers' && !run.route[run.fight].over && flying > T.MS_FLY - 2, 'The mech soldier squad fights on open ground, flying well up in the band');
    const count = k => towers.filter(o => o.kind === k).length;
    assert(towers.length >= 80 && towers.every(o => Math.abs(o.ahead - T.TOWER_FAR) < 1 && Math.abs(o.x) <= T.TOWER_X && near(o.tall, o.top) && near(o.h.base, o.base) && (o.h.fill ||
        (o.kind === 'charger' ? o.vz === -T.RUN_SPEED && o.hx === T.CHARGER_HALF : near(o.vz, run.speed * (1 - T.SOLDIER_CLOSING)) && o.vz > 0 && o.hx === T.SOLDIER_HALF)))
        && count('gunner') > count('musician') && count('musician') > count('charger') && count('charger') > 0,
        'Its soldiers come on from far off on their carriers, standing the band\'s height, gunners and musicians slower than the sleigh, chargers faster, the gunners the most (' + ['gunner', 'musician', 'charger'].map(count).join(' / ') + ')');
    const vs = [...volleys.values()].filter(v => v.land.length === T.NUTS), miss = v => Math.hypot(v.at[0] - v.sleigh[0], v.at[1] - v.sleigh[1]);
    assert(vs.length >= 18 && vs.every(v => {
        const d = p => Math.hypot(p[0] - v.at[0], p[1] - v.at[1]);
        return d(v.land[0]) < 0.3 && v.land.every((p, i) => d(p) <= T.GUN_SCATTER + 0.3 && v.land.every((q, j) => i === j || Math.hypot(p[0] - q[0], p[1] - q[1]) >= T.GUN_APART - 0.3))
            && miss(v) <= T.GUN_SPREAD + 0.6 && v.vz === 0 && v.warned >= T.GUN_WARN - 0.05 && Math.abs(v.near - v.dist) < 0.5;
    }) && vs.filter(v => miss(v) < 1.5).length > vs.length * 0.15 && vs.filter(v => miss(v) > 3).length > vs.length * 0.1,
        'A gunner warns, then as it passes the squad fires its walnuts, one at a spot near the sleigh and the rest scattered about it, standing where they were let go (' + vs.length + ')');
    const rs = [...rings.values()];
    assert(rs.length >= 4 && fixed && rs.every(r => r.list.length === r.waves && T.WAVES.includes(r.waves) && r.warned >= T.GUN_WARN - 0.05 && Math.abs(r.near - r.dist) < 0.5
        && r.list.every((h, i) => h.vz === 0 && h.seen.x === r.list[0].seen.x && h.seen.y === r.list[0].seen.y && h.seen.time === r.list[0].seen.time && near(h.seen.r / r.list[0].seen.r, T.WAVE_RATIO[r.waves][i]) && near(h.grow / r.list[0].grow, T.WAVE_RATIO[r.waves][i])))
        && rs.every(r => r.waves === 1 || near(T.WAVE_RATIO[r.waves][r.waves - 1], 1.5)) && T.WAVES.every(n => rs.some(r => r.waves === n)),
        'A musician blows one ring, or two at once once hurt, round its trumpet, the outer half as wide again as the inner, widening together, standing where they were let go (' + rs.length + ')');
    assert(chargers.length >= 3 && steered && chargers.every(h => h.formation || h.leaving || (h.homing && h.level)), 'A charger rides at the sleigh from far off, steering after it across (' + chargers.length + ')');
    const done = walls.filter(w => w.row);
    assert(done.length >= 2 && !spawnedInWall && !firedInWall && done.every(w => {
        const xs = w.row.xs, gaps = xs.slice(1).map((x, i) => [xs[i], x]).filter(([p, q]) => q - p > T.WALL_STEP + 1e-6), [g0, g1] = gaps.length === 1 ? gaps[0] : [0, 0];
        return w.row.charging && w.row.warned && w.row.z.every(z => Math.abs(z - (w.row.dist - 6)) < 1) && gaps.length === 1 && Math.abs(g1 - g0 - 2 * T.SOLDIER_HALF - T.WALL_GAP[w.hurt ? 1 : 0]) < 1e-6
            && g0 + T.SOLDIER_HALF >= -C.X_MAX - 1e-6 && g1 - T.SOLDIER_HALF <= C.X_MAX + 1e-6 && xs[0] <= -C.X_MAX && xs[xs.length - 1] >= C.X_MAX && Math.abs((g0 + g1) / 2 - w.x0) <= T.WALL_REACH + 0.5
            && xs.slice(1).every((x, i) => x - xs[i] > T.WALL_STEP - 1e-6) && T.WALL_STEP - 2 * T.SOLDIER_HALF < 2 * C.HALF_W;
    }), 'Its walls: no new soldiers but fill-ins and nothing fired meanwhile, a row right across in front of the squad with one gap inside the band, the charge sounded once it is formed, charging at the sleigh (' + done.length + ')');
    const sent = leavers.filter(l => l.since < run.time - 4);
    assert(sent.length >= 3 && sent.every(l => l.gone && l.gone - l.since < 4 && l.hidden && !l.stalled),
        'Soldiers not needed in a wall fly off to the side without stopping until out of sight, then are gone (' + sent.length + ')');
    assert(bursts.length >= 12 && bursts.every(v => v.nuts.length === T.BURST && v.nuts.every((n, i) => Math.abs(Math.hypot(n.land[0] - n.at[0], n.land[1] - n.at[1]) - Math.abs(i - (T.BURST - 1) / 2) * T.BURST_SPREAD) < 0.4 && Math.hypot(n.at[0] - n.sleigh[0], n.at[1] - n.sleigh[1]) < 0.6) && T.BURST_SPREAD < 2 * (T.GOLD_R + C.HALF_W))
        && shooters.every((w, i) => !i || w !== shooters[i - 1]) && new Set(shooters).size === 3,
        'Its golden walnuts come ' + T.BURST + ' at a time in a row through where the sleigh was, the three taking turns (' + bursts.length + ')');
    const bot = expert(6);
    stepUntil(run, () => bot(run), () => { run.hp = C.HP; return !run.boss || run.boss.kind !== 'mechSoldiers'; }, 'the mech soldier squad falling', 150);
}
// The mech bird squad (fifth on the second night, on open ground): its lanes of tin
// sparrows stack up to fill the band, LANES high and touching, each with LANE_HOLES
// openings LANE_HOLE across (narrower once hurt), sliding across at LANE_SLIDE (each lane
// the other way from the one under it), the openings ending up inside the band; its tin
// crows come in pairs, one from either side of the sleigh, steering after it until they
// commit, then flying straight; its moves reach the sleigh one after another, MB_GAP
// between, none together and nothing between them (no escort after the lanes); its tin owls'
// two searchlights make one for the sleigh, one for just ahead of it (SPOT_LEADS), no faster than
// SPOT_SPEED, for SPOT_TRACK (the first pair starting within SPOT_NEAR of it), stop for SPOT_LOCK,
// and both owls dive at once, each right at the light on its own side, DIVES such pairs at a time; like the bird squad it sends murmurations (lattices of tin starlings
// about their middle) and V formations of tin geese. An expert beats it.
{
    const run = S.create(5, 2);
    S.jumpToFight(run, run.route.findIndex(f => f.name === 'mechBirds'));
    run.keepSafe = true;
    const waves = new Map(), crows = [], flights = new Set(), lattices = new Map(), spots = new Map(), dives = [], arrivals = new Map(), timed = new Set();
    let straight = true, loose = false;
    stepUntil(run, () => ({ aim: { x: Math.sin(run.time * 0.9) * 12, y: S.band(run)[0] + 11 + Math.cos(run.time * 0.7) * 6 } }), () => {
        const b = run.boss;
        if (!b) return false;
        const hurt = b.hp <= b.max / 2, at = [Math.max(-C.X_MAX, Math.min(C.X_MAX, run.x)), Math.max(S.band(run)[0], Math.min(S.band(run)[1], run.y))];
        timeArrivals(run, b, timed, arrivals);
        if (b.spot) {
            const s = spots.get(b.spot.id) || { paths: b.spot.lights.map(() => []), hurt };
            const ons = T.SPOT_LEADS.map(lead => [Math.max(-C.X_MAX, Math.min(C.X_MAX, run.x + run.vx * lead)), Math.max(S.band(run)[0], Math.min(S.band(run)[1], run.y + run.vy * lead))]);
            b.spot.lights.forEach((l, i) => {
                s.paths[i].push({ time: b.time, x: l.x, y: l.y, locked: b.time >= b.spot.lockAt, sleigh: at, ons, mark: T.spotMarks(run, b.spot.lights)[i] });
            });
            spots.set(b.spot.id, s);
        }
        for (const h of run.hazards) {
            if (h.kind === 'flock' && !h.seen) {
                h.seen = true;
                const w = waves.get(h.wave) || { parts: [], hurt, band: S.band(run), t: (h.z - run.z) / (run.speed - h.vz) };
                w.parts.push(Object.assign({}, h)); waves.set(h.wave, w);
            }
            if (h.crow) {
                if (!h.seen) { h.seen = true; crows.push({ h, time: b.time, side: h.crow, sleigh: at, x: h.x }); }
                if (h.z - run.z <= h.commit) { if (!h.line) h.line = [h.vx, h.vy]; else if (h.line[0] !== h.vx || h.line[1] !== h.vy) straight = false; }
            }
            if (h.dive !== undefined && !h.seen) { h.seen = true; const t = (h.z - run.z) / (run.speed - h.vz); dives.push({ h, time: b.time, from: Math.hypot(h.x - b.x - Math.sign(h.x - b.x) * T.OWL_AT[0], h.y - b.y - T.OWL_AT[1]), side: Math.sign(h.x - b.x), land: [h.x + h.vx * t, h.y + h.vy * t] }); }
            if (h.kind === 'squadbird' && !h.seen) {
                h.seen = true; flights.add((h.cloud ? 'cloud ' : 'vee ') + h.bird);
                if (h.cloud && (h.wx || !h.lattice)) loose = true;
                if (h.cloud) { const l = lattices.get(h.cloud) || []; l.push({ x: h.cx + h.drift[0] * (h.z - run.z) / (run.speed - h.vz), y: h.cy + h.drift[1] * (h.z - run.z) / (run.speed - h.vz), heading: h.heading }); lattices.set(h.cloud, l); }
            }
        }
        b.hp = Math.min(b.hp, b.max * (b.time >= 75 ? 0.4 : 0.8));
        return b.time > 150;
    }, 'a hundred and fifty seconds of the mech bird squad (its searchlight, the rarest of its moves, a few times)', 170);
    assert(run.boss.kind === 'mechBirds' && !run.route[run.fight].over, 'The mech bird squad fights on open ground');
    const ws = [...waves.values()];
    const ls = [...lattices.values()], centred = (l, k) => Math.abs(l.reduce((s, p) => s + p[k], 0) / l.length - (Math.max(...l.map(p => p[k])) + Math.min(...l.map(p => p[k]))) / 2) < 1e-6;
    assert(['cloud mechstarling', 'vee mechgoose'].every(k => flights.has(k)) && flights.size === 2 && !loose
        && ls.length >= 10 && ls.every(l => l.length === 15 && centred(l, 'x') && centred(l, 'y')),
        'Like the bird squad, it sends murmurations (a rigid lattice of 15 tin starlings about its middle) and V formations of tin geese (' + [...flights].join(', ') + ')');
    assert(ws.length >= 3 && ws.some(w => w.hurt) && ws.every(w => {
        const h = (w.band[1] - w.band[0]) / T.LANES, lanes = [...Array(T.LANES).keys()].map(k => w.parts.filter(p => p.lane === k).sort((p, q) => p.x - q.x));
        return lanes.every((l, k) => {
            const want = T.LANE_HOLE[w.hurt ? 1 : 0], holes = l.slice(1).map((p, i) => ({ wide: (p.x - p.hx) - (l[i].x + l[i].hx), mid: (l[i].x + l[i].hx + p.x - p.hx) / 2 + l[0].vx * w.t }));
            return l.length === T.LANE_HOLES + 1 && l[0].tin && near(l[0].y, w.band[0] + h * (k + 0.5)) && l[0].hy >= h / 2 && Math.abs(l[0].vx) === T.LANE_SLIDE[w.hurt ? 1 : 0]
                && holes.every((o, i) => near(o.wide, want) && Math.abs(o.mid - l[0].holesAt[i]) < 0.3 && Math.abs(l[0].holesAt[i]) <= C.X_MAX - want / 2 + 1e-9 && (!i || l[0].holesAt[i] - l[0].holesAt[i - 1] >= want + T.LANE_APART - 1e-9))
                && l[0].x - l[0].hx < -C.X_MAX - 2 && l[l.length - 1].x + l[l.length - 1].hx > C.X_MAX + 2
                && (k === 0 || Math.sign(lanes[k - 1][0].vx) !== Math.sign(l[0].vx));
        });
    }), 'Its lanes fill the band, each with ' + T.LANE_HOLES + ' openings that slide across, the other way from the next, and end up inside the band apart (' + ws.length + ' waves)');
    const pairs = crows.filter((c, i) => i && c.side === 1 && crows[i - 1].side === -1 && c.time - crows[i - 1].time < T.CROW_PAIR + DT + 1e-6);
    assert(crows.length >= 10 && straight && pairs.length >= 5 && crows.every(c => c.h.bird === 'mechcrow' && c.h.r === T.CROW_R && Math.sign(c.x - c.sleigh[0]) === c.side && c.h.lead <= T.CROW_LEAD),
        'Its tin crows come in pairs, one from either side of the sleigh, steering after it, then flying straight once they commit (' + crows.length + ' crows, ' + pairs.length + ' pairs)');
    // Each light makes for its mark no faster than SPOT_SPEED, then both stand still, red, for
    // SPOT_LOCK before both owls dive, each right at the light on its own side from its own
    // place, so that their ways never cross; a run of DIVES (the last cut off by the end left out).
    const ss = [...spots.entries()].filter(([id]) => !run.boss.spot || Math.floor(id / 10) !== Math.floor(run.boss.spot.id / 10));
    assert(ss.length >= 5 && ss.every(([id, s]) => {
        const lock = s.paths[0].findIndex(q => q.locked), pair = dives.filter(d => d.h.dive === id).sort((p, q) => p.side - q.side), still = s.paths.map(p => p[lock]).sort((p, q) => p.x - q.x);
        return lock > 0 && s.paths.length === 2 && pair.length === 2 && pair[0].time === pair[1].time && pair.every((d, k) => d.side === (k ? 1 : -1) && d.from < 1.5 && Math.hypot(d.land[0] - still[k].x, d.land[1] - still[k].y) < 0.3 && d.h.bird === 'mechowl' && d.h.r === T.MECH_OWL_R)
            && s.paths.every(p => p.slice(1, lock + 1).every((q, i) => Math.hypot(q.x - p[i].x, q.y - p[i].y) <= T.SPOT_SPEED * DT + 1e-9) && p.slice(lock).every(q => q.x === p[lock].x && q.y === p[lock].y)
                && (id % 10 || Math.hypot(p[0].x - p[0].sleigh[0], p[0].y - p[0].sleigh[1]) <= T.SPOT_NEAR + 1e-6))
            && Math.abs(s.paths[0][lock].time - s.paths[0][0].time - T.SPOT_TRACK) < DT + 1e-6 && pair[0].time - s.paths[0][lock].time >= T.SPOT_LOCK - DT - 1e-6 && pair[0].time - s.paths[0][lock].time < T.SPOT_LOCK + DT + 1e-6;
    }), 'Its tin owls\' two searchlights follow the sleigh, slower than it flies, then stop and both owls dive at once, the left one at the left light and the right one at the right (' + ss.length + ' pairs)');
    // One makes for the sleigh, one for where it will be SPOT_LEAD on, so neither stopping nor
    // flying straight on is an escape: for one flying slower than the lights, there by the time
    // they stop (but for a late start).
    // Kept SPOT_APART across, they still take in both.
    const last = (s, k) => s.paths[k][s.paths[k].findIndex(p => p.locked) - 1];
    const there = ss.filter(([, s]) => [0, 1].every(k => { const q = last(s, k); return Math.hypot(q.x - q.mark[0], q.y - q.mark[1]) < 0.5; }));
    const taken = [0, 1].map(m => there.filter(([, s]) => [0, 1].some(k => { const q = last(s, k); return Math.hypot(q.x - q.ons[m][0], q.y - q.ons[m][1]) < T.SPOT_R - 0.3; })).length);
    assert(T.SPOT_LEADS[0] === 0 && T.SPOT_LEADS[1] > 0.3 && there.length >= 0.75 * ss.length && taken.every(n => n === there.length), 'One searchlight takes in the sleigh, the other where it is heading (' + taken.join(' and ') + ' of ' + there.length + ', ' + ss.length + ' in all)');
    assert(there.every(([, s]) => Math.abs(last(s, 0).x - last(s, 1).x) > T.SPOT_APART - 1) && ss.every(([, s]) => s.paths[0].every((p, i) => Math.sign(p.x - s.paths[1][i].x) === Math.sign(s.paths[0][0].x - s.paths[1][0].x))), 'The two searchlights stop side by side and never cross');
    assert(T.DIVE_BACK + (T.SQUAD_DIST + T.SQUAD_SWAY + T.OWL_AT[2]) / T.DIVE_CLOSING < T.SPOT_TRACK + T.SPOT_LOCK, 'Both owls are back in place before the next dive');
    const runs = new Map();
    ss.forEach(([id]) => runs.set(Math.floor(id / 10), (runs.get(Math.floor(id / 10)) || 0) + 1));
    assert(runs.size >= 2 && [...runs.values()].every(n => T.DIVES.includes(n)), 'They dive ' + T.DIVES.join(' or ') + ' times a run (' + [...runs.values()].join(', ') + ')');
    oneAfterAnother(arrivals, T.MB_GAP, 'the mech bird squad');
    const bot = expert(5);
    stepUntil(run, () => bot(run), () => { run.hp = C.HP; return !run.boss || run.boss.kind !== 'mechBirds'; }, 'the mech bird squad falling', 150);
}
// Krampus (second on the third night, on open ground with the forest village at a distance): his
// chains hang from above the band, long enough to sweep all of it, swinging CHAIN_AMP
// either way of straight down (two at once once hurt, swinging opposite ways); his
// cowbells fly at where the sleigh was as each left, or a little along its way; his birch switch lashes RODS rods
// fanned evenly over a quarter turn from a corner just outside the band, right across
// it, never the same corner twice running. An expert beats him.
{
    const run = S.create(6, 3);
    S.jumpToFight(run, run.route.findIndex(f => f.name === 'krampus'));
    run.keepSafe = true;
    const chains = [], bells = [], lashes = new Map();
    let swingOut = false;
    stepUntil(run, () => ({ aim: { x: Math.sin(run.time * 0.9) * 12, y: S.band(run)[0] + 11 + Math.cos(run.time * 0.7) * 6 } }), () => {
        const b = run.boss;
        if (!b) return false;
        for (const h of run.hazards) {
            if (h.kind === 'chain') {
                if (Math.abs(h.turn - h.swing.mid) > T.CHAIN_AMP + 1e-9) swingOut = true;
                if (!h.seen) { h.seen = true; chains.push({ h, band: S.band(run), hurt: b.hp <= b.max / 2, at: b.time }); }
            }
            if (h.kind === 'bell' && !h.seen) { h.seen = true; const t = (h.z - run.z) / (run.speed - h.vz); bells.push({ land: [h.x + h.vx * t, h.y + h.vy * t], at: [Math.max(-C.X_MAX, Math.min(C.X_MAX, run.x)), Math.max(S.band(run)[0], Math.min(S.band(run)[1], run.y))], ahead: Math.hypot(run.vx, run.vy) * T.BELL_LEAD }); }
            if (h.kind === 'birch' && !h.seen) { h.seen = true; lashes.set(h.lash, (lashes.get(h.lash) || { rods: [], band: S.band(run) })); lashes.get(h.lash).rods.push(Object.assign({}, h)); }
        }
        b.hp = Math.min(b.hp, b.max * (b.time >= 45 ? 0.4 : 0.8));
        return b.time > 90;
    }, 'ninety seconds of Krampus', 110);
    assert(run.boss.kind === 'krampus' && !run.route[run.fight].over && S.stages[run.stage].id === 'forest', 'Krampus fights on open ground, after the forest village');
    assert(chains.length >= 4 && !swingOut && chains.every(({ h, band }) => h.swing.py > band[1] && h.swing.py - 2 * h.len < band[0] && Math.abs(h.swing.mid + Math.PI / 2) < 1e-9 && h.swing.amp === T.CHAIN_AMP)
        && chains.filter(c => c.hurt).some((c, i, all) => all.some(o => o !== c && o.at === c.at && near(Math.abs(o.h.swing.ph - c.h.swing.ph), Math.PI))),
        'His chains hang from above the band, sweeping all of it, swinging either way of straight down; two at once, opposite ways, once hurt (' + chains.length + ')');
    assert(bells.length >= 8 && bells.every(c => Math.hypot(c.land[0] - c.at[0], c.land[1] - c.at[1]) < c.ahead + 0.5), 'His cowbells fly at where the sleigh was, or a little along its way (' + bells.length + ')');
    const ls = [...lashes.values()], corner = l => Math.sign(l.rods[0].hub[0]) + ',' + (l.rods[0].hub[1] < l.band[0] ? 'low' : 'high');
    assert(ls.length >= 4 && ls.every(l => {
        const r = l.rods, a = r.map(h => Math.atan2(h.ay, h.ax));
        return r.length === T.RODS && r.every(h => h.hub[0] === r[0].hub[0] && h.hub[1] === r[0].hub[1] && near(h.x, h.hub[0] + h.ax * h.len) && near(h.y, h.hub[1] + h.ay * h.len))
            && Math.abs(r[0].hub[0]) > C.X_MAX && (r[0].hub[1] < l.band[0] || r[0].hub[1] > l.band[1]) && 2 * r[0].len > Math.hypot(2 * C.X_MAX, l.band[1] - l.band[0])
            && a.slice(1).every((v, i) => near(Math.atan2(Math.sin(v - a[i]), Math.cos(v - a[i])), Math.PI / 2 / T.RODS));
    }) && ls.every((l, i) => !i || corner(l) !== corner(ls[i - 1])), 'His birch switch lashes rods fanned evenly from a corner outside the band, right across it, never the same corner twice running (' + ls.length + ')');
    const bot = expert(6);
    stepUntil(run, () => bot(run), () => { run.hp = C.HP; return !run.boss || run.boss.kind !== 'krampus'; }, 'Krampus falling', 150);
}
// The raging Yule Cat (third on the third night, over the town): it bounds along the rooftops;
// its pounce stops GRAB_DIST short and grabs right at where the sleigh was as it
// crouched, never reaching past it, then backs off home; it pounces less often than it
// does anything else and never bats yarn; bristling, it shoots rings of NEEDLES needles
// evenly round from the middle of its body, each ring spreading to arrive round it through
// about where the sleigh was as it fired (within BRISTLE_OFF, BRISTLE_MIN round at the least), BRISTLE_RINGS of them
// BRISTLE_AGAIN apart; a spire it strikes is gone, its blocks coming from where it stood
// in a column about where the sleigh was; a swipe is its lines parallel scratches its gap
// apart (CATS), the middle one near the sleigh, fierce, two swipes at different slants
// (three once hurt). An expert beats it.
{
    const run = S.create(5, 3), claws = T.CATS.rageCat.claw;
    S.jumpToFight(run, run.route.findIndex(f => f.name === 'rageCat'));
    run.keepSafe = true;
    const pounces = [], swipes = new Map(), spires = [], picks = {}, rings = new Map();
    let standing = [], yarn = false, tame = false, roofs = 0, pounce = null, closest = Infinity, homeAgain = 0;
    stepUntil(run, () => ({ aim: { x: Math.sin(run.time * 0.9) * 12, y: S.band(run)[0] + 11 + Math.cos(run.time * 0.7) * 6 } }), () => {
        const b = run.boss;
        if (!b) return false;
        if (b.bristle && b.bristle.n === undefined) b.bristle.n = b.bristle.left;
        b.hp = Math.min(b.hp, b.max * (b.time >= 45 ? 0.4 : 0.8));
        roofs = Math.max(roofs, b.base);
        closest = Math.min(closest, b.dist);
        if (b.last && b.last !== picks.was) { picks[b.last] = (picks[b.last] || 0) + 1; picks.was = b.last; }
        if (b.charge === 'warn' && !pounce) pounce = { at: { x: b.target.x, y: b.target.y }, off: Math.hypot(b.target.x - Math.max(-C.X_MAX, Math.min(C.X_MAX, run.x)), b.target.y - Math.max(S.band(run)[0], Math.min(S.band(run)[1], run.y))) };
        if (b.charge === 'grab' && pounce && !pounce.grab) { pounce.grab = { dist: b.dist, x: b.x, y: b.y + T.CAT_MID }; pounces.push(pounce); }
        if (!b.charge && pounce && pounce.grab) { if (b.dist === T.CAT_DIST) homeAgain++; pounce = null; }
        for (const h of run.hazards) {
            if (h.kind === 'yarn') yarn = true;
            if (h.kind === 'needle' && !h.seen) {
                h.seen = true;
                const t = (h.z - run.z) / (run.speed - h.vz), r = rings.get(h.ring) || { needles: [], sleigh: [Math.max(-C.X_MAX, Math.min(C.X_MAX, run.x)), Math.max(S.band(run)[0], Math.min(S.band(run)[1], run.y))], cat: [b.x, b.y + T.CAT_MID], time: b.time, n: b.bristle && b.bristle.n, warned: b.bristle && b.time - b.bristle.start };
                r.needles.push({ from: h.from, land: [h.x + h.vx * t, h.y + h.vy * t] }); rings.set(h.ring, r);
            }
            if (h.kind === 'spireblock' && !h.seen) {
                const all = run.hazards.filter(o => o.kind === 'spireblock' && !o.seen), t = (h.z - run.z) / (run.speed - h.vz), x0 = Math.max(-C.X_MAX, Math.min(C.X_MAX, run.x));
                const lost = standing.filter(p => !run.pillars.includes(p) && p.z > run.z + 5);
                all.forEach(o => { o.seen = true; });
                spires.push({ n: all.length, gone: lost.length === 1 && Math.abs(lost[0].x - h.x) < 1 && Math.abs(lost[0].z - 1 - h.z) < 0.5, together: all.every(o => Math.abs(o.x - h.x) < 1 && o.z === h.z),
                    column: all.every(o => Math.abs(o.x + o.vx * t - x0) <= 1.5), up: all.map(o => o.y + o.vy * t).sort((p, q) => p - q) });
            }
            if (h.kind === 'claw' && !h.seen) {
                h.seen = true;
                if (!h.fierce) tame = true;
                const key = Math.atan2(h.ay, h.ax).toFixed(6) + ':' + Math.round(b.time * 10), s = swipes.get(key) || { lines: [], at: [Math.max(-C.X_MAX, Math.min(C.X_MAX, run.x)), Math.max(S.band(run)[0], Math.min(S.band(run)[1], run.y))], time: b.time };
                s.lines.push(Object.assign({}, h)); swipes.set(key, s);
            }
        }
        standing = run.pillars.filter(p => p.kind === 'spire');
        return b.time > 90;
    }, 'ninety seconds of the raging Yule Cat', 110);
    assert(run.boss.kind === 'rageCat' && run.route[run.fight].over && S.stages[run.stage].id === 'town', 'The raging Yule Cat fights over the town');
    assert(roofs > 3, 'It bounds along the rooftops (up to ' + roofs.toFixed(1) + ')');
    assert(pounces.length >= 2 && pounces.every(p => p.off < 0.5 && near(p.grab.dist, T.GRAB_DIST) && Math.abs(p.grab.x - p.at.x) < 1e-6 && Math.abs(p.grab.y - p.at.y) < 1e-6)
        && closest >= T.GRAB_DIST - 1e-9 && homeAgain >= pounces.length - 1, 'Its pounce grabs at where the sleigh was as it crouched, from just in front, then it backs off home (' + pounces.length + ')');
    assert((picks.pounce || 0) < Math.min(picks.bristle || 0, picks.spire || 0, picks.claw || 0) && !picks.yarn && !yarn, 'It pounces less often than it does anything else, and never bats yarn (' + JSON.stringify(picks) + ')');
    // Each ring: its needles all from the middle of the cat's body, evenly round, landing on
    // a circle round where they came from through about where the sleigh was; the rings of
    // one bristle BRISTLE_AGAIN apart, after its warning.
    const rs = [...rings.values()], bristles = [];
    rs.forEach(r => { const last = bristles[bristles.length - 1], gap = last && r.time - last[last.length - 1].time; if (last && gap > T.BRISTLE_AGAIN - 1e-6 && gap < T.BRISTLE_AGAIN + DT + 1e-6) last.push(r); else bristles.push([r]); });
    assert(rs.length >= 6 && rs.every(r => {
        const c = r.needles[0].from, radii = r.needles.map(n => Math.hypot(n.land[0] - c[0], n.land[1] - c[1])), angles = r.needles.map(n => Math.atan2(n.land[1] - c[1], n.land[0] - c[0]));
        const reach = Math.hypot(r.sleigh[0] - c[0], r.sleigh[1] - c[1]);
        return r.needles.length === T.NEEDLES && r.needles.every(n => near(n.from[0], c[0]) && near(n.from[1], c[1])) && near(c[0], r.cat[0]) && near(c[1], r.cat[1])
            && radii.every(d => near(d, radii[0])) && Math.abs(radii[0] - Math.max(T.BRISTLE_MIN, reach)) <= T.BRISTLE_OFF + 0.3
            && angles.every((a, i) => !i || Math.abs(Math.cos(a - angles[i - 1]) - Math.cos(2 * Math.PI / T.NEEDLES)) < 1e-6);
    }) && bristles.every(s => s[0].warned >= T.BRISTLE_WARN - 1e-6 && s.length === s[0].n) && T.BRISTLE_RINGS.every(n => bristles.some(s => s.length === n)),
        'Bristling, it shoots rings of needles evenly round from the middle of its body, each through about where the sleigh was (' + rs.length + ' in ' + bristles.length + ')');
    assert(spires.length >= 2 && spires.every(s => s.n === T.SPIRE_CHUNKS && s.gone && s.together && s.column && s.up[s.n - 1] - s.up[0] > (T.SPIRE_CHUNKS - 2) * T.SPIRE_GAP * 0.85 - 1),
        'A spire it strikes breaks off and comes in blocks from where it stood, a column about where the sleigh was (' + spires.length + ')');
    const ss = [...swipes.values()];
    assert(ss.length >= 4 && ss.every(s => {
        const a = s.lines[0], offs = s.lines.map(l => (l.y - s.at[1]) * a.ax - (l.x - s.at[0]) * a.ay).sort((p, q) => p - q), mid = (offs[0] + offs[offs.length - 1]) / 2;
        return s.lines.length === claws.lines[0] && s.lines.every(l => l.ax === a.ax && l.ay === a.ay) && offs.every((o, i) => !i || near(o - offs[i - 1], claws.gap)) && Math.abs(mid) <= T.CLAW_NEAR + 0.4;
    }) && !tame, 'A swipe is fierce parallel scratches evenly apart, the middle one near the sleigh (' + ss.length + ')');
    const bot = expert(5);
    stepUntil(run, () => bot(run), () => { run.hp = C.HP; return !run.boss || run.boss.kind !== 'rageCat'; }, 'the raging Yule Cat falling', 150);
}
// The playful Yule Cat (second on the second night, over the forest village): it never
// pounces; mostly yarn, bouncing straight up and down, and webs of yarn, five to seven strands
// pulled right across the band and on past it, picked evenly among all lines crossing it; its swipes are always one claw,
// rarer than either and never fierce; landing by one of the forest's giant pines, it shoves it over: the
// pine is gone and in its place one falls about its foot on the ground toward the middle,
// down before it gets here. An expert beats it.
{
    const run = S.create(7, 2), c = T.CATS.yuleCat, webs = new Map(), swipes = new Map(), picks = {}, trees = [];
    S.jumpToFight(run, run.route.findIndex(f => f.name === 'yuleCat'));
    run.keepSafe = true;
    let charged = false, bounced = false, sideways = false, fierce = false;
    stepUntil(run, () => ({ aim: { x: Math.sin(run.time * 0.9) * 12, y: S.band(run)[0] + 11 + Math.cos(run.time * 0.7) * 6 } }), () => {
        const b = run.boss;
        if (!b) return false;
        b.hp = Math.min(b.hp, b.max * (b.time >= 45 ? 0.4 : 0.8));
        if (b.charge) charged = true;
        if (b.last && b.last !== picks.was) { picks[b.last] = (picks[b.last] || 0) + 1; picks.was = b.last; }
        const at = [Math.max(-C.X_MAX, Math.min(C.X_MAX, run.x)), Math.max(S.band(run)[0], Math.min(S.band(run)[1], run.y))];
        for (const h of run.hazards) {
            if (h.kind === 'yarn') { if (h.vx) sideways = true; if (h.lastVy < 0 && h.vy > 0) bounced = true; h.lastVy = h.vy; }
            if (h.kind === 'fallentree' && !h.fell) {
                h.fell = true;
                trees.push({ gone: !run.pillars.some(p => p.kind === 'tree' && p.x === h.fall.px && p.z === h.z), h });
            }
            if (h.kind === 'fallentree' && !h.seen && h.z - run.z <= h.fall.done) { h.seen = true; trees.find(t => t.h === h).down = Object.assign({}, h); }
            if (h.seen) continue;
            if (h.kind === 'strand') { h.seen = true; const k = Math.round(b.time * 10), w = webs.get(k) || { strands: [], at, hurt: b.hp <= b.max / 2, band: S.band(run) }; w.strands.push(Object.assign({}, h)); webs.set(k, w); }
            if (h.kind === 'claw') { h.seen = true; if (h.fierce) fierce = true; const k = Math.atan2(h.ay, h.ax).toFixed(6) + ':' + Math.round(b.time * 10); swipes.set(k, (swipes.get(k) || []).concat(h)); }
        }
        return b.time > 90;
    }, 'ninety seconds of the Yule Cat', 110);
    assert(run.boss.kind === 'yuleCat' && run.route[run.fight].over && S.stages[run.stage].id === 'forest', 'The Yule Cat fights over the forest village');
    assert(!charged && !picks.pounce && Math.min(picks.yarn || 0, picks.web || 0) > (picks.claw || 0) && !fierce && bounced && !sideways,
        'Playful, it never pounces; its yarn bounces straight up and down; yarn and webs each come more often than its claws, which are never fierce (' + JSON.stringify(picks) + ')');
    const ws = [...webs.values()];
    // Each strand crosses the band and runs WEB_OVER on past it at both ends (its ends just
    // outside the band, where the line leaves it).
    const outside = (w, p) => Math.max(Math.abs(p[0]) - C.X_MAX, w.band[0] - p[1], p[1] - w.band[1]);
    assert(ws.length >= 3 && ws.every(w => w.strands.length >= c.webs[w.hurt ? 1 : 0][0] && w.strands.length <= c.webs[w.hurt ? 1 : 0][1] && w.strands.every(s => [1, -1].every(e => {
        const end = [s.x + e * s.ax * s.len, s.y + e * s.ay * s.len], edge = [s.x + e * s.ax * (s.len - T.WEB_OVER), s.y + e * s.ay * (s.len - T.WEB_OVER)];
        return outside(w, end) > 0 && Math.abs(outside(w, edge)) < 1e-6;
    }))) && ws.some(w => w.strands.length >= 6), 'Its webs of yarn: five to seven strands, each right across the band and on past it (' + ws.map(w => w.strands.length).join('') + ')');
    // No strand runs beside another, within WEB_NEAR of it, for more than WEB_BESIDE of its
    // way across the band (measured here step by step along it), in play or in a thousand
    // webs of the most strands; and every spot of the band is still crossed about as often
    // as any other, the middle, the edges and the corners alike.
    {
        let seed = 7;
        const rng = () => (seed = seed * 16807 % 2147483647) / 2147483647, band = [19, 41], spots = [[0, 30], [-15, 24], [15, 36], [-20, 21], [20, 39], [0, 20], [21, 30]], hits = spots.map(() => 0);
        const off = (l, x, y) => Math.abs((x - l.x) * l.ay - (y - l.y) * l.ax), STEP = 0.1;
        const beside = (l, m) => { const half = l.len - T.WEB_OVER; let n = 0; for (let d = -half + STEP / 2; d < half; d += STEP) if (off(m, l.x + l.ax * d, l.y + l.ay * d) < T.WEB_NEAR) n++; return n * STEP; };
        const closest = web => Math.max(...web.flatMap(l => web.filter(m => m !== l).map(m => beside(l, m))));
        const most = c.webs[1][1], many = Array.from({ length: 3000 }, () => T.webLines(rng, band, most));
        const played = Math.max(...ws.map(w => closest(w.strands))), made = Math.max(...many.slice(0, 1000).map(closest));
        assert(Math.max(played, made) <= T.WEB_BESIDE + 2 * STEP, 'No two strands of a web run side by side for long (within ' + T.WEB_NEAR + ' for ' + played.toFixed(1) + ' in play, ' + made.toFixed(1) + ' over a thousand webs)');
        many.forEach(web => web.forEach(l => spots.forEach((p, k) => { if (off(l, p[0], p[1]) < 2) hits[k]++; })));
        assert(Math.max(...hits) < 1.2 * Math.min(...hits), 'Its strands cross every spot of the band about as often (' + hits.map(n => (n / many.length / most * 100).toFixed(1) + '%').join(' ') + ')');
    }
    const sw = [...swipes.values()].map(l => l.length);
    assert(sw.length >= 2 && sw.every(n => n === 1), 'Its swipes are always one claw (' + sw.join('') + ')');
    const fell = trees.filter(t => t.down);
    assert(fell.length >= 1 && fell.every(({ gone, h, down }) => gone && down.fall.py === 0 && Math.abs(down.turn - down.fall.to) < 1e-9 && near(down.len, h.len)
        && (down.fall.px > 0 ? down.turn > Math.PI / 2 : down.turn < Math.PI / 2) && Math.min(down.turn, Math.PI - down.turn) >= T.TOPPLE_LIE[0] - 1e-9 && Math.min(down.turn, Math.PI - down.turn) <= T.TOPPLE_LIE[1] + 1e-9),
        'A giant pine it lands by goes over about its foot toward the middle, down before it gets here (' + fell.length + ')');
    const bot = expert(7);
    stepUntil(run, () => bot(run), () => { run.hp = C.HP; return !run.boss || run.boss.kind !== 'yuleCat'; }, 'the Yule Cat falling', 150);
}
// The gingerbread man (third on the second night, over open snow): his three sweets come
// each on its own clock, so they cross one another; his little men come MINIS at a time,
// let go one after another over a few seconds about one spot, and sway about their lines
// as they come; his syrup (right hand) and cream (left) come in ribbons, drop after drop in
// order along a line through near where the sleigh was, too close together to slip between,
// two crossing once he is hurt; his small canes come one at a time, unevenly and often, each flying in straight to spin, either way, about a spot anywhere in the band, not at the sleigh.
{
    const run = S.create(8, 2);
    S.jumpToFight(run, run.route.findIndex(f => f.name === 'gingerbread'));
    const sways = new Map(), flocks = new Map(), canes = [], ribbons = new Map();
    let bent = false;
    stepUntil(run, () => ({ aim: { x: Math.sin(run.time * 1.1) * 10, y: S.band(run)[0] + 10 + Math.cos(run.time) * 4 } }), () => {
        const b = run.boss;
        if (!b) return false;
        run.hp = C.HP;
        b.hp = Math.min(b.hp, b.max * (b.time < 60 ? 0.9 : 0.4));
        const at = [Math.max(-C.X_MAX, Math.min(C.X_MAX, run.x)), Math.max(S.band(run)[0], Math.min(S.band(run)[1], run.y))];
        for (const h of run.hazards) {
            if (h.kind === 'gingerling') {
                const s = sways.get(h) || { xs: [], cx: h.cx }; s.xs.push(h.x); sways.set(h, s);
                if (!h.seen) { h.seen = true; const f = flocks.get(h.flock) || { at: [], cs: [] }; f.at.push(b.time); f.cs.push([h.cx, h.cy]); flocks.set(h.flock, f); }
            }
            if (h.kind === 'cane') {
                if (h.seen) { if (h.seen.vx !== h.vx || h.seen.vy !== h.vy) bent = true; continue; }
                const t = (h.z - run.z) / (run.speed - h.vz);
                h.seen = { vx: h.vx, vy: h.vy };
                canes.push({ h, land: [h.x + h.vx * t, h.y + h.vy * t], t, seen: b.time });
            }
            if ((h.kind === 'syrup' || h.kind === 'cream') && !h.seen) {
                h.seen = true;
                const t = (h.z - run.z) / (run.speed - h.vz), r = ribbons.get(h.ribbon) || { drops: [], at: h.at, slant: h.turn, start: b.time, sleigh: at, hurt: b.hp <= b.max / 2, kind: h.kind, hand: Math.sign(h.x - b.x) };
                r.drops.push({ rank: h.rank, land: [h.x + h.vx * t, h.y + h.vy * t], arrive: run.time + t }); ribbons.set(h.ribbon, r);
            }
        }
        return b.time > 100;
    }, 'a hundred seconds of the gingerbread man', 120);
    const swayed = [...sways.values()].filter(s => s.xs.length > 30);
    assert(swayed.length >= 16 && swayed.every(s => Math.max(...s.xs.map(x => Math.abs(x - s.cx))) <= T.MINI_SWAY[0] + T.MINI_JITTER[0] + 1e-6)
        && swayed.filter(s => Math.max(...s.xs) - Math.min(...s.xs) > T.MINI_SWAY[0]).length >= swayed.length * 0.9
        && new Set(swayed.map(s => Math.round(s.cx))).size >= 10, 'His little men flit about their lines, spread wide');
    const fs = [...flocks.values()].slice(0, -1);
    assert(fs.length >= 10 && fs.every(f => f.at.length === T.MINIS && f.at[f.at.length - 1] - f.at[0] > T.MINI_TIME * 0.6 && f.at[f.at.length - 1] - f.at[0] < T.MINI_TIME * 1.6
        && f.cs.every(c => f.cs.every(o => Math.abs(o[0] - c[0]) <= 2 * T.MINI_SPREAD[0] + 1e-6 && Math.abs(o[1] - c[1]) <= 2 * T.MINI_SPREAD[1] + 1e-6))),
        'His little men come ' + T.MINIS + ' at a time, let go one after another over a few seconds about one spot (' + fs.map(f => (f.at[f.at.length - 1] - f.at[0]).toFixed(1)).join(' ') + ')');
    // Canes: one at a time, unevenly, straight in, to spin about spots anywhere in the band or
    // just outside it, every half as likely as the other, not at the sleigh.
    const gaps = canes.slice(1).map((c, i) => c.seen - canes[i].seen), mean = gaps.reduce((p, q) => p + q, 0) / gaps.length, spread = Math.sqrt(gaps.reduce((p, q) => p + (q - mean) ** 2, 0) / gaps.length);
    const half = f => canes.filter(f).length / canes.length, mid = (S.band(run)[0] + S.band(run)[1]) / 2;
    assert(canes.length >= 70 && !bent && spread > mean * 0.25 && canes.every(c => Math.abs(c.land[0]) <= C.X_MAX + T.CANE_MARGIN + 0.5 && Math.abs(c.land[1] - mid) <= (S.band(run)[1] - S.band(run)[0]) / 2 + T.CANE_MARGIN + 0.5)
        && Math.abs(half(c => c.land[0] < 0) - 0.5) < 0.12 && Math.abs(half(c => c.land[1] < mid) - 0.5) < 0.12,
        'His canes come one at a time, unevenly, straight in, to spots spread evenly over the band (' + canes.length + ', ' + mean.toFixed(2) + ' ± ' + spread.toFixed(2) + ' s apart)');
    assert(canes.every(c => c.h.len === T.CANE_LEN && Math.abs(c.h.twirl) === T.CANE_SPIN) && canes.some(c => c.h.twirl > 0) && canes.some(c => c.h.twirl < 0), 'Each spins about its middle, either way');
    // Syrup: each ribbon's drops in order along its line through near where the sleigh was,
    // too close together to slip between; two crossing once he is hurt.
    const rs = [...ribbons.values()].filter(r => r.drops.length === T.SYRUP_DROPS);
    assert(rs.length >= 10 && rs.every(r => {
        const u = [Math.cos(r.slant), Math.sin(r.slant)], d = r.drops.sort((p, q) => p.rank - q.rank);
        return Math.hypot(r.at[0] - r.sleigh[0], r.at[1] - r.sleigh[1]) <= Math.SQRT2 * T.SYRUP_NEAR + 0.5
            && d.every(p => Math.abs((p.land[1] - r.at[1]) * u[0] - (p.land[0] - r.at[0]) * u[1]) <= T.SYRUP_WAVE + 0.3)
            && d.every((p, i) => !i || (p.arrive > d[i - 1].arrive && Math.hypot(p.land[0] - d[i - 1].land[0], p.land[1] - d[i - 1].land[1]) < 2 * (T.SYRUP_R + C.HALF_W)))
            && Math.abs(d[d.length - 1].arrive - d[0].arrive - T.SYRUP_TIME) < 0.1;
    }), 'His syrup and cream come in ribbons, drop after drop in order along a line through near where the sleigh was, too close to slip between (' + rs.length + ')');
    assert(rs.some(r => r.kind === 'syrup' && r.hand > 0) && rs.some(r => r.kind === 'cream' && r.hand < 0) && rs.every(r => r.hand === (r.kind === 'cream' ? -1 : 1)), 'Syrup from his right hand, cream from his left, each on its own clock');
    const partner = r => rs.find(o => o.kind === r.kind && Math.abs(o.start - r.start - T.SYRUP_CROSS) < 0.1), pairs = rs.filter(r => r.hurt && partner(r));
    assert(pairs.length >= 2 && pairs.every(r => Math.abs(Math.sin(partner(r).slant - r.slant)) >= 0.85 - 1e-9) && !rs.some(r => !r.hurt && partner(r)),
        'Once he is hurt, a second ribbon crosses the first (' + pairs.length + ')');
    // His sweets cross one another rather than taking turns.
    const starts = [...canes.map(c => ['canes', c.seen]), ...rs.map(r => [r.kind, r.start]), ...fs.map(f => ['minis', f.at[0]])].sort((p, q) => p[1] - q[1]);
    assert(starts.filter((s, i) => i && s[0] !== starts[i - 1][0] && s[1] - starts[i - 1][1] < 1.2).length >= 3, 'His sweets come on their own clocks, crossing one another');
    const bot = expert(8);
    stepUntil(run, () => bot(run), () => { run.hp = C.HP; return !run.boss || run.boss.kind !== 'gingerbread'; }, 'the gingerbread man falling', 120);
}
for (const [i, { boss: kind, stage }] of S.routeOf(1).entries()) {
    const run = S.create(21);
    S.jumpToFight(run, i);
    const bot = expert(stage + 1 + (kind === 'mechSnowman' ? 10 : 0));
    let t0 = null, down = null;
    while (!run.over && down === null && run.time < 320) {
        if (S.step(run, DT, bot(run)).some(e => e.type === 'bossDown')) down = run.time;
        if (run.boss && t0 === null) t0 = run.time;
        run.hp = C.HP;
    }
    assert(down !== null, kind + ' can be beaten');
    assert(down - t0 < 80 * (kind === 'dragon' ? 2 : 1), kind + ' falls in reasonable time (' + (down - t0).toFixed(1) + 's)');
}

// ---------------- Balance ----------------
// The ice dragon at dawn presses hardest of all the bosses on its second bar, for any
// dodger; its first bar a little harder than the black sleigh, but less than its second
// (the two dodgers together: either alone swings too much between seeds for a close call).
const casualPressure = bossPressure(casual), sloppyPressure = bossPressure(sloppy), both = casualPressure.map((p, i) => p + sloppyPressure[i]);
const dragon1 = fight('dragon 1'), dragon2 = fight('dragon 2'), rival = fight('rival'), night1 = FIGHTS.flatMap((f, i) => f[3] == null || f[3].night === 1 ? [i] : []);
assert(casualPressure[dragon2] === Math.max(...night1.map(i => casualPressure[i])) && sloppyPressure[dragon2] === Math.max(...night1.map(i => sloppyPressure[i])), 'The dragon presses hardest of the first night on its second bar');
assert(both[dragon1] > both[rival] && both[dragon1] < both[dragon2],
    'Its first bar presses harder than the black sleigh but less than its second (' + [rival, dragon1, dragon2].map(i => both[i].toFixed(2)).join(' < ') + ', both dodgers)');
// The second night's bosses made for it leave no spot safe to sit still in.
for (const kind of STRONG) {
    const row = night2Standard(onNight2(kind));
    assert(row.meets, 'The second night’s ' + kind + ' hits a sleigh that never moves, wherever it sits (' + row['never moving'] + ' vs ' + STILL_FLOOR + ', the least spot ' + row['least spot'] + ' vs ' + SPOT_FLOOR + ')');
}

const rows = balanceRows();
const cleared = rows.filter(r => r.cleared).length, casualDied = rows.filter(r => r['casual dead']).length;
for (const row of rows) {
    const seed = row.seed;
    assert(row.expert >= row.held + 0.5, `Seed ${seed}: playing well goes far further than holding the button (${row.expert} vs ${row.held})`);
    assert(row['held dead'], `Seed ${seed}: sitting still and holding the button does not survive`);
    // Holding the button while dodging well, against timing the same over the same stretch.
    if (seed <= 3) {
        const spam = play(seed, spammer(seed), 140).run, timed = play(seed, expert(seed), 140).run;
        row['spam/timed'] = spam.delivered + '/' + timed.delivered;
        assert(spam.delivered < timed.delivered * 0.4, `Seed ${seed}: holding the button delivers well under half of timing (${spam.delivered} vs ${timed.delivered})`);
    }
}
if (process.argv.includes('--table')) {
    console.table(rows);
    printPressure(casualPressure, sloppyPressure);
    printEscape(escape);
    console.log('Threat by height, floor to top (hits/min parked):');
    profiles.forEach((p, i) => console.log('  ' + S.stages[i].id.padEnd(9) + p.map(v => v.toFixed(1).padStart(5)).join('')));
}
assert(cleared >= 4, 'An expert clears the night on most seeds (' + cleared + '/6)');
assert(casualDied >= 3, 'A casual player falls before dawn at least half the time (' + casualDied + '/6 died)');
console.log('PASS: sleigh stages and bosses in order, each district flown till its presents bar fills (by grade), a heart after each district and boss, straight-line hazards, steering, the band rising with the rooftops, no safe height, always a way out, rings now and then from afar and from anywhere, misses reload longer, smoke, health and death, block walls, weak points, the beam, beaten bosses take their attacks down, four nights (six fights a night and five on the last, each over its district, open ground with the district at a distance or its arena, reached through a whiteout; stand-ins only on a preview; whole nights flown through), the dragon on its frozen lake, the second night’s bird squad (runs of small drifting murmurations of starlings broken by flocks of sparrows at the sleigh, V formations of geese, mobs of crows after the sleigh, silent swooping owls), playful Yule Cat (over the forest village: yarn bouncing straight up and down, webs of yarn, never a pounce), gingerbread man (little men, gumdrops and canes each on its own clock, crossing), mech soldier squad (ranks on pistons, the way over them moving and in sight; popgun volleys at their laser sights, never from behind a rank just passed), mech bird squad (sliding lanes of tin sparrows, pincers of tin crows, lattices of tin starlings and Vs of tin geese, the tin owl’s searchlight dives) and Frost Phoenix (two bars, nothing aimed: frost-fire pinwheels turning, crystal curtains with an opening sweeping along a curve, big feather sweeps right across, icicles falling evenly, reborn quicker, with comets), none of them with a spot safe to sit still in, the third night’s Krampus (swinging chains, cowbells, birch lashes) and raging Yule Cat (on the rooftops: pounces that grab from just in front, rings of needles, pines pushed over, fierce claw swipes), only the night’s first heart forgives a miss, every boss beatable, the dragon hardest, expert survives, casual falls at least half the time, holding the button does not pay.');
