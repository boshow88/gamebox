/* Prime Zuma — a prime-factorisation spin on Zuma (WIP).
 *
 * A turret spits PRIME balls into chains spiralling inward toward a death end. A shot prime p peels
 * one factor of p off every ball in a contiguous run divisible by p (run >= k); balls that hit 1 pop.
 * Gaps split a chain; facing ends that share a factor attract & crash (same prime → chains another peel).
 *
 * Fields are generalised to one OR MORE "lanes" (each lane = its own polyline path + chain) sharing a
 * single cannon — so a 'dual' field is a double spiral with two death ends. Shapes/levels/difficulty live
 * in prime-zuma-levels.js; FEEL knobs in CFG. Modes: Levels (clear a finite chain) and Endless. */
(function () {
    'use strict';
    var AC = window.ArcadeCommon, DATA = window.PrimeZumaData;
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
        D: 27, rBall: 12.5,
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
    var CW = 460, CH = 460, CX = CW / 2, CY = CH / 2, DPR = Math.min(window.devicePixelRatio || 1, 2);

    // ---------------- path shapes → polyline + cannon (one path per call; a field can build several) ----------------
    var SRC_EXT = 44;    // how far the source end must sit BEYOND the screen edge so the spawn point is safely out of view
    function cen(f) { return { x: CX + (f.ox || 0), y: CY + (f.oy || 0) }; }   // field centre (optionally nudged off canvas-centre for visual balance)
    function genSpiral(f, phase) {   // mirror:true flips left↔right (⇒ reverses the winding handedness, CCW↔CW)
        phase = phase || 0;
        var c0 = cen(f), mir = f.mirror ? -1 : 1, steps = 2400, thetaMax = f.turns * 2 * Math.PI, pts = [];
        for (var i = 0; i <= steps; i++) { var th = thetaMax * i / steps, r = f.Rin + (f.Rout - f.Rin) * (th / thetaMax); pts.push({ x: c0.x + mir * r * Math.cos(th + phase), y: c0.y + r * Math.sin(th + phase) }); }
        return { pts: pts, cannon: c0 };   // pts[0] = innermost = death
    }
    function genSquare(f, phase) {   // smooth rounded square (squircle, exponent n) — no hard 90° corners; phase rotates the whole square (e.g. entrance to the top-right)
        phase = phase || 0;
        var c0 = cen(f), mir = f.mirror ? -1 : 1, steps = 2600, thetaMax = f.turns * 2 * Math.PI, e = 2 / (f.n || 3.0), pts = [];
        for (var i = 0; i <= steps; i++) {
            var tt = thetaMax * i / steps, th = tt + phase, r = f.Rin + (f.Rout - f.Rin) * (tt / thetaMax), c = Math.cos(th), s = Math.sin(th);
            pts.push({ x: c0.x + mir * r * (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), e), y: c0.y + r * (s < 0 ? -1 : 1) * Math.pow(Math.abs(s), e) });
        }
        return { pts: pts, cannon: c0 };
    }
    function genPoly(f, phase) {   // a smooth n-sided (rounded) spiral via an n-fold radius modulation; sides:3 → triangle style
        phase = phase || 0;
        var c0 = cen(f), mir = f.mirror ? -1 : 1, sides = f.sides || 3, amp = f.polyAmp != null ? f.polyAmp : 0.17, steps = 2600, thetaMax = f.turns * 2 * Math.PI, pts = [];
        for (var i = 0; i <= steps; i++) { var th = thetaMax * i / steps, rb = f.Rin + (f.Rout - f.Rin) * (th / thetaMax), r = rb * (1 + amp * Math.cos(sides * (th + phase))); pts.push({ x: c0.x + mir * r * Math.cos(th + phase), y: c0.y + r * Math.sin(th + phase) }); }
        return { pts: pts, cannon: c0 };
    }
    function genSnake(f) {   // serpentine over a grid, rows joined by rounded U-turns; stops ~60% down, cannon at bottom
        var rows = f.rows || 4, m = 34, yTop = 48, yBot = CH * 0.60, gap = (yBot - yTop) / (rows - 1), R = gap / 2;
        var xL = m + R, xR = CW - m - R, seg = 6, pts = [], r, k, steps;
        for (r = 0; r < rows; r++) {
            var y = yTop + r * gap, ltr = (r % 2 === 0), xa = ltr ? xL : xR, xb = ltr ? xR : xL;
            steps = Math.max(2, Math.round(Math.abs(xb - xa) / seg));
            for (k = 0; k <= steps; k++) pts.push({ x: xa + (xb - xa) * k / steps, y: y });
            if (r < rows - 1) { var dir = ltr ? 1 : -1, cx = xb, cy = y + R, aSteps = Math.max(6, Math.round(Math.PI * R / seg)); for (k = 1; k <= aSteps; k++) { var a = -Math.PI / 2 + Math.PI * k / aSteps; pts.push({ x: cx + dir * R * Math.cos(a), y: cy + R * Math.sin(a) }); } }
        }
        pts.reverse();
        return { pts: pts, cannon: { x: CX, y: CH - 26 } };
    }
    function segInt(a, b, c, d) {   // intersection of segments a-b and c-d → {t,u,x,y} (t along a-b, u along c-d) or null
        var rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y, den = rx * sy - ry * sx;
        if (Math.abs(den) < 1e-9) return null;
        var t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den, u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
        if (t > 1e-4 && t < 1 - 1e-4 && u > 1e-4 && u < 1 - 1e-4) return { t: t, u: u, x: a.x + rx * t, y: a.y + ry * t };
        return null;
    }
    function revUnder(baseLen, ranges) { return ranges.map(function (r) { return [baseLen - r[1], baseLen - r[0]]; }); }   // flip arc-ranges when a path is reversed to death-first order
    function genStar(f) {   // 5-point star (pentagram) in one stroke. Each straight line meets 2 crossings — FIRST (nearer entrance) stays above, SECOND goes underground.
        var c0 = cen(f), mir = f.mirror ? -1 : 1, Rs = f.Rstar || 214, rot = (f.phase != null ? f.phase : -Math.PI / 2), rFil = f.tipR || 30, w = f.underW || CFG.D * 1.3, seg = 6;
        var tip = [], i, j; for (i = 0; i < 5; i++) { var aa = rot + i * 2 * Math.PI / 5; tip.push({ x: c0.x + mir * Rs * Math.cos(aa), y: c0.y + Rs * Math.sin(aa) }); }
        var order = [0, 2, 4, 1, 3], S = order.map(function (k) { return tip[k]; });   // tips in stroke order; traverse S0→S1→S2→S3→S4→S0 (entrance=death=S0 tip)
        S.push(S[0]);
        var E = [], dir = [], len = []; for (i = 0; i < 5; i++) { E.push([S[i], S[i + 1]]); var dx = S[i + 1].x - S[i].x, dy = S[i + 1].y - S[i].y, L = Math.hypot(dx, dy); len.push(L); dir.push({ x: dx / L, y: dy / L }); }
        var cross = []; for (i = 0; i < 5; i++) cross.push([]);
        for (i = 0; i < 5; i++) for (j = 0; j < 5; j++) { if (j === i) continue; var it = segInt(E[i][0], E[i][1], E[j][0], E[j][1]); if (it) cross[i].push(it.t); }
        for (i = 0; i < 5; i++) cross[i].sort(function (p, q) { return p - q; });
        var cut = rFil / Math.tan(Math.PI / 10), dT = f.deathT != null ? f.deathT : 0.72;   // back-off along each edge so a radius-rFil arc is tangent (interior tip angle = 36° ⇒ half = 18°); deathT = where on the final edge the death core sits (1 = the tip, less = pulled inward toward the centre)
        var pts = [], arc = 0, underE = [], k;
        function push(p) { if (pts.length) arc += Math.hypot(p.x - pts[pts.length - 1].x, p.y - pts[pts.length - 1].y); pts.push(p); }
        for (k = 0; k < 5; k++) {
            var A = E[k][0], L = len[k], d = dir[k], t0 = (k === 0) ? 0 : cut / L, t1 = (k === 4) ? dT : 1 - cut / L;
            if (k === 0) push({ x: A.x, y: A.y });
            var sStart = arc, nS = Math.max(2, Math.round(L * (t1 - t0) / seg)), tc = cross[k].length ? cross[k][cross[k].length - 1] : -1, got = false;
            for (var q = 1; q <= nS; q++) { var tt = t0 + (t1 - t0) * q / nS; push({ x: A.x + d.x * L * tt, y: A.y + d.y * L * tt }); if (!got && tc >= 0 && tt >= tc) { var ca = sStart + (tc - t0) * L; underE.push([ca - w, ca + w]); got = true; } }   // SECOND crossing → under
            if (k < 4) {   // round the interior tip S[k+1] with a 144° (2/5-circle) arc tangent to both edges
                var W = S[k + 1], di = dir[k], dou = dir[k + 1], Ain = { x: W.x - di.x * cut, y: W.y - di.y * cut }, Aout = { x: W.x + dou.x * cut, y: W.y + dou.y * cut };
                var turn = (di.x * dou.y - di.y * dou.x) < 0 ? -1 : 1, O = { x: Ain.x - di.y * turn * rFil, y: Ain.y + di.x * turn * rFil };
                var a0 = Math.atan2(Ain.y - O.y, Ain.x - O.x), a1 = Math.atan2(Aout.y - O.y, Aout.x - O.x), da = a1 - a0;
                if (turn > 0) { while (da <= 0) da += 2 * Math.PI; } else { while (da >= 0) da -= 2 * Math.PI; }
                var nf = Math.max(5, Math.round(Math.abs(da) * rFil / seg)); for (var q2 = 1; q2 <= nf; q2++) { var aa2 = a0 + da * q2 / nf; push({ x: O.x + rFil * Math.cos(aa2), y: O.y + rFil * Math.sin(aa2) }); }
            }
        }
        var baseLen = arc; pts.reverse();
        return { pts: pts, cannon: c0, under: revUnder(baseLen, underE) };
    }
    function genClover(f) {   // "井"/clover in one stroke: 3 corners loop into big round leaves (270° = 3/4-circle arcs, tangent to both lines), the 4th corner open (entrance = right vertical's foot, death = bottom horizontal's right end).
        var c0 = cen(f), cx = c0.x, cy = c0.y, gx = f.gx || 50, gy = f.gy || 50, leafR = f.leafR || 76, w = f.underW || CFG.D * 1.3, seg = 6;   // line overhang beyond the crossings = leafR ⇒ each 270° leaf is tangent to its two lines
        var VRb = { x: cx + gx, y: cy + gy + leafR }, VRt = { x: cx + gx, y: cy - gy - leafR }, HTr = { x: cx + gx + leafR, y: cy - gy }, HTl = { x: cx - gx - leafR, y: cy - gy };
        var VLt = { x: cx - gx, y: cy - gy - leafR }, VLb = { x: cx - gx, y: cy + gy + leafR }, HBl = { x: cx - gx - leafR, y: cy + gy }, HBr = { x: cx + gx + leafR + (f.deathExt || 0), y: cy + gy };   // HBr = death (deathExt lengthens the run up to it)
        var pts = [], arc = 0, under = [], sw = 3 * Math.PI / 2;
        function push(p) { if (pts.length) arc += Math.hypot(p.x - pts[pts.length - 1].x, p.y - pts[pts.length - 1].y); pts.push(p); }
        function straight(a, b) { var L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(2, Math.round(L / seg)); for (var q = 1; q <= n; q++) push({ x: a.x + (b.x - a.x) * q / n, y: a.y + (b.y - a.y) * q / n }); }
        function leaf(ox, oy, a0) { var n = Math.max(20, Math.round(sw * leafR / seg)); for (var q = 1; q <= n; q++) { var aa = a0 + sw * q / n; push({ x: ox + leafR * Math.cos(aa), y: oy + leafR * Math.sin(aa) }); } }   // +270° arc, centre (ox,oy)
        push(VRb);   // which strand is UNDER at each of the 4 crossings (the other strand becomes the bridge on top):
        var aB = arc; straight(VRb, VRt); under.push([aB + leafR - w, aB + leafR + w]);   // VR×HB → right-vertical UNDER
        leaf(cx + gx + leafR, cy - gy - leafR, Math.PI);              // top-right leaf
        var aD = arc; straight(HTr, HTl); under.push([aD + leafR - w, aD + leafR + w]);   // VR×HT → top-horizontal UNDER
        leaf(cx - gx - leafR, cy - gy - leafR, Math.PI / 2);         // top-left leaf
        var aF = arc; straight(VLt, VLb); under.push([aF + leafR - w, aF + leafR + w]);   // VL×HT → left-vertical UNDER
        leaf(cx - gx - leafR, cy + gy + leafR, 0);                   // bottom-left leaf
        var aH = arc; straight(HBl, HBr); under.push([aH + leafR - w, aH + leafR + w]);   // VL×HB → bottom-horizontal UNDER; death at HBr
        var baseLen = arc; pts.reverse();
        return { pts: pts, cannon: c0, under: revUnder(baseLen, under) };
    }
    function genLem(cx, cy, a, b, d0) {   // Gerono figure-8 (lemniscate), opened at the right lobe tip (d0 = how wide the open gap is → pushes death clear of the incoming entrance). pts[0] = death, pts[last] = entrance. Crosses itself once at the centre (cx,cy).
        var pts = [], N = 320, i;
        for (i = 0; i <= N; i++) { var t = d0 + (2 * Math.PI - 2 * d0) * i / N; pts.push({ x: cx + a * Math.cos(t), y: cy + b * Math.sin(t) * Math.cos(t) }); }
        return pts;
    }
    function passArc2(pts, cx, cy) {   // arc-length of the SECOND pass through (cx,cy) (the later of the two crossing passes)
        var best = 0, bd = Infinity, acc = 0, start = Math.floor(pts.length * 0.5), i;
        for (i = 0; i < pts.length; i++) { if (i > 0) acc += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); if (i >= start) { var dx = pts[i].x - cx, dy = pts[i].y - cy, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = acc; } } }
        return best;
    }
    function genDualLem(f) {   // two figure-8s: the bottom one is the TOP one's 180° point-reflection (so the whole field is point-symmetric). Both flattened (b<a) to leave the centre cannon room.
        var o = cen(f), a = f.aw || 190, b = f.bh || 108, voff = f.voff || 116, w = f.underW || CFG.D * 1.2, d0 = f.gap != null ? f.gap : 0.3;
        var top = genLem(o.x, o.y - voff, a, b, d0);
        var bot = top.map(function (p) { return { x: 2 * o.x - p.x, y: 2 * o.y - p.y }; });   // point-reflection through the centre
        var ut = passArc2(top, o.x, o.y - voff), ub = passArc2(bot, o.x, o.y + voff);
        return { loops: [top, bot], under: [[[ut - w, ut + w]], [[ub - w, ub + w]]] };
    }
    function polyRound(wp, r, seg) {   // polyline through waypoints; interior corners rounded (radius r) with a quadratic fillet, straight runs sampled ~every seg px. pts[0] = death, pts[last] = entrance.
        var pts = [], i;
        function push(p) { pts.push(p); }
        function line(a, b, skip) { var L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.round(L / seg)); for (var k = skip ? 1 : 0; k <= n; k++) push({ x: a.x + (b.x - a.x) * k / n, y: a.y + (b.y - a.y) * k / n }); }
        var prev = wp[0]; push(prev);
        for (i = 1; i < wp.length - 1; i++) {
            var cor = wp[i], nxt = wp[i + 1], dix = cor.x - prev.x, diy = cor.y - prev.y, di = Math.hypot(dix, diy) || 1, dox = nxt.x - cor.x, doy = nxt.y - cor.y, dol = Math.hypot(dox, doy) || 1;
            dix /= di; diy /= di; dox /= dol; doy /= dol;
            var rr = Math.min(r, di * 0.5, dol * 0.5), ain = { x: cor.x - dix * rr, y: cor.y - diy * rr }, aout = { x: cor.x + dox * rr, y: cor.y + doy * rr };
            line(prev, ain, true);
            var nf = 8; for (var q = 1; q <= nf; q++) { var t = q / nf, mt = 1 - t; push({ x: mt * mt * ain.x + 2 * mt * t * cor.x + t * t * aout.x, y: mt * mt * ain.y + 2 * mt * t * cor.y + t * t * aout.y }); }
            prev = aout;
        }
        line(prev, wp[wp.length - 1], true);
        return pts;
    }
    function genDuo(f) {   // two offset rounded-square loops (each its own lane/chain), overlapping like the sketch. Each loop is open at one corner → one end is the death core, the other is the off-screen entrance.
        var o = cen(f), h = f.half || 128, r = f.cr || 24, gap = f.gap || 28, sep = f.sep || 58, seg = 6, w = f.underW || CFG.D * 1.3, hs = h - sep;
        function sq(cx, cy) { return { TL: { x: cx - h, y: cy - h }, TR: { x: cx + h, y: cy - h }, BR: { x: cx + h, y: cy + h }, BL: { x: cx - h, y: cy + h } }; }
        var a = sq(o.x - sep, o.y - sep), b = sq(o.x + sep, o.y + sep);
        var loopA = polyRound([{ x: a.TL.x + gap, y: a.TL.y }, a.TR, a.BR, a.BL, { x: a.TL.x, y: a.TL.y + gap }], r, seg);   // upper-left square, open at TL (death on top, entrance up the left)
        var loopB = polyRound([{ x: b.BR.x - gap, y: b.BR.y }, b.BL, b.TL, b.TR, { x: b.BR.x, y: b.BR.y - gap }], r, seg);   // lower-right square, open at BR (death on bottom, entrance down the right)
        function arcAt(pts, x, y) { var best = 0, bd = Infinity, acc = 0; for (var i = 0; i < pts.length; i++) { if (i > 0) acc += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); var dx = pts[i].x - x, dy = pts[i].y - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = acc; } } return best; }
        var caBL = arcAt(loopA, o.x - hs, o.y + hs), cbTR = arcAt(loopB, o.x + hs, o.y - hs);   // loop A goes UNDER at the bottom-left crossing; loop B goes UNDER at the top-right crossing (→ dim + occluded there)
        return { loops: [loopA, loopB], under: [[[caBL - w, caBL + w]], [[cbTR - w, cbTR + w]]] };
    }
    function buryHorizontalRanges(path) {   // arc-ranges where the path runs ~horizontally (|dy| small) — used to tuck the flat runs of a square underground
        var res = [], pts = path.pts, arc = path.arc, inRun = false, s0 = 0, i;
        for (i = 1; i < pts.length; i++) {
            var dx = pts[i].x - pts[i - 1].x, dy = pts[i].y - pts[i - 1].y, horiz = (dx * dx + dy * dy) > 0 && Math.abs(dy) <= Math.abs(dx) * 0.42;
            if (horiz && !inRun) { inRun = true; s0 = arc[i - 1]; }
            else if (!horiz && inRun) { inRun = false; if (arc[i - 1] - s0 > CFG.D * 1.2) res.push([s0, arc[i - 1]]); }
        }
        if (inRun && arc[pts.length - 1] - s0 > CFG.D * 1.2) res.push([s0, arc[pts.length - 1]]);
        return res;
    }
    function pathOf(pts) { var arc = [0], total = 0; for (var i = 1; i < pts.length; i++) { total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); arc.push(total); } return { pts: pts, arc: arc, len: total }; }
    function extendOut(pts, exitAng) {   // continue the source end OFF-SCREEN so balls enter unseen. Normally along its own tangent (smooth, no kink);
        var a = pts[pts.length - 2], b = pts[pts.length - 1], dx = b.x - a.x, dy = b.y - a.y, m = Math.hypot(dx, dy) || 1, step = 8, x = b.x, y = b.y, g = 0;
        dx /= m; dy /= m;
        var tx = dx, ty = dy, bend = 0;             // if exitAng given, gently curve from the tangent toward that fixed heading (e.g. 4 o'clock) over `bend` steps — no kink at the join
        if (exitAng != null) { tx = Math.cos(exitAng); ty = Math.sin(exitAng); bend = 46; }
        while (g++ < 240 && x >= -SRC_EXT && x <= CW + SRC_EXT && y >= -SRC_EXT && y <= CH + SRC_EXT) {
            var t = bend > 0 ? Math.min(1, g / bend) : 1, ux = dx + (tx - dx) * t, uy = dy + (ty - dy) * t, um = Math.hypot(ux, uy) || 1;
            x += ux / um * step; y += uy / um * step; pts.push({ x: x, y: y });
        }
    }
    function buildField(field) {   // → { paths:[{pts,arc,len,under}...], cannon }
        var c0 = cen(field), under = field.under || [], can = { x: c0.x + (field.canDx || 0), y: c0.y + (field.canDy || 0) };   // cannon may be nudged independently of the field
        function make(pts, exitAng, underArc, laneIdx) {
            var baseP = pathOf(pts), baseLen = baseP.len;          // length BEFORE the off-screen lead-in
            if (underArc == null && field.buryHorizontal) underArc = buryHorizontalRanges(baseP);
            extendOut(pts, exitAng);
            var p = pathOf(pts);
            var ur = underArc ? underArc.slice() : under.map(function (u) { return [u[0] * baseLen, u[1] * baseLen]; });   // buried (unshootable) arc ranges — explicit, or field.under given as fractions
            var eu = Array.isArray(field.entryUnder) ? field.entryUnder[laneIdx || 0] : field.entryUnder;   // entryUnder may be a single number (all lanes) or a per-lane array
            if (eu) {   // bury the first `eu` px AFTER a ball pokes onto the screen (measured from the screen edge inward, NOT from the outermost point — the off-screen lead-in can be long)
                var sEdge = baseLen, pe, pp;
                for (pe = p.pts.length - 1; pe >= 0; pe--) { pp = p.pts[pe]; if (pp.x >= 0 && pp.x <= CW && pp.y >= 0 && pp.y <= CH) { sEdge = p.arc[pe]; break; } }
                ur.push([sEdge - eu, p.len]);
            }
            p.under = ur;
            return p;
        }
        if (field.shape === 'dual') { var ph = field.phase != null ? field.phase : -Math.PI / 4; return { paths: [make(genSpiral(field, ph).pts, field.exitAng, null, 0), make(genSpiral(field, ph + Math.PI).pts, field.exitAng2, null, 1)], cannon: can }; }
        if (field.shape === 'triple') { var pt3 = field.phase != null ? field.phase : -Math.PI / 2; return { paths: [0, 1, 2].map(function (k) { return make(genSpiral(field, pt3 + k * 2 * Math.PI / 3).pts, field.exitAng, null, k); }), cannon: can }; }
        if (field.shape === 'infinity') { var gl = genDualLem(field); return { paths: [make(gl.loops[0], 0, gl.under[0], 0), make(gl.loops[1], Math.PI, gl.under[1], 1)], cannon: can }; }
        if (field.shape === 'square') return { paths: [make(genSquare(field, field.phase || 0).pts, field.exitAng)], cannon: can };
        if (field.shape === 'poly') return { paths: [make(genPoly(field, field.phase || 0).pts, field.exitAng)], cannon: can };
        if (field.shape === 'star') { var gs = genStar(field); return { paths: [make(gs.pts, field.exitAng, gs.under)], cannon: can }; }
        if (field.shape === 'clover') { var gc = genClover(field); return { paths: [make(gc.pts, field.exitAng, gc.under)], cannon: can }; }
        if (field.shape === 'duo') { var gd = genDuo(field); return { paths: gd.loops.map(function (pts, i) { return make(pts, undefined, gd.under[i], i); }), cannon: can }; }
        if (field.shape === 'snake') { var g = genSnake(field); return { paths: [make(g.pts)], cannon: g.cannon }; }
        return { paths: [make(genSpiral(field, field.phase || 0).pts, field.exitAng)], cannon: can };
    }
    function buriedS(path, s) { var u = path.under; if (u) for (var i = 0; i < u.length; i++) if (s >= u[i][0] && s <= u[i][1]) return true; return false; }   // ball at arc-length s is underground → unshootable + drawn dim
    function posAt(path, s) {
        if (s > path.len) {   // beyond the off-screen source: extend STRAIGHT along the final tangent — an endless buffer track so chains knocked back past the entrance spread out off-screen instead of piling at one point
            var pts = path.pts, nn = pts.length, pb = pts[nn - 1], pa = pts[nn - 2] || pb, ddx = pb.x - pa.x, ddy = pb.y - pa.y, dln = Math.hypot(ddx, ddy) || 1, ov = s - path.len;
            return { x: pb.x + ddx / dln * ov, y: pb.y + ddy / dln * ov };
        }
        s = s < 0 ? 0 : s;
        var a = path.arc, lo = 0, hi = a.length - 1;
        while (lo < hi) { var mid = (lo + hi) >> 1; if (a[mid] < s) lo = mid + 1; else hi = mid; }
        var i = lo > 0 ? lo - 1 : 0, seg = (a[i + 1] - a[i]) || 1, f = (s - a[i]) / seg;
        var p0 = path.pts[i], p1 = path.pts[i + 1] || p0;
        return { x: p0.x + (p1.x - p0.x) * f, y: p0.y + (p1.y - p0.y) * f };
    }
    function nearestS(path, x, y) {
        var best = 0, bd = Infinity;
        for (var i = 0; i < path.pts.length; i += 2) { var p = path.pts[i], dx = p.x - x, dy = p.y - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = path.arc[i]; } }
        return best;
    }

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
    var canvas, ctx, shell, lanes, shots, cannon, score, over, fx, frame, combo, lastElimFrame, R, CAN = { x: CX, y: CY };
    var mode = 'level', sel = { world: 1, fieldIdx: 0 }, endlessSel = { diff: 'balanced', fieldIdx: 0 }, pending = null, lastResult = null, paused = false, countdown = 0, resultView = false, gameOverAt = 0;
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
        var fb = buildField(field); CAN = fb.cannon;
        frame = 0; combo = 0; lastElimFrame = -999;
        rebuildCandidates();
        shots = []; fx = []; score = 0; over = false;
        var nLanes = fb.paths.length, seedPer = Math.min(CFG.startLen, R.isLevel ? Math.max(1, Math.floor(R.quota / nLanes)) : CFG.startLen);
        R.burstV = R.burst > 0 ? (R.burst / CFG.startBurstTime / nLanes) * CFG.D : 0;   // per-lane creep speed; divided by lane count so the TOTAL burst still pours over startBurstTime regardless of how many lanes
        lanes = [];
        for (var L = 0; L < nLanes; L++) {
            var path = fb.paths[L], head = path.len - seedPer * CFG.D, vals = [];
            for (var i = 0; i < seedPer; i++) { var pos = posAt(path, head + i * CFG.D); vals.push(makeBall(spawnValue(), pos.x, pos.y)); }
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
            for (var qi = 0; qi < qs.length; qi++) { var q = qs[qi]; for (var j = 0; j < q.vals.length; j++) { var b = q.vals[j], sB = q.head + j * CFG.D; if (b.rx < -R0 || b.rx > CW + R0 || b.ry < -R0 || b.ry > CH + R0 || buriedS(lane.path, sB)) continue; var dx = b.rx - x, dy = b.ry - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = { lane: lane, q: q, j: j, s: sB }; } } }
        }
        if (best) best.dist = Math.sqrt(bd);
        return best;
    }
    function insertShot(shot, hit) {
        var lane = hit.lane, q = hit.q, p = shot.v, shotS = nearestS(lane.path, shot.x, shot.y), j = shotS < hit.s ? hit.j : hit.j + 1;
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
                if (lastQ && path.len - backEndS(lastQ) <= CFG.D + feedV / 60 + 2) { var pe = posAt(path, backEndS(lastQ) + CFG.D); lastQ.vals.push(makeBall(spawnValue(), pe.x, pe.y)); }   // tolerate one frame of creep so fast feed keeps appending to the chain instead of fragmenting it
                else { var ps = posAt(path, path.len); qs.push({ vals: [makeBall(spawnValue(), ps.x, ps.y)], head: path.len, imp: 0 }); }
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
            for (qi = 0; qi < qs.length; qi++) { var q = qs[qi]; for (j = 0; j < q.vals.length; j++) { var b = q.vals[j], sB = q.head + j * CFG.D, lp = posAt(path, sB); b.rx += (lp.x - b.rx) * ease; b.ry += (lp.y - b.ry) * ease; if (buriedS(path, sB)) { ctx.globalAlpha = 0.42; drawBall(b.rx, b.ry, b.v, CFG.rBall * (1 + (b.pop || 0) * 0.35)); ctx.globalAlpha = 1; } } }   // (3) ease every ball; underground ones drawn semi-transparent (not hidden)
            if (hasU) for (var ub = 0; ub < path.under.length; ub++) { var b0 = path.under[ub][0], b1 = path.under[ub][1]; if (b1 - b0 <= CFG.D * 3) { var cu = (b0 + b1) / 2, P = posAt(path, cu), co = otherPassArc(path, P, cu); if (co >= 0) drawBridge(path, co, R.field.bridgeW || CFG.D, accent); } }   // (4) crossings: deck the UPPER strand over (bridgeW = deck half-length; raise it for shallow crossings) → partially covers the semi-transparent ball
            var d0 = posAt(path, 0); ctx.fillStyle = 'rgba(239,68,68,0.9)'; ctx.beginPath(); ctx.arc(d0.x, d0.y, pr, 0, 7); ctx.fill();   // (5) death core
            for (qi = 0; qi < qs.length; qi++) { var qB = qs[qi]; for (j = 0; j < qB.vals.length; j++) { var bb = qB.vals[j], sBB = qB.head + j * CFG.D; if (!buriedS(path, sBB)) drawBall(bb.rx, bb.ry, bb.v, CFG.rBall * (1 + (bb.pop || 0) * 0.35)); } }   // (6) surface balls — top
        }
        if (R.field.shape === 'duo' && lanes.length >= 2) {   // Duo interlock: redraw lane A's road + balls OVER lane B at the top-right crossing (lane B is drawn last so it already sits over at the bottom-left crossing)
            var fo = cen(R.field), h2 = R.field.half || 140, sp2 = R.field.sep || 50, la = lanes[0], coA = nearestS(la.path, fo.x + h2 - sp2, fo.y + sp2 - h2);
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
        var r = canvas.getBoundingClientRect();
        var x = (clientX - r.left) / r.width * CW, y = (clientY - r.top) / r.height * CH;
        cannon.aim = Math.atan2(y - CAN.y, x - CAN.x);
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
    function fbOf(fi) { return fbCache[fi] || (fbCache[fi] = buildField(DATA.FIELDS[fi])); }   // built field cached for the picker thumbnails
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
        var d0 = posAt(built.paths[0], 0); g.fillStyle = '#ef4444'; g.beginPath(); g.arc(d0.x * sc, d0.y * sc, Math.max(2, 4 * sc), 0, 7); g.fill();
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
            ok.addEventListener('click', function () { resultView = false; lastResult = null; renderPanel(); });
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
    function startLevel(w, f) { sel = { world: w, fieldIdx: f }; pending = { kind: 'level', world: w, fieldIdx: f }; lastResult = null; resultView = false; paused = false; newGame(); hidePanel(); shell.start(); refreshBest(); syncFF(); }
    function startEndless() { pending = { kind: 'endless', diff: endlessSel.diff, fieldIdx: endlessSel.fieldIdx }; lastResult = null; resultView = false; paused = false; newGame(); hidePanel(); shell.start(); refreshBest(); syncFF(); }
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
        canvas = $('stage'); canvas.width = CW * DPR; canvas.height = CH * DPR;
        ctx = canvas.getContext('2d'); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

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
            mode: function () { return mode === 'level' ? ('L' + sel.world + '-' + DATA.level(sel.world, sel.fieldIdx).label) : ('E-' + endlessSel.diff + '-' + ((DATA.FIELDS[endlessSel.fieldIdx] || {}).id || '?')); },   // levels: one record per level (L<world>-<label>, label defaults to the level number); endless: one per (style, field) (E-<style>-<fieldId>)
            update: update, render: render,
            reset: newGame,
            restartToReady: true,
            canRestart: function () { return (shell ? shell.isPlaying() : false) || paused; },   // Restart is only usable WHILE playing (or paused) — never on the level/field select or the result screen
            onIdle: function () { paused = false; syncFF(); showPanel(); },   // Restart goes back to the level/field select
            onPause: function () { paused = true; syncFF(); showPanel(); },
            onResume: function () { paused = false; syncFF(); hidePanel(); },
            onGameOver: function (result) { paused = false; speed = 1; syncFF(); var win = !!(result && result.win); lastResult = { win: win, level: R.isLevel, score: result ? result.score : score, earned: !R.isLevel ? earnEndless() : win ? keepClear() : [] }; resultView = true; gameOverAt = Date.now(); showPanel(); },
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
