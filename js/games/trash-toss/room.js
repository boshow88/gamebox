/* Trash Toss online policy and deterministic replay; no DOM or Firebase dependency. */
(function (root, factory) {
    'use strict';
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./rules.js'));
    else root.TrashTossRoom = factory(root.TrashTossRules);
})(typeof window === 'object' ? window : globalThis, function (R) {
    'use strict';
    const LAUNCH_LEAD_MS = 400;
    const quietWorlds = new WeakMap();
    const clone = value => JSON.parse(JSON.stringify(value));
    const tickAt = (game, now) => Math.max(game.world.tick, Math.floor((now - game.originAt) * .06 + 1e-7));
    function environment(game, world) {
        const scene = R.scenario(game.match.config, game.match.round, game.match.seed);
        return attach(scene, world);
    }
    // The scene reads the parts of the field that change between throws from the world it belongs to.
    function attach(scene, world) {
        scene.cleaning = world.cleaning; if (world.truck) scene.truck = world.truck;
        return scene;
    }
    function step(scene, world, ball) {
        world.tick++;
        for (const scrap of world.debris) if (!scrap.resting) R.advance(scene, scrap, 1 / 60, world.debris, true);
        R.advanceCleaning(scene, world.cleaning, world.debris, world.tick / 60);
        world.debris = world.debris.filter(scrap => !scrap.removed);
        if (ball && !ball.result) R.advance(scene, ball, 1 / 60, world.debris);
    }
    function advance(game, world, target) {
        const scene = environment(game, world);
        while (world.tick < target) {
            if (!skipQuiet(scene, world, target)) step(scene, world);
        }
        return world;
    }
    // Stationary trash cannot change between cleaning events. Advance the clock
    // directly, but execute the exact fixed tick at each clear/end/ready boundary.
    // No ball or moving body may use this shortcut; their collision steps stay intact.
    function skipQuiet(scene, world, target) {
        if (world.tick >= target) return false;
        const state = world.cleaning, previous = quietWorlds.get(world);
        if (!state.active && previous && previous.scene === scene && previous.debris === world.debris &&
            previous.length === world.debris.length && previous.state === state && previous.readyAt === state.readyAt) {
            world.tick = target; return true;
        }
        if (world.debris.some(body => !body.resting)) return false;
        const job = state.active;
        const eventAt = job ? job.cleared ? job.endAt : Math.min(job.clearAt, job.endAt) : state.readyAt;
        let eventTick = Math.ceil(eventAt * 60);
        // Match tick/60 >= eventAt exactly, including floating-point boundaries.
        if (eventTick / 60 < eventAt) eventTick++;
        if ((eventTick - 1) / 60 >= eventAt) eventTick--;
        if (eventTick > world.tick + 1) {
            world.tick = Math.min(target, eventTick - 1); return true;
        }
        step(scene, world);
        if (!job && !state.active) {
            quietWorlds.set(world, { scene, debris: world.debris, length: world.debris.length, state, readyAt: state.readyAt });
            world.tick = target;
        }
        return true;
    }
    // releasedAt: when the player let go, by the shared clock; now: when the room accepts it.
    function accept(game, angle, power, now, timeout, releasedAt = now) {
        const start = advance(game, clone(game.world), tickAt(game, now));
        const launchTick = timeout ? start.tick : Math.max(start.tick, Math.ceil((now + LAUNCH_LEAD_MS - game.originAt) * .06));
        if (start.truck && !timeout) R.truckWait(start.truck, start.tick / 60, launchTick / 60, launchTick / 60 - (releasedAt - game.originAt) / 1000);
        const world = advance(game, clone(start), launchTick), scene = environment(game, world);
        const ball = timeout ? null : R.launch(scene, angle, power, world.tick / 60);
        // The accepted flight, one point per tick, so other devices play back exactly this path
        // instead of re-simulating it (floating point may differ between browsers).
        const path = [], round = value => Math.round(value * 100) / 100;
        let hitAt = -1;
        while (ball && !ball.result) {
            step(scene, world, ball);
            path.push([round(ball.x), round(ball.y), round(ball.rotation)]);
            if (hitAt < 0 && ball.hits.length) hitAt = path.length - 1;
        }
        const result = timeout ? { kind: 'timeout', points: 0 } : ball.result;
        R.truckHit(world.truck, result, world.tick / 60);
        const position = ball ? { x: ball.x, y: ball.y } : null;
        if (ball && !ball.removed) world.debris.push(ball);
        world.debris = world.debris.slice(-R.WORLD.debrisLimit);
        const match = R.settle(game.match, result, timeout ? {} : { angle, power, releaseAt: launchTick / 60 });
        const duration = (world.tick - launchTick) / 60;
        return clone(Object.assign({}, game, { status: 'flight', seq: game.seq + 1, world: start,
            shot: { angle, power, at: game.originAt + launchTick / 60 * 1000, timeout: !!timeout },
            outcome: { match, world, result, position, duration, path: timeout ? null : path, hitAt }, readyAt: game.originAt + (world.tick / 60 + R.resultHold(result)) * 1000 }));
    }
    // Keep the world moving during the shared launch lead, then replay identical fixed steps.
    function project(game, now, cache) {
        if (!cache || cache.matchId !== game.matchId || cache.seq !== game.seq) {
            const world = clone(game.world), { wait } = world.truck || {};
            // This device hears of the throw later than the room took it. Its street gives way from then on, not from
            // the middle: only the way there looks different, at the launch every device shows the same again.
            if (wait) wait.from = Math.max(wait.from, Math.min(tickAt(game, now) / 60, wait.to));
            const scene = environment(game, world);
            cache = { matchId: game.matchId, seq: game.seq, world, scene, trail: [], feedback: [], ball: null, result: null, launched: false };
        }
        const flight = game.status === 'flight' && !game.shot.timeout;
        const launchTick = flight ? Math.round((game.shot.at - game.originAt) * .06) : Infinity;
        function launchDue() {
            if (!flight || cache.launched || cache.world.tick < launchTick) return;
            cache.launched = true;
            cache.ball = R.launch(cache.scene, game.shot.angle, game.shot.power, launchTick / 60);
            cache.trail.push({ x: cache.ball.x, y: cache.ball.y });
        }
        function playback(ball, index) {
            const path = game.outcome.path, point = path[Math.min(index, path.length - 1)];
            ball.x = point[0]; ball.y = point[1]; ball.rotation = point[2];
            if (game.outcome.hitAt >= 0 && index >= game.outcome.hitAt && !ball.hits.length) ball.hits.push(game.outcome.result.obstacle || 'contact');
            if (index >= path.length - 1) ball.result = game.outcome.result;
        }
        launchDue();
        const target = game.status === 'over' ? game.world.tick : tickAt(game, now);
        while (cache.world.tick < target) {
            if (!cache.ball && skipQuiet(cache.scene, cache.world, Math.min(target, cache.launched ? target : launchTick))) {
                launchDue(); continue;
            }
            const ball = cache.ball, hadHit = ball && ball.hits.length;
            const recorded = ball && game.outcome && game.outcome.path;
            step(cache.scene, cache.world, recorded ? null : ball);
            if (recorded) playback(ball, cache.world.tick - launchTick - 1);
            if (ball) {
                cache.trail.push({ x: ball.x, y: ball.y });
                if (!hadHit && ball.hits.length) cache.feedback.push({ x: ball.x, y: ball.y, time: cache.world.tick / 60 });
                if (ball.result) {
                    cache.result = clone(game.outcome.result);
                    // At impact the field is the accepted outcome, whatever this device computed.
                    if (recorded) { cache.world = clone(game.outcome.world); attach(cache.scene, cache.world); }
                    else {
                        R.truckHit(cache.world.truck, ball.result, cache.world.tick / 60);
                        if (!ball.removed) cache.world.debris.push(ball);
                        cache.world.debris = cache.world.debris.slice(-R.WORLD.debrisLimit);
                    }
                    cache.ball = null;
                }
            }
            launchDue();
        }
        if (game.status === 'flight' && (game.shot.timeout || now >= game.shot.at + game.outcome.duration * 1000)) cache.result = game.outcome.result;
        return cache;
    }
    function create(options) {
        const now = options.now || options.net.rooms.now || Date.now, net = options.net;
        const presence = net.rooms.presence({ timeoutMs: 15000 });
        let room = null, busy = false, active = true, sweptAt = -Infinity;
        const service = net.rooms.create({ collection: 'trash_toss_rooms', identity: 'tab', layout: 'slots', presenceField: 'presence',
            minPlayers: 2, maxPlayers: 2, waitingStatus: 'waiting', occupiedStatus: 'waiting', startMode: 'host',
            isAvailable: uid => presence.isAvailable(uid), isPlaying: data => ['aim', 'flight'].includes((data.game || {}).status),
            onCreate: input => ({ options: { scene: R.config(input).scene }, revision: 0 }),
            onJoin: data => {
                if (data.game && data.game.matchId) throw Object.assign(new Error('Wait for the next match before joining'), { code: 'room/started' });
                return { ready: {} };
            },
            onLeave: (data, player, remaining, reason) => {
                const game = data.game;
                if (!game || !['aim', 'flight'].includes(game.status)) return { ready: {} };
                const match = Object.assign({}, game.match, { over: true, winner: game.seats.indexOf(remaining[0]) });
                return { status: 'results', ready: {}, game: Object.assign({}, game, { status: 'over', seq: game.seq + 1, match, endReason: reason || 'left' }) };
            },
            startPatch: (data, seats) => {
                const match = R.createMatch({ mode: 'online', scene: data.options.scene }, Math.floor(Math.random() * 0x100000000));
                const at = now();
                return { status: 'playing', game: { match, seats, names: seats.map(uid => data.players[uid].name || 'P' + (seats.indexOf(uid) + 1)),
                    status: 'aim', round: 1, active: 0, seq: 0, originAt: at, turnStartedAt: at,
                    last: [null, null], world: Object.assign({ tick: 0, debris: [], cleaning: R.createCleaning() }, R.SCENES[match.config.scene].truck ? { truck: R.createTruck(match.seed) } : null) } };
            },
        });
        const session = service.session({
            onChange(data, entry) {
                room = data ? entry : null;
                if (!data) { session.detach(); presence.reset(); }
                else presence.observe(data);
                if (options.onChange) options.onChange(data, room);
            }, onError: options.onError,
        });
        function guarded(game, build) {
            if (!room || !game) return Promise.resolve(false);
            const entry = room;
            return service.updateMatch(entry.code, { matchId: game.matchId, round: game.round, status: game.status, seq: game.seq }, (data, uid) => {
                if (!active || room !== entry) return null;
                return build(data, uid);
            });
        }
        function lobbyUpdate(build) {
            if (!room || !room.data || (room.data.game || {}).matchId) return Promise.resolve(false);
            const entry = room, revision = entry.data.revision || 0, game = entry.data.game || {};
            return service.updateMatch(entry.code, { matchId: game.matchId, round: game.round, status: game.status, seq: game.seq }, (data, uid) => {
                if (!active || room !== entry || (data.game || {}).matchId || (data.revision || 0) !== revision) return null;
                return build(data, uid);
            });
        }
        function configure(scene) {
            if (!Object.hasOwn(R.SCENES, scene)) return Promise.resolve(false);
            return lobbyUpdate((data, uid) => service.host(data) !== uid || data.options.scene === scene ? null :
                { options: Object.assign({}, data.options, { scene }), ready: {}, revision: (data.revision || 0) + 1 });
        }
        function ready(value = true) {
            return lobbyUpdate((data, uid) => ({ ready: Object.assign({}, data.ready, { [uid]: !!value }) }));
        }
        function canControl() {
            const data = room && room.data, g = data && data.game, uid = (service.currentPlayer() || {}).uid;
            return !!(g && g.status === 'aim' && g.seats[g.active] === uid && service.isConnected() && now() < g.turnStartedAt + R.WORLD.turnSeconds * 1000);
        }
        function submit(angle, power) {
            if (!canControl() || !Number.isFinite(angle) || !Number.isFinite(power) || angle < R.ANGLE.min || angle > R.ANGLE.max || power < 0 || power > 100) return Promise.resolve(false);
            const game = room.data.game, at = now();
            return guarded(game, (data, uid) => {
                const g = data.game;
                if (g.seats[g.active] !== uid || at >= g.turnStartedAt + R.WORLD.turnSeconds * 1000) return null;
                return { game: accept(g, angle, power, now(), false, at) };
            });
        }
        // Rooms everyone has walked away from: whoever comes in and, while a room is open, its
        // host clears them (docs/ROOMS.md, Cleanup). Never waited for.
        function sweep() { sweptAt = now(); service.cleanup().catch(() => {}); }
        async function poll() {
            if (!room || !room.data || busy || !service.currentPlayer() || !service.isConnected()) return;
            busy = true;
            try {
                const entry = room, data = entry.data;
                await service.heartbeat(entry.code);
                if (room !== entry) return;
                const dead = presence.disconnected(data);
                if (dead.length) { await service.releaseDisconnected(entry.code, dead); return; }
                if (service.host(data) === service.currentPlayer().uid && now() - sweptAt >= 30000) sweep();
                const g = data.game, at = now();
                if (!g || !g.matchId) return;
                if (g.status === 'aim' && at >= g.turnStartedAt + R.WORLD.turnSeconds * 1000) {
                    await guarded(g, current => ({ game: accept(current.game, 45, 0, at, true) }));
                } else if (g.status === 'flight' && at >= g.readyAt) {
                    await guarded(g, current => {
                        const old = current.game, match = old.outcome.match, last = old.last.slice();
                        if (!old.shot.timeout) {
                            const s = environment(old, old.world);
                            last[old.active] = { angle: old.shot.angle, power: old.shot.power, item: s.item, grams: s.grams, scene: s.scene, wind: s.wind, weather: s.weather, event: s.event };
                        }
                        const game = Object.assign({}, old, { match, last, round: match.round, active: match.active, seq: old.seq + 1,
                            status: match.over ? 'over' : 'aim', turnStartedAt: at, world: clone(old.outcome.world) });
                        delete game.shot; delete game.outcome; delete game.readyAt;
                        // Old weather stays active through the previous throw's short result pause.
                        advance(old, game.world, Math.max(game.world.tick, Math.floor((at - old.originAt) * .06 + 1e-7)));
                        return { status: match.over ? 'results' : 'playing', game };
                    });
                }
            } finally { busy = false; }
        }
        return { service, presence, session, now, canControl, configure, submit, poll,
            get room() { return room; },
            async create(input) { const code = await service.create(input); presence.reset(); session.attach(code); room = session.room; sweep(); return code; },
            async join(code) { code = await service.join(code); presence.reset(); session.attach(code); room = session.room; sweep(); return code; },
            async leave() { room = null; presence.reset(); await session.leave(); },
            ready,
            start: () => room ? service.start(room.code) : Promise.resolve(false),
            rematch: () => room ? service.reset(room.code) : Promise.resolve(false),
            detach() { session.detach(); room = null; presence.reset(); },
            destroy() { active = false; session.detach(); room = null; },
        };
    }
    return { create, project };
});
