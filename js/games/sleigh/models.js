/**
 * Sleigh Express — low-poly models for js/games/sleigh/gl.js.
 *
 * Everything is built from a handful of shapes (boxes, spheres, cylinders, cones,
 * stars) into one vertex format: position(3) normal(3) colour(3) emissive(1) kind(1),
 * where kind 1 marks a window and 2 a door wreath (both warm up once a house is
 * served). Models face −z, toward the oncoming sleigh, in their own local space; the
 * renderer places them. Sizes match the collision shapes in world.js and
 * bosses.js, so what looks solid is solid.
 */
(function () {
    'use strict';
    const K = window.SleighWorld.constants;

    function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
    function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
    function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
    function hex(c) { return [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255); }
    function seeded(seed) { let n = Math.floor(Math.abs(seed)) % 2147483647 || 7; return () => { n = (n * 16807) % 2147483647; return n / 2147483647; }; }

    function Mesh() { this.v = []; }
    Mesh.prototype.tri = function (a, b, c, color, emi, kind, n) {
        n = n || norm(cross(sub(b, a), sub(c, a)));
        const col = typeof color === 'string' ? hex(color) : color;
        [a, b, c].forEach(p => this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], emi || 0, kind || 0));
        return this;
    };
    Mesh.prototype.quad = function (a, b, c, d, color, emi, kind, n) { return this.tri(a, b, c, color, emi, kind, n).tri(a, c, d, color, emi, kind, n); };
    Mesh.prototype.box = function (x0, y0, z0, x1, y1, z1, color, emi, kind) {
        this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], color, emi, kind, [0, 0, -1]);
        this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, emi, kind, [0, 0, 1]);
        this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color, emi, kind, [-1, 0, 0]);
        this.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], color, emi, kind, [1, 0, 0]);
        this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], color, emi, kind, [0, 1, 0]);
        this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color, emi, kind, [0, -1, 0]);
        return this;
    };
    // Upright cone (or tapered cylinder if r1 > 0) around (x, z) from y0 to y1.
    Mesh.prototype.cone = function (x, y0, z, r, y1, sides, color, emi, r1) {
        const top = r1 || 0;
        for (let i = 0; i < sides; i++) {
            const a = i / sides * Math.PI * 2, b = (i + 1) / sides * Math.PI * 2, m = (a + b) / 2;
            const n = norm([Math.cos(m), (r - top) / (y1 - y0), Math.sin(m)]);
            const p0 = [x + Math.cos(a) * r, y0, z + Math.sin(a) * r], p1 = [x + Math.cos(b) * r, y0, z + Math.sin(b) * r];
            if (top) this.quad(p0, p1, [x + Math.cos(b) * top, y1, z + Math.sin(b) * top], [x + Math.cos(a) * top, y1, z + Math.sin(a) * top], color, emi, 0, n);
            else this.tri(p0, [x, y1, z], p1, color, emi, 0, n);
            if (top) this.tri([x, y1, z], [x + Math.cos(a) * top, y1, z + Math.sin(a) * top], [x + Math.cos(b) * top, y1, z + Math.sin(b) * top], color, emi, 0, [0, 1, 0]);
            this.tri([x, y0, z], p0, p1, color, emi, 0, [0, -1, 0]);
        }
        return this;
    };
    // Cylinder or cone lying along z from z0 to z1 (radius r0 → r1) around (x, y).
    Mesh.prototype.tube = function (x, y, z0, z1, r0, r1, sides, color, emi) {
        for (let i = 0; i < sides; i++) {
            const a = i / sides * Math.PI * 2, b = (i + 1) / sides * Math.PI * 2, m = (a + b) / 2;
            const n = norm([Math.cos(m), Math.sin(m), (r0 - r1) / (z1 - z0)]);
            this.quad([x + Math.cos(a) * r0, y + Math.sin(a) * r0, z0], [x + Math.cos(b) * r0, y + Math.sin(b) * r0, z0],
                [x + Math.cos(b) * r1, y + Math.sin(b) * r1, z1], [x + Math.cos(a) * r1, y + Math.sin(a) * r1, z1], color, emi, 0, n);
            this.tri([x, y, z0], [x + Math.cos(a) * r0, y + Math.sin(a) * r0, z0], [x + Math.cos(b) * r0, y + Math.sin(b) * r0, z0], color, emi, 0, [0, 0, -1]);
            if (r1) this.tri([x, y, z1], [x + Math.cos(a) * r1, y + Math.sin(a) * r1, z1], [x + Math.cos(b) * r1, y + Math.sin(b) * r1, z1], color, emi, 0, [0, 0, 1]);
        }
        return this;
    };
    // Sphere or ellipsoid; `paint(i, j)` may colour each facet (i around, j down).
    Mesh.prototype.sphere = function (x, y, z, r, color, emi, scale, paint, seg, rings) {
        const s = scale || [1, 1, 1], S = seg || 10, R = rings || 7;
        const dir = (t, p) => [Math.sin(t) * Math.cos(p), Math.cos(t), Math.sin(t) * Math.sin(p)];
        const at = d => [x + d[0] * r * s[0], y + d[1] * r * s[1], z + d[2] * r * s[2]];
        for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) {
            const t0 = Math.PI * j / R, t1 = Math.PI * (j + 1) / R, p0 = Math.PI * 2 * i / S, p1 = Math.PI * 2 * (i + 1) / S;
            const c = paint ? paint(i, j) : color, n = norm(dir((t0 + t1) / 2, (p0 + p1) / 2));
            this.quad(at(dir(t0, p0)), at(dir(t0, p1)), at(dir(t1, p1)), at(dir(t1, p0)), c, emi, 0, [n[0] / s[0], n[1] / s[1], n[2] / s[2]]);
        }
        return this;
    };
    // Packed snow (or a lump of coal): a ball whose surface rises and dips gently, by up
    // to `amp` of r (the same at shared corners and still at the poles, so it stays
    // whole), its facets in a few close `colors` picked at random by `seed`. `inward`
    // keeps it within r (for things whose collision is that sphere).
    Mesh.prototype.snow = function (x, y, z, r, o) {
        const S = o.seg || 16, R = o.rings || 10, s = o.scale || [1, 1, 1], amp = o.amp == null ? 0.04 : o.amp, k = o.seed || 1;
        const colors = o.colors || ['#f4f7fc', '#eaf0f8', '#fbfdff', '#e3ebf5'];
        const lift = (t, p) => 1 + amp * Math.sin(t) * (Math.sin(3 * t + k) * Math.cos(2 * p + 1.7 * k) + 0.6 * Math.sin(5 * p + 2 * t + 2.3 * k)) / 1.6 - (o.inward ? amp : 0);
        const at = (t, p) => { const l = r * lift(t, p); return [x + Math.sin(t) * Math.cos(p) * l * s[0], y + Math.cos(t) * l * s[1], z + Math.sin(t) * Math.sin(p) * l * s[2]]; };
        const pick = (i, j) => { const v = Math.sin(i * 12.9898 + j * 78.233 + k * 37.719) * 43758.5453; return colors[Math.floor((v - Math.floor(v)) * colors.length)]; };
        for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) {
            const t0 = Math.PI * j / R, t1 = Math.PI * (j + 1) / R, p0 = Math.PI * 2 * i / S, p1 = Math.PI * 2 * (i + 1) / S;
            const a = at(t0, p0), b = at(t0, p1), c = at(t1, p1), d = at(t1, p0);
            let n = norm(cross(sub(c, a), sub(d, b)));
            const mid = [(a[0] + c[0]) / 2 - x, (a[1] + c[1]) / 2 - y, (a[2] + c[2]) / 2 - z];
            if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0) n = [-n[0], -n[1], -n[2]];
            this.quad(a, b, c, d, pick(i, j), o.emi || 0, 0, n);
        }
        return this;
    };
    // A body lofted through cross-sections along its length: each an ellipse ({ x, y, z,
    // rx, ry }) square to z, joined facet by facet; `paint(k, i, a)` colours the facet
    // between sections k and k + 1 at angle a round it (0 on top, π underneath).
    Mesh.prototype.loft = function (secs, sides, paint, emi) {
        const n = sides || 12, at = (s, i) => { const a = i / n * Math.PI * 2; return [s.x + Math.sin(a) * s.rx, s.y + Math.cos(a) * s.ry, s.z]; };
        for (let k = 0; k + 1 < secs.length; k++) for (let i = 0; i < n; i++) {
            const a = at(secs[k], i), b = at(secs[k], i + 1), c = at(secs[k + 1], i + 1), d = at(secs[k + 1], i), mid = (i + 0.5) / n * Math.PI * 2;
            let nn = norm(cross(sub(c, a), sub(d, b)));
            if (nn[0] * Math.sin(mid) + nn[1] * Math.cos(mid) < 0) nn = [-nn[0], -nn[1], -nn[2]];
            this.quad(a, b, c, d, paint(k, i, mid), emi || 0, 0, nn);
        }
        return this;
    };
    // A tapered round limb from a (radius r0) to b (r1), at any angle.
    Mesh.prototype.limb = function (a, b, r0, r1, sides, color, emi) {
        const d = sub(b, a), len = Math.hypot(d[0], d[1], d[2]) || 1, dn = norm(d), up = Math.abs(dn[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
        const u = norm(cross(dn, up)), v = cross(u, dn), n = sides || 8, slope = (r0 - r1) / len;
        const dir = t => [u[0] * Math.cos(t) + v[0] * Math.sin(t), u[1] * Math.cos(t) + v[1] * Math.sin(t), u[2] * Math.cos(t) + v[2] * Math.sin(t)];
        const at = (p, r, t) => { const q = dir(t); return [p[0] + q[0] * r, p[1] + q[1] * r, p[2] + q[2] * r]; };
        for (let i = 0; i < n; i++) {
            const t0 = i / n * Math.PI * 2, t1 = (i + 1) / n * Math.PI * 2, q = dir((t0 + t1) / 2);
            this.quad(at(a, r0, t0), at(a, r0, t1), at(b, r1, t1), at(b, r1, t0), color, emi, 0, norm([q[0] + dn[0] * slope, q[1] + dn[1] * slope, q[2] + dn[2] * slope]));
        }
        return this;
    };
    // An ice crystal: a four-sided spike on a diamond base of half-width w at p, its tip h
    // up and `lean` back along z.
    Mesh.prototype.shard = function (p, h, w, lean, color, emi) {
        const tip = [p[0], p[1] + h, p[2] + lean], base = [[-w, 0, 0], [0, 0, -w * 1.4], [w, 0, 0], [0, 0, w * 1.4]].map(o => [p[0] + o[0], p[1] + o[1], p[2] + o[2]]);
        for (let i = 0; i < 4; i++) {
            const a = base[i], b = base[(i + 1) % 4], out = [(a[0] + b[0]) / 2 - p[0], 0.3, (a[2] + b[2]) / 2 - p[2]];
            let n = norm(cross(sub(b, a), sub(tip, a)));
            if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = [-n[0], -n[1], -n[2]];
            this.tri(a, b, tip, color, emi, 0, n);
        }
        return this;
    };
    // A rounded box (superellipsoid) of half-size (hx, hy, hz): `eps` 1 is an ellipsoid,
    // smaller squares it off into flat faces with soft edges. Faceted, normals per facet.
    Mesh.prototype.blob = function (x, y, z, hx, hy, hz, color, emi, eps, seg, rings) {
        const S = seg || 12, R = rings || 8, e = eps == null ? 0.55 : eps;
        const f = v => Math.sign(v) * Math.pow(Math.abs(v), e);
        const at = (t, p) => [x + hx * f(Math.sin(t)) * f(Math.cos(p)), y + hy * f(Math.cos(t)), z + hz * f(Math.sin(t)) * f(Math.sin(p))];
        for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) {
            const t0 = Math.PI * j / R, t1 = Math.PI * (j + 1) / R, p0 = Math.PI * 2 * i / S, p1 = Math.PI * 2 * (i + 1) / S;
            const a = at(t0, p0), b = at(t0, p1), c = at(t1, p1), d = at(t1, p0);
            let n = norm(cross(sub(c, a), sub(d, b)));
            const mid = [(a[0] + c[0]) / 2 - x, (a[1] + c[1]) / 2 - y, (a[2] + c[2]) / 2 - z];
            if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0) n = [-n[0], -n[1], -n[2]];
            this.quad(a, b, c, d, color, emi, 0, n);
        }
        return this;
    };
    // A flat five-pointed star facing −z, centred on (x, y, z), with a little depth.
    Mesh.prototype.star = function (x, y, z, r, color, emi) {
        const pts = [];
        for (let i = 0; i < 10; i++) {
            const a = Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.42 : r;
            pts.push([x + Math.cos(a) * rad, y + Math.sin(a) * rad]);
        }
        [z - 0.12, z + 0.12].forEach((zz, side) => {
            for (let i = 0; i < 10; i++) {
                const a = pts[i], b = pts[(i + 1) % 10];
                this.tri([x, y, zz + (side ? 0.1 : -0.1)], [a[0], a[1], zz], [b[0], b[1], zz], color, emi, 0, [0, 0, side ? 1 : -1]);
            }
        });
        return this;
    };
    // A thin straight bar from a to b (square section `w`), for sticks, ropes and swords.
    Mesh.prototype.bar = function (a, b, w, color, emi) {
        const d = norm(sub(b, a)), up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
        const u = norm(cross(d, up)), v = cross(u, d), h = w / 2;
        const c = (p, su, sv) => [p[0] + (u[0] * su + v[0] * sv) * h, p[1] + (u[1] * su + v[1] * sv) * h, p[2] + (u[2] * su + v[2] * sv) * h];
        [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]].forEach(q => {
            this.quad(c(a, q[0], q[1]), c(b, q[0], q[1]), c(b, q[2], q[3]), c(a, q[2], q[3]), color, emi, 0, norm([(u[0] * (q[0] + q[2]) + v[0] * (q[1] + q[3])), (u[1] * (q[0] + q[2]) + v[1] * (q[1] + q[3])), (u[2] * (q[0] + q[2]) + v[2] * (q[1] + q[3]))]));
        });
        return this;
    };

    // ---------------- Town ----------------
    const SNOW = '#e8eef7', ROOF_TRIM = '#2b2433', BRICK = '#7a4038';
    // A tall block reads as a high-rise: stone corner piers, a band every three floors and
    // a dark glass lobby, all flush with the walls so the shape matches its collision box.
    const STONE = '#c3c9d6';
    function highRise(m, b, xc) {
        const p = 0.4;
        [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]].forEach(([x, z]) => m.box(x - p / 2, 0, z - p / 2, x + p / 2, b.eave, z + p / 2, STONE));
        for (let y = 1.3 + 2.3 * 3 - 0.45; y < b.eave - 1; y += 2.3 * 3) m.box(b.x0 - 0.06, y, b.z0 - 0.06, b.x1 + 0.06, y + 0.22, b.z1 + 0.06, STONE);
        m.quad([b.x0 + 0.3, 0.05, b.z0 - 0.06], [b.x1 - 0.3, 0.05, b.z0 - 0.06], [b.x1 - 0.3, 2.4, b.z0 - 0.06], [b.x0 + 0.3, 2.4, b.z0 - 0.06], '#24304a');
        m.quad([xc - 0.8, 0.05, b.z0 - 0.08], [xc + 0.8, 0.05, b.z0 - 0.08], [xc + 0.8, 2.1, b.z0 - 0.08], [xc - 0.8, 2.1, b.z0 - 0.08], '#ffd27a', 0.8);
    }
    function building(b) {
        const m = new Mesh(), xc = (b.x0 + b.x1) / 2, rand = seeded(b.seed), tall = b.kind === 'apartment' && b.eave >= 12;
        m.box(b.x0, 0, b.z0, b.x1, b.eave, b.z1, b.color);
        const door = b.kind === 'cottage' || b.kind === 'townhouse' || b.kind === 'church';
        const lit = tall ? 0.3 : 0.15;
        const pane = (a, b2, c, d) => rand() < lit ? m.quad(a, b2, c, d, '#ffd27a', 0.85, 1) : m.quad(a, b2, c, d, '#1d2740', 0, 1);
        if (tall) highRise(m, b, xc);
        // Windows on the front (facing the oncoming sleigh) and both sides; the door on the front.
        for (let y = 1.3; y + 1.0 < b.eave - 0.3; y += 2.3) {
            for (let x = b.x0 + 0.9; x + 0.9 < b.x1 - 0.5; x += 1.9) {
                if ((door && y < 2.4 && Math.abs(x + 0.45 - xc) < 1.3) || (tall && y < 2.4)) continue;
                pane([x, y, b.z0 - 0.04], [x + 0.9, y, b.z0 - 0.04], [x + 0.9, y + 1.05, b.z0 - 0.04], [x, y + 1.05, b.z0 - 0.04]);
            }
            for (let z = b.z0 + 0.9; z + 0.9 < b.z1 - 0.5; z += 1.9) {
                [b.x0 - 0.04, b.x1 + 0.04].forEach(x => pane([x, y, z], [x, y, z + 0.9], [x, y + 1.05, z + 0.9], [x, y + 1.05, z]));
            }
        }
        if (door) {
            m.quad([xc - 0.55, 0, b.z0 - 0.05], [xc + 0.55, 0, b.z0 - 0.05], [xc + 0.55, 2.1, b.z0 - 0.05], [xc - 0.55, 2.1, b.z0 - 0.05], '#3a2a26');
            m.quad([xc - 0.35, 2.25, b.z0 - 0.07], [xc + 0.35, 2.25, b.z0 - 0.07], [xc + 0.35, 2.95, b.z0 - 0.07], [xc - 0.35, 2.95, b.z0 - 0.07], '#3a2a26', 0, 2);
        }
        if (b.roof === 'gable') {
            const top = b.eave + b.roofH, z0 = b.z0 - 0.3, z1 = b.z1 + 0.3;
            m.quad([b.x0 - 0.3, b.eave - 0.1, z0], [xc, top, z0], [xc, top, z1], [b.x0 - 0.3, b.eave - 0.1, z1], SNOW, 0, 0, norm([-b.roofH, xc - b.x0, 0]));
            m.quad([b.x1 + 0.3, b.eave - 0.1, z0], [xc, top, z0], [xc, top, z1], [b.x1 + 0.3, b.eave - 0.1, z1], SNOW, 0, 0, norm([b.roofH, b.x1 - xc, 0]));
            m.tri([b.x0, b.eave, b.z0], [xc, top, b.z0], [b.x1, b.eave, b.z0], b.color, 0, 0, [0, 0, -1]);
            m.tri([b.x0, b.eave, b.z1], [xc, top, b.z1], [b.x1, b.eave, b.z1], b.color, 0, 0, [0, 0, 1]);
            m.box(b.x0 - 0.35, b.eave - 0.3, z0, b.x0 - 0.05, b.eave - 0.05, z1, ROOF_TRIM);
            m.box(b.x1 + 0.05, b.eave - 0.3, z0, b.x1 + 0.35, b.eave - 0.05, z1, ROOF_TRIM);
        } else m.box(b.x0 - 0.1, b.eave, b.z0 - 0.1, b.x1 + 0.1, b.eave + 0.3, b.z1 + 0.1, SNOW);
        b.chimneys.forEach(c => {
            m.box(c.x - K.CHIMNEY, c.base - 0.6, c.z - K.CHIMNEY, c.x + K.CHIMNEY, c.top, c.z + K.CHIMNEY, c.smoke ? '#4a3634' : BRICK);
            m.box(c.x - 0.68, c.top - 0.05, c.z - 0.68, c.x + 0.68, c.top + 0.2, c.z + 0.68, c.smoke ? '#6d625f' : SNOW);
            m.quad([c.x - 0.42, c.top + 0.21, c.z - 0.42], [c.x + 0.42, c.top + 0.21, c.z - 0.42], [c.x + 0.42, c.top + 0.21, c.z + 0.42], [c.x - 0.42, c.top + 0.21, c.z + 0.42],
                c.smoke ? '#ff6a2a' : '#140d0d', c.smoke ? 0.9 : 0, 0, [0, 1, 0]);
        });
        return m;
    }
    function pillar(p) {
        const m = new Mesh(), x = p.x, z = p.z, rand = seeded(x * 977 + z * 131 + 7);
        if (p.kind === 'spire') {
            // A square tower up to 7 below the tip, then a pyramid (world.js pillarHalfAt).
            const top = p.top, base = top - 7;
            m.box(x - 1.2, 6, z - 1.2, x + 1.2, base, z + 1.2, '#9c8f84');
            const c = [[x - 1.2, base, z - 1.2], [x + 1.2, base, z - 1.2], [x + 1.2, base, z + 1.2], [x - 1.2, base, z + 1.2]];
            for (let i = 0; i < 4; i++) m.tri(c[i], [x, top, z], c[(i + 1) % 4], '#3a2f45');
            m.box(x - 0.07, top, z - 0.07, x + 0.07, top + 1.5, z + 0.07, '#e3be6a', 0.7);
            m.box(x - 0.45, top + 0.8, z - 0.07, x + 0.45, top + 0.95, z + 0.07, '#e3be6a', 0.7);
            m.quad([x - 0.5, base - 4, z - 1.24], [x + 0.5, base - 4, z - 1.24], [x + 0.5, base - 2.4, z - 1.24], [x - 0.5, base - 2.4, z - 1.24], '#ffd27a', 0.8);
        } else if (p.kind === 'tree') {
            // A giant pine tapering from 3.2 across at the ground to nothing at p.top.
            const s = p.top / 22;
            m.box(x - 0.5, 0, z - 0.5, x + 0.5, 2.5 * s, z + 0.5, '#5a3d28');
            [[2, 3.2, 10], [7.5, 2.5, 15], [12.5, 1.8, 19], [16.5, 1.1, 22]].forEach(t => m.cone(x, t[0] * s, z, t[1], t[2] * s, 9, '#1f5a3d'));
            const bulbs = ['#ff5f5f', '#ffd45c', '#6cb6ff', '#62d98f', '#ff9ad5'];
            for (let i = 0; i < 46; i++) {
                const y = (2.5 + rand() * 17) * s, a = rand() * Math.PI * 2, r = 3.2 * (1 - y / p.top) + 0.1;
                const bx = x + Math.cos(a) * r, bz = z + Math.sin(a) * r;
                m.box(bx - 0.17, y - 0.17, bz - 0.17, bx + 0.17, y + 0.17, bz + 0.17, bulbs[i % bulbs.length], 1);
            }
            m.star(x, p.top + 1, z, 1.3, '#ffd04a', 1);
        } else if (p.kind === 'tower') {
            const h = p.half;
            m.box(x - h, 0, z - h, x + h, p.top, z + h, '#3b4560');
            for (let y = 1.5; y < p.top - 1.5; y += 2.2) {
                for (let k = -h + 0.6; k < h - 0.9; k += 1.4) {
                    const lit = rand() < 0.25, col = lit ? '#ffd27a' : '#1b2338', e = lit ? 0.85 : 0;
                    m.quad([x + k, y, z - h - 0.04], [x + k + 0.8, y, z - h - 0.04], [x + k + 0.8, y + 1.1, z - h - 0.04], [x + k, y + 1.1, z - h - 0.04], col, e);
                    [x - h - 0.04, x + h + 0.04].forEach(wx => m.quad([wx, y, z + k], [wx, y, z + k + 0.8], [wx, y + 1.1, z + k + 0.8], [wx, y + 1.1, z + k], col, e));
                }
            }
            m.box(x - h - 0.1, p.top, z - h - 0.1, x + h + 0.1, p.top + 0.3, z + h + 0.1, SNOW);
            m.box(x - 0.25, p.top + 0.3, z - 0.25, x + 0.25, p.top + 0.8, z + 0.25, '#ff4040', 1);
        } else {
            const h = 0.4;
            [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(c => m.box(x + c[0] * h - 0.06, 0, z + c[1] * h - 0.06, x + c[0] * h + 0.06, p.top, z + c[1] * h + 0.06, '#c6ccd8'));
            for (let y = 2; y < p.top; y += 3) m.box(x - h - 0.06, y, z - h - 0.06, x + h + 0.06, y + 0.22, z + h + 0.06, Math.floor(y / 3) % 2 ? '#d84a4a' : '#e9edf4');
            [p.top * 0.5, p.top].forEach(y => m.box(x - 0.22, y, z - 0.22, x + 0.22, y + 0.45, z + 0.22, '#ff4040', 1));
        }
        return m;
    }

    // ---------------- Sleighs ----------------
    const SANTA = { body: '#c8333b', trim: '#e3be6a', coat: '#d63c3f', face: '#f2d2b6', white: '#f6f6f6', sack: '#7a5434', deer: '#8b5a3c', legs: '#6b4530', antler: '#c9a77a', nose: '#ff4b4b' };
    // The sleigh, its reindeer and (unless `santa` is false, for the first-person view,
    // where the camera sits in his seat) Santa and his sack.
    function sleigh(c, santa) {
        const m = new Mesh();
        [-1, 1].forEach(s => {
            m.box(s * 0.68, -0.72, -1.5, s * 0.8, -0.6, 1.3, c.trim);
            m.box(s * 0.68, -0.6, 1.2, s * 0.8, -0.05, 1.34, c.trim);
            m.box(s * 0.7, -0.6, -0.95, s * 0.78, -0.38, -0.85, c.trim);
            m.box(s * 0.7, -0.6, 0.6, s * 0.78, -0.38, 0.7, c.trim);
            m.box(s * 0.28, 0.17, 1.1, s * 0.32, 0.21, 2.3, c.trim);
        });
        m.box(-0.85, -0.4, -1.4, 0.85, 0.25, 0.9, c.body);
        m.box(-0.85, -0.1, 0.9, 0.85, 0.35, 1.15, c.body);
        m.box(-0.85, 0.25, -1.4, 0.85, 0.95, -1.05, c.body);
        m.box(-0.87, 0.18, -1.42, 0.87, 0.27, 1.17, c.trim);
        if (santa !== false) {
            m.box(-0.75, 0.25, -1.3, -0.05, 1.2, -0.55, c.sack);
            m.box(-0.05, 0.25, -0.95, 0.75, 1.05, -0.25, c.coat);
            m.box(-0.07, 0.45, -0.97, 0.77, 0.58, -0.23, '#2a1f22');
            m.box(0.1, 1.05, -0.8, 0.6, 1.45, -0.35, c.face);
            m.box(0.1, 0.85, -0.37, 0.6, 1.2, -0.25, c.white);
            m.box(0.12, 1.45, -0.78, 0.58, 1.72, -0.37, c.coat);
            m.box(0.08, 1.42, -0.82, 0.62, 1.53, -0.33, c.white);
            m.box(0.28, 1.75, -0.62, 0.42, 1.89, -0.48, c.white);
        }
        m.box(-0.32, -0.15, 2.2, 0.32, 0.4, 3.25, c.deer);
        [[-0.28, 2.3], [0.16, 2.3], [-0.28, 3.05], [0.16, 3.05]].forEach(p => m.box(p[0], -0.75, p[1], p[0] + 0.12, -0.15, p[1] + 0.12, c.legs));
        m.box(-0.15, 0.3, 3.05, 0.15, 0.85, 3.3, c.deer);
        m.box(-0.2, 0.7, 3.2, 0.2, 1.0, 3.6, c.deer);
        m.box(-0.09, 0.78, 3.58, 0.09, 0.93, 3.7, c.nose, 1);
        [-1, 1].forEach(s => {
            m.box(s * 0.24, 1.0, 3.25, s * 0.32, 1.42, 3.33, c.antler);
            m.box(s * 0.24, 1.26, 3.25, s * 0.46, 1.32, 3.33, c.antler);
        });
        return m;
    }

    // ---------------- Birds and aircraft ----------------
    // Each bird: a body mesh and one wing (drawn twice, mirrored, flapping). Saturated
    // colours with a little glow, never plain white or black, which vanish into the
    // snow and the night sky.
    const EAGLE = { back: '#6e4526', breast: '#9a6232', streak: '#c98a45', nape: '#f0b452', wing: '#70472a', covert: '#b57a3e', tip: '#3d281b', beak: '#ffc23a', hook: '#3a3540' };
    // One feather from `p` along `d` (its length), `w` wide, to a rounded tip in `tip`, a
    // flat blade facing the sleigh, its edges swept back a little.
    function feather(m, p, d, w, color, tip, emi) {
        const l = Math.hypot(d[0], d[1]) || 1, u = [-d[1] / l * w / 2, d[0] / l * w / 2, 0];
        const at = (f, s, back) => [p[0] + d[0] * f + u[0] * s, p[1] + d[1] * f + u[1] * s, p[2] + d[2] * f + (back || 0)];
        [-1, 1].forEach(s => {
            const n = norm([s * u[0] * 2.5, s * u[1] * 2.5 + 0.1, -w]);
            m.quad(at(0, 0), at(0, s * 0.75, w * 0.12), at(0.72, s, w * 0.15), at(0.72, 0), color, emi, 0, n);
            m.quad(at(0.72, 0), at(0.72, s, w * 0.15), at(0.94, s * 0.6, w * 0.1), at(1, 0), tip, emi, 0, n);
        });
        return m;
    }
    function eagleBody() {
        const c = EAGLE, m = new Mesh();
        // The tail, a fan below and behind; the body, leaning forward, streaked down the breast.
        for (let i = -3; i <= 3; i++) { const a = i * 0.2; feather(m, [i * 0.05, -0.45, 0.42 + Math.abs(i) * 0.01], [Math.sin(a) * 0.95, -Math.cos(a) * 0.95, 0.25], 0.24, i % 2 ? c.back : c.covert, c.tip, 0.3); }
        m.loft([[-0.62, 0.02, 0.16, 0.2], [-0.5, 0, 0.36, 0.42], [-0.25, -0.05, 0.5, 0.58], [0.05, -0.08, 0.5, 0.6], [0.35, -0.16, 0.36, 0.46], [0.6, -0.28, 0.16, 0.22]].map(([z, y, rx, ry]) => ({ x: 0, y, z, rx, ry })), 14,
            (k, i, a) => Math.cos(a) > 0.55 ? c.back : (i + k) % 3 ? c.breast : c.streak, 0.35);
        m.sphere(0, 0.02, -0.58, 0.2, c.breast, 0.35, [0.95, 1.15, 0.5], null, 10, 6);
        // The neck and head, golden down the nape, a flat stern brow over each bright eye, and
        // the beak hooked down.
        m.limb([0, 0.28, -0.3], [0, 0.66, -0.5], 0.3, 0.23, 12, c.nape, 0.4);
        m.sphere(0, 0.74, -0.56, 0.27, c.nape, 0.4, [0.9, 0.86, 1.1], (i, j) => j < 2 ? c.streak : c.nape, 12, 8);
        [-1, 1].forEach(s => {
            m.sphere(s * 0.17, 0.77, -0.78, 0.062, '#ffe14a', 1, null, null, 8, 5).sphere(s * 0.175, 0.77, -0.83, 0.03, '#140c08', 0.2, null, null, 6, 4);
            m.quad([s * 0.04, 0.8, -0.86], [s * 0.27, 0.9, -0.74], [s * 0.27, 0.86, -0.72], [s * 0.04, 0.765, -0.86], c.back, 0.3, 0, norm([0, 0.5, -1]));
            m.quad([s * 0.04, 0.8, -0.86], [s * 0.27, 0.9, -0.74], [s * 0.2, 0.93, -0.6], [s * 0.04, 0.84, -0.7], c.back, 0.3, 0, [0, 1, 0]);
        });
        m.limb([0, 0.69, -0.78], [0, 0.66, -0.98], 0.1, 0.075, 8, c.beak, 0.6).limb([0, 0.66, -0.97], [0, 0.55, -1.07], 0.075, 0.012, 8, c.hook, 0.4);
        // Feathered thighs, yellow feet, talons reaching forward.
        [-1, 1].forEach(s => {
            m.limb([s * 0.24, -0.5, -0.1], [s * 0.27, -0.78, -0.34], 0.17, 0.09, 8, c.streak, 0.35).limb([s * 0.27, -0.76, -0.34], [s * 0.27, -0.86, -0.52], 0.055, 0.05, 6, c.beak, 0.5);
            [-0.11, 0, 0.11].forEach(t => m.limb([s * 0.27, -0.86, -0.52], [s * 0.27 + t, -0.84, -0.68], 0.04, 0.03, 5, c.beak, 0.5).limb([s * 0.27 + t, -0.84, -0.68], [s * 0.27 + t * 1.15, -0.94, -0.76], 0.03, 0.004, 5, c.hook, 0.3));
        });
        // A red scarf, its ends blown back to one side; a crown of holly.
        m.limb([0, 0.36, -0.36], [0, 0.47, -0.41], 0.32, 0.3, 14, '#d8323c', 0.45);
        [[0.5, 0.1], [0.42, -0.04]].forEach(([x, y], i) => m.quad([0.24, 0.4, -0.5], [0.24, 0.3, -0.52], [x + 0.12, y, -0.46], [x + 0.16, y + 0.13, -0.44], i ? '#b8262e' : '#d8323c', 0.45, 0, [0, 0, -1]));
        [[-0.2, -0.56], [0.2, -0.56], [0, -0.38], [-0.13, -0.72], [0.13, -0.72]].forEach(([x, z]) => m.sphere(x, 0.97, z, 0.13, '#2f8a4a', 0.4, [1, 0.3, 0.55], null, 8, 5));
        [[-0.06, -0.78], [0.07, -0.79], [0, -0.7]].forEach(([x, z], i) => m.sphere(x, 1.0 + (i === 2 ? 0.07 : 0), z, 0.055, '#ff2f43', 0.9, null, null, 6, 4));
        return m;
    }
    // Its wing, held out to the side and tipped forward so that all of it shows from in front:
    // the arm to the wrist and on to the tip, long flight feathers hanging from it and, at the
    // tip, spread like fingers, two rows of shorter ones over them. `tin`: with light along
    // every feather, for the mech squad's.
    function eagleWing(tin) {
        const c = EAGLE, m = new Mesh(), S = [0.25, 0.12, 0], W = [1.05, 0.48, -0.12], T = [1.72, 0.42, -0.04];
        const edge = u => u < 0.55 ? S.map((v, i) => v + (W[i] - v) * u / 0.55) : W.map((v, i) => v + (T[i] - v) * (u - 0.55) / 0.45);
        const row = (n, u0, u1, length, width, colors, tip, z) => {
            for (let k = 0; k < n; k++) {
                const u = u0 + (u1 - u0) * k / (n - 1), p = edge(u), a = -Math.PI / 2 + 0.06 + 1.5 * Math.pow(Math.max(0, (u - 0.42) / 0.58), 1.5), l = length(u);
                const at = [p[0], p[1], p[2] + z - k * 0.004], d = [Math.cos(a) * l, Math.sin(a) * l, 0.18 * l];
                feather(m, at, d, width(u), colors[k % colors.length], tip, 0.3);
                if (tin) m.bar([at[0] + d[0] * 0.3, at[1] + d[1] * 0.3, at[2] + d[2] * 0.3 - 0.03], [at[0] + d[0] * 0.96, at[1] + d[1] * 0.96, at[2] + d[2] * 0.96 - 0.03], 0.018, MECH_GLOW, 1);
            }
        };
        row(15, 0.02, 1, u => 0.72 + 0.28 * Math.max(0, (u - 0.4) / 0.6), u => u < 0.6 ? 0.17 : 0.13, [c.wing, '#7d5232'], c.tip, 0.1);
        const whole = tin; tin = false;
        row(13, 0.02, 0.94, u => 0.46, () => 0.17, [c.covert, '#a66d36'], c.streak, 0.03);
        row(11, 0.02, 0.9, u => 0.25, () => 0.17, [c.streak, '#d99a4f'], c.nape, -0.03);
        tin = whole;
        return m.limb(S, W, 0.11, 0.085, 8, c.covert, 0.35).limb(W, T, 0.085, 0.03, 8, c.covert, 0.35).sphere(W[0], W[1], W[2], 0.09, c.covert, 0.35, null, null, 8, 5);
    }
    const BIRDS = {
        // A cardinal: red with a dark mask.
        sparrow: { base: 0.45, body: () => new Mesh().sphere(0, 0, 0, 1, '#ff3b3b', 0.45, [0.32, 0.26, 0.42]).sphere(0, 0.18, -0.34, 0.2, '#ff3b3b', 0.45)
                .cone(0, 0.3, -0.3, 0.1, 0.48, 5, '#ff3b3b', 0.45).box(-0.12, 0.14, -0.53, 0.12, 0.22, -0.49, '#3a1010').box(-0.04, 0.12, -0.62, 0.04, 0.18, -0.52, '#ffb02e', 0.7),
            wing: () => new Mesh().box(0, -0.02, -0.18, 0.55, 0.02, 0.16, '#d82a33', 0.4) },
        // A tawny owl in bright orange with big glowing eyes.
        owl: { base: 1.0, body: () => new Mesh().sphere(0, 0, 0, 1, '#ff8f2a', 0.4, [0.75, 0.95, 0.7]).sphere(0, 0.32, -0.5, 1, '#ffe2b0', 0.45, [0.55, 0.45, 0.16])
                .sphere(-0.24, 0.4, -0.62, 0.16, '#ffe14a', 1).sphere(0.24, 0.4, -0.62, 0.16, '#ffe14a', 1).sphere(-0.24, 0.4, -0.72, 0.07, '#2a1405').sphere(0.24, 0.4, -0.72, 0.07, '#2a1405')
                .cone(-0.42, 0.75, 0, 0.16, 1.15, 5, '#e0701a', 0.4).cone(0.42, 0.75, 0, 0.16, 1.15, 5, '#e0701a', 0.4).box(-0.06, 0.18, -0.68, 0.06, 0.28, -0.6, '#7a3a10'),
            wing: () => new Mesh().box(0, -0.05, -0.45, 1.1, 0.05, 0.4, '#e0701a', 0.35) },
        // A blue goose with a teal head and an orange beak.
        goose: { base: 0.6, body: () => new Mesh().sphere(0, 0, 0, 1, '#3d9bff', 0.45, [0.45, 0.38, 0.75]).bar([0, 0.15, -0.55], [0, 0.75, -0.95], 0.18, '#1fd1c1', 0.45)
                .sphere(0, 0.85, -1.02, 0.18, '#1fd1c1', 0.45).box(-0.05, 0.78, -1.32, 0.05, 0.86, -1.16, '#ffa133', 0.7),
            wing: () => new Mesh().box(0, -0.03, -0.3, 1.2, 0.03, 0.25, '#2f7fe0', 0.4) },
        // The bird squad's own leader, found nowhere else: a great golden eagle, stooping with
        // its breast to the sleigh and its talons out, a red scarf round its neck and a crown
        // of holly with red berries. Its wings beat slowly (`beat`: how fast, how far, how high
        // it holds them; the others' is quick and flat).
        eagle: { base: 1.0, beat: [3.2, 0.2, 0.1], body: eagleBody, wing: () => eagleWing() },
        // A starling, for the murmurations: glossy blue-black, white-speckled, a yellow beak.
        starling: { base: 0.45, body: () => {
                const m = new Mesh().sphere(0, 0, 0, 1, '#3a4660', 0.5, [0.32, 0.27, 0.46]).sphere(0, 0.16, -0.38, 0.19, '#43506e', 0.5).box(-0.035, 0.12, -0.66, 0.035, 0.18, -0.52, '#ffd23f', 0.8);
                [[0.18, 0.1, -0.1], [-0.2, 0.06, 0.05], [0.1, 0.2, 0.15], [-0.08, 0.22, -0.2], [0.22, -0.05, 0.12]].forEach(p => m.box(p[0] - 0.03, p[1] - 0.03, p[2] - 0.03, p[0] + 0.03, p[1] + 0.03, p[2] + 0.03, '#e8f0ff', 0.8));
                return m;
            },
            wing: () => new Mesh().box(0, -0.02, -0.16, 0.6, 0.02, 0.14, '#2c3650', 0.45) },
        // A dawn crow in deep violet with a magenta sheen and red eyes.
        crow: { base: 0.55, body: () => new Mesh().sphere(0, 0, 0, 1, '#8a3cf0', 0.5, [0.38, 0.32, 0.6]).sphere(0, 0.22, -0.5, 0.2, '#b44cff', 0.5).box(-0.04, 0.16, -0.82, 0.04, 0.24, -0.66, '#ffcf3a', 0.6)
                .sphere(-0.1, 0.28, -0.64, 0.05, '#ff3030', 1).sphere(0.1, 0.28, -0.64, 0.05, '#ff3030', 1),
            wing: () => new Mesh().box(0, -0.03, -0.24, 0.9, 0.03, 0.2, '#6a24c8', 0.45) },
    };
    // A light plane facing −z, a high-winged four-seater: a rounded white body with a red
    // line down each side, a raked windshield wrapping round into the cabin's side windows,
    // wings 6 across on the cabin's roof (struts down to the body, a light at each tip, red
    // on the left and green on the right, landing lights in the leading edges), a swept
    // fin, wheels in spats, and a spinner for its propeller (`planeProp`, drawn turning
    // PLANE_NOSE in front of the middle).
    const PLANE_NOSE = 3.4;
    function plane() {
        const BODY = '#eef2f7', STRIPE = '#d63a44', GLASS = '#22324f', BELLY = '#c9d0db', TYRE = '#22252b', m = new Mesh();
        const body = [[-3.25, -0.02, 0.37, 0.37], [-2.95, 0, 0.47, 0.45], [-2, 0.02, 0.56, 0.46], [-1.5, 0.1, 0.6, 0.64], [-1.32, 0.1, 0.6, 0.64], [-0.5, 0.1, 0.6, 0.64],
            [-0.36, 0.1, 0.6, 0.64], [0.2, 0.1, 0.58, 0.62], [1.3, 0.18, 0.4, 0.44], [2.6, 0.3, 0.18, 0.22], [3.15, 0.34, 0.07, 0.09]].map(([z, y, rx, ry]) => ({ x: 0, y, z, rx, ry }));
        m.loft(body, 16, (k, i, a) => {
            const c = Math.cos(a);
            if (k === 2 && c > 0.3 || (k === 4 || k === 6) && c > 0.1 && c < 0.75) return GLASS;
            if (k > 0 && k < 9 && c < -0.05 && c > -0.4) return STRIPE;
            return c < -0.75 ? BELLY : BODY;
        }, 0.12);
        m.bar([0, 0.475, -2], [0, 0.755, -1.5], 0.05, BODY, 0.12);
        m.tube(0, -0.02, -3.27, -3.25, 0.37, 0.37, 16, BODY, 0.12).tube(0, -0.02, -3.62, -3.25, 0.03, 0.2, 12, STRIPE, 0.3);
        [-1, 1].forEach(s => m.box(s * 0.27 - 0.06, -0.08, -3.285, s * 0.27 + 0.06, 0.04, -3.27, '#1b1f27'));
        m.sphere(0, 0.34, 3.15, 0.09, BODY, 0.12, [0.8, 1, 1], null, 6, 4);
        m.blob(0, 0.78, -0.85, 3.05, 0.065, 0.6, BODY, 0.12, 0.25, 20, 6);
        [-1, 1].forEach(s => {
            m.sphere(s * 3.06, 0.78, -0.95, 0.07, s < 0 ? '#ff4040' : '#40ff7a', 1, null, null, 6, 4);
            m.box(s * 1.35 - 0.16, 0.73, -1.47, s * 1.35 + 0.16, 0.81, -1.43, '#fff6d0', 1);
            m.bar([s * 0.5, -0.3, -0.95], [s * 1.9, 0.72, -0.9], 0.07, BELLY, 0.12);
            m.bar([s * 0.35, -0.42, -0.55], [s * 0.85, -0.66, -0.55], 0.08, BELLY, 0.12);
            m.blob(s * 0.88, -0.72, -0.55, 0.12, 0.17, 0.34, BODY, 0.12, 0.6, 10, 6).sphere(s * 0.88, -0.78, -0.5, 0.15, TYRE, 0.1, [0.6, 1, 1], null, 8, 5);
        });
        m.bar([0, -0.4, -2.55], [0, -0.7, -2.6], 0.07, BELLY, 0.12).sphere(0, -0.74, -2.6, 0.13, TYRE, 0.1, [0.55, 1, 1], null, 8, 5);
        // The tailplane, and the fin in two plates (the top one red), a beacon on top.
        m.blob(0, 0.36, 2.8, 1.3, 0.04, 0.34, BODY, 0.12, 0.3, 14, 4);
        const plate = (pts, color) => {
            [-1, 1].forEach(s => m.quad(...pts.map(([y, z]) => [s * 0.035, y, z]), color, 0.12, 0, [s, 0, 0]));
            pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; m.quad([-0.035, p[0], p[1]], [0.035, p[0], p[1]], [0.035, q[0], q[1]], [-0.035, q[0], q[1]], color, 0.12, 0, norm([0, p[1] - q[1], q[0] - p[0]])); });
        };
        plate([[0.35, 2.05], [0.35, 3.15], [1, 3.19], [1, 2.48]], BODY);
        plate([[1, 2.48], [1, 3.19], [1.45, 3.22], [1.45, 2.78]], STRIPE);
        return m.sphere(0, 1.5, 3.05, 0.06, '#ff4040', 1, null, null, 6, 4);
    }
    // Its propeller: two dark blades with yellow tips, about the hub.
    function planeProp() {
        const m = new Mesh();
        [-1, 1].forEach(s => m.blob(s * 0.44, 0, 0, 0.38, 0.07, 0.025, '#2b2f36', 0.2, 0.5, 8, 4).blob(s * 0.84, 0, 0, 0.07, 0.07, 0.026, '#f2c14e', 0.6, 0.5, 6, 4));
        return m;
    }
    // An airliner facing −z: long fuselage, swept wings 10 across, four engines.
    function jet() {
        const m = new Mesh().tube(0, 0, -4.5, 4.2, 0.85, 0.85, 10, '#eef1f6').tube(0, 0, -5.6, -4.5, 0.05, 0.85, 10, '#eef1f6').tube(0, 0.1, 4.2, 5, 0.85, 0.3, 10, '#eef1f6');
        [-1, 1].forEach(s => {
            m.quad([s * 0.7, -0.2, -1.2], [s * 5, -0.35, 1.2], [s * 5, -0.35, 2], [s * 0.7, -0.2, 0.9], '#c3ccd9', 0, 0, [0, 1, 0]);
            m.quad([s * 0.7, -0.3, -1.2], [s * 5, -0.45, 1.2], [s * 5, -0.45, 2], [s * 0.7, -0.3, 0.9], '#aab4c4', 0, 0, [0, -1, 0]);
            [2, 3.6].forEach(e => m.tube(s * e, -0.75, -0.9 + e * 0.35, 0.6 + e * 0.35, 0.32, 0.28, 8, '#9aa4b6'));
            m.quad([s * 0.4, 0.2, 3.4], [s * 2.4, 0.15, 4.4], [s * 2.4, 0.15, 4.9], [s * 0.4, 0.2, 4.6], '#c3ccd9', 0, 0, [0, 1, 0]);
            m.box(s * 5 - 0.1, -0.45, 1.5, s * 5 + 0.1, -0.3, 1.7, s < 0 ? '#ff4040' : '#40ff7a', 1);
            for (let k = -3.6; k < 3.6; k += 0.6) m.box(s * 0.84, 0.15, k, s * 0.88, 0.35, k + 0.25, '#ffe3a0', 0.7);
        });
        m.quad([0, 0.6, 3.2], [0, 2.6, 4.6], [0, 2.6, 5.1], [0, 0.6, 4.9], '#c3ccd9', 0, 0, [1, 0, 0]);
        m.box(-0.25, -0.25, -5.65, 0.25, 0.15, -5.5, '#fff6d0', 1);
        return m;
    }
    const BALLOON_COLORS = [['#e14b4b', '#f3d36b'], ['#4b7fe1', '#f2f2f2'], ['#3fa65a', '#e8e2c8']];
    function balloon(tint) {
        const c = BALLOON_COLORS[tint];
        const m = new Mesh().sphere(0, 0.6, 0, 2.6, null, 0.15, [1, 1.08, 1], i => c[i % 2], 12, 8);
        m.cone(0, -1.9, 0, 0.5, -1.2, 8, c[0], 0.15, 1.3);
        m.box(-0.55, -3.6, -0.55, 0.55, -2.9, 0.55, '#7a5434');
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(q => m.bar([q[0] * 0.5, -2.9, q[1] * 0.5], [q[0] * 0.5, -1.9, q[1] * 0.5], 0.05, '#4a3a2a'));
        m.box(-0.18, -2.85, -0.18, 0.18, -2.55, 0.18, '#ff9a3a', 1);
        return m;
    }
    function blimp() {
        const m = new Mesh().sphere(0, 0, 0, 1, '#c9ced8', 0.15, [2, 2, 6], null, 12, 8);
        [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(d => m.quad([d[0] * 0.6, d[1] * 0.6, 4.4], [d[0] * 2.3, d[1] * 2.3, 5.6], [d[0] * 2.3, d[1] * 2.3, 6.3], [d[0] * 0.3, d[1] * 0.3, 6], '#d84a4a', 0.15, 0, norm([d[1], -d[0], 0])));
        m.box(-0.5, -2.5, -1.2, 0.5, -1.8, 1.2, '#4a5468');
        for (let k = -3.6; k <= 3.6; k += 0.9) [-1, 1].forEach(s => m.box(s * 2.03 - 0.03, -0.3, k, s * 2.03 + 0.03, 0.3, k + 0.4, k % 1.8 ? '#ff6a6a' : '#6aff8a', 1));
        return m;
    }

    // ---------------- Boss attacks ----------------
    // A thin glowing seam along a great circle of a ball (centre c, radius r) through its
    // top and bottom, turned `turn` about the vertical: light showing through a join.
    function seam(m, c, r, turn, w, color) {
        const n = 20, at = a => [c[0] + Math.sin(a) * Math.cos(turn) * r, c[1] + Math.cos(a) * r, c[2] + Math.sin(a) * Math.sin(turn) * r];
        const side = [-Math.sin(turn) * w, 0, Math.cos(turn) * w];
        for (let k = 0; k < n; k++) {
            const a = (k / n) * Math.PI * 2, b = ((k + 1) / n) * Math.PI * 2, p = at(a), q = at(b), mid = at((a + b) / 2);
            m.quad([p[0] - side[0], p[1], p[2] - side[2]], [q[0] - side[0], q[1], q[2] - side[2]], [q[0] + side[0], q[1], q[2] + side[2]], [p[0] + side[0], p[1], p[2] + side[2]],
                color, 1, 0, norm([mid[0] - c[0], mid[1] - c[1], mid[2] - c[2]]));
        }
    }
    // The mech snowman's machined snowballs (radius 1): white like the snowman's but cut in
    // a few flat facets, catching the light, with light showing through a seam round the
    // middle and another over the top.
    const MACHINED = '#edf2f8', LIGHT = '#c8f6ff';
    function ironball() {
        const m = new Mesh().sphere(0, 0, 0, 1, MACHINED, 0.28, null, null, 8, 6);
        m.cone(0, -0.07, 0, 1.015, 0.07, 8, LIGHT, 1, 1.015);
        seam(m, [0, 0, 0], 1.015, 0, 0.06, LIGHT);
        return m;
    }
    // The snowman's snowballs: packed snow, a little lumpy (never past their collision
    // radius), with a few glints of ice.
    function snowball() {
        const m = new Mesh().snow(0, 0, 0, 1, { seed: 4, amp: 0.05, inward: true, seg: 16, rings: 11, emi: 0.18 }), rand = seeded(5);
        for (let i = 0; i < 9; i++) {
            const a = rand() * 6.28, b = 0.3 + rand() * 2.5;
            m.sphere(Math.sin(b) * Math.cos(a) * 0.93, Math.cos(b) * 0.93, Math.sin(b) * Math.sin(a) * 0.93, 0.07, '#bfefff', 0.9, null, null, 4, 3);
        }
        return m;
    }
    function coal() {
        const m = new Mesh().sphere(0, 0, 0, 1, '#262223', 0.05, [1, 0.85, 0.95], null, 8, 5), rand = seeded(11);
        for (let i = 0; i < 7; i++) { const a = rand() * 6.28, b = rand() * 3.14, p = [Math.sin(b) * Math.cos(a) * 0.9, Math.cos(b) * 0.8, Math.sin(b) * Math.sin(a) * 0.9]; m.box(p[0] - 0.13, p[1] - 0.13, p[2] - 0.13, p[0] + 0.13, p[1] + 0.13, p[2] + 0.13, '#ff7a2f', 1); }
        return m;
    }
    // The dragon's icicle, a spike of glowing ice pointing at the sleigh (along −z, about 5
    // long and 1 across where it is widest, drawn stretched to what hits; glowing blue so it
    // never blends into the snow): six facets in two blues tapering to a needle point, a short
    // tapered butt, three small crystals splaying from its back and a bright core inside.
    function icicle() {
        const m = new Mesh(), r = 0.55, ring = [];
        for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * Math.PI * 2; ring.push([Math.cos(a) * r, Math.sin(a) * r, 1.3]); }
        for (let i = 0; i < 6; i++) {
            const p = ring[i], q = ring[(i + 1) % 6];
            m.tri(p, [0, 0, -2.6], q, i % 2 ? '#38c8ff' : '#8ae6ff', 0.85).tri(q, [0, 0, 2.5], p, i % 2 ? '#2aa8e0' : '#5fd2ff', 0.8);
        }
        [0, 2.09, 4.19].forEach(a => {
            const c = Math.cos(a), s = Math.sin(a), l = [c * 0.3 - s * 0.18, s * 0.3 + c * 0.18, 1.6], rr = [c * 0.3 + s * 0.18, s * 0.3 - c * 0.18, 1.6], tip = [c * 0.95, s * 0.95, 2.7];
            m.tri(l, tip, rr, '#bff4ff', 0.9).tri(rr, tip, l, '#bff4ff', 0.9);
        });
        return m.sphere(0, 0, 0.1, 0.26, '#f4fdff', 1, [1, 1, 5], null, 6, 4);
    }
    // The dragon's wisp: a bright core in a paler glow (drawn with a fading trail).
    function wisp() { return new Mesh().sphere(0, 0, 0, 1, '#7ff6ff', 1, null, null, 10, 7).sphere(0, 0, -0.35, 0.55, '#ffffff', 1, null, null, 8, 5); }
    // The dragon's beam: a unit-long tube along z, stretched between mouth and sleigh.
    function beam(color) { return new Mesh().tube(0, 0, -0.5, 0.5, 1, 1, 12, color || '#8ff3ff', 1); }
    // Someone out on a roof, at a window or up a tree with snowballs, about 2.7 tall,
    // facing −z, in a bright coat that shows up at night. The throwing arm is its own
    // mesh, hung from PERSON_SHOULDER, so the renderer can swing it (holding a snowball
    // or not). One clinging on (`arm` false) has no arm hanging at its side: the
    // renderer gives it a second arm reaching for its hold.
    const COATS = ['#e0414a', '#38a862', '#4a82e8', '#f0a238'], PERSON = 1.4, PERSON_SHOULDER = [0.36 * PERSON, 1.3 * PERSON, 0];
    function personBody(coat, arm) {
        const m = new Mesh(), c = COATS[coat % COATS.length], s = PERSON;
        const box = (a, b, color, glow) => m.box(a[0] * s, a[1] * s, a[2] * s, b[0] * s, b[1] * s, b[2] * s, color, glow);
        [-1, 1].forEach(k => box([k * 0.04, 0, -0.14], [k * 0.22, 0.72, 0.14], '#2a2f3d'));
        box([-0.3, 0.72, -0.2], [0.3, 1.36, 0.2], c, 0.3);
        box([-0.17, 1.38, -0.17], [0.17, 1.7, 0.17], '#f2d2b6', 0.2);
        box([-0.19, 1.64, -0.19], [0.19, 1.82, 0.19], '#f4f1ea', 0.3);
        box([-0.07, 1.82, -0.07], [0.07, 1.94, 0.07], '#f4f1ea', 0.3);
        if (arm !== false) box([-0.42, 0.86, -0.1], [-0.3, 1.32, 0.1], c, 0.3);
        return m;
    }
    // The dragon's slash: a flat blade of ice facing along z, 1 either way along x and 1
    // across (stretched to its length and thickness), pointed at the ends.
    function slash(color) {
        const m = new Mesh(), p = [[-1.1, 0], [-0.9, 1], [0.9, 1], [1.1, 0], [0.9, -1], [-0.9, -1]];
        for (let i = 1; i < 5; i++) m.tri([p[0][0], p[0][1], 0], [p[i][0], p[i][1], 0], [p[i + 1][0], p[i + 1][1], 0], color || '#effdff', 1, 0, [0, 0, -1]);
        return m;
    }
    // The dragon's ice twister: a funnel of bands spiralling up, 1 tall (stretched to its
    // height) and about 1 across (scaled to its half-width), white and ice blue, open at
    // both ends; drawn see-through and turning.
    function twister() {
        const m = new Mesh(), rings = 16, seg = 14, turn = 4.5;
        for (let j = 0; j < rings; j++) {
            const y0 = j / rings, y1 = (j + 1) / rings, r0 = 0.88 + 0.22 * y0, r1 = 0.88 + 0.22 * y1;
            for (let i = 0; i < seg; i++) {
                const a0 = i / seg * Math.PI * 2 + y0 * turn, a1 = (i + 1) / seg * Math.PI * 2 + y0 * turn, b0 = a0 + turn / rings, b1 = a1 + turn / rings;
                const p = [[Math.cos(a0) * r0, y0, Math.sin(a0) * r0], [Math.cos(a1) * r0, y0, Math.sin(a1) * r0], [Math.cos(b1) * r1, y1, Math.sin(b1) * r1], [Math.cos(b0) * r1, y1, Math.sin(b0) * r1]];
                m.quad(p[0], p[1], p[2], p[3], i % 4 < 2 ? '#f2fbff' : '#8fdcff', 0.7, 0, norm([Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)]));
            }
        }
        return m;
    }
    function personArm(coat, holding) {
        const m = new Mesh(), s = PERSON;
        m.box(-0.06 * s, -0.04 * s, -0.1 * s, 0.06 * s, 0.5 * s, 0.1 * s, COATS[coat % COATS.length], 0.3);
        if (holding) m.sphere(0, 0.6 * s, 0, 0.16 * s, '#ffffff', 0.4, null, null, 7, 5);
        return m;
    }
    function ledge() { return new Mesh().box(-0.8, -0.18, -0.55, 0.8, 0, 0.45, '#8d8a93').box(-0.8, 0, -0.55, 0.8, 0.5, -0.47, '#6f6c78'); }
    // A thin glowing ring of radius 1 facing along z (the beam's targeting rings).
    function ring(color) {
        const m = new Mesh();
        for (let i = 0; i < 24; i++) {
            const a = i / 24 * Math.PI * 2, b = (i + 1) / 24 * Math.PI * 2;
            m.quad([Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0], [Math.cos(b) * 0.86, Math.sin(b) * 0.86, 0], [Math.cos(b), Math.sin(b), 0], [Math.cos(a), Math.sin(a), 0], color, 1, 0, [0, 0, -1]);
        }
        return m;
    }
    // A nutcracker soldier 20 tall, facing −z (the renderer stretches it to its height).
    // A soldier in the ranks stands at attention, arms at its sides, 2.6 across in all;
    // coat in place of its red, and jawless without its beard (drawn apart, to drop).
    function nutcracker(m, x, captain, coat, jawless) {
        const red = coat || (captain ? '#b8262e' : '#d83a3a'), w = captain ? 1.6 : 0.95;
        [-1, 1].forEach(s => {
            m.box(x + s * 0.2, 0, -0.8, x + s * (w - 0.1), 2, 0.8, '#1a1a1e');
            m.box(x + s * 0.25, 2, -0.6, x + s * (w - 0.25), 8, 0.6, '#f2ede0');
        });
        m.box(x - w, 8, -0.9, x + w, 14, 0.9, red);
        m.box(x - w - 0.02, 8.6, -0.92, x + w + 0.02, 9.2, 0.92, '#e3be6a', 0.3);
        for (let y = 10; y < 13.6; y += 1.2) m.box(x - 0.15, y, -0.95, x + 0.15, y + 0.3, -0.9, '#e3be6a', 0.4);
        if (!captain) [-1, 1].forEach(s => { m.box(x + s * w, 9.2, -0.5, x + s * (w + 0.35), 13.6, 0.5, red); m.box(x + s * w, 8.4, -0.45, x + s * (w + 0.35), 9.2, 0.45, '#f2d2b6'); });
        m.box(x - 1, 14, -0.9, x + 1, 16.8, 0.9, '#f2d2b6');
        if (jawless) m.box(x - 0.8, 13.7, -0.95, x + 0.8, 14.9, -0.9, '#2a1212');
        else m.box(x - 1.02, 13.6, -1.02, x + 1.02, 15, -0.85, '#f6f6f6');
        [-1, 1].forEach(s => m.box(x + s * 0.35 - 0.12, 15.6, -0.95, x + s * 0.35 + 0.12, 15.9, -0.9, '#111111'));
        m.box(x - 1.05, 16.8, -0.95, x + 1.05, 20, 0.95, '#1a1a1e');
        m.box(x - 1.07, 17.2, -0.97, x + 1.07, 17.6, 0.97, '#e3be6a', 0.4);
        m.cone(x, 20, 0, 0.5, captain ? 22.6 : 21.4, 6, captain ? '#ff3a3a' : '#e8e8e8', captain ? 0.3 : 0.1);
        // White hair at the sides and back, a moustache over the beard, a nose and rosy
        // cheeks; a gold star on the hat; gold braid across the chest, a buckled belt, a
        // red stripe down each trouser leg and glossy boot tops.
        const gold = '#e3be6a';
        [-1, 1].forEach(s => {
            m.box(x + s * 0.98, 14.6, -0.6, x + s * 1.08, 16.8, 0.95, '#f6f6f6');
            m.box(x + s * 0.55 - 0.15, 15.1, -0.94, x + s * 0.55 + 0.15, 15.4, -0.9, '#ff8f8f', 0.2);
            m.box(x + s * (w - 0.27), 2, -0.2, x + s * (w - 0.22), 8, 0.2, red, 0.2);
            m.box(x + s * 0.18, 1.85, -0.84, x + s * (w - 0.08), 2.05, 0.84, '#34343e', 0.1);
        });
        m.box(x - 1.0, 14.6, 0.9, x + 1.0, 16.8, 0.98, '#f6f6f6');
        m.box(x - 0.6, 15.0, -1.06, x + 0.6, 15.28, -0.98, '#f6f6f6').box(x - 0.14, 15.25, -1.15, x + 0.14, 15.65, -0.9, '#f2c4a4');
        m.star(x, 18.6, -1.0, 0.5, gold, 0.6);
        for (let y = 10.1; y < 13.4; y += 1.2) m.box(x - 0.75, y, -0.96, x + 0.75, y + 0.12, -0.91, gold, 0.3);
        m.box(x - w - 0.02, 7.95, -0.93, x + w + 0.02, 8.55, 0.93, '#1a1a1e').box(x - 0.35, 7.85, -0.99, x + 0.35, 8.65, -0.92, gold, 0.5);
        return m;
    }
    const TOYS = ['#e0473f', '#f2c14e', '#3f8fd8', '#4cb86a', '#a462d8', '#ff8a3d'];
    // A toy block of half-size 1 with a pale inset on each face, so it reads as a toy.
    function toyBlock(color) {
        const m = new Mesh().box(-1, -1, -1, 1, 1, 1, color, 0.2);
        [[0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0], [0, 1, 0], [0, -1, 0]].forEach(n => {
            const a = n.findIndex(v => v !== 0), s = n[a], u = (a + 1) % 3, v = (a + 2) % 3;
            const p = (du, dv, out) => { const q = [0, 0, 0]; q[a] = s * out; q[u] = du; q[v] = dv; return q; };
            m.quad(p(-0.7, -0.7, 1.02), p(0.7, -0.7, 1.02), p(0.7, 0.7, 1.02), p(-0.7, 0.7, 1.02), '#fff4d6', 0.35, 0, n);
            m.quad(p(-0.56, -0.56, 1.04), p(0.56, -0.56, 1.04), p(0.56, 0.56, 1.04), p(-0.56, 0.56, 1.04), color, 0.3, 0, n);
        });
        return m;
    }
    // The teddy's aimed block: a toy block still, but red and white like a candy-striped
    // toy with a big gold star on each face (glowing a little), so it stands apart from the
    // plain-coloured blocks it scatters.
    function aimedBlock() {
        const m = new Mesh().box(-1, -1, -1, 1, 1, 1, '#e8433a', 0.3);
        [[0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0], [0, 1, 0], [0, -1, 0]].forEach(n => {
            const a = n.findIndex(v => v !== 0), s = n[a], u = (a + 1) % 3, v = (a + 2) % 3;
            const p = (du, dv, out) => { const q = [0, 0, 0]; q[a] = s * out; q[u] = du; q[v] = dv; return q; };
            m.quad(p(-0.74, -0.74, 1.02), p(0.74, -0.74, 1.02), p(0.74, 0.74, 1.02), p(-0.74, 0.74, 1.02), '#fff4d6', 0.4, 0, n);
            for (let k = -2; k <= 2; k += 2) m.quad(p(-0.74, k * 0.16 - 0.08, 1.03), p(0.74, k * 0.16 - 0.08, 1.03), p(0.74, k * 0.16 + 0.08, 1.03), p(-0.74, k * 0.16 + 0.08, 1.03), '#ff9a93', 0.35, 0, n);
            // A five-pointed star on the face.
            const star = [];
            for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.25 : 0.6, t = Math.PI / 2 + i * Math.PI / 5; star.push(p(Math.cos(t) * r, Math.sin(t) * r, 1.05)); }
            for (let i = 0; i < 10; i++) m.tri(p(0, 0, 1.05), star[i], star[(i + 1) % 10], '#ffcf3a', 0.7, 0, n);
        });
        return m;
    }
    // A stretch `len` long of the frozen lake (the dragon's arena), `half` either side of
    // the route, made to tile end to end: ice in patches of a few close blues, a long
    // streak of dawn light reflected down it (widest and palest outside, warm and bright
    // in the middle), drifts of snow on it, cracks that wander and branch, bubbles frozen
    // in the ice, and at either side a low bank of snow, lumpy, with dry reeds poking out.
    function lakeTile(half, len) {
        const m = new Mesh(), rand = seeded(17), up = [0, 1, 0], flat = (x0, z0, x1, z1, y, c, e) => m.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], c, e, 0, up);
        // Where the dawn's light falls on it: around GLOW across, warmer the nearer.
        const GLOW = 9, warm = ['#d3dde6', '#dcd9dc', '#e6d8d3'], ice = ['#bcd9e8', '#c5dfec', '#b3d3e5', '#cbe4ef', '#b8d6e7'], nx = 12, nz = 8;
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
            const x0 = -half + 2 * half * i / nx, z0 = len * j / nz, near = Math.abs(x0 + half / nx - GLOW) < 2 * half / nx && rand() < 0.6;
            flat(x0, z0, x0 + 2 * half / nx, z0 + len / nz, 0, near ? warm[Math.floor(rand() * warm.length)] : ice[Math.floor(rand() * ice.length)], near ? 0.26 : 0.18);
        }
        // Soft-edged blobs (a fan of jittered points), `stretch` times as long as wide.
        const blob = (cx, cz, r, y, c, e, stretch) => {
            const pts = [], sx = stretch ? 1 : 1.6, sz = stretch || 1;
            for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2, rr = r * (0.65 + 0.35 * rand()); pts.push([cx + Math.cos(a) * rr * sx, y, cz + Math.sin(a) * rr * sz]); }
            for (let k = 0; k < 9; k++) m.tri([cx, y, cz], pts[k], pts[(k + 1) % 9], c, e, 0, up);
        };
        // The dawn's reflection: scattered glints and patches of light of all lengths, not
        // a line, thickest and warmest near GLOW and thinning out either side.
        for (let k = 0; k < 22; k++) {
            const off = (rand() + rand() + rand() - 1.5) * 9, near = 1 - Math.min(1, Math.abs(off) / 12);
            blob(GLOW + off, rand() * len, 0.4 + rand() * 1.2 * near + 0.2, 0.008 + rand() * 0.004, near > 0.6 ? '#f6e0cf' : near > 0.3 ? '#ecdcd6' : '#dfe9f1', 0.3 + 0.35 * near, 2 + rand() * 4);
        }
        // Snow drifts.
        for (let k = 0; k < 7; k++) blob((rand() * 2 - 1) * (half - 6), rand() * len, 1.2 + rand() * 2.6, 0.02, '#f2f6fb', 0.22);
        for (let k = 0; k < 14; k++) blob((rand() * 2 - 1) * (half - 3), rand() * len, 0.18 + rand() * 0.22, 0.016, '#e4f3fb', 0.5);
        // Cracks: a few wandering lines, each with a branch or two.
        const crack = (x, z, a, n, w) => {
            for (let s = 0; s < n; s++) {
                const len1 = 1.5 + rand() * 3, b = a + (rand() - 0.5) * 1.1, x1 = x + Math.cos(b) * len1, z1 = z + Math.sin(b) * len1, nX = -Math.sin(b) * w, nZ = Math.cos(b) * w;
                m.quad([x - nX, 0.025, z - nZ], [x1 - nX, 0.025, z1 - nZ], [x1 + nX, 0.025, z1 + nZ], [x + nX, 0.025, z + nZ], '#7da4ba', 0.1, 0, up);
                if (rand() < 0.3 && w > 0.05) crack(x1, z1, b + (rand() < 0.5 ? 0.9 : -0.9), 2 + Math.floor(rand() * 2), w * 0.6);
                x = x1; z = z1; a = b;
            }
        };
        for (let k = 0; k < 9; k++) crack((rand() * 2 - 1) * (half - 8), rand() * (len - 8) + 4, rand() * Math.PI * 2, 3 + Math.floor(rand() * 3), 0.09);
        // The banks: snow rising from the ice's edge, lumpy, reeds poking out at the foot.
        [-1, 1].forEach(s => {
            const steps = 10;
            for (let k = 0; k < steps; k++) {
                const z0 = len * k / steps, z1 = len * (k + 1) / steps, h0 = 1.2 + 0.8 * Math.sin(k * 1.7 + s), h1 = 1.2 + 0.8 * Math.sin((k + 1) * 1.7 + s);
                const a0 = [s * half, 0, z0], a1 = [s * half, 0, z1], t0 = [s * (half + 3), h0, z0], t1 = [s * (half + 3), h1, z1], f0 = [s * (half + 9), h0 * 0.6, z0], f1 = [s * (half + 9), h1 * 0.6, z1];
                m.quad(a0, a1, t1, t0, '#eef3f8', 0.18, 0, norm([-s, 1.2, 0])).quad(t0, t1, f1, f0, '#f4f7fb', 0.18, 0, up);
            }
            for (let k = 0; k < 6; k++) { const z = rand() * len; m.sphere(s * (half + 2 + rand() * 4), 0.8, z, 1.2 + rand(), '#f2f6fa', 0.18, [1.4, 0.55, 1.2], null, 8, 4); }
            for (let k = 0; k < 5; k++) {
                const z = rand() * len, x = s * (half - 0.6 - rand() * 1.2);
                for (let r = 0; r < 4; r++) { const lean = (rand() - 0.5) * 0.5; m.bar([x + r * 0.2 * s, 0, z + r * 0.15], [x + r * 0.2 * s + lean, 1.4 + rand() * 1.2, z + r * 0.15 + lean * 0.5], 0.06, '#8a7558', 0.1); }
            }
        });
        return m;
    }
    // A stretch `len` long of the ice crystal canyon (the phoenix's arena), made to tile end
    // to end, in a few variants (`seed`): a floor of packed snow with a frozen stream down
    // its middle, glinting; either side, from CANYON_IN out, a cliff of tall hexagonal ice
    // columns with pointed tips in rows rising behind one another, a frozen waterfall or
    // two spilling down its face (bulging sheets of pale ice, icicles along the lip, a heap
    // of ice at the foot), and clusters of glowing crystals at the cliffs' feet.
    const CANYON_IN = 35;
    function canyonTile(len, seed) {
        const m = new Mesh(), rand = seeded(seed), up = [0, 1, 0], flat = (x0, z0, x1, z1, y, c, e) => m.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], c, e, 0, up);
        const snow = ['#e2ebf4', '#dae6f0', '#ebf2f9'], stream = ['#a7cde3', '#b4d6e9', '#9cc5dd'], nx = 14, nz = 6;
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
            const x0 = -CANYON_IN + 2 * CANYON_IN * i / nx, z0 = len * j / nz, mid = Math.abs(x0 + CANYON_IN / nx) < 6 + 2 * Math.sin(j * 1.3 + seed);
            flat(x0, z0, x0 + 2 * CANYON_IN / nx, z0 + len / nz, 0.02, (mid ? stream : snow)[Math.floor(rand() * 3)], mid ? 0.24 : 0.18);
        }
        for (let k = 0; k < 12; k++) {
            const x = (rand() - 0.5) * 9, z = rand() * len, r = 0.2 + rand() * 0.6;
            m.quad([x - r, 0.03, z], [x, 0.03, z - r * 3], [x + r, 0.03, z], [x, 0.03, z + r * 3], '#e8f8ff', 0.6, 0, up);
        }
        const blues = ['#9cc3dc', '#b4d5ea', '#88b2cf', '#c6e2f2'], tips = ['#dff2fc', '#cde9f7'];
        [-1, 1].forEach(s => {
            for (let row = 0; row < 3; row++) {
                for (let z = rand() * 2; z < len; z += 3 + rand() * 2.6) {
                    const r = 2.4 + rand() * 2.2 + row * 1.2, x = s * (CANYON_IN + 1 + row * 7 + rand() * 3), h = 16 + row * 15 + rand() * (12 + row * 10), tip = r * (1 + rand() * 0.9), glow = rand() < 0.12;
                    m.cone(x, -1, z, r, h, 6, glow ? '#8fe3f7' : blues[Math.floor(rand() * blues.length)], glow ? 0.55 : 0.2 + 0.04 * row, r).cone(x, h, z, r, h + tip, 6, glow ? '#c9f6ff' : tips[Math.floor(rand() * 2)], glow ? 0.7 : 0.3);
                }
            }
            for (let k = 0, n = 1 + (rand() < 0.5 ? 1 : 0); k < n; k++) {
                const z = 8 + rand() * (len - 16), top = 26 + rand() * 18, w = 4 + rand() * 4, x = s * (CANYON_IN - 0.4), slabs = 6;
                for (let i = 0; i < slabs; i++) {
                    const za = z - w / 2 + w * i / slabs, zb = za + w / slabs, out = -s * (0.4 + rand() * 1.1);
                    m.quad([x, 0, za], [x, 0, zb], [x + out * 0.4, top, zb], [x + out * 0.4, top, za], i % 2 ? '#d6f0fc' : '#e8f8ff', 0.55, 0, [-s, 0, 0]);
                    m.quad([x + out, top * 0.45, za + 0.1], [x + out, top * 0.45, zb - 0.1], [x + out * 0.5, top * 0.9, zb - 0.1], [x + out * 0.5, top * 0.9, za + 0.1], '#f2fbff', 0.6, 0, [-s, 0.2, 0]);
                    m.cone(x - s * 0.5, top + 0.3, (za + zb) / 2, 0.35, top - 1.5 - rand() * 2.5, 5, '#f2fbff', 0.6);
                }
                m.blob(x - s * 1.5, 0.6, z, 2.4, 1.4, w * 0.6, '#e2f4fc', 0.4, 0.7, 10, 6);
            }
            for (let k = 0; k < 7; k++) {
                const z = rand() * len, x = s * (CANYON_IN - 1.5 - rand() * 3);
                for (let c = 0; c < 3 + Math.floor(rand() * 3); c++) m.shard([x + (rand() - 0.5) * 2, 0, z + (rand() - 0.5) * 2], 1.6 + rand() * 3.4, 0.35 + rand() * 0.4, (rand() - 0.5) * 1.2, c % 2 ? '#bff6ff' : '#9fe8ff', 0.75);
            }
        });
        return m;
    }
    // A stretch `len` long of the North Pole (the final night's arena), made to tile end to
    // end, in a few variants (`seed`): packed snow with a road of glazed ice down the middle,
    // lined POLE_LAMP out with candy-cane lamp posts whose lanterns glow warm on the snow;
    // either side, from POLE_IN out, Santa's village: elves' cottages in red, green and cream
    // under heavy snow, windows lit, a wreath on each door and a chimney; now and then a toy
    // workshop (a long hall under a sawtooth roof, striped smokestacks, a gold gear over its
    // doors); giant decorated trees with a star on top; heaps of presents; candy-cane fences;
    // behind, low snowy hills; and on some stretches a great candy-cane arch over the road,
    // hung with lights, well above the band.
    const POLE_IN = 30, POLE_LAMP = 26;
    function northPoleTile(len, seed) {
        const m = new Mesh(), rand = seeded(seed), up = [0, 1, 0], flat = (x0, z0, x1, z1, y, c, e) => m.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], c, e, 0, up);
        const pick = a => a[Math.floor(rand() * a.length)], snow = ['#eef3fa', '#e6eef7', '#f4f8fc'], road = ['#cfe2ef', '#d8e9f4', '#c6dcec'];
        for (let i = 0; i < 16; i++) for (let j = 0; j < 6; j++) {
            const x0 = -80 + 10 * i, z0 = len * j / 6, mid = x0 >= -20 && x0 < 20;
            flat(x0, z0, x0 + 10, z0 + len / 6, 0.02, pick(mid ? road : snow), mid ? 0.32 : 0.2);
        }
        const stripe = k => k % 2 ? '#ffffff' : '#d8343c';
        // Candy-cane lamp posts, a pool of warm light on the snow under each lantern.
        for (let z = 3; z < len; z += 10) [-1, 1].forEach(s => {
            const x = s * POLE_LAMP;
            for (let k = 0; k < 8; k++) m.limb([x, k * 0.9, z], [x, (k + 1) * 0.9, z], 0.2, 0.2, 8, stripe(k), 0.45);
            for (let k = 0; k < 6; k++) { const a0 = k / 6 * Math.PI, a1 = (k + 1) / 6 * Math.PI; m.limb([x - s * 0.7 + s * Math.cos(a0) * 0.7, 7.2 + Math.sin(a0) * 0.7, z], [x - s * 0.7 + s * Math.cos(a1) * 0.7, 7.2 + Math.sin(a1) * 0.7, z], 0.2, 0.2, 8, stripe(k + 8), 0.45); }
            m.box(x - s * 1.4 - 0.3, 6.1, z - 0.3, x - s * 1.4 + 0.3, 6.9, z + 0.3, '#ffe08a', 1).box(x - s * 1.4 - 0.36, 6.9, z - 0.36, x - s * 1.4 + 0.36, 7.05, z + 0.36, '#2f6b45', 0.4);
            m.quad([x - s * 1.4 - 2.4, 0.04, z - 2.4], [x - s * 1.4 + 2.4, 0.04, z - 2.4], [x - s * 1.4 + 2.4, 0.04, z + 2.4], [x - s * 1.4 - 2.4, 0.04, z + 2.4], '#ffe9b8', 0.75, 0, up);
        });
        // A cottage: walls, a steep snowy gable roof over the eaves, a chimney, a door with a
        // wreath and lit windows on the side facing the road.
        const walls = ['#c8473e', '#3f7d55', '#efe4cf', '#b65a3a'], trims = ['#ffffff', '#e3be6a'];
        const cottage = (x, z, w, d, h, s) => {
            const c = pick(walls), x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, face = s > 0 ? x0 - 0.05 : x1 + 0.05, n = [-s, 0, 0];
            m.box(x0, 0, z0, x1, h, z1, c, 0.25);
            const ridge = h + w * 0.55;
            [[z0 - 0.4, z1 + 0.4]].forEach(([a, b2]) => {
                m.quad([x0 - 0.5, h - 0.2, a], [x, ridge, a], [x, ridge, b2], [x0 - 0.5, h - 0.2, b2], '#f7f9fc', 0.35, 0, [-0.7, 0.7, 0]);
                m.quad([x, ridge, a], [x1 + 0.5, h - 0.2, a], [x1 + 0.5, h - 0.2, b2], [x, ridge, b2], '#f7f9fc', 0.35, 0, [0.7, 0.7, 0]);
            });
            [z0, z1].forEach((zz, i) => m.tri([x0, h, zz], [x, ridge - 0.2, zz], [x1, h, zz], c, 0.25, 0, [0, 0, i ? 1 : -1]));
            m.box(x + w * 0.2, h, z - 0.5, x + w * 0.2 + 0.9, ridge + 0.8, z + 0.4, '#7a4a38', 0.2).box(x + w * 0.2 - 0.1, ridge + 0.8, z - 0.6, x + w * 0.2 + 1, ridge + 1.1, z + 0.5, '#f7f9fc', 0.35);
            m.quad([face, 0, z - 0.7], [face, 0, z + 0.7], [face, 2.4, z + 0.7], [face, 2.4, z - 0.7], '#5a3626', 0.3, 0, n);
            m.sphere(face - s * 0.05, 1.9, z, 0.45, '#2f7d4a', 0.4, [0.3, 1, 1], null, 8, 4).sphere(face - s * 0.1, 1.55, z, 0.12, '#d8343c', 0.8, null, null, 5, 3);
            [z - d * 0.32, z + d * 0.32].forEach(wz => m.quad([face, h * 0.45, wz - 0.55], [face, h * 0.45, wz + 0.55], [face, h * 0.8, wz + 0.55], [face, h * 0.8, wz - 0.55], '#ffd27a', 0.95, 0, n));
            m.box(x0 - 0.05, h - 0.25, z0 - 0.05, x1 + 0.05, h, z1 + 0.05, pick(trims), 0.4);
        };
        [-1, 1].forEach(s => {
            for (let z = rand() * 4; z < len - 4; z += 9 + rand() * 5) cottage(s * (POLE_IN + 5 + rand() * 6), z + 3, 6 + rand() * 2, 6 + rand() * 2, 3.8 + rand() * 1.2, s);
            for (let z = rand() * 6; z < len - 6; z += 13 + rand() * 6) cottage(s * (POLE_IN + 20 + rand() * 10), z + 4, 8 + rand() * 3, 8 + rand() * 3, 5 + rand() * 2, s);
            // Candy-cane fence along the front.
            for (let z = 0; z < len; z += 2.5) m.limb([s * (POLE_IN - 1), 0, z], [s * (POLE_IN - 1), 1.6, z], 0.12, 0.12, 6, stripe(Math.round(z / 2.5)), 0.4);
            m.limb([s * (POLE_IN - 1), 1.3, 0], [s * (POLE_IN - 1), 1.3, len], 0.08, 0.08, 6, '#d8343c', 0.4);
            // Heaps of presents.
            for (let k = 0; k < 3; k++) {
                const gx = s * (POLE_IN + 1 + rand() * 2), gz = rand() * len;
                for (let p = 0; p < 4; p++) {
                    const w = 0.6 + rand() * 0.6, px = gx + (rand() - 0.5) * 1.6, pz = gz + (rand() - 0.5) * 1.6, py = p > 2 ? 0.9 : 0, c = pick(['#d8343c', '#3f8fd8', '#f2c14e', '#4cb86a', '#a462d8']);
                    m.box(px - w / 2, py, pz - w / 2, px + w / 2, py + w, pz + w / 2, c, 0.35).box(px - 0.08, py, pz - w / 2 - 0.02, px + 0.08, py + w + 0.02, pz + w / 2 + 0.02, '#fff4d6', 0.6);
                }
            }
            // Snowy hills behind.
            for (let k = 0; k < 3; k++) m.blob(s * (72 + rand() * 20), -6, rand() * len, 18 + rand() * 10, 12 + rand() * 8, 14, '#e4ecf6', 0.22, 0.6, 12, 6);
        });
        // A toy workshop on one side: a long hall, a sawtooth roof, striped smokestacks and a
        // gold gear over its doors.
        if (rand() < 0.7) {
            const s = rand() < 0.5 ? -1 : 1, x = s * (POLE_IN + 13), z = 10 + rand() * (len - 30), w = 10, d = 22, h = 7, face = x - s * w / 2 - 0.05;
            m.box(x - w / 2, 0, z, x + w / 2, h, z + d, '#9c3b36', 0.25).box(x - w / 2 - 0.1, h - 0.3, z - 0.1, x + w / 2 + 0.1, h, z + d + 0.1, '#e3be6a', 0.4);
            for (let k = 0; k < 4; k++) {
                const z0 = z + k * d / 4, z1 = z0 + d / 4;
                m.quad([x - w / 2, h, z0], [x + w / 2, h, z0], [x + w / 2, h + 3, z1], [x - w / 2, h + 3, z1], '#f4f7fb', 0.35, 0, [0, 0.8, -0.6]);
                m.quad([x - w / 2, h, z1], [x + w / 2, h, z1], [x + w / 2, h + 3, z1], [x - w / 2, h + 3, z1], '#ffd27a', 0.9, 0, [0, 0, -1]);
            }
            [z + 4, z + d - 4].forEach((sz, i) => { for (let k = 0; k < 6; k++) m.limb([x + s * 2, h + 3 + k * 1.4, sz], [x + s * 2, h + 3 + (k + 1) * 1.4, sz], 0.8, 0.75, 10, stripe(k + i), 0.35); });
            m.quad([face, 0, z + d / 2 - 2], [face, 0, z + d / 2 + 2], [face, 4.5, z + d / 2 + 2], [face, 4.5, z + d / 2 - 2], '#4a2a1e', 0.3, 0, [-s, 0, 0]);
            for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; m.box(face - s * 0.2, 5.8 + Math.sin(a) * 1.5 - 0.25, z + d / 2 + Math.cos(a) * 1.5 - 0.25, face - s * 0.05, 5.8 + Math.sin(a) * 1.5 + 0.25, z + d / 2 + Math.cos(a) * 1.5 + 0.25, '#f2c14e', 0.8); }
            m.limb([face - s * 0.1, 5.8, z + d / 2], [face - s * 0.15, 5.8, z + d / 2 + 0.01], 1.1, 1.1, 12, '#e3be6a', 0.8);
        }
        // A giant decorated tree, a star on top.
        {
            const s = rand() < 0.5 ? -1 : 1, x = s * (POLE_IN + 3 + rand() * 4), z = rand() * len, bulbs = ['#ff5f5f', '#ffd45c', '#6cb6ff', '#62d98f', '#ff9ad5'];
            m.box(x - 0.6, 0, z - 0.6, x + 0.6, 2.5, z + 0.6, '#5a3d28');
            [[2, 5, 9], [7, 4, 13], [11.5, 3, 17], [15.5, 2, 20.5]].forEach(t => m.cone(x, t[0], z, t[1], t[2], 10, '#1f5a3d', 0.15));
            for (let i = 0; i < 40; i++) { const y = 2.5 + rand() * 17, a = rand() * Math.PI * 2, r = 5 * (1 - y / 21) + 0.1; m.sphere(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0.22, bulbs[i % 5], 1, null, null, 5, 3); }
            m.star(x, 21.4, z, 1.4, '#ffd04a', 1);
        }
        // A great candy-cane arch over the road, lit along its curve.
        if (rand() < 0.5) {
            const z = 10 + rand() * (len - 20), n = 28, at = k => { const a = Math.PI * k / n; return [-Math.cos(a) * 32, Math.sin(a) * 44, z]; };
            for (let k = 0; k < n; k++) m.limb(at(k), at(k + 1), 1.1, 1.1, 10, stripe(k), 0.5);
            for (let k = 1; k < n; k += 2) { const p = at(k + 0.5); m.sphere(p[0], p[1] - 1.6, p[2], 0.4, ['#ffd45c', '#ff6b6b', '#7fd0ff'][k % 3], 1, null, null, 6, 4); }
            m.star(0, 45.8, z, 2.2, '#ffd04a', 1);
        }
        return m;
    }
    // A stretch `len` long of the ice palace (the third night's arena), made to tile end to
    // end, in a few variants (`seed`): a floor of polished ice in pale checks with a deep
    // blue runner down the middle edged in silver; either side, from PALACE_IN out, a
    // colonnade of tall six-sided ice columns on plinths under crystal capitals, joined by
    // arches; behind them a wall of ice with tall glowing windows; braziers of blue fire
    // along the runner's edge; now and then a crystal statue on a plinth; and high over
    // the hall, well above the band, chandeliers of hanging crystals.
    const PALACE_IN = 28;
    function palaceTile(len, seed) {
        const m = new Mesh(), rand = seeded(seed), up = [0, 1, 0], flat = (x0, z0, x1, z1, y, c, e) => m.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], c, e, 0, up);
        for (let i = 0; i < 16; i++) for (let j = 0; j < 6; j++) flat(-80 + 10 * i, len * j / 6, -70 + 10 * i, len * (j + 1) / 6, 0.02, (i + j) % 2 ? '#cfe6f4' : '#e4f2fa', 0.35);
        flat(-9, 0, 9, len, 0.04, '#24427a', 0.3);
        [-1, 1].forEach(s => flat(s * 9 - (s > 0 ? 0.5 : 0), 0, s * 9 + (s > 0 ? 0 : 0.5), len, 0.05, '#dfe8f4', 0.6));
        const ice = ['#a9d6ee', '#bfe3f5', '#98cbe6'];
        [-1, 1].forEach(s => {
            const x = s * PALACE_IN, step = 10;
            for (let z = 0; z < len; z += step) {
                const c = ice[Math.floor(rand() * 3)];
                m.box(x - 2.2, 0, z - 2.2, x + 2.2, 1.6, z + 2.2, '#dcebf6', 0.3);
                m.cone(x, 1.6, z, 1.5, 30, 6, c, 0.35, 1.3);
                m.cone(x, 30, z, 1.4, 32.5, 6, '#e8f7ff', 0.5, 2.6);
                m.shard([x, 32.5, z], 3 + rand() * 2, 0.6, 0, '#c9f4ff', 0.75);
                const at = k => { const a = Math.PI * k / 8; return [x, 28 + Math.sin(a) * 4.5, z + step / 2 - Math.cos(a) * step / 2]; };
                for (let k = 0; k < 8; k++) m.limb(at(k), at(k + 1), 0.5, 0.5, 6, '#d6effb', 0.45);
            }
            // The wall behind, with tall glowing windows.
            const wx = s * (PALACE_IN + 9);
            m.quad([wx, 0, 0], [wx, 0, len], [wx, 40, len], [wx, 40, 0], '#8fbfdc', 0.3, 0, [-s, 0, 0]);
            for (let z = 5; z < len; z += 10) {
                m.quad([wx - s * 0.05, 6, z - 1.6], [wx - s * 0.05, 6, z + 1.6], [wx - s * 0.05, 24, z + 1.6], [wx - s * 0.05, 24, z - 1.6], '#e8fbff', 0.9, 0, [-s, 0, 0]);
                m.tri([wx - s * 0.05, 24, z - 1.6], [wx - s * 0.05, 26.5, z], [wx - s * 0.05, 24, z + 1.6], '#e8fbff', 0.9, 0, [-s, 0, 0]);
            }
            // Braziers of blue fire along the runner.
            for (let z = 5; z < len; z += 20) {
                const bx = s * 22;
                m.cone(bx, 0, z, 0.35, 4, 6, '#9fb4c8', 0.3, 0.25).cone(bx, 4, z, 0.4, 5, 10, '#c8d6e4', 0.4, 1.3);
                m.cone(bx, 5, z, 1.1, 7.6, 8, '#5fe0ff', 1, 0.05).cone(bx, 5, z, 0.6, 7, 8, '#e8fdff', 1, 0.02);
            }
            // A crystal statue now and then.
            if (rand() < 0.6) {
                const sx = s * (PALACE_IN + 4.5), sz = 5 + rand() * (len - 10);
                m.box(sx - 1.5, 0, sz - 1.5, sx + 1.5, 2.5, sz + 1.5, '#dcebf6', 0.3);
                for (let k = 0; k < 5; k++) m.shard([sx + (rand() - 0.5) * 1.6, 2.5, sz + (rand() - 0.5) * 1.6], 3 + rand() * 4, 0.5 + rand() * 0.4, (rand() - 0.5) * 0.8, k % 2 ? '#bff6ff' : '#9fe8ff', 0.8);
            }
        });
        // Chandeliers high over the hall.
        for (let z = 15; z < len; z += 30) {
            for (let k = 0; k < 10; k++) {
                const a = k / 10 * Math.PI * 2, x = Math.cos(a) * 5, zz = z + Math.sin(a) * 5;
                m.cone(x, 41, zz, 0.05, 44, 5, '#dff6ff', 0.7, 0.5);
                m.limb([x, 44, zz], [0, 48, z], 0.06, 0.06, 4, '#cfe6f4', 0.5);
            }
            m.sphere(0, 44, z, 1.2, '#e8fbff', 1, null, null, 8, 6);
        }
        return m;
    }
    // A lane of little birds (a box `hx` × `hy`, `hz` deep): round little birds of the
    // country's colours packed in loose rows, wings out, so it reads as a flock rather than
    // a wall; seeded so each lane differs. `tin`: the mech bird squad's lanes of tin
    // sparrows, their red a tint over steel, steel wings, beak and tail, eyes glowing cyan.
    function flock(hx, hy, hz, seed, tin) {
        const m = new Mesh(), rand = seeded(seed), cols = tin ? ['#ca858e', '#c27c84', '#d29199', '#b9767e'] : ['#ff3b3b', '#3d9bff', '#ff8f2a', '#f4f1ea', '#ffcf3a'];
        for (let y = -hy + 0.55; y <= hy - 0.45; y += 1.1) for (let x = -hx + 0.55; x <= hx - 0.45; x += 1.15) {
            const px = x + (rand() - 0.5) * 0.45, py = y + (rand() - 0.5) * 0.35, pz = (rand() - 0.5) * hz * 1.4, c = cols[Math.floor(rand() * cols.length)], s = 0.4 + rand() * 0.12, lift = (rand() - 0.5) * 0.5, wing = tin ? '#aab4c2' : c;
            m.sphere(px, py, pz, s, c, 0.4, [1, 0.85, 1.25], null, 5, 3).sphere(px, py + s * 0.55, pz - s * 0.8, s * 0.55, c, 0.4, null, null, 4, 3);
            m.quad([px, py, pz - 0.15], [px + s * 1.9, py + lift, pz - 0.05], [px + s * 1.9, py + lift, pz + 0.2], [px, py, pz + 0.2], wing, 0.35, 0, [0, 1, 0]);
            m.quad([px, py, pz - 0.15], [px - s * 1.9, py - lift, pz - 0.05], [px - s * 1.9, py - lift, pz + 0.2], [px, py, pz + 0.2], wing, 0.35, 0, [0, 1, 0]);
            if (!tin) continue;
            m.box(px - s * 0.08, py + s * 0.45, pz - s * 1.55, px + s * 0.08, py + s * 0.6, pz - s * 1.25, '#e4eaf1', 0.5);
            [-1, 1].forEach(e => m.box(px + e * s * 0.32 - 0.05, py + s * 0.62 - 0.05, pz - s * 1.1 - 0.05, px + e * s * 0.32 + 0.05, py + s * 0.62 + 0.05, pz - s * 1.1 + 0.05, MECH_GLOW, 1));
            m.tri([px - s * 0.3, py, pz + s], [px + s * 0.3, py, pz + s], [px, py + s * 0.35, pz + s * 1.9], '#8d97a6', 0.35, 0, [0, 1, 0]);
        }
        return m;
    }
    // A tower of toy blocks from the ground to its collision height (2 × hy), 4.4 across.
    // Counted in whole blocks (a running sum of 4.4s can fall a hair short of the height
    // and add a sliver of a block on top).
    function stack(h) {
        const m = new Mesh(), rand = seeded(h.seed + 3), height = h.hy * 2, n = Math.max(1, Math.round(height / 4.4));
        for (let k = 0; k < n; k++) {
            const c = TOYS[Math.floor(rand() * TOYS.length)], y = k * 4.4, top = k === n - 1 ? height : y + 4.4;
            m.box(-2.2, y, -2.2, 2.2, top - 0.08, 2.2, c, 0.2).box(-1.6, y + 0.6, -2.25, 1.6, top - 0.7, -2.2, '#fff4d6', 0.3);
        }
        return m;
    }
    // A plump heart about 2 across, one piece the same shape from every side as it turns,
    // rounded all over like a balloon (its point included): its outline drawn in towards
    // the middle ring by ring, each point standing out of the plane, front and back, by how
    // far the outline inflates there (the square root of a smooth bulge that is zero at the
    // edge, so the rim is round), not by which ring it is on, which would leave a ridge.
    function heart() {
        const m = new Mesh(), N = 56, R = 9, depth = 0.55, mid = [0, 0.06], edge = [];
        for (let i = 0; i < N; i++) {
            const t = i / N * Math.PI * 2;
            edge.push([Math.pow(Math.sin(t), 3), (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) / 16]);
        }
        // The bulge: ∇²u = −1 inside the outline, 0 on it, relaxed on a grid.
        const G = 64, x0 = -1.1, y0 = -1.0, h = 2.2 / (G - 1), inside = new Uint8Array(G * G), u = new Float32Array(G * G);
        const within = (x, y) => { let c = false; for (let i = 0, j = N - 1; i < N; j = i++) { const a = edge[i], b = edge[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
        for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) inside[i * G + j] = within(x0 + i * h, y0 + j * h) ? 1 : 0;
        for (let it = 0; it < 400; it++) for (let i = 1; i < G - 1; i++) for (let j = 1; j < G - 1; j++) {
            const k = i * G + j;
            if (inside[k]) u[k] += 1.9 * ((u[k - G] + u[k + G] + u[k - 1] + u[k + 1] + h * h) / 4 - u[k]);
        }
        const top = u.reduce((a, v) => Math.max(a, v), 0);
        const bulge = (x, y) => {
            const fx = Math.min(G - 1.001, Math.max(0, (x - x0) / h)), fy = Math.min(G - 1.001, Math.max(0, (y - y0) / h)), i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j;
            const v = u[i * G + j] * (1 - a) * (1 - b) + u[(i + 1) * G + j] * a * (1 - b) + u[i * G + j + 1] * (1 - a) * b + u[(i + 1) * G + j + 1] * a * b;
            return Math.sqrt(Math.max(0, v) / top);
        };
        const at = (i, j, side) => {
            const e = edge[i % N], f = Math.cos(j / R * Math.PI / 2), x = mid[0] + (e[0] - mid[0]) * f, y = mid[1] + (e[1] - mid[1]) * f;
            return [x, y, j ? side * depth * bulge(x, y) : 0];
        };
        [-1, 1].forEach(side => {
            for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) {
                const a = at(i, j, side), b = at(i + 1, j, side), c = at(i + 1, j + 1, side), d = at(i, j + 1, side);
                const out = [(a[0] + c[0]) / 2 - mid[0], (a[1] + c[1]) / 2 - mid[1], (a[2] + c[2]) / 2];
                let n = norm(cross(sub(c, a), sub(d, b)));
                if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = [-n[0], -n[1], -n[2]];
                m.quad(a, b, c, d, '#ff4d6d', 0.6, 0, n);
            }
        });
        return m;
    }

    // ---------------- Bosses ----------------
    // Built around the boss's own origin (x, y, z in the simulation), matching the weak
    // points listed in bosses.js.
    // The giant snowman: three balls of packed snow standing in a drift, coal eyes with a
    // glint, rosy cheeks, a coal smile and a ridged carrot, a top hat with a holly sprig,
    // a striped knitted scarf with a knot and a fringed tail, coal buttons, forked twig
    // arms and mittens with cuffs. Its weak points: the mittens, the nose, the belly.
    function snowmanBoss() {
        const m = new Mesh(), red = '#d8343c', cream = '#f4f1ea', green = '#2f8f4e';
        const coals = ['#1d1d1d', '#2a2628', '#141414'];
        // A point on the front of a ball (centre height cy, radius r), `out` above it.
        const front = (cy, r, x, y, out) => [x, y, -Math.sqrt(Math.max(0, r * r - x * x - (y - cy) * (y - cy))) - out];
        const nugget = (p, r, seed) => m.snow(p[0], p[1], p[2], r, { seed, amp: 0.25, seg: 6, rings: 4, colors: coals, emi: 0.04 });
        m.snow(0, 0.4, 0, 7.6, { scale: [1, 0.2, 1], seed: 2, amp: 0.08, seg: 32, rings: 10, emi: 0.1 });
        m.snow(0, 6, 0, 6, { seed: 3, seg: 36, rings: 20, emi: 0.12 });
        m.snow(0, 15, 0, 4.6, { seed: 5, seg: 32, rings: 18, emi: 0.12 });
        m.snow(0, 21.8, 0, 3.3, { seed: 7, seg: 28, rings: 16, emi: 0.12, amp: 0.03 });
        // Face.
        [-1, 1].forEach(s => {
            const eye = front(21.8, 3.3, s * 1.15, 22.9, 0.15);
            nugget(eye, 0.46, 11 + s);
            m.sphere(eye[0] - 0.15, eye[1] + 0.17, eye[2] - 0.36, 0.11, '#ffffff', 1, null, null, 5, 4);
            const cheek = front(21.8, 3.3, s * 1.95, 21.55, -0.05);
            m.sphere(cheek[0], cheek[1], cheek[2], 0.6, '#ff9aa6', 0.2, [1, 0.75, 0.3], null, 10, 6);
        });
        for (let i = -3; i <= 3; i++) nugget(front(21.8, 3.3, i * 0.48, 20.45 + 0.09 * i * i, 0.05), 0.24, 20 + i);
        m.tube(0, 22.2, -5.6, -3.0, 0.03, 0.56, 10, '#ff8a2f', 0.25);
        [-3.55, -4.15, -4.75].forEach(z => { const r = 0.03 + 0.53 * (z + 5.6) / 2.6 + 0.03; m.tube(0, 22.2, z - 0.06, z + 0.06, r, r, 10, '#e0661a', 0.2); });
        // Top hat with a holly sprig on its band.
        m.cone(0, 24.35, 0, 3.3, 24.75, 18, '#1a1a1e', 0.05, 3.3).cone(0, 24.75, 0, 2.15, 28.2, 18, '#1a1a1e', 0.05, 2.3).cone(0, 28.2, 0, 2.3, 28.45, 18, '#25252b', 0.05, 2.3);
        m.cone(0, 25, 0, 2.22, 25.75, 18, red, 0.2, 2.22);
        m.sphere(-1.05, 25.8, -2.05, 0.75, green, 0.15, [1, 0.38, 0.16], null, 8, 5).sphere(-0.3, 26.0, -2.15, 0.7, green, 0.15, [1, 0.36, 0.16], null, 8, 5);
        [[-0.75, 25.55, -2.32], [-0.48, 25.3, -2.3], [-1.0, 25.28, -2.28]].forEach(p => m.sphere(p[0], p[1], p[2], 0.26, '#e02f3a', 0.4, null, null, 7, 5));
        // Knitted scarf: stripes round the neck, a knot, a tail down the front.
        m.cone(0, 18.5, 0, 3.6, 18.9, 20, red, 0.15, 3.85).cone(0, 18.9, 0, 3.85, 19.3, 20, cream, 0.2, 3.85).cone(0, 19.3, 0, 3.85, 19.75, 20, red, 0.15, 3.55);
        m.sphere(1.25, 18.95, -3.6, 0.75, red, 0.15, [1, 0.8, 0.6], null, 10, 6);
        for (let k = 0; k < 4; k++) {
            const y0 = 18.3 - 0.8 * (k + 1), y1 = y0 + 0.82, z = front(15, 4.6, 1.3, (y0 + y1) / 2, 0.15)[2];
            m.box(0.75, y0, z - 0.3, 1.85, y1, z, red, 0.15).box(0.74, y0, z - 0.32, 1.86, y0 + 0.18, z - 0.02, cream, 0.2);
        }
        for (let f = 0; f < 5; f++) { const x = 0.85 + f * 0.25, z = front(15, 4.6, 1.3, 15.4, 0.3)[2]; m.bar([x, 15.1, z], [x, 14.4, z - 0.1], 0.12, red, 0.15); }
        // Coal buttons down the front.
        [[15, 4.6, 16.2], [15, 4.6, 17.7], [6, 6, 8.6], [6, 6, 6.2]].forEach((b, i) => nugget(front(b[0], b[1], 0, b[2], 0.1), 0.5, 30 + i));
        // Forked twig arms, and mittens with a cuff and a thumb.
        [-1, 1].forEach(s => {
            const brown = '#6a4a30', dark = '#54391f';
            m.bar([s * 4.0, 16.3, 0], [s * 5.7, 16.7, -0.5], 0.36, brown).bar([s * 5.6, 16.7, -0.5], [s * 7.4, 17.0, -1.15], 0.3, brown);
            m.bar([s * 5.4, 16.65, -0.45], [s * 6.1, 18.1, -0.5], 0.2, dark).bar([s * 6.05, 18.05, -0.5], [s * 6.5, 18.6, -0.45], 0.12, dark);
            m.bar([s * 6.4, 16.85, -0.85], [s * 6.9, 15.9, -0.7], 0.16, dark);
            m.sphere(s * 8, 17, -1.4, 1.0, '#c8333b', 0.2, [1, 1.1, 0.85], null, 12, 8);
            m.sphere(s * 7.15, 17, -1.25, 0.72, cream, 0.25, [0.45, 1, 1], null, 10, 6);
            m.sphere(s * 8.35, 17.85, -1.55, 0.42, '#c8333b', 0.2, null, null, 8, 6);
        });
        return m;
    }
    // The mech snowman: a snowman still (three white balls, a top hat, a knitted scarf, a
    // carrot nose, a smile), but built like a model kit: its balls cut in a few flat
    // facets that catch the light, with light showing through the seams where they join.
    // What is machine goes with what it does: it hovers on a jet where the drift would be
    // (its flame below), its eyes are lenses, its buttons lamps, a power core glows where
    // its belly meets its chest, and its arms end in cannons for its barrages. Its weak
    // points: the cannons' muzzles, its face, the core.
    function mechSnowmanBoss() {
        const m = new Mesh(), red = '#d8343c', cream = '#f4f1ea', joint = '#9aa6b4', facets = 10, ringsOf = 7;
        const front = (cy, r, x, y, out) => [x, y, -Math.sqrt(Math.max(0, r * r - x * x - (y - cy) * (y - cy))) - out];
        [[6, 6], [15, 4.6], [21.8, 3.3]].forEach(([y, r]) => {
            m.sphere(0, y, 0, r, MACHINED, 0.28, null, null, facets, ringsOf);
            m.cone(0, y - 0.08, 0, r * 1.012, y + 0.08, facets, LIGHT, 1, r * 1.012);
            [0.75, -0.75].forEach(turn => seam(m, [0, y, 0], r * 1.012, turn, 0.07, LIGHT));
        });
        // The jet: a faceted skirt under the base where the drift was, and its flame.
        m.cone(0, -0.5, 0, 3.4, 1.2, facets, MACHINED, 0.28, 4.8).cone(0, -0.62, 0, 3.0, -0.48, facets, LIGHT, 1, 3.0);
        m.cone(0, -3.6, 0, 0.35, -0.6, 8, '#bff6ff', 1, 2.4).cone(0, -2.2, 0, 0.2, -0.6, 8, '#fff2c8', 1, 1.3);
        // Face: lens eyes, a smile of dark studs, a faceted carrot.
        [-1, 1].forEach(s => {
            const eye = front(21.8, 3.3, s * 1.15, 22.9, 0.1);
            m.sphere(eye[0], eye[1], eye[2], 0.5, '#2a2f38', 0.05, [1, 1, 0.5], null, 8, 5).sphere(eye[0], eye[1], eye[2] - 0.2, 0.26, LIGHT, 1, [1, 1, 0.5], null, 8, 5);
        });
        for (let i = -3; i <= 3; i++) { const p = front(21.8, 3.3, i * 0.48, 20.45 + 0.09 * i * i, 0.02); m.sphere(p[0], p[1], p[2], 0.2, '#2a2f38', 0.05, null, null, 5, 3); }
        m.tube(0, 22.2, -5.6, -3.0, 0.03, 0.56, 6, '#ff8a2f', 0.3);
        // Top hat with a lamp on its band.
        m.cone(0, 24.35, 0, 3.3, 24.75, facets, '#1a1a1e', 0.05, 3.3).cone(0, 24.75, 0, 2.15, 28.2, facets, '#1a1a1e', 0.05, 2.3).cone(0, 28.2, 0, 2.3, 28.45, facets, '#25252b', 0.05, 2.3);
        m.cone(0, 25, 0, 2.24, 25.75, facets, red, 0.2, 2.24).sphere(-0.9, 25.4, -2.2, 0.32, '#ffd58a', 1, null, null, 6, 4);
        // Knitted scarf with its knot and tail.
        m.cone(0, 18.5, 0, 3.6, 18.9, 20, red, 0.15, 3.85).cone(0, 18.9, 0, 3.85, 19.3, 20, cream, 0.2, 3.85).cone(0, 19.3, 0, 3.85, 19.75, 20, red, 0.15, 3.55);
        m.sphere(1.25, 18.95, -3.6, 0.75, red, 0.15, [1, 0.8, 0.6], null, 10, 6);
        for (let k = 0; k < 4; k++) {
            const y0 = 18.3 - 0.8 * (k + 1), y1 = y0 + 0.82, z = front(15, 4.6, 1.3, (y0 + y1) / 2, 0.15)[2];
            m.box(0.75, y0, z - 0.3, 1.85, y1, z, red, 0.15).box(0.74, y0, z - 0.32, 1.86, y0 + 0.18, z - 0.02, cream, 0.2);
        }
        // Lamps for buttons, and the power core between belly and chest.
        [[15, 4.6, 16.2], [15, 4.6, 17.7], [6, 6, 8.6], [6, 6, 6.2]].forEach(b => { const p = front(b[0], b[1], -0.6, b[2], 0.05); m.sphere(p[0], p[1], p[2], 0.42, '#ffd58a', 1, null, null, 6, 4); });
        m.tube(0, 12.4, -4.6, -2.6, 1.25, 1.25, facets, joint, 0.2).sphere(0, 12.4, -4.6, 0.95, '#ffb35c', 1, [1, 1, 0.4], null, 10, 6);
        // Arms: faceted white limbs with a joint, ending in cannons with glowing muzzles.
        [-1, 1].forEach(s => {
            m.bar([s * 4.0, 16.3, 0], [s * 6.0, 16.5, -0.6], 0.42, MACHINED, 0.28).sphere(s * 6.0, 16.5, -0.6, 0.55, joint, 0.2, null, null, 6, 4).bar([s * 6.0, 16.5, -0.6], [s * 8.4, 16.4, -1.0], 0.38, MACHINED, 0.28);
            m.tube(s * 8.4, 16.4, -3.2, -0.6, 0.9, 0.8, 8, MACHINED, 0.28).tube(s * 8.4, 16.4, -3.3, -3.12, 0.95, 0.95, 8, LIGHT, 1);
        });
        return m;
    }
    function nutcrackerBoss() {
        const m = nutcracker(new Mesh(), 0, true);
        [-1, 1].forEach(s => { m.box(s * 1.6, 13.2, -0.9, s * 2.7, 14, 0.9, '#e3be6a', 0.4); for (let k = 0; k < 4; k++) m.box(s * (1.7 + k * 0.25), 12.6, -0.85, s * (1.8 + k * 0.25), 13.2, -0.75, '#e3be6a', 0.4); });
        m.tube(0, 10, -2.8, -1, 2, 2, 14, '#f2ede0', 0.15).tube(0, 10, -2.9, -2.6, 2.08, 2.08, 14, '#c8333b', 0.2).tube(0, 10, -1.2, -0.9, 2.08, 2.08, 14, '#c8333b', 0.2);
        m.bar([-1.7, 13, 0], [-5.4, 14, -0.8], 0.75, '#b8262e').sphere(-5.5, 14, -0.8, 0.5, '#f2d2b6').bar([-5.5, 14, -0.8], [-3, 11.2, -2.6], 0.18, '#e3be6a');
        m.bar([1.7, 13, 0], [4.8, 15.6, -0.6], 0.75, '#b8262e').sphere(5.2, 16, -0.6, 0.5, '#f2d2b6').bar([5.3, 16.4, -0.6], [6.2, 21.5, -0.6], 0.3, '#dfe6f0', 0.5);
        m.box(4.6, 15.9, -0.9, 6.0, 16.2, -0.3, '#e3be6a', 0.4);
        // A blue sash and a medal; a gold star on the drum's face and gold cords zigzagging
        // round its side.
        m.bar([-1.35, 13.7, -0.97], [1.35, 8.9, -0.97], 0.5, '#3a5fc8', 0.2).star(-0.85, 12.6, -1.02, 0.34, '#ffd45c', 0.7);
        m.star(0, 10, -2.95, 1.1, '#e3be6a', 0.6);
        for (let k = 0; k < 12; k++) {
            const a = k / 12 * Math.PI * 2, b = a + Math.PI / 12, r = 2.03;
            m.bar([Math.cos(a) * r, 10 + Math.sin(a) * r, -2.55], [Math.cos(b) * r, 10 + Math.sin(b) * r, -1.25], 0.09, '#e3be6a', 0.4);
        }
        return m;
    }
    // A sitting teddy bear, rounded but squared off (blob), with stitched seams, button
    // eyes, a bow tie and a wind-up key in its head. Weak points: the key, both paw
    // pads and the belly (bosses.js).
    function bearBoss() {
        const m = new Mesh(), fur = '#a8703f', cream = '#ecd3a8', pad = '#d9a27c', dark = '#2a1a12';
        [-1, 1].forEach(s => {
            m.blob(s * 3.9, 2.4, -3.2, 2.3, 2.3, 3.2, fur, 0.1).blob(s * 3.9, 2.5, -6.35, 1.6, 1.7, 0.4, pad, 0.15, 0.45);
            m.blob(s * 6.6, 10.8, -1.6, 1.9, 3.6, 2, fur, 0.1).blob(s * 7.4, 9.8, -3.1, 1.4, 1.3, 0.6, pad, 0.15, 0.45);
            m.blob(s * 3.7, 22.4, -0.2, 1.6, 1.5, 0.9, fur, 0.1, 0.6).blob(s * 3.7, 22.3, -0.95, 1, 0.9, 0.3, pad, 0.15, 0.6);
            m.sphere(s * 1.8, 20, -4.05, 0.5, dark, 0.05, null, null, 8, 6).sphere(s * 1.65, 20.15, -4.5, 0.13, '#ffffff', 0.8);
            m.blob(s * 1.1, 14.4, -4.5, 1, 0.6, 0.3, '#d8343c', 0.2, 0.7);
        });
        m.blob(0, 9.2, 0, 6, 6.6, 5, fur, 0.1).blob(0, 8.6, -4.6, 3.8, 4.4, 0.9, cream, 0.12, 0.5);
        m.blob(0, 18.6, -0.3, 4.8, 4.2, 4, fur, 0.1).blob(0, 17.4, -4, 2.1, 1.6, 1.3, cream, 0.12, 0.5);
        m.blob(0, 18.2, -5.25, 0.8, 0.55, 0.4, dark, 0.05, 0.6).blob(0, 14.4, -4.65, 0.4, 0.45, 0.3, '#a8242c', 0.2, 0.7);
        m.bar([0, 17.75, -5.4], [0, 16.95, -5.3], 0.13, dark);
        [-1, 1].forEach(s => m.bar([0, 16.95, -5.3], [s * 0.7, 17.2, -5.2], 0.13, dark));
        // Stitches down the belly patch.
        for (let y = 5.2; y < 12.4; y += 1.1) m.box(-0.07, y, -5.56, 0.07, y + 0.6, -5.48, dark);
        // Toe beans on the foot pads, brows, polka dots on the bow tie, a patched arm and a
        // seam over the top of the head.
        [-1, 1].forEach(s => {
            [-0.75, 0, 0.75].forEach(d => m.blob(s * 3.9 + d, 3.75, -6.72, 0.36, 0.32, 0.16, '#c98a64', 0.15, 0.7));
            m.bar([s * 1.3, 21.15, -3.95], [s * 2.3, 21.4, -3.75], 0.18, dark);
            [[0.75, 14.6], [1.35, 14.15]].forEach(p => m.sphere(s * p[0], p[1], -4.85, 0.13, '#fff4d6', 0.4, null, null, 5, 4));
        });
        m.blob(6.45, 12.1, -3.45, 0.95, 0.95, 0.22, '#6a8fc8', 0.15, 0.5);
        [[5.6, 12.1], [7.3, 12.1], [6.45, 11.25], [6.45, 12.95]].forEach(p => m.box(p[0] - 0.08, p[1] - 0.2, -3.72, p[0] + 0.08, p[1] + 0.2, -3.62, '#f4f1ea', 0.2));
        for (let a = -1.0; a <= 0.75; a += 0.25) m.box(-0.07, 18.6 + 4.25 * Math.cos(a) - 0.07, -0.3 + 4.05 * Math.sin(a) - 0.2, 0.07, 18.6 + 4.25 * Math.cos(a) + 0.07, -0.3 + 4.05 * Math.sin(a) + 0.2, dark);
        m.cone(0, 22.8, 0, 0.36, 25.6, 8, '#e3be6a', 0.35, 0.36);
        [-1, 1].forEach(s => {
            m.bar([s * 0.3, 25.6, -0.4], [s * 1.8, 25.8, -0.4], 0.38, '#e3be6a', 0.35).bar([s * 1.8, 25.8, -0.4], [s * 1.9, 28, -0.4], 0.38, '#e3be6a', 0.35);
            m.bar([s * 1.9, 28, -0.4], [s * 0.3, 28.2, -0.4], 0.38, '#e3be6a', 0.35).bar([s * 0.3, 28.2, -0.4], [s * 0.3, 25.6, -0.4], 0.38, '#e3be6a', 0.35);
        });
        return m;
    }
    // The ice dragon, facing −z: one long body lofted from the top of its neck to a
    // tapering tail (pale plates underneath, darker scales along the back) ending in a
    // crystal blade, ice crystals down its spine; a horned head with glowing eyes, brow
    // ridges, cheek fins and a frosty glow between half-open jaws (where the beam leaves,
    // MOUTH); four short legs tucked back with claws. The lunge's box (DRAGON_HALF,
    // DRAGON_BODY) is its torso. Its wings are their own mesh (dragonWing), flapped by
    // the renderer. Weak points: the belly, both wings, the back of the head.
    const DRAGON = { ice: '#bfe1f0', ice2: '#afd5e8', back: '#90bcd5', pale: '#e6f6fc', pale2: '#d0e9f4', crystal: '#8fe8ff', horn: '#eef9ff' };
    function dragonBody() {
        const m = new Mesh(), c = DRAGON;
        const spine = [[-7.3, 3.45, 0, 0.9, 1.0], [-6.6, 2.75, 0, 1.0, 1.15], [-5.8, 1.95, 0, 1.15, 1.25], [-4.8, 1.15, 0, 1.5, 1.5], [-3.6, 0.6, 0, 2.05, 1.85],
            [-2, 0.35, 0, 2.3, 1.9], [0, 0.25, 0, 2.4, 1.95], [2, 0.15, 0, 2.35, 1.95], [4, 0.05, 0.1, 2.05, 1.75], [6, -0.1, 0.3, 1.6, 1.45],
            [8, -0.35, 0.55, 1.15, 1.05], [10, -0.6, 0.6, 0.8, 0.72], [12, -0.85, 0.35, 0.52, 0.46], [14, -1.1, -0.1, 0.3, 0.27], [15.6, -1.3, -0.45, 0.1, 0.09]]
            .map(([z, y, x, rx, ry]) => ({ x, y, z, rx, ry }));
        const skin = (k, i, a) => Math.abs(a - Math.PI) < 1 ? (k % 2 ? c.pale2 : c.pale) : a < 0.55 || a > Math.PI * 2 - 0.55 ? c.back : (i + k) % 2 ? c.ice2 : c.ice;
        m.loft(spine, 14, skin, 0.2);
        // Crystals down the spine, biggest over the shoulders, smaller ones between.
        for (let k = 1; k < spine.length - 2; k++) {
            const a = spine[k], b = spine[k + 1], size = Math.min(1, a.ry / 1.6);
            m.shard([a.x, a.y + a.ry * 0.92, a.z], 0.5 + 1.1 * size, 0.18 + 0.22 * size, 0.55, c.crystal, 0.6);
            m.shard([(a.x + b.x) / 2, (a.y + b.y) / 2 + (a.ry + b.ry) / 2 * 0.9, (a.z + b.z) / 2], 0.3 + 0.45 * size, 0.12 + 0.12 * size, 0.4, c.crystal, 0.6);
        }
        // The tail's crystal blade, upright.
        const t = spine[spine.length - 1], blade = [[t.x, t.y, t.z - 0.4], [t.x, t.y + 1.4, t.z + 1.1], [t.x, t.y, t.z + 2.8], [t.x, t.y - 1.3, t.z + 1.1]];
        [1, -1].forEach(s => { m.tri(blade[0], blade[1], blade[2], c.crystal, 0.6, 0, [s, 0, 0]).tri(blade[0], blade[2], blade[3], c.crystal, 0.6, 0, [s, 0, 0]); });
        // Head: skull, a long upper jaw, a dropped lower jaw with teeth, the glow between.
        m.sphere(0, 4.15, -8.1, 1, c.ice, 0.2, [1.15, 0.95, 1.45], null, 12, 8);
        m.loft([[-8.5, 4.05, 0.95, 0.68], [-9.4, 4.0, 0.78, 0.52], [-10.15, 3.95, 0.56, 0.38], [-10.55, 3.9, 0.28, 0.2], [-10.7, 3.88, 0.02, 0.02]]
            .map(([z, y, rx, ry]) => ({ x: 0, y, z, rx, ry })), 10, (k, i, a) => Math.abs(a - Math.PI) < 1.1 ? c.pale : k % 2 ? c.ice2 : c.ice, 0.2);
        m.loft([[-8.3, 3.05, 0.85, 0.36], [-9.5, 2.88, 0.62, 0.27], [-10.15, 2.8, 0.38, 0.18], [-10.35, 2.78, 0.02, 0.02]]
            .map(([z, y, rx, ry]) => ({ x: 0, y, z, rx, ry })), 10, (k, i, a) => Math.abs(a - Math.PI) < 1.3 ? c.pale2 : c.ice2, 0.2);
        m.sphere(0, 3.28, -9.3, 1, '#7ff6ff', 1, [0.5, 0.16, 0.95], null, 10, 6);
        [-1, 1].forEach(s => {
            [-9.0, -9.5, -10.0].forEach((z, i) => {
                const w = 0.62 - i * 0.12;
                m.cone(s * w, 3.5, z, 0.09, 3.18, 4, '#ffffff', 0.5);
                m.cone(s * (w - 0.08), 3.05, z + 0.2, 0.08, 3.32, 4, '#ffffff', 0.5);
            });
            m.sphere(s * 0.66, 4.45, -8.9, 0.22, '#6ee7ff', 1, [0.9, 0.7, 1.4], null, 8, 6);
            m.bar([s * 0.35, 4.72, -9.25], [s * 0.98, 4.95, -8.45], 0.26, c.pale, 0.3);
            m.sphere(s * 0.22, 4.18, -10.5, 0.08, '#3a6a85', 0.2, null, null, 5, 4);
            // Swept-back horns, a big pair and a small one, and a crystal fin on each cheek.
            const big = [[s * 0.55, 4.85, -7.8], [s * 0.85, 5.55, -6.7], [s * 1.0, 6.05, -5.4], [s * 0.95, 6.2, -4.5]], bigR = [0.3, 0.22, 0.13, 0.02];
            for (let i = 0; i < 3; i++) m.limb(big[i], big[i + 1], bigR[i], bigR[i + 1], 7, c.horn, 0.35).sphere(big[i + 1][0], big[i + 1][1], big[i + 1][2], bigR[i + 1], c.horn, 0.35, null, null, 6, 4);
            m.limb([s * 0.95, 4.3, -7.6], [s * 1.5, 4.6, -6.8], 0.16, 0.09, 6, c.horn, 0.35).limb([s * 1.5, 4.6, -6.8], [s * 1.75, 4.7, -6.2], 0.09, 0.01, 6, c.horn, 0.35);
            m.tri([s * 1.0, 3.95, -8.2], [s * 1.85, 4.75, -6.9], [s * 1.15, 3.35, -7.3], c.crystal, 0.5, 0, [s, 0, 0]);
            // Legs tucked back, three claws each.
            [-2.6, 3.0].forEach(z => {
                const hip = [s * 1.7, -0.4, z], knee = [s * 2.25, -1.6, z + 0.5], foot = [s * 2.05, -2.15, z + 1.5];
                m.limb(hip, knee, 0.62, 0.42, 8, c.ice2, 0.2).sphere(knee[0], knee[1], knee[2], 0.42, c.ice2, 0.2, null, null, 8, 5);
                m.limb(knee, foot, 0.42, 0.28, 8, c.ice2, 0.2).sphere(foot[0], foot[1], foot[2], 0.34, c.pale, 0.2, null, null, 8, 5);
                for (let k = -1; k <= 1; k++) m.limb(foot, [foot[0] + k * 0.24, foot[1] - 0.32, foot[2] + 0.6], 0.09, 0.01, 5, c.horn, 0.4);
            });
        });
        return m;
    }
    // A wing, from the shoulder (origin) out along +x: an arm along its leading edge to the
    // wrist, four long fingers fanning back from there, and the membrane between them
    // with scalloped edges, in two blues, both faces; a claw at the wrist and crystals on
    // the forearm. About 10 out and 6 front to back.
    function dragonWing() {
        const m = new Mesh(), c = DRAGON, mem = ['#9fcbe2', '#8cbcd6'];
        const root = [0, 0, -0.5], elbow = [3.6, 0.75, -1.5], wrist = [6.6, 1.25, -0.7], back = [0.4, 0, 3.4];
        const tips = [[10.3, 1.65, 0.9], [9.1, 1.25, 3.3], [7.0, 0.85, 4.5], [4.5, 0.45, 4.4]];
        const toward = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), mid = (a, b) => a.map((v, i) => (v + b[i]) / 2);
        const sheet = (a, b, d, color) => [1, -1].forEach(s => m.tri(a, b, d, color, 0.3, 0, [0, s, 0]));
        for (let i = 0; i < 3; i++) {
            const dip = toward(mid(tips[i], tips[i + 1]), wrist, 0.22);
            sheet(wrist, tips[i], dip, mem[i % 2]); sheet(wrist, dip, tips[i + 1], mem[i % 2]);
        }
        const dip = toward(mid(tips[3], back), elbow, 0.2);
        sheet(root, elbow, back, mem[1]); sheet(elbow, wrist, tips[3], mem[1]); sheet(elbow, tips[3], dip, mem[0]); sheet(elbow, dip, back, mem[0]);
        m.limb(root, elbow, 0.34, 0.26, 8, '#d6eef8', 0.3).sphere(elbow[0], elbow[1], elbow[2], 0.3, '#d6eef8', 0.3, null, null, 8, 5);
        m.limb(elbow, wrist, 0.26, 0.2, 8, '#d6eef8', 0.3).sphere(wrist[0], wrist[1], wrist[2], 0.26, '#d6eef8', 0.3, null, null, 8, 5);
        tips.forEach(p => m.limb(wrist, p, 0.14, 0.04, 6, '#d6eef8', 0.3));
        m.limb(wrist, [wrist[0] + 0.3, wrist[1] + 0.35, wrist[2] - 0.7], 0.11, 0.01, 5, c.horn, 0.4);
        [[3.6, 1.0, -1.5], [5.1, 1.25, -1.1]].forEach((p, i) => m.shard(p, 0.7 - i * 0.2, 0.14, 0.35, c.crystal, 0.6));
        return m;
    }
    // The second night's last boss, the Frost Phoenix, facing −z: a slender body (white
    // breast, pale blue back), a gold beak and glowing eyes, a crest of three long plumes
    // rising from its head, talons tucked under, and a fan of long tail plumes rising
    // behind it like a halo, each ending in a glowing eye, so they show from in front. Its
    // feathers run from ice white to frost-fire cyan and violet at the tips. Its wings are
    // their own mesh (birdWing), flapped by the renderer. Weak points: the breast, both
    // wings, the forehead (bosses.js).
    const BIRD = { back: '#a9d8f0', side: '#cfeaf8', breast: '#f4fbff', tip: '#8fe8ff', violet: '#b9a3ff', gold: '#ffd36e' };
    // A plume's vane: a leaf `len` along `d` from `root`, `w` across, facing ±z, ice white
    // at the root and `tip` coloured at the end.
    function vane(m, root, d, len, w, base, tip, emi) {
        const n = norm(d), s = norm(cross(n, [0, 0, 1])), at = (k, off) => root.map((v, i) => v + n[i] * len * k + s[i] * off);
        const a = at(0, 0), b1 = at(0.45, w / 2), b2 = at(0.45, -w / 2), c1 = at(0.8, w * 0.36), c2 = at(0.8, -w * 0.36), e = at(1, 0);
        [-1, 1].forEach(f => {
            const face = [0, 0, f];
            m.tri(a, b1, b2, base, emi, 0, face).tri(b1, c1, c2, tip, emi + 0.2, 0, face).tri(b1, c2, b2, tip, emi + 0.2, 0, face).tri(c1, e, c2, tip, emi + 0.4, 0, face);
        });
    }
    function iceBird() {
        const m = new Mesh(), c = BIRD;
        m.loft([[-3.7, 1.7, 0.7, 0.8], [-2.7, 0.65, 1.2, 1.15], [-1, 0.45, 1.35, 1.2], [1, 0.45, 1.2, 1.05], [2.6, 0.55, 0.75, 0.7], [3.6, 0.7, 0.3, 0.3]]
            .map(([z, y, rx, ry]) => ({ x: 0, y, z, rx, ry })), 14, (k, i, a) => Math.abs(a - Math.PI) < 1.2 ? c.breast : a < 0.6 || a > Math.PI * 2 - 0.6 ? c.back : c.side, 0.3);
        m.sphere(0, 2.4, -4.3, 0.95, c.side, 0.3, [0.9, 0.95, 1.1], null, 12, 8);
        // A strong hooked beak; stern brows over glowing eyes; a crown of ice spikes.
        m.tube(0, 2.25, -5.95, -5.0, 0.04, 0.36, 8, c.gold, 0.45).cone(0, 2.25, -5.9, 0.14, 1.75, 6, c.gold, 0.45);
        [-1, 1].forEach(s => m.bar([s * 0.15, 2.95, -5.15], [s * 0.75, 3.15, -4.75], 0.16, '#e9fbff', 0.5));
        [[-0.75, -0.5], [-0.4, -0.25], [0, 0], [0.4, -0.25], [0.75, -0.5]].forEach(([x, drop]) => m.shard([x, 2.95 + drop * 0.4, -3.9], 1.4 + drop, 0.22, 0.6, Math.abs(x) > 0.5 ? c.tip : '#e9fbff', 0.65));
        [-1, 1].forEach(s => {
            m.sphere(s * 0.42, 2.62, -4.95, 0.2, '#6ee7ff', 1, null, null, 6, 4);
            // Talons tucked under, three claws each.
            const knee = [s * 0.7, -0.6, 0.8], foot = [s * 0.75, -1.05, 1.6];
            m.limb(knee, foot, 0.2, 0.14, 6, c.gold, 0.3);
            for (let k = -1; k <= 1; k++) m.limb(foot, [foot[0] + k * 0.18, foot[1] - 0.2, foot[2] + 0.45], 0.07, 0.01, 4, '#e8f6ff', 0.4);
        });
        // The crest: three long plumes rising from the back of its head, curving back.
        [[-0.9, 6.3, -2.6], [0, 7.0, -2.3], [0.9, 6.3, -2.6]].forEach((tip, i) => {
            const root = [tip[0] * 0.2, 3.05, -4.2], bend = [tip[0] * 0.6, 4.9, -3.9];
            m.limb(root, bend, 0.11, 0.08, 5, c.breast, 0.4).limb(bend, tip, 0.08, 0.03, 5, c.breast, 0.4);
            vane(m, bend, sub(tip, bend), Math.hypot(...sub(tip, bend)) * 1.05, 0.75, c.breast, i === 1 ? c.violet : c.tip, 0.5);
            m.sphere(tip[0], tip[1], tip[2], 0.2, i === 1 ? c.violet : c.tip, 1, null, null, 6, 4);
        });
        // The tail: seven long plumes rising behind it in a fan, each with a glowing eye.
        for (let k = -3; k <= 3; k++) {
            const a = k / 3 * 1.25, len = 8.5 - Math.abs(k) * 0.6, root = [k * 0.15, 0.8, 3.2];
            const tip = [Math.sin(a) * len, 1.2 + Math.cos(a) * len * 0.85, 6.2 - Math.abs(k) * 0.3], d = sub(tip, root), knee = root.map((v, i) => v + d[i] * 0.55);
            m.limb(root, knee, 0.16, 0.1, 5, c.breast, 0.35);
            vane(m, knee, d, len * 0.62, 1.5 - Math.abs(k) * 0.1, k % 2 ? c.side : c.breast, k % 2 ? c.violet : c.tip, 0.4);
            const eye = knee.map((v, i) => v + norm(d)[i] * len * 0.5);
            m.sphere(eye[0], eye[1], eye[2] - 0.1, 0.34, k % 2 ? c.tip : c.violet, 1, [1, 1, 0.4], null, 8, 5);
            m.sphere(eye[0], eye[1], eye[2] - 0.2, 0.15, c.gold, 1, [1, 1, 0.4], null, 6, 4);
        }
        return m;
    }
    // A wing, from the shoulder (origin) out along +x about 9 and spread up and out
    // facing forward like a heraldic phoenix's: a pale arm to the wrist, long primaries
    // fanning up and out from there like tongues of frost-fire, and secondaries hanging
    // down from the arm; tips glowing cyan and violet; both faces.
    // Crystal spikes stand along its leading edge, a tall one at the wrist.
    const PRIMARY = k => -0.55 + k * 0.33, PRIMARY_LEN = k => 6.2 - Math.abs(k - 2.5) * 0.4;
    function birdWing() {
        const m = new Mesh(), c = BIRD, wrist = [4.4, 1.7, 0];
        m.limb([0, 0, 0], wrist, 0.3, 0.2, 6, '#e6f5fd', 0.35);
        // Coverts: a pale sheet over the inner wing.
        [[[0, 0.3, 0], wrist, [4.6, -0.6, 0]], [[0, 0.3, 0], [4.6, -0.6, 0], [0.4, -1.6, 0]]].forEach(t => [-1, 1].forEach(f => m.tri(t[0], t[1], t[2], c.side, 0.35, 0, [0, 0, f])));
        for (let k = 1; k <= 4; k++) m.shard(wrist.map(v => v * k / 5), 0.55 + k * 0.2, 0.2, 0.15, '#e9fbff', 0.6);
        m.shard(wrist, 2.4, 0.34, 0.2, '#bff6ff', 0.75);
        for (let k = 0; k < 6; k++) vane(m, wrist, [Math.cos(PRIMARY(k)), Math.sin(PRIMARY(k)), 0.05], PRIMARY_LEN(k), 0.92, k % 2 ? c.back : c.side, k % 2 ? c.violet : c.tip, 0.35);
        for (let k = 0; k < 5; k++) {
            const root = [0.6 + k * 0.85, 0.4 + k * 0.28, 0.05], a = -1.75 + k * 0.17;
            vane(m, root, [Math.cos(a), Math.sin(a), 0.05], 3.0 - k * 0.15, 0.95, c.breast, k % 2 ? c.tip : c.side, 0.3);
        }
        return m;
    }
    // Reborn: frost-fire flames licking on past each primary's tip, violet and cyan.
    function birdWingFlare() {
        const m = new Mesh(), wrist = [4.4, 1.7, 0];
        for (let k = 0; k < 6; k++) {
            const d = [Math.cos(PRIMARY(k)), Math.sin(PRIMARY(k)), 0.05], tip = wrist.map((v, i) => v + d[i] * PRIMARY_LEN(k) * 0.9);
            vane(m, tip, d, 2.4 - Math.abs(k - 2.5) * 0.2, 0.7, '#d9c8ff', k % 2 ? '#8fe8ff' : '#b98bff', 0.9);
        }
        return m;
    }
    // Reborn, the phoenix wears more: a floating crown of crystals over its head, a gem
    // glowing on its breast, and an outer fan of nine longer plumes behind its tail, their
    // eyes violet and gold.
    function iceBirdReborn() {
        const m = new Mesh(), c = BIRD;
        for (let i = 0; i < 7; i++) {
            const a = (i - 3) * 0.42, p = [Math.sin(a) * 1.25, 3.8 + Math.cos(a) * 0.35, -4.1 + Math.abs(i - 3) * 0.1];
            m.shard(p, 0.9 + (i === 3 ? 0.7 : i % 2 ? 0.2 : 0.4), 0.18, 0.1, i % 2 ? c.violet : c.gold, 0.9);
        }
        m.sphere(0, 0.6, -3.4, 0.42, '#c9a8ff', 1, [1, 1.25, 0.5], null, 10, 6).sphere(0, 0.6, -3.55, 0.2, '#ffffff', 1, null, null, 6, 4);
        for (let k = -4; k <= 4; k++) {
            const a = k / 4 * 1.45, len = 10.5 - Math.abs(k) * 0.5, root = [k * 0.2, 0.9, 3.6];
            const tip = [Math.sin(a) * len, 1.2 + Math.cos(a) * len * 0.85, 7.2 - Math.abs(k) * 0.3], d = sub(tip, root), knee = root.map((v, i) => v + d[i] * 0.6);
            m.limb(root, knee, 0.12, 0.08, 5, c.breast, 0.45);
            vane(m, knee, d, len * 0.55, 1.2, '#e8e0ff', k % 2 ? c.gold : c.violet, 0.6);
            const eye = knee.map((v, i) => v + norm(d)[i] * len * 0.45);
            m.sphere(eye[0], eye[1], eye[2] + 0.1, 0.3, k % 2 ? c.violet : c.gold, 1, [1, 1, 0.4], null, 8, 5);
        }
        return m;
    }
    // A crystal curtain's wall: ice crystals in loose rows over `2 hx` across and `h` tall
    // (and one row spare above, for the renderer to slide it down as they fall), sparse
    // enough that walls behind one another do not fill in each other's openings; facing
    // −z. Its see-through sheet and the glowing posts either side of its opening are
    // drawn separately.
    const CURTAIN_STEP = 2.6;
    function curtain(hx, h, seed) {
        const m = new Mesh(), rand = seeded(seed), step = CURTAIN_STEP;
        for (let x = -hx + 0.6; x <= hx - 0.6; x += step) {
            for (let y = 0; y < h + step; y += step) {
                const px = x + (rand() - 0.5) * 1.2, py = y + (rand() - 0.5) * 1.2, r = 0.18 + rand() * 0.14, col = rand() < 0.5 ? '#dffaff' : '#9fefff';
                const p = [[px + r, py, 0], [px, py, r], [px - r, py, 0], [px, py, -r]];
                for (let i = 0; i < 4; i++) [[px, py + r * 1.6, 0], [px, py - r * 1.6, 0]].forEach(t => m.tri(p[i], p[(i + 1) % 4], t, col, 0.9));
            }
        }
        return m;
    }
    // A flat glowing sheet, 2 × 2 facing −z, scaled to a curtain's wall.
    function sheet(color) { return new Mesh().quad([-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], color, 1, 0, [0, 0, -1]); }
    // The second night's gingerbread man, facing −z, about 8.5 tall round his middle and
    // drawn chibi: a big round head on a small body with stubby arms and legs, thick
    // rounded cookie edged with scalloped white icing; big glossy eyes with sparkles, rosy
    // cheeks and an icing smile; a red bow tie, two gumdrop buttons, icing zigzags at his
    // cuffs, and a little Santa hat at a jaunty tilt. His little wings are their own mesh
    // (cuteWing), fluttered by the renderer. Weak points: his face, both hands, his tummy
    // between the buttons (bosses.js).
    const GINGER = { cookie: '#c07a3e', icing: '#fffaf2', pink: '#ff9fb4', eye: '#2a1a12', red: '#d8343c' };
    function gingerMan(m, k, wings) {
        const c = GINGER, s = v => v * k, p = (x, y, z) => [s(x), s(y), s(z)];
        const part = (x, y, hx, hy, eps) => m.blob(s(x), s(y), 0, s(hx), s(hy), s(0.78), c.cookie, 0.18, eps || 0.6, 14, 8);
        part(0, 2.3, 2.25, 2.05, 0.75); part(0, -1.15, 1.55, 1.6);
        [-1, 1].forEach(sd => {
            part(sd * 2.35, -0.45, 0.95, 0.62); part(sd * 0.8, -3.2, 0.68, 0.85);
            // Icing zigzags at the cuffs.
            [[sd * 3.0, -0.45, 0.62], [sd * 0.8, -3.6, 0.55]].forEach(([x, y, h], j) => {
                for (let i = 0; i < 3; i++) {
                    const a = j ? [x - 0.42 + i * 0.28, y] : [x, y - h * 0.7 + i * h * 0.47], b = j ? [x - 0.28 + i * 0.28, y + 0.22] : [x + sd * 0.18, y - h * 0.47 + i * h * 0.47];
                    m.bar(p(a[0], a[1], -0.8), p(b[0], b[1], -0.8), s(0.13), c.icing, 0.45);
                }
            });
            // Big glossy eyes with two sparkles, rosy cheeks.
            m.sphere(s(sd * 0.78), s(2.45), s(-0.8), s(0.55), c.icing, 0.5, [1, 1.15, 0.35], null, 10, 6);
            m.sphere(s(sd * 0.78), s(2.36), s(-0.9), s(0.38), c.eye, 0.1, [1, 1.15, 0.35], null, 10, 6);
            m.sphere(s(sd * 0.78 - 0.14), s(2.6), s(-1.02), s(0.13), '#ffffff', 1, [1, 1, 0.4], null, 6, 4);
            m.sphere(s(sd * 0.78 + 0.12), s(2.2), s(-1.0), s(0.07), '#ffffff', 1, [1, 1, 0.4], null, 5, 3);
            m.sphere(s(sd * 1.5), s(1.72), s(-0.8), s(0.42), c.pink, 0.35, [1, 0.65, 0.3], null, 8, 5);
            // The bow tie's wings.
            m.blob(s(sd * 0.42), s(0.4), s(-0.85), s(0.4), s(0.28), s(0.18), c.red, 0.35, 0.7);
        });
        // Scalloped icing round the head, an icing smile, the bow tie's knot, the buttons.
        for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; m.sphere(s(Math.cos(a) * 1.95), s(2.3 + Math.sin(a) * 1.78), s(-0.74), s(0.14), c.icing, 0.5, null, null, 5, 4); }
        for (let i = -2; i <= 2; i++) m.sphere(s(i * 0.26), s(1.5 - 0.05 * (4 - i * i)), s(-0.86), s(0.09), c.icing, 0.6, null, null, 5, 4);
        m.blob(0, s(0.4), s(-0.92), s(0.16), s(0.18), s(0.16), '#a8242c', 0.35, 0.7);
        [['#4cb86a', -0.55], ['#e0473f', -1.6]].forEach(([col, y]) => m.sphere(0, s(y), s(-0.8), s(0.32), col, 0.4, [1, 0.85, 0.6], null, 8, 5));
        // A little Santa hat, tilted, with a white rim and pompom.
        m.limb(p(0.4, 4.0, 0), p(1.7, 6.0, 0.3), s(1.15), s(0.06), 10, c.red, 0.3);
        m.sphere(s(0.4), s(4.0), 0, s(1), '#ffffff', 0.4, [1.3, 0.32, 0.95], null, 10, 6);
        m.sphere(s(1.75), s(6.05), s(0.3), s(0.32), '#ffffff', 0.5, null, null, 8, 5);
        if (wings) [-1, 1].forEach(sd => m.sphere(s(sd * 1.1), s(-0.3), s(0.9), s(0.75), c.icing, 0.45, [1.4, 0.8, 0.3], null, 8, 5));
        return m;
    }
    function gingerBoss() { return gingerMan(new Mesh(), 1, false); }
    // A little wing from the shoulder out along +x, about 4 across: three rounded white
    // feathers tipped with pink, both faces.
    function cuteWing() {
        const m = new Mesh();
        [[1.0, 0.4, 0.55], [2.2, 0.7, 0.5], [3.2, 1.1, 0.42]].forEach(([x, y, r], i) => {
            m.sphere(x, y - i * 0.35, 0, 1, '#fffaf2', 0.45, [r * 2.2, r * 1.2, 0.18], null, 10, 6);
            m.sphere(x + r * 1.3, y - i * 0.35 - 0.1, 0, 1, '#ffb3c1', 0.45, [r * 0.8, r * 0.7, 0.2], null, 8, 5);
        });
        return m;
    }
    // A little gingerbread man about 2 tall with tiny wings; the gingerbread man's ribbons
    // of syrup and cream, his squeeze bottle and piping bag; a small spinning candy cane
    // along x.
    function gingerling() { return gingerMan(new Mesh(), 0.24, true); }
    // A drop of a ribbon of syrup (amber) or cream (white), radius 1; and the length of ribbon
    // joining it to the next, radius 1 from the origin to 1 along z (stretched between them),
    // a glossy streak along its top, so a ribbon pours smooth rather than beaded.
    const RIBBON = { syrup: ['#d98a1e', '#ffd99a'], cream: ['#fff6e6', '#ffffff'] };
    function ribbonDrop([color]) { return new Mesh().sphere(0, 0, 0, 1, color, 0.6, null, null, 12, 8); }
    function ribbonTube([color, shine]) {
        return new Mesh().limb([0, 0, 0], [0, 0, 1], 1, 1, 10, color, 0.6).limb([-0.42, 0.8, 0], [-0.42, 0.8, 1], 0.2, 0.2, 5, shine, 0.9);
    }
    // His bottle of syrup, about 2.6 tall along +y: an amber squeeze bottle with a cream
    // label and a red stripe, a red cap and a nozzle at the top.
    // His piping bag of cream, about 3.3 tall along +y: a cream-white cone of cloth twisted
    // shut at the wide end, a striped band, and a silver star nozzle at the top.
    function creamBag() {
        const m = new Mesh().cone(0, -1.3, 0, 0.8, 1.3, 12, '#f6efe2', 0.45, 0.2).sphere(0, -1.45, 0, 0.28, '#e9dcc6', 0.4, [1, 0.8, 1], null, 8, 5);
        m.cone(0, -0.4, 0, 0.62, -0.15, 12, '#e86a8a', 0.45, 0.56);
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; m.cone(Math.cos(a) * 0.09, 1.3, Math.sin(a) * 0.09, 0.08, 2, 4, '#cfd6e0', 0.6, 0.02); }
        return m.cone(0, 1.25, 0, 0.24, 1.6, 8, '#cfd6e0', 0.6, 0.14);
    }
    function syrupBottle() {
        const m = new Mesh().cone(0, -1.3, 0, 0.62, 0.9, 12, '#c8741a', 0.5, 0.62);
        m.cone(0, 0.9, 0, 0.62, 1.2, 12, '#c8741a', 0.5, 0.36);
        m.cone(0, -0.6, 0, 0.66, 0.4, 12, '#fff3dc', 0.4, 0.66).cone(0, -0.2, 0, 0.67, 0, 12, '#d8343c', 0.4, 0.67);
        m.cone(0, 1.2, 0, 0.4, 1.55, 10, '#d8343c', 0.35, 0.4).cone(0, 1.55, 0, 0.14, 2.1, 8, '#f6f1e8', 0.45, 0.04);
        return m.sphere(-0.3, 0.2, -0.5, 0.16, '#fff3d6', 0.9, [1, 3, 0.4], null, 6, 4);
    }
    // Straight from -1 to 1 along x (scaled by the cane's length either side of its
    // middle), `w` round (as a share of that), striped red and white with a thin green
    // stripe now and then and a glossy streak along it, its crook a round curl `hook` across
    // beyond the +1 end (to +y), sweeping up and back over and ending in a rounded tip; it
    // spins about its middle.
    function candyCane(w, hook) {
        const m = new Mesh(), seg = 24, stripe = k => k % 6 === 5 ? '#3fae5a' : k % 2 ? '#ffffff' : '#e0303c';
        for (let k = 0; k < seg; k++) m.limb([-1 + 2 * k / seg, 0, 0], [-1 + 2 * (k + 1) / seg, 0, 0], w, w, 10, stripe(k), 0.5);
        const arc = 16, from = -Math.PI / 2, to = Math.PI * 1.12, at = a => [1 + Math.cos(a) * hook, hook + Math.sin(a) * hook, 0];
        for (let i = 0; i < arc; i++) m.limb(at(from + (to - from) * i / arc), at(from + (to - from) * (i + 1) / arc), w, i === arc - 1 ? w * 0.95 : w, 10, stripe(seg + i), 0.5);
        const tip = at(to);
        m.sphere(tip[0], tip[1], 0, w * 0.95, stripe(seg + arc), 0.5, null, null, 8, 6).sphere(-1, 0, 0, w, stripe(0), 0.5, null, null, 8, 6);
        m.bar([-0.95, w * 0.75, -w * 0.45], [0.95, w * 0.75, -w * 0.45], w * 0.22, '#ffffff', 0.95);
        return m;
    }
    // The phoenix's feather: a long blade of ice along y, facing z, with a spine, about 1.8
    // long; and its crystal: a small glowing octahedron with spikes.
    function iceFeather() {
        const m = new Mesh();
        [1, -1].forEach(n => m.tri([0, -0.9, 0], [0.36, 0.1, 0], [0, 0.85, 0], '#bfefff', 0.8, 0, [0, 0, n]).tri([0, -0.9, 0], [0, 0.85, 0], [-0.36, 0.1, 0], '#9fe3ff', 0.8, 0, [0, 0, n]));
        return m.bar([0, -0.9, 0], [0, 0.9, 0], 0.07, '#ffffff', 1);
    }
    // A streak of light behind something drifting along +x: a fine sliver from its head (the
    // origin, 1 either side) tapering back to a point at x = -1, a brighter core down the
    // middle (cyan and white unless given other colours).
    function streak(color, core) {
        const m = new Mesh();
        [-1, 1].forEach(f => {
            m.tri([0, 1, 0], [-1, 0, 0], [0, -1, 0], color || '#9fe8ff', 1, 0, [0, 0, f]);
            m.tri([0.05, 0.35, f * 0.01], [-0.8, 0, f * 0.01], [0.05, -0.35, f * 0.01], core || '#f2fdff', 1, 0, [0, 0, f]);
        });
        return m;
    }
    // The phoenix's icicle, a shard of frost-fire about 2.6 long along x: a slender six-sided
    // crystal pointed at both ends, longer in front, three barbs swept back from its tail like
    // a feather's, and a bright core.
    function phoenixShard() {
        const m = new Mesh(), r = 0.36, ring = [];
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; ring.push([0, Math.cos(a) * r, Math.sin(a) * r]); }
        for (let i = 0; i < 6; i++) {
            const p = ring[i], q = ring[(i + 1) % 6];
            m.tri(p, q, [1.6, 0, 0], i % 2 ? '#bff4ff' : '#e9fcff', 0.9).tri(q, p, [-1, 0, 0], i % 2 ? '#8fdcff' : '#c9f2ff', 0.85);
        }
        [0, 2.1, 4.2].forEach(a => {
            const y = Math.cos(a), z = Math.sin(a), tip = [[-0.25, y * r, z * r], [-1.15, y * 0.95, z * 0.95], [-0.75, y * r * 0.5, z * r * 0.5]];
            m.tri(tip[0], tip[1], tip[2], '#a7e8ff', 0.8).tri(tip[0], tip[2], tip[1], '#a7e8ff', 0.8);
        });
        return m.sphere(0.15, 0, 0, 0.2, '#ffffff', 1, [2.6, 1, 1], null, 6, 4);
    }
    function iceCrystal() {
        const m = new Mesh(), r = 0.5, p = [[r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r]];
        for (let i = 0; i < 4; i++) [[0, r * 1.3, 0], [0, -r * 1.3, 0]].forEach(t => m.tri(p[i], p[(i + 1) % 4], t, i % 2 ? '#9fefff' : '#dffaff', 0.9));
        return m;
    }
    function rivalBoss() {
        const m = new Mesh(), dark = '#24222e', trim = '#8a63ff';
        [-1, 1].forEach(s => {
            m.box(s * 1.2, -1.0, -2.2, s * 1.38, -0.82, 2.2, trim, 0.5).box(s * 1.2, -0.82, -2.35, s * 1.38, -0.1, -2.15, trim, 0.5);
            m.sphere(s * 1.1, 1.3, -0.6, 0.85, '#2b2420', 0.05, [1, 1.1, 1]).box(s * 1.1 - 0.2, 1.5, -1.45, s * 1.1 + 0.2, 1.8, -1.35, '#ff7a2f', 1);
        });
        m.box(-1.4, -0.7, -2, 1.4, 0.4, 2, dark).box(-1.4, 0.4, 1.4, 1.4, 1.6, 2, dark).box(-1.42, 0.32, -2.02, 1.42, 0.45, 2.02, trim, 0.4);
        m.sphere(0, 2.1, 0.5, 1, '#3a2b4a', 0.05, [0.85, 1.1, 0.8]).cone(0, 2.6, 0.5, 0.75, 3.6, 8, '#3a2b4a', 0.05);
        [-1, 1].forEach(s => m.sphere(s * 0.28, 2.8, -0.2, 0.12, '#ff3030', 1));
        [-1, 1].forEach(s => {
            m.box(s * 0.5 - 0.35, -0.3, -5.6, s * 0.5 + 0.35, 0.4, -3.8, '#2f2626');
            m.box(s * 0.5 - 0.22, 0.3, -6.1, s * 0.5 + 0.22, 0.8, -5.5, '#2f2626').sphere(s * 0.5 - 0.1, 0.65, -6.15, 0.08, '#ff3030', 1).sphere(s * 0.5 + 0.1, 0.65, -6.15, 0.08, '#ff3030', 1);
            m.bar([s * 0.5, 0.8, -5.8], [s * 0.9, 1.6, -5.6], 0.1, '#5a4a4a');
            m.bar([s * 1, 0.2, -2], [s * 0.5, 0.1, -3.8], 0.06, trim, 0.4);
            // Galloping legs on the dark reindeer, curled runner tips and glowing runes
            // down the sides.
            [-0.22, 0.22].forEach(dx => [-5.3, -4.1].forEach((z, i) => {
                const hip = [s * 0.5 + dx, -0.3, z], knee = [s * 0.5 + dx, -0.85, z + (i ? 0.3 : -0.3)];
                m.bar(hip, knee, 0.12, '#2f2626').bar(knee, [s * 0.5 + dx, -1.25, z + (i ? 0.05 : -0.5)], 0.1, '#2f2626');
            }));
            m.bar([s * 1.29, -0.1, -2.25], [s * 1.29, 0.35, -1.95], 0.16, trim, 0.5).bar([s * 1.29, 0.35, -1.95], [s * 1.29, 0.2, -1.7], 0.14, trim, 0.5);
            m.bar([s * 1.29, -0.9, 2.2], [s * 1.29, -0.55, 2.45], 0.16, trim, 0.5);
            for (let z = -1.5; z <= 1.5; z += 0.75) m.box(s * 1.4, -0.05, z - 0.12, s * 1.44, 0.2, z + 0.12, trim, 1);
        });
        // The rider's tattered cape streaming back.
        const cape = [[-1.05, 0.55], [-0.75, 0.95], [-0.45, 0.45], [-0.1, 0.9], [0.25, 0.5], [0.6, 0.95], [0.95, 0.5]];
        for (let i = 0; i + 1 < cape.length; i++) [1, -1].forEach(n => m.tri([0, 2.75, 0.95], [cape[i][0], cape[i][1], 2.0], [cape[i + 1][0], cape[i + 1][1], 2.0], '#4a2f66', 0.12, 0, [0, 0.4 * n, n]));
        return m;
    }
    function weakPoint(color, emi) { return new Mesh().sphere(0, 0, 0, 0.6, color, emi, null, null, 8, 6); }

    // ---------------- The mech soldier squad ----------------
    // The nutcracker captain built anew, his look kept but for what drives the attacks:
    // chrome bands round his legs, a popgun with a red sight in his right hand and a gold
    // conductor's baton (for his towers) in his left.
    const CHROME = '#cfd6e0';
    function mechSoldiersBoss() {
        const m = nutcracker(new Mesh(), 0, true);
        [-1, 1].forEach(s => [3.1, 4.9, 6.7].forEach(y => m.box(s * 0.2, y, -0.66, s * 1.4, y + 0.38, 0.66, CHROME, 0.4)));
        m.bar([1.7, 13, 0], [2.4, 12, -2.4], 0.7, '#b8262e').sphere(2.4, 12, -2.5, 0.45, '#f2d2b6');
        m.bar([2.4, 11.9, -0.8], [2.4, 12.3, -3.2], 0.55, '#8a5a32').bar([2.4, 12.45, -2.6], [2.4, 12.45, -5.3], 0.32, CHROME, 0.5);
        m.box(2.2, 12.7, -4.9, 2.6, 13.05, -3.9, '#3a3f4a', 0.2).sphere(2.4, 12.45, -5.42, 0.24, '#ff3b3b', 1, null, null, 8, 5).sphere(2.4, 12.88, -4.95, 0.12, '#ff3b3b', 1, null, null, 6, 4);
        m.bar([-1.7, 13, 0], [-3, 11.6, -2], 0.7, '#b8262e').sphere(-3, 11.6, -2.15, 0.45, '#f2d2b6');
        m.bar([-3, 11.6, -2.15], [-3.6, 14.4, -3.2], 0.1, '#e3be6a', 0.7).sphere(-3.6, 14.45, -3.2, 0.18, '#f6f1e8', 0.8, null, null, 6, 4);
        return m;
    }
    // A toy biplane for a soldier to sit in (facing −z, its cockpit about the origin, the
    // soldier's legs inside): a rounded body in `color` with a cream belly band, two wings
    // across in gold with struts between, a tail fin, wheels, and a nose for the
    // propeller (drawn turning, `propeller`) at (0, 3.5, −3.9).
    function toyPlane(color) {
        const m = new Mesh().blob(0, 3.4, 0.2, 1.45, 1.6, 3.9, color, 0.3, 0.6, 12, 8).blob(0, 3.4, -3.5, 1.05, 1.05, 0.6, '#f2ede0', 0.35, 0.8, 10, 6);
        m.box(-1.48, 2.5, -1.2, 1.48, 2.9, 1.6, '#f2ede0', 0.3);
        [[2.0, 0], [6.3, 0.2]].forEach(([y, back]) => m.blob(0, y, -1.6 + back, 6.4, 0.18, 1.15, '#f2c14e', 0.35, 0.35, 14, 4));
        [-1, 1].forEach(s => [-2.3, -0.9].forEach(z => m.bar([s * 4.6, 2.1, z], [s * 4.6, 6.2, z + 0.2], 0.14, '#3a3f4a', 0.2)));
        m.blob(0, 4.8, 3.9, 0.18, 1.6, 1.0, color, 0.3, 0.5, 6, 4).blob(0, 3.6, 3.9, 2.4, 0.15, 0.8, '#f2c14e', 0.35, 0.35, 10, 4);
        [-1, 1].forEach(s => { m.bar([s * 0.9, 2.2, -1.4], [s * 1.2, 0.8, -1.6], 0.12, '#3a3f4a', 0.2); m.sphere(s * 1.25, 0.6, -1.6, 0.5, '#26262c', 0.15, [0.5, 1, 1], null, 8, 5); });
        return m.sphere(0, 3.5, -4.05, 0.3, '#e3be6a', 0.6, null, null, 8, 5);
    }
    function propeller() {
        const m = new Mesh();
        [0, Math.PI].forEach(a => m.blob(Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0, 1.05, 0.22, 0.06, '#8a5a32', 0.35, 0.5, 8, 4));
        return m;
    }
    // A soldier's carrier, facing −z, about 3.2 across and 4.4 long at the origin's scale: a
    // tracked chassis CART_H tall (steel hull, a tread down each side over three road wheels,
    // yellow and black hazard stripes and two headlamps at the front, exhaust stacks at the
    // back, a collar on top for the piston); its piston, 1 tall (stretched to its height) from
    // the collar up, three chrome sleeves each narrower than the one below; and a jet of
    // flame 1 long down from the hull, for when it flies.
    const CART_H = 1.9;
    function cartBase() {
        const m = new Mesh().box(-1.25, 0.45, -2.1, 1.25, CART_H, 2.1, '#4c5463', 0.3).box(-1.3, CART_H - 0.12, -2.15, 1.3, CART_H, 2.15, '#6a7384', 0.35);
        [-1, 1].forEach(s => {
            m.box(s * 1.25, 0, -2.2, s * 1.7, 0.95, 2.2, '#1c1e24', 0.1);
            for (let z = -1.9; z <= 1.9; z += 0.38) m.box(s * 1.24, 0.92, z - 0.12, s * 1.71, 1.0, z + 0.12, '#2c2f37', 0.1);
            [-1.4, 0, 1.4].forEach(z => m.limb([s * 1.72, 0.5, z], [s * 1.76, 0.5, z], 0.42, 0.42, 10, '#8a93a3', 0.35));
        });
        for (let i = 0; i < 5; i++) m.box(-1.2 + i * 0.5, 1.05, -2.13, -0.95 + i * 0.5, 1.4, -2.1, i % 2 ? '#1c1c1c' : '#f2c14e', 0.5);
        [-0.8, 0.8].forEach(x => m.sphere(x, 1.6, -2.14, 0.18, '#fff3c0', 1, [1, 1, 0.4], null, 8, 5));
        [-0.7, 0.7].forEach(x => m.cone(x, CART_H, 1.8, 0.14, CART_H + 0.7, 8, '#3a3f4a', 0.2, 0.12));
        return m.cone(0, CART_H, 0, 0.95, CART_H + 0.25, 14, '#3d434e', 0.2, 0.95);
    }
    function piston() {
        const m = new Mesh();
        [[0, 0.4, 0.78], [0.36, 0.72, 0.62], [0.68, 1, 0.46]].forEach(([y0, y1, r], i) => {
            m.cone(0, y0, 0, r, y1, 12, i % 2 ? '#7d8796' : '#9aa5b4', 0.3, r);
            m.cone(0, y1 - 0.03, 0, r * 1.08, y1, 12, '#3d434e', 0.15, r * 1.08);
        });
        return m;
    }
    function jetFlame() { return new Mesh().cone(0, -1, 0, 0.02, 0, 10, '#ff9a3c', 1, 0.6).cone(0, -0.7, 0, 0.02, 0.02, 8, '#fff6d8', 1, 0.32); }
    // The squad's soldiers, 20 tall as the ranks are (stretched to stand the band's height):
    // the gunner (red, a hatch in its chest whose two doors, `hatchDoor`, each 0.7 wide from its
    // hinge at the origin toward −x, swing open on a chrome barrel, `soldierBarrel`, built along
    // +y, run out along −z); the musician (blue, its beard a jaw, `soldierJaw`, that drops about
    // its back edge to put out a trumpet, `soldierHorn`, built along +y to be turned to face
    // −z: a silver mouthpiece, a lead pipe and a tuning slide below it, three valve casings
    // with pearl buttons on top, and a bell flaring to a rolled rim); the charger (green, a
    // spiked silver helmet over its hat and a bayonet levelled forward).
    function soldierGunner() { return nutcracker(new Mesh(), 0, false, '#d83a3a').box(-0.75, 10.2, -0.97, 0.75, 11.8, -0.93, '#2a1212'); }
    function hatchDoor() { return new Mesh().box(-0.7, -0.75, -0.06, 0, 0.75, 0.04, '#c22f36', 0.3).box(-0.7, -0.75, -0.08, 0, -0.62, 0.05, '#e3be6a', 0.5).box(-0.7, 0.62, -0.08, 0, 0.75, 0.05, '#e3be6a', 0.5); }
    function soldierBarrel() { return new Mesh().cone(0, 0, 0, 0.36, 1, 10, CHROME, 0.5, 0.36).cone(0, 1, 0, 0.42, 1.18, 10, '#5a6270', 0.3, 0.42).cone(0, 1.17, 0, 0.24, 1.19, 10, '#141418', 0.1, 0.24); }
    function soldierMusician() { return nutcracker(new Mesh(), 0, false, '#2f62c8', true); }
    function soldierJaw() { return new Mesh().box(-1.02, -1.2, -1.22, 1.02, 0, 0, '#f6f6f6').box(-0.8, -0.2, -1.24, 0.8, 0, -1.1, '#2a1212'); }
    function soldierHorn() {
        const brass = '#e8c25a', light = '#f8e08e', m = new Mesh().cone(0, 0, 0, 0.1, 0.3, 8, '#dcdfe4', 0.7, 0.17);
        m.limb([0, 0.3, 0], [0, 2.3, 0], 0.09, 0.1, 8, brass, 0.65);
        m.limb([0, 0.7, -0.42], [0, 2.1, -0.42], 0.09, 0.09, 8, brass, 0.6);
        [[0.7, 0], [2.1, -0.42]].forEach(([y, z]) => m.limb([0, y, z], [0, y, z === 0 ? -0.42 : 0], 0.09, 0.09, 6, brass, 0.6));
        [1.05, 1.4, 1.75].forEach(y => {
            m.limb([0, y, -0.62], [0, y, 0.32], 0.15, 0.15, 10, light, 0.7);
            m.limb([0, y, 0.32], [0, y, 0.52], 0.05, 0.05, 6, '#dcdfe4', 0.6).sphere(0, y, 0.56, 0.11, '#fff8ee', 0.8, [1, 1, 0.5], null, 8, 5);
        });
        m.cone(0, 2.3, 0, 0.1, 3.2, 16, brass, 0.7, 0.55).cone(0, 3.2, 0, 0.55, 3.55, 16, light, 0.75, 1.05);
        return m.cone(0, 3.5, 0, 1.12, 3.6, 16, '#c99a38', 0.6, 1.05);
    }
    function soldierCharger() {
        const m = nutcracker(new Mesh(), 0, false, '#2f8a4a');
        m.cone(0, 20.2, 0, 1.15, 21.2, 12, '#c9d0da', 0.5, 0.9).cone(0, 21.2, 0, 0.3, 23.4, 8, '#e6ebf2', 0.6);
        m.bar([1.25, 9.4, -0.2], [1.25, 10.4, -3.8], 0.3, '#6b4524', 0.2).bar([1.25, 10.4, -3.8], [1.25, 10.7, -6.2], 0.14, '#e6ebf2', 0.6);
        return m;
    }
    // A popgun for the captain's men, along −z from the grip at the origin: a wooden stock,
    // a chrome barrel and a red sight; and the flash at its muzzle as it fires.
    function popgun() {
        return new Mesh().bar([0, 0, 0.6], [0, 0.1, -1.6], 0.3, '#8a5a32', 0.2).bar([0, 0.25, -1.4], [0, 0.25, -4.4], 0.18, CHROME, 0.5).sphere(0, 0.55, -3.9, 0.16, '#ff3b3b', 0.9, null, null, 6, 4);
    }
    function muzzleFlash() {
        const m = new Mesh().sphere(0, 0, 0, 0.7, '#fff6c8', 1, null, null, 8, 6);
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; m.tri([0, 0, 0], [Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0], [Math.cos(a + 0.35) * 0.8, Math.sin(a + 0.35) * 0.8, 0], '#ffd45c', 1); }
        return m;
    }
    // A popgun's walnut of radius 1: a wrinkled shell in a few browns (golden for the
    // squad's own popguns), a ridge round it where its halves meet, and a little point at
    // one end.
    function walnut(gold) {
        const m = new Mesh().snow(0, 0, 0, 1, { seed: 4, amp: 0.12, seg: 14, rings: 10, scale: [0.92, 1, 0.92], colors: gold ? ['#e8c25a', '#d4a944', '#f2d27a', '#c99a38'] : ['#a8743f', '#9a6835', '#b8834b', '#8c5d2e'], emi: gold ? 0.75 : 0.35 });
        for (let i = 0; i < 20; i++) {
            const a = i / 20 * Math.PI * 2, b = (i + 1) / 20 * Math.PI * 2;
            m.limb([0, Math.cos(a), Math.sin(a) * 0.95], [0, Math.cos(b), Math.sin(b) * 0.95], 0.09, 0.09, 4, gold ? '#a87a24' : '#7a4e24', 0.3);
        }
        return m.cone(0, 0.95, 0, 0.16, 1.25, 6, gold ? '#a87a24' : '#7a4e24', 0.3);
    }

    // ---------------- The mech bird squad ----------------
    // A bird of the squad cast in metal, its shape kept: its own colours a tint over
    // polished steel, bright on top and dark beneath as chrome is (what glows, such as an
    // owl's eyes, kept), eyes glowing cyan (MECH_EYES: where, how big), a glowing core in
    // its breast, a little jet glowing at its tail, and wings of overlapping steel feathers
    // edged with light.
    const STEEL = hex('#a9b3c1'), CHROME_TOP = hex('#f2f6fb'), CHROME_LOW = hex('#3e4653'), MECH_GLOW = '#7ff6ff';
    const MECH_EYES = { sparrow: [[0.1, 0.24, -0.5], 0.05], goose: [[0.11, 0.9, -1.13], 0.045], starling: [[0.09, 0.2, -0.53], 0.045], eagle: [[0.17, 0.77, -0.82], 0.075], crow: [[0.1, 0.28, -0.66], 0.06] };
    function chromed(m, keep) {
        for (let i = 0; i < m.v.length; i += 11) {
            if (m.v[i + 9] >= 0.9) continue;
            const ny = m.v[i + 4], lit = ny > 0.2 ? CHROME_TOP : ny < -0.2 ? CHROME_LOW : STEEL;
            for (let c = 0; c < 3; c++) m.v[i + 6 + c] = m.v[i + 6 + c] * keep + lit[c] * (1 - keep);
            m.v[i + 9] = Math.max(m.v[i + 9], 0.3);
        }
        return m;
    }
    function mechBird(m, kind) {
        chromed(m, 0.38);
        // How far back its body goes, and how wide it is there; where the front of its
        // breast is, a little below its middle.
        let back = 0, w = 0, top = 0, front = 0;
        for (let i = 0; i < m.v.length; i += 11) { top = Math.max(top, m.v[i + 1]); if (Math.abs(m.v[i + 1]) < 0.3) back = Math.max(back, m.v[i + 2]); }
        for (let i = 0; i < m.v.length; i += 11) if (m.v[i + 2] > back * 0.6) w = Math.max(w, Math.abs(m.v[i]));
        const low = -top * 0.3;
        for (let i = 0; i < m.v.length; i += 11) if (Math.abs(m.v[i + 1] - low) < top * 0.15 && Math.abs(m.v[i]) < w) front = Math.min(front, m.v[i + 2]);
        const eye = MECH_EYES[kind], r = Math.max(0.05, w * 0.35);
        if (eye) [-1, 1].forEach(s => m.sphere(s * eye[0][0], eye[0][1], eye[0][2], eye[1], MECH_GLOW, 1, null, null, 6, 4));
        // A glowing core in its breast, ringed in dark steel.
        m.sphere(0, low, front - r * 0.05, r * 0.75, '#2f3540', 0.3, [1, 1, 0.4], null, 10, 5).sphere(0, low, front - r * 0.25, r * 0.45, MECH_GLOW, 1, [1, 1, 0.5], null, 8, 4);
        m.tube(0, 0, back * 0.92, back * 1.12, r, r * 0.8, 8, '#59606c', 0.3);
        return m.tube(0, 0, back * 1.12, back * 1.5, r * 0.75, 0.01, 8, MECH_GLOW, 1);
    }
    function mechWing(m) {
        let x1 = 0, z0 = 0, z1 = 0, t = 0.02;
        for (let i = 0; i < m.v.length; i += 11) { x1 = Math.max(x1, m.v[i]); z0 = Math.min(z0, m.v[i + 2]); z1 = Math.max(z1, m.v[i + 2]); t = Math.max(t, m.v[i + 1]); }
        const col = [m.v[6], m.v[7], m.v[8]], wing = new Mesh();
        for (let k = 0; k < 4; k++) {
            const f = 1 - k * 0.15, lift = k * t * 0.3;
            wing.box(x1 * k / 4, -t + lift, z0 * f, x1 * Math.min(1, (k + 1.3) / 4), t + lift, z1 * f, col, 0.35);
        }
        wing.box(x1 * 0.08, -t * 0.6, z1 * 0.86, x1 * 0.97, t * 1.6, z1 * 1.04, MECH_GLOW, 1);
        return chromed(wing, 0.45);
    }

    // ---------------- Krampus ----------------
    // A hulking beast about 21 tall facing −z, its hooves at the origin: shaggy dark fur on
    // goat's legs bending back at the hock, long curling horns, a red face with glowing
    // eyes, fangs and a lolling tongue, an iron chain slung across him hung with cowbells
    // (a big one on his chest, one at each shoulder: where he is weak), claws, a birch
    // switch in one hand (+x), a chain hanging from the other, and a wicker basket on his
    // back with switches sticking out. His cowbell, birch rod and chain links are thrown.
    const KR_FUR = '#3a2a24', KR_FUR2 = '#4d382e', KR_DARK = '#221714', KR_FACE = '#a02a2a', KR_HORN = '#dccaa4', KR_IRON = '#808894', KR_GOLD = '#d9a93e';
    // An upright chain link centred at p, its ring square to x (or to z, `edge`).
    function link(m, p, edge, s) {
        const w = 0.24 * s, h = 0.42 * s, t = 0.12 * s, at = (u, v) => edge ? [p[0], p[1] + v, p[2] + u] : [p[0] + u, p[1] + v, p[2]];
        return m.bar(at(-w, -h), at(w, -h), t, KR_IRON, 0.35).bar(at(w, -h), at(w, h), t, KR_IRON, 0.35).bar(at(w, h), at(-w, h), t, KR_IRON, 0.35).bar(at(-w, h), at(-w, -h), t, KR_IRON, 0.35);
    }
    // A cowbell `s` across hanging mouth down from (x, y + s, z).
    function bellAt(m, x, y, z, s) {
        m.cone(x, y - 0.9 * s, z, 0.95 * s, y + 0.7 * s, 10, KR_GOLD, 0.45, 0.55 * s);
        m.cone(x, y - 1.0 * s, z, 1.02 * s, y - 0.82 * s, 10, '#b8862c', 0.45, 0.97 * s);
        m.sphere(x, y - 1.05 * s, z, 0.28 * s, '#5a4120', 0.2, null, null, 6, 4);
        return m.bar([x - 0.3 * s, y + 0.72 * s, z], [x, y + 1.05 * s, z], 0.12 * s, '#8a6a2a', 0.3).bar([x, y + 1.05 * s, z], [x + 0.3 * s, y + 0.72 * s, z], 0.12 * s, '#8a6a2a', 0.3);
    }
    function krampusBoss() {
        const m = new Mesh(), rand = seeded(91);
        [-1, 1].forEach(s => {
            m.limb([s * 1.9, 8.2, 0.4], [s * 2.2, 5, -1.3], 1.25, 0.95, 8, KR_FUR, 0.12);
            m.limb([s * 2.2, 5, -1.3], [s * 2.1, 2, 0.9], 0.9, 0.55, 8, KR_FUR2, 0.12);
            m.limb([s * 2.1, 2, 0.9], [s * 2.1, 0.5, 0.1], 0.55, 0.5, 7, KR_FUR, 0.12);
            m.blob(s * 2.1, 0.35, -0.2, 0.7, 0.4, 0.9, KR_DARK, 0.15, 0.6, 8, 5);
        });
        m.blob(0, 11.6, 0.2, 4.2, 4.4, 3.1, KR_FUR, 0.12, 0.7);
        for (let i = 0; i < 46; i++) {
            const a = rand() * Math.PI * 2, y = 8 + rand() * 7.5, rx = 4.1 * Math.cos(a), rz = 3 * Math.sin(a);
            m.limb([rx * 0.9, y, rz * 0.9 + 0.2], [rx * 1.12, y - 0.8 - rand() * 0.7, rz * 1.12 + 0.2], 0.45, 0.02, 5, rand() < 0.5 ? KR_FUR2 : KR_FUR, 0.12);
        }
        for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; m.limb([Math.cos(a) * 3.4, 8.6, Math.sin(a) * 2.6], [Math.cos(a) * 3.8, 6.8, Math.sin(a) * 2.9], 0.55, 0.03, 5, i % 2 ? KR_FUR2 : KR_FUR, 0.12); }
        [-1, 1].forEach(s => {
            m.limb([s * 4, 14, 0], [s * 5.4, 10.6, -1.4], 1.1, 0.85, 8, KR_FUR, 0.12);
            m.limb([s * 5.4, 10.6, -1.4], [s * 5, 7.8, -2.8], 0.85, 0.6, 8, KR_FUR2, 0.12);
            m.blob(s * 5, 7.4, -3, 0.75, 0.6, 0.7, KR_DARK, 0.15, 0.7, 8, 5);
            for (let c = -1; c <= 1; c++) m.limb([s * 5 + c * 0.35, 7, -3.4], [s * 5 + c * 0.45, 6.2, -3.9], 0.13, 0.02, 4, '#ece3cf', 0.3);
        });
        // The head, thrust forward.
        m.blob(0, 16.8, -1.2, 2.1, 2.2, 2.1, KR_FUR, 0.12, 0.7);
        m.blob(0, 16.7, -2.5, 1.6, 1.7, 1.0, KR_FACE, 0.22, 0.6);
        m.blob(0, 15.6, -3.1, 1.1, 0.8, 0.7, KR_DARK, 0.15, 0.7);
        [-1, 1].forEach(s => {
            m.sphere(s * 0.7, 17.4, -3.45, 0.32, '#ffd23f', 1, [1, 0.8, 0.5]).sphere(s * 0.7, 17.4, -3.62, 0.12, '#2a0a00', 0.2, null, null, 6, 4);
            m.limb([s * 0.2, 18.05, -3.55], [s * 1.25, 17.85, -3.3], 0.16, 0.1, 5, KR_DARK, 0.1);
            m.sphere(s * 2.3, 17.2, -0.8, 0.9, KR_FUR2, 0.12, [0.9, 0.35, 0.5]);
            m.cone(s * 0.45, 15.3, -3.75, 0.14, 14.6, 5, '#f4f1ea', 0.3);
            const horn = [[1.1, 18.4, -0.8], [2.0, 20.2, -0.2], [3.3, 21.4, 0.9], [4.6, 21.2, 2.2], [5.3, 20, 3], [5.2, 18.8, 2.6]];
            for (let i = 0; i + 1 < horn.length; i++) {
                const r0 = 0.62 * (1 - i / horn.length) + 0.06, r1 = 0.62 * (1 - (i + 1) / horn.length) + 0.06;
                m.limb([s * horn[i][0], horn[i][1], horn[i][2]], [s * horn[i + 1][0], horn[i + 1][1], horn[i + 1][2]], r0, r1, 7, i % 2 ? KR_HORN : '#c3b08a', 0.2);
            }
        });
        m.limb([0, 15.2, -3.6], [0.2, 14.2, -3.95], 0.32, 0.28, 7, '#e0405a', 0.3).limb([0.2, 14.2, -3.95], [0.5, 13.1, -3.8], 0.28, 0.12, 7, '#e0405a', 0.3);
        // The chain across him, its bells, and the one in his hand.
        for (let i = 0; i <= 12; i++) { const f = i / 12; link(m, [-3.8 + 7.4 * f, 14.8 - 6.2 * f, -2.3 - 0.9 * Math.sin(Math.PI * f) - 0.3 * f], i % 2, 1); }
        for (let i = 0; i < 7; i++) link(m, [-5.1, 6.6 - i * 0.78, -3.3], i % 2, 1);
        bellAt(m, 0, 11.0, -3.8, 1.15);
        [-1, 1].forEach(s => bellAt(m, s * 3.4, 13.4, -3.1, 0.75));
        // The birch switch: a bundle of pale twigs tied with red.
        for (let i = 0; i < 9; i++) { const f = (i - 4) / 4; m.bar([5 + f * 0.15, 7.6, -3.1], [6.7 + f * 1.3, 13.8 - Math.abs(f) * 0.8, -3.3 + f * 0.6], 0.13, i % 2 ? '#ece6d6' : '#c9b48f', 0.25); }
        m.blob(5.3, 8.6, -3.1, 0.45, 0.35, 0.45, '#c8323a', 0.4, 0.8, 8, 5);
        // The basket on his back, more switches in it.
        for (let k = 0; k < 6; k++) m.cone(0, 9.6 + k, 3.9, 2.1 + k * 0.08, 10.6 + k, 12, k % 2 ? '#a77b45' : '#8d6236', 0.15, 2.18 + k * 0.08);
        m.cone(0, 15.6, 3.9, 2.7, 16, 12, '#6e4a28', 0.15, 2.7);
        for (let i = 0; i < 5; i++) m.bar([-1 + i * 0.5, 15.5, 3.6 + (i % 2) * 0.6], [-1.6 + i * 0.8, 19 + (i % 3) * 0.5, 4.4], 0.12, '#ece6d6', 0.2);
        [-1, 1].forEach(s => m.bar([s * 1.6, 15.4, 2.2], [s * 2.6, 14.6, -1.2], 0.3, '#5a3a22', 0.12));
        return m;
    }
    // A chain link lying along x, about 1.8 long and 1.1 across: its ring flat to z or
    // (`edge`) to y.
    function chainLinks() {
        return [false, true].map(edge => {
            const L = 0.8, W = 0.46, t = 0.24, at = (u, v) => edge ? [u, 0, v] : [u, v, 0];
            return new Mesh().bar(at(-L, -W), at(L, -W), t, KR_IRON, 0.4).bar(at(L, -W), at(L, W), t, KR_IRON, 0.4).bar(at(L, W), at(-L, W), t, KR_IRON, 0.4).bar(at(-L, W), at(-L, -W), t, KR_IRON, 0.4);
        });
    }
    function cowbell() { return bellAt(new Mesh(), 0, 0, 0, 1); }
    // A birch rod `len` long along x through the origin, `w` either side: pale bark with
    // dark marks, thin brown twigs splaying off its far end (+x).
    function birchRod(len, w) {
        const m = new Mesh().bar([-len / 2, 0, 0], [len / 2, 0, 0], w * 2, '#ece6d6', 0.35), rand = seeded(7);
        for (let i = 0; i < len / 1.6; i++) { const x = -len / 2 + rand() * len; m.box(x, -w * 1.08, -w * 1.08, x + 0.2 + rand() * 0.3, w * 1.08, w * 1.08, '#3a302a', 0.1); }
        for (let i = 0; i < 12; i++) { const x = len * (0.05 + 0.42 * rand()), s = i % 2 ? 1 : -1; m.bar([x, 0, 0], [x + 1.6, s * (0.8 + rand() * 0.6), 0], w * 0.7, '#8a5a3a', 0.2); }
        return m;
    }

    // ---------------- The Yule Cat ----------------
    // A huge black cat sitting up about 20 tall, facing −z, its feet at the origin: glowing
    // yellow eyes with slit pupils, a pink nose, white whiskers, a red collar with a gold
    // bell, its tail curling up one side. Its fur is a deep blue-black, lit a little so it
    // shows against the night.
    const CAT_FUR = '#34303f', CAT_LIGHT = '#454054', CAT_DARK = '#25222d';
    function yuleCat() {
        const m = new Mesh();
        m.blob(0, 6.2, 0.6, 5.4, 6, 5.4, CAT_FUR, 0.22, 0.85, 16, 10);
        m.blob(0, 8, -3.4, 3.9, 4.6, 3, CAT_LIGHT, 0.24, 0.85, 14, 9);
        [-1, 1].forEach(s => {
            // Haunches and hind feet; front legs and paws, claws out.
            m.blob(s * 4.3, 3.3, 1.6, 2.3, 3.3, 3.6, CAT_FUR, 0.22, 0.8, 12, 8);
            m.blob(s * 4.4, 0.75, -1.4, 1.4, 0.75, 1.8, CAT_DARK, 0.2, 0.7, 10, 6);
            m.limb([s * 2.6, 7.4, -3.6], [s * 2.6, 1.4, -4.9], 1.25, 1.05, 10, CAT_FUR, 0.22);
            m.blob(s * 2.6, 0.9, -5.1, 1.45, 0.9, 1.6, CAT_DARK, 0.2, 0.7, 10, 6);
            [-0.8, -0.27, 0.27, 0.8].forEach(dx => m.limb([s * 2.6 + dx, 0.7, -6.4], [s * 2.6 + dx, 0.35, -7.1], 0.14, 0.02, 5, '#f4f1ea', 0.6));
            // Ears, pink inside.
            m.limb([s * 2.2, 16.4, -5.2], [s * 2.9, 20, -5.4], 1.5, 0.1, 4, CAT_FUR, 0.22);
            m.tri([s * 1.55, 16.7, -6.55], [s * 2.85, 19.4, -6.15], [s * 3.1, 16.7, -6.35], '#ff9fb4', 0.4, 0, [0, 0, -1]);
            // Eyes: a glowing yellow almond with a slit pupil, a glint.
            m.sphere(s * 1.5, 14.9, -8.15, 0.85, '#ffd23f', 1, [1, 0.8, 0.45], null, 12, 7);
            m.box(s * 1.5 - 0.11, 14.3, -8.6, s * 1.5 + 0.11, 15.5, -8.45, '#141018', 0.2);
            m.sphere(s * 1.5 + 0.3, 15.2, -8.62, 0.14, '#ffffff', 1, null, null, 6, 4);
            // Whiskers.
            [[0.5, 13.6], [0, 13.2], [-0.5, 12.8]].forEach(([dy, y]) => m.bar([s * 1.4, y + 0.1, -8.8], [s * 6, y + dy * 1.6, -8.3], 0.07, '#f4f1ea', 0.8));
        });
        m.blob(0, 14.4, -5.3, 3.9, 3.4, 3.4, CAT_FUR, 0.24, 0.8, 16, 10);
        m.blob(0, 13, -8.1, 1.9, 1.15, 1.05, CAT_LIGHT, 0.26, 0.8, 10, 6);
        m.sphere(0, 13.6, -9.05, 0.38, '#ff8fa8', 0.6, [1.2, 0.8, 0.7], null, 8, 5);
        // The collar round its neck, and the bell hanging at the front.
        for (let i = 0; i < 20; i++) {
            const a = i / 20 * Math.PI * 2, b = (i + 1) / 20 * Math.PI * 2, r = 3.4;
            m.limb([Math.sin(a) * r, 11, -4.7 - Math.cos(a) * r], [Math.sin(b) * r, 11, -4.7 - Math.cos(b) * r], 0.42, 0.42, 6, '#c8323a', 0.4);
        }
        m.sphere(0, 10.2, -8.35, 0.95, '#f0c44c', 0.6, null, null, 12, 8).box(-0.7, 10.1, -9.3, 0.7, 10.3, -9.2, '#8a6a1e', 0.3).sphere(0, 9.75, -9.2, 0.18, '#4a3a12', 0.2, null, null, 6, 4);
        return m;
    }
    // Its tail, from its root (the origin, at the back of the cat) curling up its right
    // side; drawn swishing.
    const CAT_TAIL_ROOT = [0, 1.2, 5.4];
    function yuleCatTail() {
        const m = new Mesh(), tail = [[0, 0, 0], [3.2, 0.2, 1.2], [6.4, 1.8, 0.8], [7.6, 5.2, -0.4], [7.2, 8.6, -1.4], [6, 11, -2]];
        for (let i = 0; i + 1 < tail.length; i++) m.limb(tail[i], tail[i + 1], 1.1 - i * 0.12, 1 - (i + 1) * 0.12, 8, CAT_FUR, 0.22);
        return m.sphere(6, 11, -2, 0.4, CAT_FUR, 0.22, null, null, 8, 5);
    }
    // A paw it reaches out to grab with: a round dark paw, pink pads and four hooked white
    // claws, facing −z (toward the sleigh), about 3 across; and a bead of its foreleg.
    function catPaw() {
        const m = new Mesh().blob(0, 0, 0, 1.5, 1.1, 1.2, CAT_DARK, 0.25, 0.7, 10, 6);
        [-0.75, -0.25, 0.25, 0.75].forEach(x => {
            m.sphere(x, 0.35, -1.05, 0.26, '#ff9fb4', 0.4, [1, 1, 0.5], null, 6, 4);
            m.limb([x, 0.15, -1.1], [x * 1.1, -0.35, -2], 0.14, 0.03, 5, '#f4f1ea', 0.6);
        });
        return m.sphere(0, -0.2, -1.05, 0.45, '#ff9fb4', 0.4, [1.2, 0.8, 0.5], null, 8, 4);
    }
    function catLeg() { return new Mesh().sphere(0, 0, 0, 1, CAT_FUR, 0.22, null, null, 8, 6); }
    // A little Santa hat for the playful Yule Cat, in the cat's own model space, perched
    // between its ears and flopping over to one side, a white brim and pompom.
    function catHat() {
        const m = new Mesh().blob(-0.4, 17.5, -5.6, 2.1, 0.6, 2.1, '#f4f1ea', 0.4, 0.8, 12, 6);
        m.limb([-0.4, 17.7, -5.6], [0.5, 20.8, -5.2], 1.8, 0.55, 10, '#d8343c', 0.35);
        m.limb([0.5, 20.8, -5.2], [1.9, 21.1, -4.8], 0.55, 0.25, 8, '#d8343c', 0.35).limb([1.9, 21.1, -4.8], [2.6, 20.3, -4.5], 0.25, 0.18, 6, '#d8343c', 0.35);
        return m.sphere(2.7, 20, -4.5, 0.65, '#ffffff', 0.5, null, null, 10, 6);
    }
    // A string of Christmas lights the raging Yule Cat has got itself tangled in, in the
    // cat's own model space: a loop round its neck, two swags across its chest and an end
    // dangling down its side, bulbs in four colours every CAT_BULB along the cord. Two
    // meshes, each with every other bulb lit, drawn by turns so the lights chase.
    const CAT_BULB = 1.15, CAT_BULBS = ['#ff4a4a', '#4cff7a', '#ffd23f', '#5ab4ff'];
    function catLights() {
        const ring = [], strands = [ring];
        for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2; ring.push([Math.sin(a) * 3.75, 12 + 0.5 * Math.sin(a + 0.6), -4.9 - Math.cos(a) * 3.75]); }
        strands.push([[-3.6, 11.4, -5.8], [-2.8, 9.2, -6.6], [0, 7.6, -7], [2.8, 8.6, -6.7], [3.7, 10.8, -5.8]]);
        strands.push([[-4.9, 9.4, -4.2], [-2.2, 6.2, -6.9], [1, 4.6, -6.9], [3.6, 4.4, -6.2], [5.6, 5.6, -3.4]]);
        strands.push([[3.7, 12, -4.9], [4.7, 9.6, -5.4], [4.8, 7.4, -6], [4.4, 6.3, -6.6]]);
        // Through each strand's points, smoothly (Catmull-Rom), every 0.3 or so.
        const smooth = p => {
            const out = [];
            for (let i = 0; i + 1 < p.length; i++) {
                const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]) / 0.3));
                for (let j = 0; j < n; j++) {
                    const t = j / n, t2 = t * t, t3 = t2 * t;
                    out.push([0, 1, 2].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3)));
                }
            }
            return out.concat([p[p.length - 1]]);
        };
        return [0, 1].map(lit => {
            const m = new Mesh();
            let n = 0;
            strands.forEach(s => {
                const p = smooth(s);
                let along = CAT_BULB / 2;
                for (let i = 0; i + 1 < p.length; i++) {
                    const step = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1], p[i + 1][2] - p[i][2]);
                    m.limb(p[i], p[i + 1], 0.12, 0.12, 5, '#1d4a2a', 0.3);
                    for (along -= step; along <= 0; along += CAT_BULB, n++) {
                        const q = p[i + 1], on = n % 2 === lit;
                        m.box(q[0] - 0.14, q[1] - 0.5, q[2] - 0.14, q[0] + 0.14, q[1] - 0.1, q[2] + 0.14, '#2c5a36', 0.3);
                        m.sphere(q[0], q[1] - 0.75, q[2], 0.3, CAT_BULBS[n % CAT_BULBS.length], on ? 1 : 0.35, [1, 1.45, 1], null, 6, 4);
                    }
                }
            });
            return m;
        });
    }
    // One of the raging cat's fur needles, flying out along +x: a dark spike of fur about
    // 3 long (drawn at its hit radius), its point glowing hot pink so it shows at night.
    function furNeedle() {
        return new Mesh().limb([-1.4, 0, 0], [1.1, 0, 0], 0.5, 0.16, 6, '#5a4f70', 0.45).limb([1.1, 0, 0], [1.8, 0, 0], 0.16, 0.02, 6, '#ff5c9a', 1);
    }
    // A raging claw's rip: a slash with teeth along both edges, 1 either way along x and 1
    // across (stretched to its length and thickness), the blade itself half as thick.
    function rip(color) {
        const m = new Mesh(), z = 0, nrm = [0, 0, -1], teeth = 7;
        m.tri([-1.15, 0, z], [-0.9, 0.5, z], [-0.9, -0.5, z], color, 1, 0, nrm).tri([1.15, 0, z], [0.9, -0.5, z], [0.9, 0.5, z], color, 1, 0, nrm);
        m.tri([-0.9, -0.5, z], [-0.9, 0.5, z], [0.9, 0.5, z], color, 1, 0, nrm).tri([-0.9, -0.5, z], [0.9, 0.5, z], [0.9, -0.5, z], color, 1, 0, nrm);
        for (let i = 0; i < teeth; i++) {
            const x0 = -0.9 + i * 1.8 / teeth, x1 = x0 + 1.8 / teeth, tip = x1 - 0.05;
            m.tri([x0, 0.5, z], [tip, 1, z], [x1, 0.5, z], color, 1, 0, nrm).tri([x0, -0.5, z], [x1, -0.5, z], [tip, -1, z], color, 1, 0, nrm);
        }
        return m;
    }
    // A strand of yarn along x from −1 to 1 (drawn stretched to its length and width), in
    // each of the yarn's colours, twisted in stripes of its lighter shade.
    function strands() {
        return YARN.map(([color, light]) => {
            const m = new Mesh();
            for (let i = 0; i < 24; i++) m.box(-1 + i / 12, -1, -0.15, -1 + (i + 1) / 12, 1, 0.15, i % 2 ? light : color, 0.5);
            return m;
        });
    }
    // A ball of yarn of radius 1: wound strands round it every which way, a loose end.
    const YARN = [['#d8434b', '#f07a7f'], ['#47a866', '#7fd197'], ['#4f7bd9', '#89a9ef'], ['#e9c46a', '#f7e2a6']];
    function yarnBall([color, strand]) {
        const m = new Mesh().sphere(0, 0, 0, 0.97, color, 0.4, null, null, 14, 9), rand = seeded(color.charCodeAt(2) * 13 + 5);
        for (let k = 0; k < 7; k++) {
            const u = norm([rand() - 0.5, rand() - 0.5, rand() - 0.5]), up = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], a = norm(cross(u, up)), b = cross(u, a);
            const at = t => [(a[0] * Math.cos(t) + b[0] * Math.sin(t)) * 1.0, (a[1] * Math.cos(t) + b[1] * Math.sin(t)) * 1.0, (a[2] * Math.cos(t) + b[2] * Math.sin(t)) * 1.0];
            for (let i = 0; i < 18; i++) m.limb(at(i / 18 * Math.PI * 2), at((i + 1) / 18 * Math.PI * 2), 0.05, 0.05, 4, k % 2 ? strand : color, 0.5);
        }
        const end = [[0.7, -0.7, 0], [1.2, -1.0, 0.2], [1.6, -0.9, 0.5], [1.9, -1.2, 0.7]];
        for (let i = 0; i + 1 < end.length; i++) m.limb(end[i], end[i + 1], 0.06, 0.06, 4, strand, 0.5);
        return m;
    }
    // Pieces of a spire the raging Yule Cat breaks off (each about SPIRE_R round, as
    // `pillar` draws it): a block of its stone tower, cracked, a lit window on one face;
    // and its top, the slate pyramid with its gold cross.
    function spireBlocks() {
        const block = new Mesh().box(-1.2, -1.3, -1.2, 1.2, 1.3, 1.2, '#9c8f84');
        block.quad([-0.4, -0.7, -1.24], [0.4, -0.7, -1.24], [0.4, 0.5, -1.24], [-0.4, 0.5, -1.24], '#ffd27a', 0.8);
        [[-1.24, 1], [1.24, -1]].forEach(([x, s]) => block.tri([x, 1.3, -0.6 * s], [x, -0.2, 0.1 * s], [x, 0.4, 0.5 * s], '#5e554d'));
        block.box(-1.25, 1.1, -1.25, 1.25, 1.35, 1.25, '#857869');
        const tip = new Mesh(), c = [[-1.2, -1.3, -1.2], [1.2, -1.3, -1.2], [1.2, -1.3, 1.2], [-1.2, -1.3, 1.2]];
        for (let i = 0; i < 4; i++) tip.tri(c[i], [0, 2.4, 0], c[(i + 1) % 4], '#3a2f45');
        tip.box(-0.07, 2.4, -0.07, 0.07, 3.6, 0.07, '#e3be6a', 0.7).box(-0.4, 3, -0.07, 0.4, 3.14, 0.07, '#e3be6a', 0.7);
        return [block, tip];
    }
    // A bead of a yarn ball's strand, in its colour.
    function yarnDot([, strand]) { return new Mesh().sphere(0, 0, 0, 0.22, strand, 0.7, null, null, 6, 4); }
    // A giant pine `len` tall from its foot at the origin: a bare trunk, then tiers of
    // branches flaring out and tapering toward the top, about as wide on average as what
    // hurts (`w` either side), snow along each tier's edge and a star of snow on top.
    function giantPine(len, w) {
        const m = new Mesh().cone(0, 0, 0, w * 0.4, len * 0.96, 7, '#5a3d28', 0.12, 0.1);
        const tiers = 8, from = 0.16, step = (0.97 - from) / tiers;
        for (let t = 0; t < tiers; t++) {
            const y0 = len * (from + step * t), y1 = y0 + len * step * 1.45, r = w * (1.55 - 1.05 * t / (tiers - 1));
            m.cone(0, y0, 0, r, y1, 9, t % 2 ? '#2a6447' : '#1f4d3a', 0.18);
            m.cone(0, y0 - 0.05, 0, r * 1.04, y0 + len * 0.012, 9, SNOW, 0.35, r * 0.82);
        }
        return m.cone(0, len * 0.95, 0, w * 0.32, len * 1.02, 7, SNOW, 0.4);
    }

    window.SleighModels = {
        Mesh, building, pillar, sleigh: () => sleigh(SANTA), sleighFront: () => sleigh(SANTA, false),
        birds: () => Object.fromEntries(Object.entries(BIRDS).map(([k, b]) => [k, { base: b.base, beat: b.beat, body: b.body(), wing: b.wing() }])),
        mechBirds: () => Object.fromEntries(['owl', 'sparrow', 'goose', 'starling', 'eagle', 'crow'].map(k => ['mech' + k, { base: BIRDS[k].base, beat: BIRDS[k].beat, body: mechBird(BIRDS[k].body(), k), wing: k === 'eagle' ? chromed(eagleWing(true), 0.45) : mechWing(BIRDS[k].wing()) }])),
        plane, planeProp, PLANE_NOSE, jet, balloon, blimp, snowball, coal, icicle, wisp, beam, ring, twister, slash, personBody, personArm, PERSON_SHOULDER, ledge, heart, stack, soldier: () => nutcracker(new Mesh(), 0, false),
        blocks: () => TOYS.map(toyBlock), aimedBlock,
        ironball, lakeTile, canyonTile, northPoleTile, palaceTile, flock, yarnBalls: () => YARN.map(yarnBall), yuleCatTail, catPaw, catLeg, catHat, catLights, furNeedle, rip, strands, CAT_TAIL_ROOT, yarnDots: () => YARN.map(yarnDot), giantPine, spireBlocks, toyPlane, propeller, cartBase, CART_H, piston, jetFlame, soldierGunner, hatchDoor, soldierBarrel, soldierMusician, soldierJaw, soldierHorn, soldierCharger, popgun, muzzleFlash, walnut, chainLinks, cowbell, birchRod,
        bosses: () => ({ snowman: snowmanBoss(), mechSnowman: mechSnowmanBoss(), nutcracker: nutcrackerBoss(), bear: bearBoss(), dragon: dragonBody(), rival: rivalBoss(), icebird: iceBird(), icebirdReborn: iceBirdReborn(), gingerbread: gingerBoss(), yuleCat: yuleCat(), mechSoldiers: mechSoldiersBoss(), krampus: krampusBoss() }),
        dragonWing, birdWing, birdWingFlare, iceFeather, streak, iceCrystal, phoenixShard, curtain, CURTAIN_STEP, sheet, cuteWing, gingerling, candyCane, ribbons: () => Object.fromEntries(Object.entries(RIBBON).map(([k, c]) => [k, { drop: ribbonDrop(c), tube: ribbonTube(c) }])), syrupBottle, creamBag, weakPoint, SNOW,
        debris: { birds: ['#f0b452', '#9a6232', '#6e4526', '#3d9bff', '#2f8a4a'], snowman: ['#f4f7fc', '#e1e8f2', '#1d1d1d', '#ff8a2f', '#d8343c'], mechSnowman: ['#edf2f8', '#c8f6ff', '#9aa6b4', '#ff8a2f', '#d8343c'], nutcracker: ['#d83a3a', '#f2ede0', '#e3be6a', '#1a1a1e'],
            bear: ['#a8703f', '#ecd3a8', '#e3be6a', '#d8343c'], dragon: ['#bfe1f0', '#9fcbe2', '#6ee7ff', '#e6f6fc', '#8fe8ff'], rival: ['#24222e', '#8a63ff', '#2b2420', '#ff3030'], icebird: ['#a9d8f0', '#f4fbff', '#8fe8ff', '#b9a3ff', '#ffd36e'], gingerbread: ['#b8743c', '#fffaf2', '#e0473f', '#4cb86a'],
            yuleCat: ['#34303f', '#454054', '#ffd23f', '#c8323a', '#f0c44c'], rageCat: ['#34303f', '#454054', '#ffd23f', '#c8323a', '#f0c44c'], mechSoldiers: ['#b8262e', '#f2ede0', '#cfd6e0', '#e3be6a', '#ff3b3b'],
            mechBirds: ['#e0b070', '#ff3b3b', '#9aa5b4', '#7ff6ff', '#c9d2dd'], krampus: ['#3a2a24', '#a02a2a', '#d9a93e', '#808894', '#dccaa4'] },
    };
})();
