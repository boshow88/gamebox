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
        nmIntro: 'Dash through a crowded night market. Dodge the stalls, jump the parked scooters, slide under the hanging signs, and grab snacks on the way.',
        nmStartHintHtml: 'Swipe ← → to change lanes, ↑ to jump, ↓ to slide · keyboard: arrow keys',
        nmOverMsgHtml: (m, s, score) => `You ran <strong>${m}</strong> m and ate <strong>${s}</strong> snacks. Score <strong>${score}</strong>.`,
        nmOverHintHtml: 'Press <kbd>Space</kbd> or the button to run again.',
        nmAgain: 'Run again',
        nmHelp1Html: 'Run through the night market for as long as you can. <strong>Swipe left / right</strong> to change lanes, <strong>up</strong> to jump, <strong>down</strong> to slide.',
        nmHelp2Html: 'Jump over <strong>parked scooters</strong>, slide under <strong>hanging signs</strong>, and go around <strong>stalls</strong> and <strong>queues</strong>.',
        nmHelp3Html: 'Score is metres run plus 10 per <strong>snack</strong>. Keyboard: arrow keys or WASD · <kbd>P</kbd> pause · <kbd>M</kbd> mute.',
    });
    Object.assign(AC.i18n.STRINGS.zh, {
        nmName: '夜市快跑',
        nmSnacks: '小吃',
        nmReady: '夜市快跑',
        nmIntro: '在人擠人的夜市裡往前衝。閃過攤車、跳過路邊的機車、滑過低垂的招牌，順手把小吃吃掉。',
        nmStartHintHtml: '左右滑換線、上滑跳、下滑滑鏟 · 電腦用方向鍵',
        nmOverMsgHtml: (m, s, score) => `跑了 <strong>${m}</strong> 公尺，吃了 <strong>${s}</strong> 份小吃，得分 <strong>${score}</strong>。`,
        nmOverHintHtml: '按 <kbd>空白鍵</kbd> 或按鈕再跑一次。',
        nmAgain: '再跑一次',
        nmHelp1Html: '在夜市裡盡量跑遠。<strong>左右滑</strong>換線、<strong>上滑</strong>跳、<strong>下滑</strong>滑鏟。',
        nmHelp2Html: '<strong>跳過</strong>路邊的機車、<strong>滑過</strong>低垂的招牌，<strong>繞過</strong>攤車和排隊人潮。',
        nmHelp3Html: '分數 = 跑的公尺數 + 每份<strong>小吃</strong> 10 分。電腦：方向鍵或 WASD · <kbd>P</kbd> 暫停 · <kbd>M</kbd> 靜音。',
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
        laneX: 1.3,            // metres between lane centres
        roadHalf: 2.25,        // road edge (stalls start here)

        // Speed: v(t) = start + (max - start)·(1 - e^(-t/tau)) metres/sec
        speedStart: 13,
        speedMax: 28,
        speedTau: 85,
        rampSec: 130,          // pattern difficulty reaches 1 after this many seconds

        // Runner
        laneChangeSec: 0.13,   // time to move one lane
        jumpSec: 0.62,
        jumpPeak: 1.5,
        slideSec: 0.66,
        standH: 1.7,
        slideH: 0.8,
        bodyHalfW: 0.28,       // half-width of the runner across the road (m)
        bodyHalfLen: 0.3,
        bufferSec: 0.2,        // a jump/slide asked for this early is fired on landing
        bumpCooldown: 0.5,

        // Pacing
        warmupSec: 3.0,        // obstacle-free start of every run
        gapStart: 1.05,        // seconds between obstacle rows at the start…
        gapEnd: 0.62,          // …and at full difficulty
        gapJitter: 0.28,
        vertGapMin: 0.82,      // two rows that both need a jump/slide are at least this far apart (s)
        groupMin: 6, groupMax: 10,   // rows per challenge group
        restSec: 2.4,          // calm stretch between groups (snacks only)

        snackPoints: 10,
        crashSec: 0.55,        // crash animation before the game-over panel
    };

    // Obstacle kinds. w/len in metres, h = height of the part you collide with.
    // need: 'around' (change lane), 'jump', 'slide'.
    const KINDS = {
        cart:    { w: 1.15, len: 1.6, need: 'around' },
        queue:   { w: 1.05, len: 2.6, need: 'around' },
        scooter: { w: 0.8,  len: 1.5, h: 0.95, need: 'jump' },
        sign:    { w: 1.25, len: 0.3, bottom: 1.05, need: 'slide' },
    };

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
        t: 0,                  // seconds since the run started
        dist: 0,               // metres run
        speed: CONFIG.speedStart,
        lane: 0,               // target lane: -1, 0, 1
        px: 0,                 // current lateral position, in lanes (smooth)
        fromLane: 0,
        y: 0, vyT: 0,          // jump: vyT = time into the jump (or -1)
        jumpT: -1,
        slideT: -1,
        buffered: null,        // { action, until }
        bumpT: 0,
        stumble: 0,
        obstacles: [],
        snacks: [],
        popups: [],
        nextRowZ: 0,
        rowsLeft: 0,           // rows left in the current challenge group
        lastVertical: false,
        snacksEaten: 0,
        crashed: 0,            // >0 while the crash animation plays
        shake: 0,
        runPhase: 0,           // running animation phase
        flash: 0,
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
    function difficulty() { return clamp(G.t / CONFIG.rampSec, 0, 1); }
    function speedAt(t) {
        return CONFIG.speedStart + (CONFIG.speedMax - CONFIG.speedStart) * (1 - Math.exp(-t / CONFIG.speedTau));
    }
    function score() { return Math.floor(G.dist) + G.snacksEaten * CONFIG.snackPoints; }

    // Camera follows the runner's lane a little, so the road gently swings.
    function camX() { return G.px * CONFIG.laneX * 0.45; }

    // Project a world point (x, y, z relative to the runner) to the screen.
    // Returns null if behind the camera.
    function project(x, y, z) {
        const dz = z + CONFIG.camBack;
        if (dz <= 0.3) return null;
        const s = CONFIG.focal / dz;
        return { x: W / 2 + (x - camX()) * s, y: CONFIG.horizonY + (CONFIG.camHeight - y) * s, s };
    }
    function fogAlpha(z) { return clamp(1 - (z - CONFIG.drawFar * 0.62) / (CONFIG.drawFar * 0.38), 0, 1); }

    // =================================================================
    // Course generation
    // =================================================================

    function addObstacle(kind, lane, z) {
        G.obstacles.push({ kind, lane, z, variant: G.rng.int(0, 1000), hit: false });
    }
    function addSnackLine(lane, z0, count, spacing, yFn) {
        for (let i = 0; i < count; i++) {
            const z = z0 + i * spacing;
            G.snacks.push({ lane, z, y: yFn ? yFn(i, count) : 0.75, kind: SNACKS[G.rng.int(0, SNACKS.length - 1)], got: false });
        }
    }

    // Pick a row pattern. Returns [kindForLane-1, kindForLane0, kindForLane1] with null = open.
    function pickPattern(d) {
        const r = G.rng.float();
        const lanes = [null, null, null];
        const L = () => G.rng.int(0, 2);
        const block = () => (G.rng.float() < 0.65 ? 'cart' : 'queue');
        if (d < 0.15 || r < 0.30 - d * 0.15) {
            // one obstacle of any kind in one lane
            const k = G.rng.one(['cart', 'cart', 'queue', 'scooter', 'sign']);
            lanes[L()] = k;
        } else if (r < 0.55) {
            // two blockers: one open lane
            const open = L();
            for (let i = 0; i < 3; i++) if (i !== open) lanes[i] = block();
        } else if (r < 0.68) {
            // whole row of scooters or signs: must jump / slide
            const k = G.rng.float() < 0.5 ? 'scooter' : 'sign';
            lanes[0] = lanes[1] = lanes[2] = k;
        } else if (r < 0.84) {
            // two blockers, the open lane needs a jump or slide
            const open = L();
            for (let i = 0; i < 3; i++) lanes[i] = i === open ? (G.rng.float() < 0.5 ? 'scooter' : 'sign') : block();
        } else {
            // one of each: pick your way through
            const ks = G.rng.shuffle(['cart', 'scooter', 'sign']);
            for (let i = 0; i < 3; i++) lanes[i] = ks[i];
        }
        return lanes;
    }

    function fillCourse() {
        const ahead = G.dist + CONFIG.drawFar;
        while (G.nextRowZ < ahead) {
            const tAt = G.t + (G.nextRowZ - G.dist) / Math.max(1, G.speed);   // roughly when we'll reach it
            const v = speedAt(tAt);
            const d = clamp(tAt / CONFIG.rampSec, 0, 1);
            if (G.rowsLeft <= 0) {
                // Calm stretch: a line of snacks, then a new group starting with an easy row.
                const len = CONFIG.restSec * v;
                const lane = G.rng.int(-1, 1);
                addSnackLine(lane, G.nextRowZ + v * 0.4, Math.max(4, Math.floor(len / 3.2)), 3.2);
                G.nextRowZ += len;
                G.rowsLeft = G.rng.int(CONFIG.groupMin, CONFIG.groupMax);
                G.firstOfGroup = true;
                G.lastVertical = false;
                continue;
            }
            let lanes = G.firstOfGroup ? [null, null, null] : pickPattern(d);
            if (G.firstOfGroup) lanes[G.rng.int(0, 2)] = 'cart';   // re-ease after a rest: one simple blocker
            G.firstOfGroup = false;
            // Every lane filled = the runner is forced to jump or slide somewhere.
            const vertical = lanes.every(k => k);
            const z = G.nextRowZ;
            for (let i = 0; i < 3; i++) if (lanes[i]) addObstacle(lanes[i], i - 1, z);

            // Snacks: a short line in an open lane before the row, or an arc over a scooter.
            const openLanes = [0, 1, 2].filter(i => !lanes[i]);
            if (openLanes.length && G.rng.float() < 0.55) {
                addSnackLine(G.rng.one(openLanes) - 1, z - v * 0.5, 3, 2.6);
            } else {
                const sc = [0, 1, 2].filter(i => lanes[i] === 'scooter');
                if (sc.length && G.rng.float() < 0.6) {
                    const lane = G.rng.one(sc) - 1;
                    addSnackLine(lane, z - 1.6, 3, 1.6, (i) => [1.5, 2.1, 1.5][i]);
                }
            }

            G.rowsLeft--;
            let gap = lerp(CONFIG.gapStart, CONFIG.gapEnd, d) + G.rng.float() * CONFIG.gapJitter;
            const longest = Math.max(...lanes.map(k => (k ? KINDS[k].len : 0)));
            G.nextRowZ += longest;
            G.lastVertical = vertical;
            // Peek: if the next row also needs a vertical move we keep enough room to land first.
            if (vertical) gap = Math.max(gap, CONFIG.vertGapMin);
            G.nextRowZ += gap * v;
        }
        // Drop what is behind us.
        G.obstacles = G.obstacles.filter(o => o.z + KINDS[o.kind].len > G.dist - CONFIG.camBack);
        G.snacks = G.snacks.filter(s => s.z > G.dist - CONFIG.camBack && !s.gone);
    }

    // =================================================================
    // Input
    // =================================================================

    function act(action) {
        if (!shell || shell.state !== 'playing' || G.crashed) return;
        AC.audio.unlock();
        if (action === 'left' || action === 'right') {
            const next = clamp(G.lane + (action === 'left' ? -1 : 1), -1, 1);
            if (next !== G.lane) {
                G.fromLane = G.lane;
                G.lane = next;
                sfx('swish');
            }
            return;
        }
        const airborne = G.jumpT >= 0;
        if (action === 'up') {
            if (airborne) { bufferAction('up'); return; }
            G.slideT = -1;
            startJump();
        } else if (action === 'down') {
            if (airborne) {
                // Fast-fall, then slide on landing.
                G.jumpT = Math.max(G.jumpT, CONFIG.jumpSec * 0.75);
                bufferAction('down');
                return;
            }
            startSlide();
        }
    }
    function bufferAction(a) { G.buffered = { action: a, until: G.t + CONFIG.bufferSec + 0.2 }; }
    function startJump() { G.jumpT = 0; sfx('jump'); }
    function startSlide() { G.slideT = 0; sfx('slide'); }

    // Swipe: fire as soon as the finger has travelled far enough; keep going to chain.
    let swipe = null;
    function onPointerDown(e) {
        if (e.target.closest('button, a')) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, fired: false };
        if (e.cancelable && e.pointerType !== 'mouse') e.preventDefault();
    }
    function onPointerMove(e) {
        if (!swipe || e.pointerId !== swipe.id) return;
        const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
        const th = 22;
        if (Math.abs(dx) < th && Math.abs(dy) < th) return;
        if (Math.abs(dx) > Math.abs(dy)) act(dx < 0 ? 'left' : 'right');
        else act(dy < 0 ? 'up' : 'down');
        swipe.x = e.clientX; swipe.y = e.clientY; swipe.fired = true;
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

    function sfx(name) {
        const A = AC.audio;
        if (A.isMuted()) return;
        switch (name) {
            case 'swish': A.noise(0.08, { volume: 0.05, filter: { type: 'bandpass', freq: 1800, to: 900 } }); break;
            case 'jump': A.tone(330, 0.14, { type: 'triangle', volume: 0.1, slideTo: 660 }); break;
            case 'slide': A.noise(0.18, { volume: 0.06, filter: { type: 'lowpass', freq: 900, to: 300 } }); break;
            case 'snack': A.tone(880 + Math.floor(Math.random() * 5) * 110, 0.07, { type: 'square', volume: 0.07 }); break;
            case 'bump': A.tone(160, 0.12, { type: 'sawtooth', volume: 0.1, slideTo: 90 }); break;
            case 'crash': A.noise(0.35, { volume: 0.16, filter: { type: 'lowpass', freq: 1200, to: 120 } });
                A.tone(200, 0.3, { type: 'sawtooth', volume: 0.1, slideTo: 50 }); break;
        }
    }

    // =================================================================
    // Update
    // =================================================================

    function runnerHeightRange() {
        // [feet, head] in metres.
        const feet = G.y;
        const h = G.slideT >= 0 ? CONFIG.slideH : CONFIG.standH;
        return [feet, feet + h];
    }

    function update(dt) {
        if (G.crashed > 0) {
            G.crashed -= dt;
            G.shake = Math.max(0, G.shake - dt * 30);
            G.flash = Math.max(0, G.flash - dt * 2);
            if (G.crashed <= 0) shell.gameOver({ score: score(), meta: { m: Math.floor(G.dist), snacks: G.snacksEaten } });
            return;
        }
        G.t += dt;
        G.speed = speedAt(G.t);
        G.dist += G.speed * dt;
        G.runPhase += dt * (6 + G.speed * 0.32);
        G.shake = Math.max(0, G.shake - dt * 30);
        G.flash = Math.max(0, G.flash - dt * 2);
        G.bumpT = Math.max(0, G.bumpT - dt);
        G.stumble = Math.max(0, G.stumble - dt);

        // Lateral move toward the target lane.
        const step = dt / CONFIG.laneChangeSec;
        if (G.px < G.lane) G.px = Math.min(G.lane, G.px + step);
        else if (G.px > G.lane) G.px = Math.max(G.lane, G.px - step);

        // Jump arc.
        if (G.jumpT >= 0) {
            G.jumpT += dt;
            const f = G.jumpT / CONFIG.jumpSec;
            if (f >= 1) {
                G.jumpT = -1; G.y = 0;
                if (G.buffered && G.t <= G.buffered.until) {
                    const a = G.buffered.action; G.buffered = null;
                    if (a === 'up') startJump(); else startSlide();
                }
            } else G.y = 4 * CONFIG.jumpPeak * f * (1 - f);
        }
        if (G.slideT >= 0) {
            G.slideT += dt;
            if (G.slideT >= CONFIG.slideSec) G.slideT = -1;
        }

        fillCourse();
        collide();
        updateHud();
        for (const p of G.popups) p.t += dt;
        G.popups = G.popups.filter(p => p.t < 0.5);
    }

    function collide() {
        const [feet, head] = runnerHeightRange();
        const half = CONFIG.bodyHalfW / CONFIG.laneX;   // body half-width in lane units
        for (const o of G.obstacles) {
            if (o.hit) continue;
            const k = KINDS[o.kind];
            const rel = o.z - G.dist;
            if (rel > CONFIG.bodyHalfLen || rel + k.len < -CONFIG.bodyHalfLen) continue;
            const ow = (k.w / 2) / CONFIG.laneX;
            if (Math.abs(G.px - o.lane) >= half + ow) continue;
            // Vertical clearance
            if (o.kind === 'scooter' && feet >= k.h) continue;
            if (o.kind === 'sign' && head <= k.bottom) continue;
            // Side bump: we were mid lane-change and the obstacle is in the lane we're
            // moving into: bounce back to where we came from instead of ending the run.
            const movingIn = G.lane === o.lane && G.fromLane !== o.lane && Math.abs(G.px - o.lane) > 0.25;
            if (movingIn && G.bumpT <= 0) {
                G.lane = G.fromLane;
                G.bumpT = CONFIG.bumpCooldown;
                G.stumble = 0.35;
                G.shake = 8;
                sfx('bump');
                continue;
            }
            if (movingIn && G.bumpT > 0) continue;
            o.hit = true;
            crash();
            return;
        }
        for (const s of G.snacks) {
            if (s.got) continue;
            const rel = s.z - G.dist;
            if (Math.abs(rel) > 0.6) continue;
            if (Math.abs(G.px - s.lane) > 0.45) continue;
            if (s.y < feet - 0.3 || s.y > head + 0.3) continue;
            s.got = true; s.gone = true;
            G.snacksEaten++;
            G.popups.push({ lane: s.lane, y: s.y, t: 0 });
            sfx('snack');
        }
    }

    function crash() {
        G.crashed = CONFIG.crashSec;
        G.shake = 18;
        G.flash = 1;
        sfx('crash');
        if (navigator.vibrate) try { navigator.vibrate(60); } catch (e) { /* ignore */ }
    }

    function updateHud() {
        if (dom.score) dom.score.textContent = AC.format.score(score());
        if (dom.snacks) dom.snacks.textContent = String(G.snacksEaten);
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
        ctx.restore();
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
            if (rel > CONFIG.drawFar || rel + KINDS[o.kind].len < -CONFIG.camBack + 1) continue;
            items.push({ z: rel, draw: () => drawObstacle(o, rel) });
        }
        for (const s of G.snacks) {
            const rel = s.z - G.dist;
            if (s.got || rel > CONFIG.drawFar || rel < -CONFIG.camBack + 1) continue;
            items.push({ z: rel, draw: () => drawSnack(s, rel) });
        }
        items.push({ z: 0.01, draw: drawRunner });
        items.sort((a, b) => b.z - a.z);
        for (const it of items) it.draw();
        for (const p of G.popups) {
            const q = project(p.lane * CONFIG.laneX + 0.45, 1.9 + p.t * 1.2, 0);
            if (!q) continue;
            ctx.globalAlpha = 1 - p.t / 0.5;
            ctx.fillStyle = '#ffe9a8';
            ctx.font = `800 ${0.22 * q.s}px ${font()}`;
            ctx.textAlign = 'center';
            ctx.fillText('+' + CONFIG.snackPoints, q.x, q.y);
            ctx.globalAlpha = 1;
        }
    }

    function shadow(x, z, w) {
        const p = project(x, 0, z);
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
        const x = o.lane * CONFIG.laneX;
        const z0 = Math.max(rel, -CONFIG.camBack + 1), z1 = rel + k.len;
        ctx.globalAlpha = fogAlpha(rel);
        if (o.kind === 'cart') {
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
            const half = k.w / 2;
            for (const dx of [-half, half]) {
                const a = project(x + dx, 0, z0), b = project(x + dx, 2.4, z0);
                if (a && b) { ctx.strokeStyle = '#8a8a8a'; ctx.lineWidth = Math.max(1, 0.06 * a.s); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
            }
            const a = project(x - half, 2.15, z0), b = project(x + half, 1.05, z0);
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

    const SKIN = ['#f1c7a0', '#d9a77c', '#b8835b', '#f5d6b8'];
    const SHIRTS = ['#3e6fd8', '#d84b3e', '#3ea867', '#e8b23a', '#8b5cd6', '#f0f0f0', '#e46aa1'];

    function drawPerson(x, z, seed, facingAway) {
        const p = project(x, 0, z);
        if (!p) return;
        const s = p.s;
        const hgt = 1.55 + hash(seed, 9) * 0.25;
        const shirt = SHIRTS[seed % SHIRTS.length];
        const skin = SKIN[seed % SKIN.length];
        const top = project(x, hgt, z);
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
        if (sn.kind === 'cutlet') {           // fried chicken cutlet in a paper bag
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
        shadow(x, z, 0.36 * (1 - G.y / 4));
        const p = project(x, G.y, z);
        if (!p) return;
        const s = p.s;
        const crashed = G.crashed > 0;
        ctx.save();
        ctx.translate(p.x, p.y);
        if (crashed) ctx.rotate(-0.35 * (1 - G.crashed / CONFIG.crashSec));
        if (G.stumble > 0) ctx.rotate(Math.sin(G.stumble * 40) * 0.08);
        // lean into lane changes
        ctx.rotate(clamp((G.lane - G.px) * 0.3, -0.25, 0.25));
        const sliding = G.slideT >= 0;
        const air = G.jumpT >= 0;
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
            const m = (result && result.meta && result.meta.m) || 0;
            const sn = (result && result.meta && result.meta.snacks) || 0;
            let msg = AC.i18n.t('nmOverMsgHtml', AC.format.score(m), sn, AC.format.score(result ? result.score : 0));
            if (result && result.isNewBest) msg += ` <strong>${AC.i18n.t('newBest')}</strong>`;
            return { badge: 'skull', title: AC.i18n.t('gameOver'), message: msg,
                button: AC.i18n.t('nmAgain'), hint: AC.i18n.t('nmOverHintHtml') };
        }
        return {};
    }

    function resetRun() {
        G.rng = makeRand(seedCounter++);
        G.t = 0; G.dist = 0; G.speed = CONFIG.speedStart;
        G.lane = 0; G.px = 0; G.fromLane = 0;
        G.y = 0; G.jumpT = -1; G.slideT = -1; G.buffered = null;
        G.bumpT = 0; G.stumble = 0;
        G.obstacles = []; G.snacks = []; G.popups = [];
        G.nextRowZ = CONFIG.warmupSec * CONFIG.speedStart;
        G.rowsLeft = G.rng.int(CONFIG.groupMin, CONFIG.groupMax);
        G.firstOfGroup = true;
        G.lastVertical = false;
        G.snacksEaten = 0;
        G.crashed = 0; G.shake = 0; G.flash = 0; G.runPhase = 0;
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
    window.NightMarketDebug = { G, CONFIG, act, update, render, resetRun, get shell() { return shell; } };

    AC.whenParsed(init);
})();
