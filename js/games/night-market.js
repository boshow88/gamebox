/**
 * Night Market Dash — a three-lane endless runner through a Taiwanese night market.
 *
 * PROTOTYPE. The point of this build is to test the FEEL: whether dying feels fair.
 * Everything that decides that lives in CONFIG at the top:
 *   - swipes fire as soon as the finger has moved far enough (not on release), and
 *     a jump or slide asked for a moment too early is remembered and fired on landing;
 *   - challenges come in groups separated by calm stretches with only snacks;
 *   - the first seconds of every run are obstacle-free (warm-up), so a restart is
 *     never an instant death;
 *   - bumping the side of a stall while changing lanes bounces you back instead of
 *     ending the run; only running head-on into something ends it;
 *   - a finished run restarts straight away (no countdown, no continue prompt).
 *
 * Rendering is Canvas 2D in a fixed 600×900 portrait space with a simple
 * pseudo-3D projection (things far away are smaller and nearer the horizon).
 * The world is measured in metres: x across the road (lanes at -1.3, 0, 1.3),
 * y up, z along the road. All artwork is drawn in code; there are no asset files.
 *
 * Built on window.ArcadeCommon (shell / loop / i18n / scores / rng / audio).
 */
(function () {
    'use strict';

    const AC = window.ArcadeCommon;
    const GAME_ID = 'night-market';

    // =================================================================
    // i18n
    // =================================================================

    Object.assign(AC.i18n.STRINGS.en, {
        nmName: 'Night Market Dash',
        nmSnacks: 'Snacks',
        nmReady: 'Night Market Dash',
        nmIntro: 'Dash through a crowded night market. Dodge at the last instant and grab the risky gold snacks to raise your multiplier; running head-on into a stall ends the run.',
        nmStartHintHtml: 'Swipe ← → to change lanes, ↑ to jump, ↓ to slide · keyboard: arrow keys',
        nmOverMsgHtml: (score, m, s, l, h) => `Score <strong>${score}</strong> · ${m} m · ${s} snacks · ${l} late dodges · best multiplier ×${h}`,
        nmOverHintHtml: 'Press <kbd>Space</kbd> or the button to run again.',
        nmAgain: 'Run again',
        nmHeat: 'Multiplier',
        nmLate: (h) => `Late dodge! ×${h}`,
        nmCombo: (n, h) => `${n} in a row! ×${h}`,
        nmCrash: 'Crash!',
        nmWhyCaught: 'The owner caught you',
        nmWhyCart: 'Ran into a stall',
        nmWhyQueue: 'Ran into the queue',
        nmWhyTruck: 'Ran into a food truck',
        nmChaseBar: 'Don\'t trip again!',
        nmDashBar: 'Bubble-tea dash',
        nmChased: 'The owner is after you!',
        nmCaught: 'Caught!',
        nmDash: 'Bubble-tea dash!',
        nmHelp1Html: 'Run through the night market for as long as you can. <strong>Swipe left / right</strong> to change lanes, <strong>up</strong> to jump, <strong>down</strong> to slide.',
        nmHelp2Html: 'Jump over <strong>scooters</strong>, slide under <strong>hanging signs</strong>, go around <strong>stalls</strong> and <strong>queues</strong>, and run up the ramp onto <strong>food trucks</strong>. Bump into something and the <strong>stall owner chases you</strong>: bump again before he gives up and you are caught. A <strong>bubble tea</strong> gives you a dash.',
        nmHelp3Html: 'Metres and snacks (gold ones are worth 30) are multiplied by your <strong>multiplier</strong>. It rises with <strong>late dodges</strong> (dodge in the last instant) and snack streaks, and drops back to ×1 when you trip. Head-on into a stall, queue or truck ends the run. Keyboard: arrow keys or WASD · <kbd>P</kbd> pause · <kbd>M</kbd> mute.',
    });
    Object.assign(AC.i18n.STRINGS.zh, {
        nmName: '夜市快跑',
        nmSnacks: '小吃',
        nmReady: '夜市快跑',
        nmIntro: '在人擠人的夜市裡往前衝。最後一瞬間才閃、冒險吃金色小吃，倍率就會往上衝；正面撞上攤車就結束。',
        nmStartHintHtml: '左右滑換線、上滑跳、下滑滑鏟 · 電腦用方向鍵',
        nmOverMsgHtml: (score, m, s, l, h) => `得分 <strong>${score}</strong> · ${m} 公尺 · 小吃 ${s} · 極限閃避 ${l} 次 · 最高倍率 ×${h}`,
        nmOverHintHtml: '按 <kbd>空白鍵</kbd> 或按鈕再跑一次。',
        nmAgain: '再跑一次',
        nmHeat: '倍率',
        nmLate: (h) => `極限閃避！×${h}`,
        nmCombo: (n, h) => `連吃 ${n} 份！×${h}`,
        nmCrash: '撞上了！',
        nmWhyCaught: '被老闆抓到了',
        nmWhyCart: '正面撞上攤車',
        nmWhyQueue: '撞進排隊人潮',
        nmWhyTruck: '撞上餐車',
        nmChaseBar: '別再絆倒！',
        nmDashBar: '珍奶衝刺',
        nmChased: '老闆追來了！',
        nmCaught: '被抓到了！',
        nmDash: '珍奶衝刺！',
        nmHelp1Html: '在夜市裡盡量跑遠。<strong>左右滑</strong>換線、<strong>上滑</strong>跳、<strong>下滑</strong>滑鏟。',
        nmHelp2Html: '<strong>跳過</strong>機車、<strong>滑過</strong>低垂的招牌、<strong>繞過</strong>攤車和排隊人潮，還能從斜板跑上<strong>餐車車頂</strong>。撞到東西<strong>老闆會追你</strong>，他放棄前再撞一次就被抓。吃到<strong>珍奶</strong>可以衝刺。',
        nmHelp3Html: '公尺數和小吃（金色的 30 分）都會乘上<strong>倍率</strong>。<strong>極限閃避</strong>（最後一瞬間才閃）和連續吃小吃會提高倍率，絆倒就回到 ×1。正面撞上攤車、人潮或餐車直接結束。電腦：方向鍵或 WASD · <kbd>P</kbd> 暫停 · <kbd>M</kbd> 靜音。',
    });

    // =================================================================
    // Config
    // =================================================================

    const W = 600, H = 900;

    const CONFIG = {
        // Camera / projection
        horizonY: 250,
        focal: 900,
        camHeight: 3.0,
        camBack: 6.0,          // camera sits this far behind the runner
        drawFar: 120,          // metres ahead that are drawn / populated
        fogStart: 0.72,        // fraction of drawFar where things start fading in
        laneX: 1.3,            // metres between lane centres
        roadHalf: 2.25,        // road edge (stalls start here)

        // Speed: v(t) = start + (max - start)·(1 - e^(-t/tau)) metres/sec
        speedStart: 15,
        speedMax: 29,
        speedCapSec: 90,       // top speed is reached here and never exceeded
        // After the cap, difficulty comes in waves instead of more speed:
        waveSec: 36,           // one wave = a dense climax followed by a calm stretch
        calmSec: 12,

        // Runner
        laneChangeSec: 0.13,   // time to move one lane
        jumpPeak: 1.5,
        jumpUpSec: 0.31,       // time to the top of a jump (a jump lasts twice this on flat ground)
        fastFallV: 14,         // swipe down in the air: drop at this speed, then slide
        slideSec: 0.66,
        standH: 1.7,
        slideH: 0.8,
        bodyHalfW: 0.28,       // half-width of the runner across the road (m)
        bodyHalfLen: 0.3,
        bufferSec: 0.4,        // a jump/slide asked for in the air is fired on landing within this
        swipeFrac: 0.045,      // a swipe fires after moving this fraction of the shorter screen side

        // Stumbles and the chasing stall owner
        chaseSec: 6,           // after a stumble the owner chases you this long
        stumbleSlowSec: 0.8,   // you run slower for a moment after a stumble…
        stumbleSlowMul: 0.8,   // …at this fraction of the speed
        stumbleGraceSec: 0.6,  // no second stumble from the same pile-up

        // Pacing
        warmupSec: 2.5,        // obstacle-free start of every run
        gapStart: 0.95,        // seconds between obstacle rows at the start…
        gapEnd: 0.55,          // …and at full difficulty
        gapJitter: 0.25,
        vertGapMin: 0.8,       // after a row that forces a jump/slide, the next is at least this far (s)
        groupMin: 7, groupMax: 11,   // rows per challenge group
        restSec: 2.0,          // calm stretch between groups (snacks only)

        // Moving obstacles
        riderSpeed: 7,         // oncoming scooters ride toward you at this speed (m/s)
        shiftFar: 42,          // a shifting cart starts sliding over when this far ahead…
        shiftNear: 24,         // …and is in its final lane by here

        // Food-truck roofs you can run along
        roofH: 1.25,
        rampLen: 6,
        roofChance: 0.35,      // chance a group comes with a food truck (after the first minute's start)

        // Bubble-tea dash
        dashSec: 4,
        dashMul: 1.5,
        dashGraceSec: 1.2,     // invulnerable + a clear road for this long after a dash
        dashEvery: [30, 50],   // seconds between dash pickups
        magnetLanes: 1.6,

        snackPoints: 10,
        goldPoints: 30,        // risky snacks (in front of obstacles, over scooters, on roofs)
        comboWindow: 0.9,      // snacks within this many seconds keep a combo going

        // Heat multiplier: every point is multiplied by it
        heatMax: 5,
        lateWindow: 0.25,      // a dodge started this close (seconds) to impact counts as a late dodge
        lateHeat: 0.5,         // heat per late dodge
        comboHeat: 0.25,       // heat per 5 snacks in a row
        heatHoldSec: 5,        // heat starts cooling after this long without a gain…
        heatCool: 0.15,        // …at this many per second
        crashSec: 0.7,         // caught animation before the game-over panel
    };
    const GRAVITY = 2 * CONFIG.jumpPeak / (CONFIG.jumpUpSec * CONFIG.jumpUpSec);
    const JUMP_V = GRAVITY * CONFIG.jumpUpSec;

    // Obstacle kinds. w/len in metres, h = height of the part you collide with.
    // need: 'around' (change lane), 'jump', 'slide'.
    const KINDS = {
        cart:    { w: 1.15, len: 1.6, need: 'around' },
        queue:   { w: 1.05, len: 2.6, need: 'around' },
        scooter: { w: 0.8,  len: 1.5, h: 0.85, need: 'jump' },
        rider:   { w: 0.8,  len: 1.5, h: 0.9, need: 'jump' },     // oncoming, moves toward you
        sign:    { w: 1.25, len: 0.3, bottom: 1.05, need: 'slide' },
        shifter: { w: 1.15, len: 1.6, need: 'around' },            // cart that slides into its lane
        roof:    { w: 1.15, len: 12, need: 'roof' },               // food truck; the first of a convoy has a ramp
    };
    const isBlock = k => k === 'cart' || k === 'queue' || k === 'shifter';

    const STALL_SIGNS = ['雞排', '珍珠奶茶', '臭豆腐', '蚵仔煎', '烤香腸', '射氣球', '撈金魚', '豆花',
        '滷味', '刈包', '地瓜球', '大腸包小腸', '鹽酥雞', '糖葫蘆', '車輪餅', '彈珠台', '芒果冰', '烤玉米'];
    const AWNINGS = [['#e8443a', '#fff3e0'], ['#2f8fd8', '#fff3e0'], ['#f4b400', '#7a2e12'],
        ['#2e9e5b', '#fff3e0'], ['#8e44ad', '#ffe0f0'], ['#e86a1c', '#fff3e0']];
    const SNACKS = ['cutlet', 'tea', 'skewer', 'sausage'];

    // =================================================================
    // State
    // =================================================================

    const G = {
        rng: null,
        t: 0, dist: 0, speed: CONFIG.speedStart,
        lane: 0, px: 0, fromLane: 0,
        y: 0, vy: 0,           // feet height and vertical speed
        slideT: -1,
        buffered: null,        // { action, until }
        obstacles: [], snacks: [], popups: [],
        nextRowZ: 0, rowsLeft: 0, firstOfGroup: true,
        roofLane: null, roofEnd: -1,   // food truck being generated: lane and end z
        nextDashT: 0,
        snacksEaten: 0, points: 0, combo: 0, lastSnackT: -9,
        heat: 1, maxHeat: 1, lastHeatT: 0, lateDodges: 0, deathReason: null, camLift: 0,
        chase: 0, slowT: 0, graceT: 0, stumbles: 0,
        dash: 0,
        caught: 0,             // >0 while the caught animation plays
        shake: 0, flash: 0, runPhase: 0,
    };

    let shell = null;
    let seedCounter = (Date.now() % 100000) | 0;
    const canvas = document.getElementById('stage');
    const ctx = canvas.getContext('2d');
    const dom = {
        score: document.getElementById('score'),
        snacks: document.getElementById('snacks'),
        pad: document.getElementById('stage-pad'),
    };
    let fontCache = null;
    function font() {
        if (!fontCache) fontCache = (getComputedStyle(document.body).getPropertyValue('--font-display') || '').trim()
            || '"Segoe UI", system-ui, sans-serif';
        return fontCache;
    }

    function fitCanvas() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = W * dpr;
        canvas.height = H * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // =================================================================
    // Helpers
    // =================================================================

    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const lerp = (a, b, t) => a + (b - a) * t;
    function hash(i, salt) {   // deterministic 0..1 per scenery index
        let h = (i * 374761393 + salt * 668265263) | 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }
    // Small seeded random helper: int(min, max) is inclusive.
    function makeRand(seed) {
        const r = AC.rng.make(seed);
        return {
            float: () => r(),
            int: (a, b) => a + Math.floor(r() * (b - a + 1)),
            one: (arr) => arr[Math.floor(r() * arr.length)],
            shuffle: (arr) => AC.rng.shuffle(arr, r),
        };
    }
    function speedAt(t) {
        const f = clamp(t / CONFIG.speedCapSec, 0, 1);
        return CONFIG.speedStart + (CONFIG.speedMax - CONFIG.speedStart) * (1 - (1 - f) * (1 - f));
    }
    // Course intensity at time t: d (0..1) drives pattern choice and spacing; calm = breather.
    function phaseAt(t) {
        if (t < CONFIG.speedCapSec) return { d: 0.85 * t / CONFIG.speedCapSec, calm: false };
        const since = t - CONFIG.speedCapSec;
        const n = Math.floor(since / CONFIG.waveSec), w = since % CONFIG.waveSec;
        if (w >= CONFIG.waveSec - CONFIG.calmSec) return { d: 0.3, calm: true };
        return { d: Math.min(1, 0.9 + n * 0.05), calm: false };
    }

    function score() { return Math.floor(G.points); }

    function camX() { return G.px * CONFIG.laneX * 0.45; }

    // Project a world point (x, y, z relative to the runner) to the screen.
    function project(x, y, z) {
        const dz = z + CONFIG.camBack;
        if (dz <= 0.3) return null;
        const s = CONFIG.focal / dz;
        return { x: W / 2 + (x - camX()) * s, y: CONFIG.horizonY + (CONFIG.camHeight + G.camLift - y) * s, s };
    }
    function fogAlpha(z) {
        const f = CONFIG.drawFar;
        return clamp(1 - (z - f * CONFIG.fogStart) / (f * (1 - CONFIG.fogStart)), 0, 1);
    }

    // Where an obstacle is across the road right now (moving carts slide between lanes).
    function lanePos(o) {
        if (o.kind !== 'shifter') return o.lane;
        const rel = o.z - G.dist;
        const f = clamp((rel - CONFIG.shiftNear) / (CONFIG.shiftFar - CONFIG.shiftNear), 0, 1);
        const e = f * f * (3 - 2 * f);
        return lerp(o.lane, o.from, e);
    }

    // Height of the ground under the runner: food-truck ramps and roofs lift it.
    function groundAt(px) {
        let g = 0;
        for (const o of G.obstacles) {
            if (o.kind !== 'roof' || Math.abs(px - o.lane) > 0.5) continue;
            const rel = o.z - G.dist;
            if (rel <= 0 && rel + o.len >= 0) g = Math.max(g, CONFIG.roofH);
            else if (o.ramp && rel > 0 && rel <= CONFIG.rampLen) g = Math.max(g, CONFIG.roofH * (1 - rel / CONFIG.rampLen));
        }
        return g;
    }

    // =================================================================
    // Course generation
    // =================================================================

    function addObstacle(kind, lane, z, extra) {
        const o = Object.assign({ kind, lane, z, len: KINDS[kind].len, variant: G.rng.int(0, 1000), hit: false }, extra);
        if (kind === 'rider') { o.zMeet = z; o.z = z + CONFIG.riderSpeed * (z - G.dist) / Math.max(1, G.speed); }
        G.obstacles.push(o);
        return o;
    }
    function addSnackLine(lane, z0, count, spacing, yFn, gold) {
        for (let i = 0; i < count; i++) {
            G.snacks.push({ lane, z: z0 + i * spacing, y: yFn ? yFn(i, count) : 0.75,
                kind: SNACKS[G.rng.int(0, SNACKS.length - 1)], got: false, gold: !!gold });
        }
    }

    function pickPattern(d) {
        const r = G.rng.float();
        const lanes = [null, null, null];
        const L = () => G.rng.int(0, 2);
        const block = () => (G.rng.float() < 0.65 ? 'cart' : 'queue');
        const low = () => (d > 0.25 && G.rng.float() < 0.35 ? 'rider' : 'scooter');
        if (d < 0.12 || r < 0.22 - d * 0.1) {
            lanes[L()] = G.rng.one(['cart', 'queue', 'scooter', 'sign', d > 0.25 ? 'rider' : 'cart']);
        } else if (r < 0.45) {
            // two blockers, one open lane (one of them may slide over late)
            const open = L();
            for (let i = 0; i < 3; i++) if (i !== open) lanes[i] = block();
            if (d > 0.3 && G.rng.float() < 0.4) lanes[G.rng.one([0, 1, 2].filter(i => i !== open))] = 'shifter';
        } else if (r < 0.58) {
            const k = G.rng.float() < 0.5 ? 'scooter' : 'sign';
            lanes[0] = lanes[1] = lanes[2] = k;
        } else if (r < 0.76) {
            const open = L();
            for (let i = 0; i < 3; i++) lanes[i] = i === open ? (G.rng.float() < 0.5 ? low() : 'sign') : block();
        } else if (r < 0.88) {
            const ks = G.rng.shuffle(['cart', low(), 'sign']);
            for (let i = 0; i < 3; i++) lanes[i] = ks[i];
        } else {
            // an oncoming scooter plus a blocker
            const a = L(); let b = L(); if (b === a) b = (a + 1) % 3;
            lanes[a] = 'rider'; lanes[b] = block();
        }
        return lanes;
    }

    // A convoy of food trucks: a ramp onto the first, gaps to jump between them,
    // and now and then a sign over a roof to slide under. Most snacks are up there.
    function addConvoy(lane, z0, v) {
        const n = G.rng.int(2, 3);
        let z = z0;
        for (let i = 0; i < n; i++) {
            const len = G.rng.int(10, 15);
            addObstacle('roof', lane, z, { len, ramp: i === 0 });
            addSnackLine(lane, z + 1.5, Math.floor(len / 2.5), 2.5, () => CONFIG.roofH + 0.75, true);
            if (len >= 12 && G.rng.float() < 0.5) addObstacle('sign', lane, z + len * 0.55, { base: CONFIG.roofH });
            z += len;
            if (i < n - 1) z += lerp(4, 6, G.rng.float()) * v / 20;   // gap to jump
        }
        return z;
    }

    function fillCourse() {
        const ahead = G.dist + CONFIG.drawFar;
        while (G.nextRowZ < ahead) {
            const tAt = G.t + (G.nextRowZ - G.dist) / Math.max(1, G.speed);
            const v = speedAt(tAt);
            const ph = phaseAt(tAt);
            const d = ph.d;
            if (G.rowsLeft <= 0) {
                // Short rest between groups: a few snacks (and now and then a bubble tea).
                const len = CONFIG.restSec * v;
                const lane = G.rng.int(-1, 1);
                if (tAt >= G.nextDashT) {
                    G.snacks.push({ lane, z: G.nextRowZ + len * 0.5, y: 0.9, kind: 'boba', got: false });
                    G.nextDashT = tAt + G.rng.int(CONFIG.dashEvery[0], CONFIG.dashEvery[1]);
                } else {
                    addSnackLine(lane, G.nextRowZ + v * 0.3, 3, 3.2);
                }
                G.nextRowZ += len;
                G.rowsLeft = G.rng.int(CONFIG.groupMin, CONFIG.groupMax);
                G.firstOfGroup = true;
                continue;
            }
            if (G.firstOfGroup && tAt > 15 && G.roofEnd < G.nextRowZ && !ph.calm && G.rng.float() < CONFIG.roofChance) {
                const lane = G.rng.int(-1, 1);
                const z = G.nextRowZ + CONFIG.rampLen;
                const end = addConvoy(lane, z, v);
                G.roofLane = lane;
                G.roofEnd = end + v * 0.9;   // keep its lane clear for a moment after the drop
                G.nextRowZ = z + 4;
                G.firstOfGroup = false;
            }
            let lanes;
            if (ph.calm) {
                lanes = [null, null, null];
                if (G.rng.float() < 0.6) lanes[G.rng.int(0, 2)] = G.rng.one(['cart', 'scooter', 'sign']);
            } else lanes = G.firstOfGroup ? [null, null, null] : pickPattern(d);
            if (G.firstOfGroup && !ph.calm) lanes[G.rng.int(0, 2)] = 'cart';   // re-ease after a rest
            G.firstOfGroup = false;
            const z = G.nextRowZ;
            if (G.roofEnd >= z - 2 && G.roofLane !== null) {
                // Beside a truck convoy: its lane stays clear on the ground and at most one other lane is blocked.
                lanes[G.roofLane + 1] = null;
                const others = [0, 1, 2].filter(i => i !== G.roofLane + 1);
                if (others.every(i => lanes[i])) lanes[others[1]] = null;
            }
            for (let i = 0; i < 3; i++) {
                const k = lanes[i];
                if (!k) continue;
                if (k === 'shifter') {
                    const from = [i - 1, i + 1].filter(j => j >= 0 && j <= 2);
                    addObstacle(k, i - 1, z, { from: G.rng.one(from) - 1 });
                } else addObstacle(k, i - 1, z);
            }
            const vertical = lanes.every(k => k);

            // Risk over safety: gold snacks right in front of blockers (grab, then dodge late)
            // or at the top of a scooter jump; ordinary snacks in open lanes are rarer.
            // Only bait a blocker whose neighbouring lane is open in the same row: a late
            // dodge must always have somewhere to go.
            const blocks = [0, 1, 2].filter(i => isBlock(lanes[i]) && lanes[i] !== 'shifter'
                && [i - 1, i + 1].some(j => j >= 0 && j <= 2 && !lanes[j]));
            const lows = [0, 1, 2].filter(i => lanes[i] === 'scooter');
            const openLanes = [0, 1, 2].filter(i => !lanes[i]);
            const roll = G.rng.float();
            if (ph.calm) {
                if (openLanes.length) addSnackLine(G.rng.one(openLanes) - 1, z - v * 0.6, 4, 2.6);
            } else if (blocks.length && roll < 0.4) {
                addSnackLine(G.rng.one(blocks) - 1, z - Math.max(1.2, v * 0.1), 1, 1, null, true);
            } else if (lows.length && roll < 0.65) {
                addSnackLine(G.rng.one(lows) - 1, z - 1.2, 3, 1.4, (i) => [1.6, 2.2, 1.6][i], true);
            } else if (openLanes.length && roll < 0.8) {
                addSnackLine(G.rng.one(openLanes) - 1, z - v * 0.5, 2, 2.6);
            }

            G.rowsLeft--;
            let gap = lerp(CONFIG.gapStart, CONFIG.gapEnd, d) + G.rng.float() * CONFIG.gapJitter;
            if (ph.calm) gap *= 1.7;
            if (vertical) gap = Math.max(gap, CONFIG.vertGapMin);
            if (lanes.includes('rider')) gap = Math.max(gap, 0.75);
            G.nextRowZ += Math.max(...lanes.map(k => (k ? KINDS[k].len : 0))) + gap * v;
        }
        G.obstacles = G.obstacles.filter(o => o.z + o.len > G.dist - CONFIG.camBack);
        G.snacks = G.snacks.filter(s => s.z > G.dist - CONFIG.camBack && !s.got);
    }

    // =================================================================
    // Input
    // =================================================================

    function grounded() { return G.vy <= 0 && G.y <= groundAt(G.px) + 0.02; }

    // A dodge started in the last instant before impact: remember it, and if the
    // obstacle then passes without a hit it counts as a late dodge (heat).
    function markLate(kind, lane) {
        if (Math.abs(G.px - lane) > 0.3) return;
        for (const o of G.obstacles) {
            if (o.hit || o.passed || o.late || o.kind === 'roof') continue;
            if (Math.abs(lanePos(o) - lane) > 0.5) continue;
            const closing = G.speed + (o.kind === 'rider' ? CONFIG.riderSpeed : 0);
            const tt = (o.z - G.dist - CONFIG.bodyHalfLen) / closing;
            if (tt < -0.03 || tt > CONFIG.lateWindow) continue;
            const need = KINDS[o.kind].need;
            if (kind === 'lane' || kind === need) o.late = true;
        }
    }

    function act(action) {
        if (!shell || shell.state !== 'playing' || G.caught) return;
        AC.audio.unlock();
        if (action === 'left' || action === 'right') {
            const next = clamp(G.lane + (action === 'left' ? -1 : 1), -1, 1);
            if (next !== G.lane) { markLate('lane', G.lane); G.fromLane = G.lane; G.lane = next; sfx('swish'); }
            return;
        }
        if (action === 'up') {
            if (!grounded()) { bufferAction('up'); return; }
            G.slideT = -1;
            markLate('jump', G.lane);
            startJump();
        } else if (action === 'down') {
            if (!grounded()) {
                G.vy = Math.min(G.vy, -CONFIG.fastFallV);   // fast-fall, then slide on landing
                bufferAction('down');
                return;
            }
            markLate('slide', G.lane);
            startSlide();
        }
    }

    function bufferAction(a) { G.buffered = { action: a, until: G.t + CONFIG.bufferSec }; }
    function startJump() { G.vy = JUMP_V; G.y += 0.01; sfx('jump'); }
    function startSlide() { G.slideT = 0; sfx('slide'); }

    // One swipe = one action: a gesture fires once, as soon as it has moved far enough,
    // and the next action needs a new touch.
    let swipe = null;
    function onPointerDown(e) {
        if (e.target.closest('button, a')) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, fired: false };
        if (e.cancelable && e.pointerType !== 'mouse') e.preventDefault();
    }
    function onPointerMove(e) {
        if (!swipe || swipe.fired || e.pointerId !== swipe.id) return;
        const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
        const th = Math.max(14, Math.min(window.innerWidth, window.innerHeight) * CONFIG.swipeFrac);
        if (Math.abs(dx) < th && Math.abs(dy) < th) return;
        if (Math.abs(dx) > Math.abs(dy)) act(dx < 0 ? 'left' : 'right');
        else act(dy < 0 ? 'up' : 'down');
        swipe.fired = true;
    }
    function onPointerUp(e) { if (swipe && e.pointerId === swipe.id) swipe = null; }

    function onKey(e) {
        if (e.repeat) return;
        const map = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
            ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
        const a = map[e.code];
        if (!a) return;
        if (shell && shell.state === 'playing') { e.preventDefault(); act(a); }
    }

    // =================================================================
    // Sound (synthesised)
    // =================================================================

    function sfx(name, arg) {
        const A = AC.audio;
        if (A.isMuted()) return;
        switch (name) {
            case 'swish': A.noise(0.08, { volume: 0.05, filter: { type: 'bandpass', freq: 1800, to: 900 } }); break;
            case 'jump': A.tone(330, 0.14, { type: 'triangle', volume: 0.1, slideTo: 660 }); break;
            case 'slide': A.noise(0.18, { volume: 0.06, filter: { type: 'lowpass', freq: 900, to: 300 } }); break;
            case 'snack': A.tone(660 * Math.pow(2, Math.min(arg || 0, 18) / 12), 0.07, { type: 'square', volume: 0.07 }); break;
            case 'near': A.tone(1320, 0.05, { type: 'triangle', volume: 0.08 }); break;
            case 'knock': A.noise(0.12, { volume: 0.1, filter: { type: 'lowpass', freq: 2500, to: 600 } }); break;
            case 'stumble': A.tone(180, 0.16, { type: 'sawtooth', volume: 0.12, slideTo: 90 });
                A.noise(0.15, { volume: 0.1, filter: { type: 'lowpass', freq: 1500, to: 200 } }); break;
            case 'shout': [520, 440].forEach((f, i) => setTimeout(() => A.tone(f, 0.09, { type: 'square', volume: 0.07 }), i * 90)); break;
            case 'dash': [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => A.tone(f, 0.08, { type: 'square', volume: 0.08 }), i * 50)); break;
            case 'caught': A.noise(0.35, { volume: 0.16, filter: { type: 'lowpass', freq: 1200, to: 120 } });
                A.tone(200, 0.3, { type: 'sawtooth', volume: 0.1, slideTo: 50 }); break;
        }
    }

    // =================================================================
    // Update
    // =================================================================

    function update(dt) {
        G.shake = Math.max(0, G.shake - dt * 30);
        G.flash = Math.max(0, G.flash - dt * 2);
        if (G.caught > 0) {
            G.caught -= dt;
            if (G.caught <= 0) shell.gameOver({ score: score(), meta: { m: Math.floor(G.dist), snacks: G.snacksEaten,
                lates: G.lateDodges, heat: G.maxHeat, reason: G.deathReason } });
            return;
        }
        G.t += dt;
        let v = speedAt(G.t);
        if (G.dash > 0) v *= CONFIG.dashMul;
        else if (G.slowT > 0) v *= CONFIG.stumbleSlowMul;
        G.speed = v;
        G.dist += v * dt;
        G.points += v * dt * G.heat;
        if (G.t - G.lastHeatT > CONFIG.heatHoldSec) G.heat = Math.max(1, G.heat - CONFIG.heatCool * dt);
        G.runPhase += dt * (6 + v * 0.32);
        G.slowT = Math.max(0, G.slowT - dt);
        G.graceT = Math.max(0, G.graceT - dt);
        G.chase = Math.max(0, G.chase - dt);
        if (G.dash > 0) {
            G.dash -= dt;
            if (G.dash <= 0) endDash();
        }

        // Lateral move toward the target lane.
        const step = dt / CONFIG.laneChangeSec;
        if (G.px < G.lane) G.px = Math.min(G.lane, G.px + step);
        else if (G.px > G.lane) G.px = Math.max(G.lane, G.px - step);

        // Oncoming scooters ride toward you.
        for (const o of G.obstacles) {
            if (o.kind === 'rider' && !o.hit) o.z = o.zMeet + CONFIG.riderSpeed * (o.zMeet - G.dist) / Math.max(1, speedAt(G.t));
            if (o.hit) o.knockT = (o.knockT || 0) + dt;
        }

        // Vertical: gravity, ramps and roofs. The camera rises with the ground (not with jumps),
        // so you can still see ahead from a truck roof.
        const ground = groundAt(G.px);
        G.camLift += (ground - G.camLift) * Math.min(1, dt * 5);
        if (G.vy > 0 || G.y > ground + 0.001) {
            G.vy -= GRAVITY * dt;
            G.y += G.vy * dt;
            if (G.y <= ground) {
                G.y = ground; G.vy = 0;
                if (G.buffered && G.t <= G.buffered.until) {
                    const a = G.buffered.action; G.buffered = null;
                    if (a === 'up') { markLate('jump', G.lane); startJump(); } else { markLate('slide', G.lane); startSlide(); }
                } else G.buffered = null;
            }
        } else { G.y = ground; G.vy = 0; }
        if (G.slideT >= 0) {
            G.slideT += dt;
            if (G.slideT >= CONFIG.slideSec) G.slideT = -1;
        }

        fillCourse();
        collide();
        updateHud();
        for (const p of G.popups) p.t += dt;
        G.popups = G.popups.filter(p => p.t < p.life);
    }

    function popup(text, color, big) {
        G.popups.push({ text, color: color || '#ffe9a8', t: 0, life: big ? 1.0 : 0.5, big: !!big, lane: G.px });
    }

    function addHeat(n) {
        G.heat = Math.min(CONFIG.heatMax, G.heat + n);
        G.maxHeat = Math.max(G.maxHeat, G.heat);
        G.lastHeatT = G.t;
    }

    function collide() {
        const feet = G.y;
        const head = feet + (G.slideT >= 0 ? CONFIG.slideH : CONFIG.standH);
        const half = CONFIG.bodyHalfW / CONFIG.laneX;   // body half-width in lane units
        const safe = G.dash > 0 || G.graceT > 0;
        for (const o of G.obstacles) {
            const k = KINDS[o.kind];
            const rel = o.z - G.dist;
            if (!o.passed && rel + o.len < -CONFIG.bodyHalfLen) {
                o.passed = true;
                if (o.late && !o.hit && !safe) {
                    addHeat(CONFIG.lateHeat);
                    G.lateDodges++;
                    popup(AC.i18n.t('nmLate', G.heat.toFixed(1)), '#7be3ff');
                    sfx('near');
                }
            }
            if (o.hit || o.passed) continue;
            // Things you jump over get a shorter hitbox, so a slightly early or late jump still clears.
            const trim = k.need === 'jump' ? 0.3 : 0;
            if (rel + trim > CONFIG.bodyHalfLen || rel + o.len - trim < -CONFIG.bodyHalfLen) continue;
            const ow = (k.w / 2) / CONFIG.laneX;
            if (Math.abs(G.px - lanePos(o)) >= half + ow) continue;
            const base = o.base || 0;
            if (base && feet < base - 0.3) continue;   // a sign up on a roof is above you on the ground
            if (o.kind === 'roof') {
                if (feet >= CONFIG.roofH - 0.3) continue;   // on top (or landing on it)
            } else if (o.kind === 'scooter' || o.kind === 'rider') {
                if (feet >= k.h) continue;
            } else if (o.kind === 'sign') {
                if (head <= k.bottom + base) continue;
            }
            if (safe) {
                if (o.kind !== 'roof') { o.hit = true; o.knockDir = G.px >= lanePos(o) ? -1 : 1; sfx('knock'); G.shake = 5; }
                continue;
            }
            const lp = lanePos(o);
            const movingIn = Math.abs(G.px - G.lane) > 0.05 && Math.abs(lp - G.lane) < 0.5 && Math.abs(G.px - lp) > 0.25;
            // Already alongside it (its front is behind yours) while changing lanes: a side clip.
            const alongside = Math.abs(G.px - G.lane) > 0.05 && rel < -0.2;
            if (movingIn || alongside) {
                // Clipped the side while changing lanes: bounce back where you came from.
                G.lane = G.fromLane;
                stumble(null);
                return;
            }
            // Head-on into something solid ends the run; small things only trip you.
            if (isBlock(o.kind)) { o.hit = true; caught(o.kind === 'shifter' ? 'cart' : o.kind); return; }
            if (o.kind === 'roof') {
                // Missed the jump across a gap between trucks: you scramble up, but you tripped.
                stumble(null);
                G.y = CONFIG.roofH; G.vy = 2;
                return;
            }
            stumble(o);
            return;
        }
        for (const s of G.snacks) {
            if (s.got) continue;
            const rel = s.z - G.dist;
            const magnet = G.dash > 0 && s.kind !== 'boba' && rel < 7 && rel > -0.5 && Math.abs(G.px - s.lane) < CONFIG.magnetLanes;
            if (!magnet) {
                if (Math.abs(rel) > 0.6) continue;
                if (Math.abs(G.px - s.lane) > 0.45) continue;
                if (s.y < feet - 0.3 || s.y > head + 0.3) continue;
            }
            s.got = true;
            if (s.kind === 'boba') { startDash(); continue; }
            G.snacksEaten++;
            G.combo = G.t - G.lastSnackT <= CONFIG.comboWindow ? G.combo + 1 : 0;
            G.lastSnackT = G.t;
            const pts = s.gold ? CONFIG.goldPoints : CONFIG.snackPoints;
            G.points += pts * G.heat;
            if (G.combo > 0 && (G.combo + 1) % 5 === 0) {
                addHeat(CONFIG.comboHeat);
                popup(AC.i18n.t('nmCombo', G.combo + 1, G.heat.toFixed(1)), '#ffd36b');
            } else popup('+' + Math.round(pts * G.heat), s.gold ? '#ffd36b' : '#ffe9a8');
            sfx('snack', G.combo);
        }
    }

    function stumble(o) {
        if (G.graceT > 0) return;
        if (o) { o.hit = true; o.knockDir = G.px >= lanePos(o) ? -1 : 1; }
        G.stumbles++;
        if (G.chase > 0) { caught('caught'); return; }
        G.chase = CONFIG.chaseSec;
        G.slowT = CONFIG.stumbleSlowSec;
        G.graceT = CONFIG.stumbleGraceSec;
        G.heat = 1;
        G.shake = 10;
        G.flash = 0.5;
        G.slideT = -1;
        sfx('stumble');
        setTimeout(() => sfx('shout'), 220);
        popup(AC.i18n.t('nmChased'), '#ff8a6a', true);
        if (navigator.vibrate) try { navigator.vibrate(40); } catch (e) { /* ignore */ }
    }

    function caught(reason) {
        G.caught = CONFIG.crashSec;
        G.deathReason = reason;
        G.shake = 18;
        G.flash = 1;
        sfx('caught');
        popup(AC.i18n.t(reason === 'caught' ? 'nmCaught' : 'nmCrash'), '#ff6a5a', true);
        if (navigator.vibrate) try { navigator.vibrate(80); } catch (e) { /* ignore */ }
    }

    function startDash() {
        G.dash = CONFIG.dashSec;
        G.chase = 0;
        sfx('dash');
        popup(AC.i18n.t('nmDash'), '#ffd36b', true);
    }
    function endDash() {
        G.dash = 0;
        G.graceT = CONFIG.dashGraceSec;
        // Clear the road just ahead, so you get a moment to settle back to normal speed.
        const clearTo = G.dist + speedAt(G.t) * CONFIG.dashGraceSec * 1.4;
        G.obstacles = G.obstacles.filter(o => o.kind === 'roof' || o.z > clearTo || o.z + o.len < G.dist);
    }

    function updateHud() {
        if (dom.score) dom.score.textContent = AC.format.score(score());
        if (dom.snacks) {
            dom.snacks.textContent = '×' + G.heat.toFixed(1);
            dom.snacks.style.color = G.heat >= 3 ? '#ff8a3d' : G.heat >= 2 ? '#ffd36b' : '';
        }
    }

    // =================================================================
    // Render
    // =================================================================

    function render() {
        ctx.save();
        if (G.shake > 0) ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
        drawSky();
        drawRoad();
        drawStalls();
        drawObjects();
        drawLights();
        drawSpeedLines();
        ctx.restore();
        drawMeters();
        if (G.flash > 0) {
            ctx.fillStyle = `rgba(255,80,60,${G.flash * 0.35})`;
            ctx.fillRect(0, 0, W, H);
        }
    }

    function drawSky() {
        const g = ctx.createLinearGradient(0, 0, 0, CONFIG.horizonY + 40);
        g.addColorStop(0, '#0b0820');
        g.addColorStop(0.7, '#2a1340');
        g.addColorStop(1, '#5a2346');
        ctx.fillStyle = g;
        ctx.fillRect(-20, -20, W + 40, CONFIG.horizonY + 60);
        // Distant buildings with lit windows (parallax with camera only).
        const off = camX() * 6;
        for (let i = 0; i < 14; i++) {
            const bw = 40 + hash(i, 3) * 50, bh = 40 + hash(i, 4) * 110;
            const bx = i * 48 - 40 - off;
            ctx.fillStyle = '#160d26';
            ctx.fillRect(bx, CONFIG.horizonY - bh, bw, bh + 4);
            ctx.fillStyle = 'rgba(255,200,120,0.5)';
            for (let wy = CONFIG.horizonY - bh + 8; wy < CONFIG.horizonY - 8; wy += 14) {
                for (let wx = bx + 6; wx < bx + bw - 6; wx += 12) {
                    if (hash(i * 97 + wx | 0, wy | 0) < 0.3) ctx.fillRect(wx, wy, 5, 6);
                }
            }
        }
        // Warm glow of the market on the horizon.
        const glow = ctx.createRadialGradient(W / 2 - off, CONFIG.horizonY, 10, W / 2 - off, CONFIG.horizonY, 340);
        glow.addColorStop(0, 'rgba(255,150,70,0.55)');
        glow.addColorStop(1, 'rgba(255,150,70,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(-20, 0, W + 40, CONFIG.horizonY + 60);
    }

    function quad(a, b, c, d, fill) {
        if (!a || !b || !c || !d) return;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
    }

    function drawRoad() {
        // Ground plane (whole lower half), then the road surface.
        ctx.fillStyle = '#1c1420';
        ctx.fillRect(-20, CONFIG.horizonY, W + 40, H - CONFIG.horizonY + 20);
        const near = -CONFIG.camBack + 0.5, far = CONFIG.drawFar;
        const rh = CONFIG.roadHalf;
        const g = ctx.createLinearGradient(0, CONFIG.horizonY, 0, H);
        g.addColorStop(0, '#4a2a3a');
        g.addColorStop(0.25, '#3a2c36');
        g.addColorStop(1, '#2b2530');
        quad(project(-rh, 0, near), project(rh, 0, near), project(rh, 0, far), project(-rh, 0, far), g);
        // Paving stripes across the road, moving with the run.
        const step = 3;
        const start = Math.floor((G.dist - CONFIG.camBack) / step) * step;
        for (let z = start; z < G.dist + far; z += step) {
            const rel = z - G.dist;
            if (rel < near) continue;
            const a = project(-rh, 0, rel), b = project(rh, 0, rel);
            const c = project(rh, 0, rel + 0.12), d = project(-rh, 0, rel + 0.12);
            ctx.globalAlpha = 0.25 * fogAlpha(rel);
            quad(a, b, c, d, '#000');
        }
        ctx.globalAlpha = 1;
        // Faint lane guides.
        for (const lx of [-0.5, 0.5]) {
            const x = lx * CONFIG.laneX;
            const a = project(x - 0.03, 0, near), b = project(x + 0.03, 0, near);
            const c = project(x + 0.03, 0, far), d = project(x - 0.03, 0, far);
            quad(a, b, c, d, 'rgba(255,220,180,0.08)');
        }
        // Warm light pools from the stalls along each kerb.
        for (const side of [-1, 1]) {
            const x0 = side * rh, x1 = side * (rh - 0.9);
            const grd = ctx.createLinearGradient(project(x0, 0, 2).x, 0, project(x1, 0, 2).x, 0);
            grd.addColorStop(0, 'rgba(255,170,90,0.22)');
            grd.addColorStop(1, 'rgba(255,170,90,0)');
            quad(project(x0, 0, near), project(x1, 0, near), project(x1, 0, far), project(x0, 0, far), grd);
        }
    }

    const STALL_LEN = 5.2, STALL_GAP = 0.6;

    function drawStalls() {
        const first = Math.floor((G.dist - CONFIG.camBack) / STALL_LEN) - 1;
        const last = Math.floor((G.dist + CONFIG.drawFar) / STALL_LEN);
        // Far to near so nearer stalls cover farther ones.
        for (let i = last; i >= first; i--) {
            for (const side of [-1, 1]) drawStall(i, side);
        }
    }

    function drawStall(i, side) {
        const z0 = i * STALL_LEN - G.dist, z1 = z0 + STALL_LEN - STALL_GAP;
        if (z1 < -CONFIG.camBack + 0.6) return;
        const zn = Math.max(z0, -CONFIG.camBack + 0.6);
        const rh = CONFIG.roadHalf, back = rh + 2.2;
        const h = 2.3, roof = 2.75;
        const alpha = fogAlpha(z0);
        if (alpha <= 0) return;
        ctx.globalAlpha = alpha;
        const salt = side < 0 ? 11 : 23;
        const aw = AWNINGS[Math.floor(hash(i, salt) * AWNINGS.length)];
        const x = side * rh;
        // Counter face (facing the road)
        const glowC = hash(i, salt + 1) < 0.5 ? '#3b2418' : '#2c2030';
        quad(project(x, 0, zn), project(x, 0, z1), project(x, 1.05, z1), project(x, 1.05, zn), glowC);
        // Lit interior behind the counter
        quad(project(x, 1.05, zn), project(x, 1.05, z1), project(side * back, h, z1), project(side * back, h, zn), '#ffcf8a');
        quad(project(x, 1.05, zn), project(x, 1.05, z1), project(side * (rh + 0.6), 1.05, z1), project(side * (rh + 0.6), 1.05, zn), '#c9772f');
        // Goods on the counter: little steam pots / boxes
        for (let j = 0; j < 3; j++) {
            const zz = lerp(zn, z1, (j + 0.5) / 3);
            const p = project(side * (rh + 0.35), 1.05, zz);
            if (!p) continue;
            const r = 0.22 * p.s;
            ctx.fillStyle = j % 2 ? '#9aa0a8' : aw[0];
            ctx.fillRect(p.x - r, p.y - r * 1.2, r * 2, r * 1.2);
        }
        // Striped awning sloping toward the road
        const stripes = 6;
        for (let j = 0; j < stripes; j++) {
            if (z1 - zn <= 0) break;
            const za = lerp(zn, z1, j / stripes), zb = lerp(zn, z1, (j + 1) / stripes);
            if (zb < zn) continue;
            quad(project(side * (rh - 0.35), roof - 0.45, za), project(side * (rh - 0.35), roof - 0.45, zb),
                project(side * back, roof, zb), project(side * back, roof, za), aw[j % 2]);
        }
        // Valance edge
        quad(project(side * (rh - 0.35), roof - 0.45, zn), project(side * (rh - 0.35), roof - 0.45, z1),
            project(side * (rh - 0.35), roof - 0.7, z1), project(side * (rh - 0.35), roof - 0.7, zn), aw[0]);
        // Sign hanging at the front of the stall, facing the runner.
        if (z0 > -2) {
            const label = STALL_SIGNS[Math.floor(hash(i, salt + 2) * STALL_SIGNS.length)];
            const p = project(side * (rh + 0.15), roof + 0.55, z0 + 0.2);
            if (p && p.s > 4) {
                const fs = 0.42 * p.s;
                ctx.font = `800 ${fs}px ${font()}`;
                const tw = ctx.measureText(label).width;
                const pad = fs * 0.35;
                const bx = side < 0 ? p.x - tw - pad * 2 + fs * 0.6 : p.x - fs * 0.6;
                ctx.fillStyle = hash(i, salt + 3) < 0.5 ? '#c0182b' : '#f5c242';
                ctx.fillRect(bx, p.y - fs * 0.62 - pad, tw + pad * 2, fs * 1.24 + pad * 0.6);
                ctx.fillStyle = ctx.fillStyle === '#c0182b' ? '#fff3c4' : '#7a1010';
                ctx.textBaseline = 'middle';
                ctx.textAlign = 'left';
                ctx.fillText(label, bx + pad, p.y - pad * 0.2);
            }
        }
        ctx.globalAlpha = 1;
    }

    // Overhead wires of lanterns / bulbs across the road.
    function drawLights() {
        const spacing = 9;
        const first = Math.floor((G.dist - CONFIG.camBack) / spacing) + 1;
        const last = Math.floor((G.dist + CONFIG.drawFar) / spacing);
        for (let i = last; i >= first; i--) {
            const z = i * spacing - G.dist;
            if (z < 2.5) continue;   // nearer wires would fill the top of the screen
            const a = fogAlpha(z);
            const left = project(-CONFIG.roadHalf - 0.5, 4.6, z), right = project(CONFIG.roadHalf + 0.5, 4.6, z);
            if (!left || !right) continue;
            const sag = 0.55 * left.s;
            ctx.globalAlpha = a;
            ctx.strokeStyle = '#1a1018';
            ctx.lineWidth = Math.max(1, 0.03 * left.s);
            ctx.beginPath();
            ctx.moveTo(left.x, left.y);
            ctx.quadraticCurveTo((left.x + right.x) / 2, left.y + sag * 2, right.x, right.y);
            ctx.stroke();
            const n = 7;
            const red = hash(i, 5) < 0.5;
            for (let j = 1; j < n; j++) {
                const t = j / n;
                const x = (1 - t) * (1 - t) * left.x + 2 * (1 - t) * t * ((left.x + right.x) / 2) + t * t * right.x;
                const y = (1 - t) * (1 - t) * left.y + 2 * (1 - t) * t * (left.y + sag * 2) + t * t * right.y;
                if (red) {
                    const r = 0.17 * left.s;
                    ctx.fillStyle = 'rgba(255,90,60,0.25)';
                    ctx.beginPath(); ctx.arc(x, y + r * 1.4, r * 2.2, 0, Math.PI * 2); ctx.fill();
                    ctx.fillStyle = '#e0302a';
                    ctx.beginPath(); ctx.ellipse(x, y + r * 1.4, r, r * 1.2, 0, 0, Math.PI * 2); ctx.fill();
                    ctx.fillStyle = '#f4c542';
                    ctx.fillRect(x - r * 0.5, y + r * 0.1, r, r * 0.25);
                } else {
                    const r = 0.06 * left.s;
                    const col = ['#ffd36b', '#ff7aa8', '#7be3ff', '#a8ff7b'][(i + j) % 4];
                    ctx.fillStyle = col;
                    ctx.globalAlpha = a * 0.3;
                    ctx.beginPath(); ctx.arc(x, y + r, r * 3, 0, Math.PI * 2); ctx.fill();
                    ctx.globalAlpha = a;
                    ctx.beginPath(); ctx.arc(x, y + r, r, 0, Math.PI * 2); ctx.fill();
                }
            }
        }
        ctx.globalAlpha = 1;
    }

    // Obstacles, snacks and the runner, sorted far → near.
    function drawObjects() {
        const items = [];
        for (const o of G.obstacles) {
            const rel = o.z - G.dist;
            if (rel > CONFIG.drawFar || rel + o.len < -CONFIG.camBack + 1) continue;
            // A food truck is drawn by its far end, so the runner on its roof stays in front of it.
            items.push({ z: o.kind === 'roof' ? rel + o.len : rel, draw: () => drawObstacle(o, rel) });
        }
        for (const s of G.snacks) {
            const rel = s.z - G.dist;
            if (s.got || rel > CONFIG.drawFar || rel < -CONFIG.camBack + 1) continue;
            items.push({ z: rel, draw: () => drawSnack(s, rel) });
        }
        items.push({ z: 0.01, draw: drawRunner });
        items.sort((a, b) => b.z - a.z);
        for (const it of items) it.draw();
        drawChaser();
        drawPopups();
    }

    function shadow(x, z, w, y) {
        const p = project(x, y || 0, z);
        if (!p) return;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, w * p.s, w * 0.28 * p.s, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // A box: front face, top, and the side facing the camera.
    function box(x, w, y0, y1, z0, z1, front, top, side) {
        const l = x - w / 2, r = x + w / 2;
        const sx = x > camX() ? l : r;
        quad(project(sx, y0, z0), project(sx, y0, z1), project(sx, y1, z1), project(sx, y1, z0), side);
        quad(project(l, y1, z0), project(r, y1, z0), project(r, y1, z1), project(l, y1, z1), top);
        quad(project(l, y0, z0), project(r, y0, z0), project(r, y1, z0), project(l, y1, z0), front);
    }

    function drawObstacle(o, rel) {
        const k = KINDS[o.kind];
        let x = lanePos(o) * CONFIG.laneX;
        const z0 = Math.max(rel, -CONFIG.camBack + 1), z1 = rel + o.len;
        let alpha = fogAlpha(rel);
        if (o.hit && o.knockT) {   // knocked aside by a stumble or a dash
            x += (o.knockDir || 1) * o.knockT * 5;
            alpha *= clamp(1 - o.knockT / 0.5, 0, 1);
            if (alpha <= 0) return;
        }
        ctx.globalAlpha = alpha;
        if (o.kind === 'roof') {
            drawRoof(o, x, rel);
        } else if (o.kind === 'rider') {
            drawRider(o, x, z0, z1);
        } else if (o.kind === 'cart' || o.kind === 'shifter') {
            const aw = AWNINGS[o.variant % AWNINGS.length];
            shadow(x, z0 + 0.4, 0.7);
            box(x, k.w, 0.25, 1.15, z0, z1, '#7a4a2a', '#9a6238', '#5a3520');
            // wheels
            for (const dx of [-0.42, 0.42]) {
                const p = project(x + dx, 0.22, z0);
                if (p) { ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(p.x, p.y, 0.22 * p.s, 0, Math.PI * 2); ctx.fill(); }
            }
            // glass case with food
            box(x, k.w * 0.9, 1.15, 1.55, z0 + 0.1, z1 - 0.2, 'rgba(255,240,210,0.55)', 'rgba(255,240,210,0.35)', 'rgba(255,240,210,0.4)');
            // poles + striped canopy
            for (const dx of [-0.5, 0.5]) {
                const a = project(x + dx, 1.15, z0 + 0.05), b = project(x + dx, 2.15, z0 + 0.05);
                if (a && b) { ctx.strokeStyle = '#ccc'; ctx.lineWidth = Math.max(1, 0.05 * a.s); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
            }
            const cw = k.w + 0.3;
            for (let j = 0; j < 5; j++) {
                const l = x - cw / 2 + cw * j / 5, r = x - cw / 2 + cw * (j + 1) / 5;
                quad(project(l, 2.15, z0 - 0.15), project(r, 2.15, z0 - 0.15), project(r, 2.25, z1), project(l, 2.25, z1), aw[j % 2]);
                quad(project(l, 1.9, z0 - 0.15), project(r, 1.9, z0 - 0.15), project(r, 2.15, z0 - 0.15), project(l, 2.15, z0 - 0.15), aw[j % 2]);
            }
            const p = project(x, 1.35, z0);
            if (p && p.s > 6) {
                ctx.fillStyle = '#ffe9a8';
                ctx.font = `800 ${0.28 * p.s}px ${font()}`;
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(STALL_SIGNS[o.variant % STALL_SIGNS.length].slice(0, 3), p.x, project(x, 0.7, z0).y);
            }
            if (o.kind === 'shifter' && !o.hit) drawShiftArrow(o, x, z0);
        } else if (o.kind === 'queue') {
            shadow(x, z0 + 1.2, 0.75);
            const n = 4;
            for (let j = n - 1; j >= 0; j--) {
                const zz = z0 + j * (k.len / n);
                const dx = (hash(o.variant + j, 7) - 0.5) * 0.5;
                drawPerson(x + dx, zz, o.variant + j, false);
            }
        } else if (o.kind === 'scooter') {
            shadow(x, z0 + 0.7, 0.45);
            // Hazard glow on the road so a low scooter reads from far away.
            const g0 = project(x, 0.01, z0 - 0.4);
            if (g0) { ctx.fillStyle = 'rgba(255,200,60,0.22)'; ctx.beginPath(); ctx.ellipse(g0.x, g0.y, 0.6 * g0.s, 0.12 * g0.s, 0, 0, Math.PI * 2); ctx.fill(); }
            const cols = ['#d23c3c', '#2d6cdf', '#f0f0f0', '#2a2a2a', '#e5a323'];
            const c = cols[o.variant % cols.length];
            // Seen from the back/front: body, seat, wheel, handlebar, mirrors.
            box(x, 0.42, 0.2, 0.7, z0, z1, c, '#222', c);
            box(x, 0.36, 0.7, 0.88, z0 + 0.2, z1 - 0.4, '#1d1d1d', '#2a2a2a', '#151515');
            const w = project(x, 0.22, z0);
            if (w) { ctx.fillStyle = '#111'; ctx.fillRect(w.x - 0.09 * w.s, w.y - 0.2 * w.s, 0.18 * w.s, 0.42 * w.s); }
            const hb = project(x, 1.0, z1 - 0.1), hl = project(x - 0.38, 1.0, z1 - 0.1), hr = project(x + 0.38, 1.0, z1 - 0.1);
            if (hb && hl && hr) {
                ctx.strokeStyle = '#333'; ctx.lineWidth = Math.max(1, 0.05 * hb.s);
                ctx.beginPath(); ctx.moveTo(hl.x, hl.y); ctx.lineTo(hr.x, hr.y); ctx.stroke();
            }
            const tl = project(x, 0.55, z0);
            if (tl) { ctx.fillStyle = '#ff3b30'; ctx.fillRect(tl.x - 0.12 * tl.s, tl.y - 0.05 * tl.s, 0.24 * tl.s, 0.08 * tl.s); }
        } else if (o.kind === 'sign') {
            // Two poles at the lane edges with a banner hanging between them.
            const half = k.w / 2, yb = o.base || 0;
            for (const dx of [-half, half]) {
                const a = project(x + dx, yb, z0), b = project(x + dx, yb + 2.4, z0);
                if (a && b) { ctx.strokeStyle = '#8a8a8a'; ctx.lineWidth = Math.max(1, 0.06 * a.s); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
            }
            const a = project(x - half, yb + 2.15, z0), b = project(x + half, yb + 1.05, z0);
            if (a && b) {
                const red = o.variant % 2 === 0;
                ctx.fillStyle = red ? '#c0182b' : '#f5c242';
                ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
                ctx.strokeStyle = red ? '#f5c242' : '#c0182b';
                ctx.lineWidth = Math.max(1, 0.05 * a.s);
                ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
                const lbl = ['好吃', '特價', '排隊名店', '老店', '現做', '人氣'][o.variant % 6];
                const fs = Math.min((b.y - a.y) * 0.6, (b.x - a.x) / (lbl.length + 0.5));
                ctx.fillStyle = red ? '#fff3c4' : '#7a1010';
                ctx.font = `800 ${fs}px ${font()}`;
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(lbl, (a.x + b.x) / 2, (a.y + b.y) / 2);
                // Lanterns at the corners
                for (const px of [a.x, b.x]) {
                    const r = 0.13 * a.s;
                    ctx.fillStyle = '#e0302a';
                    ctx.beginPath(); ctx.ellipse(px, b.y + r * 0.8, r, r * 1.2, 0, 0, Math.PI * 2); ctx.fill();
                }
            }
        }
        ctx.globalAlpha = 1;
    }

    // A food truck: a plank ramp in front and a long flat roof you can run along.
    function drawRoof(o, x, rel) {
        const w = KINDS.roof.w, h = CONFIG.roofH;
        const z0 = Math.max(rel, -CONFIG.camBack + 1), z1 = rel + o.len;
        const l = x - w / 2, r = x + w / 2;
        const sx = x > camX() ? l : r;
        // Side panel (the truck's flank) with a lit serving hatch.
        quad(project(sx, 0.15, z0), project(sx, 0.15, z1), project(sx, h, z1), project(sx, h, z0), '#c9472f');
        const hz0 = Math.max(z0, rel + 3), hz1 = Math.min(z1, rel + o.len - 3);
        if (hz1 > hz0) quad(project(sx, 0.55, hz0), project(sx, 0.55, hz1), project(sx, 1.05, hz1), project(sx, 1.05, hz0), '#ffd08a');
        // Roof surface, with stripes so running on it reads as moving.
        quad(project(l, h, z0), project(r, h, z0), project(r, h, z1), project(l, h, z1), '#8d6b52');
        const step = 2;
        for (let z = Math.ceil((G.dist + z0) / step) * step - G.dist; z < z1; z += step) {
            quad(project(l, h + 0.001, z), project(r, h + 0.001, z), project(r, h + 0.001, z + 0.25), project(l, h + 0.001, z + 0.25), '#6e523e');
        }
        // Front face and ramp.
        if (rel > -CONFIG.camBack + 1) {
            quad(project(l, 0.15, rel), project(r, 0.15, rel), project(r, h, rel), project(l, h, rel), '#a8392a');
            const wl = project(x - 0.35, 0.2, rel), wr = project(x + 0.35, 0.2, rel);
            if (wl && wr) { ctx.fillStyle = '#ffe38a'; for (const q of [wl, wr]) { ctx.beginPath(); ctx.arc(q.x, q.y - 0.35 * q.s, 0.09 * q.s, 0, Math.PI * 2); ctx.fill(); } }
            if (!o.ramp) return;
            const rz = Math.max(rel - CONFIG.rampLen, -CONFIG.camBack + 1);
            const rh = CONFIG.roofH * clamp(1 - (rz - (rel - CONFIG.rampLen)) / CONFIG.rampLen, 0, 1);
            const rw = w * 0.85;
            quad(project(x - rw / 2, 0, rz), project(x + rw / 2, 0, rz), project(x + rw / 2, h, rel), project(x - rw / 2, h, rel), '#9b6a3c');
            for (let j = 1; j < 6; j++) {
                const zz = lerp(rel - CONFIG.rampLen, rel, j / 6);
                if (zz < rz) continue;
                const yy = h * j / 6;
                quad(project(x - rw / 2, yy, zz), project(x + rw / 2, yy, zz), project(x + rw / 2, yy + 0.02, zz + 0.12), project(x - rw / 2, yy + 0.02, zz + 0.12), '#7a5230');
            }
            void rh;
        }
    }

    // An oncoming scooter with its rider, headlight first.
    function drawRider(o, x, z0, z1) {
        shadow(x, z0 + 0.7, 0.45);
        const beam = project(x, 0.01, z0 - 2.5), b0 = project(x, 0.01, z0);
        if (beam && b0) {
            const g = ctx.createLinearGradient(0, b0.y, 0, beam.y);
            g.addColorStop(0, 'rgba(255,240,170,0.45)'); g.addColorStop(1, 'rgba(255,240,170,0)');
            quad(project(x - 0.25, 0.01, z0), project(x + 0.25, 0.01, z0), project(x + 0.6, 0.01, z0 - 2.5), project(x - 0.6, 0.01, z0 - 2.5), g);
        }
        const cols = ['#2d6cdf', '#d23c3c', '#2e9e5b', '#e5a323'];
        const c = cols[o.variant % cols.length];
        box(x, 0.42, 0.2, 0.75, z0, z1, c, '#222', c);
        drawPerson(x, z0 + 0.7, o.variant, false, 0.45);
        const hb = project(x, 1.05, z0 + 0.15), hl = project(x - 0.38, 1.05, z0 + 0.15), hr = project(x + 0.38, 1.05, z0 + 0.15);
        if (hb && hl && hr) { ctx.strokeStyle = '#333'; ctx.lineWidth = Math.max(1, 0.05 * hb.s); ctx.beginPath(); ctx.moveTo(hl.x, hl.y); ctx.lineTo(hr.x, hr.y); ctx.stroke(); }
        const hl2 = project(x, 0.85, z0);
        if (hl2) {
            ctx.fillStyle = 'rgba(255,245,200,0.35)'; ctx.beginPath(); ctx.arc(hl2.x, hl2.y, 0.3 * hl2.s, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.arc(hl2.x, hl2.y, 0.1 * hl2.s, 0, Math.PI * 2); ctx.fill();
        }
    }

    // A sliding cart shows which way it is heading.
    function drawShiftArrow(o, x, z0) {
        const p = project(x, 2.65, z0);
        if (!p || p.s < 4) return;
        const dir = Math.sign(o.lane - o.from) || 1;
        const s = p.s;
        ctx.fillStyle = '#ffd400';
        ctx.strokeStyle = '#3a2a00';
        ctx.lineWidth = Math.max(1, 0.03 * s);
        ctx.beginPath();
        ctx.moveTo(p.x - dir * 0.3 * s, p.y - 0.12 * s);
        ctx.lineTo(p.x + dir * 0.05 * s, p.y - 0.12 * s);
        ctx.lineTo(p.x + dir * 0.05 * s, p.y - 0.25 * s);
        ctx.lineTo(p.x + dir * 0.32 * s, p.y);
        ctx.lineTo(p.x + dir * 0.05 * s, p.y + 0.25 * s);
        ctx.lineTo(p.x + dir * 0.05 * s, p.y + 0.12 * s);
        ctx.lineTo(p.x - dir * 0.3 * s, p.y + 0.12 * s);
        ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    // Speed streaks toward the screen edges once you are going fast (always in a dash).
    function drawSpeedLines() {
        const k = G.dash > 0 ? 1 : clamp((G.speed - 21) / 10, 0, 0.8);
        if (k <= 0 || G.caught > 0) return;
        const cx = W / 2, cy = CONFIG.horizonY;
        ctx.save();
        ctx.strokeStyle = G.dash > 0 ? 'rgba(255,220,130,0.85)' : 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 3;
        const n = 26;
        for (let i = 0; i < n; i++) {
            const a = hash(i, 41) * Math.PI * 2;
            const ph = (G.runPhase * 0.35 + hash(i, 42)) % 1;
            const r0 = 250 + ph * 420, r1 = r0 + 60 + 120 * k;
            ctx.globalAlpha = k * (1 - ph) * 0.9;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 1.2);
            ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 1.2);
            ctx.stroke();
        }
        ctx.restore();
    }

    function drawPopups() {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const p of G.popups) {
            const f = p.t / p.life;
            const q = project(p.lane * CONFIG.laneX + (p.big ? 0 : 0.45), (p.big ? 2.6 : 1.9) + p.t * 1.2, 0);
            if (!q) continue;
            ctx.globalAlpha = 1 - f * f;
            ctx.font = `800 ${(p.big ? 0.34 : 0.22) * q.s}px ${font()}`;
            ctx.lineWidth = 4;
            ctx.strokeStyle = 'rgba(20,10,20,0.7)';
            ctx.strokeText(p.text, q.x, q.y);
            ctx.fillStyle = p.color;
            ctx.fillText(p.text, q.x, q.y);
        }
        ctx.globalAlpha = 1;
    }

    // The angry stall owner who chases you after a stumble: closes in, then falls back.
    function drawChaser() {
        if (G.chase <= 0 && G.caught <= 0) return;
        const caughtNow = G.caught > 0 && G.deathReason === 'caught';
        if (G.caught > 0 && !caughtNow) return;
        let z;
        if (caughtNow) z = lerp(-0.25, -1.0, G.caught / CONFIG.crashSec);
        else {
            const f = 1 - G.chase / CONFIG.chaseSec;   // 0 just after the stumble → 1 when he gives up
            z = f < 0.2 ? lerp(-0.9, -0.7, f / 0.2) : lerp(-0.7, -2.6, (f - 0.2) / 0.8);
        }
        const side = G.px > 0.2 ? -1 : 1;           // run on the inside so the outer lanes stay clear
        const x = G.px * CONFIG.laneX + side * (caughtNow ? 0.3 : 0.7);
        const p = project(x, 0, z);
        if (!p) return;
        const s = p.s;
        const ph = G.runPhase * 1.05;
        const st = Math.sin(ph), bob = Math.abs(Math.cos(ph)) * 0.05 * s;
        ctx.save();
        ctx.globalAlpha = G.chase > 0 && G.chase < 1 ? G.chase : 1;
        ctx.translate(p.x, p.y);
        shadowAt(0, 0, 0.35 * s);
        // legs: shorts, bare shins, flip-flops, swinging
        const leg = (dir) => {
            ctx.save();
            ctx.translate(dir * 0.1 * s, -0.85 * s - bob);
            ctx.rotate(dir * st * 0.45);
            ctx.fillStyle = '#2b3a55'; roundRect(-0.07 * s, 0, 0.14 * s, 0.32 * s, 0.04 * s);
            ctx.fillStyle = '#d9a77c'; ctx.fillRect(-0.05 * s, 0.3 * s, 0.1 * s, 0.48 * s);
            ctx.fillStyle = '#2f7fd8'; ctx.fillRect(-0.08 * s, 0.76 * s, 0.17 * s, 0.06 * s);
            ctx.restore();
        };
        leg(-1); leg(1);
        // body: white tank top, blue apron, a little belly
        ctx.fillStyle = '#f4f4f4';
        roundRect(-0.27 * s, -1.5 * s - bob, 0.54 * s, 0.7 * s, 0.14 * s);
        ctx.fillStyle = '#2f7fd8';
        roundRect(-0.21 * s, -1.25 * s - bob, 0.42 * s, 0.55 * s, 0.05 * s);
        ctx.fillStyle = '#ffd36b';
        ctx.font = `800 ${0.13 * s}px ${font()}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('老闆', 0, -1.0 * s - bob);
        // arms: one pumping, one raising a spatula
        ctx.strokeStyle = '#d9a77c'; ctx.lineCap = 'round'; ctx.lineWidth = 0.09 * s;
        ctx.beginPath(); ctx.moveTo(0.25 * s, -1.4 * s - bob); ctx.lineTo(0.36 * s, -1.05 * s - bob + st * 0.08 * s); ctx.stroke();
        const wave = Math.sin(ph * 1.6) * 0.3;
        ctx.save();
        ctx.translate(-0.25 * s, -1.4 * s - bob);
        ctx.rotate(-0.5 + wave);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-0.1 * s, -0.36 * s); ctx.stroke();
        ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 0.035 * s;
        ctx.beginPath(); ctx.moveTo(-0.1 * s, -0.36 * s); ctx.lineTo(-0.14 * s, -0.62 * s); ctx.stroke();
        ctx.fillStyle = '#c8c8c8'; ctx.fillRect(-0.24 * s, -0.82 * s, 0.2 * s, 0.22 * s);
        ctx.restore();
        // head: headband, angry brows, open shouting mouth
        const hy = -1.68 * s - bob;
        ctx.fillStyle = '#e0b08a';
        ctx.beginPath(); ctx.arc(0, hy, 0.17 * s, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#2a1a10';
        ctx.beginPath(); ctx.arc(0, hy - 0.04 * s, 0.17 * s, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
        ctx.fillStyle = '#d8262b'; ctx.fillRect(-0.18 * s, hy - 0.1 * s, 0.36 * s, 0.05 * s);
        ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = Math.max(1, 0.025 * s);
        ctx.beginPath();
        ctx.moveTo(-0.11 * s, hy - 0.01 * s); ctx.lineTo(-0.03 * s, hy + 0.03 * s);
        ctx.moveTo(0.11 * s, hy - 0.01 * s); ctx.lineTo(0.03 * s, hy + 0.03 * s);
        ctx.stroke();
        ctx.fillStyle = '#6a1010';
        ctx.beginPath(); ctx.ellipse(0, hy + 0.09 * s, 0.05 * s, (0.035 + 0.03 * Math.abs(st)) * s, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }
    function shadowAt(x, y, w) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Screen-space danger and dash meters (drawn over the scene, unaffected by shake).
    function drawMeters() {
        if (G.chase > 0 && G.caught <= 0) {
            const k = 0.35 + 0.25 * Math.abs(Math.sin(G.t * 6));
            const g = ctx.createRadialGradient(W / 2, H * 0.55, H * 0.35, W / 2, H * 0.55, H * 0.75);
            g.addColorStop(0, 'rgba(255,40,40,0)'); g.addColorStop(1, `rgba(255,40,40,${k})`);
            ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
            bar(G.chase / CONFIG.chaseSec, '#ff5a4a', AC.i18n.t('nmChaseBar'));
        } else if (G.dash > 0) {
            bar(G.dash / CONFIG.dashSec, '#ffd36b', AC.i18n.t('nmDashBar'));
        }
    }
    function bar(f, color, label) {
        const w = 300, h = 12, x = (W - w) / 2, y = 22;
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; roundRect(x - 4, y - 4, w + 8, h + 8, 10);
        ctx.fillStyle = color; roundRect(x, y, Math.max(h, w * clamp(f, 0, 1)), h, 6);
        ctx.font = `800 18px ${font()}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.strokeText(label, W / 2, y + h + 8);
        ctx.fillStyle = color; ctx.fillText(label, W / 2, y + h + 8);
    }

    const SKIN = ['#f1c7a0', '#d9a77c', '#b8835b', '#f5d6b8'];
    const SHIRTS = ['#3e6fd8', '#d84b3e', '#3ea867', '#e8b23a', '#8b5cd6', '#f0f0f0', '#e46aa1'];

    function drawPerson(x, z, seed, facingAway, lift) {
        lift = lift || 0;
        const p = project(x, lift, z);
        if (!p) return;
        const s = p.s;
        const hgt = (lift ? 1.2 : 1.55) + hash(seed, 9) * 0.25;
        const shirt = SHIRTS[seed % SHIRTS.length];
        const skin = SKIN[seed % SKIN.length];
        const top = project(x, lift + hgt, z);
        // legs
        ctx.fillStyle = '#2a2a3a';
        ctx.fillRect(p.x - 0.16 * s, p.y - 0.8 * s, 0.13 * s, 0.8 * s);
        ctx.fillRect(p.x + 0.03 * s, p.y - 0.8 * s, 0.13 * s, 0.8 * s);
        // body
        ctx.fillStyle = shirt;
        roundRect(p.x - 0.24 * s, top.y + 0.25 * s, 0.48 * s, (hgt - 0.25 - 0.78) * s, 0.08 * s);
        // head
        ctx.fillStyle = facingAway ? '#1b1410' : skin;
        ctx.beginPath(); ctx.arc(p.x, top.y + 0.13 * s, 0.13 * s, 0, Math.PI * 2); ctx.fill();
        if (!facingAway) {
            ctx.fillStyle = '#1b1410';
            ctx.beginPath(); ctx.arc(p.x, top.y + 0.09 * s, 0.135 * s, Math.PI, 0); ctx.fill();
        }
    }

    function roundRect(x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
        ctx.fill();
    }

    function drawSnack(sn, rel) {
        const p = project(sn.lane * CONFIG.laneX, sn.y + Math.sin(G.t * 4 + sn.z) * 0.06, rel);
        if (!p) return;
        const s = p.s;
        ctx.globalAlpha = fogAlpha(rel);
        // glow
        ctx.fillStyle = 'rgba(255,220,120,0.25)';
        ctx.beginPath(); ctx.arc(p.x, p.y, 0.32 * s, 0, Math.PI * 2); ctx.fill();
        if (sn.gold) {
            const pulse = 1 + Math.sin(G.t * 10 + sn.z) * 0.1;
            ctx.strokeStyle = 'rgba(255,211,107,0.9)'; ctx.lineWidth = Math.max(1.5, 0.035 * s);
            ctx.beginPath(); ctx.arc(p.x, p.y, 0.36 * s * pulse, 0, Math.PI * 2); ctx.stroke();
            ctx.fillStyle = 'rgba(255,200,80,0.3)';
            ctx.beginPath(); ctx.arc(p.x, p.y, 0.42 * s * pulse, 0, Math.PI * 2); ctx.fill();
        }
        if (sn.kind === 'boba') {           // bubble-tea dash pickup: big, glowing, pulsing
            const pulse = 1 + Math.sin(G.t * 8) * 0.08;
            ctx.fillStyle = 'rgba(255,211,107,0.35)';
            ctx.beginPath(); ctx.arc(p.x, p.y, 0.6 * s * pulse, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#ffd36b'; ctx.lineWidth = Math.max(2, 0.05 * s);
            ctx.beginPath(); ctx.arc(p.x, p.y, 0.48 * s * pulse, 0, Math.PI * 2); ctx.stroke();
            const k = 1.9;
            ctx.fillStyle = '#f3e3c8';
            ctx.beginPath();
            ctx.moveTo(p.x - 0.12 * k * s, p.y - 0.18 * k * s); ctx.lineTo(p.x + 0.12 * k * s, p.y - 0.18 * k * s);
            ctx.lineTo(p.x + 0.09 * k * s, p.y + 0.18 * k * s); ctx.lineTo(p.x - 0.09 * k * s, p.y + 0.18 * k * s);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#c98b52';
            ctx.fillRect(p.x - 0.11 * k * s, p.y - 0.08 * k * s, 0.22 * k * s, 0.24 * k * s);
            ctx.fillStyle = '#2a1a12';
            for (let j = 0; j < 7; j++) { ctx.beginPath(); ctx.arc(p.x - 0.13 * s + (j % 4) * 0.085 * s, p.y + 0.22 * s - Math.floor(j / 4) * 0.08 * s, 0.035 * s, 0, Math.PI * 2); ctx.fill(); }
            ctx.strokeStyle = '#ff5f8f'; ctx.lineWidth = Math.max(1, 0.05 * s);
            ctx.beginPath(); ctx.moveTo(p.x + 0.04 * s, p.y - 0.34 * s); ctx.lineTo(p.x + 0.12 * s, p.y - 0.6 * s); ctx.stroke();
        } else if (sn.kind === 'cutlet') {           // fried chicken cutlet in a paper bag
            ctx.fillStyle = '#f2e6c9'; ctx.fillRect(p.x - 0.14 * s, p.y - 0.02 * s, 0.28 * s, 0.2 * s);
            ctx.fillStyle = '#d18a2c';
            ctx.beginPath(); ctx.ellipse(p.x, p.y - 0.06 * s, 0.17 * s, 0.13 * s, 0, 0, Math.PI * 2); ctx.fill();
        } else if (sn.kind === 'tea') {       // bubble tea
            ctx.fillStyle = '#d9b48a';
            ctx.beginPath();
            ctx.moveTo(p.x - 0.12 * s, p.y - 0.18 * s); ctx.lineTo(p.x + 0.12 * s, p.y - 0.18 * s);
            ctx.lineTo(p.x + 0.09 * s, p.y + 0.18 * s); ctx.lineTo(p.x - 0.09 * s, p.y + 0.18 * s);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#2a1a12';
            for (let j = 0; j < 5; j++) { ctx.beginPath(); ctx.arc(p.x - 0.06 * s + j * 0.03 * s, p.y + 0.12 * s - (j % 2) * 0.03 * s, 0.022 * s, 0, Math.PI * 2); ctx.fill(); }
            ctx.strokeStyle = '#ff5f8f'; ctx.lineWidth = Math.max(1, 0.025 * s);
            ctx.beginPath(); ctx.moveTo(p.x + 0.02 * s, p.y - 0.18 * s); ctx.lineTo(p.x + 0.06 * s, p.y - 0.32 * s); ctx.stroke();
        } else if (sn.kind === 'skewer') {    // candied fruit skewer
            ctx.strokeStyle = '#c8a26a'; ctx.lineWidth = Math.max(1, 0.02 * s);
            ctx.beginPath(); ctx.moveTo(p.x, p.y + 0.25 * s); ctx.lineTo(p.x, p.y - 0.28 * s); ctx.stroke();
            ctx.fillStyle = '#e3202c';
            for (let j = 0; j < 3; j++) { ctx.beginPath(); ctx.arc(p.x, p.y - 0.18 * s + j * 0.13 * s, 0.07 * s, 0, Math.PI * 2); ctx.fill(); }
            ctx.fillStyle = 'rgba(255,255,255,0.6)';
            ctx.beginPath(); ctx.arc(p.x - 0.025 * s, p.y - 0.2 * s, 0.02 * s, 0, Math.PI * 2); ctx.fill();
        } else {                              // grilled sausage on a stick
            ctx.strokeStyle = '#c8a26a'; ctx.lineWidth = Math.max(1, 0.02 * s);
            ctx.beginPath(); ctx.moveTo(p.x, p.y + 0.26 * s); ctx.lineTo(p.x, p.y + 0.08 * s); ctx.stroke();
            ctx.fillStyle = '#a8322a';
            roundRect(p.x - 0.06 * s, p.y - 0.22 * s, 0.12 * s, 0.32 * s, 0.06 * s);
            ctx.strokeStyle = '#5e1a14';
            for (let j = 0; j < 3; j++) { ctx.beginPath(); ctx.moveTo(p.x - 0.05 * s, p.y - 0.14 * s + j * 0.08 * s); ctx.lineTo(p.x + 0.05 * s, p.y - 0.1 * s + j * 0.08 * s); ctx.stroke(); }
        }
        ctx.globalAlpha = 1;
    }

    // The runner, seen from behind, carrying a plastic bag of snacks.
    function drawRunner() {
        const x = G.px * CONFIG.laneX;
        const z = 0;
        const gnd = groundAt(G.px);
        shadow(x, z, 0.36 * (1 - (G.y - gnd) / 4), gnd);
        const p = project(x, G.y, z);
        if (!p) return;
        const s = p.s;
        const crashed = G.caught > 0;
        ctx.save();
        ctx.translate(p.x, p.y);
        if (crashed) ctx.rotate(-0.35 * (1 - G.caught / CONFIG.crashSec));
        if (G.graceT > 0 && G.dash <= 0 && !crashed && Math.floor(G.t * 16) % 2) ctx.globalAlpha = 0.45;
        if (G.dash > 0) { ctx.shadowColor = '#ffd36b'; ctx.shadowBlur = 22; }
        if (G.slowT > 0) ctx.rotate(Math.sin(G.slowT * 40) * 0.08);
        // lean into lane changes
        ctx.rotate(clamp((G.lane - G.px) * 0.3, -0.25, 0.25));
        const sliding = G.slideT >= 0;
        const air = G.y > gnd + 0.03;
        const ph = G.runPhase;
        const step = air || sliding || crashed ? 0 : Math.sin(ph);
        const bob = air || sliding ? 0 : Math.abs(Math.cos(ph)) * 0.05 * s;
        if (sliding) {
            // crouched slide: low wide body, legs forward
            ctx.fillStyle = '#26304a';
            roundRect(-0.25 * s, -0.25 * s, 0.5 * s, 0.25 * s, 0.08 * s);
            ctx.fillStyle = '#f08a24';
            roundRect(-0.27 * s, -0.68 * s, 0.54 * s, 0.45 * s, 0.12 * s);
            ctx.fillStyle = '#1b1410';
            ctx.beginPath(); ctx.arc(0, -0.78 * s, 0.15 * s, 0, Math.PI * 2); ctx.fill();
        } else {
            // legs
            ctx.fillStyle = '#26304a';
            const legH = 0.8 * s;
            ctx.fillRect(-0.17 * s, -legH - bob + step * 0.08 * s, 0.14 * s, legH * (1 - step * 0.1));
            ctx.fillRect(0.03 * s, -legH - bob - step * 0.08 * s, 0.14 * s, legH * (1 + step * 0.1));
            // shoes
            ctx.fillStyle = '#f2f2f2';
            ctx.fillRect(-0.19 * s, -0.08 * s + step * 0.06 * s - bob * 0.2, 0.17 * s, 0.08 * s);
            ctx.fillRect(0.02 * s, -0.08 * s - step * 0.06 * s - bob * 0.2, 0.17 * s, 0.08 * s);
            // torso (orange hoodie)
            ctx.fillStyle = '#f08a24';
            roundRect(-0.27 * s, -1.42 * s - bob, 0.54 * s, 0.68 * s, 0.12 * s);
            // hood
            ctx.fillStyle = '#d4731a';
            ctx.beginPath(); ctx.ellipse(0, -1.38 * s - bob, 0.17 * s, 0.07 * s, 0, 0, Math.PI * 2); ctx.fill();
            // head (back of head, hair)
            ctx.fillStyle = '#1b1410';
            ctx.beginPath(); ctx.arc(0, -1.55 * s - bob, 0.15 * s, 0, Math.PI * 2); ctx.fill();
            // left arm swinging
            ctx.strokeStyle = '#f08a24'; ctx.lineCap = 'round'; ctx.lineWidth = 0.11 * s;
            ctx.beginPath(); ctx.moveTo(-0.26 * s, -1.3 * s - bob);
            ctx.lineTo(-0.34 * s, -0.95 * s - bob - step * 0.1 * s); ctx.stroke();
        }
        // Plastic bag in the right hand, swinging
        const sw = air ? -0.3 : sliding ? 0.6 : Math.sin(ph + 0.6) * 0.35;
        const hx = 0.3 * s, hy = (sliding ? -0.55 : -1.0) * s - bob;
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(sw);
        ctx.strokeStyle = '#f08a24'; ctx.lineWidth = 0.1 * s;
        if (!sliding) { ctx.beginPath(); ctx.moveTo(-0.02 * s, -0.3 * s); ctx.lineTo(0, 0); ctx.stroke(); }
        ctx.fillStyle = 'rgba(245,245,240,0.85)';
        ctx.beginPath();
        ctx.moveTo(-0.08 * s, 0.02 * s);
        ctx.quadraticCurveTo(-0.2 * s, 0.3 * s, -0.12 * s, 0.42 * s);
        ctx.lineTo(0.12 * s, 0.42 * s);
        ctx.quadraticCurveTo(0.2 * s, 0.3 * s, 0.08 * s, 0.02 * s);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(210,120,40,0.7)';
        ctx.beginPath(); ctx.ellipse(0, 0.3 * s, 0.09 * s, 0.07 * s, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.restore();
    }

    // =================================================================
    // Overlay + lifecycle
    // =================================================================

    function overlayContent(state, result) {
        if (state === 'idle') {
            return { badge: 'fast-forward', title: AC.i18n.t('nmReady'), message: AC.i18n.t('nmIntro'),
                button: AC.i18n.t('play'), hint: AC.i18n.t('nmStartHintHtml') };
        }
        if (state === 'over') {
            const m = (result && result.meta) || {};
            const title = AC.i18n.t({ caught: 'nmWhyCaught', cart: 'nmWhyCart', queue: 'nmWhyQueue', roof: 'nmWhyTruck' }[m.reason] || 'gameOver');
            let msg = AC.i18n.t('nmOverMsgHtml', AC.format.score(result ? result.score : 0), AC.format.score(m.m || 0),
                m.snacks || 0, m.lates || 0, (m.heat || 1).toFixed(1));
            if (result && result.isNewBest) msg += ` <strong>${AC.i18n.t('newBest')}</strong>`;
            return { badge: 'skull', title, message: msg, button: AC.i18n.t('nmAgain'), hint: AC.i18n.t('nmOverHintHtml') };
        }
        return {};
    }

    function resetRun() {
        G.rng = makeRand(seedCounter++);
        Object.assign(G, {
            t: 0, dist: 0, speed: CONFIG.speedStart,
            lane: 0, px: 0, fromLane: 0, y: 0, vy: 0, slideT: -1, buffered: null,
            obstacles: [], snacks: [], popups: [],
            nextRowZ: CONFIG.warmupSec * CONFIG.speedStart,
            rowsLeft: G.rng.int(CONFIG.groupMin, CONFIG.groupMax), firstOfGroup: true,
            roofLane: null, roofEnd: -1,
            nextDashT: G.rng.int(CONFIG.dashEvery[0] - 10, CONFIG.dashEvery[1] - 10),
            snacksEaten: 0, points: 0, combo: 0, lastSnackT: -9,
            heat: 1, maxHeat: 1, lastHeatT: 0, lateDodges: 0, deathReason: null, camLift: 0,
            chase: 0, slowT: 0, graceT: 0, stumbles: 0, dash: 0,
            caught: 0, shake: 0, flash: 0, runPhase: 0,
        });
        // A welcome line of snacks during the warm-up.
        addSnackLine(0, 12, 6, 3);
        fillCourse();
        updateHud();
    }

    function init() {
        fitCanvas();
        window.addEventListener('resize', () => { fitCanvas(); render(); });

        shell = AC.shell.create({
            gameId: GAME_ID,
            mode: () => 'default',
            step: 1 / 60,
            preventKeys: ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'],
            update,
            render,
            reset: resetRun,
            overlayContent,
        });

        const pad = dom.pad || document;
        pad.addEventListener('pointerdown', onPointerDown, { passive: false });
        window.addEventListener('pointermove', onPointerMove, { passive: false });
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);
        window.addEventListener('keydown', onKey);

        resetRun();
        render();
    }

    // Test hook for automated checks (not used by the game itself).
    window.NightMarketDebug = { G, CONFIG, KINDS, act, update, render, resetRun, lanePos, groundAt, get shell() { return shell; } };

    AC.whenParsed(init);
})();
