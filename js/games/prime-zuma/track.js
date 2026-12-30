/* Prime Zuma's tracks: a field of prime-zuma-levels.js laid out as the way its balls roll. Pure geometry
 * on the W × H board, in px (tools/prime-zuma/track-check.js).
 *   build(field)          { paths, cannon }: one path a lane, from the death end to beyond the screen's edge
 *   at(path, s)           the point `s` px along a path; past its end the last direction goes on
 *   buried(path, s)       whether a ball there is underground: dimmed, and no shot reaches it
 *   nearest(path, x, y)   how far along the path the point closest to x, y is */
(function (root, factory) {
    'use strict';
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.PrimeZumaTrack = api;
})(typeof window === 'object' ? window : globalThis, function () {
    'use strict';
    var CW = 460, CH = 460, CX = CW / 2, CY = CH / 2;
    var D = 27;          // a ball's diameter: how far apart they roll

    // ---------------- path shapes → polyline + cannon (one path per call; a field can build several) ----------------
    var SRC_EXT = 44;    // how far the source end must sit BEYOND the screen edge so the spawn point is safely out of view
    function centre(f) { return { x: CX + (f.ox || 0), y: CY + (f.oy || 0) }; }   // field centre (optionally nudged off canvas-centre for visual balance)
    function genSpiral(f, phase) {   // mirror:true flips left↔right (⇒ reverses the winding handedness, CCW↔CW)
        phase = phase || 0;
        var c0 = centre(f), mir = f.mirror ? -1 : 1, steps = 2400, thetaMax = f.turns * 2 * Math.PI, pts = [];
        for (var i = 0; i <= steps; i++) { var th = thetaMax * i / steps, r = f.Rin + (f.Rout - f.Rin) * (th / thetaMax); pts.push({ x: c0.x + mir * r * Math.cos(th + phase), y: c0.y + r * Math.sin(th + phase) }); }
        return { pts: pts, cannon: c0 };   // pts[0] = innermost = death
    }
    function genSquare(f, phase) {   // smooth rounded square (squircle, exponent n) — no hard 90° corners; phase rotates the whole square (e.g. entrance to the top-right)
        phase = phase || 0;
        var c0 = centre(f), mir = f.mirror ? -1 : 1, steps = 2600, thetaMax = f.turns * 2 * Math.PI, e = 2 / (f.n || 3.0), pts = [];
        for (var i = 0; i <= steps; i++) {
            var tt = thetaMax * i / steps, th = tt + phase, r = f.Rin + (f.Rout - f.Rin) * (tt / thetaMax), c = Math.cos(th), s = Math.sin(th);
            pts.push({ x: c0.x + mir * r * (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), e), y: c0.y + r * (s < 0 ? -1 : 1) * Math.pow(Math.abs(s), e) });
        }
        return { pts: pts, cannon: c0 };
    }
    function genPoly(f, phase) {   // a smooth n-sided (rounded) spiral via an n-fold radius modulation; sides:3 → triangle style
        phase = phase || 0;
        var c0 = centre(f), mir = f.mirror ? -1 : 1, sides = f.sides || 3, amp = f.polyAmp != null ? f.polyAmp : 0.17, steps = 2600, thetaMax = f.turns * 2 * Math.PI, pts = [];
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
        var c0 = centre(f), mir = f.mirror ? -1 : 1, Rs = f.Rstar || 214, rot = (f.phase != null ? f.phase : -Math.PI / 2), rFil = f.tipR || 30, w = f.underW || D * 1.3, seg = 6;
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
        var c0 = centre(f), cx = c0.x, cy = c0.y, gx = f.gx || 50, gy = f.gy || 50, leafR = f.leafR || 76, w = f.underW || D * 1.3, seg = 6;   // line overhang beyond the crossings = leafR ⇒ each 270° leaf is tangent to its two lines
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
        var o = centre(f), a = f.aw || 190, b = f.bh || 108, voff = f.voff || 116, w = f.underW || D * 1.2, d0 = f.gap != null ? f.gap : 0.3;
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
        var o = centre(f), h = f.half || 128, r = f.cr || 24, gap = f.gap || 28, sep = f.sep || 58, seg = 6, w = f.underW || D * 1.3, hs = h - sep;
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
            else if (!horiz && inRun) { inRun = false; if (arc[i - 1] - s0 > D * 1.2) res.push([s0, arc[i - 1]]); }
        }
        if (inRun && arc[pts.length - 1] - s0 > D * 1.2) res.push([s0, arc[pts.length - 1]]);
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
    function build(field) {   // → { paths:[{pts,arc,len,under}...], cannon }
        var c0 = centre(field), under = field.under || [], can = { x: c0.x + (field.canDx || 0), y: c0.y + (field.canDy || 0) };   // cannon may be nudged independently of the field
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
    function buried(path, s) { var u = path.under; if (u) for (var i = 0; i < u.length; i++) if (s >= u[i][0] && s <= u[i][1]) return true; return false; }   // ball at arc-length s is underground → unshootable + drawn dim
    function at(path, s) {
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
    function nearest(path, x, y) {
        var best = 0, bd = Infinity;
        for (var i = 0; i < path.pts.length; i += 2) { var p = path.pts[i], dx = p.x - x, dy = p.y - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = path.arc[i]; } }
        return best;
    }

    return { W: CW, H: CH, D: D, centre: centre, build: build, at: at, buried: buried, nearest: nearest };
});
