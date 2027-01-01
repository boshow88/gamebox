/**
 * Sleigh Express — WebGL view of js/games/sleigh/world.js, using the models in
 * js/games/sleigh/models.js. One shader: moonlight + ambient, emissive parts, windows
 * that warm up when their house is served, and per-fragment distance fog that fades
 * into the sky canvas behind (the GL canvas is transparent where nothing is drawn).
 * Buildings, pillars and walls get one buffer each, built when they appear.
 */
(function () {
    'use strict';
    const S = window.SleighWorld, B = window.SleighBosses, M = window.SleighModels, K = S.constants;
    // Every screen sees as much as a computer does (FOV top to bottom on the page's
    // REF_ASPECT stage), only shaped to its own: a wide phone sees more across and less
    // up and down, a tall one the other way round, up to MAX_FOV top to bottom.
    const FOV = 58 * Math.PI / 180, REF_ASPECT = 900 / 560, MAX_FOV = 96 * Math.PI / 180, NEAR = 0.3, FAR = 230;
    const AREA = Math.tan(FOV / 2) * Math.tan(FOV / 2) * REF_ASPECT;
    // In first person the reindeer is scenery (what can hit the sleigh is at the middle
    // of the view, marked on the HUD): dimmed by DEER_DIM and see-through to DEER_ALPHA,
    // so it hides less of the way ahead.
    const DEER_DIM = 0.2, DEER_ALPHA = 0.7;

    function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
    function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
    function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
    function perspective(aspect) {
        const half = Math.min(Math.sqrt(AREA / aspect), Math.tan(MAX_FOV / 2));
        const f = 1 / half, nf = 1 / (NEAR - FAR);
        return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (FAR + NEAR) * nf, -1, 0, 0, 2 * FAR * NEAR * nf, 0]);
    }
    function lookAt(eye, center) {
        const z = norm(sub(eye, center)), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
        return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
    }
    function mul(a, b) {
        const o = new Float32Array(16);
        for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
            let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
            o[c * 4 + r] = s;
        }
        return o;
    }
    // Translate · Ry(yaw) · Rx(pitch) · Rz(roll) · Scale (a negative scale mirrors).
    function model(t, yaw, pitch, roll, scale) {
        const cy = Math.cos(yaw || 0), sy = Math.sin(yaw || 0), cx = Math.cos(pitch || 0), sx = Math.sin(pitch || 0), cz = Math.cos(roll || 0), sz = Math.sin(roll || 0);
        const s = scale == null ? [1, 1, 1] : typeof scale === 'number' ? [scale, scale, scale] : scale;
        return new Float32Array([
            (cy * cz + sy * sx * sz) * s[0], cx * sz * s[0], (-sy * cz + cy * sx * sz) * s[0], 0,
            (-cy * sz + sy * sx * cz) * s[1], cx * cz * s[1], (sy * sz + cy * sx * cz) * s[1], 0,
            sy * cx * s[2], -sx * s[2], cy * cx * s[2], 0,
            t[0], t[1], t[2], 1]);
    }
    const IDENTITY = model([0, 0, 0]);

    const VS = `attribute vec3 aPos; attribute vec3 aNrm; attribute vec3 aCol; attribute vec2 aExt;
uniform mat4 uVP; uniform mat4 uModel; uniform float uLit; uniform float uGlow; uniform vec3 uAmb;
varying vec3 vCol; varying vec3 vWorld;
void main() {
    vec4 w = uModel * vec4(aPos, 1.0);
    gl_Position = uVP * w;
    vWorld = w.xyz;
    vec3 n = normalize((uModel * vec4(aNrm, 0.0)).xyz);
    float diff = max(dot(n, normalize(vec3(-0.5, 0.75, -0.45))), 0.0);
    float glow = max(aExt.x, uGlow);
    vec3 c = aCol;
    if (aExt.y > 0.5 && aExt.y < 1.5) { glow = max(glow, uLit); c = mix(aCol, vec3(1.0, 0.83, 0.47), uLit); }
    else if (aExt.y > 1.5) { c = mix(aCol, vec3(0.25, 0.62, 0.35), uLit); }
    vCol = mix(c * (uAmb + vec3(0.6, 0.58, 0.52) * diff), c, glow);
}`;
    // Fog per fragment: the ground is a few huge triangles, so per-vertex fog would smear.
    const FS = `precision highp float; varying vec3 vCol; varying vec3 vWorld;
uniform vec3 uFog; uniform vec3 uCam; uniform float uFogNear; uniform float uFogFar; uniform float uAlpha; uniform float uFlash; uniform float uDim;
void main() { gl_FragColor = vec4(mix(mix(vCol, uFog, smoothstep(uFogNear, uFogFar, distance(vWorld, uCam))), vec3(1.0), uFlash) * (1.0 - uDim), uAlpha); }`;

    function create(canvas) {
        const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true });
        if (!gl) return null;
        function shader(type, src) {
            const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
            if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
            return s;
        }
        const prog = gl.createProgram();
        gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
        gl.useProgram(prog);
        const attr = ['aPos', 'aNrm', 'aCol', 'aExt'].map(n => gl.getAttribLocation(prog, n));
        const uni = {};
        ['uVP', 'uModel', 'uLit', 'uGlow', 'uCam', 'uAmb', 'uFogNear', 'uFogFar', 'uFog', 'uAlpha', 'uFlash', 'uDim'].forEach(n => { uni[n] = gl.getUniformLocation(prog, n); });
        attr.forEach(a => gl.enableVertexAttribArray(a));
        gl.enable(gl.DEPTH_TEST);

        function upload(mesh) {
            const buf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buf);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.v), gl.STATIC_DRAW);
            return { buf, count: mesh.v.length / 11 };
        }
        const Mesh = M.Mesh;
        const ground = new Mesh().quad([-300, 0, 0], [300, 0, 0], [300, 0, 420], [-300, 0, 420], M.SNOW, 0, 0, [0, 1, 0]);
        // The frozen lake (the dragon's arena): ICE_HALF either side of the route, in tiles
        // ICE_TILE long fixed to the ground (M.lakeTile).
        const ICE_HALF = 46, ICE_TILE = 60, ice = M.lakeTile(ICE_HALF, ICE_TILE);
        // The ice crystal canyon (the phoenix's arena): tiles as long, in three variants
        // taken in turn (M.canyonTile).
        const canyon = [5, 11, 23].map(seed => upload(M.canyonTile(ICE_TILE, seed)));
        // The North Pole (the final night's arena): tiles of Santa's village in a few variants.
        const northpole = [7, 13, 29, 41].map(seed => upload(M.northPoleTile(ICE_TILE, seed)));
        // The ice palace (the third night's): tiles of its hall in a few variants.
        const palace = [3, 17, 31].map(seed => upload(M.palaceTile(ICE_TILE, seed)));
        const tree = new Mesh().box(-0.18, 0, -0.18, 0.18, 0.7, 0.18, '#5a3d28').cone(0, 0.6, 0, 1.4, 3.3, 7, '#1f4d3a').cone(0, 2.2, 0, 1.0, 4.3, 7, '#24573f').cone(0, 3.4, 0, 0.5, 4.4, 7, M.SNOW);
        const gifts = ['#d6453f', '#3e9a63', '#4f7bd9', '#c9852f'].map(c => upload(new Mesh().box(-0.28, -0.28, -0.28, 0.28, 0.28, 0.28, c)
            .box(-0.07, -0.3, -0.3, 0.07, 0.3, 0.3, '#f4d77c').box(-0.3, -0.3, -0.07, 0.3, 0.3, 0.07, '#f4d77c')));
        const puff = upload(new Mesh().box(-0.5, -0.5, -0.5, 0.5, 0.5, 0.5, '#8e8a96', 0.15));
        // The black sleigh's presents: like Santa's, in its dark purple and gold (half-size 1).
        const rivalGift = upload(new Mesh().box(-1, -1, -1, 1, 1, 1, '#4a2f6e', 0.25)
            .box(-0.26, -1.06, -1.06, 0.26, 1.06, 1.06, '#e3be6a', 0.5).box(-1.06, -1.06, -0.26, 1.06, 1.06, 0.26, '#e3be6a', 0.5));
        const birds = M.birds(), up = {
            ground: upload(ground), ice: upload(ice), tree: upload(tree), sleigh: upload(M.sleigh()), sleighFront: upload(M.sleighFront()),
            wisp: upload(M.wisp()), beam: upload(M.beam()), shaft: upload(M.beam('#d4bdff')), ring: upload(M.ring('#bff9ff')),
            people: [0, 1, 2, 3].map(c => upload(M.personBody(c))), climbers: [0, 1, 2, 3].map(c => upload(M.personBody(c, false))),
            arms: [false, true].map(holding => [0, 1, 2, 3].map(c => upload(M.personArm(c, holding)))), twister: upload(M.twister()),
            slash: upload(M.slash()), slashGlow: upload(M.slash('#7ff6ff')),
            ledge: upload(M.ledge()), thrownBall: upload(new Mesh().sphere(0, 0, 0, 1, '#fff8f0', 0.5, null, null, 8, 6)),
            thrownGlow: upload(new Mesh().sphere(0, 0, 0, 1, '#ffc58a', 1, null, null, 10, 7)), iceGlow: upload(new Mesh().sphere(0, 0, 0, 1, '#9fefff', 1, null, null, 10, 7)),
            plane: upload(M.plane()), planeProp: upload(M.planeProp()), jet: upload(M.jet()), blimp: upload(M.blimp()), balloons: [0, 1, 2].map(i => upload(M.balloon(i))),
            snowball: upload(M.snowball()), coal: upload(M.coal()), icicle: upload(M.icicle()), soldier: upload(M.soldier()), heart: upload(M.heart()),
            wing: upload(M.dragonWing()), birdWing: upload(M.birdWing()), birdWingFlare: upload(M.birdWingFlare()), feather: upload(M.iceFeather()), crystal: upload(M.iceCrystal()), shard: upload(M.phoenixShard()), curtainSheet: upload(M.sheet('#bff6ff')), curtainEdge: upload(M.sheet('#ffffff')),
            cuteWing: upload(M.cuteWing()), gingerling: upload(M.gingerling()), cane: upload(M.candyCane(B.constants.CANE_W / B.constants.CANE_LEN, B.constants.CANE_HOOK / B.constants.CANE_LEN)), ribbons: Object.fromEntries(Object.entries(M.ribbons()).map(([k, r]) => [k, { drop: upload(r.drop), tube: upload(r.tube) }])), syrupBottle: upload(M.syrupBottle()), creamBag: upload(M.creamBag()), weakOn: upload(M.weakPoint('#ffd54a', 1)), weakOff: upload(M.weakPoint('#3a3f55', 0.2)),
            eye: upload(M.weakPoint('#ff2a2a', 1)), blocks: M.blocks().map(upload), aimedBlock: upload(M.aimedBlock()), ironball: upload(M.ironball()),
            catTail: upload(M.yuleCatTail()), catPaw: upload(M.catPaw()), catLeg: upload(M.catLeg()),
            yarns: M.yarnBalls().map(upload), yarnDots: M.yarnDots().map(upload), spireBlocks: M.spireBlocks().map(upload), claw: upload(M.slash('#fff0f7')), clawGlow: upload(M.slash('#ffb0d8')), rip: upload(M.rip('#fff3e8')), ripGlow: upload(M.rip('#ff2238')), spoke: upload(new Mesh().box(-1, -1, -0.04, 1, 1, 0.04, '#7fe6ff', 1)), spokeCore: upload(new Mesh().box(-1, -1, -0.05, 1, 1, 0.05, '#f4fdff', 1)),
            spokeHaze: upload(new Mesh().box(-1, -1, -0.02, 1, 1, 0.02, '#a98bff', 1)), streak: upload(M.streak()), frostStreak: upload(M.streak('#b98bff', '#f0e6ff')),
            frostGlow: upload(new Mesh().sphere(0, 0, 0, 1, '#b9a3ff', 1, null, null, 10, 7)), redEye: upload(new Mesh().sphere(0, 0, 0, 1, '#ff3030', 1, [0.9, 0.7, 1.3], null, 8, 6)),
            cart: upload(M.cartBase()), piston: upload(M.piston()), jetFlame: upload(M.jetFlame()), soldierJaw: upload(M.soldierJaw()), towerMen: { gunner: upload(M.soldierGunner()), musician: upload(M.soldierMusician()), charger: upload(M.soldierCharger()) },
            hatchDoor: upload(M.hatchDoor()), soldierBarrel: upload(M.soldierBarrel()), soldierHorn: upload(M.soldierHorn()), walnut: upload(M.walnut()), goldnut: upload(M.walnut(true)),
            waveBit: upload(new Mesh().box(-0.5, -0.5, -0.12, 0.5, 0.5, 0.12, '#ffe9a8', 1)), popgun: upload(M.popgun()), muzzle: upload(M.muzzleFlash()),
            planeRed: upload(M.toyPlane('#d83a3a')), planeBlue: upload(M.toyPlane('#3f6fd8')), propeller: upload(M.propeller()),
            eyeGlow: upload(new Mesh().sphere(0, 0, 0, 1, '#ffe14a', 1, null, null, 8, 6)), cowbell: upload(M.cowbell()), birch: upload(M.birchRod(B.constants.ROD_LEN, B.constants.ROD_W)),
            chainLinks: M.chainLinks().map(upload), strands: M.strands().map(upload), catHat: upload(M.catHat()), catLights: M.catLights().map(upload), needle: upload(M.furNeedle()),
        };
        Object.keys(birds).forEach(k => { up[k] = { base: birds[k].base, body: upload(birds[k].body), wing: upload(birds[k].wing), tip: birds[k].tip && upload(birds[k].tip) }; });
        const tin = M.mechBirds();
        Object.keys(tin).forEach(k => { up[k] = { base: tin[k].base, body: upload(tin[k].body), wing: upload(tin[k].wing), tip: tin[k].tip && upload(tin[k].tip) }; });
        const bosses = M.bosses();
        Object.keys(bosses).forEach(k => { bosses[k] = upload(bosses[k]); });
        const chips = {};
        Object.keys(M.debris).forEach(k => { chips[k] = M.debris[k].map(c => upload(new Mesh().box(-0.5, -0.5, -0.5, 0.5, 0.5, 0.5, c, 0.2))); });
        const buildings = new Map(), pillars = new Map(), stacks = new Map(), curtains = new Map(), flocks = new Map(), fallen = new Map(), links = new Map();
        let bound = null, debris = [], lastTime = 0;

        function draw(m, matrix, lit) {
            if (bound !== m.buf) {
                gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
                gl.vertexAttribPointer(attr[0], 3, gl.FLOAT, false, 44, 0);
                gl.vertexAttribPointer(attr[1], 3, gl.FLOAT, false, 44, 12);
                gl.vertexAttribPointer(attr[2], 3, gl.FLOAT, false, 44, 24);
                gl.vertexAttribPointer(attr[3], 2, gl.FLOAT, false, 44, 36);
                bound = m.buf;
            }
            gl.uniformMatrix4fv(uni.uModel, false, matrix || IDENTITY);
            gl.uniform1f(uni.uLit, lit || 0);
            gl.drawArrays(gl.TRIANGLES, 0, m.count);
        }
        // One buffer per item while it is alive; freed once it leaves the run.
        function cached(map, items, build) {
            const live = new Set(items);
            map.forEach((m, item) => { if (!live.has(item)) { gl.deleteBuffer(m.buf); map.delete(item); } });
            return item => {
                let m = map.get(item);
                if (!m) { m = upload(build(item)); map.set(item, m); bound = null; }
                return m;
            };
        }

        let vp = null, eye = [0, 0, 0], width = 1, height = 1;
        function resize(w, h, dpr) {
            width = w; height = h;
            canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
            gl.viewport(0, 0, canvas.width, canvas.height);
        }
        function camera(e, c) { eye = e; vp = mul(perspective(width / height), lookAt(eye, c)); }
        function project(p) {
            const m = vp, x = p[0], y = p[1], z = p[2];
            const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
            return { x: (cx / cw + 1) / 2 * width, y: (1 - cy / cw) / 2 * height, visible: cw > 0.1 };
        }
        // A beaten boss flies apart into blocks of its own colours.
        function explode(kind, at, speed) {
            const set = chips[kind];
            for (let i = 0; i < 48; i++) {
                const a = Math.random() * Math.PI * 2, up2 = Math.random();
                debris.push({ p: [at[0] + (Math.random() - 0.5) * 6, at[1] + 4 + Math.random() * 14, at[2] + (Math.random() - 0.5) * 4],
                    v: [Math.cos(a) * (6 + Math.random() * 10), 4 + up2 * 14, speed * 0.75 + (Math.random() - 0.5) * 10],
                    r: [Math.random() * 6, Math.random() * 6], spin: [(Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8],
                    s: 0.6 + Math.random() * 1.4, life: 2.4, mesh: set[i % set.length] });
            }
        }
        // A bird by its kind (or, for one of the bird squad's, the kind it is, `bird`).
        // How an eagle's wings and body are at a moment, as a big bird flies: BEATS beats, then a
        // glide. Down, the quicker stroke, the wing is stretched, its tip bent up by the air,
        // and the body lifted; up, it folds at the wrist, the tip trailing down after it, and
        // the body sinks. `arm`: the shoulder's angle; `hand`: the wrist's, on top of it;
        // `reach`: how far the outer part is stretched; `lift`: the body's rise (in its own size).
        const BEAT = 0.8, BEATS = 5, GLIDE = 1.5, DOWN = 0.42;
        function wingbeat(time) {
            const t = time % (BEAT * BEATS + GLIDE), flying = Math.max(0, Math.min(1, t / 0.35, (BEAT * BEATS + 0.25 - t) / 0.35)), u = t / BEAT % 1;
            const down = u < DOWN, k = down ? u / DOWN : (u - DOWN) / (1 - DOWN), high = down ? Math.cos(Math.PI * k) : -Math.cos(Math.PI * k), fast = Math.sin(Math.PI * k);
            const late = (u - 0.12 + 1) % 1, sunk = late < DOWN ? Math.cos(Math.PI * late / DOWN) : -Math.cos(Math.PI * (late - DOWN) / (1 - DOWN));
            return { arm: 0.06 + flying * 0.5 * high + (1 - flying) * (0.1 + 0.03 * Math.sin(time * 5)), hand: -0.06 + flying * (down ? 0.3 : -0.8) * fast + (1 - flying) * (0.16 + 0.04 * Math.sin(time * 6)),
                reach: 1 - (down ? 0 : 0.22 * flying * fast), lift: -0.09 * flying * sunk };
        }
        function drawEagle(h, time) {
            const b = up[h.bird], s = h.r / b.base, w = wingbeat(time), S = M.EAGLE_SHOULDER, W = M.EAGLE_WRIST, y = h.y + w.lift * s, turn = w.arm + w.hand;
            draw(b.body, model([h.x, y, h.z], 0, 0.5 * w.lift, 0, s));
            [-1, 1].forEach(side => {
                const c = Math.cos(w.arm), n = Math.sin(w.arm), at = [h.x + side * S[0] * s, y + S[1] * s, h.z + S[2] * s];
                draw(b.wing, model(at, 0, 0, side * w.arm, [side * s, s, s]));
                draw(b.tip, model([at[0] + side * (W[0] * c - W[1] * n) * s, at[1] + (W[0] * n + W[1] * c) * s, at[2] + W[2] * s], 0, 0, side * turn, [side * s * w.reach, s, s]));
            });
        }
        function drawBird(h, time) {
            const kind = h.bird || h.kind, b = up[kind], s = h.r / b.base, flap = Math.sin(time * (kind.endsWith('owl') ? 6 : 12) + (h.phase || 0)) * 0.6;
            if (b.tip) { drawEagle(h, time); return; }
            draw(b.body, model([h.x, h.y, h.z], 0, 0, 0, s));
            draw(b.wing, model([h.x + 0.12 * s, h.y, h.z], 0, 0, flap, s));
            draw(b.wing, model([h.x - 0.12 * s, h.y, h.z], 0, 0, -flap, [-s, s, s]));
        }
        // How far one of the mech squad (0 the captain, ∓1 his men) is rocked back by its last shot.
        function kick(b, who) { return b.shot && b.shot.who === who ? Math.max(0, 1 - (b.time - b.shot.at) / 0.3) : 0; }
        // How far a soldier's hatch or jaw stands open: opening over its warning, held while it
        // fires, closing after; shut once it is stowed for the wall.
        function opened(h, t) {
            if (!h.warnAt) return 0;
            const shut = h.stowAt || (h.firedAt ? h.firedAt + 0.35 : Infinity);
            return Math.max(0, Math.min(1, (t - h.warnAt) / 0.3, 1 - (t - shut) / 0.3));
        }
        function drawSoldier(h, time, run) {
            const C = B.constants, sx = h.hx / 1.3, lift = h.lift || 0, base = h.base, k = (h.top - base) / 20, toward = h.soldier === 'charger' && !h.formation;
            const lean = h.charging ? -0.12 : toward ? -0.1 : 0, bob = toward || h.charging ? Math.abs(Math.sin(time * 9 + h.ph)) * 0.4 : 0;
            draw(up.cart, model([h.x, lift + bob * 0.3, h.z], toward ? 0 : Math.PI, 0, 0, [sx, 1, sx]));
            if (h.flying) [-0.8, 0.8].forEach(dz => draw(up.jetFlame, model([h.x, lift + 0.3, h.z + dz * sx], 0, 0, 0, [sx * 0.9, 1.2 + Math.sin(time * 40 + dz) * 0.25 + (h.charging ? 1 : 0), sx * 0.9])));
            draw(up.piston, model([h.x, lift + M.CART_H, h.z], 0, 0, 0, [sx * 0.9, base - M.CART_H, sx * 0.9]));
            const y0 = lift + base + bob, at = (px, py, pz) => [h.x + px * sx, y0 + py * k, h.z + pz * sx];
            draw(up.towerMen[h.soldier], model([h.x, y0, h.z], 0, lean, 0, [sx, k, sx]));
            const open = opened(h, run.time);
            if (h.soldier === 'gunner') {
                [-1, 1].forEach(s => draw(up.hatchDoor, model(at(s * 0.75, 11, -0.97), s * 1.9 * open, 0, 0, [s * sx, k, sx])));
                if (open) draw(up.soldierBarrel, model(at(0, 11, -0.9), 0, -Math.PI / 2, 0, [sx * 1.4, 2.3 * open * sx, sx * 1.4]));
            } else if (h.soldier === 'musician') {
                draw(up.soldierJaw, model(at(0, 14.9, 0), 0, -0.85 * open, 0, [sx, k, sx]));
                if (open) draw(up.soldierHorn, model(at(0, 14.4, -0.4 - 1.6 * open), 0, -Math.PI / 2, 0, [sx * 0.8 * open, k * 0.9, sx * 0.8 * open]));
            }
        }
        function drawHazard(h, time, run) {
            if (up[h.bird || h.kind] && up[h.bird || h.kind].body) return drawBird(h, time);
            // A lane of the bird squad's little birds, bobbing as it comes.
            if (h.kind === 'flock') { draw(flockOf(h), model([h.x, h.y + Math.sin(time * 5 + h.seed) * 0.15, h.z])); return; }
            // A light plane, its propeller turning.
            if (h.kind === 'plane') draw(up.planeProp, model([h.x, h.y - 0.02, h.z - M.PLANE_NOSE], 0, 0, time * 30 + h.x));
            if (h.kind === 'plane') draw(up.plane, model([h.x, h.y, h.z]));
            else if (h.kind === 'jet') draw(up.jet, model([h.x, h.y, h.z]));
            else if (h.kind === 'balloon') draw(up.balloons[h.tint || 0], model([h.x, h.y, h.z], time * 0.1));
            else if (h.kind === 'blimp') draw(up.blimp, model([h.x, h.y, h.z]));
            // Thrown ones are small, so they glow a little to be seen (and wear a faint warm
            // halo, drawn with the see-through things).
            else if (h.kind === 'snowball') draw(h.thrown ? up.thrownBall : up.snowball, model([h.x, h.y, h.z], h.spin + time * 3, time * 2, 0, h.r));
            // A twister (drawn see-through below) carries shards of ice round with it, about
            // the heights the sleigh flies at.
            else if (h.kind === 'twister') {
                for (let k = 0; k < 8; k++) {
                    const a = time * 4.5 + h.spin + k * 2.4, y = h.band[0] - 2 + (k + 0.5) / 8 * (h.band[1] - h.band[0] + 4);
                    draw(up.icicle, model([h.x + Math.cos(a) * h.hx * 1.05, y, h.z + Math.sin(a) * h.hx * 1.05], a, 0.6, 0, [0.45, 0.45, 0.25]));
                }
            }
            else if (h.kind === 'feather') draw(up.feather, model([h.x, h.y, h.z], 0, 0, h.spin - Math.PI / 2, h.r / 0.6 * 1.05));
            else if (h.kind === 'gingerling') draw(up.gingerling, model([h.x, h.y - 0.4, h.z], Math.sin(time * 2.1 + h.ph) * 0.4, 0, Math.sin(time * 6.3 + h.ph) * 0.25, 1));
            // Krampus's chain, link by link from where it hangs, a cowbell at its end; his
            // cowbells tumbling; a lash of his birch switch.
            else if (h.kind === 'chain') {
                const a = Math.atan2(h.ay, h.ax), n = Math.floor(2 * h.len / 1.35);
                for (let i = 0; i <= n; i++) {
                    const d = -h.len + i * 1.35;
                    draw(up.chainLinks[i % 2], model([h.x + h.ax * d, h.y + h.ay * d, h.z], 0, 0, a, 1));
                }
                draw(up.cowbell, model([h.x + h.ax * h.len, h.y + h.ay * h.len - 1, h.z], 0, 0, a + Math.PI / 2, 1.4));
            }
            else if (h.kind === 'bell') draw(up.cowbell, model([h.x, h.y, h.z], h.spin + time * 4, 0, Math.sin(time * 12 + h.spin) * 0.5, h.r));
            else if (h.kind === 'birch') draw(up.birch, model([h.x, h.y, h.z], 0, 0, Math.atan2(h.ay, h.ax), 1));
            else if (h.kind === 'comet') draw(up.crystal, model([h.x, h.y, h.z], h.spin + time * 2, time * 1.5, 0, h.r * 2));
            // A drop of syrup or cream, and the length of its ribbon on to the next one let go;
            // none of it right by the eye, where it would fill the view.
            else if (h.kind === 'syrup' || h.kind === 'cream') {
                const rb = up.ribbons[h.kind], next = links.get(h.ribbon + ':' + (h.rank + 1));
                if (h.z < eye[2] + 1.5) return;
                draw(rb.drop, model([h.x, h.y, h.z], 0, 0, 0, h.r));
                if (next && next.z >= eye[2] + 1.5) {
                    const d = [next.x - h.x, next.y - h.y, next.z - h.z], len = Math.hypot(d[0], d[1], d[2]);
                    if (len > 0.01 && len < 6) draw(rb.tube, model([h.x, h.y, h.z], Math.atan2(d[0], d[2]), Math.asin(-d[1] / len), 0, [h.r, h.r, len]));
                }
            }
            else if (h.kind === 'cane') draw(up.cane, model([h.x, h.y, h.z], 0, 0, h.turn, h.len));
            // The phoenix's icicle, a frost-fire shard pointing the way it drifts.
            else if (h.kind === 'crystal') draw(up.shard, model([h.x, h.y, h.z], 0, Math.sin(time * 3 + h.spin) * 0.25, Math.atan2(h.vy, h.vx), h.r * 1.2));
            else if (h.kind === 'ironball') draw(up.ironball, model([h.x, h.y, h.z], h.spin + time * 2.2, 0, 0, h.r));
            else if (h.kind === 'coal') draw(up.coal, model([h.x, h.y, h.z], h.spin + time * 4, time * 3, 0, h.r));
            else if (h.kind === 'icicle') draw(up.icicle, model([h.x, h.y, h.z], 0, 0, time * 2, [h.hx / 0.5, h.hy / 0.5, 1]));
            // A soldier of the mech squad on its carrier: the tracked chassis facing the way it
            // drives (with the sleigh for a gunner or musician, at it for a charger), a piston up
            // to the soldier's feet, the soldier standing the band's height; jets under the
            // chassis while it flies; leaning in as the wall charges or a charger rides.
            else if (h.kind === 'soldiertower' || h.kind === 'charger') drawSoldier(h, time, run);
            else if (h.kind === 'goldnut') draw(up.goldnut, model([h.x, h.y, h.z], h.spin + time * 3, 0, h.spin + time * 5, h.r));
            else if (h.kind === 'walnut') draw(up.walnut, model([h.x, h.y, h.z], h.spin + time * 3, 0, h.spin + time * 5, h.r));
            else if (h.kind === 'soldier') draw(up.soldier, model([h.x, 0, h.z], 0, 0, Math.sin(time * 6 + h.x) * 0.03, [1, h.h / 20, 1]));
            // The teddy's aimed blocks turn face-on, their target toward the sleigh.
            else if (h.kind === 'block' && h.aimed) draw(up.aimedBlock, model([h.x, h.y, h.z], 0, 0, h.spin + time * 3, h.hx));
            else if (h.kind === 'block') draw(up.blocks[h.tint], h.still ? model([h.x, h.y, h.z], 0, 0, 0, h.hx) : model([h.x, h.y, h.z], h.spin + time * 2.5, h.spin + time * 1.7, 0, h.hx));
            else if (h.kind === 'stack') draw(stackOf(h), model([h.x, 0, h.z], Math.sin(time * 3 + h.x) * 0.06));
            // A rail is a tower of blocks laid on its side, right across the band.
            else if (h.kind === 'rail') draw(stackOf(h), model([h.x - h.hx, h.y, h.z], 0, 0, -Math.PI / 2));
            else if (h.kind === 'wisp') draw(up.wisp, model([h.x, h.y, h.z], time * 4, 0, 0, h.r * (1 + Math.sin(time * 14 + h.x) * 0.08)));
            else if (h.kind === 'present') draw(rivalGift, model([h.x, h.y, h.z], h.spin + time * 7, time * 5, 0, h.hx));
            // A slash's blade, along its line (with a glow among the see-through things).
            else if (h.kind === 'slash') draw(up.slash, model([h.x, h.y, h.z], 0, 0, Math.atan2(h.ay, h.ax), [h.len, h.w, 1]));
            // The Yule Cat's claw marks (with a pink glow among the see-through things); its
            // yarn balls rolling the way they go; a pine it pushes over, about its foot.
            else if (h.kind === 'claw') draw(h.fierce ? up.rip : up.claw, model([h.x, h.y, h.z], 0, 0, Math.atan2(h.ay, h.ax), [h.len, h.w, 1]));
            else if (h.kind === 'needle') draw(up.needle, model([h.x, h.y, h.z], 0, 0, Math.atan2(h.vy, h.vx), h.r));
            // A strand of the Yule Cat's yarn, pulled taut right across.
            else if (h.kind === 'strand') draw(up.strands[h.tint || 0], model([h.x, h.y, h.z], 0, 0, Math.atan2(h.ay, h.ax), [h.len, h.w, 1]));
            else if (h.kind === 'yarn') draw(up.yarns[h.tint || 0], model([h.x, h.y, h.z], h.spin, time * 2.5, -Math.sign(h.vx) * time * 4, h.r));
            else if (h.kind === 'fallentree') {
                // The district's own pine, as it stood, falling about its foot.
                const tall = 2 * h.len;
                if (!fallen.has(tall)) { fallen.set(tall, upload(M.pillar({ kind: 'tree', x: 0, z: 0, top: tall }))); bound = null; }
                draw(fallen.get(tall), model([h.fall.px, h.fall.py, h.z], 0, 0, h.turn - Math.PI / 2));
            }
            else if (h.kind === 'spireblock') draw(up.spireBlocks[h.tip ? 1 : 0], model([h.x, h.y, h.z], h.spin + time * 1.3, h.spin * 0.7 + time * 0.9, 0));
            // A spoke of the phoenix's frost-fire pinwheel is drawn among the see-through
            // things.
            else if (h.kind === 'spoke') return;
            // A crystal curtain's wall, its crystals sliding down as they fall (one row's
            // height at a time, so it seems endless).
            else if (h.kind === 'curtain') draw(curtainOf(h), model([h.x, -((time * 2.4 + h.seed % 7) % M.CURTAIN_STEP), h.z]));
        }
        let stackOf = null, curtainOf = null, flockOf = null;
        // `hit` (1 → 0 just after a present lands): the boss flashes white, is knocked
        // back and shudders.
        const REBIRTH = 1.6, RAGE = 2;
        // The Yule Cat on the move: it crouches and squashes to spring and on landing,
        // stretches out in the air leaning the way it leaps, crouches low to pounce and
        // stretches long as it lunges, its tail swishing all the while; grabbing, it reaches
        // a foreleg right out to where the sleigh was and swipes its claws down through it.
        function drawCat(b, x, y, z, time, hit) {
            const C = B.constants, k = C.CAT_SCALE, roll = Math.sin(time * 70) * 0.04 * hit, lively = C.CATS[b.kind].lively;
            let sx = 1, sy = 1, sz = 1, lean = 0, pitch = 0;
            if (!b.charge && b.hop) {
                const u = Math.min(1, Math.max(0, (b.time - b.hop.start) / C.CAT_HOP)), edge = Math.max(0, 1 - Math.min(u, 1 - u) / 0.14) * lively, air = Math.sin(Math.PI * u) * lively;
                sx = sz = 1 + 0.14 * edge - 0.05 * air; sy = 1 - 0.22 * edge + 0.14 * air;
                lean = -Math.sign(b.hop.to - b.hop.from) * 0.22 * air; pitch = 0.25 * Math.cos(Math.PI * u) * air;
            } else if (b.charge === 'warn') { sy = 0.78; sx = sz = 1.12; pitch = 0.2; }
            else if (b.charge === 'rush') { sy = 0.9; sz = 1.3; pitch = -0.25; }
            // Bristling, it puffs itself up, shivering, its fur standing out in needles round it.
            const puff = b.bristle ? Math.min(1, (b.time - b.bristle.start) / C.BRISTLE_WARN) : 0;
            if (puff) { sx = sz = 1 + 0.14 * puff; sy = 1 + 0.1 * puff; lean += Math.sin(time * 60) * 0.02 * puff; }
            const s = [k * sx, k * sy, k * sz];
            draw(bosses.yuleCat, model([x, y, z], 0, pitch, lean + roll, s));
            // The playful one wears a little Santa hat; the raging one is tangled in Christmas lights.
            if (b.kind === 'yuleCat') draw(up.catHat, model([x, y, z], 0, pitch, lean + roll, s));
            else draw(up.catLights[Math.floor(time * 3) % 2], model([x, y, z], 0, pitch, lean + roll, s));
            if (puff) for (let i = 0; i < C.NEEDLES; i++) {
                const a = i / C.NEEDLES * Math.PI * 2, r = 6.5 * k * sx;
                draw(up.needle, model([x + Math.cos(a) * r, y + C.CAT_MID + Math.sin(a) * r, z - 2], 0, 0, a, C.NEEDLE_R * puff));
            }
            const root = M.CAT_TAIL_ROOT;
            draw(up.catTail, model([x + root[0] * k * sx, y + root[1] * k * sy, z + root[2] * k * sz], Math.sin(time * 3.2) * 0.45, pitch, lean + roll, s));
            // Its foreleg reaching from the shoulder to `aim` and back over a strike (g, 0 → 1).
            const reachTo = (aim, g) => {
                const reach = Math.sin(Math.PI * Math.min(1, g * 1.4)), shoulder = [x + 2.6 * k, y + 7.5 * k, z - 3.5 * k], paw = shoulder.map((v, i) => v + (aim[i] - v) * reach);
                for (let i = 1; i <= 12; i++) draw(up.catLeg, model(shoulder.map((v, j) => v + (paw[j] - v) * i / 13), 0, 0, 0, 1.15 * k * (1 - i * 0.02)));
                draw(up.catPaw, model(paw, 0, -0.6 + 1.2 * g, 0, 1.4));
            };
            // Striking a spire, it swats out at it.
            if (b.swat && b.time < b.swat.end) reachTo([b.swat.x, b.swat.y, b.swat.z], (b.time - b.swat.start) / (b.swat.end - b.swat.start));
            if (b.charge !== 'grab') return;
            const g = Math.min(1, Math.max(0, 1 - (b.grabEnd - b.time) / C.GRAB_TIME));
            reachTo([b.target.x, b.target.y + 2.5 * (1 - g) - 1.5 * g, b.z - b.dist + 2.5], g);
        }
        function drawBoss(b, time, hit) {
            // On its second bar the dragon rears up for RAGE, leaning back with its wings
            // spread, before it comes on again.
            const rage = b.kind === 'dragon' && b.barAt !== undefined ? b.time - b.barAt : 99, rear = rage < RAGE ? Math.sin(Math.PI * rage / RAGE) : 0;
            const shake = (b.charge === 'warn' || (b.volley && b.time < b.volley.fire) ? Math.sin(time * 60) * 0.2 : 0) + Math.sin(time * 90) * 0.35 * hit + Math.sin(time * 50) * 0.25 * rear;
            const x = b.x + shake, y = b.y + Math.cos(time * 77) * 0.2 * hit + 3 * rear, z = b.z + 1.6 * hit * hit;
            const flash = 0.7 * hit * hit;
            gl.uniform1f(uni.uFlash, flash);
            // Reborn, the phoenix swells and blazes with light for REBIRTH, a ring of it
            // spreading out.
            const reborn = b.kind === 'icebird' && b.barAt !== undefined ? b.time - b.barAt : 99, flare = reborn < REBIRTH ? Math.sin(Math.PI * reborn / REBIRTH) : 0, swell = 1 + 0.25 * flare;
            // The dragon glows brighter on its second bar, the phoenix reborn brighter still.
            // Rearing back to loose its comets, the phoenix glows brighter till they fly.
            const charge = b.comets ? 1 - Math.max(0, Math.min(1, (b.comets.fire - b.time) / B.constants.COMET_WARN)) : 0;
            gl.uniform1f(uni.uGlow, (b.bar > 1 ? (b.kind === 'icebird' ? 0.35 + 0.08 * Math.sin(time * 7) : 0.25) : b.kind === 'icebird' ? 0.12 : 0) + 0.9 * flare + 0.6 * charge);
            // The bird squad: its birds in formation, each bobbing and flapping on its own.
            // The mech bird squad is the same in metal. An owl is gone from its place while it dives.
            if (b.kind === 'birds' || b.kind === 'mechBirds') B.constants.SQUAD.forEach(([bird, at, r, side], i) => {
                if (bird === 'owl' && b.owlBack && b.owlBack[side] > b.time) return;
                drawBird({ bird: b.kind === 'mechBirds' ? 'mech' + bird : bird, r, x: x + at[0], y: y + at[1] + (side ? Math.sin(time * 2.2 + i * 1.3) * 0.35 : 0), z: z + at[2], phase: i * 1.7 }, time);
            });
            else if (b.kind === 'yuleCat' || b.kind === 'rageCat') drawCat(b, x, y, z, time, hit);
            else draw(bosses[b.kind], model([x, y, z], 0, b.kind === 'mechSoldiers' ? 0.12 * kick(b, 0) : 0.25 * rear, (b.kind === 'dragon' ? Math.sin(b.time * 0.45) * -0.12 : 0) + Math.sin(time * 70) * 0.04 * hit, b.kind === 'rival' ? B.constants.RIVAL_SCALE : b.kind === 'icebird' ? B.constants.BIRD_SCALE * swell : b.kind === 'mechSoldiers' ? B.constants.MS_SCALE : b.scale || 1));
            if (b.kind === 'dragon') {
                // Lunging, it folds its wings back; a slash flashes from one wing as it
                // sweeps down.
                const lunging = b.charge === 'warn' || b.charge === 'rush', fold = lunging ? 1.4 : 0, flap = lunging ? Math.sin(time * 12) * 0.08 : Math.sin(time * 3) * 0.45 * (1 - rear) - 0.6 * rear;
                // Its eyes burn red on its second bar, fiercest as it rears.
                if (b.bar > 1) {
                    const at = model([x, y, z], 0, 0.25 * rear, Math.sin(b.time * 0.45) * -0.12, b.scale || 1);
                    [-1, 1].forEach(s => { const p = [s * 0.66, 4.45, -8.95]; draw(up.redEye, model([at[0] * p[0] + at[4] * p[1] + at[8] * p[2] + at[12], at[1] * p[0] + at[5] * p[1] + at[9] * p[2] + at[13], at[2] * p[0] + at[6] * p[1] + at[10] * p[2] + at[14]], 0, 0, 0, (b.scale || 1) * (0.24 + 0.14 * rear))); });
                }
                const since = b.time - b.flashAt, swing = since >= 0 && since < 0.25 ? Math.sin(since / 0.25 * Math.PI) : 0;
                [1, -1].forEach(s => {
                    const lit = swing > 0 && s === b.flashSide;
                    gl.uniform1f(uni.uFlash, lit ? Math.max(flash, 0.85 * swing) : flash);
                    const k = b.scale || 1;
                    draw(up.wing, model([x + s * 2 * k, y + k, z], -s * fold, 0, s * (flap - (lit ? 1.1 * swing : 0)), s > 0 ? k : [-k, k, k]));
                });
            }
            // The mech captain and his two men each fly a toy biplane, propellers turning, his
            // men with popguns; whoever fires rocks back, a flash at the muzzle.
            if (b.kind === 'mechSoldiers') {
                const k = B.constants.MS_SCALE;
                [[0, 1, up.planeRed], [-1, 0.75, up.planeBlue], [1, 0.75, up.planeBlue]].forEach(([s, size, plane]) => {
                    const px = x + s * B.constants.MS_FLANK * k, pz = z + (s ? 0.5 * k : 0), bank = Math.sin(time * 1.1 + s) * 0.06, back = kick(b, s), sc = 0.75 * k;
                    if (s) {
                        draw(up.soldier, model([px, y, pz], 0, 0.15 * back, bank, sc));
                        draw(up.popgun, model([px + 1.3 * sc, y + 10.5 * sc + back * 0.6, pz - 0.6 * sc], 0, 0.3 * back, 0, sc));
                    }
                    if (back > 0.4) draw(up.muzzle, model(s ? [px + 1.3 * sc, y + 10.6 * sc, pz - 5.2 * sc] : B.weakPos(b, 1), 0, 0, time * 9, 0.5 + 0.6 * back));
                    draw(plane, model([px, y, pz], 0, 0, bank, size * k * 1.4));
                    draw(up.propeller, model([px, y + 3.5 * size * k * 1.4, pz - 4.15 * size * k * 1.4], 0, 0, time * 30 + s, size * k * 1.4));
                });
            }
            if (b.kind === 'gingerbread') {
                // Little wings, fluttering fast; his bottle of syrup in his right hand and his
                // piping bag of cream in his left, each aimed at the sleigh and squeezed in pulses
                // while it pours.
                const flap = Math.sin(time * 16) * 0.35;
                const k = b.scale || 1;
                [1, -1].forEach(s => draw(up.cuteWing, model([x + s * 1.3 * k, y + 0.2 * k, z + 0.9 * k], 0, 0, s * (0.45 + flap), s > 0 ? 1.3 * k : [-1.3 * k, 1.3 * k, 1.3 * k])));
                [['syrup', 1, up.syrupBottle], ['cream', -1, up.creamBag]].forEach(([kind, s, mesh]) => {
                    const p = b.squeeze && b.squeeze[kind] && b.time < b.squeeze[kind].end ? b.squeeze[kind] : null, squash = p ? 1 - 0.22 * Math.abs(Math.sin((b.time - p.start) * 14)) : 1;
                    draw(mesh, model([x + s * 3.1 * k, y - 0.4 * k, z - 1.2 * k], 0, p ? -1.35 : -0.4, p ? 0 : -s * 0.35, [0.9 * k * squash, 0.9 * k, 0.9 * k * squash]));
                });
            }
            if (b.kind === 'icebird') {
                // Spread wide and beating slowly and strongly, quicker once reborn, when it
                // wears a crown of crystals, an outer fan of plumes and flames at its wingtips.
                const k = B.constants.BIRD_SCALE * swell, flap = 0.15 + Math.sin(time * (flare ? 9 : b.bar > 1 ? 3.6 : 2.6)) * 0.4;
                if (b.bar > 1) draw(bosses.icebirdReborn, model([x, y, z], 0, 0, Math.sin(time * 70) * 0.04 * hit, k));
                [1, -1].forEach(s => {
                    const at = model([x + s * 1.2 * k, y + 0.9 * k, z - 0.6 * k], 0, 0, s * flap, s > 0 ? k : [-k, k, k]);
                    draw(up.birdWing, at);
                    if (b.bar > 1) draw(up.birdWingFlare, at);
                });
                if (reborn < REBIRTH * 0.75) draw(up.ring, model([x, y + 0.5 * k, z], 0, 0, 0, 2 + reborn * 24));
            }
            gl.uniform1f(uni.uFlash, 0);
            gl.uniform1f(uni.uGlow, 0);
            // The bear's eyes burn red while it takes aim.
            if (b.kind === 'bear' && b.aim) [-1, 1].forEach(s => draw(up.eye, model([x + s * 1.8, y + 20, z - 4.2], 0, 0, 0, 0.8 + Math.sin(time * 30) * 0.15)));
            b.weak.forEach((w, i) => {
                const p = B.weakPos(b, i), lit = i === b.lit;
                draw(lit ? up.weakOn : up.weakOff, model([p[0] + x - b.x, p[1] + y - b.y, p[2] + z - b.z], time * 2, 0, 0, lit ? 1.15 + Math.sin(time * 10) * 0.2 : 0.7));
            });
        }

        function render(scene) {
            const run = scene.run, time = scene.time, dt = Math.min(0.05, Math.max(0, time - lastTime));
            lastTime = time;
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.uniformMatrix4fv(uni.uVP, false, vp);
            gl.uniform3fv(uni.uCam, eye);
            gl.uniform3fv(uni.uFog, scene.fog);
            gl.uniform3fv(uni.uAmb, scene.ambient);
            gl.uniform1f(uni.uFogNear, scene.fogNear || 30); gl.uniform1f(uni.uFogFar, scene.fogFar || K.AHEAD - 15);
            gl.uniform1f(uni.uAlpha, 1);
            gl.uniform1f(uni.uGlow, 0);
            gl.uniform1f(uni.uFlash, 0);
            gl.uniform1f(uni.uDim, 0);
            bound = null;

            draw(up.ground, model([0, 0, eye[2] - 40]));
            if (run.arena === 'lake') for (let z = Math.floor((eye[2] - 40) / ICE_TILE) * ICE_TILE, k = 0; k < 8; k++) draw(up.ice, model([0, 0.02, z + k * ICE_TILE]));
            if (run.arena === 'canyon') for (let i = Math.floor((eye[2] - 40) / ICE_TILE), k = 0; k < 8; k++) draw(canyon[((i + k) % 3 + 3) % 3], model([0, 0, (i + k) * ICE_TILE]));
            if (run.arena === 'northpole') for (let i = Math.floor((eye[2] - 40) / ICE_TILE), k = 0; k < 8; k++) draw(northpole[((i + k) % 4 + 4) % 4], model([0, 0, (i + k) * ICE_TILE]));
            if (run.arena === 'palace') for (let i = Math.floor((eye[2] - 40) / ICE_TILE), k = 0; k < 8; k++) draw(palace[((i + k) % 3 + 3) % 3], model([0, 0, (i + k) * ICE_TILE]));
            // A pine the Yule Cat's landing knocks over topples away from it.
            run.decor.forEach(d => {
                if (!d.fallAt) return draw(up.tree, model([d.x, 0, d.z], d.spin, 0, 0, d.size));
                const k = Math.min(1, (run.time - d.fallAt) / 0.7), tip = 1.45 * k * k;
                draw(up.tree, model([d.x, 0, d.z], 0, 0, -d.fallWay * (tip + (k === 1 ? 0 : Math.sin(k * 20) * 0.03)), d.size));
            });
            const pillarOf = cached(pillars, run.pillars, M.pillar);
            run.pillars.forEach(p => draw(pillarOf(p)));
            const buildingOf = cached(buildings, run.buildings, M.building), smoky = [];
            run.buildings.forEach(b => {
                draw(buildingOf(b), null, b.lit ? 1 : 0);
                b.chimneys.forEach(c => { if (c.smoke) smoky.push(c); });
            });
            // Snowball throwers: rocking their arm back with a snowball ready, a quick throw,
            // then waving for as long as they are in sight. One on a roof hops as it
            // waves; one clinging at a window or up a post holds on with the hand on its
            // `hold` side, reaching up toward its hold, and throws and waves with the other.
            const shoulder = M.PERSON_SHOULDER;
            run.throwers.forEach(t => {
                if (t.ledge) draw(up.ledge, model([t.x, t.y, t.z]));
                const since = t.thrown ? run.time - t.at : -1, ph = t.coat * 1.7 + t.x;
                const pitch = since < 0 ? 0.9 + Math.sin(time * 5 + ph) * 0.3 : since < 0.25 ? 0.9 - since / 0.25 * 2.4 : 0;
                const roll = since >= 0.25 ? Math.sin(time * 9 + ph) * 0.7 : 0, arm = up.arms[since < 0 ? 1 : 0][t.coat];
                if (t.cling) {
                    // Leaning out a little from its hold; the holding arm reaches across to
                    // it, the free one waves out to the other side.
                    const s = t.hold, lean = s * 0.14 + Math.sin(time * 1.3 + ph) * 0.03, c = Math.cos(lean), n = Math.sin(lean);
                    const at = dx => [t.x + dx * c - shoulder[1] * n, t.y + dx * n + shoulder[1] * c, t.z + shoulder[2]];
                    draw(up.climbers[t.coat], model([t.x, t.y, t.z], 0, 0, lean));
                    draw(up.arms[0][t.coat], model(at(s * shoulder[0]), 0, t.ledge ? 0.5 : 0.2, lean - s * (t.ledge ? 1 : 1.15)));
                    draw(arm, model(at(-s * shoulder[0]), 0, pitch, lean + (since >= 0.25 ? s * (0.5 + 0.45 * Math.sin(time * 9 + ph)) : 0)));
                    return;
                }
                const hop = since >= 0 ? Math.abs(Math.sin(time * 6 + ph)) * 0.3 : Math.sin(time * 2 + ph) * 0.04;
                draw(up.people[t.coat], model([t.x, t.y + hop, t.z]));
                draw(arm, model([t.x + shoulder[0], t.y + hop + shoulder[1], t.z + shoulder[2]], 0, pitch, roll));
            });
            // The heart after a district or a boss, keeping pace ahead: big and glowing, the
            // only way back to health.
            // Summoned once the view is back: nothing to see before, then it rushes in.
            if (run.mend && run.time >= run.mend.at) {
                gl.uniform1f(uni.uGlow, 0.45);
                draw(up.heart, model([run.mend.x, run.mend.y + Math.sin(time * 3) * 0.25, run.mend.z], time * 1.5, 0, 0, 2.2));
                gl.uniform1f(uni.uGlow, 0);
            }
            stackOf = cached(stacks, run.hazards.filter(h => h.kind === 'stack' || h.kind === 'rail'), h => M.stack(h.kind === 'rail' ? { seed: h.seed, hy: h.hx } : h));
            curtainOf = cached(curtains, run.hazards.filter(h => h.kind === 'curtain'), h => M.curtain(h.hx, h.h, h.seed));
            flockOf = cached(flocks, run.hazards.filter(h => h.kind === 'flock'), h => M.flock(h.hx, h.hy, h.hz, h.seed, h.tin));
            // While the camera shows Santa, whatever sits right on the sleigh (what hit it)
            // is left out so it does not hide him.
            links.clear();
            run.hazards.forEach(h => { if (h.ribbon) links.set(h.ribbon + ':' + h.rank, h); });
            run.hazards.forEach(h => { if (!(scene.spotlight && Math.hypot(h.x - run.x, h.y - run.y, h.z - run.z) < 4.5)) drawHazard(h, time, run); });
            // A yarn ball's strand, dotted back along where it has been.
            run.hazards.forEach(h => { if (h.path) h.path.forEach(p => draw(up.yarnDots[h.tint || 0], model([p[0], p[1], run.z + p[2]]))); });
            if (run.boss) drawBoss(run.boss, time, scene.bossHit || 0);
            // A glimpse of the second night's phoenix crossing the far sky (scene.cameo),
            // flying along x (dir), its wings beating.
            if (scene.cameo) {
                const c = scene.cameo, yaw = c.dir > 0 ? -Math.PI / 2 : Math.PI / 2, cy = Math.cos(yaw), sy = Math.sin(yaw), k = c.scale, flap = Math.sin(time * 2.6) * 0.55;
                draw(bosses.icebird, model(c.at, yaw, 0, 0, k));
                [1, -1].forEach(s => {
                    const lx = s * 1.2 * k, lz = -0.6 * k;
                    draw(up.birdWing, model([c.at[0] + lx * cy + lz * sy, c.at[1] + 0.9 * k, c.at[2] - lx * sy + lz * cy], yaw, 0, s * flap, s > 0 ? k : [-k, k, k]));
                });
            }
            run.gifts.forEach(g => {
                const k = Math.min(1, g.t / g.dur);
                const pos = [g.from[0] + (g.to[0] - g.from[0]) * k, g.from[1] + (g.to[1] - g.from[1]) * k + Math.sin(k * Math.PI) * 0.6, g.from[2] + (g.to[2] - g.from[2]) * k];
                draw(gifts[g.id % 4], model(pos, g.t * 9, g.t * 7));
            });
            // In first person the camera sits in Santa's seat: only the sleigh's front and
            // the reindeer are drawn, `deerDrop` lower so they stay at the bottom of the view.
            const sleighAt = model([run.x, run.y + scene.bob - (scene.firstPerson ? scene.deerDrop : 0), run.z], 0, -run.vy * 0.025, -run.vx * 0.035);
            // `spotlight` lifts the sleigh out of the night when the camera swings out to it.
            // (In first person its front is drawn last, see-through.)
            gl.uniform1f(uni.uGlow, scene.spotlight || 0);
            if (!scene.blink && !scene.firstPerson) draw(up.sleigh, sleighAt);
            gl.uniform1f(uni.uGlow, 0);
            debris = debris.filter(d => {
                d.life -= dt;
                d.v[1] -= 18 * dt;
                for (let i = 0; i < 3; i++) d.p[i] += d.v[i] * dt;
                d.r[0] += d.spin[0] * dt; d.r[1] += d.spin[1] * dt;
                if (d.life > 0) draw(d.mesh, model(d.p, d.r[0], d.r[1], 0, d.s * Math.min(1, d.life / 0.6)));
                return d.life > 0;
            });
            // See-through things that may stand against the empty sky: these also build up
            // the canvas's alpha, so they show as themselves over the sky canvas rather
            // than adding light to it.
            gl.enable(gl.BLEND);
            gl.depthMask(false);
            gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            // Smoke columns: about as wide as the part that hurts (SMOKE_R), grey and half
            // see-through all the way up, so a column up the whole sky does not wall off the view.
            gl.uniform1f(uni.uAlpha, 0.6);
            smoky.forEach(c => {
                const rise = c.smokeTop - c.top, n = Math.ceil(rise / 1.6);
                for (let k = 0; k < n; k++) {
                    const u = (time * 0.2 + k / n) % 1;
                    draw(puff, model([c.x + Math.sin(u * 19 + k) * 0.25, c.top + 0.4 + u * rise, c.z + Math.cos(u * 13 + k) * 0.25], u * 3, u * 2, 0, 1.8 + Math.sin(u * 11 + k) * 0.25));
                }
            });
            // A mech musician's rings of sound: golden, see-through, as thick as what hurts,
            // fading as they near; laid round the rim in pieces short enough, and meeting end to
            // end, that the ring runs smooth.
            run.hazards.forEach(h => {
                if (h.kind !== 'wave') return;
                const bits = Math.max(36, Math.min(120, Math.round(h.r * 6))), near = Math.max(0, Math.min(1, (h.z - run.z) / 40));
                gl.uniform1f(uni.uAlpha, 0.35 + 0.35 * near);
                for (let i = 0; i < bits; i++) {
                    const a = (i + 0.5) / bits * Math.PI * 2;
                    draw(up.waveBit, model([h.x + Math.cos(a) * h.r, h.y + Math.sin(a) * h.r, h.z], 0, 0, a + Math.PI / 2, [2 * Math.PI * h.r / bits, 2 * h.w, 1]));
                }
            });
            // A wisp's fading trail, back along its path; a thrown snowball's warm halo,
            // so it never passes for falling snow; a twister, two funnels turning
            // opposite ways; a slash's cyan glow.
            run.hazards.forEach(h => {
                if (h.kind === 'spoke') {
                    // A frost-fire spoke, see-through so the layers behind show: clear as it
                    // comes near, faint further off; a white-hot core in cyan fire in a soft
                    // violet haze, and a glow where the spokes meet.
                    const near = Math.min(1, Math.max(0, 1 - (h.z - run.z - 4) / 36)), a = Math.atan2(h.ay, h.ax);
                    gl.uniform1f(uni.uAlpha, 0.02 + 0.12 * near);
                    draw(up.spokeHaze, model([h.x, h.y, h.z + 0.08], 0, 0, a, [h.len, h.w * 2.4, 1]));
                    gl.uniform1f(uni.uAlpha, 0.05 + 0.4 * near);
                    draw(up.spoke, model([h.x, h.y, h.z + 0.04], 0, 0, a, [h.len, h.w, 1]));
                    gl.uniform1f(uni.uAlpha, 0.06 + 0.6 * near);
                    draw(up.spokeCore, model([h.x, h.y, h.z], 0, 0, a, [h.len, h.w * 0.35, 1]));
                    if (h.axle) {
                        gl.uniform1f(uni.uAlpha, 0.08 + 0.3 * near);
                        draw(up.iceGlow, model([h.hub[0], h.hub[1], h.z], 0, 0, 0, [2.2, 2.2, 0.3]));
                    }
                } else if (h.kind === 'claw' && h.fierce) {
                    // A raging claw glows red, and wider, flickering.
                    gl.uniform1f(uni.uAlpha, 0.38 + 0.08 * Math.sin(time * 30 + h.x));
                    draw(up.ripGlow, model([h.x, h.y, h.z + 0.05], 0, 0, Math.atan2(h.ay, h.ax), [h.len * 1.06, h.w * 2.3, 1]));
                } else if (h.kind === 'slash' || h.kind === 'claw') {
                    gl.uniform1f(uni.uAlpha, 0.3);
                    draw(h.kind === 'claw' ? up.clawGlow : up.slashGlow, model([h.x, h.y, h.z + 0.05], 0, 0, Math.atan2(h.ay, h.ax), [h.len * 1.05, h.w * 1.7, 1]));
                } else if (h.kind === 'curtain') {
                    // A frosted sheet, and a glowing post at the edge of the opening.
                    gl.uniform1f(uni.uAlpha, 0.2 + 0.04 * Math.sin(time * 5 + h.x));
                    draw(up.curtainSheet, model([h.x, h.y, h.z + 0.05], 0, 0, 0, [h.hx, h.hy, 1]));
                    gl.uniform1f(uni.uAlpha, 0.9);
                    draw(up.curtainEdge, model([h.x < h.gapAt ? h.x + h.hx : h.x - h.hx, h.y, h.z], 0, 0, 0, [0.16, h.hy, 1]));
                } else if (h.thrown) {
                    gl.uniform1f(uni.uAlpha, 0.08);
                    draw(up.thrownGlow, model([h.x, h.y, h.z], 0, 0, 0, h.r * 1.35));
                } else if (h.kind === 'feather' || h.kind === 'crystal' || h.kind === 'comet') {
                    // The phoenix's feathers, icicles and comets glow softly, brighter close
                    // in; an icicle or comet trails a fine tapering streak back along the way
                    // it drifts, as long as it is quick.
                    gl.uniform1f(uni.uAlpha, 0.24);
                    draw(up.iceGlow, model([h.x, h.y, h.z], 0, 0, 0, h.r * 0.95));
                    gl.uniform1f(uni.uAlpha, 0.08);
                    draw(up.iceGlow, model([h.x, h.y, h.z + 0.05], 0, 0, 0, h.r * 1.25));
                    if (h.kind !== 'feather') {
                        const a = Math.atan2(h.vy, h.vx), k = h.r / B.constants.CRYSTAL_R, len = (Math.min(3, Math.hypot(h.vx, h.vy) * 0.7) + 0.4) * k;
                        gl.uniform1f(uni.uAlpha, 0.45);
                        draw(up.streak, model([h.x, h.y, h.z + 0.3 * k], 0, 0, a, [len, h.r * 0.32, 1]));
                    }
                    // Reborn, its icicles wear a faint violet halo of frost-fire; a comet trails
                    // a long violet tail behind its cyan one and three bright shards circle it.
                    const reborn = run.boss && run.boss.kind === 'icebird' && run.boss.bar > 1;
                    if (h.kind === 'crystal' && reborn) {
                        gl.uniform1f(uni.uAlpha, 0.12);
                        draw(up.frostGlow, model([h.x, h.y, h.z + 0.1], 0, 0, 0, h.r * 1.5));
                    }
                    if (h.kind === 'comet') {
                        const a = Math.atan2(h.vy, h.vx);
                        gl.uniform1f(uni.uAlpha, 0.3);
                        draw(up.frostStreak, model([h.x, h.y, h.z + 0.6], 0, 0, a, [h.r * 4.5, h.r * 0.6, 1]));
                        gl.uniform1f(uni.uAlpha, 0.16);
                        draw(up.frostGlow, model([h.x, h.y, h.z + 0.2], 0, 0, 0, h.r * 1.7));
                        gl.uniform1f(uni.uAlpha, 0.85);
                        for (let i = 0; i < 3; i++) {
                            const t = time * 4 + i * 2.1 + h.spin;
                            draw(up.crystal, model([h.x + Math.cos(t) * h.r * 1.4, h.y + Math.sin(t) * h.r * 1.4, h.z], t, t * 0.7, 0, h.r * 0.35));
                        }
                    }
                } else if (h.kind === 'twister') {
                    const base = [h.x, h.y - h.hy, h.z];
                    gl.uniform1f(uni.uAlpha, 0.5);
                    draw(up.twister, model(base, time * 5 + h.spin, 0, 0, [h.hx, 2 * h.hy, h.hx]));
                    gl.uniform1f(uni.uAlpha, 0.3);
                    draw(up.twister, model(base, -time * 7 + h.spin, 0, 0, [h.hx * 0.6, 2 * h.hy, h.hx * 0.6]));
                } else if (h.swoop) {
                    // An owl's eyes blaze in its place while it waits to swoop, and stay lit as it dives.
                    const s = h.r / up.owl.base, wait = h.swoop.to ? 0.5 : 0.55 + 0.35 * Math.sin(time * 14);
                    gl.uniform1f(uni.uAlpha, wait);
                    [-1, 1].forEach(e => draw(up.eyeGlow, model([h.x + e * 0.24 * s, h.y + 0.4 * s, h.z - 0.64 * s], 0, 0, 0, 0.34 * s)));
                }
                if (h.kind !== 'wisp') return;
                for (let k = 1; k <= 3; k++) {
                    gl.uniform1f(uni.uAlpha, 0.5 - k * 0.12);
                    draw(up.wisp, model([h.x - h.vx * k * 0.06, h.y - h.vy * k * 0.06, h.z + k * 1.1], 0, 0, 0, h.r * (1 - k * 0.2)));
                }
            });
            // A heart rushing in leaves a fading trail of itself behind.
            const mend = run.mend, arriving = mend && run.time >= mend.at && run.time < mend.at + K.MEND_ARRIVE;
            if (arriving) {
                const left = 1 - (run.time - mend.at) / K.MEND_ARRIVE;
                for (let k = 1; k <= 4; k++) {
                    gl.uniform1f(uni.uAlpha, (0.45 - k * 0.09) * left);
                    draw(up.heart, model([mend.x, mend.y, mend.z + k * 7 * left], time * 1.5, 0, 0, 2.2 * (1 - k * 0.12)));
                }
            }
            // The dragon's beam. While it takes aim: frost gathering into a glowing ball in
            // its mouth, a thread down the line that brightens, and rings running down it
            // toward the sleigh, quicker and tighter as the moment nears. Then a turning
            // cyan column from its mouth back past the sleigh. Its shafts: lilac, thinner
            // and still, from just in front of the dragon.
            const b = run.boss;
            if (b && b.beam) {
                const mouth = B.mouth(b), z0 = run.z - 8, len = mouth[2] - z0, firing = b.time >= b.beam.fire;
                const at = [b.beam.x, b.beam.y, z0 + len / 2], shaftLen = b.z - 4 - z0, R = B.constants.SHAFT_R;
                if (!firing) {
                    const k = Math.min(1, 1 - (b.beam.fire - b.time) / B.constants.BEAM_AIM), r = B.constants.BEAM_R * (2.2 - 1.2 * k);
                    gl.uniform1f(uni.uAlpha, 0.45 + 0.45 * k);
                    draw(up.wisp, model(mouth, time * 6, time * 4, 0, 0.5 + 1.7 * k + Math.sin(time * 34) * 0.15 * k));
                    // Stopping short of the sleigh, so the aim never fills the camera's view.
                    for (let i = 0; i < 4; i++) {
                        const u = (time * (0.6 + 1.6 * k) + i / 4) % 1;
                        gl.uniform1f(uni.uAlpha, (0.25 + 0.55 * k) * Math.sin(u * Math.PI));
                        draw(up.ring, model([b.beam.x, b.beam.y, mouth[2] - u * (mouth[2] - run.z - 9)], 0, 0, time * 2, r));
                    }
                }
                if (firing) {
                    gl.uniform1f(uni.uAlpha, 0.28);
                    draw(up.beam, model(at, 0, 0, time * 3, [B.constants.BEAM_R, B.constants.BEAM_R, len]));
                    gl.uniform1f(uni.uAlpha, 0.8);
                    draw(up.beam, model(at, 0, 0, 0, [0.45, 0.45, len]));
                    b.beam.shafts.forEach(s => {
                        gl.uniform1f(uni.uAlpha, 0.4);
                        draw(up.shaft, model([s.x, s.y, z0 + shaftLen / 2], 0, 0, 0, [R, R, shaftLen]));
                    });
                } else {
                    const k = Math.min(1, 1 - (b.beam.fire - b.time) / B.constants.BEAM_AIM), near = run.z + 5, thread = mouth[2] - near;
                    gl.uniform1f(uni.uAlpha, (0.2 + 0.6 * k) * (0.6 + 0.4 * Math.abs(Math.sin(time * 18))));
                    draw(up.beam, model([b.beam.x, b.beam.y, near + thread / 2], 0, 0, 0, [0.08 + 0.12 * k, 0.08 + 0.12 * k, thread]));
                    b.beam.shafts.forEach(s => draw(up.shaft, model([s.x, s.y, z0 + shaftLen / 2], 0, 0, 0, [0.1, 0.1, shaftLen])));
                }
            }
            // The first-person reindeer, nearest of all: its depth first, so only its
            // front-most surface shows through (not its far side behind it).
            if (scene.firstPerson && !scene.blink) {
                gl.uniform1f(uni.uDim, DEER_DIM);
                gl.depthMask(true); gl.colorMask(false, false, false, false);
                draw(up.sleighFront, sleighAt);
                gl.colorMask(true, true, true, true); gl.depthFunc(gl.LEQUAL);
                gl.uniform1f(uni.uAlpha, DEER_ALPHA);
                draw(up.sleighFront, sleighAt);
                gl.depthFunc(gl.LESS); gl.uniform1f(uni.uDim, 0);
            }
            gl.uniform1f(uni.uAlpha, 1);
            gl.depthMask(true);
            gl.disable(gl.BLEND);
        }
        return { resize, camera, project, render, explode };
    }
    window.SleighGL = { create };
})();
