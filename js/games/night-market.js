/**
 * Night Market Dash — a three-lane endless runner through a Taiwanese night market.
 *
 * Three districts alternate late dodges, rooftop runs and timed festival gates.
 * Checkpoints pause the arcade loop in a safe stretch for a skill or an exit.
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
    const t = AC.i18n.t;

    // =================================================================
    // i18n
    // =================================================================

    Object.assign(AC.i18n.STRINGS.en, {
        nmName: 'Night Market Dash',
        nmReady: 'Night Market Dash',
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
        nmHelp3Html: 'Metres and snacks (gold ones are worth 30) are multiplied by your <strong>multiplier</strong>. It rises with <strong>late dodges</strong> (dodge in the last instant) and snack streaks, and drops back to ×1 when you trip. A head-on collision with a stall or queue ends the run. Missing a roof jump trips you. Keyboard: arrow keys or WASD · <kbd>P</kbd> pause · <kbd>M</kbd> mute.',
        nmIntro: 'Bring the midnight snacks home!',
        nmStartHintHtml: '← → Switch lanes　↑ Jump　↓ Slide',
        nmZone: i => ['Snack Alley', 'Truck Row', 'Lantern Lane'][i],
        nmTask: i => ['Late dodges', 'Roof gold', 'Jump / slide'][i],
        nmRoute: i => ['Dodge late to raise your multiplier.', 'Take the ramp and jump the gaps for gold.', 'Alternate jumps and slides on the gold trail or take the open lane.'][i],
        nmSkill: key => ({ air:'Double jump', scoop:'Slide magnet', guard:'Lucky charm', rush:'Gold rush' })[key],
        nmEffect: key => ({ air:'Swipe up again in midair.', scoop:'Slide to pull in nearby ground snacks.', guard:'Dodge late for a one-hit shield.', rush:'Grab 5 gold snacks between dashes for a 2s dash.' })[key],
        nmWeave: 'Gold switches sides. Take the middle to skip the combo.',
        nmSoon: exit => exit ? 'Exit ahead' : 'Skill stop ahead',
        nmNext: 'Next', nmPick: 'Pick a skill', nmKeep: 'Keep both skills',
        nmSwap: key => 'A new skill replaces ' + t('nmSkill', key),
        nmExit: n => 'Go home · +' + n + ' pts',
        nmContinue: n => 'Stay for ' + n + ' pts per gold snack. Crash and lose half your vouchers.',
        nmVoucher: n => 'Vouchers ' + n, nmBonus: n => 'Goal! +' + n + ' vouchers',
        nmBank: (n, total) => 'Vouchers +' + n + ' pts (' + total + ' held)',
        nmEscaped: 'Made it home!', nmBlocked: 'Saved by the charm!',
        nmHelp4Html: 'Each district lasts about 45s. Meet goals and collect gold snacks for <strong>vouchers</strong>. Choose a skill between districts and carry up to two. After every third district, <strong>go home</strong> for full voucher points or continue for higher rewards. Crashing banks half.',
    });
    Object.assign(AC.i18n.STRINGS.zh, {
        nmName: '夜市快跑',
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
        nmHelp3Html: '公尺數和小吃（金色的 30 分）都會乘上<strong>倍率</strong>。<strong>極限閃避</strong>（最後一瞬間才閃）和連續吃小吃會提高倍率，絆倒就回到 ×1。正面撞上攤車或人潮直接結束。錯過車頂跳躍會絆倒。電腦：方向鍵或 WASD · <kbd>P</kbd> 暫停 · <kbd>M</kbd> 靜音。',
        nmReady: '夜市快跑',
        nmIntro: '橘貓出動，帶著宵夜逃出夜市！',
        nmStartHintHtml: '左右換線　↑ 跳躍　↓ 滑鏟',
        nmZone: i => ['小吃街', '餐車大道', '燈會街'][i],
        nmTask: i => ['極限閃避', '車頂小吃', '跳滑過關'][i],
        nmRoute: i => ['貼近障礙再閃，賺更多倍率。', '沿斜坡上車，跳過車縫收集金色小吃。', '跟著金色路線交替跳躍與滑鏟，或換線走避。'][i],
        nmSkill: key => ({ air:'飛簷走壁', scoop:'滑鏟磁鐵', guard:'護身符', rush:'金色衝刺' })[key],
        nmEffect: key => ({ air:'空中再上滑一次，二段跳。', scoop:'滑鏟時吸取鄰線的地面小吃。', guard:'極限閃避可抵銷下次撞擊，最多存一次。', rush:'非衝刺時吃滿 5 份金色小吃，衝刺 2 秒。' })[key],
        nmWeave: '金色路線會換邊，中線可避開連續跳滑。',
        nmSoon: exit => exit ? '即將抵達撤離點' : '準備選能力',
        nmNext: '下一站', nmPick: '選一個能力', nmKeep: '保留目前能力',
        nmSwap: key => '選新能力將替換「' + t('nmSkill', key) + '」',
        nmExit: n => '安全撤離，兌換 ' + n + ' 分',
        nmContinue: n => '繼續跑，每份金色小吃可賺 ' + n + ' 點夜市券。失敗只留一半。',
        nmVoucher: n => '夜市券 ' + n, nmBonus: n => '達標！夜市券 +' + n,
        nmBank: (n, total) => '夜市券兌換 +' + n + ' 分（持有 ' + total + '）',
        nmEscaped: '帶著宵夜回家了！', nmBlocked: '護身符擋下了！',
        nmHelp4Html: '每區約 45 秒，達標和吃金色小吃都能賺<strong>夜市券</strong>。區間休息時選能力，最多同時持有兩個。每過三區可<strong>安全撤離</strong>兌換全部券分，或留下挑戰更高收益。失敗時只兌換一半。',
    });

    // =================================================================
    // Districts and in-run skills
    // =================================================================

    // A run carries two skills. Once both slots are filled, the player can
    // keep the pair or trade the oldest one for a new action.
    const skills = ['air', 'scoop', 'guard', 'rush'];
    const goals = [3, 8, 5];
    const district = () => G.zone % goals.length;
    const lap = () => Math.floor(G.zone / goals.length);
    const goldValue = () => 50 * (lap() + 1);
    const has = key => G.build.includes(key);
    const routeHint = () => district() === 2 && lap() > 0 ? t('nmWeave') : t('nmRoute', district());

    function progress(zone) {
        if (district() !== zone || G.progress >= goals[zone]) return;
        if (++G.progress === goals[zone]) {
            const bonus = 500 * (lap() + 1);
            G.vouchers += bonus;
            popup(t('nmBonus', bonus), '#ffdf83', true);
        }
    }

    function finish(escaped) {
        const bonus = escaped ? G.vouchers : Math.floor(G.vouchers / 2);
        G.points += bonus;
        updateHud(true);
        shell.gameOver({ score: score(), win: escaped, meta: {
            m: Math.floor(G.dist), snacks: G.snacksEaten, lates: G.lateDodges,
            heat: G.maxHeat, reason: escaped ? 'home' : G.deathReason, bonus, vouchers: G.vouchers,
        } });
    }

    function checkpoint() {
        G.zone++;
        G.zoneStart = G.t;
        G.gate = null;
        G.progress = 0;
        G.choices = G.rng.shuffle(skills.filter(key => !has(key))).slice(0, 2);
        if (G.build.length === 2) G.choices.push('keep');
        if (district() === 0) G.choices.push('exit');
        swipe = null;
        G.buffered = null;
        updateHud(true);
        shell.keyboard.setEnabled(false);
        shell.pause();
    }
    function choose(key) {
        if (!G.choices || !G.choices.includes(key) || shell.state !== 'paused') return;
        G.choices = null;
        shell.keyboard.setEnabled(true);
        if (key === 'exit') { finish(true); return; }
        if (key !== 'keep') {
            if (G.build.length === 2) G.build.shift();
            G.build.push(key);
            if (!has('guard')) G.shield = false;
            if (!has('rush')) G.charge = 0;
        }
        updateHud(true);
        shell.resume();
        render();
    }
    function showChoices() {
        const box = document.getElementById('choices');
        box.replaceChildren();
        for (const key of G.choices) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn choice ' + key;
            if (key === 'keep') btn.textContent = t('nmKeep');
            else if (key === 'exit') btn.textContent = t('nmExit', G.vouchers);
            else {
                const name = document.createElement('strong');
                name.textContent = t('nmSkill', key);
                btn.append(name, document.createTextNode(t('nmEffect', key)));
            }
            btn.addEventListener('click', () => choose(key));
            box.append(btn);
        }
    }

    const W = 600, H = 900;

    const CONFIG = {
        // Camera / projection
        horizonY: 263,
        focal: 900,
        camHeight: 3.18,
        camBack: 6.0,          // camera sits this far behind the runner
        drawFar: 120,          // metres ahead that are drawn / populated
        fogStart: 0.72,        // fraction of drawFar where things start fading in
        laneX: 1.3,            // metres between lane centres
        roadHalf: 2.25,        // road edge (stalls start here)

        // Quadratic ease-out to a fixed cruising speed (metres/sec).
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
        districtSec: 45,       // checkpoint at the next safe gap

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

    const SNACKS = ['cutlet', 'tea', 'skewer', 'sausage'];

    // =================================================================
    // State
    // =================================================================

    // resetRun initialises all per-run state, including the generator and skills.
    const G = {};

    let shell = null;
    let seedCounter = (Date.now() % 100000) | 0;
    const canvas = document.getElementById('stage');
    const ctx = canvas.getContext('2d', { alpha: false });
    const dom = {
        score: document.getElementById('score'),
        snacks: document.getElementById('snacks'),
        pad: document.getElementById('stage-pad'),
        route: document.getElementById('route'),
        vouchers: document.getElementById('vouchers'),
        build: document.getElementById('build'),
    };
    let fontCache = null;
    function font() {
        if (!fontCache) fontCache = (getComputedStyle(document.body).getPropertyValue('--font-display') || '').trim()
            || '"Segoe UI", system-ui, sans-serif';
        return fontCache;
    }

    function fitCanvas() {
        // Match the display size but cap fill rate at 600 × 900, even on 3x phones.
        const pixels = canvas.clientWidth * (window.devicePixelRatio || 1);
        const dpr = Math.min(1, Math.ceil(10 * pixels / W) / 10) || 1;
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
        // Keep distant hazards legible as speed rises. Objects already behind
        // the runner still leave the frame at normal speed.
        const dz = (z > 0 ? z * depth : z) + CONFIG.camBack;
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
            if (rel <= 0 && rel + o.len >= 0 && G.y >= CONFIG.roofH - 0.3) g = Math.max(g, CONFIG.roofH);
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
    function addSnackLine(lane, z0, count, spacing, yFn, gold, roof = false) {
        for (let i = 0; i < count; i++) {
            G.snacks.push({ lane, z: z0 + i * spacing, y: yFn ? yFn(i, count) : 0.75,
                kind: SNACKS[G.rng.int(0, SNACKS.length - 1)], got: false, gold: !!gold, roof });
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
            const len = v * (0.92 + G.rng.float() * 0.15);
            addObstacle('roof', lane, z, { len, ramp: i === 0, gap: i < n - 1 });
            addSnackLine(lane, z + 1.5, 5, (len - 6) / 5, () => CONFIG.roofH + 0.75, true, true);
            if (i === n - 1 && G.rng.float() < 0.5) addObstacle('sign', lane, z + len * 0.55, { base: CONFIG.roofH });
            z += len;
            if (i < n - 1) z += lerp(.24, .31, G.rng.float()) * v;   // gap to jump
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
            const zone = (G.zone + (G.gate !== null ? 1 : 0)) % goals.length;
            if (G.rowsLeft <= 0) {
                // Short rest between groups: a few snacks (and now and then a bubble tea).
                // Commit to a physical point in the road, so dashes and stumbles
                // never put a menu in front of a hazard or split a convoy.
                G.nextRowZ = Math.max(G.nextRowZ, G.roofEnd);
                if (G.gate === null && tAt - G.zoneStart >= CONFIG.districtSec - 3) {
                    G.gate = G.nextRowZ + v;
                    G.nextRowZ += 3.4 * v;
                    G.rowsLeft = G.rng.int(CONFIG.groupMin, CONFIG.groupMax);
                    G.firstOfGroup = true;
                    continue;
                }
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
            if (G.firstOfGroup && zone === 2 && !ph.calm) {
                // One lane offers a jump/slide sequence. An adjacent lane is
                // clear throughout, even when the player opts out halfway.
                // Later laps swap sides between pairs. The centre stays safe.
                const weave = lap() > 0;
                let lane = weave ? G.rng.one([-1, 1]) : G.rng.int(-1, 1);
                const block = lane === 0 ? G.rng.one([-1, 1]) : -lane;
                const start = G.rng.int(0, 1);
                for (let i = 0; i < 4; i++) {
                    if (weave && i === 2) lane = -lane;
                    const up = (i + start) % 2;
                    const z = G.nextRowZ;
                    addObstacle(up ? 'scooter' : 'sign', lane, z, { festival: true });
                    addObstacle('cart', weave ? -lane : block, z);
                    addSnackLine(lane, z, 1, 1, () => up ? 2.2 : 0.5, true);
                    G.nextRowZ += v * Math.max(0.94, 1.17 - lap() * 0.05);
                }
                G.rowsLeft -= 4;
                G.firstOfGroup = false;
                continue;
            }
            if (G.firstOfGroup && zone === 1 && G.roofEnd < G.nextRowZ && !ph.calm) {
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
            const onRoad = i => !(G.roofEnd >= z - 2 && i === G.roofLane + 1);
            const blocks = [0, 1, 2].filter(i => isBlock(lanes[i]) && lanes[i] !== 'shifter'
                && [i - 1, i + 1].some(j => j >= 0 && j <= 2 && !lanes[j] && onRoad(j)));
            const lows = [0, 1, 2].filter(i => lanes[i] === 'scooter');
            const openLanes = [0, 1, 2].filter(i => !lanes[i] && onRoad(i));
            const roll = G.rng.float();
            if (ph.calm) {
                if (openLanes.length) addSnackLine(G.rng.one(openLanes) - 1, z - v * 0.6, 4, 2.6);
            } else if (blocks.length && roll < 0.4) {
                addSnackLine(G.rng.one(blocks) - 1, z - v * 0.17, 1, 1, null, true);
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
        // Discard spent items in place. Riders and roof groups need not be
        // ordered by distance, so trimming just the front is insufficient.
        const behind = G.dist - CONFIG.camBack;
        let n = 0;
        for (const o of G.obstacles) if (o.z + o.len > behind) G.obstacles[n++] = o;
        G.obstacles.length = n;
        n = 0;
        for (const s of G.snacks) if (s.z > behind && !s.got) G.snacks[n++] = s;
        G.snacks.length = n;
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
            if (!grounded()) {
                if (has('air') && !G.doubleUsed && G.vy > -CONFIG.fastFallV) {
                    G.doubleUsed = true;
                    G.buffered = null;
                    startJump();
                } else bufferAction('up');
                return;
            }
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
        if (e.target.closest('button, a, .overlay')) return;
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
        tick++;
        G.shake = Math.max(0, G.shake - dt * 30);
        G.flash = Math.max(0, G.flash - dt * 2);
        if (G.caught > 0) {
            G.caught -= dt;
            if (G.caught <= 0) finish(false);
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

        // Vertical movement follows gravity above a ramp or roof.
        const ground = groundAt(G.px);
        // Follow part of a jump so the cat never covers the vanishing point.
        const targetLift = ground + Math.max(0, G.y - ground) * 0.52;
        G.camLift += (targetLift - G.camLift) * Math.min(1, dt * 10);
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
        if (grounded()) G.doubleUsed = false;
        if (G.slideT >= 0) {
            G.slideT += dt;
            if (G.slideT >= CONFIG.slideSec) G.slideT = -1;
        }

        fillCourse();
        collide();
        if (!G.caught && G.gate !== null && G.dist >= G.gate) checkpoint();
        updateHud();
        for (const p of G.popups) p.t += dt;
        if (G.popups.length) G.popups = G.popups.filter(p => p.t < p.life);
    }

    function popup(text, color, big) {
        const numeric = text.startsWith('+');
        if (!big && !numeric && G.popups.some(p => p.big)) return;
        G.popups = G.popups.filter(p => p.numeric !== numeric);
        G.popups.push({ text, color: color || '#ffe9a8', t: 0, life: big ? 1.0 : 0.55, big, numeric });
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
                    progress(0);
                    if (has('guard')) G.shield = true;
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
                if (feet >= k.h) {
                    if (o.festival && !o.cleared && !safe) { o.cleared = true; progress(2); }
                    continue;
                }
            } else if (o.kind === 'sign') {
                if (head <= k.bottom + base) {
                    if (o.festival && !o.cleared && !safe) { o.cleared = true; progress(2); }
                    continue;
                }
            }
            if (safe) {
                if (o.kind === 'roof') { G.y = CONFIG.roofH; G.vy = 0; }
                else { o.hit = true; o.knockDir = G.px >= lanePos(o) ? -1 : 1; sfx('knock'); G.shake = 5; }
                continue;
            }
            if (G.shield) {
                G.shield = false;
                G.graceT = CONFIG.stumbleGraceSec;
                if (o.kind !== 'roof') o.hit = true;
                else G.y = CONFIG.roofH;
                popup(t('nmBlocked'), '#85ffef', true);
                return;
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
            const scoop = has('scoop') && G.slideT >= 0 && s.y <= 0.9;
            const magnet = (G.dash > 0 || scoop) && s.kind !== 'boba' && rel < (G.dash > 0 ? 7 : 2) && rel > -0.5 && Math.abs(G.px - s.lane) < CONFIG.magnetLanes;
            if (!magnet) {
                if (Math.abs(rel) > 0.6) continue;
                if (Math.abs(G.px - s.lane) > 0.45) continue;
                if (s.y < feet - 0.3 || s.y > head + 0.3) continue;
            }
            s.got = true;
            if (s.kind === 'boba') { startDash(); continue; }
            G.snacksEaten++;
            if (s.gold) {
                G.vouchers += goldValue();
                if (s.roof && !magnet && groundAt(G.px) >= CONFIG.roofH) progress(1);
                if (has('rush') && !G.dash && ++G.charge >= 5) { G.charge = 0; startDash(2); }
            }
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

    function startDash(duration = CONFIG.dashSec) {
        G.dash = G.dashDuration = duration;
        G.chase = 0;
        sfx('dash');
        popup(duration === CONFIG.dashSec ? t('nmDash') : t('nmSkill', 'rush'), '#ffd36b', true);
    }
    function endDash() {
        G.dash = 0;
        G.graceT = CONFIG.dashGraceSec;
        // Clear the road just ahead, so you get a moment to settle back to normal speed.
        const clearTo = G.dist + speedAt(G.t) * CONFIG.dashGraceSec * 1.4;
        G.obstacles = G.obstacles.filter(o => o.kind === 'roof' || o.z > clearTo || o.z + o.len < G.dist);
    }

    function setText(node, value) {
        if (node.textContent !== value) node.textContent = value;
    }
    function updateHud(force = false) {
        if (!force && tick % 6) return;
        setText(dom.score, AC.format.score(score()));
        setText(dom.snacks, '×' + G.heat.toFixed(1));
        dom.snacks.style.color = G.heat >= 3 ? '#ff8a3d' : G.heat >= 2 ? '#ffd36b' : '';
        const zone = district();
        setText(dom.route, t('nmZone', zone) + ' · ' + t('nmTask', zone) + ' ' + G.progress + '/' + goals[zone]);
        setText(dom.vouchers, t('nmVoucher', G.vouchers));
        setText(dom.build, G.build.map(key => t('nmSkill', key) +
            (key === 'rush' ? ' ' + G.charge + '/5' : key === 'guard' && G.shield ? ' ✓' : '')).join(' · '));
    }

    // =================================================================
    // Render
    // =================================================================

    const art = window.createMarketArt(hash);
    let depth = 1;
    let painted = -1;
    let tick = 0;
    const mobile = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    function paintFrame() {
        // Keep input, jump arcs and collisions at 60 Hz, even on a 30 fps display budget.
        if (shell.state === 'playing' && painted >= 0 && tick - painted < (mobile ? 2 : 1)) return;
        render();
    }
    function render() {
        painted = tick;
        const zone = district();
        depth = 1 - 0.27 * clamp((G.speed - CONFIG.speedStart) / (CONFIG.speedMax - CONFIG.speedStart), 0, 1);
        const idle = shell.state === 'idle';
        ctx.save();
        if (G.shake > 0) ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
        ctx.drawImage(art.sky(zone), -20 - camX() * 9, -10);
        drawRoad(zone);
        drawStalls(zone);
        if (idle) {
            ctx.fillStyle = '#140e2f66';
            ctx.beginPath(); ctx.ellipse(300, 664, 140, 21, 0, 0, 2 * Math.PI); ctx.fill();
            ctx.drawImage(art.cat('hello'), 98, 243, 404, 462);
        } else {
            drawObjects();
            drawSpeedLines();
        }
        ctx.restore();
        if (!idle) drawMeters();
        if (G.flash > 0) {
            ctx.fillStyle = `rgba(255,80,60,${G.flash * 0.35})`;
            ctx.fillRect(0, 0, W, H);
        }
    }

    function quad(a, b, c, d, fill) {
        if (!a || !b || !c || !d) return;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
        ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    }

    function strip(x, w, z, end, color) {
        quad(project(x, 0, z), project(x + w, 0, z), project(x + w, 0, end), project(x, 0, end), color);
    }
    function drawRoad(zone) {
        const near = -3, far = 130;
        const g = ctx.createLinearGradient(0, CONFIG.horizonY, 0, H);
        g.addColorStop(0, ['#ffa086', '#6bbbc2', '#ff9067'][zone]);
        g.addColorStop(0.22, ['#66547f', '#38587d', '#804766'][zone]);
        g.addColorStop(0.62, '#393459'); g.addColorStop(1, '#242144');
        ctx.fillStyle = g;
        ctx.fillRect(-14, CONFIG.horizonY, W + 28, H);
        for (const dir of [-1, 1]) {
            strip(dir * 2, dir * 2, near, far, '#291e42');
            strip(dir * 1.95, dir * 0.08, near, far, '#ff9b66');
            strip(dir * 1.82, dir * 0.03, near, far, '#ffdf99');
            strip(dir * 0.64, dir * 0.022, near, far, '#d1c1ff40');
            for (let i = 0; i < 4; i++) {
                const color = (dir === 1 || zone === 1) ? '#6affff' : '#ff8475';
                strip(dir * (1.23 + i * .17), dir * .17, near, far, color + ['09','12','1e','27'][i]);
            }
        }
        for (let i = Math.floor((G.dist + near) / 2); i * 2 < G.dist + 36; i++) {
            const z = i * 2 - G.dist;
            if (z < near) continue;
            strip(-1.95, 3.9, z, z + 0.022, '#20193766');
            for (const dir of [-1, 1]) {
                strip(dir * .635, dir * .03, z, z + .46, '#ffe4b588');
                strip(dir * (1.25 + hash(i, dir) * .42), dir * .25, z + .44, z + .5, '#fff8cf40');
                strip(dir * 2.03, dir * .14, z, z + 1, '#ffcf83');
            }
        }
    }

    function drawStalls(zone) {
        // Limit the vanishing point to eight pairs. The back wall bridges the
        // space between shop fronts without hundreds of tiny signs and bulbs.
        const spacing = 5.4;
        const first = Math.floor(G.dist / spacing);
        for (const side of [-1, 1]) {
            const edge = side * CONFIG.roadHalf;
            quad(project(edge, 0, -3), project(edge, 0, 49), project(edge, 3.6, 49),
                project(edge, 3.6, -3), '#472649');
            for (let i = first + 8; i >= first; i--) {
                const z = i * spacing - G.dist;
                if (z < -2.6) break;
                const p = project(edge, 0, z);
                if (p.x < -30 || p.x > W + 30) continue;
                const id = (i * 5 + side + 7 + zone * 2) % 6;
                const w = p.s * 2.55, h = p.s * 4.82;
                ctx.globalAlpha = clamp((46 - z) / 20, 0, 1);
                ctx.drawImage(art.shop(id, side), p.x - w * (side < 0 ? .94 : .06), p.y - h, w, h);
            }
        }
        ctx.globalAlpha = 1;
    }

    function drawObjects() {
        const items = [];
        for (const o of G.obstacles) {
            const rel = o.z - G.dist;
            if (rel > CONFIG.drawFar || rel + o.len < -CONFIG.camBack + 1) continue;
            items.push({ z: o.kind === 'roof' ? rel + o.len : rel, o, rel });
        }
        for (const s of G.snacks) {
            const rel = s.z - G.dist;
            if (!s.got && rel <= CONFIG.drawFar && rel > -1) items.push({ z: rel, s });
        }
        items.push({ z: 0.01 });
        items.sort((a, b) => b.z - a.z);
        for (const it of items) {
            if (it.o) drawObstacle(it.o, it.rel);
            else if (it.s) drawSnack(it.s, it.z);
            else drawRunner();
        }
        drawChaser();
        drawPopups();
    }

    function shadow(x, z, w, y) {
        const p = project(x, y || 0, z);
        if (!p) return;
        ctx.fillStyle = '#160e32a8';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, w * p.s, w * 0.28 * p.s, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    function drawObstacle(o, rel) {
        let x = lanePos(o) * CONFIG.laneX;
        if (o.kind === 'roof') {
            ctx.globalAlpha = fogAlpha(rel);
            drawRoof(o, x, rel);
            ctx.globalAlpha = 1;
            return;
        }
        if (rel < -2.4) return;
        let alpha = fogAlpha(rel) * clamp(1 + rel / 2.4, 0, 1);
        if (o.hit && o.knockT) {
            x += (o.knockDir || 1) * o.knockT * 5;
            alpha *= clamp(1 - o.knockT / 0.5, 0, 1);
        }
        if (alpha <= 0) return;
        ctx.globalAlpha = alpha;
        const kind = o.kind === 'shifter' ? 'cart' : o.kind;
        const p = project(x, o.base || 0, rel);
        if (kind !== 'sign') shadow(x, rel, .52);
        const scale = p.s / (KINDS[kind].need === 'jump' ? 145 : 116);
        ctx.drawImage(art.obstacle(kind), p.x - 80 * scale, p.y - 250 * scale, 160 * scale, 256 * scale);
        if (o.kind === 'shifter' && rel > CONFIG.shiftNear) drawShiftArrow(o, x, rel);
        ctx.globalAlpha = 1;
    }

    function drawSnack(sn, rel) {
        const p = project(sn.lane * CONFIG.laneX, sn.y + Math.sin(G.t * 4 + sn.z) * 0.05, rel);
        const size = p.s * (sn.kind === 'boba' ? 1.25 : sn.gold ? .87 : .7);
        ctx.globalAlpha = fogAlpha(rel);
        ctx.drawImage(art.food(sn.kind, !!sn.gold), p.x - size / 2, p.y - size / 2, size, size);
        ctx.globalAlpha = 1;
    }

    function drawRunner() {
        const x = G.px * CONFIG.laneX;
        const gnd = groundAt(G.px);
        shadow(x, 0, 0.44 * (1 - (G.y - gnd) / 5), gnd);
        const p = project(x, G.y, 0);
        ctx.save(); ctx.translate(p.x, p.y);
        if (G.caught > 0) ctx.rotate(-0.5 * (1 - G.caught / CONFIG.crashSec));
        if (G.graceT > 0 && Math.floor(G.t * 12) % 2) ctx.globalAlpha = 0.6;
        if (G.slowT > 0) ctx.rotate(Math.sin(G.slowT * 40) * 0.08);
        ctx.rotate(clamp((G.lane - G.px) * 0.29, -0.24, 0.24));
        const frame = G.slideT >= 0 ? 'slide' : G.y > gnd + 0.03 ? 'air' : Math.round(G.runPhase * 6 / Math.PI) % 12;
        const k = p.s / (frame === 'air' ? 156 : 137);
        ctx.scale(k, k);
        if (G.shield || G.dash > 0) {
            ctx.strokeStyle = G.dash > 0 ? '#ffe377' : '#7affec';
            ctx.lineWidth = 4;
            ctx.beginPath(); ctx.ellipse(0, -112, 99, 123, 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.drawImage(art.cat(frame), -112, -228);
        ctx.restore();
    }

    function drawChaser() {
        if (!G.chase || (G.caught && G.deathReason !== 'caught')) return;
        const f = G.chase / CONFIG.chaseSec;
        const p = project(G.px * CONFIG.laneX + (G.px > 0.2 ? -.8 : .8), 0, -2.8 + f);
        const k = p.s / 134;
        ctx.save();
        ctx.globalAlpha = Math.min(1, G.chase);
        ctx.translate(p.x, p.y - 8 * Math.sin(G.runPhase * 2));
        ctx.rotate(Math.sin(G.runPhase) * 0.09);
        ctx.drawImage(art.obstacle('chef'), -80 * k, -250 * k, 160 * k, 256 * k);
        ctx.restore();
    }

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
        quad(project(l, h, z0), project(r, h, z0), project(r, h, z1), project(l, h, z1), '#328890');
        const step = 2;
        for (let z = Math.ceil((G.dist + z0) / step) * step - G.dist; z < z1; z += step) {
            quad(project(l, h + 0.001, z), project(r, h + 0.001, z), project(r, h + 0.001, z + 0.25), project(l, h + 0.001, z + 0.25), '#60cbbb');
        }
        for (const edge of [l, r - 0.045]) {
            quad(project(edge, h, z0), project(edge + .045, h, z0),
                project(edge + .045, h, z1), project(edge, h, z1), '#a0fff5');
        }
        if (o.gap && z1 > 0) {
            // Mark the takeoff edge before it disappears behind the runner.
            const p = project(x, h + .45, z1);
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.scale(p.s, p.s);
            ctx.lineJoin = 'round';
            ctx.beginPath();
            for (const y of [-.2, .08]) {
                ctx.moveTo(-.38, y); ctx.lineTo(0, y - .24); ctx.lineTo(.38, y);
            }
            ctx.lineWidth = .21; ctx.strokeStyle = '#5c2743'; ctx.stroke();
            ctx.lineWidth = .12; ctx.strokeStyle = '#fff083'; ctx.stroke();
            ctx.restore();
        }
        // Front face and ramp.
        if (rel > -CONFIG.camBack + 1) {
            quad(project(l, 0.15, rel), project(r, 0.15, rel), project(r, h, rel), project(l, h, rel), '#a8392a');
            const wl = project(x - 0.35, 0.2, rel), wr = project(x + 0.35, 0.2, rel);
            if (wl && wr) { ctx.fillStyle = '#ffe38a'; for (const q of [wl, wr]) { ctx.beginPath(); ctx.arc(q.x, q.y - 0.35 * q.s, 0.09 * q.s, 0, Math.PI * 2); ctx.fill(); } }
            if (!o.ramp) return;
            const rz = Math.max(rel - CONFIG.rampLen, -CONFIG.camBack + 1);
            const rh = h * (1 - (rel - rz) / CONFIG.rampLen);
            const rw = w * 0.85;
            quad(project(x - rw / 2, rh, rz), project(x + rw / 2, rh, rz), project(x + rw / 2, h, rel), project(x - rw / 2, h, rel), '#f69c40');
            for (let j = 1; j < 6; j++) {
                const zz = lerp(rel - CONFIG.rampLen, rel, j / 6);
                if (zz < rz) continue;
                const yy = h * j / 6;
                quad(project(x - rw / 2, yy, zz), project(x + rw / 2, yy, zz), project(x + rw / 2, yy + 0.02, zz + 0.12), project(x - rw / 2, yy + 0.02, zz + 0.12), '#ffeb82');
            }
        }
    }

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
        const k = G.dash > 0 ? 1 : clamp((G.speed - 21) / 16, 0, 0.5);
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
            const x = p.numeric ? 67 : W / 2;
            const y = (p.numeric ? 795 : 153) - 42 * f;
            ctx.globalAlpha = 1 - f * f;
            ctx.font = `800 ${p.big ? 40 : 32}px ${font()}`;
            ctx.lineWidth = 6;
            ctx.strokeStyle = '#231436';
            ctx.strokeText(p.text, x, y, W - 40);
            ctx.fillStyle = p.color;
            ctx.fillText(p.text, x, y, W - 40);
        }
        ctx.globalAlpha = 1;
    }

    function drawMeters() {
        if (G.gate !== null && G.gate - G.dist < G.speed * 3) {
            ctx.font = '800 28px ' + font();
            ctx.textAlign = 'center';
            ctx.lineWidth = 6;
            ctx.strokeStyle = '#201633';
            ctx.fillStyle = '#a4ffed';
            const label = t('nmSoon', district() === 2);
            ctx.strokeText(label, W / 2, 205);
            ctx.fillText(label, W / 2, 205);
        }
        if (G.chase > 0 && G.caught <= 0) {
            const k = 0.35 + 0.25 * Math.abs(Math.sin(G.t * 6));
            const g = ctx.createRadialGradient(W / 2, H * 0.55, H * 0.35, W / 2, H * 0.55, H * 0.75);
            g.addColorStop(0, 'rgba(255,40,40,0)'); g.addColorStop(1, `rgba(255,40,40,${k})`);
            ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
            bar(G.chase / CONFIG.chaseSec, '#ff5a4a', AC.i18n.t('nmChaseBar'));
        } else if (G.dash > 0) {
            bar(G.dash / G.dashDuration, '#ffd36b', G.dashDuration === CONFIG.dashSec ? t('nmDashBar') : t('nmSkill', 'rush'));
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

    // =================================================================
    // Overlay + lifecycle
    // =================================================================

    function overlayContent(state, result) {
        const overlay = document.getElementById('overlay');
        overlay.dataset.view = G.choices ? 'choice' : state;
        if (state === 'paused' && G.choices) {
            showChoices();
            const swap = G.build.length === 2 ? t('nmSwap', G.build[0]) : t('nmPick');
            return { badge: null, title: t('nmNext') + ' · ' + t('nmZone', district()),
                message: routeHint() + '<br>' + swap,
                hint: district() === 0 ? t('nmContinue', goldValue()) : '' };
        }
        if (state === 'paused') {
            return { message: [routeHint(), ...G.build.map(key => '<strong>' + t('nmSkill', key) + '</strong> · ' + t('nmEffect', key))].join('<br>') };
        }
        if (state === 'idle') {
            return { badge: 'fast-forward', title: AC.i18n.t('nmReady'), message: AC.i18n.t('nmIntro'),
                button: AC.i18n.t('play'), hint: AC.i18n.t('nmStartHintHtml') };
        }
        if (state === 'over') {
            const m = (result && result.meta) || {};
            const title = AC.i18n.t({ home: 'nmEscaped', caught: 'nmWhyCaught', cart: 'nmWhyCart', queue: 'nmWhyQueue', roof: 'nmWhyTruck' }[m.reason] || 'gameOver');
            let msg = AC.i18n.t('nmOverMsgHtml', AC.format.score(result ? result.score : 0), AC.format.score(m.m || 0),
                m.snacks || 0, m.lates || 0, (m.heat || 1).toFixed(1));
            msg += '<br>' + t('nmBank', m.bonus, m.vouchers);
            if (result && result.isNewBest) msg += ` <strong>${AC.i18n.t('newBest')}</strong>`;
            return { badge: result.win ? 'trophy' : 'skull', title, message: msg, button: AC.i18n.t('nmAgain'), hint: AC.i18n.t('nmOverHintHtml') };
        }
        return {};
    }

    function resetRun() {
        painted = -1;
        G.rng = makeRand(seedCounter++);
        Object.assign(G, {
            zone: 0, zoneStart: 0, gate: null, progress: 0, build: [], choices: null,
            vouchers: 0, shield: false, doubleUsed: false, charge: 0, dashDuration: CONFIG.dashSec,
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
        updateHud(true);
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
            render: paintFrame,
            reset: resetRun,
            overlayContent,
            canPause: () => !G.choices || shell.state === 'playing',
            canRestart: () => !G.choices,
        });

        AC.i18n.subscribe(() => updateHud(true));
        const pad = dom.pad;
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
