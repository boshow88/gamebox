// node tools/night-market/art/balloon-check.js
// 射氣球攤：不出店格、娃娃坐穩且左右對稱、鼻吻不尖、招牌兩側都正讀、跑者看得到最大獎、面數在預算內。
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const base = path.resolve(__dirname, '../../../js/games/night-market') + '/';
const street = require(base + 'street/whitebox.js');
global.NightShops = require(base + 'street/shop-modules.js');
global.NightGeometry = require(base + 'street/night-geometry.js');
global.NightShopArt = require(base + 'street/night-shops.js');
global.NightShiba = require(base + 'assets/models/shiba.js');
global.NightCatalog = require(base + 'street/night-catalog.js');
global.NightPtero = require(base + 'assets/models/balloon/plush.js');
const stall = require(base + 'assets/models/balloon/model.js');
const { SPEC, POPPED } = stall;
const words = ['balloonShe', 'balloonQi', 'balloonQiu'];
// 每塊字各給一段獨立的 u，從頂點就能認出是哪個字。
const uv = Object.fromEntries(Object.keys(stall.TILES).map((k, i) => [k, [2 + 2 * i, 0, 3 + 2 * i, 1]]));
const tiles = new Proxy(uv, { get: (m, k) => m[k] ?? [0, 0, .05, 1] });
const range = (pts, k) => pts.reduce(([a, b], p) => [Math.min(a, p[k]), Math.max(b, p[k])], [Infinity, -Infinity]);

const sizes = {};
for (const side of [1, -1]) for (const far of [false, true]) {
    const g = NightGeometry(tiles, true);
    stall.draw(g, side, { far });
    const mesh = g.finish(), v = mesh.vertices, all = [];
    assert(v.every(Number.isFinite));
    for (let i = 0; i < mesh.solid; i++) all.push([v[i * 11] * side, v[i * 11 + 1], v[i * 11 + 2], v[i * 11 + 6]]);
    const part = name => all.slice(...g.balloon.parts[name]);
    for (const [x, y, z] of all) assert(x > street.curb && x < 9 && z >= 0 && z <= 6 && y > 0 && y < 4.1, `${x},${y},${z} 超出店格`);

    // 招牌：畫面上由左到右讀「射氣球」，每個字也不能左右相反。
    const sign = part('sign'), at = words.map(name => {
        const [u0] = uv[name], pts = sign.filter(p => p[3] >= u0 - 1e-6 && p[3] <= u0 + 1 + 1e-6);
        assert(pts.length, '少了一個字 ' + name);
        const left = pts.reduce((a, b) => b[3] < a[3] ? b : a), right = pts.reduce((a, b) => b[3] > a[3] ? b : a);
        assert(left[0] * side < right[0] * side, name + ' 左右相反');
        return range(pts, 0).reduce((a, b) => a + b) / 2 * side;
    });
    assert(at[0] < at[1] && at[1] < at[2], '招牌順序相反');

    // 近端只有細柱子擋在前面，跑者從三條車道都看得到最大獎的臉。
    const prize = part('prize'), vendor = part('vendor'), eye = { y: 2.9, z: -5 };
    const face = [SPEC.front + SPEC.prize.x - .1, SPEC.podium.top + SPEC.prize.drum + .6 * SPEC.prize.scale, SPEC.prize.z - .1];
    const [vx] = range(vendor, 0), [vz0, vz1] = range(vendor, 2);
    for (const lane of [-1, 0, 1]) for (const z of [vz0, vz1]) {
        const t = (z - eye.z) / (face[2] - eye.z), x = lane * 1.25 * side + (face[0] - lane * 1.25 * side) * t;
        assert(x < vx, `攤主擋住最大獎（車道 ${lane}）`);
    }
    assert(range(prize, 1)[1] > 2.1, '最大獎太矮');
    sizes[side + (far ? 'far' : 'near')] = mesh.solid / 3;
}
// ?quiet=more：氣球比較少、比較大，小獎品隔開放，仍然不出店格。
for (const side of [1, -1]) for (const far of [false, true]) {
    const g = NightGeometry(tiles, true);
    stall.draw(g, side, { far, less: true });
    const mesh = g.finish(), v = mesh.vertices;
    for (let i = 0; i < mesh.solid; i++) {
        const [x, y, z] = [v[i * 11] * side, v[i * 11 + 1], v[i * 11 + 2]];
        assert(x > street.curb && x < 9 && z >= 0 && z <= 6 && y > 0 && y < 4.1, `減量版 ${x},${y},${z} 超出店格`);
    }
    assert(mesh.solid / 3 < .9 * sizes[side + (far ? 'far' : 'near')], '減量版沒有變少');
}
// ?look=festive：五種顏色都還在，只是同色排在一起；棚子條紋變寬，面數只會變少。
for (const less of [false, true]) {
    const seen = [], tint = NightGeometry(tiles, true), face = tint.face;
    tint.face = (...p) => { if (stall.RUBBER.includes(p[4])) seen.push(p[4]); return face(...p); };
    stall.draw(tint, 1, { less, sorted: true });
    assert.equal(new Set(seen).size, 5, '同色排列後少了顏色');
    const mesh = tint.finish(), v = mesh.vertices;
    for (let i = 0; i < mesh.solid; i++) assert(v[i * 11] > street.curb && v[i * 11] < 9 && v[i * 11 + 2] >= 0 && v[i * 11 + 2] <= 6, '同色排列版超出店格');
    assert(mesh.solid / 3 <= sizes['1near'], '同色排列版變重');
}
assert.equal(sizes['1near'], sizes['-1near']);
assert.equal(sizes['1far'], sizes['-1far']);
assert(sizes['1near'] < 19600 && sizes['1far'] < 4700, '面數超出預算 ' + JSON.stringify(sizes));

for (const [name, limit] of [['Near', 4600], ['Far', 1000]]) {
    const g = NightGeometry(tiles, true);
    g.place(1, 0);
    stall.plush(g, 0, 0, 0, 0, 1, name === 'Far');
    const mesh = g.finish(), pts = [];
    for (let i = 0; i < mesh.count; i++) pts.push([0, 1, 2].map(k => mesh.vertices[i * 11 + k]));
    assert(mesh.count / 3 < limit, name + ' 娃娃面數');
    const [l, r] = range(pts, 0), [y0, y1] = range(pts, 1);
    assert(Math.abs(l + r) < .02, name + ' 翅膀不對稱');
    assert(Math.abs(y0) < .02 && y1 > .9 && y1 < 1, name + ' 沒有坐穩');
    // 鼻吻要圓：最前端往後三公分處已經有相當寬度。頭冠同理。
    const snout = pts.filter(p => p[1] > .42 && p[1] < .66), front = range(snout, 2)[0];
    const [a, b] = range(snout.filter(p => p[2] < front + .05), 0);
    assert(b - a > .16, `${name} 鼻吻太尖 ${(b - a).toFixed(3)}`);
    const [c, d] = range(pts.filter(p => p[1] > y1 - .05), 0);
    assert(d - c > .06, `${name} 頭冠太尖 ${(d - c).toFixed(3)}`);
}
const { cols, rows } = SPEC.board;
console.log(`射氣球攤：左右與遠近四種都通過，近景 ${sizes['1near']}、遠景 ${sizes['1far']} 個三角形，牆上 ${cols * rows - POPPED.size} 顆氣球`);
