/* Two real room clients over the native RTDB fixture, with real Trash Toss physics. */
'use strict';
const assert = require('node:assert/strict');
const R = require('../../js/games/trash-toss/rules.js');
const Room = require('../../js/games/trash-toss/room.js');
(async () => {
    const modules = Object.assign({}, await import('../../js/net/rooms.mjs'), await import('../../js/net/rtdb-rooms.mjs'), await import('../../js/net/rtdb-values.mjs'));
    const db = require('../helpers/rtdb-fixtures.js').realtimeGameBackend(modules);
    let clock = 1000, serial = 0;
    const errors = [], sweeps = {};
    function make() {
        const id = 'trash-tab-' + ++serial, user = { uid: 'shared-account', name: id };
        return Room.create({ now: () => clock, onError: e => errors.push(e), net: { rooms: {
            presence: options => modules.createRoomPresence({ ...options, now: () => clock }),
            create: config => modules.createRoomService({ store: { ...db.createStore(config, () => user, id, () => clock),
                // What a sweep deletes is tools/room-cleanup-check.js; here, that they happen. A failed one bothers nobody.
                cleanup: () => { sweeps[id] = (sweeps[id] || 0) + 1; return Promise.reject(new Error('cleanup')); } },
                getUser: () => user, sessionId: id, generateCode: () => 'ABCD', now: () => clock }, config),
        } } });
    }
    const a = make(), b = make(), c = make();
    const A = a.service.currentPlayer().uid, B = b.service.currentPlayer().uid;
    const data = () => db.get('trash_toss_rooms/R-ABCD'), game = () => data().game;
    async function flush(p) { const result = await p; await db.flush(); return result; }
    async function beatBoth() { await flush(a.service.heartbeat('ABCD')); await flush(b.service.heartbeat('ABCD')); }
    // A whole match on the garbage-truck map, where the target drives on while a throw is being shared.
    async function truckMatch() {
        await flush(a.create({ scene: 'truck' })); await flush(b.join('ABCD')); await flush(b.ready(true)); await flush(a.start());
        assert.equal(game().match.config.scene, 'truck'); assert.ok(game().world.truck, 'The shared field carries the truck');
        const seen = new Set(), sceneNow = () => Object.assign(R.scenario(game().match.config, game().round, game().match.seed), { truck: structuredClone(game().world.truck) });
        const truckIn = view => { const now = view.world.tick / 60, { x, v, air, cycle } = R.truckAt(view.scene, now), lane = []; R.eachPickup(view.scene, now, p => lane.push([p.pass, p.x, p.load, !!p.burst])); return { x, v, air, cycle, lane }; };
        // Lets go at a moment when these inputs, thrown on one device, would give the wanted result.
        // The room draws a random wind and item each time, so like a player it gives a little more or less power for them.
        async function play(angle, planned, wanted) {
            const scene = sceneNow(), from = (game().turnStartedAt - game().originAt) / 1000 + .5; let release = null, power = planned;
            for (const change of [0, -1, 1, -2, 2, -3, 3]) {
                power = planned + change;
                for (let t = from; t < from + 9 && release == null; t += .05) if ([-.1, 0, .1].every(off => wanted(R.simulate(scene, angle, power, t + off).result))) release = t;
                if (release != null) break;
            }
            assert.ok(release != null, 'This can be done this turn: ' + JSON.stringify({ angle, planned, wind: scene.wind, item: scene.item }));
            clock = Math.round(game().originAt + release * 1000); await beatBoth();
            const seat = game().active, thrower = seat ? b : a, truckBefore = JSON.stringify(game().world.truck), offline = R.simulate(scene, angle, power, release).result, aiming = structuredClone(game());
            const taken = await Promise.all([thrower.submit(angle, power), thrower.submit(angle, power)]); await db.flush();
            assert.equal(taken.filter(Boolean).length, 1, 'A resent release counts once');
            const flight = structuredClone(game()), result = flight.outcome.result; seen.add(result.chain ? 'pile-up' : result.kind === 'load' ? 'load' : result.grade || result.reason);
            assert.deepEqual([result.points, result.grade, result.reason, result.load, result.chain && result.chain.pass], [offline.points, offline.grade, offline.reason, offline.load, offline.chain && offline.chain.pass], 'The shared launch delay never changes what a well-timed release earns');
            assert.equal(flight.readyAt, flight.originAt + (flight.outcome.world.tick / 60 + R.resultHold(result)) * 1000, 'Both players see the whole result');
            // Whenever a device hears of the throw, nothing on its street jumps: it goes on from what it was showing.
            for (const late of [0, 90, 200, 320]) {
                let cache = Room.project(aiming, clock + late), last = truckIn(cache); cache = null;
                for (let at = clock + late + 1000 / 60; at < flight.shot.at + 100; at += 1000 / 60) {
                    cache = Room.project(flight, at, cache); const now = truckIn(cache), limit = 14 + (late > 300 ? 34 : late > 150 ? 8 : 0); assert.ok(Math.abs(now.x - last.x) < limit, 'The truck jumps ' + Math.abs(now.x - last.x).toFixed(0) + ' px, ' + late + ' ms late');
                    for (const [pass, x] of now.lane) { const was = last.lane.find(p => p[0] === pass); if (was) assert.ok(Math.abs(x - was[1]) < limit, 'A pickup jumps ' + Math.abs(x - was[1]).toFixed(0) + ' px, ' + late + ' ms late'); } last = now;
                }
            }
            const before = JSON.stringify(flight); let one = null, two = null, three = null, shaken = 0;
            // One device draws every frame; one is 170 ms late, then drops out for a second and a half; one opens the match cold.
            for (let at = clock, i = 0; at <= flight.readyAt; at += 1000 / 60, i++) {
                one = Room.project(flight, at, one);
                const away = at > flight.shot.at + 400 && at < flight.shot.at + 1900;
                if (at > clock + 170 && !away) {
                    two = Room.project(flight, at, two); if (at >= flight.shot.at) assert.deepEqual(truckIn(two), truckIn(one), 'The truck is in the same place at the same moment');
                    assert.deepEqual(two.ball && [two.ball.x, two.ball.y], one.ball && [one.ball.x, one.ball.y], 'and so is the trash'); assert.deepEqual(two.result, one.result);
                }
                if (i % 40 === 0) { three = Room.project(flight, at); if (at >= flight.shot.at) assert.deepEqual(truckIn(three), truckIn(one), 'Joining the picture late shows the same truck'); assert.equal(three.world.debris.length, one.world.debris.length); }
                if (truckIn(one).air) shaken++;
            }
            assert.equal(shaken > 15, result.grade === 3, 'Only a knock-out puts the truck in the air'); assert.equal(JSON.stringify(flight), before);
            const impact = Room.project(flight, flight.shot.at + flight.outcome.duration * 1000 + .001); assert.deepEqual(JSON.parse(JSON.stringify(impact.world)), flight.outcome.world, 'Rendered field equals the accepted outcome at impact');
            assert.equal(impact.scene.truck, impact.world.truck, 'After impact the picture reads the accepted truck, not the one from before'); assert.equal(impact.scene.cleaning, impact.world.cleaning);
            const legacy = structuredClone(flight); delete legacy.outcome.path; const over = truck => ({ ...JSON.parse(JSON.stringify(truck)), wait: null }); assert.deepEqual(over(Room.project(legacy, flight.shot.at + flight.outcome.duration * 1000 + .001).world.truck), over(flight.outcome.world.truck), 'Replay without a recorded path launches the truck too');
            assert.equal('blast' in flight.outcome.world.truck && flight.outcome.world.truck.blast.at > flight.shot.at / 1000 - flight.originAt / 1000, result.grade === 3, 'The accepted field records a knock-out exactly when there was one: ' + truckBefore);
            const scores = game().match.scores.slice(); clock = flight.readyAt + 1; await beatBoth(); await Promise.all([a.poll(), b.poll()]); await db.flush();
            assert.equal(game().match.scores[seat], scores[seat] + result.points, 'Scored once'); assert.equal(game().match.scores[1 - seat], scores[1 - seat]);
            assert.deepEqual(truckIn(Room.project(game(), clock)), truckIn(Room.project(flight, clock)), 'The next turn goes on from the same truck');
            return result;
        }
        const blast = result => result.grade === 3, in10 = result => result.grade === 1;
        const load = result => result.kind === 'load', pile = result => !!result.chain;
        const turns = [[15, 96, pile], [15, 96, load], [45, 44, in10], [17, 98, blast], [15, 78, result => result.grade === 2], [15, 96, load], [15, 96, pile], [15, 95, blast], [45, 44, in10], [45, 44, in10]];
        for (const [i, turn] of turns.entries()) { assert.equal(game().status, 'aim', 'Turn ' + i); await play(...turn); }
        for (const kind of [1, 2, 'load', 'pile-up']) assert.ok(seen.has(kind), 'The match went through every kind of result: ' + kind);
        assert.equal(game().status, 'over'); assert.equal(game().match.history.length, 10); assert.equal(game().match.winner, game().match.scores[0] > game().match.scores[1] ? 0 : 1);
        await flush(a.rematch()); assert.equal(await flush(a.configure('park')), true); await flush(b.ready(true)); await flush(a.start());
        assert.equal(game().match.config.scene, 'park'); assert.equal(game().world.truck, undefined, 'A rematch on another map leaves the truck behind'); assert.deepEqual(game().match.scores, [0, 0]);
        clock += 1000; await beatBoth(); await flush(a.submit(45, 60)); assert.equal(game().status, 'flight'); assert.ok(!('grade' in game().outcome.result));
        await flush(b.leave()); await flush(a.leave()); assert.equal(data(), null);
    }
    await flush(a.create({ scene: 'arena' })); await flush(b.join(' r-abcd '));
    // Abandoned rooms: cleared on entering one, then every half minute by the host alone.
    assert.deepEqual(sweeps, { 'trash-tab-1': 1, 'trash-tab-2': 1 }, 'Creating and joining each clear once');
    for (let i = 0; i < 25; i++) { clock += 3000; await beatBoth(); await Promise.all([a.poll(), b.poll()]); await db.flush(); }
    assert.deepEqual(sweeps, { 'trash-tab-1': 3, 'trash-tab-2': 1 }, 'The host clears again after 30 and 60 of these 75 seconds');
    assert.notEqual(A, B, 'Same-account tabs have independent seats');
    await assert.rejects(c.join('ABCD'), /full/);
    assert.equal(await flush(b.configure('park')), false, 'Only the host changes the map');
    assert.equal(await flush(a.configure('unknown')), false, 'Invalid scene names cannot become room options');
    await flush(b.ready(true));
    const changedWhileReady = await Promise.all([a.configure('office'), b.ready(true)]); await db.flush();
    assert.deepEqual(changedWhileReady, [true, false], 'A delayed Ready for the previous map cannot confirm the new map');
    assert.deepEqual(data().ready, {}, 'Map changes clear readiness for both players');
    assert.equal(data().options.scene, 'office');
    assert.equal(await flush(a.configure('arena')), true);
    assert.equal(await flush(a.start()), false, 'Host waits for guest readiness');
    await flush(b.ready(true)); assert.equal(await flush(b.start()), false, 'Guest cannot start');
    assert.equal(await flush(a.start()), true);
    assert.equal(game().match.config.scene, 'arena');
    assert.equal(await flush(a.configure('park')), false, 'A running match keeps its scene');
    assert.equal(a.canControl(), true); assert.equal(b.canControl(), false);
    assert.equal(await flush(b.submit(45, 65)), false, 'Opponent cannot take the active seat');
    for (const [angle, power] of [[NaN, 50], [14, 50], [81, 50], [45, -1], [45, 101], [45, Infinity]]) assert.equal(await a.submit(angle, power), false);
    const initialGame = structuredClone(game());
    clock += 1000; await beatBoth();
    const dup = await Promise.all([a.submit(80, 30), a.submit(80, 30)]); await db.flush();
    assert.equal(dup.filter(Boolean).length, 1, 'Transaction seq accepts a release once');
    const flight = structuredClone(game());
    assert.equal(flight.status, 'flight');
    assert.ok(flight.shot.at >= clock + 399, 'Accepted throws schedule a shared launch after the transaction calculation');
    const received = Room.project(flight, clock + 250);
    assert.equal(received.ball, null); assert.equal(received.launched, false);
    assert.ok(received.world.tick > flight.world.tick, 'Scenery and cleanup keep moving while waiting for launch');
    const atRelease = Room.project(flight, flight.shot.at, received);
    assert.equal(atRelease.ball.x, 96); assert.equal(atRelease.ball.age, 0);
    assert.equal(atRelease.trail.length, 1, 'A delayed observer still sees the exact launch point');
    const nextFrame = Room.project(flight, flight.shot.at + 1000 / 30, atRelease);
    assert.ok(nextFrame.ball.x > 96 && nextFrame.ball.age < .04, 'Following frames advance normally after the visible release');
    const before = JSON.stringify(flight);
    let cache = null;
    for (let at = flight.shot.at; at <= flight.readyAt; at += 1000 / 60) cache = Room.project(flight, at, cache);
    cache = Room.project(flight, flight.readyAt, cache);
    const skipped = Room.project(flight, flight.readyAt);
    assert.deepEqual(cache.world, skipped.world, 'Foreground playback and background catch-up match');
    assert.deepEqual(skipped.result, flight.outcome.result);
    const impact = Room.project(flight, flight.shot.at + flight.outcome.duration * 1000 + .001);
    // Observers play back the accepted path rather than re-simulating it.
    assert.equal(flight.outcome.path.length, Math.round(flight.outcome.duration * 60), 'One recorded point per flight tick');
    const midway = flight.shot.at + flight.outcome.duration * 500, shifted = JSON.parse(JSON.stringify(flight));
    shifted.outcome.path = shifted.outcome.path.map(([x, y, r]) => [x + 1000, y, r]);
    const real = Room.project(flight, midway).ball, played = Room.project(shifted, midway).ball;
    assert.ok(real && played && Math.abs(played.x - real.x - 1000) < .02, 'The observer ball follows the recorded path');
    const legacy = JSON.parse(JSON.stringify(flight)); delete legacy.outcome.path;
    assert.ok(Math.abs(Room.project(legacy, midway).ball.x - real.x) < .02, 'Outcomes without a path fall back to local replay');
    assert.deepEqual(JSON.parse(JSON.stringify(Room.project(legacy, flight.shot.at + flight.outcome.duration * 1000 + .001).world)), flight.outcome.world, 'Legacy replay still lands on the accepted field');
    assert.deepEqual(JSON.parse(JSON.stringify(impact.world)), flight.outcome.world, 'Rendered field equals accepted physical outcome at impact');
    assert.ok(skipped.world.tick > impact.world.tick, 'Background and debris keep moving through the result pause');
    assert.equal(JSON.stringify(flight), before, 'Projection never mutates the room snapshot');
    assert.equal(await flush(a.submit(45, 60)), false, 'No second throw during replay');
    clock = flight.readyAt + 1;
    const handoffWorld = JSON.parse(JSON.stringify(Room.project(flight, clock).world));
    await beatBoth(); await flush(b.poll());
    assert.equal(game().active, 1); assert.equal(game().round, 1);
    assert.equal(game().match.history.length, 1);
    assert.ok(game().world.tick > initialGame.world.tick, 'Continuous shared clock survives a turn');
    assert.equal(game().last[0].grams, R.scenario(game().match.config, 1, game().match.seed).grams);
    assert.equal(game().last[1], null, 'Previous-throw references are per player');
    assert.deepEqual(game().world, handoffWorld, 'Handoff preserves the fully replayed field, including settling or leaving during the result pause');
    await flush(b.submit(55, 70)); clock = game().readyAt + 1; await beatBoth(); await flush(a.poll());
    assert.equal(game().round, 2); assert.equal(game().active, 1, 'Round two starts with the other seat');
    assert.deepEqual(game().match.history.map(h => h.player), [0, 1]);
    // A deadline is settled once, even when both clients observe it simultaneously.
    clock = game().turnStartedAt + R.WORLD.turnSeconds * 1000 + 1; await beatBoth();
    await Promise.all([a.poll(), b.poll()]); await db.flush();
    assert.equal(game().outcome.result.kind, 'timeout');
    assert.equal(game().outcome.match.history.length, 3);
    clock = game().readyAt + 1; await beatBoth(); await flush(a.poll());
    assert.equal(game().active, 0); assert.equal(game().round, 2);
    await flush(b.leave());
    assert.equal(game().status, 'over'); assert.equal(game().match.winner, 0); assert.equal(game().endReason, 'left');
    const oldId = game().matchId;
    assert.equal(await flush(a.rematch()), true); assert.equal(game().matchId, undefined);
    assert.equal(await flush(a.configure('park')), true, 'Same room can change map when preparing the next match');
    await flush(b.join('ABCD')); await flush(b.ready(true)); await flush(a.start());
    assert.equal(game().match.config.scene, 'park');
    assert.notEqual(game().matchId, oldId); assert.deepEqual(game().world.debris, []);
    assert.equal(await flush(a.service.updateMatch('ABCD', { matchId: oldId, round: 1, status: 'aim', seq: 0 }, () => ({ game: initialGame }))), false, 'Late previous-match writes are rejected');
    for (let i = 0; i < 16; i++) {
        clock = game().turnStartedAt + R.WORLD.turnSeconds * 1000 + 1; await beatBoth(); await flush(a.poll());
        clock = game().readyAt + 1; await beatBoth(); await flush(b.poll());
    }
    assert.equal(game().status, 'over'); assert.equal(game().match.round, 8);
    assert.equal(game().match.winner, null); assert.equal(game().match.history.length, 16);
    assert.deepEqual(game().match.history.map(h => h.player), Array.from({ length: 16 }, (_, i) => (i + Math.floor(i / 2)) % 2), 'Rounds alternate the first thrower');
    const retainedSeats = data().slots.slice();
    await flush(a.rematch()); await flush(a.configure('living')); await flush(b.ready(true)); await flush(a.start());
    assert.deepEqual(data().slots, retainedSeats, 'Completed matches retain both players when the map changes');
    assert.equal(data().code, 'R-ABCD'); assert.equal(game().match.config.scene, 'living');
    // Presence uses observed counter grace; another tab can release an abandoned seat.
    clock += 16000; await flush(a.service.heartbeat('ABCD')); await flush(a.poll());
    assert.equal(game().status, 'over'); assert.equal(game().match.winner, 0);
    assert.equal(game().endReason, 'disconnected', 'Presence expiry is distinguished from leaving the room');
    assert.equal(Object.keys(data().players).length, 1);
    await flush(a.leave()); assert.equal(data(), null, 'Last departure deletes the room');
    assert.equal(a.room, null); assert.equal(b.room, null, 'Deleting a watched room detaches stale membership and unlocks settings');
    await truckMatch();
    assert.deepEqual(errors, []);
    a.destroy(); b.destroy(); c.destroy();
    console.log('PASS: room readiness/start, same-account seats, exactly-once throws, deterministic two-client replay, persistent shared field, a whole garbage-truck match (same truck, trash, score and knock-out on both sides; late, dropped and resent), AB turns, deadlines, forfeit, rematch guards and disconnect cleanup.');
})().catch(error => { console.error(error); process.exitCode = 1; });
