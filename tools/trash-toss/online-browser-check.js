/* Real pages/lobbies/controller over the shared room service with an in-memory store.
 * Start a static server on 8000 and Chrome with --remote-debugging-port=9377 first.
 * node tools/trash-toss/online-browser-check.js [CDP port] [HTTP origin]
 */
'use strict';
const assert = require('node:assert/strict');
(async () => {
    const port = Number(process.argv[2] || 9377), origin = process.argv[3] || 'http://127.0.0.1:8000', preview = process.argv.includes('--lobby-preview');
    const perf = process.argv.includes('--perf');
    const legacy = process.argv.includes('--legacy-room-flow');
    const throttle = Number(process.argv.find(arg=>arg.startsWith('--throttle='))?.slice(11)||'1');
    const output = process.argv.find(arg=>arg.startsWith('--output='))?.slice(9)||'/tmp/trash-toss-online-performance.json';
    const target = await (await fetch('http://127.0.0.1:' + port + '/json/new?' + encodeURIComponent(origin + '/index.html'), { method: 'PUT' })).json();
    const socket = new WebSocket(target.webSocketDebuggerUrl), pending = new Map(); let serial = 0;
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    socket.onmessage = event => { const msg = JSON.parse(event.data); if (!msg.id) return; const task = pending.get(msg.id); if (!task) return; pending.delete(msg.id); msg.error ? task.reject(new Error(msg.error.message)) : task.resolve(msg.result); };
    function command(method, params = {}) {
        const id = ++serial;
        return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
    }
    async function evaluate(fn, ...args) {
        const expression = '(' + fn.toString() + ')(' + args.map(JSON.stringify).join(',') + ')';
        const result = await command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception.description);
        return result.result.value;
    }
    try {
        await command('Page.enable');
        const navigationDeadline = Date.now() + 15000;
        while (!await evaluate(expected => location.origin === expected && document.readyState === 'complete', new URL(origin).origin)) {
            if (Date.now() >= navigationDeadline) throw Error('Local test page did not finish navigating');
            await new Promise(resolve => setTimeout(resolve, 30));
        }
        await command('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
            if (${legacy}) {
                let create;
                Object.defineProperty(window, 'createTrashTossOnline', { configurable: true, get: () => create, set(value) {
                    create = options => { const api = value(options); api.playAgain ||= api.open; return api; };
                } });
            }
            let api; window.__throwStarts = []; window.__emptyHandFrames = 0;
            Object.defineProperty(window, 'TrashTossView', { configurable: true, get: () => api, set(value) {
                api = value; const create = value.create;
                value.create = function (canvas) {
                    const view = create(canvas), render = view.render; let flying = false;
                    view.render = function (model) {
                        window.__model = model;
                        if (window.__track && model.scene.truck) { const T = window.TrashTossRules, at = T.truckAt(model.scene, model.time); window.__track.push({ t: model.time, x: at.x, air: at.air, ball: model.ball && [model.ball.x, model.ball.y], points: model.result ? model.result.points : null }); }
                        window.__throwModel = { held: model.aiming, charging: model.charging, ball: !!model.ball };
                        if (window.__trackRelease) {
                            if (model.ball) window.__trackRelease = false;
                            else if (!model.aiming) window.__emptyHandFrames++;
                        }
                        if (model.ball && !flying) window.__throwStarts.push({ x: model.ball.x, age: model.ball.age });
                        flying = !!model.ball; return render(model);
                    }; return view;
                };
            } });
        })();` });
        await command('Emulation.setDeviceMetricsOverride', { width: preview ? 375 : perf ? 780 : 960, height: preview ? 812 : 900, deviceScaleFactor: perf ? 2 : 1, mobile: false });
        if(perf)await command('Emulation.setCPUThrottlingRate',{rate:throttle});
        // --part=core or --part=truck runs one half, so the two can run side by side (two Chromes); default: both.
        const only = process.argv.find(arg=>arg.startsWith('--part='))?.slice(7);
        const run = async (preview,perf,legacy,part) => {
            const { createRoomService, createRoomPresence } = await import('/js/net/rooms.mjs');
            const { applyRoomPatch } = await import('/js/net/rtdb-values.mjs');
            const { createRoomLobby } = await import('/js/net/room-lobby.mjs');
            const clone = value => structuredClone(value), rooms = new Map(), listeners = new Map(); let queue = Promise.resolve();
            let latency = 0;
            const samples=[];
            const notify = code => { const data = clone(rooms.get(code) || null); for (const fn of listeners.get(code) || []) setTimeout(() => fn(clone(data)), latency); };
            const errors = [], frames = [];
            window.addEventListener('error', e => errors.push(e.message));
            window.addEventListener('unhandledrejection', e => errors.push(String(e.reason?.stack || e.reason)));
            function store(control) {
                return {
                    transact(code, decide) {
                        if(control.failNext) { control.failNext=false;return Promise.reject(Object.assign(new Error('Simulated network failure'),{code:'database/network-error'})); }
                        const task = queue.then(() => {
                            const old = clone(rooms.get(code) || null), change = decide(old);
                            if (change.kind === 'create') rooms.set(code, clone(change.data));
                            if (change.kind === 'update') rooms.set(code, applyRoomPatch(old, change.data));
                            if (change.kind === 'delete') rooms.delete(code);
                            if (change.kind) notify(code);
                            return change.result;
                        }); queue = task.catch(() => {}); return task;
                    },
                    watch(code, listener) { if (!listeners.has(code)) listeners.set(code, new Set());
                        // A dropped connection hears nothing until it is back; then it gets the latest state, as the real service does.
                        const fn = data => { if (control.deaf) control.missed = data; else listener(data); }; control.hear = () => { control.deaf = false; if (control.missed !== undefined) { listener(control.missed); control.missed = undefined; } };
                        listeners.get(code).add(fn); queueMicrotask(() => fn(clone(rooms.get(code) || null))); return () => listeners.get(code).delete(fn); },
                    get: async code => clone(rooms.get(code) || null),
                    async update(code, patch) { rooms.set(code, applyRoomPatch(rooms.get(code), patch)); notify(code); },
                    async remove(code) { rooms.delete(code); notify(code); }, cleanup: async () => 0, isConnected: () => control.online,
                };
            }
            async function waitFor(test, description) {   // by hand: adds the room and the frames to its error
                const end = Date.now() + 20000;
                while (Date.now() < end) { if (test()) return; await new Promise(r => setTimeout(r, 30)); }
                throw new Error('Timed out: ' + description + ' / ' + JSON.stringify({ errors, game: rooms.get('ABCD')?.game?.status, active: rooms.get('ABCD')?.game?.active, frames: frames.map(f => ({ disabled: f.document.getElementById('tt-throw').disabled, status: f.document.getElementById('tt-status').textContent, clock: f.document.getElementById('tt-clock').textContent, overlay: f.document.getElementById('overlay').hidden, lobby: f.document.getElementById('lobby')?.hidden })) }));
            }
            for (let i = 0; i < 2; i++) {
                const frame = document.createElement('iframe'); frame.width = perf?375:460; frame.height = perf?812:860; frame.src = '/games/trash-toss.html'; frame.style.cssText = 'position:fixed;top:0;left:' + (i * (perf?385:470)) + 'px;z-index:1000;background:white'; document.body.append(frame);
                await new Promise(resolve => frame.onload = resolve);
                const w = frame.contentWindow, user = { uid: 'browser-account', name: 'Browser P' + (i + 1) }, control={online:true,failNext:false}, roomStore = store(control);
                w.addEventListener('error', e => errors.push(e.message));
                const net = { ok: true, onAuth: fn => { fn(user); return () => {}; }, currentUser: () => user,
                    signInGuest: async () => user, signInGoogle: async () => user, signOut: async () => {}, rooms: {
                        ready: async () => {}, now: Date.now,
                        presence: options => createRoomPresence(options),
                        create: config => createRoomService({ store: roomStore, getUser: () => user, sessionId: 'browser-' + i, generateCode: () => 'ABCD' }, config),
                        lobby: options => createRoomLobby({ ...options, document: w.document, parent: w.document.body }),
                    } };
                // setup is lazy; all game code and UI stay real, only the service transport is supplied here.
                w.ArcadeNet = net;
                const record = { w, document: w.document, control };
                frames.push(record);
                w.document.querySelector('[data-lang="en"]').click();
                w.document.getElementById('tt-scene').value = 'arena';
                w.document.getElementById('tt-online-room').click();
                w.document.getElementById('tt-online-room').click();
                await waitFor(() => w.document.querySelector('[data-lobby-action="create"]'), 'lobby entry');
                if (w.document.querySelectorAll('#lobby').length !== 1) throw new Error('Duplicate lobby from a double tap');
            }
            const a = frames[0], b = frames[1];
            // The garbage-truck map, played for real by a (host) and b. Both pages log what they draw; the logs must agree.
            async function truckMatch() {
                const game = () => rooms.get('ABCD').game, rules = a.w.TrashTossRules, report = { throws: [] };
                const begin = async scene => {
                    changeScene(a, scene); await waitFor(() => rooms.get('ABCD').options.scene === scene && b.document.getElementById('tt-room-scene')?.value === scene, scene + ' chosen on both pages');
                    await waitFor(() => !b.document.querySelector('[data-lobby-action="primary"]').disabled, 'guest can ready'); click(b, 'primary');
                    await waitFor(() => !a.document.querySelector('[data-lobby-action="primary"]').disabled, 'host can start'); click(a, 'primary');
                    await waitFor(() => game().status === 'aim' && frames.every(f => f.w.__model && f.w.__model.scene.scene === scene), scene + ' plays on both pages');
                };
                latency = 200; await begin('truck');
                const pages = game().seats[0] === seatOf(b) ? [b, a] : [a, b], pause = ms => new Promise(r => setTimeout(r, ms));
                const key = (f, type) => f.document.body.dispatchEvent(new f.w.KeyboardEvent(type, { key: ' ', code: 'Space', bubbles: true })), world = () => (Date.now() - game().originAt) / 1000;
                async function toss(angle, power, wanted, trouble) {
                    const f = pages[game().active], other = pages[1 - game().active], player = game().active; await waitFor(() => !f.document.getElementById('tt-throw').disabled, 'truck turn');
                    const slider = f.document.getElementById('tt-angle'); slider.value = angle; slider.dispatchEvent(new f.w.Event('input', { bubbles: true }));
                    const scene = f.w.__model.scene; let hold = power / 100 * rules.WORLD.chargeSeconds, release = null; const asked = world();
                    if (!wanted) release = world() + hold + .15;
                    // Like a player, a little more or less power for this trash and this wind, and the middle of a good moment.
                    else for (const [margin, change] of [.3, .15, .08].flatMap(margin => [0, -1, 1, -2, 2, 3, -3].map(change => [margin, change]))) {
                        const earns = (t, more) => wanted(rules.simulate(scene, angle, power + change + more, t).result); hold = (power + change) / 100 * rules.WORLD.chargeSeconds; await pause(0);
                        for (let t = world() + hold + .6; t < world() + 9 && release == null; t += .06) if (earns(t, 0) && [-margin, margin].every(off => [-.6, .6].every(more => earns(t + off, more)))) release = t;
                        if (release != null) break;
                    }
                    const searched = world(); if (release == null) throw Error('No good moment this turn: ' + JSON.stringify({ angle, power, item: scene.item, wind: scene.wind }));
                    let heard = 0, deafGap = 0; for (const page of frames) page.w.__track = []; const before = game().match.scores.slice(), seq = game().seq, until = async t => { while (world() < t) await pause(Math.max(0, Math.min(8, (t - world()) * 1000 - 2))); };
                    if (trouble === 'drop') { await until(release - hold - .15); other.control.online = false; other.control.deaf = true; setTimeout(() => { other.control.online = true; other.control.hear(); heard = world() + .1; }, 1500); }
                    if (trouble === 'resend') { f.control.failNext = true; key(f, 'keydown'); await pause(200); key(f, 'keyup'); await waitFor(() => !f.document.getElementById('tt-throw').disabled && f.document.getElementById('tt-status').textContent.includes('synchronization'), 'a lost throw is still in the hand'); if (game().seq !== seq) throw Error('A failed throw counted'); return toss(angle, power, wanted); }
                    if (world() > release - hold) throw Error('The check itself was too slow to throw in time: ' + JSON.stringify({ now: world(), begin: release - hold, asked, searched })); await until(release - hold); key(f, 'keydown'); await until(release); key(f, 'keyup');
                    await waitFor(() => game().status === 'flight', 'truck throw accepted'); const flight = clone(game()), result = flight.outcome.result; if (wanted && !wanted(result)) throw Error('Got ' + JSON.stringify({ result, power: flight.shot.power, planned: hold / rules.WORLD.chargeSeconds * 100, lateBy: world() - release, item: scene.item, wind: scene.wind }));
                    await waitFor(() => game().seq === flight.seq + 1, 'next truck turn'); await pause(latency + 120);
                    // Every frame either page drew from the launch on, against where the rules say everything is at that moment.
                    const at = (flight.shot.at - flight.originAt) / 1000, end = flight.outcome.world.tick / 60, truth = t => rules.truckAt({ ...scene, truck: (t < end ? flight : flight.outcome).world.truck }, t).x;
                    const [one, two] = [f, other].map(page => page.w.__track.filter(s => s.t >= at - .001)); let compared = 0, truckGap = 0, trashGap = 0; const flew = [one, two].map(log => log.filter(s => s.air).length);
                    for (const log of [one, two]) for (const s of log) {
                        const gap = Math.abs(s.x - truth(s.t));
                        // While it was cut off, a page cannot know of the throw; from the moment it is back it has to agree again.
                        if (log === two && s.t < heard) { deafGap = Math.max(deafGap, gap); continue; }
                        compared++; truckGap = Math.max(truckGap, gap); const point = flight.outcome.path[Math.round((s.t - at) * 60) - 1]; if (s.ball && point) trashGap = Math.max(trashGap, Math.hypot(point[0] - s.ball[0], point[1] - s.ball[1]));
                    }
                    const shown = frames.map(page => ['a', 'b'].map(side => page.document.getElementById('tt-score-' + side).textContent).join(':')); const expected = before.slice(); expected[player] += result.points;
                    if (game().match.scores.join() !== expected.join() || shown[0] !== shown[1] || shown[0] !== expected.join(':')) throw Error('Scores differ: ' + JSON.stringify({ expected, shown }));
                    if (one.some(s => s.points != null && s.points !== result.points) || two.some(s => s.points != null && s.points !== result.points)) throw Error('The pages showed different results');
                    report.throws.push({ angle, power: +flight.shot.power.toFixed(1), points: result.points, grade: result.grade || null, reason: result.chain ? 'pile-up' : result.kind === 'load' ? 'load' : result.reason || null, trouble: trouble || null, framesCompared: compared, truckGap: +truckGap.toFixed(2), trashGap: +trashGap.toFixed(2), ...(heard ? { truckGapWhileCutOff: +deafGap.toFixed(1) } : null), airborneFrames: flew }); return result;
                }
                const blast = r => r.grade === 3, shell = r => r.reason === 'shell', easy = r => r.grade === 1;
                // What is on the road differs every match, so each wish has a second choice.
                const load = r => r.kind === 'load', pile = r => !!r.chain, first = async (...wishes) => { for (const wish of wishes) try { return await toss(...wish); } catch (error) { if (!/No good moment/.test(error.message)) throw error; } throw Error('Nothing to throw at this turn'); };
                await first([15, 96, pile], [15, 96, blast]); await first([15, 96, load], [80, 93, shell]); await first([45, 44, easy, 'drop'], [45, 50, easy, 'drop'], [15, 65, easy, 'drop']); await first([15, 96, blast, 'resend'], [15, 80, r => r.grade === 2, 'resend']);
                while (game().status !== 'over') await toss(20, 25, null);
                await waitFor(() => frames.every(f => !f.document.getElementById('overlay').hidden), 'both see the final result'); report.final = frames.map(f => f.document.getElementById('overlay-title').textContent); report.rounds = game().match.round; report.scores = game().match.scores.slice();
                if (report.final[0] !== report.final[1]) throw Error('Different winners: ' + report.final);
                a.document.getElementById('overlay-btn').click(); await waitFor(() => !game().matchId && !a.document.getElementById('lobby').hidden && !a.document.getElementById('tt-room-scene').disabled, 'rematch room');
                await begin('park'); if (game().world.truck || frames.some(f => f.w.__model.scene.truck)) throw Error('The truck followed the players to another map'); return report;
            }
            const seatOf = f => Object.keys(rooms.get('ABCD').players).find(uid => rooms.get('ABCD').players[uid].name === (f === a ? 'Browser P1' : 'Browser P2'));
            async function sample(label,action) {
                frames.forEach(f=>f.w.__ttPerf.clear());const at=performance.now();
                if(action)await action();
                await new Promise(resolve=>setTimeout(resolve,1000));
                const ms=performance.now()-at;
                samples.push({label,ms,clients:frames.map(f=>({fps:f.w.__ttPerf.frames.length/ms*1000,stats:clone(f.w.__ttPerf.stats),events:clone(f.w.__ttPerf.events),mutations:f.w.__ttPerf.mutations}))});
            }
            const click = (f, action) => { const button = f.document.querySelector('[data-lobby-action="' + action + '"]'); if (!button || button.disabled) throw new Error('Unavailable action: ' + action); button.click(); };
            click(a, 'create'); await waitFor(() => rooms.has('ABCD'), 'create');
            b.document.querySelector('.lobby-code-input').value = 'ABCD'; click(b, 'join');
            await waitFor(() => Object.keys(rooms.get('ABCD').players).length === 2, 'join');
            await waitFor(() => a.document.getElementById('tt-room-scene'), 'room scene control');
            if (!b.document.getElementById('tt-room-scene').disabled) throw new Error('Guest may change host settings');
            const changeScene = (f, scene) => {
                const select = f.document.getElementById('tt-room-scene'); select.value = scene;
                select.dispatchEvent(new f.w.Event('change', { bubbles: true }));
            };
            changeScene(a, 'park'); await waitFor(() => rooms.get('ABCD').options.scene === 'park' && b.document.getElementById('tt-room-scene').value === 'park', 'room map synchronization');
            changeScene(a, 'arena'); await waitFor(() => rooms.get('ABCD').options.scene === 'arena' && b.document.getElementById('tt-room-scene').value === 'arena', 'second map selection');
            if (part === 'truck') { const truck = await truckMatch(); frames.forEach(f => f.w.frameElement.remove()); return { errors, truck }; }
            if (preview) {
                a.w.frameElement.remove(); b.w.frameElement.width = 375; b.w.frameElement.height = 812;
                b.w.frameElement.style.left = '0';
                await new Promise(r => setTimeout(r, 150));
                return { preview: true };
            }
            const ready = b.document.querySelector('[data-lobby-action="primary"]');
            const leave = b.document.querySelector('[data-lobby-action="leave"]');
            const primaryBox = ready.getBoundingClientRect(), leaveBox = leave.getBoundingClientRect();
            if (primaryBox.height < 56 || leaveBox.height < 44 || primaryBox.width <= leaveBox.width * 1.4 || primaryBox.y >= leaveBox.y) throw new Error('Ready action does not dominate the leave action');
            click(b, 'primary'); await waitFor(() => Object.values(rooms.get('ABCD').ready).some(Boolean), 'ready');
            await waitFor(() => !a.document.querySelector('[data-lobby-action="primary"]').disabled, 'host enabled'); click(a, 'primary');
            await waitFor(() => rooms.get('ABCD').game?.status === 'aim' && !a.document.getElementById('tt-throw').disabled, 'host turn UI');
            if (!b.document.getElementById('tt-throw').disabled) throw new Error('Guest controls enabled during host turn');
            if (a.document.getElementById('tt-scene').value !== 'arena' || b.document.getElementById('tt-scene').value !== 'arena') throw new Error('Scene not synchronized');
            if(perf) {
                await sample('aim');
                await sample('unchanged snapshots',async()=>{for(let i=0;i<20;i++)notify('ABCD');await new Promise(resolve=>setTimeout(resolve,100));});
                a.document.getElementById('tt-online-room').click();
                await waitFor(()=>!a.document.getElementById('lobby').hidden,'covered field');
                await sample('room dialog covers host field');
                a.document.querySelector('#lobby .lobby-close').click();
                await waitFor(()=>a.document.getElementById('lobby').hidden,'close live lobby');
            }
            latency = 200;
            if (!legacy) {
            // Losing connection while charging is visible and recoverable, not a
            // surprise room dialog or an accidental throw after finger release.
            a.document.body.dispatchEvent(new a.w.KeyboardEvent('keydown',{key:' ',code:'Space',bubbles:true}));
            await new Promise(resolve=>setTimeout(resolve,150));a.control.online=false;
            await waitFor(()=>a.document.getElementById('tt-status').textContent.includes('Reconnecting'),'reconnection feedback');
            a.document.body.dispatchEvent(new a.w.KeyboardEvent('keyup',{key:' ',code:'Space',bubbles:true}));
            if(!a.document.getElementById('lobby').hidden||rooms.get('ABCD').game.status!=='aim')throw Error('Temporary disconnect unexpectedly left the game');
            a.control.online=true;await waitFor(()=>!a.document.getElementById('tt-throw').disabled&&!a.document.getElementById('tt-status').textContent.includes('Reconnecting'),'controls recover after reconnect');
            a.control.failNext=true;
            a.document.body.dispatchEvent(new a.w.KeyboardEvent('keydown',{key:' ',code:'Space',bubbles:true}));
            await new Promise(resolve=>setTimeout(resolve,150));a.document.body.dispatchEvent(new a.w.KeyboardEvent('keyup',{key:' ',code:'Space',bubbles:true}));
            await waitFor(()=>!a.document.getElementById('tt-throw').disabled&&a.document.getElementById('tt-status').textContent.includes('synchronization'),'failed submission is explained and retryable');
            if(!a.document.getElementById('lobby').hidden||rooms.get('ABCD').game.status!=='aim')throw Error('Transient submit failure opened the room or committed a throw');
            }
            for(const f of frames){f.w.__trackRelease=true;f.w.__emptyHandFrames=0;}
            a.document.body.dispatchEvent(new a.w.KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
            await new Promise(r => setTimeout(r, 400)); a.document.body.dispatchEvent(new a.w.KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true }));
            await waitFor(() => rooms.get('ABCD').game.status === 'flight', 'host submitted throw');
            await new Promise(resolve=>setTimeout(resolve,30));
            if(!a.document.getElementById('tt-throw').disabled||!a.w.__throwModel.held)throw Error('Commit ack unlocked the input or hid the held object before the delayed snapshot');
            const shot = clone(rooms.get('ABCD').game.shot);
            await waitFor(() => b.w.__throwStarts.length > 0, 'opponent launch rendered with delayed snapshots');
            if (b.w.__throwStarts[0].age > .06) throw new Error('Opponent first visible frame skipped the launch: ' + JSON.stringify(b.w.__throwStarts));
            if(frames.some(f=>f.w.__emptyHandFrames))throw Error('Held object blinked before the shared launch');
            if(perf)await sample('flight');
            await waitFor(() => rooms.get('ABCD').game.active === 1 && !b.document.getElementById('tt-throw').disabled, 'guest turn UI');
            if (!a.document.getElementById('tt-throw').disabled) throw new Error('Host controls enabled during guest turn');
            if (a.document.getElementById('tt-score-a').textContent !== b.document.getElementById('tt-score-a').textContent) throw new Error('Score mismatch');
            a.document.getElementById('tt-online-room').click(); await waitFor(() => !a.document.getElementById('lobby').hidden, 'reopen live lobby'); click(a, 'leave');
            await waitFor(() => rooms.get('ABCD').game.status === 'over' && !b.document.getElementById('overlay').hidden, 'departure results UI');
            if (!b.document.getElementById('overlay-title').textContent.includes('wins')) throw new Error('Forfeit winner missing');
            const finishedMatch = rooms.get('ABCD').game.matchId;
            b.document.getElementById('overlay-btn').click();
            if (legacy) { await waitFor(() => !b.document.getElementById('lobby').hidden, 'legacy results room'); click(b, 'primary'); }
            await waitFor(() => !rooms.get('ABCD').game.matchId && !b.document.getElementById('lobby').hidden && !b.document.getElementById('tt-room-scene').disabled, 'one-click play again opens scene selection');
            changeScene(b, 'park');
            await waitFor(() => rooms.get('ABCD').options.scene === 'park' && b.document.getElementById('tt-scene').value === 'park', 'host switches map after the match in the same room');
            await waitFor(() => a.document.querySelector('.lobby-code-input'), 'departed player can rejoin');
            a.document.querySelector('.lobby-code-input').value = 'ABCD'; click(a,'join');
            await waitFor(() => Object.keys(rooms.get('ABCD').players).length === 2,'same room rejoined');
            await waitFor(()=>a.document.querySelector('[data-lobby-action="primary"]')&&!a.document.querySelector('[data-lobby-action="primary"]').disabled,'rejoined player can ready');
            click(a,'primary');
            await waitFor(() => !b.document.querySelector('[data-lobby-action="primary"]').disabled,'rematch ready');click(b,'primary');
            await waitFor(() => rooms.get('ABCD').game.status === 'aim' && rooms.get('ABCD').game.matchId !== finishedMatch && !b.document.getElementById('tt-throw').disabled,'selected scene starts without an extra return action');
            const retainedPlayers=Object.keys(rooms.get('ABCD').players).length;
            if (!legacy) {
            rooms.delete('ABCD');notify('ABCD');
            await waitFor(()=>frames.every(f=>!f.document.getElementById('lobby').hidden&&f.document.querySelector('.lobby-code-input')),'removed room gives a clear create/join recovery');
            if(frames.some(f=>!f.document.querySelector('.lobby-status').textContent.includes('no longer exists')))throw Error('Missing room was reported as a generic connection failure');
            }
            const result = { firstVisible: b.w.__throwStarts[0], readySize: { width: primaryBox.width, height: primaryBox.height }, leaveSize: { width: leaveBox.width, height: leaveBox.height }, shot, scene: 'park', errors, guest: b.document.getElementById('tt-scene').value, roomPlayers: retainedPlayers,samples };
            frames.forEach(f => f.w.frameElement.remove()); return result;
        };
        if (only !== 'core' && !preview && !perf && !legacy) {
            const { errors, truck } = await evaluate(run, false, false, false, 'truck'); assert.deepEqual(errors, []);
            assert.equal(truck.rounds, 5); assert.equal(truck.throws.length, 10);
            for (const toss of truck.throws) { assert.ok(toss.framesCompared > 20, 'Both pages drew this throw: ' + JSON.stringify(toss)); assert.ok(toss.truckGap < 1 && toss.trashGap < 3, 'Both pages show the same truck and trash at the same moment: ' + JSON.stringify(toss)); assert.equal(toss.airborneFrames.every(n => n > 10), toss.grade === 3); }
            console.log('Truck match (local simulation, two real pages, 200 ms snapshot delay):'); for (const toss of truck.throws) console.log('  ' + JSON.stringify(toss)); console.log('  final', truck.scores.join(':'), truck.final[0]);
            console.log('PASS: a whole garbage-truck match on two real pages with a dropped and a resent throw: same truck, trash, knock-out, score and winner, then a rematch on another map.');
            if (only === 'truck') return;
        }
        const report = await evaluate(run, preview, perf, legacy, 'core');
        if (report.preview) {
            const shot = await command('Page.captureScreenshot', { format: 'png' });
            require('node:fs').writeFileSync('/tmp/trash-toss-lobby-preview.png', Buffer.from(shot.data, 'base64'));
            console.log('Lobby preview: /tmp/trash-toss-lobby-preview.png'); return;
        }
        assert.deepEqual(report.errors, []);
        assert.equal(report.guest, 'park'); assert.equal(report.roomPlayers, 2);
        if(process.argv.includes('--expect-optimized')) {
            const unchanged=report.samples.find(sample=>sample.label==='unchanged snapshots');
            assert(unchanged.clients.every(client=>!client.events.gameChanges&&!client.events.storageWrites),'Presence-only snapshots must not refresh game state or write preferences');
            const covered=report.samples.find(sample=>sample.label==='room dialog covers host field');
            assert.equal(covered.clients[0].stats.project?.calls||0,0,'A covered field must not run local physics replay');
        }
        assert.ok(report.shot.power > 0 && report.shot.power < 100);
        console.log('Observed first frame:', report.firstVisible, 'Ready/Leave:', report.readySize, report.leaveSize);
        console.log(legacy ? 'PASS: legacy room comparison, shared launch, score synchronization and room scene change.' : 'PASS: two real game pages, room create/join/ready/start, reconnect/retry without modal interruption, continuous held object, ack-before-snapshot lock, shared launch, score synchronization, one-click rematch scene selection and removed-room recovery.');
        if(perf) {
            require('node:fs').writeFileSync(output,JSON.stringify({environment:{browser:'headless Chrome, two same-process 375x812 frames @2x',cpuThrottle:throttle,network:'local fake RTDB, 200ms snapshot delay'},...report},null,2)+'\n');
            console.log('Online samples:',JSON.stringify(report.samples.map(s=>({label:s.label,clients:s.clients.map(c=>({fps:+c.fps.toFixed(1),gameChanges:c.events.gameChanges||0,storageWrites:c.events.storageWrites||0,project:c.stats.project?.calls||0}))}))));
            console.log('Report:',output);
        }
    } finally {
        socket.close(); await fetch('http://127.0.0.1:' + port + '/json/close/' + target.id);
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
