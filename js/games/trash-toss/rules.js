/* Trash Toss: deterministic ballistics, scene geometry, CPU intent and match rules. */
(function (root, factory) {
    'use strict';
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.TrashTossRules = factory();
})(typeof window === 'object' ? window : globalThis, function () {
    'use strict';
    // launchX is where every throw leaves the thrower's hand; minimap distances count from it.
    const WORLD = Object.freeze({ width: 960, height: 540, floor: 466, launchX: 96, binFloor: 8, gravity: 700, step: 1 / 240, chargeSeconds: 1.3, turnSeconds: 12, resultSeconds: .45, debrisLimit: 40 });
    // A throw's angle in degrees. A match is ROUNDS rounds, then up to EXTRA more while tied; its score counts the
    // first ROUNDS only. A throw that hits something on its way pays PENALTY.
    const ANGLE = Object.freeze({ min: 15, max: 80 }), ROUNDS = 5, EXTRA = 3, PENALTY = -5;
    const aimAngle = angle => clamp(angle, ANGLE.min, ANGLE.max);
    // Unified flight: in calm air every object flies the same arc for the same angle and power.
    // Objects differ only in how hard the wind pushes them (wind class); grams are shown, not simulated.
    // radius is the visible size and still decides whether the whole object fits through a bin opening.
    // Classes follow area over weight, as you would guess by looking: small dense things (a screw, an apple core)
    // shrug the wind off; big hollow or flat ones (a hard hat, a frisbee, an empty can) catch it.
    const ITEMS = Object.freeze({
        paper: Object.freeze({ grams: 8, wind: 'light', radius: 8 }),
        badge: Object.freeze({ grams: 8, wind: 'light', radius: 8 }),
        cup: Object.freeze({ grams: 12, wind: 'light', radius: 10 }),
        voodoo: Object.freeze({ grams: 66, wind: 'normal', radius: 12 }),
        mouse: Object.freeze({ grams: 90, wind: 'normal', radius: 11 }),
        folder: Object.freeze({ grams: 240, wind: 'normal', radius: 13 }),
        stapler: Object.freeze({ grams: 180, wind: 'heavy', radius: 11 }),
        keyboard: Object.freeze({ grams: 420, wind: 'heavy', radius: 15 }),
        overtime: Object.freeze({ grams: 300, wind: 'heavy', radius: 13 }),
        laptop: Object.freeze({ grams: 1400, wind: 'heavy', radius: 17 }),
        sock: Object.freeze({ grams: 25, wind: 'light', radius: 10 }),
        carton: Object.freeze({ grams: 45, wind: 'light', radius: 13 }),
        duck: Object.freeze({ grams: 55, wind: 'light', radius: 12 }),
        pacifier: Object.freeze({ grams: 18, wind: 'normal', radius: 8 }),
        block: Object.freeze({ grams: 12, wind: 'normal', radius: 8 }),
        plush: Object.freeze({ grams: 180, wind: 'normal', radius: 15 }),
        slipper: Object.freeze({ grams: 160, wind: 'normal', radius: 13 }),
        remote: Object.freeze({ grams: 100, wind: 'normal', radius: 11 }),
        book: Object.freeze({ grams: 280, wind: 'heavy', radius: 12 }),
        robot: Object.freeze({ grams: 360, wind: 'heavy', radius: 14 }),
        leaf: Object.freeze({ grams: 6, wind: 'light', radius: 10 }),
        shuttlecock: Object.freeze({ grams: 5, wind: 'light', radius: 9 }),
        bottle: Object.freeze({ grams: 30, wind: 'light', radius: 11 }),
        can: Object.freeze({ grams: 16, wind: 'light', radius: 9 }),
        dogbag: Object.freeze({ grams: 45, wind: 'normal', radius: 10 }),
        seedbag: Object.freeze({ grams: 70, wind: 'normal', radius: 12 }),
        peel: Object.freeze({ grams: 55, wind: 'normal', radius: 11 }),
        frisbee: Object.freeze({ grams: 110, wind: 'light', radius: 13 }),
        apple: Object.freeze({ grams: 25, wind: 'normal', radius: 10 }),
        gnome: Object.freeze({ grams: 650, wind: 'heavy', radius: 15 }),
        receipt: Object.freeze({ grams: 4, wind: 'light', radius: 8 }),
        bubbletea: Object.freeze({ grams: 25, wind: 'light', radius: 11 }),
        snapback: Object.freeze({ grams: 90, wind: 'light', radius: 13 }),
        cassette: Object.freeze({ grams: 65, wind: 'normal', radius: 12 }),
        spraycan: Object.freeze({ grams: 120, wind: 'normal', radius: 10 }),
        mic: Object.freeze({ grams: 250, wind: 'normal', radius: 10 }),
        vinyl: Object.freeze({ grams: 150, wind: 'normal', radius: 14 }),
        deck: Object.freeze({ grams: 900, wind: 'heavy', radius: 16 }),
        boombox: Object.freeze({ grams: 2400, wind: 'heavy', radius: 16 }),
        sneaker: Object.freeze({ grams: 300, wind: 'heavy', radius: 15 }),
        bento: Object.freeze({ grams: 30, wind: 'light', radius: 13 }),
        notice: Object.freeze({ grams: 15, wind: 'light', radius: 12 }),
        screw: Object.freeze({ grams: 6, wind: 'heavy', radius: 6 }),
        tape: Object.freeze({ grams: 90, wind: 'normal', radius: 11 }),
        offcut: Object.freeze({ grams: 180, wind: 'normal', radius: 13 }),
        bolt: Object.freeze({ grams: 35, wind: 'heavy', radius: 9 }),
        screwdriver: Object.freeze({ grams: 120, wind: 'heavy', radius: 12 }),
        wrench: Object.freeze({ grams: 350, wind: 'heavy', radius: 14 }),
        helmet: Object.freeze({ grams: 320, wind: 'normal', radius: 16 }),
        brick: Object.freeze({ grams: 1800, wind: 'heavy', radius: 17 }),
        trashbag: Object.freeze({ grams: 2600, wind: 'normal', radius: 16 }),
        citybag: Object.freeze({ grams: 1500, wind: 'normal', radius: 14 }),
        redbag: Object.freeze({ grams: 220, wind: 'light', radius: 12 }),
        wovenbag: Object.freeze({ grams: 900, wind: 'normal', radius: 15 }),
        clearbag: Object.freeze({ grams: 260, wind: 'light', radius: 16 }),
        scrapbag: Object.freeze({ grams: 3200, wind: 'heavy', radius: 13 }),
        ricecooker: Object.freeze({ grams: 2300, wind: 'heavy', radius: 14 }),
        fan: Object.freeze({ grams: 1900, wind: 'normal', radius: 15 }),
        pomelo: Object.freeze({ grams: 300, wind: 'normal', radius: 12 }),
        breakfast: Object.freeze({ grams: 40, wind: 'light', radius: 11 }),
    });
    // Wind sensitivity per class: light objects take the full push, heavy ones barely notice it.
    const WIND_CLASSES = Object.freeze({ light: 1, normal: .5, heavy: .15 });
    // Shared by every object. Rain is scenery only: it never changes a flight.
    const FLIGHT = Object.freeze({ drag: .03, speed: 1.2 });
    // 所有地圖共用的清潔員設定；行走路線依滿桶位置自動安排。
    const CLEANER_SETTINGS = Object.freeze({
        speed: 220, entryMargin: 50, standOff: 30,
        warningSeconds: 1, clearSeconds: 1.3, exitDelaySeconds: .8, cooldownSeconds: 3,
        width: 36, height: 130,
    });
    // bins 的 x、actors 的 minX/maxX 都是地圖絕對座標（小地圖刻度 + 96）。
    // actors：speed 越大往返越快；y 是離地高度，minY/maxY 控制上下活動範圍。
    // follow 指定清單中前面的人物；offsetX 是沿人物面向方向的水平距離。
    // easing: 'quadratic' 保留原本在左端較慢的步調，不影響 minX/maxX 的意義。
    const SCENES = Object.freeze({
        office: Object.freeze({ width: 1080, viewWidth: 840, phoneWidth: 720, launchScale: 1, launchY: 102, outdoor: false, windScale: .65, thrower: 'employee',
            bins: Object.freeze([
                { id: 'large', x: 520, width: 100, height: 82, points: 10 },
                { id: 'medium', x: 760, width: 82, height: 96, points: 15 },
                { id: 'small', x: 1000, width: 86, height: 115, points: 25 },   // 原本 74：與競技場 55–70 分桶一樣難
            ]),
            actors: Object.freeze([
                { id: 'boss', // 主管
                    minX: 280, maxX: 780, speed: .28, easing: 'quadratic',
                    y: 0, width: 35, height: 112 },
                { id: 'files', // 主管手中的文件（捧在身前，不擋住主管的臉）
                    follow: 'boss', offsetX: 44,
                    y: 95, width: 46, height: 48 },   // 四疊（原本五疊、高 66，擋掉約兩成投擲）
            ]),
            items: Object.freeze(['paper', 'cup', 'laptop', 'mouse', 'folder', 'voodoo', 'keyboard', 'badge', 'stapler', 'overtime']) }),
        living: Object.freeze({ width: 720, viewWidth: 720, phoneWidth: 720, launchScale: 1, launchY: 76, outdoor: false, windScale: .35, thrower: 'child',
            bins: Object.freeze([
                { id: 'large', x: 400, width: 100, height: 70, points: 10 },
                { id: 'small', x: 580, width: 80, height: 88, points: 25 },
            ]),
            actors: Object.freeze([
                { id: 'mother', // 媽媽：在 10 分桶附近折返，不走到投擲者這一側；另一端走到電視櫃前，不在 25 分桶前徘徊
                    minX: 420, maxX: 880, speed: .27,   // 原本 256–736；880 讓她仍在 960 寬的畫面內
                    y: 0, width: 38, height: 130 },
                { id: 'baby', // 寶寶
                    minX: 130, maxX: 650, speed: .16,
                    y: 0, width: 46, height: 38 },
                { id: 'parrot', // 鸚鵡：只在房間中後段盤旋，不在投擲者頭上擋住出手（原本 minX 150）
                    minX: 330, maxX: 690, speed: .72,
                    minY: 141, maxY: 249, verticalSpeed: 1.4,
                    width: 37, height: 28 },
            ]),
            items: Object.freeze(['carton', 'book', 'sock', 'remote', 'block', 'duck', 'pacifier', 'plush', 'slipper', 'robot']) }),
        park: Object.freeze({ width: 1080, viewWidth: 840, phoneWidth: 720, launchScale: 1, launchY: 102, outdoor: true, windScale: .35, thrower: 'grandma',
            bins: Object.freeze([
                { id: 'large', x: 520, width: 110, height: 82, points: 10, style: 'park' },
                { id: 'medium', x: 720, width: 90, height: 96, points: 15, style: 'park' },
                { id: 'small', x: 920, width: 84, height: 115, points: 25, style: 'park' },   // 原本 72
            ]),
            actors: Object.freeze([
                { id: 'walker', // 散步路人
                    minX: 280, maxX: 780, speed: .28, easing: 'quadratic',
                    y: 0, width: 35, height: 112 },
                { id: 'cart', // 路人推車
                    follow: 'walker', offsetX: 28,
                    y: 0, width: 48, height: 50 },
                { id: 'umbrella', // 下雨時才出現的雨傘
                    follow: 'walker', offsetX: 0, followFacing: false, rainOnly: true,
                    y: 165, width: 90, height: 18 },   // 原本 118，比任何桶都寬，下雨時擋掉約四分之一投擲
                { id: 'bird', // 每隔 interval 秒飛過，飛行 duration 秒
                    motion: 'flyby', fromX: 1040, toX: -80, duration: 8, interval: 24, phaseScale: 2,
                    levels: Object.freeze([130, 300, 390]), verticalAmplitude: 55, verticalSpeed: .85,
                    width: 28, height: 16 },
            ]),
            items: Object.freeze(['can', 'bottle', 'peel', 'apple', 'leaf', 'frisbee', 'shuttlecock', 'dogbag', 'seedbag', 'gnome']) }),
        // Bin points follow measured release precision (tools/trash-toss/balance-check.js):
        // a narrower scoring window never pays less. The lowest bin in every scene is 10.
        // hardSpread: the hard CPU's aim error multiplier (see cpuPlanSteps), 1 elsewhere.
        arena: Object.freeze({ width: 1320, viewWidth: 840, phoneWidth: 720, launchScale: 1, launchY: 102, outdoor: true, windScale: .3, thrower: 'skater', hardSpread: 2,
            bins: Object.freeze([
                { id: 'large', x: 350, width: 96, height: 66, points: 10, metal: true },
                { id: 'shelf-front', x: 475, y: 100, width: 86, height: 68, points: 15, metal: true },
                { id: 'floor-front', x: 585, width: 90, height: 72, points: 15, metal: true },
                { id: 'high-front', x: 650, y: 220, width: 70, height: 70, points: 25, metal: true },
                { id: 'shelf-mid', x: 735, y: 105, width: 74, height: 76, points: 20, metal: true },
                { id: 'floor-mid', x: 820, width: 78, height: 84, points: 30, metal: true },
                { id: 'high-mid', x: 850, y: 270, width: 76, height: 66, points: 40, metal: true },
                { id: 'small', x: 920, y: 145, width: 56, height: 70, points: 40, metal: true },
                { id: 'rear-floor', x: 1005, width: 114, height: 66, points: 25, metal: true },
                { id: 'rear-mid', x: 1090, y: 135, width: 116, height: 60, points: 55, metal: true },
                { id: 'deep-high', x: 1055, y: 320, width: 86, height: 58, points: 55, metal: true },
                { id: 'deep-mid', x: 1220, y: 205, width: 87, height: 68, points: 70, metal: true },
            ]),
            actors: Object.freeze([]), // 競技場只有依滿桶派出的清潔員。
            items: Object.freeze(['receipt', 'bubbletea', 'snapback', 'cassette', 'spraycan', 'mic', 'vinyl', 'deck', 'boombox', 'sneaker']) }),
        construction: Object.freeze({ width: 1440, viewWidth: 960, phoneWidth: 720, launchScale: 1, launchY: 102, outdoor: true, windScale: .35, thrower: 'foreman', hardSpread: 2.2,
            bins: Object.freeze([
                { id: 'large', x: 520, width: 152, height: 100, points: 10, metal: true },
                { id: 'drum-near', x: 730, width: 144, height: 106, points: 15, metal: true },
                { id: 'drum-mid', x: 940, width: 136, height: 112, points: 20, metal: true },
                { id: 'drum-far', x: 1150, width: 128, height: 118, points: 25, metal: true },
                { id: 'small', x: 1360, width: 120, height: 72, points: 40, metal: true },
            ]),
            actors: Object.freeze([
                { id: 'worker', // 搬木板的工人
                    minX: 280, maxX: 680, speed: .22, easing: 'quadratic',
                    y: 0, width: 36, height: 130 },
                { id: 'worker-far', // 後方推車工人
                    minX: 660, maxX: 1020, speed: .18,
                    y: 0, width: 36, height: 130 },
                { id: 'planks', // 工人扛的木板
                    follow: 'worker', offsetX: 26,
                    y: 128, width: 70, height: 24 },   // 原本 94
                { id: 'wheelbarrow', // 工地推車
                    follow: 'worker-far', offsetX: 38,
                    y: 0, width: 64, height: 50 },
            ]),
            items: Object.freeze(['screwdriver', 'screw', 'wrench', 'bento', 'notice', 'bolt', 'offcut', 'tape', 'helmet', 'brick']) }),
        // The chase (see TRUCK and ROAD): one moving hopper, oncoming loads instead of passers-by, no cleaner, and weather mild enough that
        // reading the truck stays the point. openers: a knotted rubbish bag always comes first.
        truck: Object.freeze({ width: 1440, viewWidth: 960, phoneWidth: 720, launchScale: 1, launchY: 102, outdoor: true, windScale: .15, thrower: 'chaser', truck: true, events: false,
            weathers: Object.freeze(['calm', 'breeze', 'calm', 'drizzle', 'breeze', 'rain', 'drizzle', 'breeze']),
            bins: Object.freeze([
                { id: 'hopper', x: 500, y: 46, width: 120, height: 36, points: 10, metal: true },
            ]),
            actors: Object.freeze([]),
            openers: Object.freeze(['trashbag', 'citybag', 'wovenbag', 'redbag']),
            items: Object.freeze(['trashbag', 'citybag', 'redbag', 'wovenbag', 'clearbag', 'scrapbag', 'ricecooker', 'fan', 'pomelo', 'breakfast']) }),
    });
    // 等等我啦！The thrower runs after a garbage truck, and everything is measured from the runner: the runner stays
    // at launchX, the road slides back at `run`, and the truck drifts nearer while it is stopped and away while it
    // drives. The run never changes speed, so a throw flies exactly as it does on every other map.
    // One cycle is stop → pullAway → cruise → brake (seconds). stops: where the hopper is each time it comes to a stop,
    // one after the other; in between it drives as fast as it takes to be at the next one on time.
    // shell: the truck's solid parts, relative to the hopper's centre. The hopper itself is the scene's only bin.
    // mouth: the opening runs from the sill's outer tip up to this front edge of the roof. What passes through it is in.
    const TRUCK = Object.freeze({
        run: 155, stops: Object.freeze([660, 573, 700, 530, 760, 600, 520, 740]), stop: 1, pullAway: 1.4, cruise: 2.7, brake: .9, opening: 5.3,
        shell: Object.freeze([
            { id: 'body', x: 136, y: 40, width: 152, height: 160 },
            { id: 'cab', x: 254, y: 36, width: 76, height: 128 },
        ]), axles: Object.freeze([92, 250]), roofSlide: 420, spring: .85,
        mouth: Object.freeze({ x: 60, y: 200, slack: .05 }),
        // What a throw into the hopper is worth: its power, and for the top grade a flat smash. A standing truck takes the
        // whole blow; one driving away rolls with it, so at full speed it takes `chase` more power to shift it.
        points: Object.freeze([10, 15, 30]), strong: 70, mighty: 90, chase: 7,
        swallow: .55,
        // The knock-out, in seconds after the trash is in: shot forward at `lift`, wheels down at `down`, skidded to a
        // standstill at `stop`, somewhere from `least` to `most` along the field. How far is up to the blow: `push`,
        // `harder` for each point of power over `mighty`, and `rolling` of the speed it already had. There it waits,
        // stunned, until the runner has caught up. metre: field units to the metre, for the distance players read.
        blast: Object.freeze({ lift: .07, down: .5, stop: 1.05, push: 250, harder: 8, rolling: .3, least: 640, most: 1100, metre: 8 }),
        hold: Object.freeze({ 1: .9, 2: 1.2, 3: 2.6, load: 1.7, shell: .85 }),
    });
    const CYCLE = (() => {
        // drive: a whole cycle's driving, as seconds at top speed. top: its top speed when two stops are equally far away.
        const t = TRUCK, period = t.stop + t.pullAway + t.cruise + t.brake, drive = t.cruise + (t.pullAway + t.brake) / 2;
        return Object.freeze({ period, drive, top: t.run * period / drive });
    })();
    function stopAt(n) { const { stops } = TRUCK; return stops[(n % stops.length + stops.length) % stops.length]; }
    // The truck's place in its cycle: x is the hopper's centre and v its speed, both seen by the runner;
    // speed and accel are over the road, which is what the wheels, brake lights and suspension show.
    function cycleAt(clock, out) {
        const t = TRUCK, n = Math.floor(clock / CYCLE.period), u = clock - n * CYCLE.period, from = stopAt(n);
        const top = (t.run * CYCLE.period + stopAt(n + 1) - from) / CYCLE.drive;
        let ground = 0, speed = 0, accel = 0, w = u - t.stop;
        if (w >= 0) {
            const up = Math.min(w, t.pullAway); accel = w < t.pullAway ? top / t.pullAway : 0;
            speed = top * up / t.pullAway; ground = speed * up / 2;
            if ((w -= t.pullAway) > 0) ground += top * Math.min(w, t.cruise);
            if ((w -= t.cruise) > 0) { accel = -top / t.brake; speed = top * (1 - w / t.brake); ground += (top + speed) / 2 * w; }
        }
        out.x = from + ground - t.run * u; out.v = speed - t.run; out.speed = speed; out.accel = accel; out.cycle = u; out.air = 0;
        return out;
    }
    // The other side of the road: a little blue pickup comes the other way every few seconds, piled up with something.
    // Trash that hits it bursts the load, and so does the garbage truck when it is knocked down the road into it; either
    // way the load pays its number, double when the truck does it. It drives in the far lane, so it passes behind the truck and only the part of the
    // road on either side of the truck is where it can be hit. Tall loads stand in the way of a flat throw.
    // enter/exit: where it comes and goes; speed: towards the runner; gap and drift: seconds between one and the next.
    const ROAD = Object.freeze({
        speed: 330, gap: 4.8, drift: Object.freeze([0, .7, -.5, .9, -.8, .3, -.2, .6]), enter: 1600, exit: -140,
        front: -98, bed: -40, back: 98, low: 18, cab: 112,
        loads: Object.freeze({
            boxes: Object.freeze({ points: 10, height: 186 }), melons: Object.freeze({ points: 10, height: 118 }), fireworks: Object.freeze({ points: 20, height: 160 }),
        }),
        order: Object.freeze(['boxes', 'boxes', 'melons', 'fireworks', 'boxes', 'melons', 'fireworks']),
    });
    // The truck's timetable never changes but for a knock-out, which throws it out ahead of its cycle and starts that over
    // once the runner is back. So the state is two clock shifts (truck and oncoming lane), the knock-out in progress and
    // the last loads burst; everything's place stays a pure function of state and time for physics, CPU, drawing and
    // online replay alike. seed: where in its round of stops and loads a match begins.
    function createTruck(seed = 0) {
        return { shift: TRUCK.opening + CYCLE.period * (seed % TRUCK.stops.length), road: seed % 26880 / 100 };   // hundredths of the lane's whole pattern
    }
    // Online, a throw leaves the hand a moment after it was let go, so that both devices can show it (room.js). On a
    // field where the target drives on, that would turn a well-timed release into a miss. So the truck and the traffic
    // ease off for that long while the trash is on its way: they are where they would have been had the throw left at
    // once. A flat smash meets the nearest load almost at once, so it is made up by the launch, at an even rate: everything
    // stands nearly still for that moment instead of slipping back.
    // from: when the wait starts; launch: when the trash leaves; by: how long after the release that is (seconds).
    function truckWait(state, from, launch, by) {
        by = clamp(by, 0, .7); state.shift -= by; if (state.road != null) state.road -= by;
        if (state.blast && from < state.blast.at + state.blast.back) state.blast = { ...state.blast, at: state.blast.at + by };   // thrown while it still stands stunned
        state.wait = { from, to: launch, by };
    }
    // How far ahead of its new timetable everything still is while it eases off.
    function slack(state, time) {
        const { wait } = state; if (!wait || time >= wait.to) return 0;
        return wait.by * (1 - clamp((time - wait.from) / (wait.to - wait.from), 0, 1));
    }
    // How long ago the truck was knocked out, Infinity if it never was.
    function blastAge(state, time) { return state.blast ? time + slack(state, time) - state.blast.at : Infinity; }
    function truckAt(scene, time, out = {}) {
        // The physics lab parks the truck.
        if (scene.qa || !scene.truck) { out.x = scene.bins[0].x; out.v = out.speed = out.accel = out.cycle = out.air = 0; return out; }
        const state = scene.truck, { blast, wait } = state, t = TRUCK.blast, age = blastAge(state, time);
        if (!blast || age >= blast.back) {
            cycleAt(time + state.shift + slack(state, time), out);
            if (wait && time > wait.from && time < wait.to) out.v *= 1 - wait.by / (wait.to - wait.from);
            return out;
        }
        out.x = blast.x + blast.v * Math.min(age, t.lift); out.v = blast.v; out.speed = blast.v + TRUCK.run; out.accel = out.cycle = out.air = 0;
        if (age < t.lift) return out;
        // Over the road it leaves at once and slows evenly to a stop; the runner's own speed does the rest.
        const span = t.stop - t.lift, gone = age - t.lift, u = Math.min(1, gone / span), push = blast.far - out.x + TRUCK.run * span;
        out.x += push * u * (2 - u) - TRUCK.run * gone; out.speed = 2 * push * (1 - u) / span; out.v = out.speed - TRUCK.run;
        out.accel = -1; out.air = age < t.down ? gone / (t.down - t.lift) : 0;
        return out;
    }
    // The oncoming pickups on the field at this moment, to visit(pickup): x is its middle, burst how it lost its load
    // ({ at, by }) if it has. The object is reused; copy what has to last.
    const pickup = {};
    function eachPickup(scene, time, visit) {
        const state = scene.truck; if (scene.qa || scene.freeFlight || !state || state.road == null) return;
        const clock = time + state.road + slack(state, time), latest = Math.floor(clock / ROAD.gap) + 1;
        for (let pass = latest; pass > latest - 3; pass--) {
            const turn = (n, list) => list[(n % list.length + list.length) % list.length];
            const x = ROAD.enter - ROAD.speed * (clock - pass * ROAD.gap - turn(pass, ROAD.drift));
            if (x > ROAD.enter || x < ROAD.exit) continue;
            const load = turn(pass, ROAD.order), burst = state.bursts && state.bursts.find(b => b.pass === pass);
            pickup.pass = pass; pickup.x = x; pickup.load = load; pickup.points = ROAD.loads[load].points; pickup.height = ROAD.loads[load].height;
            pickup.burst = burst && time >= burst.at ? burst : null; visit(pickup);
        }
    }
    // Is it out in the open, clear of the truck and still ahead of the runner?
    function exposed(p, truck) { return p.x + ROAD.front > WORLD.launchX + 30 && (p.x < truck.x - 60 || p.x + ROAD.front > truck.x + TRUCK.shell[1].x + TRUCK.shell[1].width / 2); }
    // The load this trash is touching, if any.
    function loadHit(scene, ball, truck) {
        let hit = null;
        eachPickup(scene, ball.time, p => {
            if (hit || p.burst || ball.y < ROAD.low || Math.abs(ball.x - p.x) > ROAD.back + ball.radius || !exposed(p, truck)) return;
            const touches = (left, right, top) => { const dx = ball.x - clamp(ball.x, p.x + left, p.x + right), dy = ball.y - clamp(ball.y, ROAD.low, top); return dx * dx + dy * dy < ball.radius * ball.radius; };
            if (touches(ROAD.front, ROAD.bed, ROAD.cab) || touches(ROAD.bed, ROAD.back, p.height)) hit = { pass: p.pass, load: p.load, points: p.points };
        });
        return hit;
    }
    // Is something tall standing between the runner and the hopper?
    function blocked(scene, time) {
        const truck = truckAt(scene, time, {}); let tall = false;
        eachPickup(scene, time, p => { if (!p.burst && p.height > 150 && p.x < truck.x - 60 && exposed(p, truck)) tall = true; });
        return tall;
    }
    // How hard this blow shoves a truck doing `speed`.
    function shove(power, speed) { const t = TRUCK.blast; return Math.round(t.push + t.harder * (power - TRUCK.mighty) + t.rolling * speed); }
    function knock(state, time, push) {
        const t = TRUCK.blast, at = truckAt({ truck: state }, time, {}), far = clamp(at.x + push, t.least, t.most);
        // It picks up its round again at the next stop that is a short run back from there.
        let n = Math.floor((time + state.shift) / CYCLE.period) + 1;
        for (let tries = 0; tries < TRUCK.stops.length && (stopAt(n) > far - 100 || stopAt(n) < far - 340); tries++) n++;
        const back = t.stop + (far - stopAt(n)) / TRUCK.run;
        state.blast = { at: time, x: at.x, v: at.v, far, back }; state.shift = n * CYCLE.period - time - back;
    }
    // Knocked down the road at this moment, does the truck plough into an oncoming load? Then which, and how soon.
    function bowl(scene, time, push) {
        const state = Object.assign({}, scene.truck), trial = Object.assign({}, scene, { truck: state }), nose = TRUCK.shell[1].x + TRUCK.shell[1].width / 2, ahead = [];
        const from = truckAt(trial, time, {}).x + nose; eachPickup(trial, time, p => { if (!p.burst && p.x + ROAD.front > from) ahead.push(p.pass); });
        if (!ahead.length) return null;
        knock(state, time, push); let hit = null;
        for (let after = TRUCK.blast.lift; after <= TRUCK.blast.stop && !hit; after += 1 / 60) {
            const front = truckAt(trial, time + after, {}).x + nose;
            eachPickup(trial, time + after, p => { if (ahead.includes(p.pass) && p.x + ROAD.front <= front) hit = { pass: p.pass, load: p.load, points: p.points * 2, after }; });
        }
        return hit;
    }
    function truckHit(state, result, time) {
        if (!state || !result) return;
        const burst = (pass, at, by) => { state.bursts = [...(state.bursts || []), { pass, at, by }].slice(-3); };
        if (result.kind === 'load') burst(result.pass, time, 'bag');
        if (result.grade !== 3) return;
        knock(state, time, result.push || shove(TRUCK.mighty, 0));
        if (result.chain) burst(result.chain.pass, time + result.chain.after, 'truck');
    }
    // The power that knocks the truck out right now, and what a throw let go now is good for (for the bar and the truck).
    function smashPower(truck) { return TRUCK.mighty + TRUCK.chase * clamp(truck.speed / CYCLE.top, 0, 1); }
    function promise(scene, time, angle, power) {
        const full = Math.round(power);
        return full < TRUCK.strong ? 1 : angle <= 45 && full >= smashPower(truckAt(scene, time + .35, {})) ? 3 : 2;
    }
    // The points behind that promise: a knock-out that would take an oncoming load along is worth that load more.
    function prize(scene, time, angle, power) {
        const grade = promise(scene, time, angle, power), chain = grade === 3 && !scene.qa ? bowl(scene, time + .35, shove(Math.round(power), truckAt(scene, time + .35, {}).speed)) : null;
        return TRUCK.points[grade - 1] + (chain ? chain.points : 0);
    }
    // The bins as they stand at this moment: only the truck's hopper moves.
    function binsAt(scene, time) { return scene.truck ? [Object.assign({}, scene.bins[0], { x: truckAt(scene, time).x })] : scene.bins; }
    // How long a result stays on screen before the next turn. Shared, so both online players see a whole knock-out.
    function resultHold(result) { return result && (TRUCK.hold[result.grade] || TRUCK.hold[result.kind] || TRUCK.hold[result.reason]) || WORLD.resultSeconds; }
    function fieldWidth(scene) { return scene.width || SCENES[scene.scene].width; }
    // Where a flight may go before it counts as gone: the field, or the whole desktop view when the field is
    // narrower (the living room's 720 units sit in a 960-unit view, so its back wall area must keep trash visible).
    function playLimit(scene) { return Math.max(fieldWidth(scene), WORLD.width); }
    const WEATHER = Object.freeze({ calm: { wind: 8, rain: 0 }, breeze: { wind: 28, rain: 0 }, hurricane: { wind: 800, rain: .7 },
        strong: { wind: 68, rain: 0 }, drizzle: { wind: 18, rain: .22 }, rain: { wind: 22, rain: .7 }, storm: { wind: 48, rain: 1.6 } });
    // Rare round events, drawn from their own seeded stream so ordinary rounds keep their weather.
    // hurricane: a tailwind strong enough that only a gentle tap rides a light object into a bin; heavy objects
    // take the push at their wind class (.15), so they still need a real throw. 800 keeps every object a bin to aim for.
    // tornado: a funnel drifting across the field; trash that enters is lifted and flung somewhere.
    const EVENTS = Object.freeze({ chance: .08, hurricaneWind: 800, hurricaneRain: .7,
        tornado: Object.freeze({ height: 290, base: 9, top: 58, speed: .16, margin: 180 }) });
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function random(seed) {
        let value = seed >>> 0;
        return function () {
            value = (value + 0x6D2B79F5) >>> 0;
            let t = Math.imul(value ^ value >>> 15, 1 | value);
            t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }
    function config(input) {
        const c = input || {};
        return { mode: ['practice', 'cpu', 'local', 'online', 'qa'].includes(c.mode) ? c.mode : 'practice',
            scene: Object.hasOwn(SCENES, c.scene) ? c.scene : 'office',
            difficulty: ['easy', 'normal', 'hard'].includes(c.difficulty) ? c.difficulty : 'normal',
            item: ITEMS[c.item] ? c.item : 'mixed' };
    }
    function chargePower(seconds) {
        const cycle = Math.max(0, seconds) / WORLD.chargeSeconds % 2;
        return (cycle <= 1 ? cycle : 2 - cycle) * 100;
    }
    function scenario(settings, round, seed) {
        const c = config(settings), rng = random((seed + round * 7919) >>> 0);
        const layout = SCENES[c.scene], order = layout.items.slice(), orderRng = random(seed ^ 0x71ab);
        for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(orderRng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
        if (layout.openers) { const first = order.findIndex(id => layout.openers.includes(id)); [order[0], order[first]] = [order[first], order[0]]; }
        const item = c.mode === 'practice' && c.item !== 'mixed' ? c.item : order[(round - 1) % order.length];
        const weatherOrder = layout.weathers ? layout.weathers : layout.outdoor ? ['calm', 'breeze', 'strong', 'drizzle', 'rain', 'storm', 'rain', 'drizzle'] : ['calm', 'breeze'];
        const weather = weatherOrder[(round - 1 + (seed >>> 0) % weatherOrder.length) % weatherOrder.length];
        const strength = WEATHER[weather].wind * layout.windScale;
        // Reserve the former weight draw so seeded wind keeps its existing values.
        rng();
        const out = { scene: c.scene, width: layout.width, launchScale: layout.launchScale, launchY: layout.launchY, thrower: layout.thrower, item, grams: ITEMS[item].grams, weather,
            rain: WEATHER[weather].rain, wind: Math.round((rng() < .5 ? -1 : 1) * strength * (.75 + rng() * .25)),
            phase: random(seed ^ 0x182f)() * Math.PI * 2,
            bins: layout.bins.map(bin => Object.assign({}, bin)), event: null };
        if (layout.truck) out.truck = createTruck();
        // The opening round never has a rare event, so a first throw is never a hurricane or tornado.
        // Later rounds keep their own seeded roll unchanged.
        const roll = round > 1 && layout.events !== false ? random(((seed ^ 0x7e57ab1e) + round * 104729) >>> 0)() : 1;
        if (roll < EVENTS.chance) Object.assign(out, { event: 'hurricane', weather: 'hurricane', wind: EVENTS.hurricaneWind, rain: layout.outdoor ? EVENTS.hurricaneRain : 0 });
        else if (roll < EVENTS.chance * 2) out.event = 'tornado';
        return out;
    }
    // The funnel drifts slowly between the thrower's side and the back of the field.
    function tornadoAt(scene, time) {
        // Physics QA has no tornado unless its Event field forces one (qaEvent).
        if (scene.event !== 'tornado' || scene.qa && !scene.qaEvent) return null;
        const t = EVENTS.tornado, min = WORLD.launchX + t.margin, max = fieldWidth(scene) - t.margin * .6;
        return { x: (min + max) / 2 + Math.sin(time * t.speed + scene.phase * 3) * (max - min) / 2, height: t.height, base: t.base, top: t.top };
    }
    // Inside the funnel: narrow at the ground, wide at the top.
    function inTornado(funnel, ball) {
        if (!funnel || ball.y < 0 || ball.y > funnel.height) return false;
        const half = funnel.base + (funnel.top - funnel.base) * ball.y / funnel.height;
        return Math.abs(ball.x - funnel.x) < half + ball.radius * .5;
    }
    // Lift the trash to the top of the funnel and fling it on a seeded, repeatable path.
    function fling(scene, ball, funnel) {
        const pick = random(((Math.floor(ball.time * 240) * 2654435761) ^ Math.floor(scene.phase * 1e6)) >>> 0);
        const angle = (20 + pick() * 140) * Math.PI / 180, speed = 260 + pick() * 300;
        ball.x = funnel.x; ball.y = funnel.height + ball.radius + 4;
        ball.vx = Math.cos(angle) * speed; ball.vy = Math.sin(angle) * speed;
        ball.flung = true;
    }
    function properties(scene) {
        const item = ITEMS[scene.item];
        return Object.assign({}, item, { grams: item.grams, windClass: item.wind, wind: WIND_CLASSES[item.wind], drag: FLIGHT.drag, speed: FLIGHT.speed });
    }
    // Physics steps 240 times a second. The helpers below compute exactly the same numbers as
    // the public functions, but reuse objects instead of allocating new ones on every step.
    const propertyCache = new Map();
    function itemProperties(item) {
        let value = propertyCache.get(item);
        if (!value) { value = Object.freeze(properties({ item })); propertyCache.set(item, value); }
        return value;
    }
    // Writes into `into` when given (a reused scratch box); otherwise returns a new box.
    function actorPosition(actor, scene, time, owners, into) {
        if (actor.rainOnly && !scene.rain) return null;
        let x, y = actor.y || 0, direction;
        if (actor.follow) {
            const owner = owners.get(actor.follow);
            if (!owner) return null;
            x = owner.x + actor.offsetX * owner.direction;
            if (actor.followFacing !== false) direction = owner.direction;
        } else if (actor.motion === 'flyby') {
            const clock = time + scene.phase * actor.phaseScale;
            const pass = Math.floor(clock / actor.interval), flight = clock % actor.interval;
            if (flight >= actor.duration) return null;
            x = actor.fromX + flight * ((actor.toX - actor.fromX) / actor.duration);
            direction = actor.toX >= actor.fromX ? 1 : -1;
            y = actor.levels[pass % actor.levels.length] + Math.sin(flight * actor.verticalSpeed + scene.phase) * actor.verticalAmplitude;
        } else {
            const phase = time * actor.speed + scene.phase, wave = Math.sin(phase);
            x = actor.easing === 'quadratic' ? actor.minX + Math.pow((wave + 1) / 2, 2) * (actor.maxX - actor.minX) :
                (actor.minX + actor.maxX) / 2 + wave * ((actor.maxX - actor.minX) / 2);
            direction = Math.cos(phase) >= 0 ? 1 : -1;
            if (actor.minY != null) y = (actor.minY + actor.maxY) / 2 + Math.sin(time * actor.verticalSpeed + scene.phase) * ((actor.maxY - actor.minY) / 2);
        }
        if (into) {
            into.id = actor.id; into.x = x; into.y = y; into.width = actor.width; into.height = actor.height;
            into.direction = direction == null ? undefined : direction;
            return into;
        }
        const box = { id: actor.id, x, y, width: actor.width, height: actor.height };
        if (direction != null) box.direction = direction;
        return box;
    }
    // A session clock drives actors independently of rounds, releases and device handoff.
    function obstacles(scene, time) {
        if (scene.qa) return [];
        const janitor = cleaner(scene, time), out = janitor ? [janitor] : [], owners = new Map();
        for (const actor of SCENES[scene.scene].actors) {
            const box = actorPosition(actor, scene, time, owners);
            if (box) { out.push(box); owners.set(box.id, box); }
        }
        return out;
    }
    // Same boxes, same order as obstacles(), visited one by one in reused scratch objects.
    // The visitor must not keep a box past its call.
    const scratchBoxes = new WeakMap(), scratchOwners = new Map();
    function eachObstacle(scene, time, visit) {
        if (scene.qa) return;
        const layout = SCENES[scene.scene];
        let boxes = scratchBoxes.get(layout);
        if (!boxes) { boxes = { cleaner: {}, actors: layout.actors.map(() => ({})) }; scratchBoxes.set(layout, boxes); }
        if (cleaner(scene, time, boxes.cleaner)) visit(boxes.cleaner);
        scratchOwners.clear();
        for (let i = 0; i < layout.actors.length; i++) {
            const box = actorPosition(layout.actors[i], scene, time, scratchOwners, boxes.actors[i]);
            if (box) { scratchOwners.set(box.id, box); visit(box); }
        }
    }
    function launch(scene, angle, power, releaseAt) {
        const item = properties(scene), radians = aimAngle(angle) * Math.PI / 180;
        const speed = (100 + clamp(power, 0, 100) * 4.8) * item.speed * 1.64 * (scene.launchScale || SCENES[scene.scene].launchScale);
        const ball = { x: WORLD.launchX, y: scene.launchY || SCENES[scene.scene].launchY, vx: Math.cos(radians) * speed, vy: Math.sin(radians) * speed,
            time: releaseAt || 0, age: 0, rotation: 0, radius: item.radius, item: scene.item, grams: item.grams,
            rim: false, blocked: false, quiet: 0, supported: false, supportAt: -1e9, hits: [], entries: {}, resting: false, result: null, crossing: null };
        // The truck scores by how hard the throw was; shell: touched the truck's bodywork; offset: from the mouth's centre.
        if (scene.truck) Object.assign(ball, { power: clamp(power, 0, 100), shell: false, offset: null, slide: 0 });
        return ball;
    }
    function acceleration(scene, ball) {
        const item = itemProperties(ball.item);
        const drag = item.drag * 1.64;
        const wind = scene.wind * 2.7 * item.wind;
        return { x: wind - drag * ball.vx, y: -WORLD.gravity - drag * ball.vy, wind, drag };
    }
    function intersects(ball, box) {
        const x = clamp(ball.x, box.x - box.width / 2, box.x + box.width / 2);
        const y = clamp(ball.y, box.y, box.y + box.height);
        return Math.hypot(ball.x - x, ball.y - y) < ball.radius;
    }
    function wall(ball, box, restitution, rim) {
        if (!intersects(ball, box)) return false;
        const x = clamp(ball.x, box.x - box.width / 2, box.x + box.width / 2);
        const y = clamp(ball.y, box.y, box.y + box.height);
        let nx = ball.x - x, ny = ball.y - y, distance = Math.hypot(nx, ny);
        if (distance < 1e-8) {
            const sides = [
                { d: ball.x - (box.x - box.width / 2), nx: -1, ny: 0 },
                { d: box.x + box.width / 2 - ball.x, nx: 1, ny: 0 },
                { d: ball.y - box.y, nx: 0, ny: -1 },
                { d: box.y + box.height - ball.y, nx: 0, ny: 1 },
            ].sort((a, b) => a.d - b.d);
            nx = sides[0].nx; ny = sides[0].ny; distance = -sides[0].d;
        } else { nx /= distance; ny /= distance; }
        ball.x += nx * (ball.radius - distance + 0.02);
        ball.y += ny * (ball.radius - distance + 0.02);
        const toward = ball.vx * nx + ball.vy * ny;
        const bounce = 1 + (restitution == null ? .42 : restitution);
        if (toward < 0) { ball.vx -= bounce * toward * nx; ball.vy -= bounce * toward * ny; }
        if (ny > .5 && (rim !== false || box.support)) ball.supported = true;
        if (rim !== false) ball.rim = true;
        return true;
    }
    function collideDebris(ball, debris) {
        for (const scrap of debris) {
            if (scrap === ball || scrap.removed) continue;
            let nx = ball.x - scrap.x, ny = ball.y - scrap.y;
            const distance = Math.hypot(nx, ny), overlap = ball.radius + scrap.radius - distance;
            if (overlap <= 0) continue;
            if (distance < .001) { nx = 0; ny = 1; } else { nx /= distance; ny /= distance; }
            ball.x += nx * (overlap + .02); ball.y += ny * (overlap + .02);
            const toward = ball.vx * nx + ball.vy * ny;
            if (toward < 0) { ball.vx -= 1.25 * toward * nx; ball.vy -= 1.25 * toward * ny; }
            if (ny > .5) { ball.vx *= .8; ball.supported = true; }
            ball.blocked = true;
        }
    }
    let struck = null;
    function hitObstacle(box) { if (wall(struck, box, .35, false) && !struck.hits.includes(box.id)) struck.hits.push(box.id); }
    const binEdge = { x: 0, y: 0, width: 0, height: 0, support: false };
    function edge(x, y, width, height, support) {
        binEdge.x = x; binEdge.y = y; binEdge.width = width; binEdge.height = height; binEdge.support = support;
        return binEdge;
    }
    // The truck's bodywork, bounced off in the truck's own frame: a truck driving away gives, one closing in bats.
    function hitTruck(scene, ball, truck, dt) {
        // On the runner's side of the roof's edge and above the sill there is nothing to hit, only the way in.
        const bin = scene.bins[0], m = TRUCK.mouth, rim = bin.y + bin.height, spare = m.slack * (m.y - rim);
        const open = ball.y > rim - spare && ball.x < truck.x + m.x;
        ball.vx -= truck.v;
        if (!open) wall(ball, edge(truck.x - bin.width / 2 + 3, bin.y, 6, bin.height, false));
        wall(ball, edge(truck.x, bin.y, bin.width, WORLD.binFloor, true), .2, false);
        for (const part of TRUCK.shell) {
            if (open && part.id === 'body') continue;
            const above = ball.y > part.y + part.height;
            if (!wall(ball, edge(truck.x + part.x, part.y, part.width, part.height, true), above ? .35 : TRUCK.spring, false)) continue;
            ball.shell = true;
            // Nothing stays on a roof: it skids off over the cab.
            if (above) ball.vx += TRUCK.roofSlide * dt;
        }
        ball.vx += truck.v;
    }
    // Did it pass through the opening in this step? Both points are seen from the truck, y above the road.
    function entersMouth(bin, fromX, fromY, toX, toY) {
        const m = TRUCK.mouth, left = -bin.width / 2, low = bin.y + bin.height, dx = m.x - left, dy = m.y - low;
        const from = dx * (fromY - low) - dy * (fromX - left), to = dx * (toY - low) - dy * (toX - left);
        if (from < 0 || to >= 0) return false;
        const along = (fromX + (toX - fromX) * from / (from - to) - left) / dx;
        return along >= -m.slack && along <= 1 + m.slack;
    }
    // sideways: its speed as the truck sees it. Flat and hard enough it shoves the truck away; from above it only rocks it.
    function basketGrade(ball, sideways, truck) {
        const power = Math.round(ball.power), flat = Math.abs(sideways) >= -ball.vy;
        const grade = power < TRUCK.strong ? 1 : flat && !ball.shell && power >= smashPower(truck) ? 3 : 2;
        return { grade, almost: power < TRUCK.mighty || grade === 3 ? null : !flat ? 'lob' : ball.shell ? 'bounced' : 'moving' };
    }
    const place = {};
    // One step of the chase. Same air, same gravity; the hopper, the bodywork and the road are what move.
    function tickTruck(scene, ball, dt, aftermath) {
        const bin = scene.bins[0], road = scene.qa ? 0 : TRUCK.run, rim = bin.y + bin.height;
        ball.time += dt; ball.age += dt;
        const truck = truckAt(scene, ball.time, place);
        if (aftermath && ball.result && ball.result.kind === 'basket') {
            // Swallowed: it keeps its speed, knocks about inside, settles at the sill and is gone once the blade has passed.
            const side = bin.width / 2 - ball.radius;
            ball.vy -= WORLD.gravity * dt; ball.y = Math.max(rim - 6, ball.y + ball.vy * dt);
            ball.offset += ball.slide * dt; ball.slide *= Math.exp(-dt * 4);
            if (Math.abs(ball.offset) > side) ball.slide = -Math.sign(ball.offset) * Math.max(60, Math.abs(ball.slide) * .25);
            ball.x = truck.x + ball.offset;
            if (ball.time - ball.caughtAt >= TRUCK.swallow) ball.removed = true;
            return;
        }
        const force = acceleration(scene, ball), fromX = ball.x - truck.x + truck.v * dt, fromY = ball.y;
        ball.vx += force.x * dt; ball.vy += force.y * dt;
        ball.x += ball.vx * dt; ball.y += ball.vy * dt;
        ball.rotation += ball.vx * dt / 40;
        if (!scene.freeFlight) {
            const offset = ball.x - truck.x, load = !aftermath && !ball.result && loadHit(scene, ball, truck);
            if (load) {
                // The load goes up; the bag that did it drops back into the road.
                ball.result = Object.assign({ kind: 'load', penalty: 0, flung: false }, load); ball.crossing = ball.x; ball.vx = -160; ball.vy = 170; return;
            }
            if (!aftermath && !ball.result && entersMouth(bin, fromX, fromY, offset, ball.y)) {
                const { grade, almost } = basketGrade(ball, ball.vx - truck.v, truck), push = grade === 3 ? shove(Math.round(ball.power), truck.speed) : 0;
                const chain = push && !scene.qa ? bowl(scene, ball.time, push) : null, points = TRUCK.points[grade - 1] + (chain ? chain.points : 0);
                ball.crossing = ball.x; ball.offset = offset; ball.slide = ball.vx - truck.v; ball.caughtAt = ball.time;
                ball.result = { kind: 'basket', bin: bin.id, points, basketPoints: points, penalty: 0, flung: false, grade, almost };
                if (push) { ball.result.push = push; if (chain) ball.result.chain = chain; }
                return;
            }
            hitTruck(scene, ball, truck, dt);
        }
        if (ball.y <= ball.radius) {
            // The road drags it backwards: litter leaves with the street instead of hanging beside the runner.
            ball.y = ball.radius;
            if (ball.vy < 0) { ball.vy = Math.abs(ball.vy) < 45 ? 0 : -ball.vy * .2; ball.vx = (ball.vx + road) * .65 - road; }
            if (!ball.result) ball.result = truckMiss(ball, truck);
            if (scene.qa && !ball.vy && Math.abs(ball.vx) < 18) { ball.resting = true; ball.vx = 0; }
        }
        if (!scene.freeFlight && (ball.x < -40 || ball.x > playLimit(scene) + 40) || ball.age >= (aftermath ? 14 : scene.freeFlight ? 20 : 7)) {
            if (!ball.result) ball.result = truckMiss(ball, truck);
            ball.removed = true;
        }
    }
    // Why it missed: off the bodywork, off the lip, fell behind the truck, or flew past it.
    function truckMiss(ball, truck) {
        return { kind: 'miss', points: 0, rim: ball.rim, blocked: false, flung: false,
            reason: ball.shell ? 'shell' : ball.rim ? 'rim' : ball.x < truck.x ? 'short' : 'long' };
    }
    function tick(scene, ball, dt, debris, aftermath) {
        if (scene.truck) { tickTruck(scene, ball, dt, aftermath); return; }
        const previous = { x: ball.x, y: ball.y }, force = acceleration(scene, ball);
        ball.supported = false;
        ball.time += dt; ball.age += dt;
        ball.vx += force.x * dt;
        ball.vy += force.y * dt;
        ball.x += ball.vx * dt; ball.y += ball.vy * dt;
        ball.rotation += ball.vx * dt / 40;
        const bins = scene.freeFlight ? [] : scene.bins;
        // Remember an approach from above even when the object first touches the rim.
        // Collision correction can move it through the opening on a later step.
        if (!aftermath) for (const bin of bins) {
            const level = (bin.y || 0) + bin.height + ball.radius;
            if (ball.vy < 0 && previous.y >= level && ball.y < level) {
                const ratio = (previous.y - level) / (previous.y - ball.y);
                const x = previous.x + (ball.x - previous.x) * ratio;
                ball.crossing = x;
                if (Math.abs(x - bin.x) <= bin.width / 2 + ball.radius) ball.entries[bin.id] = true;
            }
        }
        if (!aftermath) { struck = ball; eachObstacle(scene, ball.time, hitObstacle); struck = null; }
        // Trash flung out above the funnel can fall back in and be caught again.
        if (!aftermath && scene.event === 'tornado') {
            const funnel = tornadoAt(scene, ball.time);
            if (inTornado(funnel, ball)) fling(scene, ball, funnel);
        }
        collideDebris(ball, debris);
        for (const bin of bins) {
            for (const side of [-1, 1]) wall(ball, edge(bin.x + side * (bin.width / 2 - 3), bin.y || 0, 6, bin.height, false));
            if (bin.y) wall(ball, edge(bin.x, bin.y, bin.width, WORLD.binFloor, true), .2, false);
        }
        if (!aftermath) for (const bin of bins) {
            const level = (bin.y || 0) + bin.height + ball.radius;
            if (ball.entries[bin.id]) {
                if (ball.vy < 0 && ball.y + ball.radius <= (bin.y || 0) + bin.height && Math.abs(ball.x - bin.x) <= bin.width / 2 - 6 - ball.radius) {
                    const penalty = ball.hits.length ? PENALTY : 0;
                    ball.result = { kind: 'basket', bin: bin.id, points: bin.points + penalty, basketPoints: bin.points, penalty, flung: !!ball.flung }; return;
                }
                if (Math.abs(ball.x - bin.x) > bin.width / 2 + ball.radius || ball.y > level) delete ball.entries[bin.id];
            }
        }
        const containingBin = !scene.freeFlight && scene.bins.find(bin => Math.abs(ball.x - bin.x) <= bin.width / 2 - 6 - ball.radius && ball.y >= (bin.y || 0) && ball.y < (bin.y || 0) + bin.height);
        const floor = (containingBin ? (containingBin.y || 0) + WORLD.binFloor : 0) + ball.radius;
        if (ball.y <= floor) {
            ball.y = floor; ball.supported = true;
            if (ball.vy < 0) { ball.vy = Math.abs(ball.vy) < 45 ? 0 : -ball.vy * .2; ball.vx *= .65; }
            if (!ball.result) ball.result = missResult(ball);
        }
        if ((!scene.freeFlight && (ball.x < -40 || ball.x > playLimit(scene) + 40)) || ball.age >= (scene.freeFlight ? 20 : scene.scene === 'construction' ? 6 : 5) && !aftermath) {
            if (!ball.result) ball.result = missResult(ball);
            ball.removed = true;
        }
        if (ball.supported) ball.supportAt = ball.time;
        ball.quiet = ball.time - ball.supportAt < .06 && Math.hypot(ball.vx, ball.vy) < 18 ? ball.quiet + dt : 0;
        if (ball.quiet >= .12) {
            if (!ball.result) ball.result = missResult(ball);
            ball.resting = true; ball.vx = 0; ball.vy = 0;
        }
    }
    function missResult(ball) {
        return { kind: ball.hits.length ? 'obstacle' : 'miss', obstacle: ball.hits[0], points: ball.hits.length ? PENALTY : 0, rim: ball.rim, blocked: ball.blocked, flung: !!ball.flung };
    }
    // A step may move the trash at most this far, so it can never cross a 6-unit bin wall's
    // midline (3 + the smallest radius, 6) in one step and be pushed out on the wrong side.
    const MAX_TRAVEL = 6;
    function advance(scene, ball, dt, debris, aftermath) {
        // The shell supplies 1/60 s; four small steps prevent thin-rim tunnelling. Very fast trash
        // (hurricane tailwinds) gets more steps; ordinary throws keep exactly four.
        const force = acceleration(scene, ball);
        const reach = (Math.hypot(ball.vx, ball.vy) + Math.hypot(force.x, force.y) * dt) * dt;
        const steps = Math.max(1, Math.ceil(dt / WORLD.step), Math.ceil(reach / MAX_TRAVEL));
        for (let i = 0; i < steps && !ball.resting && !ball.removed && (!ball.result || aftermath); i++) tick(scene, ball, dt / steps, debris || [], aftermath);
        return ball;
    }
    // How far this wind carries this object, for the HUD: 0 (barely) to 3 (a lot), plus its direction.
    // Drift is linear in |wind| × class factor (about 7 px of landing shift per unit at the most exposed
    // angle); the steps sit near 15, 40 and 90 px so a lit arrow always means a bin-sized correction.
    const DRIFT_STEPS = [2, 6, 13];
    function drift(scene) {
        const push = Math.abs(scene.wind) * WIND_CLASSES[ITEMS[scene.item].wind];
        return { level: DRIFT_STEPS.filter(step => push >= step).length, direction: scene.wind < 0 ? -1 : 1 };
    }
    function simulate(scene, angle, power, releaseAt, debris) {
        const ball = launch(scene, angle, power, releaseAt);
        while (!ball.result) advance(scene, ball, 1 / 60, debris);
        return ball;
    }
    function traceFlight(scene, angle, power, options) {
        const environment = Object.assign({}, scene, { qa: true, freeFlight: options && options.freeFlight === false ? false : true });
        const ball = launch(environment, angle, power, 0), initial = Object.assign({}, ball, { entries: {}, hits: [] });
        const points = [{ x: ball.x, y: ball.y }];
        let peak = ball.y;
        while (!ball.result) {
            advance(environment, ball, 1 / 60);
            points.push({ x: ball.x, y: ball.y }); peak = Math.max(peak, ball.y);
        }
        return { initial, ball, points, peak, range: ball.x - initial.x, seconds: ball.age, force: acceleration(environment, initial) };
    }
    function binContents(scene, debris) {
        if (scene.truck) return { [scene.bins[0].id]: { count: 0, fill: 0 } };   // the truck presses its load away
        return Object.fromEntries(scene.bins.map(bin => {
            const inside = debris.filter(b => !b.removed && Math.abs(b.x - bin.x) <= bin.width / 2 - 6 && b.y >= (bin.y || 0) && b.y <= (bin.y || 0) + bin.height);
            return [bin.id, { count: inside.length, fill: Math.min(1, inside.reduce((top, b) => Math.max(top, b.y + b.radius - (bin.y || 0)), 0) / bin.height) }];
        }));
    }
    function createCleaning() { return { active: null, readyAt: 0 }; }
    function cleaner(scene, time, into) {
        const job = scene.cleaning && scene.cleaning.active;
        if (!job || time < job.startAt || time >= job.endAt) return null;
        const progress = time < job.arriveAt ? (time - job.startAt) / job.travel :
            time > job.leaveAt ? 1 - (time - job.leaveAt) / job.travel : 1;
        return Object.assign(into || {}, { id: 'cleaner', x: job.from + (job.to - job.from) * clamp(progress, 0, 1),
            direction: (job.to >= job.from ? 1 : -1) * (time < job.leaveAt ? 1 : -1),
            y: 0, width: CLEANER_SETTINGS.width, height: CLEANER_SETTINGS.height, working: time >= job.arriveAt && time < job.leaveAt, reach: job.height || 0, carrying: time >= job.clearAt });
    }
    function advanceCleaning(scene, state, debris, time) {
        if (scene.qa || scene.truck) return;
        const job = state.active;
        if (job) {
            if (!job.cleared && time >= job.clearAt) {
                const bin = scene.bins.find(b => b.id === job.bin);
                for (const scrap of debris) if (Math.abs(scrap.x - bin.x) <= bin.width / 2 - 6 && scrap.y >= (bin.y || 0) && scrap.y <= (bin.y || 0) + bin.height) scrap.removed = true;
                job.cleared = true;
            }
            if (time >= job.endAt) { state.active = null; state.readyAt = time + CLEANER_SETTINGS.cooldownSeconds; }
            return;
        }
        if (time < state.readyAt) return;
        const contents = binContents(scene, debris.filter(b => b.resting));
        const full = scene.bins.find(b => contents[b.id].count >= 3 && (contents[b.id].fill >= .72 || contents[b.id].count >= 10));
        if (!full) return;
        const from = full.x < fieldWidth(scene) / 2 ? -CLEANER_SETTINGS.entryMargin : fieldWidth(scene) + CLEANER_SETTINGS.entryMargin;
        const to = full.x + (from < 0 ? -1 : 1) * (full.width / 2 + CLEANER_SETTINGS.standOff), travel = Math.abs(to - from) / CLEANER_SETTINGS.speed;
        const startAt = time + CLEANER_SETTINGS.warningSeconds, arriveAt = startAt + travel, clearAt = arriveAt + CLEANER_SETTINGS.clearSeconds, leaveAt = clearAt + CLEANER_SETTINGS.exitDelaySeconds;
        state.active = { height: full.y || 0, bin: full.id, points: full.points, from, to, travel, startAt, arriveAt, clearAt, leaveAt, endAt: leaveAt + travel, cleared: false };
    }
    // The CPU chases by the same timetable the player can see: pick a throw, work out where it comes down and
    // when, and let go so the hopper is there. Skill is how high it dares to aim and how well its hand keeps time.
    const CHASER = Object.freeze({
        easy: { grades: [1, 1, 1, 2], angle: 9, power: 12, time: 1.3 },
        normal: { grades: [1, 2, 2, 3], angle: 4, power: 7, time: .6 },
        hard: { grades: [2, 3, 3, 3, 3], angle: 1.2, power: 8, time: .6 },
    });
    const THROWS = Object.freeze({ 1: { angle: [42, 60, 3], power: [38, 66, 2] }, 2: { angle: [75, 79, 1], power: [71, 86, 2] }, 3: { angle: [15, 18, 1], power: 96 } });
    // Where and when a throw comes back down to the middle of the hopper's mouth, wherever the truck is.
    function descent(scene, angle, power) {
        const flight = Object.assign({}, scene, { freeFlight: true }), ball = launch(flight, angle, power, 0), level = (scene.bins[0].y + scene.bins[0].height + TRUCK.mouth.y) / 2;
        while (ball.age < 6) { const y = ball.y; advance(flight, ball, 1 / 60); if (ball.vy < 0 && y >= level && ball.y < level) return { x: ball.x, seconds: ball.age }; }
        return null;
    }
    function* truckPlanSteps(scene, difficulty, seed, worldTime) {
        const rng = random(seed), skill = CHASER[difficulty] || CHASER.normal, grade = skill.grades[Math.floor(rng() * skill.grades.length)], range = THROWS[grade], now = worldTime || 0;
        let best = null;
        // The smash: flat, near full power, timed for the moment the truck gives way least.
        if (grade === 3) for (let angle = range.angle[0]; angle <= range.angle[1]; angle += range.angle[2]) for (let at = 1.5; at < 1.5 + CYCLE.period; at += .1) {
            const shot = simulate(scene, angle, range.power, now + at), value = (shot.result.grade || 0) * 100 - truckAt(scene, shot.time, place).speed * .3 - at * 3; yield;
            if (!best || value > best.value) best = { angle, power: range.power, releaseAt: at, value };
        }
        else for (let angle = range.angle[0]; angle <= range.angle[1]; angle += range.angle[2]) for (let power = range.power[0]; power <= range.power[1]; power += range.power[2]) {
            const fall = descent(scene, angle, power); yield;
            if (!fall) continue;
            for (let at = 1.5; at < 1.5 + CYCLE.period; at += .1) {
                const truck = truckAt(scene, now + at + fall.seconds, place), miss = Math.abs(fall.x - truck.x);
                // Dead centre, then a moment when the truck is not racing past, then the sooner the better.
                const value = -miss - Math.abs(truck.v) * .06 - at * 3;
                if (!best || value > best.value) best = { angle, power, releaseAt: at, value };
            }
        }
        const off = size => (rng() * 2 - 1) * size;
        return { angle: aimAngle(best.angle + off(skill.angle)), power: clamp(best.power + off(skill.power), 1, 100), releaseAt: Math.max(1.4, best.releaseAt + off(skill.time)) };
    }
    function* cpuPlanSteps(scene, difficulty, seed, worldTime, debris) {
        if (scene.truck) return yield* truckPlanSteps(scene, difficulty, seed, worldTime);
        const rng = random(seed), target = difficulty === 'easy' ? scene.bins[0] : rng() < .25 ? scene.bins[Math.floor(rng() * scene.bins.length)] : scene.bins.reduce((best, bin) => bin.points > best.points ? bin : best);
        let best = null;
        function evaluate(angle, power, releaseAt) {
                const shot = simulate(scene, angle, power, (worldTime || 0) + releaseAt, debris);
                // A basket that touched a person or prop still costs 5, so a clean basket must win.
                const value = shot.result.kind === 'basket' ? (shot.result.bin === target.id ? 1000 : 500) - Math.abs(shot.crossing - scene.bins.find(bin => bin.id === shot.result.bin).x) * 2 - (shot.hits.length ? 300 : 0) :
                    -Math.abs((shot.crossing == null ? shot.x : shot.crossing) - target.x) - (shot.result.kind === 'obstacle' ? 400 : 0);
                if (!best || value > best.value) best = { angle, power, releaseAt, value };
        }
        // In a hurricane the only hope is a gentle tap, so the CPU also tries low power.
        const lowest = scene.event === 'hurricane' ? 5 : 35;
        for (const at of [1.4, 2.2]) for (let angle = 30; angle <= 78; angle += 6) for (let power = lowest; power <= 100; power += 5) {
            evaluate(angle, power, at); yield;
        }
        const coarse = Object.assign({}, best);
        for (let a = -4; a <= 4; a += 2) for (let p = -4; p <= 4; p += 2) {
            evaluate(aimAngle(coarse.angle + a), clamp(coarse.power + p, 0, 100), coarse.releaseAt); yield;
        }
        const error = ({ easy: [7, 10], normal: [3, 4], hard: [0.8, 1.2] }[difficulty] || [3, 4])
            // Scenes with many high-value bins let a near-perfect CPU run away with the score: widen its hand there.
            .map(e => e * (difficulty === 'hard' ? SCENES[scene.scene].hardSpread || 1 : 1));
        // One imperfect input, with no post-launch correction or retry.
        return { angle: aimAngle(best.angle + (rng() * 2 - 1) * error[0]),
            power: clamp(best.power + (rng() * 2 - 1) * error[1], 1, 100), releaseAt: best.releaseAt };
    }
    function cpuPlan(...args) {
        const steps = cpuPlanSteps(...args);
        let next;
        do { next = steps.next(); } while (!next.done);
        return next.value;
    }
    function firstThrower(round) { return (round - 1) % 2; }
    function createMatch(settings, seed) {
        return { config: config(settings), seed: seed >>> 0, round: 1, turn: 0, active: 0,
            scores: [0, 0], history: [], over: false, winner: null };
    }
    function settle(match, result, controls) {
        if (match.over) return match;
        const next = Object.assign({}, match, { scores: match.scores.slice(), history: match.history.slice() });
        next.scores[next.active] += result.points;
        next.history.push({ round: next.round, player: next.active, result: Object.assign({}, result), controls: Object.assign({}, controls) });
        if (next.config.mode === 'practice' || next.config.mode === 'qa') { next.round++; return next; }
        if (next.turn === 0) { next.turn = 1; next.active = 1 - next.active; return next; }
        // Rounds alternate who throws first, so neither seat always sees the other's shot first.
        if (next.round >= ROUNDS && (next.scores[0] !== next.scores[1] || next.round >= ROUNDS + EXTRA)) {
            next.over = true; next.winner = next.scores[0] === next.scores[1] ? null : next.scores[0] > next.scores[1] ? 0 : 1;
        } else {
            next.round++; next.turn = 0; next.active = firstThrower(next.round);
        }
        return next;
    }
    // What a player scored in the match proper, extra rounds left out.
    const matchScore = (match, player) => match.history.filter(entry => entry.player === player && entry.round <= ROUNDS).reduce((total, entry) => total + entry.result.points, 0);
    return { WORLD, ANGLE, ROUNDS, aimAngle, matchScore, ITEMS, WIND_CLASSES, FLIGHT, SCENES, TRUCK, CYCLE, ROAD, createTruck, truckWait, truckAt, blastAge, truckHit, eachPickup, blocked, promise, prize, binsAt, resultHold, CLEANER_SETTINGS, WEATHER, EVENTS, tornadoAt, fieldWidth, playLimit, createCleaning, advanceCleaning, cleaner, clamp, random, config, chargePower, scenario, properties, obstacles, launch, acceleration, advance, drift, simulate, traceFlight, binContents, cpuPlanSteps, cpuPlan, createMatch, settle };
});
