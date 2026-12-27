/* 等等我啦！The garbage-truck map: timetable, moving hopper, bodywork, grades, knock-out, oncoming loads, litter, CPU and feedback.
 * node tools/trash-toss/truck-check.js
 * Times named `after` are seconds after the brake lights go out, the moment a player can actually see.
 */
'use strict';
const assert = require('node:assert/strict');
const R = require('../../js/games/trash-toss/rules.js');
const T = R.TRUCK, P = R.CYCLE.period, near = (a, b, tolerance, label) => assert.ok(Math.abs(a - b) <= tolerance, label + ': ' + a + ' vs ' + b);
// quiet: the truck alone on the road, for everything that is about the truck itself.
const LAP = P * T.stops.length, quiet = () => ({ shift: T.opening }), field = (extra = {}) => ({ ...R.scenario({ scene: 'truck' }, 1, 42), wind: 0, rain: 0, item: 'citybag', truck: quiet(), ...extra });
const lightsOut = P - T.opening + T.stop, lightsOn = lightsOut - T.stop - T.brake;
const shoot = (angle, power, after, extra) => R.simulate(field(extra), angle, power, lightsOut + after + P).result;

// The timetable: continuous, always in reach of the field, telegraphed (it never jerks), and never twice the same distance in a row.
{
    const scene = field(); let previous = R.truckAt(scene, 0), low = Infinity, high = -Infinity, stopped = 0;
    for (let i = 1; i <= LAP * 240; i++) {
        const now = R.truckAt(scene, i / 240), before = previous; previous = now;
        assert.ok(Math.abs(now.x - before.x) < 2, 'The truck never jumps'); assert.ok(Math.abs(now.speed - before.speed) < 2, 'The truck never changes speed at once');
        near((now.x - before.x) * 240, (now.v + before.v) / 2, 3, 'v is the speed of x');
        low = Math.min(low, now.x); high = Math.max(high, now.x); stopped += now.speed === 0 ? 1 / 240 : 0;
    }
    assert.ok(low > R.WORLD.launchX + 180 && high < 820 && high - low > 400, 'The hopper comes near and goes far: ' + low + ' to ' + high);
    T.stops.forEach((x, n) => { near(R.truckAt(scene, n * P - T.opening + LAP).x, x, 1e-6, 'It stops where the list says'); assert.ok(Math.abs(x - T.stops[(n + 1) % T.stops.length]) >= 80, 'and next time somewhere else'); });
    near(R.truckAt(scene, 1).x, R.truckAt(scene, 1 + LAP).x, 1e-6, 'The round of stops repeats'); near(stopped, T.stops.length * T.stop, .1, 'It really stops once a cycle');
    assert.ok(R.WORLD.turnSeconds >= 2 * P, 'A 12-second turn holds two whole cycles, so at least two chances');
    assert.equal(R.truckAt(field({ qa: true }), 3).x, scene.bins[0].x, 'The physics lab parks the truck');
}
// Same throw, different moment: a different result. The truck keeps driving while the trash is in the air.
{
    const all = (angle, power) => { const seen = new Set(); for (let t = 0; t < LAP; t += .1) { const r = R.simulate(field(), angle, power, t).result; seen.add(r.grade || r.reason); } return seen; };
    const lob = all(80, 94); assert.ok(lob.has(2) && lob.has('shell') && (lob.has('short') || lob.has('long')), 'A lob goes in, hits the bodywork or misses: ' + [...lob]);
    assert.ok(all(45, 45).has(1)); assert.deepEqual([...all(45, 5)], ['short'], 'Behind the truck reads as not catching up'); assert.ok(all(60, 95).has('long'), 'Over the cab reads as too far');
    const scene = field(), released = lightsOut + 1.4 + P, moved = R.truckAt(scene, released + 2.9).x - R.truckAt(scene, released).x;
    assert.ok(Math.abs(moved) > 60, 'The hopper is caught on the move: ' + moved.toFixed(0) + ' px during the flight');
}
// The help text's tip has to work: 15°, press as the brake lights come on, let go at about 96. Real rounds, human reaction times and hands.
{
    const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../js/games/trash-toss/game.js'), 'utf8');
    assert.ok(/ttHelpTruck: .*15°：煞車燈一亮就開始蓄力，力度到96左右放開/.test(source) && /ttHelpTruck: .*15°: start charging as its brake lights come on and let go at about 96 power/.test(source), 'The tip tested here is the one players read');
    for (const traffic of [false, true]) {
    let blasts = 0, scored = 0, tries = 0;
    for (let seed = 1; seed <= 20; seed++) for (const react of [.1, .25, .4, .55]) for (const power of [92, 94, 96, 98]) {
        const scene = R.scenario({ scene: 'truck' }, 1 + seed % 5, seed * 977); scene.truck = traffic ? R.createTruck(seed * 7919) : quiet();
        const result = R.simulate(scene, 15, power, lightsOn + react + power / 100 * 1.3 + P).result; tries++; if (result.grade === 3) blasts++; if (result.points > 0) scored++;
    }
    assert.ok(blasts / tries > (traffic ? .6 : .95), 'The tip blasts ' + blasts + ' of ' + tries); assert.equal(scored, tries, 'and never leaves you empty-handed');
    console.log('tip' + (traffic ? ' with traffic' : '') + ': ' + blasts + ' blasts, ' + scored + ' paid, of ' + tries);
    }
}
// Places a ball by hand just above the hopper, relative to it, and lets the real rules finish it.
function drop(aside, power, extra = {}, prepare, item = 'citybag') {
    const scene = field({ item }), at = 10, ball = R.launch(scene, 80, power, at), truck = R.truckAt(scene, at), bin = scene.bins[0];
    Object.assign(ball, { x: truck.x + aside, y: T.mouth.y + 40, vx: truck.v, vy: -500, ...extra });
    if (prepare) prepare(ball); while (!ball.result) R.advance(scene, ball, 1 / 240); return ball;
}
// What looks like the way in is the way in: anywhere along the opening, at any angle and speed, with every bag.
{
    const half = R.SCENES.truck.bins[0].width / 2, sill = R.SCENES.truck.bins[0].y + R.SCENES.truck.bins[0].height, { x, y } = T.mouth;
    for (const item of ['citybag', 'fan']) for (let along = 0; along <= 1; along += .1) for (const [vx, vy] of [[900, 0], [700, 150], [500, -200], [300, -500], [0, -700], [-60, -400]]) {
        // Start a little outside the opening on the line that leads to this point of it.
        const back = 40 / Math.hypot(vx, vy), aside = -half + (x + half) * along - vx * back, height = sill + (y - sill) * along - vy * back;
        const ball = drop(aside, 60, { y: height, vx: vx + R.truckAt(field(), 10).v, vy }, null, item);
        assert.equal(ball.result.kind, 'basket', item + ' into the opening at ' + along.toFixed(1) + ' with speed ' + vx + ', ' + vy);
    }
    // Beside it is still beside it: the tub, the body, the roof and the road pay nothing.
    assert.equal(drop(-half - 40, 95, { y: sill - 18, vx: 600, vy: 0 }).result.kind, 'miss', 'Against the tub, under the sill'); assert.equal(drop(-half - 20, 95).result.kind, 'miss', 'Straight down behind the truck'); assert.equal(drop(136, 95, { y: 260 }).result.reason, 'shell', 'On the roof');
}
// Grades: power decides 10 or 15 from any side; 30 takes a flat smash, and more power while the truck drives away with it.
{
    const flat = { y: 130, vx: 1000, vy: -60 }, left = -110, cruise = lightsOut + T.pullAway + 1 + P;
    assert.deepEqual([40, 69, 70, 89, 90, 100].map(power => drop(0, power).result.points), [10, 10, 15, 15, 15, 15]); assert.equal(drop(0, 95).result.almost, 'lob', 'From above it only rocks');
    assert.deepEqual([40, 69, 70, 89].map(power => drop(left, power, flat).result.points), [10, 10, 15, 15]);
    // drop() catches the truck on the move at second 10, so this also shows that full power always does it.
    assert.equal(drop(left, 100, flat).result.points, 30); const bounced = drop(left, 100, flat, ball => { ball.shell = true; }).result; assert.deepEqual([bounced.points, bounced.almost], [15, 'bounced']);
    assert.equal(drop(left, 100, flat, ball => { ball.rim = true; }).result.points, 30, 'Brushing the sill costs nothing');
    const standing = power => R.simulate(field(), 15, power, lightsOut - .8 + P).result, driving = power => R.simulate(field(), 15, power, cruise).result;
    assert.deepEqual([89, 90, 95, 100].map(power => standing(power).grade), [2, 3, 3, 3], 'A standing truck takes the whole blow'); assert.deepEqual([90, 95, 97, 100].map(power => driving(power).grade), [2, 2, 3, 3], 'One driving away needs nearly full power'); assert.equal(driving(93).almost, 'moving');
    // The number in the opening and the power bar promise what the rules then pay.
    for (let t = P; t < 4 * P; t += .1) for (const [angle, power] of [[15, 60], [15, 80], [15, 100], [18, 100], [80, 95]]) { const result = R.simulate(field(), angle, power, t).result; if (result.grade) assert.equal(R.promise(field(), t, angle, power), result.grade, angle + '°/' + power + ' at ' + t.toFixed(1)); }
    // Straight in works wherever the truck is, and that is all it takes to score.
    for (let after = 0; after < LAP; after += .25) for (const power of [80, 95]) assert.ok(shoot(15, power, after).points >= 15, '15° at ' + power);
}
// The heaviest and the lightest trash both launch the truck: weight is never a gate.
for (const item of R.SCENES.truck.items) {
    let best = 0; for (let t = lightsOn + P + 1; t < lightsOut + P + .3; t += .05) for (const power of [91, 93, 95]) if (R.simulate(field({ item }), 15, power, t).result.grade === 3) best++;
    assert.ok(best >= 60, item + ' launches the truck over a wide range of throws: ' + best);
}
// Tolerance with inputs a person can make: whole degrees, 60 Hz timing, and power that is not exact.
{
    const window = (angle, power, grade, extra) => { let run = 0, best = 0; for (let f = 0; f < P * 60; f++) { run = (shoot(angle, power, f / 60, extra).grade || 0) >= grade ? run + 1 : 0; best = Math.max(best, run); } return best / 60; };
    const lap = (angle, power) => { let run = 0, best = 0; for (let t = 0; t < LAP; t += .05) { run = R.simulate(field(), angle, power, t).result.grade ? run + .05 : 0; best = Math.max(best, run); } return best; }, easy = [42, 44, 46].map(power => lap(45, power)), blast = [91, 92, 93, 94, 95].map(power => window(15, power, 3)), full = window(15, 99, 3);
    assert.ok(Math.min(...easy) > 2, 'Three neighbouring medium powers go in for seconds on end: ' + easy.map(s => s.toFixed(2)));
    assert.ok(Math.min(...blast) >= 1.2 && full >= P - .1, 'Five whole powers launch the truck for over a second each cycle, and full power always does: ' + blast.map(s => s.toFixed(2)) + ' / ' + full.toFixed(2));
    for (const wind of [-4, 4]) for (const item of ['redbag', 'citybag', 'scrapbag']) assert.ok([92, 94, 96].every(power => window(15, power, 3, { wind, item }) >= 1.2), item + ' can launch the truck in wind ' + wind);
}
// Scored once; what was swallowed leaves with the truck; what missed leaves with the road.
{
    const scene = field(), scrap = drop(0, 60), result = scrap.result; let gone = null;
    for (let t = 0; t < 2 && gone == null; t += 1 / 60) { R.advance(scene, scrap, 1 / 60, [], true); assert.equal(scrap.result, result, 'Nothing scores twice'); if (scrap.removed) gone = t; else near(scrap.x, R.truckAt(scene, scrap.time).x, 40, 'Swallowed trash rides in the hopper'); }
    assert.ok(gone != null && gone < T.swallow + .05, 'The hopper is empty again before the next throw');
    const litter = R.launch(scene, 20, 10, 5); while (!litter.result) R.advance(scene, litter, 1 / 60);
    let last = litter.x, left = 0; while (!litter.removed && left < 8) { R.advance(scene, litter, 1 / 60, [], true); if (left > 1) assert.ok(litter.x < last, 'Once it has bounced out, litter only falls behind'); last = litter.x; left += 1 / 60; }
    assert.ok(litter.removed && left < 6, 'Litter leaves the field with the road');
    const fallen = R.launch(scene, 80, 94, 0); Object.assign(fallen, { x: R.truckAt(scene, 0).x + 136, y: 230, vx: 0, vy: -200 }); while (!fallen.removed) R.advance(scene, fallen, 1 / 60, [], !!fallen.result);
    assert.equal(fallen.result.reason, 'shell', 'Nothing stays lying on the roof');
}
// The knock-out: only grade 3 changes the timetable; the truck is shot forward, slides to a stop ahead and waits to be caught up.
{
    for (const result of [{ kind: 'miss' }, { grade: 1 }, { grade: 2 }, null]) { const truck = R.createTruck(); R.truckHit(truck, result, 5); assert.deepEqual(truck, R.createTruck()); }
    for (let hit = 0; hit < LAP; hit += .83) for (const push of [250, 420]) {
        const truck = quiet(), scene = field({ truck }), before = R.truckAt(scene, hit).x; R.truckHit(truck, { grade: 3, push }, hit); const { back, far } = truck.blast;
        assert.equal(R.truckAt(scene, hit).x, before, 'The hit itself moves nothing'); let previous = R.truckAt(scene, hit), flying = 0, furthest = 0;
        for (let t = 1 / 120; t < back + 1; t += 1 / 120) {
            const now = R.truckAt(scene, hit + t); assert.ok(Math.abs(now.x - previous.x) < 13, 'It flies and slides without a jump, hit at ' + hit.toFixed(2)); assert.ok(now.speed >= 0, 'It never rolls backwards over the road'); assert.ok(now.x > 280 && now.x + 292 < R.SCENES.truck.width, 'It stays on the field');
            if (now.air) flying += 1 / 120; if (t > T.blast.lift + .02 && t < T.blast.down) assert.ok(now.x > previous.x, 'Forward all the way'); furthest = Math.max(furthest, now.x); previous = now;
        }
        assert.ok(furthest - before > 200 && furthest >= far - 1, 'It is knocked well down the road: ' + (furthest - before).toFixed(0)); near(flying, T.blast.down - T.blast.lift, .03, 'Airborne for the whole flight');
        near(R.truckAt(scene, hit + T.blast.stop + .1).speed, 0, 1e-6, 'Then it stands'); near(R.truckAt(scene, hit + back - 1e-4).x, R.truckAt(scene, hit + back + 1e-4).x, .1, 'and its cycle takes over where it stands'); assert.equal(R.truckAt(scene, hit + back + .01).speed, 0);
        assert.ok(back < R.resultHold({ grade: 3 }) + R.WORLD.chargeSeconds, 'By the time the next player has charged, the runner has caught up: ' + back);
        // Chaseable again: the very next turn holds throws that go in, and another knock-out.
        const next = hit + R.resultHold({ grade: 3 }), found = new Set(); for (let t = 1.3; t < R.WORLD.turnSeconds; t += .1) { found.add(R.simulate(scene, 45, 44, next + t).result.grade); found.add(R.simulate(scene, 15, 93, next + t).result.grade); }
        assert.ok(found.has(1) && found.has(3), 'Both an easy basket and a knock-out are on in the next turn');
    }
}
// The other lane: loads come steadily towards the runner, well apart, all three kinds, whatever the seed.
const pickups = (scene, time) => { const list = []; R.eachPickup(scene, time, p => list.push({ ...p })); return list; };
for (const seed of [0, 7, 4e9]) {
    const scene = field({ truck: R.createTruck(seed) }), kinds = new Set(); let empty = 0, longest = 0;
    for (let t = 0; t < 120; t += .1) {
        const now = pickups(scene, t), then = pickups(scene, t + .1); now.forEach(p => { kinds.add(p.load); const q = then.find(q => q.pass === p.pass); if (q) near(q.x - p.x, -R.ROAD.speed * .1, 1e-3, 'It keeps its pace'); });
        for (const p of now) for (const q of now) if (p.pass !== q.pass) assert.ok(Math.abs(p.x - q.x) > 600, 'Never two in a bunch');
        empty = now.length ? 0 : empty + .1; longest = Math.max(longest, empty);
    }
    assert.deepEqual([...kinds].sort(), ['boxes', 'fireworks', 'melons']); assert.ok(longest < 3, 'The road is never empty for long: ' + longest);
}
// What a flat full throw at any moment does: into the truck, into a load on the way, or a knock-out that ploughs into one.
{
    const outcomes = {}, tries = 900, seen = { load: new Set(), chain: new Set() }; let blind = 0, watching = 0;
    for (let i = 0; i < tries; i++) {
        const scene = R.scenario({ scene: 'truck' }, 1 + i % 8, i * 977 + 5), at = P + i * 7.37 % LAP; scene.truck = R.createTruck(i * 7919);
        const shot = R.simulate(scene, 15, 92 + i % 8, at), { result } = shot, before = JSON.stringify(scene.truck), key = result.kind === 'load' ? 'load' : result.chain ? 'pile-up' : result.grade || 'miss';
        outcomes[key] = (outcomes[key] || 0) + 1; blind += result.points;
        if (result.kind === 'load' || result.chain) {
            const { pass, load, points } = result.chain || result, there = pickups(scene, shot.time).find(p => p.pass === pass), truck = R.truckAt(scene, shot.time), late = result.chain ? result.chain.after : 0;
            assert.equal(points, R.ROAD.loads[load].points * (result.chain ? 2 : 1), 'A load pays its number, double for the truck'); seen[result.chain ? 'chain' : 'load'].add(load);
            if (result.chain) { assert.equal(result.points, 30 + points); assert.ok(there.x + R.ROAD.front > truck.x + 292, 'It was still ahead of the truck'); }
            else { near(shot.x, there.x, R.ROAD.back + shot.radius + 8, 'The bag is at the load'); assert.ok(there.x < truck.x - 60 || there.x > truck.x + 292, 'Nothing is hit behind the truck'); assert.ok(shot.vx < 0, 'and drops back'); }
            assert.equal(before, JSON.stringify(scene.truck), 'Working it out changes nothing');
            R.truckHit(scene.truck, result, shot.time); const after = t => pickups(scene, shot.time + t).find(p => p.pass === pass);
            assert.equal(!!after(late - .01).burst, false, 'Whole until it is hit'); assert.equal(after(late + .01).burst.by, result.chain ? 'truck' : 'bag');
            if (result.chain) near(after(late).x + R.ROAD.front, R.truckAt(scene, shot.time + late).x + 292, 24, 'It goes up where the two meet');
            else { const again = R.simulate(scene, 15, 96, shot.time + .05).result; assert.notEqual(again.pass, pass, 'A load pays once'); }
        }
        // Someone who waits for the best of the next few seconds, with a hand that is a tenth of a second off.
        let best = null; for (let w = 1.6; w < 6; w += .3) { const worth = Math.min(...[-.1, .1].map(off => R.simulate(scene, 15, 96, at + 3 + w + off).result.points)) - w; if (!best || worth > best.worth) best = { w, worth }; }
        watching += R.simulate(scene, 15, 92 + i % 7, at + 3 + best.w + (i % 5 - 2) * .05).result.points;
    }
    console.log('flat and full at any moment:', JSON.stringify(outcomes), 'average', (blind / tries).toFixed(1), '| watching the road', (watching / tries).toFixed(1));
    // The point of the traffic: the same move does not always do the same thing, it is never for nothing, and looking first pays.
    assert.ok(Object.keys(outcomes).length >= 4 && Math.max(...Object.values(outcomes)) < tries * .5, 'One throw, many outcomes'); assert.ok((outcomes.miss || 0) < tries * .02);
    assert.ok(blind / tries > 22 && watching > blind * 1.25, 'Watching the road pays: ' + (watching / blind).toFixed(2)); for (const kinds of Object.values(seen)) assert.equal(kinds.size, 3, 'Every load can go up both ways: ' + [...kinds]);
}
// The gold number over the hopper is what the throw then pays, pile-up included; behind something tall it is not shown.
{
    let right = 0, wrong = 0; for (let i = 0; i < 700; i++) { const scene = field({ truck: R.createTruck(i * 7919) }), at = P + i * 1.7 % LAP, { result } = R.simulate(scene, 15, 98, at); if (R.blocked(scene, at) || result.kind !== 'basket') continue; if (R.prize(scene, at, 15, 98) === result.points) right++; else wrong++; }
    assert.ok(right > 300 && wrong < right * .08, 'The number keeps its word: ' + right + ' to ' + wrong);
}
// Online a throw leaves the hand late; the truck eases off so that it earns what it would have earned at once, however short the flight.
for (let i = 0; i < 600; i++) {
    const scene = R.scenario({ scene: 'truck' }, 1 + i % 8, i * 977 + 5), angle = [15, 17, 45, 80][i % 4], power = angle < 45 ? 89 + i * .6180339 % 1 * 10 : angle === 45 ? 42 : 94, at = P + i * .377 % P, late = .42 + i % 9 * .02, truck = R.createTruck(i * 7919), seen = shot => [shot.kind, shot.points, shot.grade, shot.load];
    R.truckWait(truck, at + late - .4, at + late, late); assert.deepEqual(seen(R.simulate({ ...scene, truck }, angle, power, at + late).result), seen(R.simulate({ ...scene, truck: R.createTruck(i * 7919) }, angle, power, at).result), 'Late by ' + late.toFixed(2) + ': ' + angle + '°/' + power.toFixed(1));
}
// The same for a quick throw at a truck that still stands stunned from the last one: same result, and it does not jump.
for (let i = 0; i < 400; i++) {
    const base = R.scenario({ scene: 'truck' }, 1 + i % 8, i * 977 + 5), hit = P + i * .377 % LAP, state = () => { const truck = R.createTruck(i * 7919); R.truckHit(truck, { kind: 'basket', grade: 3, push: 250 + i % 5 * 40 }, hit); return truck; };
    const at = hit + 1.3 + i % 20 * .12, late = .42 + i % 9 * .02, angle = [15, 45][i % 2], power = [96, 80, 60, 44][i % 4], truck = state(), seen = shot => [shot.kind, shot.points, shot.grade, shot.load]; R.truckWait(truck, at + late - .4, at + late, late);
    assert.deepEqual(seen(R.simulate({ ...base, truck }, angle, power, at + late).result), seen(R.simulate({ ...base, truck: state() }, angle, power, at).result), 'Thrown ' + (at - hit).toFixed(2) + ' s after the knock-out');
    let last = null; for (let t = at + late - .4; t < at + late + 3; t += 1 / 60) { const now = R.truckAt({ ...base, truck }, t).x; if (last != null) assert.ok(Math.abs(now - last) < 9, 'It jumps ' + (now - last).toFixed(0) + ' px'); last = now; }
}
// Setup: a knotted bag first, mild weather, no freak events, old maps untouched by truck state.
for (let seed = 0; seed < 200; seed++) {
    assert.ok(R.SCENES.truck.openers.includes(R.scenario({ scene: 'truck' }, 1, seed).item)); for (let round = 1; round < 9; round++) { const s = R.scenario({ scene: 'truck' }, round, seed); assert.equal(s.event, null); assert.ok(Math.abs(s.wind) <= 5, 'Wind stays readable: ' + s.wind); }
}
for (const id of Object.keys(R.SCENES)) if (id !== 'truck') { const s = R.scenario({ scene: id }, 1, 1), ball = R.launch(s, 45, 50, 0); assert.ok(!('truck' in s) && !('power' in ball) && !('shell' in ball), id + ' knows nothing of the truck'); assert.equal(R.binsAt(s, 9), s.bins); }
// CPU: the three strengths are clearly apart, all human; it always lets go inside the turn.
{
    const score = {};
    for (const difficulty of ['easy', 'normal', 'hard']) {
        let points = 0, hits = 0; const n = 120;
        for (let i = 0; i < n; i++) { const s = R.scenario({ scene: 'truck' }, i % 10 + 1, i * 977 + 3), now = (s.truck = R.createTruck(i * 7919), i * 3.7), plan = R.cpuPlan(s, difficulty, i * 31 + 7, now, []), result = R.simulate(s, plan.angle, plan.power, now + plan.releaseAt).result; assert.ok(plan.releaseAt >= 1.3 && plan.releaseAt < R.WORLD.turnSeconds - 1); points += result.points; hits += result.kind === 'basket'; }
        score[difficulty] = { average: points / n, rate: hits / n };
    }
    assert.ok(score.easy.average > 3 && score.easy.average + 1.5 < score.normal.average && score.normal.average + 4 < score.hard.average, JSON.stringify(score)); assert.ok(score.hard.average < 33, 'Even the hard CPU can be beaten: ' + JSON.stringify(score));
}
// Feedback: one hopper must not make every basket top tier. Grade by grade, and only a knock-out holds and shakes.
{
    const FX = require('../../js/games/trash-toss/fx.js')(R), show = result => { const fx = FX.create(), scene = field(), at = { x: R.truckAt(scene, 5).x, y: 80, item: 'citybag', radius: 14, hits: [] }; fx.observe(scene, at, null, 5 - 1 / 60, 'k', {}, null); fx.observe(scene, null, result, 5, 'k', {}, at); const all = []; for (let t = 5; t < 8; t += 1 / 60) for (const effect of fx.effects(t)) if (!all.includes(effect)) all.push(effect); return { hold: fx.holdSeconds(), kinds: all.map(effect => effect.kind) }; };
    const shown = [10, 15, 30].map((points, i) => show({ kind: 'basket', bin: 'hopper', points, basketPoints: points, penalty: 0, grade: i + 1, almost: null }));
    assert.deepEqual(shown.map(s => s.kinds.includes('blast')), [false, false, true], 'Only the knock-out plays the knock-out'); assert.deepEqual(shown.map(s => s.kinds.includes('shake')), [false, false, true]);
    // The truck's tune: a phrase as the chase starts and one each time the brake lights come on, none while it lies stunned.
    const wait = globalThis.setTimeout; let notes = 0; globalThis.setTimeout = fn => { fn(); return 0; };
    try {
        const fx = FX.create({ tone(f, d, o) { if (o.type === 'triangle') notes++; }, noise() {} }), scene = field(); const heard = []; for (let t = 0; t < 5 * P; t += 1 / 60) { const before = notes; fx.street(scene, t); if (notes > before) heard.push(t); }
        assert.equal(heard.length, 6); heard.slice(1).forEach((t, n) => near(t, lightsOn + n * P + (lightsOn < 0 ? P : 0), .04, 'It starts with the brake lights')); assert.ok(notes > 45 && notes < 60, 'A whole phrase each time: ' + notes);
        R.truckHit(scene.truck, { grade: 3 }, 5 * P); const quietNow = notes; for (let t = 5 * P; t < 5 * P + scene.truck.blast.back - .05; t += 1 / 60) fx.street(scene, t); assert.equal(notes, quietNow, 'Knocked out, it is silent');
    } finally { globalThis.setTimeout = wait; }
    const burst = show({ kind: 'load', load: 'boxes', pass: 1, points: 10 }); assert.ok(burst.kinds.includes('blast') && burst.kinds.includes('pop')); assert.equal(burst.hold, T.hold.load);
    shown.forEach((s, i) => assert.equal(s.hold, R.resultHold({ grade: i + 1 }), 'The screen holds as long as the shared rule says')); assert.ok(shown[0].hold < shown[1].hold && shown[1].hold < shown[2].hold);
}
console.log('PASS: truck timetable, moving hopper, early/late throws, the whole opening counts and only that, 10/15/30 grades, operable tolerance, single scoring, litter, knock-out flight and landing, oncoming loads and pile-ups, one throw with many outcomes, the tune, weather, CPU strengths and graded feedback.');
