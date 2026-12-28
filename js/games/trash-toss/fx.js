/* Trash Toss feedback: impacts, baskets and near misses turned into sounds and short visual effects.
 * Purely presentational. It only reads where the flying object is each frame (so local play, the CPU and
 * online replays all get the same feedback) and never touches physics or scoring.
 *
 * observe(scene, ball, result, time, key, labels, resultAt) once per frame:
 * - impacts: a sudden change in the object's velocity (from its positions, 60 Hz) is a contact; where it
 *   happened says what it hit: the ground, a bin's rim or wall, or anything else. Ground landings sound and
 *   look like the object's wind class (light: soft puff, medium: tock, heavy: thud, dust and a little shake).
 * - the result, once per throw (key): a basket celebrates by tier (the scene's top bin is tier 3: arpeggio,
 *   confetti, flash, shake; tier 2: chime and confetti; tier 1: a bright pling); a miss that touched a rim or
 *   ended right beside an opening is a near miss.
 * - contacts with people and animals: the one hit (a carried prop counts as its carrier) reacts for REACTION
 *   seconds (reactions(time)) with a voice: grown-ups grunt, the boss and mom snap, the baby cries, birds squawk
 *   and shed feathers.
 * - the garbage truck: a knock on its bodywork rocks it by how hard it was hit; a basket is graded 1–3 (rules.js)
 *   rather than ranked among bins, and grade 3 is timed to the knock-out (rules.js TRUCK.blast): crunch, boom, landing, skid.
 * - an oncoming load (rules.js ROAD) goes up in its own way: cardboard, melons or fireworks. street.js draws the pieces.
 * street(scene, time), every frame of the truck map: its tune, one phrase each time it pulls up, and its air brakes.
 * effects(time) lists what the view should draw; holdSeconds() is how long the result stays on screen.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory;
    else root.TrashTossFX = factory(root.TrashTossRules);
})(typeof window !== 'undefined' ? window : globalThis, function (R) {
    'use strict';
    const STEP = 1 / 60, IMPACT_DV = 110, TELEPORT = 80, LIFETIME = 2.4, REACTION = 1.4;
    const FEATHERS = { bird: ['#eef1ef', '#cdd6d4', '#b3bfbd'], parrot: ['#93c682', '#e4de7c', '#6cb7be'] };
    const BLAST = R.TRUCK.blast;
    const HOLD = { 3: 1.25, 2: .9, 1: .65, near: .75, plain: R.WORLD.resultSeconds };
    // The scene's bins ranked by points: the top bin is tier 3, the upper half tier 2, the rest tier 1.
    function tier(scene, points) {
        const ladder = [...new Set(scene.bins.map(bin => bin.points))].sort((a, b) => a - b);
        if (points >= ladder[ladder.length - 1]) return 3;
        return ladder.indexOf(points) >= ladder.length / 2 ? 2 : 1;
    }
    // What the object was touching on an impact frame.
    function surface(scene, ball, time) {
        const r = ball.radius || 10;
        if (ball.y - r < 3) return { kind: 'ground' };
        const bins = R.binsAt(scene, time);
        if (scene.truck) for (const part of R.TRUCK.shell) {
            const dx = Math.abs(ball.x - bins[0].x - part.x) - part.width / 2, dy = ball.y - part.y - part.height;
            if (dx < r + 8 && dy < r + 8) return { kind: 'truck', bin: bins[0], part: part.id };
        }
        for (const bin of bins) {
            const base = bin.y || 0, top = base + bin.height, half = bin.width / 2;
            if (Math.abs(ball.x - bin.x) > half + r + 4 || ball.y < base - r || ball.y > top + r + 4) continue;
            const atRim = Math.abs(ball.y - top) < r + 6 && Math.abs(Math.abs(ball.x - bin.x) - half) < r + 6;
            return { kind: atRim ? 'rim' : 'bin', bin };
        }
        return { kind: 'thud' };
    }
    function create(audio) {
        // Missing synth voices (tests, old shells) are silent; without timers an arpeggio plays at once.
        const sound = Object.assign({ tone() {}, noise() {} }, audio || {});
        const later = typeof setTimeout === 'function' ? setTimeout : fn => fn();
        let samples = [], ball = null, hits = 0, lastSound = {}, resultKey = null, list = [], hold = HOLD.plain, body = null, struck = {};
        function play(kind, time, fn) {
            if (time - (lastSound[kind] ?? -1) < .07) return;
            lastSound[kind] = time; fn();
        }
        function add(effect) { list.push(effect); if (list.length > 60) list.shift(); }
        function impact(scene, at, time, dv) {
            // Leaving the field (hurricanes, long throws) stops the object at an invisible edge: nothing to hear or see.
            if (at.x < 0 || at.x > R.playLimit(scene)) return;
            const s = Math.min(1, dv / 600), windClass = (R.ITEMS[at.item] || {}).wind || 'normal', where = surface(scene, at, time);
            if (where.kind === 'truck') {
                // Sheet metal: a tap rings, a hard hit booms and rocks the whole truck.
                play('truck', time, () => {
                    sound.tone(150 - 50 * s, .16 + .16 * s, { type: 'triangle', volume: .1 + .14 * s, slideTo: 70 });
                    sound.tone(410, .09, { type: 'square', volume: .025 + .05 * s, detune: 31, filter: { type: 'lowpass', freq: 1300 } });
                    sound.noise(.1, { volume: .03 + .07 * s, filter: { type: 'bandpass', freq: 900 } });
                });
                add({ kind: 'jolt', t: time, amp: .25 + s, from: where.part });
                add({ kind: 'spark', x: at.x, y: at.y, t: time });
            } else if (where.kind === 'ground') {
                if (windClass === 'light') play('ground', time, () => sound.noise(.07, { volume: .03 + .05 * s, filter: { type: 'lowpass', freq: 1400, to: 500 } }));
                else if (windClass === 'normal') play('ground', time, () => {
                    sound.tone(220, .07, { type: 'triangle', volume: .06 + .08 * s, slideTo: 130 });
                    sound.noise(.04, { volume: .04 * s, filter: { type: 'lowpass', freq: 900 } });
                });
                else play('ground', time, () => {
                    sound.tone(105, .22, { type: 'sine', volume: .16 + .12 * s, slideTo: 45 });
                    sound.noise(.16, { volume: .08 + .06 * s, filter: { type: 'lowpass', freq: 420, to: 120 } });
                });
                add({ kind: 'dust', x: at.x, y: 0, t: time, size: { light: .5, normal: 1, heavy: 1.8 }[windClass] * (.5 + s) });
                if (windClass === 'heavy' && s > .3) add({ kind: 'shake', t: time, amp: 3 * s, duration: .18 });
            } else if (where.kind === 'rim' || where.kind === 'bin') {
                const rim = where.kind === 'rim';
                if (where.bin.metal) play(where.kind, time, () => {
                    sound.tone(rim ? 1250 : 430, rim ? .16 : .1, { type: 'square', volume: (rim ? .04 : .05) + .05 * s, detune: 23, filter: { type: rim ? 'highpass' : 'lowpass', freq: rim ? 900 : 1500 } });
                    if (rim) sound.tone(1870, .1, { type: 'triangle', volume: .03 + .03 * s });
                });
                else play(where.kind, time, () => sound.tone(rim ? 520 : 300, .07, { type: 'triangle', volume: .06 + .06 * s, slideTo: rim ? 420 : 220 }));
                if (rim) add({ kind: 'spark', x: at.x, y: at.y, t: time });
                add({ kind: 'wobble', bin: where.bin.id, t: time, amp: (rim ? 2 : 1.2) * (.4 + s), duration: .35 });
            } else play('thud', time, () => sound.tone(180, .06, { type: 'triangle', volume: .05 + .05 * s, slideTo: 120 }));
        }
        function ownerOf(scene, id) {
            const actor = R.SCENES[scene.scene].actors.find(entry => entry.id === id);
            return actor && actor.follow || id;
        }
        function hit(scene, id, at, time) {
            const who = ownerOf(scene, id);
            struck[who] = time;
            if (who === 'bird' || who === 'parrot') {
                sound.tone(1500, .07, { type: 'square', volume: .05, slideTo: 950 });
                later(() => sound.tone(1350, .08, { type: 'square', volume: .045, slideTo: 900 }), 85);
                add({ kind: 'feathers', x: at.x, y: at.y, t: time, colors: FEATHERS[who] });
            } else if (who === 'baby') {
                sound.tone(620, .3, { type: 'triangle', volume: .09, slideTo: 520 });
                later(() => sound.tone(700, .36, { type: 'triangle', volume: .08, slideTo: 560 }), 330);
            } else if (who === 'boss' || who === 'mother') {
                sound.tone(330, .07, { type: 'square', volume: .06 });
                later(() => sound.tone(440, .13, { type: 'square', volume: .06, slideTo: 400 }), 75);
            } else {
                sound.tone(200, .13, { type: 'square', volume: .07, slideTo: 120 });
                sound.noise(.05, { volume: .05, filter: { type: 'lowpass', freq: 800 } });
            }
        }
        // The tune every garbage truck in Taiwan plays (Für Elise), a phrase at a time. It starts with the brake lights,
        // so the ears know as soon as the eyes do that the truck is stopping.
        const E = 659, D = 622, OPENING = [E, D, E, D, E, 494, 587, 523, 440];
        const TUNE = [OPENING, [262, 330, 440, 494, 0, 330, 415, 494, 523], OPENING, [262, 330, 440, 494, 0, 330, 523, 494, 440]];
        let phrase = 0, playing = 0;
        function jingle(delay, volume) {
            const mine = ++playing, notes = TUNE[phrase++ % TUNE.length];
            notes.forEach((f, i) => f && later(() => { if (mine === playing) sound.tone(f, .3, { type: 'triangle', volume: volume * (1 - .3 * i / notes.length) }); }, delay + i * 185));
        }
        // After a knock-out it comes out slow and sour.
        function dizzy(delay) {
            const mine = ++playing;
            OPENING.slice(0, 6).forEach((f, i) => later(() => { if (mine === playing) sound.tone(f * (.97 - i * .012), .3, { type: 'triangle', volume: .045, slideTo: f * (i % 2 ? .99 : .9) }); }, delay + i * 235));
        }
        // The truck's own noises, from its timetable: a phrase as the chase starts and at every stop, fainter from further
        // away, and air brakes when it stands. Knocked down the road, it has no breath left for either.
        let streetTime = null;
        function street(scene, time) {
            if (scene.qa) return;
            const now = R.truckAt(scene, time), { blast } = scene.truck, down = blast && R.blastAge(scene.truck, time) < blast.back, loud = .062 - .026 * R.clamp((now.x - 420) / 340, 0, 1);
            if (streetTime == null || time < streetTime) jingle(250, loud);
            else if (!down) {
                const { accel, speed } = R.truckAt(scene, streetTime);
                if (accel >= 0 && now.accel < 0) jingle(0, loud);
                if (speed > 0 && now.speed === 0) sound.noise(.28, { volume: .035, filter: { type: 'highpass', freq: 2600 } });
            }
            streetTime = time;
        }
        // An oncoming load goes up, `after` seconds from now, at x. hard: the garbage truck did it, not a bag.
        function spill(load, x, y, time, after, hard) {
            const at = after * 1000, big = hard ? 1.35 : 1;
            later(() => {
                sound.tone(120, .2, { type: 'sine', volume: .22 * big, slideTo: 48 });
                sound.noise(.12, { volume: .12 * big, filter: { type: 'lowpass', freq: 1500, to: 300 } });
            }, at);
            // Cardboard clatters, melons splat, fireworks whistle and bang.
            const many = (n, gap, fn) => { for (let i = 0; i < n; i++) later(() => fn(i), at + 60 + gap(i)); };
            if (load === 'boxes') many(8, i => i * 70 + i * i * 9, i => { sound.noise(.07, { volume: .075 - i * .006, filter: { type: 'bandpass', freq: 520 + i * 83 % 300 } }); sound.tone(170 + i * 37 % 90, .06, { type: 'triangle', volume: .06, slideTo: 110 }); });
            else if (load === 'melons') many(7, i => 330 + i * 75, i => { sound.tone(250 - i * 13, .12, { type: 'sine', volume: .13, slideTo: 70 }); sound.noise(.11, { volume: .085, filter: { type: 'lowpass', freq: 1100, to: 260 } }); });
            else many(10, i => i * 120, i => {
                sound.tone(700 + i * 90 % 400, .3, { type: 'sine', volume: .035, slideTo: 2100 });
                later(() => { sound.tone(95 + i * 13 % 40, .22, { type: 'sine', volume: .15, slideTo: 40 }); sound.noise(.3, { volume: .06, filter: { type: 'highpass', freq: 1800 } }); }, 330);
            });
            add({ kind: 'blast', t: time + after, x, y });
            add({ kind: 'shake', t: time + after, amp: hard ? 7 : 4, duration: .3 });
            for (const side of [-60, 40]) add({ kind: 'dust', x: x + side, y: 0, t: time + after + .05, size: 1.5 });
        }
        function smashLoad(scene, result, at, time) {
            hold = R.resultHold(result);
            spill(result.load, at.x, at.y, time, 0, false);
            [659, 880, 1175].forEach((f, i) => later(() => sound.tone(f, .14, { type: 'triangle', volume: .12 }), 120 + i * 80));
            add({ kind: 'pop', x: at.x, y: 235, t: time + .1, text: '+' + result.points, tier: 2, life: 1.6 });
        }
        // Into the truck. Grade 1: a gulp and a nod. Grade 2: the springs bottom out. Grade 3: the truck is shot down the road.
        function feed(scene, result, at, time) {
            const bin = R.binsAt(scene, time)[0], top = bin.y + bin.height, grade = result.grade;
            const chime = (notes, delay, gap, volume) => notes.forEach((f, i) => later(() => sound.tone(f, i === notes.length - 1 ? .24 : .1, { type: 'triangle', volume }), delay + i * gap));
            hold = R.resultHold(result);
            sound.tone(130, .14, { type: 'sine', volume: .14, slideTo: 62 });
            sound.noise(.1, { volume: .05, filter: { type: 'lowpass', freq: 700, to: 200 } });
            add({ kind: 'swallow', t: time, grade, item: at.item, radius: at.radius });
            if (grade < 3) {
                chime(grade === 2 ? [659, 880, 1175] : [784, 1046], 90, 80, .1 + grade * .02);
                if (grade === 2) { sound.tone(92, .3, { type: 'sine', volume: .2, slideTo: 48 }); add({ kind: 'dust', x: bin.x + R.TRUCK.axles[0], y: 0, t: time + .06, size: 1.3 }); }
                add({ kind: 'pop', x: bin.x, y: top + 40, t: time + .08, text: '+' + result.points, tier: grade });
                add({ kind: 'confetti', x: bin.x, y: top + 4, t: time + .05, count: grade === 2 ? 18 : 8, spread: 40 });
                return;
            }
            // The crunch and the shove come together; the thud, the skid and the silence after follow the truck's own clock.
            sound.tone(190, .16, { type: 'square', volume: .12, slideTo: 70 });
            later(() => {
                sound.tone(74, .5, { type: 'sine', volume: .34, slideTo: 30 });
                sound.noise(.4, { volume: .17, filter: { type: 'lowpass', freq: 1900, to: 180 } });
                sound.tone(620, .6, { type: 'triangle', volume: .06, slideTo: 190 });
            }, BLAST.lift * 1000);
            later(() => {
                sound.tone(88, .24, { type: 'sine', volume: .28, slideTo: 40 }); sound.noise(.16, { volume: .11, filter: { type: 'lowpass', freq: 700, to: 160 } });
                sound.tone(1180, .34, { type: 'sawtooth', volume: .022, slideTo: 760, detune: 31 }); sound.noise(.34, { volume: .045, filter: { type: 'highpass', freq: 2400 } });
            }, BLAST.down * 1000);
            chime([523, 659, 784, 1046, 1318], BLAST.stop * 1000 + 60, 75, .15);
            dizzy((BLAST.stop + .75) * 1000);
            add({ kind: 'blast', t: time + BLAST.lift * .5, x: at.x + 18, y: Math.max(at.y, top + 14) });
            for (const axle of R.TRUCK.axles) {
                add({ kind: 'dust', x: bin.x + axle, y: 0, t: time + BLAST.lift, size: 1.9 });
                for (const [after, size] of [[0, 1.8], [.1, 1.2], [.2, 1.2], [.3, 1.4]]) add({ kind: 'dust', x: R.truckAt(scene, time + BLAST.down + after).x + axle - 14, y: 0, t: time + BLAST.down + after, size });
            }
            add({ kind: 'shake', t: time + BLAST.lift * .5, amp: 6, duration: .32 });
            add({ kind: 'shake', t: time + BLAST.down, amp: 3, duration: .2 });
            add({ kind: 'confetti', x: bin.x + 10, y: top + 40, t: time + BLAST.lift, count: 40, spread: 70 });
            add({ kind: 'pop', x: bin.x + 90, y: 250, t: time + .28, text: '+' + (result.points - (result.chain ? result.chain.points : 0)), tier: 3, life: 2 });
            if (result.chain) {
                // On its way down the road it ploughs into what was coming.
                const { load, points, after } = result.chain, nose = R.truckAt(scene, time + after).x + 292;
                spill(load, nose, 95, time, after, true);
                add({ kind: 'pop', x: nose, y: 310, t: time + after + .08, text: '+' + points, tier: 3, life: 2.2 });
                add({ kind: 'confetti', x: nose, y: 130, t: time + after, count: 24, spread: 90 });
            }
        }
        function celebrate(scene, result, at, time) {
            if (result.grade) { feed(scene, result, Object.assign({}, body, at), time); return; }
            const bin = scene.bins.find(b => b.id === result.bin) || scene.bins.reduce((a, b) => Math.abs(b.x - at.x) < Math.abs(a.x - at.x) ? b : a);
            const level = tier(scene, result.basketPoints || result.points), top = (bin.y || 0) + bin.height;
            hold = HOLD[level];
            const notes = { 1: [784, 1046], 2: [659, 880, 1175], 3: [523, 659, 784, 1046, 1318] }[level];
            notes.forEach((f, i) => later(() => sound.tone(f, i === notes.length - 1 ? .22 : .1, { type: 'triangle', volume: .1 + level * .02 }), i * (level === 3 ? 65 : 80)));
            if (level >= 2) sound.noise(.25, { volume: .025 * level, filter: { type: 'highpass', freq: 5000 } });
            if (level === 3) sound.tone(110, .3, { type: 'sine', volume: .2, slideTo: 55 });
            add({ kind: 'pop', x: bin.x, y: top + 34, t: time, text: '+' + (result.basketPoints || result.points), tier: level });
            add({ kind: 'confetti', x: bin.x, y: top + 4, t: time, count: { 1: 8, 2: 18, 3: 40 }[level], spread: bin.width / 2 });
            add({ kind: 'wobble', bin: bin.id, t: time, amp: 2 + level * 1.5, duration: .5 });
            if (level === 3) { add({ kind: 'flash', x: bin.x, y: top, t: time }); add({ kind: 'shake', t: time, amp: 4, duration: .3 }); }
        }
        function nearMiss(scene, result, at) {
            if (!at || result.kind !== 'miss' && result.kind !== 'obstacle') return false;
            if (result.rim) return true;
            if (scene.truck) return false;
            return scene.bins.some(bin => Math.abs(Math.abs(at.x - bin.x) - bin.width / 2) < 14 && at.y < (bin.y || 0) + bin.height + 20);
        }
        return {
            observe(scene, current, result, time, key, labels, resultAt) {
                // A new throw starts fresh; the end of a flight (no ball) keeps its last samples for the result.
                if (current !== ball) { ball = current; if (current) { samples = []; hits = current.hits.length; } }
                if (current) {
                    body = { radius: current.radius, item: current.item };
                    samples.push({ x: current.x, y: current.y, t: time });
                    if (samples.length > 3) samples.shift();
                    if (samples.length === 3) {
                        const [a, b, c] = samples, d1 = b.t - a.t, d2 = c.t - b.t;
                        const jump = Math.hypot(c.x - b.x, c.y - b.y);
                        if (d1 > STEP / 2 && d2 > STEP / 2 && d1 < STEP * 2.5 && d2 < STEP * 2.5 && jump < TELEPORT) {
                            const dv = Math.hypot((c.x - b.x) / d2 - (b.x - a.x) / d1, (c.y - b.y) / d2 - (b.y - a.y) / d1);
                            if (dv > IMPACT_DV) impact(scene, { x: b.x, y: b.y, radius: current.radius, item: current.item }, time, dv);
                        }
                    }
                    // Contacts with people and animals (the view also shows −5): whoever was hit reacts. A carried
                    // prop (files, planks, cart, umbrella, wheelbarrow) counts as hitting its carrier.
                    while (current.hits.length > hits) hit(scene, current.hits[hits++], current, time);
                }
                if (result && key !== resultKey) {
                    resultKey = key; hold = HOLD.plain;
                    const at = resultAt || samples[samples.length - 1] || null;
                    // A busy page can see the same moment twice; that is not a trash bag standing still.
                    const moved = samples.filter((s, i) => !i || s.x !== samples[i - 1].x || s.y !== samples[i - 1].y);
                    // A miss ends on its first touch of the ground, before any later sample could show the stop:
                    // land it here, as hard as it was falling.
                    if (at && body && result.kind !== 'basket' && result.kind !== 'timeout' && at.y - body.radius < 3 && moved.length >= 2) {
                        const [p, q] = moved.slice(-2), dt = Math.max(STEP / 2, q.t - p.t);
                        impact(scene, { x: at.x, y: at.y, radius: body.radius, item: body.item }, time, Math.hypot(q.x - p.x, q.y - p.y) / dt);
                    }
                    if (result.kind === 'load') smashLoad(scene, result, at || { x: 0, y: 0 }, time);
                    else if (result.kind === 'basket') celebrate(scene, result, at || { x: 0, y: 0 }, time);
                    else if (nearMiss(scene, result, at)) {
                        hold = HOLD.near;
                        sound.tone(523, .14, { type: 'triangle', volume: .09 });
                        later(() => sound.tone(392, .24, { type: 'triangle', volume: .09, slideTo: 370 }), 130);
                        add({ kind: 'pop', x: at.x, y: Math.max(at.y, 40) + 40, t: time, text: (labels && labels.nearMiss) || 'So close!', tier: 0 });
                    } else if (scene.truck && result.reason === 'shell') {
                        hold = R.resultHold(result);
                        sound.tone(330, .12, { type: 'triangle', volume: .08 });
                    } else if (result.kind === 'timeout') sound.tone(160, .12, { type: 'triangle', volume: .12 });
                    else if (result.kind === 'miss') sound.tone(330, .12, { type: 'triangle', volume: .08 });
                }
            },
            // Expired effects are dropped; ones not started yet (time can step back between interpolated or
            // replayed frames) are kept for later rather than lost.
            effects(time) { list = list.filter(effect => time - effect.t < LIFETIME); return list.filter(effect => time >= effect.t); },
            street,
            holdSeconds() { return hold; },
            // Who was hit and how long ago (seconds), for the view's reactions; each lasts REACTION seconds.
            reactions(time) { const out = {}; for (const [id, at] of Object.entries(struck)) if (time >= at && time - at < REACTION) out[id] = time - at; return out; },
            // For a new field, whose clock starts again from zero.
            reset() { samples = []; ball = null; list = []; resultKey = null; hold = HOLD.plain; struck = {}; lastSound = {}; streetTime = null; phrase = 0; playing++; },
        };
    }
    return { create, tier, surface };
});
