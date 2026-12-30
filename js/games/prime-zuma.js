/* Prime Zuma — a prime-factorisation spin on Zuma (WIP).
 *
 * A turret spits PRIME balls into chains spiralling inward toward a death end. A shot prime p peels
 * one factor of p off every ball in a contiguous run divisible by p (run >= k); balls that hit 1 pop.
 * Gaps split a chain; facing ends that share a factor attract & crash (same prime → chains another peel).
 *
 * Fields are generalised to one OR MORE "lanes" (each lane = its own polyline path + chain) sharing a
 * single cannon — so a 'dual' field is a double spiral with two death ends. Shapes/levels/difficulty live
 * in prime-zuma-levels.js; how a shape becomes a track in prime-zuma/track.js; FEEL knobs in CFG. Modes: Levels (clear a finite chain) and Endless. */
(function () {
    'use strict';
    var AC = window.ArcadeCommon, DATA = window.PrimeZumaData, Track = window.PrimeZumaTrack;
    var t = AC.i18n.t;

    // ---------------- i18n ----------------
    var STRINGS = {
        en: {
            pzName: 'Prime Zuma', pzScore: 'Score', pzMode: 'Mode',
            pzLevelMode: 'Levels', pzEndless: 'Endless', pzEasy: 'Easy', pzNormal: 'Normal', pzHard: 'Hard',
            pzBalanced: 'Balanced', pzGnarly: 'Heavy', pzBlitz: 'Blitz', pzHardPrimes: 'Tricky',
            pzPickLevel: 'Pick a level', pzCleared: 'cleared', pzClear: 'Cleared!', pzFailed: 'Not cleared', pzWorld: function (w) { return 'World ' + ['one', 'two', 'three', 'four', 'five'][w - 1]; }, pzOk: 'OK', pzGameOver: 'Game Over', pzSpeed: 'Speed',
            pzHelp1Html: 'A turret fires <strong>prime</strong> balls; the chain spirals inward and you lose if it reaches the <strong>core</strong>.',
            pzHelp2Html: 'Fire a prime into a run of <strong>three or more</strong> balls all divisible by it — each is divided once, and any that reach <strong>1</strong> pop.',
            pzHelp3Html: '<strong>Levels</strong>: clear the chain to win. <strong>Endless</strong>: last as long as you can as it speeds up. <kbd>P</kbd> pause · <kbd>R</kbd> restart.',
        },
        zh: {
            pzName: '質數祖瑪', pzScore: '分數', pzMode: '模式',
            pzLevelMode: '一般', pzEndless: '無盡', pzEasy: '簡單', pzNormal: '普通', pzHard: '困難',
            pzBalanced: '均衡', pzGnarly: '繁瑣', pzBlitz: '高速', pzHardPrimes: '刁鑽',
            pzPickLevel: '選擇關卡', pzCleared: '已過關', pzClear: '過關！', pzFailed: '未過關', pzWorld: function (w) { return '第' + '一二三四五'[w - 1] + '世界'; }, pzOk: '確定', pzGameOver: '遊戲結束', pzSpeed: '速度',
            pzHelp1Html: '砲台發射<strong>質數</strong>球；球鏈向內盤旋，一旦抵達<strong>核心</strong>就算輸。',
            pzHelp2Html: '朝一段<strong>三顆以上</strong>、且都能被你發射的質數整除的連續球鏈開火——每顆各除以該質數一次，被除到 <strong>1</strong> 的球就消失。',
            pzHelp3Html: '<strong>一般</strong>：清空球鏈即過關。<strong>無盡</strong>：隨節奏加快盡量撐久。<kbd>P</kbd> 暫停 · <kbd>R</kbd> 重來。',
        },
    };
    Object.assign(AC.i18n.STRINGS.en, STRINGS.en);
    Object.assign(AC.i18n.STRINGS.zh, STRINGS.zh);

    // ---------------- config (FEEL knobs) ----------------
    var CFG = {
        D: Track.D, rBall: 12.5,
        vRetreat: 240, impulse: 240, impDecay: 7,
        retreatCap: 60,         // how far PAST the off-screen source a chain's FRONT may be knocked (px). A big combo flings the whole chain out onto the endless buffer track; the leading edge stops this little bit past the source (so it never flies too far) and the inward feed reels it back in. Room for the knockback comes mostly from the chain's own length, so impulse still scales the recoil; this is just the final "a little past the start" overshoot.
        comboImpulse: 0.50,     // crash-elimination recoil = impulse × (1 + (combo-1) × comboImpulse); longer chains kick the trailing queue back harder
        comboRetreat: 0.25,     // retreat/attraction speed = vRetreat × (1 + (combo-1) × comboRetreat); independent of comboImpulse so the two can ramp at different rates
        voidMin: 20,            // the "往回撞" (recoil) threshold (px). Attraction ALWAYS closes a shared-factor gap (回彈); it only CRASHES/recoils back (往回撞) if the gap it crossed was ≥ this. A removed ball leaves one full slot (D = 27 ≥ 20 → real void → recoil); a mere displacement (balls nudged a few px apart, nothing removed) stays below → just merges quietly. Keep < D so a real one-ball void still recoils.
        primeFloor: 8,          // scoring base per peeled ball = (p + primeFloor); a big floor flattens prime magnitude (human division of small primes is ~equally easy)
        comboScore: 0.25,       // score combo bonus: an elimination's total gain × (1 + (combo-1) × comboScore)
        k: 3,
        cannonFloor: 1.5,
        shotSpeed: 480,
        insertPush: 'front',
        startLen: 5,
        startBurst: 10,         // default # of balls fast-fed at the start (a field can override via startBurst)
        startBurstTime: 2,      // the start-burst pours its balls out over THIS many seconds (count ÷ time = balls/sec)
        startCountdown: 3,      // "get ready" countdown (seconds) before the player may shoot; the burst pours out during it
        smooth: 16,
        compositeColor: '#4b5a70',
    };
    var CW = Track.W, CH = Track.H, CX = CW / 2, CY = CH / 2, DPR = Math.min(window.devicePixelRatio || 1, 2);

    // ---------------- rng + number helpers ----------------
    var rngState = 1;
    function rng() { rngState = (rngState + 0x6D2B79F5) | 0; var x = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }
    function isPrime(v) { if (v < 2) return false; for (var i = 2; i * i <= v; i++) if (v % i === 0) return false; return true; }
    function gcd(a, b) { a = a < 0 ? -a : a; b = b < 0 ? -b : b; while (b) { var m = a % b; a = b; b = m; } return a; }
    function activePrimes() { return R.full.slice(0, R.activeN); }
    function pickCannonPrime() {   // weighted by the live factor DEMAND across ALL lanes; current-P primes get a floor, primes only PRESENT on the board (e.g. dropped by a mid-run P swap) are offered purely on demand so leftover balls stay clearable
        var dem = {}, keys = [], i, L, qi, j, m, d, p, total = 0;
        function bump(q, by) { if (dem[q] == null) { dem[q] = 0; keys.push(q); } dem[q] += by; }
        var floor = (R.isLevel && R.spawned >= R.quota) ? 0 : CFG.cannonFloor;   // once a level's feed is spent the board only shrinks → drop the floor so the cannon offers ONLY primes actually present (demand-only); any prime you still need is a factor of some leftover ball, so this can't strand you
        for (i = 0; i < R.activeN; i++) bump(R.full[i], floor);   // floor ONLY for in-P primes → dropped primes get 0 floor (demand-only)
        if (lanes) for (L = 0; L < lanes.length; L++) { var qs = lanes[L].qs; for (qi = 0; qi < qs.length; qi++) { var vals = qs[qi].vals; for (j = 0; j < vals.length; j++) { m = vals[j].v; for (d = 2; d * d <= m; d++) { while (m % d === 0) { bump(d, 1); m /= d; } } if (m > 1) bump(m, 1); } } }   // full factorisation → counts demand for ANY prime on the board, in or out of current P
        for (i = 0; i < keys.length; i++) total += dem[keys[i]];
        if (total <= 0) return R.full[R.activeN - 1];
        var r = rng() * total;
        for (i = 0; i < keys.length; i++) { p = keys[i]; if ((r -= dem[p]) <= 0) return p; }
        return keys[keys.length - 1];
    }
    function omegaCeilOf(x) { var f = Math.floor(x); return f + (x - f > 1e-9 ? 1 : 0); }   // highest integer Ω tier a (possibly fractional) Ω-cap should include, so the top tier can fade in — used by BOTH newGame (levels + endless seed) and updateProgression so they behave identically
    function rebuildCandidates() {
        var primes = activePrimes(), list = [];
        for (var n = 2; n <= R.cap; n++) { var m = n, omega = 0; for (var i = 0; i < primes.length; i++) { var p = primes[i]; while (m % p === 0) { m /= p; omega++; } } if (m === 1 && omega <= R.omegaCeil) list.push({ v: n, w: omega }); }
        R.candidates = list.length ? list : [{ v: 2, w: 1 }];
    }
    function spawnValue() {
        var list = R.candidates, bias = R.bias, sum = 0, i, wt, base = Math.floor(R.maxOmega), frac = R.maxOmega - base;
        if (!list || !list.length) return 2;
        for (i = 0; i < list.length; i++) { wt = Math.pow(bias, list[i].w); if (list[i].w > base) wt *= frac; sum += wt; }   // the Ω tier above the floored cap is weighted by the fractional part → fades in smoothly
        var r = rng() * sum;
        for (i = 0; i < list.length; i++) { wt = Math.pow(bias, list[i].w); if (list[i].w > base) wt *= frac; if ((r -= wt) <= 0) return list[i].v; }
        return list[list.length - 1].v;
    }
    function updateProgression() {   // ENDLESS only — walk the stage keyframes, interpolate cap/feed/bias/mult/Ω between them (Ω's top tier fades in by its fractional part); the prime set steps at each stage
        var st = R.e.stages, T = frame / 60, i = 0;
        while (i < st.length - 1 && T >= st[i + 1].t) i++;
        var a = st[i], b = st[i + 1] || a, span = (b.t - a.t) || 1, u = (b === a) ? 0 : Math.max(0, Math.min(1, (T - a.t) / span));
        var cap = Math.round(a.cap + (b.cap - a.cap) * u);
        R.bias = a.bias + (b.bias - a.bias) * u;
        R.feed = a.feed + (b.feed - a.feed) * u;
        R.mult = (a.mult != null ? a.mult : 1) + ((b.mult != null ? b.mult : 1) - (a.mult != null ? a.mult : 1)) * u;   // score multiplier for balls spawning right now (banked per-ball at spawn)
        R.maxOmega = a.omega + (b.omega - a.omega) * u;   // smooth (float) Ω cap; the top tier fades in by its fractional part (see spawnValue)
        var oc = omegaCeilOf(R.maxOmega);   // highest Ω tier the pool should contain (the fading-in one)
        if (a.primes !== R.full || cap !== R.cap || oc !== R.omegaCeil) { R.full = a.primes; R.activeN = a.primes.length; R.cap = cap; R.omegaCeil = oc; rebuildCandidates(); }   // rebuild only when the INTEGER tier changes, not every frame
    }

    // ---------------- state ----------------
    // lanes: [{ path:{pts,arc,len}, qs:[ {vals:[ball..], head, imp} ... ] }]  — each lane is an independent chain.
    var canvas, stage, ctx, shell, lanes, shots, cannon, score, over, fx, frame, combo, lastElimFrame, R, CAN = { x: CX, y: CY };
    var mode = 'level', sel = { world: 1, fieldIdx: 0 }, endlessSel = { diff: 'balanced', fieldIdx: 0 }, pending = null, lastResult = null, paused = false, countdown = 0, resultView = false, gameOverAt = 0,
        live = false;   // from the start of a run until its score is kept
    var speed = 1;   // fast-forward multiplier (1/2/3/4): how many physics ticks run per rendered frame — "time flows faster", stays stable via sub-stepping
    function makeBall(v, x, y) { return { v: v, rx: x, ry: y, pop: 0, mult: (R && R.mult != null) ? R.mult : 1 }; }   // bank the current score multiplier at spawn time (surviving deeper = higher mult)

    function $(id) { return document.getElementById(id); }
    function backEndS(q) { return q.head + (q.vals.length - 1) * CFG.D; }
    function gapBetween(f, b) { return b.head - backEndS(f) - CFG.D; }

    function newGame() {
        rngState = (Date.now() >>> 0) || 1;
        var p = pending || { kind: 'level', world: 1, fieldIdx: 0 }, field;
        if (p.kind === 'level') {
            var lv = DATA.level(p.world, p.fieldIdx); field = lv.field;
            R = { isLevel: true, field: field, full: lv.primes, activeN: lv.primes.length, cap: lv.cap, maxOmega: lv.maxOmega, omegaCeil: omegaCeilOf(lv.maxOmega), bias: lv.bias, feed: lv.feed, quota: lv.quota, spawned: 0, candidates: [], mult: 1 };
        } else {
            var style = DATA.ENDLESS[p.diff] || DATA.ENDLESS[Object.keys(DATA.ENDLESS)[0]];
            var stages = style.build ? style.build() : style.stages, s0 = stages[0]; field = DATA.FIELDS[p.fieldIdx] || DATA.FIELDS[0];   // build() lets a style randomise its stages once per run
            R = { isLevel: false, field: field, e: { stages: stages }, full: s0.primes, activeN: s0.primes.length, cap: s0.cap, maxOmega: s0.omega, omegaCeil: omegaCeilOf(s0.omega), bias: s0.bias, feed: s0.feed, quota: Infinity, spawned: 0, candidates: [], mult: (s0.mult != null ? s0.mult : 1) };
        }
        R.burst = field.startBurst != null ? field.startBurst : CFG.startBurst;   // fast-feed this many balls (TOTAL) at the start so there's instantly something to shoot
        countdown = CFG.startCountdown;
        speed = 1; syncFF();   // every run starts at normal speed; the player opts into fast-forward each time
        var fb = Track.build(field); CAN = fb.cannon;
        frame = 0; combo = 0; lastElimFrame = -999;
        rebuildCandidates();
        shots = []; fx = []; score = 0; over = false;
        var nLanes = fb.paths.length, seedPer = Math.min(CFG.startLen, R.isLevel ? Math.max(1, Math.floor(R.quota / nLanes)) : CFG.startLen);
        R.burstV = R.burst > 0 ? (R.burst / CFG.startBurstTime / nLanes) * CFG.D : 0;   // per-lane creep speed; divided by lane count so the TOTAL burst still pours over startBurstTime regardless of how many lanes
        lanes = [];
        for (var L = 0; L < nLanes; L++) {
            var path = fb.paths[L], head = path.len - seedPer * CFG.D, vals = [];
            for (var i = 0; i < seedPer; i++) { var pos = Track.at(path, head + i * CFG.D); vals.push(makeBall(spawnValue(), pos.x, pos.y)); }
            lanes.push({ path: path, qs: seedPer ? [{ vals: vals, head: head, imp: 0 }] : [] });
        }
        R.spawned = seedPer * nLanes;
        cannon = { aim: -Math.PI / 2, cur: pickCannonPrime(), next: pickCannonPrime() };
        syncHud();
    }

    // ---------------- particles ----------------
    function burst(x, y, h) {
        fx.push({ x: x, y: y, r0: CFG.rBall * 0.5, r1: CFG.rBall * 2.6, life: 0, max: 0.34, h: h, ring: true });
        for (var i = 0; i < 7; i++) { var a = (i / 7) * Math.PI * 2 + rng() * 0.7, sp = 70 + rng() * 110; fx.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.4 + rng() * 0.25, h: h }); }
    }
    // A brief "+N" that floats up from where a run cleared, then fades — small & short so it barely blocks the view.
    // Coloured like the cleared prime's ball: fill = ball body colour, outline = that ball's digit colour.
    function floatText(txt, x, y, cmb, fill, outline) { fx.push({ text: txt, x: x, y: y, vy: -54, life: 0, max: 0.6, combo: cmb || 1, fill: fill || '#fde68a', outline: outline || 'rgba(0,0,0,0.65)' }); }
    function updateFx(dt) {
        for (var i = fx.length - 1; i >= 0; i--) { var f = fx[i]; f.life += dt; if (f.text) { f.y += (f.vy || 0) * dt; } else if (!f.ring) { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.88; f.vy *= 0.88; } if (f.life >= f.max) fx.splice(i, 1); }
    }

    // ---------------- elimination (scoped to a lane's queues `qs`) ----------------
    function regroup(items) {
        var out = [], cur = null;
        for (var i = 0; i < items.length; i++) {
            if (cur && Math.abs(items[i].s - (cur.head + cur.vals.length * CFG.D)) <= CFG.D * 0.5) cur.vals.push(items[i].b);
            else { if (cur) out.push(cur); cur = { vals: [items[i].b], head: items[i].s, imp: 0 }; }
        }
        if (cur) out.push(cur);
        return out;
    }
    // NORMAL mode: `idx` is a ball index (the matched/crashed ball). VIRTUAL mode (extra given): `idx` is the GAP index where a shot would sit (balls [0..idx-1] on the death side, [idx..] on the source side). The shot counts toward the run length & score but is NEVER inserted, so a shot that completes a run peels it IN PLACE — no ball-slot void is left behind, hence no spurious recoil.
    function tryEliminate(qs, q, idx, p, knockback, extra) {
        if (!q) return false;
        var lo, hi;
        if (extra) { lo = idx; hi = idx - 1; }                                   // virtual shot in the gap → empty seed range; expand divisible runs on BOTH sides of the gap
        else { if (q.vals[idx].v % p !== 0) return false; lo = idx; hi = idx; }  // normal: seed on the matched ball
        while (lo - 1 >= 0 && q.vals[lo - 1].v % p === 0) lo--;
        while (hi + 1 < q.vals.length && q.vals[hi + 1].v % p === 0) hi++;
        if ((hi - lo + 1) + (extra ? 1 : 0) < CFG.k) return false;              // +1 counts the virtual shot ball toward the run length
        var items = [], gain = extra ? (p + CFG.primeFloor) * (extra.mult != null ? extra.mult : 1) : 0;   // the virtual shot banks its own (p + floor) × mult too
        var cx = 0, cy = 0, cn = 0;   // centroid of the peeled run → where the "+N" floats up from
        for (var j = 0; j < q.vals.length; j++) {
            var b = q.vals[j], sPos = q.head + j * CFG.D;
            if (j >= lo && j <= hi) { cx += b.rx; cy += b.ry; cn++; gain += (p + CFG.primeFloor) * (b.mult != null ? b.mult : 1); b.v = b.v / p; if (b.v === 1) { burst(b.rx, b.ry, hue(p)); continue; } b.pop = 1; }   // each peeled ball banks (p + floor) × its spawn-time multiplier; longer runs & high-Ω balls (peeled repeatedly) earn more
            items.push({ s: sPos, b: b });
        }
        combo = (frame - lastElimFrame <= 42) ? combo + 1 : 1; lastElimFrame = frame;
        var shown = Math.round(gain * (1 + (combo - 1) * CFG.comboScore));
        score += shown;
        if (cn > 0) floatText('+' + AC.format.score(shown), cx / cn, cy / cn - CFG.rBall, combo, 'hsl(' + hue(p) + ',95%,70%)', '#000');   // "+N": the cleared prime's HUE but brighter than the ball body, with a fixed black outline
        sfxPop(combo);
        var at = qs.indexOf(q);
        if (at >= 0) { var groups = regroup(items); if (knockback && groups.length) groups[groups.length - 1].imp = CFG.impulse * (1 + (combo - 1) * CFG.comboImpulse); qs.splice.apply(qs, [at, 1].concat(groups)); }   // on a back-crash elimination, kick the rearmost remnant backward (harder as combo grows) so the trailing chain still recoils
        return true;
    }
    function resolveCollisions(qs, pathLen) {
        var crashes = 0;
        for (var guard = 0; guard < 200; guard++) {
            var merged = false;
            for (var i = 0; i < qs.length - 1; i++) {
                var f = qs[i], b = qs[i + 1];
                if (gapBetween(f, b) < -0.01) {
                    var a = f.vals[f.vals.length - 1].v, c = b.vals[0].v, junction = f.vals.length - 1;
                    var frontFed = (b.vel || 0) < 0 && (f.vel || 0) <= 0, retreating = (f.vel || 0) > 0;
                    var mq = { vals: f.vals.concat(b.vals), head: frontFed ? f.head : (b.head - f.vals.length * CFG.D), imp: 0 };
                    qs.splice(i, 2, mq);
                    if (retreating && mq.head + junction * CFG.D <= pathLen) {   // seam on-screen only — crashes out in the off-screen buffer just MERGE quietly (a big-combo fling would otherwise rapid-fire eliminate out there)
                        var recoil = (f.voidGap || 0) >= CFG.voidMin;   // the gap ALWAYS closes (回彈); only a gap ≥ voidMin crashes/recoils back (往回撞). A slight-displacement re-stick merges quietly — the original [4,4]→[2,2] fix. (A removed-ball void is D ≥ voidMin, so real voids & combos still kick back.)
                        if (a === c && isPrime(a)) tryEliminate(qs, mq, junction, a, recoil);
                        else if (recoil) { mq.imp = CFG.impulse; if (crashes < 2) { sfxCrash(); crashes++; } }
                    }
                    merged = true; break;
                }
            }
            if (!merged) break;
        }
    }

    // ---------------- sound ----------------
    function sfxShoot(v) { var idx = R.full.indexOf(v); if (idx < 0) idx = 0; var f = [466, 587, 698, 880, 1047][idx % 5]; AC.audio.tone(f * 1.4, 0.07, { type: 'triangle', volume: 0.07, attack: 0.002, slideTo: f }); }
    function sfxInsert() { AC.audio.tone(300, 0.05, { type: 'triangle', volume: 0.06, attack: 0.002, slideTo: 215 }); }
    function sfxCrash() { AC.audio.tone(170, 0.09, { type: 'triangle', volume: 0.08, attack: 0.002, slideTo: 115 }); AC.audio.noise(0.05, { volume: 0.035, filter: { type: 'lowpass', freq: 760 } }); }
    function sfxPop(n) { var f = 523.25 * Math.pow(2, Math.min(n - 1, 12) / 12); AC.audio.tone(f, 0.16, { type: 'sine', volume: 0.12, attack: 0.003, slideTo: f * 1.5 }); AC.audio.tone(f * 2, 0.11, { type: 'triangle', volume: 0.045, attack: 0.002 }); AC.audio.noise(0.06, { volume: 0.045, filter: { type: 'bandpass', freq: 2600 } }); }

    // ---------------- shooting / insertion ----------------
    function shoot() {
        if (countdown > 0) return;   // can't fire until the get-ready countdown ends
        var mx = CAN.x + Math.cos(cannon.aim) * 24, my = CAN.y + Math.sin(cannon.aim) * 24, fired = cannon.cur;
        shots.push({ x: mx, y: my, vx: Math.cos(cannon.aim) * CFG.shotSpeed, vy: Math.sin(cannon.aim) * CFG.shotSpeed, v: fired });
        cannon.cur = cannon.next; cannon.next = pickCannonPrime();
        sfxShoot(fired);
    }
    function nearestBall(x, y) {
        var best = null, bd = Infinity, R0 = CFG.rBall;
        for (var L = 0; L < lanes.length; L++) {
            var lane = lanes[L], qs = lane.qs;
            for (var qi = 0; qi < qs.length; qi++) { var q = qs[qi]; for (var j = 0; j < q.vals.length; j++) { var b = q.vals[j], sB = q.head + j * CFG.D; if (b.rx < -R0 || b.rx > CW + R0 || b.ry < -R0 || b.ry > CH + R0 || Track.buried(lane.path, sB)) continue; var dx = b.rx - x, dy = b.ry - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = { lane: lane, q: q, j: j, s: sB }; } } }
        }
        if (best) best.dist = Math.sqrt(bd);
        return best;
    }
    function insertShot(shot, hit) {
        var lane = hit.lane, q = hit.q, p = shot.v, shotS = Track.nearest(lane.path, shot.x, shot.y), j = shotS < hit.s ? hit.j : hit.j + 1;
        if (tryEliminate(lane.qs, q, j, p, false, { mult: (R && R.mult != null) ? R.mult : 1 })) return;   // shot completes a run at gap j → peel IN PLACE (virtual shot: counts toward the run & score, occupies no slot) → no ball-slot void, so no spurious recoil. Works wherever it lands, incl. hitting the non-matching ball on the far side of the gap (e.g. 2 into [2,2,7] from the 7 side).
        q.vals.splice(j, 0, makeBall(p, shot.x, shot.y));   // no run → the shot stays in the chain: make room and sit
        if (CFG.insertPush === 'front') q.head -= CFG.D;
        sfxInsert();
    }

    // ---------------- main loop ----------------
    function update() { for (var s = 0; s < speed; s++) tick(); }   // fast-forward = run the fixed-dt physics `speed` times per frame (sub-stepping keeps collisions stable, unlike scaling dt)
    function tick() {
        if (over || !lanes) return;
        frame++;
        if (!R.isLevel) updateProgression();
        var dt = 1 / 60, i, L, qs, feedV = (R.burst > 0) ? R.burstV : (R.feed / lanes.length) * (R.field.feedFactor || 1);   // the start-burst keeps its fixed-time pour (unaffected by feedFactor); normal feed is split across lanes so TOTAL balls/sec stays lane-count-independent, then a field may scale its own pace via feedFactor (default 1)
        if (countdown > 0) countdown = Math.max(0, countdown - dt);
        // 1) feed each lane from its source (level stops once the TOTAL quota is reached)
        for (L = 0; L < lanes.length; L++) {
            qs = lanes[L].qs; var lastQ = qs.length ? qs[qs.length - 1] : null, path = lanes[L].path, canFeed = R.isLevel ? (R.spawned < R.quota) : true;
            if (canFeed && (!lastQ || backEndS(lastQ) <= path.len - CFG.D)) {
                if (lastQ && path.len - backEndS(lastQ) <= CFG.D + feedV / 60 + 2) { var pe = Track.at(path, backEndS(lastQ) + CFG.D); lastQ.vals.push(makeBall(spawnValue(), pe.x, pe.y)); }   // tolerate one frame of creep so fast feed keeps appending to the chain instead of fragmenting it
                else { var ps = Track.at(path, path.len); qs.push({ vals: [makeBall(spawnValue(), ps.x, ps.y)], head: path.len, imp: 0 }); }
                R.spawned++; if (R.burst > 0) R.burst--;
            }
        }
        // 2) velocities + motion + collisions, per lane
        for (L = 0; L < lanes.length; L++) {
            qs = lanes[L].qs;
            for (i = 0; i < qs.length; i++) { var q = qs[i], v = 0; if (i === qs.length - 1) { v = -feedV; q.voidGap = null; } else if (gcd(q.vals[q.vals.length - 1].v, qs[i + 1].vals[0].v) > 1) { v = CFG.vRetreat * (1 + (combo - 1) * CFG.comboRetreat); if (q.voidGap == null) q.voidGap = gapBetween(q, qs[i + 1]); } else q.voidGap = null; q.vel = v + (q.imp || 0); q.imp = (q.imp || 0) * Math.max(0, 1 - CFG.impDecay * dt); if (Math.abs(q.imp) < 1) q.imp = 0; }   // attraction (回彈) ALWAYS closes a shared-factor gap by easing the front back; voidGap latches the gap size when attraction began so the crash can tell a real void from a slight displacement. Speed ramps with combo.
            for (i = 0; i < qs.length; i++) qs[i].head += qs[i].vel * dt;
            var maxHead = lanes[L].path.len + CFG.retreatCap, qc, exc;   // cap the chain's FRONT (head) a little past the off-screen source: a big combo can fling the whole chain out onto the buffer track (its tail trailing far off-screen), but the leading edge never flies further than this — then its impulse is killed so the normal inward feed reels it right back in
            for (i = 0; i < qs.length; i++) { qc = qs[i]; exc = qc.head - maxHead; if (exc > 0) { qc.head -= exc; if ((qc.imp || 0) > 0) qc.imp = 0; } }
            resolveCollisions(qs, lanes[L].path.len);
        }
        // 3) projectiles (hit the nearest ball across ALL lanes)
        for (i = shots.length - 1; i >= 0; i--) {
            var s = shots[i]; s.x += s.vx * dt; s.y += s.vy * dt;
            if (s.x < -30 || s.x > CW + 30 || s.y < -30 || s.y > CH + 30) { shots.splice(i, 1); continue; }
            var hit = nearestBall(s.x, s.y);
            if (hit && hit.dist < CFG.rBall * 1.9) { insertShot(s, hit); shots.splice(i, 1); }
        }
        for (L = 0; L < lanes.length; L++) resolveCollisions(lanes[L].qs, lanes[L].path.len);
        // 4) prune, pulses, win/lose
        var allEmpty = true, dead = false;
        for (L = 0; L < lanes.length; L++) {
            qs = lanes[L].qs;
            for (i = qs.length - 1; i >= 0; i--) if (!qs[i].vals.length) qs.splice(i, 1);
            for (i = 0; i < qs.length; i++) { var vv = qs[i].vals; for (var jj = 0; jj < vv.length; jj++) if (vv[jj].pop > 0) vv[jj].pop = Math.max(0, vv[jj].pop - dt * 6); }
            if (qs.length) { allEmpty = false; if (qs[0].head <= 0) dead = true; }
        }
        updateFx(dt);
        if (!over) {
            if (dead) { over = true; shell.gameOver({ score: score, win: false }); }
            else if (R.isLevel && R.spawned >= R.quota && allEmpty) { over = true; shell.gameOver({ score: score, win: true, meta: { level: sel.world + '-' + (sel.fieldIdx + 1) } }); }
        }
        syncHud();
    }

    // ---------------- render ----------------
    // Each prime is coloured by its PRIME INDEX (2→0, 3→1, 5→2, …), cycling through 27 well-spread hues.
    var BALL_HUES = [146, 59, 0, 293, 215, 168, 89, 25, 324, 236, 188, 132, 47, 348, 272, 206, 158, 74, 14, 310, 225, 178, 110, 36, 336, 249, 197];
    var PRIME_INDEX = (function () { var m = {}, c = 0, n = 2; while (c < 108) { if (isPrime(n)) { m[n] = c; c++; } n++; } return m; })();   // first 108 primes → their 0-based index
    function hue(v) { var i = PRIME_INDEX[v]; return i != null ? BALL_HUES[i % 27] : (v * 47) % 360; }
    function hslLum(h, s, l) {   // perceived luminance (0..1) of an hsl colour → lets us pick black vs white text for best contrast on each ball
        s /= 100; l /= 100; var c = (1 - Math.abs(2 * l - 1)) * s, hh = (((h % 360) + 360) % 360) / 60, x = c * (1 - Math.abs(hh % 2 - 1)), m = l - c / 2, r = 0, g = 0, b = 0;
        if (hh < 1) { r = c; g = x; } else if (hh < 2) { r = x; g = c; } else if (hh < 3) { g = c; b = x; } else if (hh < 4) { g = x; b = c; } else if (hh < 5) { r = x; b = c; } else { r = c; b = x; }
        return 0.299 * (r + m) + 0.587 * (g + m) + 0.114 * (b + m);
    }
    function ballSheen(x, y, r) {   // gentle sphere shading: a small top-left shine + a faint shade at the far edge (kept light so digits stay readable)
        var gg = ctx.createRadialGradient(x - r * 0.34, y - r * 0.38, r * 0.1, x, y, r);
        gg.addColorStop(0, 'rgba(255,255,255,0.22)'); gg.addColorStop(0.55, 'rgba(255,255,255,0.03)'); gg.addColorStop(1, 'rgba(0,0,0,0.12)');
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = gg; ctx.fill();
    }
    function drawBall(x, y, v, r) {
        var prime = isPrime(v), textCol;
        if (prime) {
            var h = hue(v);
            ctx.save(); ctx.shadowColor = 'hsl(' + h + ',95%,62%)'; ctx.shadowBlur = 11;
            ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = 'hsl(' + h + ',72%,58%)'; ctx.fill(); ctx.restore();
            ctx.lineWidth = 1.5; ctx.strokeStyle = 'hsl(' + h + ',100%,84%)'; ctx.stroke();
            textCol = hslLum(h, 72, 58) > 0.55 ? '#0a1322' : '#ffffff';   // dark text on light fills (yellow/green), white on dark fills (blue/purple)
        } else {
            ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = CFG.compositeColor; ctx.fill();
            ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.stroke();
            textCol = '#ffffff';
        }
        ballSheen(x, y, r);
        ctx.fillStyle = textCol;
        ctx.font = 'bold ' + (v > 9 ? Math.round(r * 0.95) : Math.round(r * 1.2)) + 'px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(v), x, y + 0.5);
    }
    function strokeArcRange(path, s0, s1) {   // stroke just the path points whose arc-length is within [s0,s1]
        var on = false, p, pt; ctx.beginPath();
        for (p = 0; p < path.pts.length; p++) { if (path.arc[p] >= s0 && path.arc[p] <= s1) { pt = path.pts[p]; if (!on) { ctx.moveTo(pt.x, pt.y); on = true; } else ctx.lineTo(pt.x, pt.y); } else on = false; }
        ctx.stroke();
    }
    function strokeAll(path, width, style, alpha) {   // stroke the WHOLE road in one continuous stroke (no gaps, so no round seam at a crossing)
        ctx.save(); ctx.globalAlpha = alpha == null ? 1 : alpha; ctx.strokeStyle = style; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); for (var p = 0; p < path.pts.length; p++) { var pt = path.pts[p]; if (p === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); } ctx.stroke(); ctx.restore();
    }
    // thin material road: dark rim + slate body + lighter centre sheen + accent rail. ALL layers OPAQUE, so an overdraw lands on identical pixels (no brighten/darken). Bridge decks use BUTT caps so they're cut cleanly — never a round head.
    var RIM_W = CFG.rBall * 2 + 9, BODY_W = CFG.rBall * 2 + 2, SHEEN_W = CFG.rBall * 2 - 7;
    var RIM = '#0e131c', BODY = '#2a3340', SHEEN = '#3b4553', BODY_UNDER = '#161c25';
    function roadLayers(stroke, accent) { stroke(RIM_W, RIM); stroke(BODY_W, BODY); stroke(SHEEN_W, SHEEN); stroke(3, accent); }
    function roadStroke(path, accent) {   // the whole continuous road, drawn once as the base
        roadLayers(function (w, st) { strokeAll(path, w, st, 1); }, accent);
    }
    function tintUnderground(path, s0, s1, accent) {   // the UNDERGROUND stretch keeps a clear colour difference (darker body) so you can tell it's below-grade; the ball over it is drawn semi-transparent. BUTT caps = a clean "tunnel mouth".
        ctx.save(); ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
        ctx.strokeStyle = BODY_UNDER; ctx.lineWidth = BODY_W; strokeArcRange(path, s0, s1);
        ctx.strokeStyle = accent; ctx.lineWidth = 3; strokeArcRange(path, s0, s1);
        ctx.restore();
    }
    function otherPassArc(path, P, cu) {   // at a self-crossing, find the OTHER pass's arc-length (the strand that shares point P but is far away in arc from cu)
        var best = -1, bd = Infinity;
        for (var p = 0; p < path.pts.length; p++) { if (Math.abs(path.arc[p] - cu) < CFG.D * 2) continue; var dx = path.pts[p].x - P.x, dy = path.pts[p].y - P.y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = path.arc[p]; } }
        return bd < CFG.rBall * CFG.rBall ? best : -1;
    }
    function drawBridge(path, co, wb, accent) {   // the UPPER strand laid across the crossing as a deck: EXACT same opaque layers/widths as the base road (⇒ invisible overdraw on the upper strand) with BUTT (cleanly-cut) ends. Only its coverage of the lower strand + the semi-transparent ball shows = the overpass; the ball is occluded exactly at the true road width (no faked widening).
        var s0 = co - wb, s1 = co + wb;
        ctx.save(); ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
        roadLayers(function (w, st) { ctx.strokeStyle = st; ctx.lineWidth = w; strokeArcRange(path, s0, s1); }, accent);
        ctx.restore();
    }
    var lastT = 0;
    function render() {
        if (!ctx || !lanes || !cannon || !R) return;
        var now = performance.now() / 1000, dt = lastT ? Math.min(0.05, now - lastT) : 1 / 60; lastT = now;
        var ease = 1 - Math.exp(-dt * CFG.smooth), pr = 7 + Math.sin(now * 4) * 1.5, L, qi, j, p, pt;
        ctx.fillStyle = R.field.bg; ctx.fillRect(0, 0, CW, CH);
        for (L = 0; L < lanes.length; L++) {
            var lane = lanes[L], path = lane.path, qs = lane.qs, hasU = path.under && path.under.length, accent = R.field.accents ? R.field.accents[L % R.field.accents.length] : ((R.field.accent2 && L > 0) ? R.field.accent2 : R.field.accent);   // multi-lane fields tint each lane (accents[] array, or accent/accent2)
            roadStroke(path, accent);                                   // (1) continuous base road
            if (hasU) for (var ut = 0; ut < path.under.length; ut++) tintUnderground(path, path.under[ut][0], path.under[ut][1], accent);   // (2) darken the underground stretches (clear colour difference)
            for (qi = 0; qi < qs.length; qi++) { var q = qs[qi]; for (j = 0; j < q.vals.length; j++) { var b = q.vals[j], sB = q.head + j * CFG.D, lp = Track.at(path, sB); b.rx += (lp.x - b.rx) * ease; b.ry += (lp.y - b.ry) * ease; if (Track.buried(path, sB)) { ctx.globalAlpha = 0.42; drawBall(b.rx, b.ry, b.v, CFG.rBall * (1 + (b.pop || 0) * 0.35)); ctx.globalAlpha = 1; } } }   // (3) ease every ball; underground ones drawn semi-transparent (not hidden)
            if (hasU) for (var ub = 0; ub < path.under.length; ub++) { var b0 = path.under[ub][0], b1 = path.under[ub][1]; if (b1 - b0 <= CFG.D * 3) { var cu = (b0 + b1) / 2, P = Track.at(path, cu), co = otherPassArc(path, P, cu); if (co >= 0) drawBridge(path, co, R.field.bridgeW || CFG.D, accent); } }   // (4) crossings: deck the UPPER strand over (bridgeW = deck half-length; raise it for shallow crossings) → partially covers the semi-transparent ball
            var d0 = Track.at(path, 0); ctx.fillStyle = 'rgba(239,68,68,0.9)'; ctx.beginPath(); ctx.arc(d0.x, d0.y, pr, 0, 7); ctx.fill();   // (5) death core
            for (qi = 0; qi < qs.length; qi++) { var qB = qs[qi]; for (j = 0; j < qB.vals.length; j++) { var bb = qB.vals[j], sBB = qB.head + j * CFG.D; if (!Track.buried(path, sBB)) drawBall(bb.rx, bb.ry, bb.v, CFG.rBall * (1 + (bb.pop || 0) * 0.35)); } }   // (6) surface balls — top
        }
        if (R.field.shape === 'duo' && lanes.length >= 2) {   // Duo interlock: redraw lane A's road + balls OVER lane B at the top-right crossing (lane B is drawn last so it already sits over at the bottom-left crossing)
            var fo = Track.centre(R.field), h2 = R.field.half || 140, sp2 = R.field.sep || 50, la = lanes[0], coA = Track.nearest(la.path, fo.x + h2 - sp2, fo.y + sp2 - h2);
            drawBridge(la.path, coA, R.field.bridgeW || CFG.D, R.field.accent);
            var qa = la.qs; for (qi = 0; qi < qa.length; qi++) { var qc = qa[qi]; for (j = 0; j < qc.vals.length; j++) { var bz = qc.vals[j], sz = qc.head + j * CFG.D; if (Math.abs(sz - coA) < CFG.D * 1.8) drawBall(bz.rx, bz.ry, bz.v, CFG.rBall * (1 + (bz.pop || 0) * 0.35)); } }
        }
        for (var fi = 0; fi < fx.length; fi++) {
            var f = fx[fi], tt = f.life / f.max, al = 1 - tt; ctx.globalAlpha = al < 0 ? 0 : al;
            if (f.text) {
                ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.font = 'bold ' + (13 + Math.min((f.combo || 1) - 1, 6)) + 'px system-ui,sans-serif';
                ctx.lineWidth = 3; ctx.strokeStyle = f.outline; ctx.strokeText(f.text, f.x, f.y);
                ctx.fillStyle = f.fill; ctx.fillText(f.text, f.x, f.y); ctx.restore();
            }
            else if (f.ring) { ctx.lineWidth = 2 + 3 * al; ctx.strokeStyle = 'hsl(' + f.h + ',90%,66%)'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r0 + (f.r1 - f.r0) * tt, 0, 7); ctx.stroke(); }
            else { ctx.fillStyle = 'hsl(' + f.h + ',90%,66%)'; ctx.beginPath(); ctx.arc(f.x, f.y, 1 + 3 * al, 0, 7); ctx.fill(); }
        }
        ctx.globalAlpha = 1;
        for (var si = 0; si < shots.length; si++) { var sh = shots[si]; drawBall(sh.x, sh.y, sh.v, CFG.rBall); }   // shot/loaded/next balls all use the same size as the queued balls
        ctx.save(); ctx.translate(CAN.x, CAN.y); ctx.rotate(cannon.aim); ctx.fillStyle = '#334155'; ctx.fillRect(0, -5, 30, 10); ctx.restore();
        drawChip(CAN.x + Math.cos(cannon.aim) * 30, CAN.y + Math.sin(cannon.aim) * 30, cannon.cur, CFG.rBall);   // loaded ball = full size
        ctx.beginPath(); ctx.arc(CAN.x, CAN.y, CFG.rBall * 0.8 + 5, 0, 7); ctx.fillStyle = '#1e293b'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#64748b'; ctx.stroke();
        drawChip(CAN.x, CAN.y, cannon.next, CFG.rBall * 0.8);   // next ball a bit smaller → reads as a preview
        if (countdown > 0) {   // "get ready" countdown — balls pour out, but the player can't fire yet
            ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(CX, CY, 52, 0, 7); ctx.fill();
            ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 10; ctx.font = 'bold 72px system-ui,sans-serif';
            ctx.fillText(String(Math.ceil(countdown)), CX, CY + 2);
            ctx.restore();
        }
    }
    function drawChip(x, y, v, r) { drawBall(x, y, v, r); }   // cannon's loaded / next ball — identical to a queued ball
    function modeLabel() {   // "一般・2-5" (Levels) or "無盡・高速" (Endless), reflecting the running game
        if (!R) return '';
        if (R.isLevel) return t('pzLevelMode') + '・' + sel.world + '-' + DATA.level(sel.world, sel.fieldIdx).label;
        var diff = (pending && pending.diff) || endlessSel.diff, key = 'pz' + diff.charAt(0).toUpperCase() + diff.slice(1), sl = t(key);
        return t('pzEndless') + '・' + ((sl && sl !== key) ? sl : ((DATA.ENDLESS[diff] || {}).name || diff));
    }
    function show(id, text) { var el = $(id); if (el && el.textContent !== text) el.textContent = text; }   // runs every frame: write only what changed
    function syncModeHud() { show('pz-mode', modeLabel()); }
    // The Best readout is per mode-key (level, or endless style+field). Refresh it whenever the
    // selection changes so switching sub-mode/field shows that key's own best (0 if none), not a stale value.
    function refreshBest() { if (shell && shell.refreshBest) shell.refreshBest(); }
    function syncHud() { show('score', AC.format.score(score)); syncModeHud(); }

    // ---------------- input ----------------
    function aimTo(clientX, clientY) {
        var at = stage.point({ clientX: clientX, clientY: clientY });
        cannon.aim = Math.atan2(at.y - CAN.y, at.x - CAN.x);
    }

    // ---------------- levels cleared, and the achievements (js/achievements.js) ----------------
    // A level's best score says nothing about winning: losing runs score too. So a win is kept beside
    // them as clear_<world>-<label> 1, and syncs like a best.
    var ACH = window.GameBoxAchievements;
    function levelName(w, f) { return w + '-' + DATA.level(w, f).label; }
    function isCleared(w, f) { return AC.scores.best('prime-zuma', 'clear_' + levelName(w, f)) > 0; }
    function earnWorlds() {   // the worlds newly completed, whether by this win or by levels cleared on another device
        var earned = [];
        for (var w = 1; w <= DATA.worlds; w++) {
            var f = 0, n = DATA.levelsPerWorld(w);
            while (f < n && isCleared(w, f)) f++;
            if (f === n && ACH.earn('prime-zuma', 'world' + w)) earned.push('world' + w);
        }
        return earned;
    }
    function keepClear() {
        if (AC.scores.raise('prime-zuma', 'clear_' + levelName(sel.world, sel.fieldIdx), 1) && window.CloudSync) window.CloudSync.sync();
        return earnWorlds();
    }
    // Endless: all told by the best scores kept for each style and field, so what was reached before
    // these achievements, or on another device, counts too.
    function earnEndless() {
        var HIGH = 100000, styles = Object.keys(DATA.ENDLESS), all = [], high = styles.filter(function (d) {
            var mine = DATA.FIELDS.map(function (f) { return AC.scores.best('prime-zuma', 'E-' + d + '-' + f.id); });
            all = all.concat(mine);
            return Math.max.apply(null, mine) >= HIGH;
        });
        var top = Math.max.apply(null, all), done = {
            endless100k: top >= HIGH,
            everywhere: all.every(function (s) { return s > 0; }),
            styles100k: high.length === styles.length,
            prime: all.concat(!R.isLevel && over ? score : 0).some(function (s) { return s >= HIGH && isPrime(s); }),   // also a run that was not its field's best
            endless1m: top >= 1000000
        };
        return Object.keys(done).filter(function (id) { return done[id] && ACH.earn('prime-zuma', id); });
    }

    // ---------------- selection panel (modes / level grid / endless pickers / paused) ----------------
    function persist() { try { if (AC.prefs) AC.prefs.set('prime-zuma', { mode: mode, diff: endlessSel.diff, field: (DATA.FIELDS[endlessSel.fieldIdx] || DATA.FIELDS[0]).id }); } catch (e) { /* ignore */ } }   // store the field by ID (robust to fields being added/removed/reordered), not by array index
    function showPanel() { var o = $('pz-panel'); if (o) { renderPanel(); o.hidden = false; } }
    function hidePanel() { var o = $('pz-panel'); if (o) o.hidden = true; }
    function optBtn(label, active, fn) { var b = document.createElement('button'); b.type = 'button'; b.className = 'pz-opt' + (active ? ' active' : ''); b.textContent = label; b.addEventListener('click', fn); return b; }
    var fbCache = {};
    function fbOf(fi) { return fbCache[fi] || (fbCache[fi] = Track.build(DATA.FIELDS[fi])); }   // built field cached for the picker thumbnails
    function fieldThumb(fi, size) {   // a mini preview of a field's path(s) — used instead of a text name
        var f = DATA.FIELDS[fi], built = fbOf(fi), c = document.createElement('canvas');
        c.width = size * DPR; c.height = size * DPR; c.style.width = size + 'px'; c.style.height = size + 'px'; c.style.display = 'block';
        var g = c.getContext('2d'); g.setTransform(DPR, 0, 0, DPR, 0, 0);
        g.fillStyle = f.bg; g.fillRect(0, 0, size, size);
        var sc = size / CW; g.lineCap = 'round'; g.lineJoin = 'round';
        for (var L = 0; L < built.paths.length; L++) {
            var path = built.paths[L], acc = f.accents ? f.accents[L % f.accents.length] : ((f.accent2 && L > 0) ? f.accent2 : f.accent);
            g.strokeStyle = acc; g.lineWidth = Math.max(2.5, (CFG.rBall * 2 + 9) * sc);
            g.beginPath(); for (var p = 0; p < path.pts.length; p++) { var pt = path.pts[p]; if (p === 0) g.moveTo(pt.x * sc, pt.y * sc); else g.lineTo(pt.x * sc, pt.y * sc); } g.stroke();
        }
        var d0 = Track.at(built.paths[0], 0); g.fillStyle = '#ef4444'; g.beginPath(); g.arc(d0.x * sc, d0.y * sc, Math.max(2, 4 * sc), 0, 7); g.fill();
        return c;
    }
    function thumbBtn(fi, active, fn) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'pz-opt pz-thumb' + (active ? ' active' : '');
        b.style.padding = '4px'; b.style.lineHeight = '0'; b.title = DATA.FIELDS[fi].name || ''; b.setAttribute('aria-label', b.title);
        b.appendChild(fieldThumb(fi, 42)); b.addEventListener('click', fn); return b;
    }
    function worldHead(w, n) {   // over a world's levels: its name, and how many are cleared
        var head = document.createElement('div'), name = document.createElement('span'), count = document.createElement('span'), done = 0;
        for (var f = 0; f < n; f++) if (isCleared(w, f)) done++;
        head.className = 'pz-world' + (done === n ? ' done' : '');
        name.textContent = t('pzWorld', w); count.className = 'pz-world-count'; count.textContent = done + ' / ' + n;
        head.appendChild(name); head.appendChild(count);
        return head;
    }
    function renderPanel() {
        var card = $('pz-card'); if (!card) return;
        card.innerHTML = '';
        if (paused) {
            var ph = document.createElement('div'); ph.className = 'pz-title'; ph.textContent = t('paused'); card.appendChild(ph);
            var rb = document.createElement('button'); rb.type = 'button'; rb.className = 'btn btn-primary'; rb.textContent = t('resume'); rb.addEventListener('click', function () { shell.resume(); }); card.appendChild(rb);
            return;
        }
        if (resultView && lastResult) {   // dedicated end-of-game screen; its OK button stays dimmed for 1s so a panicked click can't skip it
            var rr = document.createElement('div'); rr.className = 'pz-result' + (lastResult.win ? ' win' : ''); rr.textContent = t(lastResult.win ? 'pzClear' : lastResult.level ? 'pzFailed' : 'pzGameOver'); card.appendChild(rr);
            var scr = document.createElement('div'); scr.className = 'pz-title'; scr.textContent = t('pzScore') + ' ' + AC.format.score(lastResult.score); card.appendChild(scr);
            if (lastResult.earned.length) card.insertAdjacentHTML('beforeend', ACH.won('prime-zuma', lastResult.earned));
            var ok = document.createElement('button'); ok.type = 'button'; ok.className = 'btn btn-primary'; ok.textContent = t('pzOk');
            var rem = Math.max(0, 1000 - (Date.now() - gameOverAt)); ok.disabled = rem > 0; if (rem > 0) setTimeout(function () { if (ok) ok.disabled = false; }, rem);
            ok.addEventListener('click', function () { resultView = false; lastResult = null; refreshBest(); renderPanel(); });
            card.appendChild(ok);
            return;
        }
        var title = document.createElement('div'); title.className = 'pz-title'; title.textContent = mode === 'level' ? t('pzPickLevel') : t('pzEndless'); card.appendChild(title);
        if (mode === 'level') {
            for (var w = 1; w <= DATA.worlds; w++) {
                var row = document.createElement('div'), n = DATA.levelsPerWorld(w); row.className = 'pz-levels';
                card.appendChild(worldHead(w, n));
                for (var f = 0; f < n; f++) (function (w, f) { var b = document.createElement('button'); b.type = 'button'; var done = isCleared(w, f); b.className = 'pz-lvl' + (done ? ' cleared' : ''); b.textContent = levelName(w, f); if (done) b.setAttribute('aria-label', levelName(w, f) + ' ' + t('pzCleared')); b.addEventListener('click', function () { AC.audio.unlock(); startLevel(w, f); }); row.appendChild(b); })(w, f);
                card.appendChild(row);
            }
        } else {
            var dr = document.createElement('div'); dr.className = 'pz-row';
            Object.keys(DATA.ENDLESS).forEach(function (d) { var k = 'pz' + d.charAt(0).toUpperCase() + d.slice(1), lbl = t(k); dr.appendChild(optBtn(lbl && lbl !== k ? lbl : (DATA.ENDLESS[d].name || d), endlessSel.diff === d, function () { endlessSel.diff = d; persist(); refreshBest(); renderPanel(); })); });
            card.appendChild(dr);
            var fr = document.createElement('div'); fr.className = 'pz-row pz-thumbs';
            for (var fi = 0; fi < DATA.X; fi++) (function (fi) { fr.appendChild(thumbBtn(fi, endlessSel.fieldIdx === fi, function () { endlessSel.fieldIdx = fi; persist(); refreshBest(); renderPanel(); })); })(fi);
            card.appendChild(fr);
            var go = document.createElement('button'); go.type = 'button'; go.className = 'btn btn-primary'; go.textContent = t('play'); go.addEventListener('click', function () { AC.audio.unlock(); startEndless(); }); card.appendChild(go);
        }
    }
    function startLevel(w, f) { sel = { world: w, fieldIdx: f }; pending = { kind: 'level', world: w, fieldIdx: f }; lastResult = null; resultView = false; paused = false; live = true; newGame(); hidePanel(); shell.start(); refreshBest(); syncFF(); }
    function startEndless() { pending = { kind: 'endless', diff: endlessSel.diff, fieldIdx: endlessSel.fieldIdx }; lastResult = null; resultView = false; paused = false; live = true; newGame(); hidePanel(); shell.start(); refreshBest(); syncFF(); }
    function syncModeSeg() {
        var seg = $('mode-seg'); if (!seg) return;
        var bs = seg.querySelectorAll('button[data-mode]');
        for (var i = 0; i < bs.length; i++) { var on = bs[i].getAttribute('data-mode') === mode; bs[i].classList.toggle('active', on); bs[i].setAttribute('aria-checked', on ? 'true' : 'false'); }
    }
    function syncFF() {   // the fast-forward button: label shows the current multiplier; only usable while actively playing
        var btn = $('ff-btn'); if (!btn) return;
        var lbl = btn.querySelector('[data-role="ff-label"]'); if (lbl) lbl.textContent = speed + 'x';
        btn.disabled = !(shell && shell.isPlaying());
        btn.classList.toggle('active', speed > 1);
    }
    function cycleSpeed() {   // 1x → 2x → 3x → 4x → 1x
        speed = speed >= 4 ? 1 : speed + 1; syncFF();
    }

    // ---------------- boot ----------------
    function boot() {
        canvas = $('stage'); stage = AC.stage.create(canvas, CW, CH); ctx = stage.ctx;

        var surface = document.querySelector('.stage-pad') || canvas;
        window.addEventListener('pointermove', function (e) { if (!over && cannon) aimTo(e.clientX, e.clientY); });
        surface.addEventListener('pointerdown', function (e) {
            if (e.target && e.target.closest && e.target.closest('.overlay, button, a')) return;
            e.preventDefault(); AC.audio.unlock();
            if (shell.isPlaying() && !over) { aimTo(e.clientX, e.clientY); shoot(); }
        }, { passive: false });
        window.addEventListener('keydown', function (e) { if ((e.key === ' ') && shell.isPlaying() && !over) { e.preventDefault(); shoot(); } });

        try { var sv = AC.prefs && AC.prefs.get('prime-zuma'); if (sv) { if (sv.mode === 'level' || sv.mode === 'endless') mode = sv.mode; if (DATA.ENDLESS[sv.diff]) endlessSel.diff = sv.diff; if (typeof sv.field === 'string') { for (var _k = 0; _k < DATA.FIELDS.length; _k++) if (DATA.FIELDS[_k].id === sv.field) { endlessSel.fieldIdx = _k; break; } } } } catch (e) { /* defaults */ }   // field restored by ID (old numeric saves simply fall back to the default field)

        shell = AC.shell.create({
            gameId: 'prime-zuma', step: 1 / 60, preventKeys: ['Space'],
            analytics: true,
            // A run keeps the record it was started for, whatever is picked above the board meanwhile.
            mode: function () { return (live ? pending.kind : mode) === 'level' ? ('L' + sel.world + '-' + DATA.level(sel.world, sel.fieldIdx).label) : ('E-' + endlessSel.diff + '-' + ((DATA.FIELDS[endlessSel.fieldIdx] || {}).id || '?')); },   // levels: one record per level (L<world>-<label>, label defaults to the level number); endless: one per (style, field) (E-<style>-<fieldId>)
            update: update, render: render,
            reset: newGame,
            restartToReady: true,
            canRun: function () { return paused || $('pz-panel').hidden; },   // Space and Enter start nothing behind the open panel: it has buttons of its own
            canRestart: function () { return (shell ? shell.isPlaying() : false) || paused; },   // Restart is only usable WHILE playing (or paused) — never on the level/field select or the result screen
            onIdle: function () { paused = live = false; refreshBest(); syncFF(); showPanel(); },   // Restart goes back to the level/field select
            onPause: function () { paused = true; syncFF(); showPanel(); },
            onResume: function () { paused = false; syncFF(); hidePanel(); },
            onGameOver: function (result) { paused = live = false; speed = 1; syncFF(); var win = !!(result && result.win); lastResult = { win: win, level: R.isLevel, score: result ? result.score : score, earned: !R.isLevel ? earnEndless() : win ? keepClear() : [] }; resultView = true; gameOverAt = Date.now(); showPanel(); },
        });

        var seg = $('mode-seg');
        if (seg) seg.addEventListener('click', function (e) { var b = e.target.closest ? e.target.closest('button[data-mode]') : null; if (b) { AC.audio.unlock(); mode = b.getAttribute('data-mode'); persist(); syncModeSeg(); refreshBest(); syncModeHud(); if (!shell.isPlaying()) showPanel(); } });
        syncModeSeg();
        ACH.mount('prime-zuma', function () { shell.pause(); });
        if (window.CloudSync) window.CloudSync.onApplied(function () { earnWorlds(); earnEndless(); if (!shell.isPlaying()) renderPanel(); });
        var ff = $('ff-btn'); if (ff) ff.addEventListener('click', function () { if (shell.isPlaying()) { AC.audio.unlock(); cycleSpeed(); } });
        syncFF();

        AC.i18n.subscribe(function () { syncModeHud(); if (!shell.isPlaying()) { renderPanel(); shell.refreshOverlay && shell.refreshOverlay(); } });
        pending = mode === 'level' ? { kind: 'level', world: 1, fieldIdx: 0 } : { kind: 'endless', diff: endlessSel.diff, fieldIdx: endlessSel.fieldIdx };
        newGame(); earnEndless(); shell.refreshBest && shell.refreshBest(); render(); showPanel();
    }
    // Boot once the page is parsed, not at DOMContentLoaded (which also waits for
    // module scripts): the game is drawn in the first frame.
    AC.whenParsed(boot);
})();
