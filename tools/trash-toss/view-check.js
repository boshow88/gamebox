/* Exercise the real renderer with real flights and a recording Canvas context. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const R = require('../../js/games/trash-toss/rules.js');
let translations = [], depth = 0, blits = 0;
const layers = [];
const ctx = new Proxy({
    save() { depth++; }, restore() { depth--; },
    drawImage() { blits++; },
    translate(x, y) { translations.push([x, y]); },
    createLinearGradient() { return { addColorStop() {} }; },
}, { get: (target, key) => key in target ? target[key] : () => {} });
const classes = new Set();
const canvas = { getContext: () => ctx, getBoundingClientRect: () => ({ width: 349, height: 295, top: 0, left: 0 }), parentElement: { clientWidth: 351, style: { setProperty() {} }, classList: {
    toggle(key, on) { if (on) classes.add(key); else classes.delete(key); },
} } };
const window = { TrashTossRules: R, innerWidth: 375, innerHeight: 812, devicePixelRatio: 2,
    document: { createElement() {
        const layer = { width: 0, height: 0, getContext: () => new Proxy({ createLinearGradient: () => ({ addColorStop() {} }) }, { get: (target, key) => key in target ? target[key] : () => {} }) };
        layers.push(layer); return layer;
    } },
};
for (const file of ['street', 'view']) vm.runInNewContext(fs.readFileSync(require.resolve('../../js/games/trash-toss/' + file + '.js'), 'utf8'), { window });
const view = window.TrashTossView.create(canvas);
assert.equal(view.isPortrait(), true); assert.ok(classes.has('is-portrait'));
assert.equal(canvas.width, 698); assert.equal(canvas.height, 589);
const scene = { ...R.scenario({ scene: 'office' }, 1, 42), qa: true, wind: 0, rain: 0, item: 'paper', grams: 8 };
const model = { scene, time: 0, angle: 45, ball: null, trail: [], ghost: [], debris: [],
    binContents: R.binContents(scene, []), players: 2, active: 0, playerLabels: ['P1', 'P2'],
    overviewLabel: 'Field overview', aiming: true, practice: true, qa: false };
function render() {
    translations = [];
    const before = JSON.stringify(model);
    view.render(model);
    assert.equal(JSON.stringify(model), before, 'Camera rendering never changes game state');
    assert.equal(depth, 0, 'World and overview transforms remain isolated');
    return -translations[0][0];
}
render();
assert.ok(layers.length > 1); const firstBackdrop = layers[0], initialLayers = layers.length;
render(); assert.equal(layers.length, initialLayers, 'A second frame reuses scenery, bin artwork and the overview ruler');
assert.ok(blits >= 2, 'Cached scenery is blitted into each rendered frame');
assert.ok(canvas.width <= canvas.parentElement.clientWidth * 2, 'Mobile backing pixels follow the displayed CSS width');
view.panBy(-5000, 100);
const targetCamera = render();
assert.ok(scene.bins.every(b => b.x - b.width / 2 >= targetCamera && b.x + b.width / 2 <= targetCamera + 720), 'Inspecting targets includes both bins');
for (const item of Object.keys(R.ITEMS)) for (const angle of [15, 45, 80]) {
    model.scene = { ...scene, item, grams: R.ITEMS[item].grams };
    view.follow(); model.ball = R.launch(model.scene, angle, 100, model.time); model.aiming = false;
    assert.equal(render(), 0, 'A new release returns from inspected targets to the thrower');
    while (!model.ball.result) {
        R.advance(model.scene, model.ball, 1 / 60); model.time = model.ball.time;
        const x = render();
        assert.ok(x >= 0 && x <= model.scene.width - R.SCENES.office.phoneWidth, 'Camera stays inside the physical world');
        if (model.ball.x >= 0 && model.ball.x <= model.scene.width) assert.ok(model.ball.x >= x && model.ball.x <= x + R.SCENES.office.phoneWidth, 'The moving trash stays in the portrait field');
    }
    model.ball = null; model.aiming = true; render();
}
model.qa = true; render();
assert.notEqual(layers[layers.length - 1], firstBackdrop, 'Changing resolution rebuilds the backdrop');
assert.equal(view.isPortrait(), false); assert.equal(canvas.width, 698);
assert.equal(canvas.height, 393, 'QA retains the whole field for trajectory comparisons');
model.qa = false; render();
assert.equal(view.isPortrait(), true, 'Normal play restores the enlarged portrait field');
window.innerWidth = 960; window.innerHeight = 800; canvas.parentElement.clientWidth = 842; view.fit();
assert.equal(view.isPortrait(), false); assert.equal(classes.has('is-portrait'), false);
assert.equal(canvas.width, 1680); assert.equal(canvas.height, 1064);
assert.ok(view.canPan(), 'Medium desktop maps retain a small inspection range');
view.panBy(-5000, 100); assert.equal(render(), 120); view.follow(); render();
model.scene = { ...R.scenario({ scene: 'living' }, 1, 42) };
model.binContents = R.binContents(model.scene, []); render();
assert.equal(view.canPan(), false, 'Living room is fully visible without dragging');
assert.equal(canvas.width, 1680); assert.equal(canvas.height, 1064);
assert.ok(classes.has('has-overview'), 'Short maps retain the same overview band as long maps');
view.panBy(-5000, 100); assert.equal(render(), 0);
for (const name of Object.keys(R.SCENES)) {
    model.scene = R.scenario({ scene: name }, 1, 42);
    model.binContents = R.binContents(model.scene, []); view.follow(); render();
    assert.equal(canvas.width, 1680, name + ' retains the common desktop width');
    assert.equal(canvas.height, 1064, name + ' retains the common frame height');
    assert.equal(canvas.parentElement.style.maxWidth, '960px', 'Scene changes keep the same outer frame width');
}
model.scene = { ...R.scenario({ scene: 'construction' }, 1, 42), qa: true, wind: 0, rain: 0 };
model.binContents = R.binContents(model.scene, []); render();
assert.ok(view.canPan(), 'The long construction map retains dragging and the overview');
view.panBy(-10000, 100); assert.equal(render(), 480);
const held = render(); model.time += 1; assert.equal(render(), held, 'Manual inspection stays put while the world clock continues');
view.follow(); render();
assert.equal(view.beginPan(20, 280), true); view.panBy(100, 280, 120);
assert.ok(render() > 0, 'Dragging the overview right moves the camera right');
view.beginPan(0, 280); assert.equal(render(), 0, 'Tapping the overview selects that part of the field');
for (const item of R.SCENES.construction.items) {
    model.scene.item = item; model.scene.grams = R.ITEMS[item].grams;
    view.follow(); model.ball = R.launch(model.scene, 70, 100, model.time); model.aiming = false;
    assert.equal(render(), 0, 'Every construction release snaps back from dragged targets');
    while (!model.ball.result) {
        R.advance(model.scene, model.ball, 1 / 60); model.time = model.ball.time;
        const x = render(), y = -translations[0][1], onScreenY = R.WORLD.floor - model.ball.y - y;
        assert.ok(x >= 0 && x <= model.scene.width - R.SCENES.construction.viewWidth);
        if (model.ball.x >= 0 && model.ball.x <= model.scene.width) assert.ok(model.ball.x >= x && model.ball.x <= x + R.SCENES.construction.viewWidth);
        assert.ok(onScreenY >= 0 && onScreenY <= 540, 'The vertical camera keeps high construction arcs visible');
    }
    model.ball = null; model.aiming = true; render();
}
// Turning the phone while inspecting the far end: the wider view must stay inside the field.
for (const name of ['office', 'park', 'arena', 'construction', 'truck']) {
    window.innerWidth = 390; window.innerHeight = 844; canvas.parentElement.clientWidth = 366; view.fit();
    model.scene = R.scenario({ scene: name }, 1, 42); model.binContents = R.binContents(model.scene, []); view.follow(); render();
    view.panBy(-10000, 100); assert.equal(render(), model.scene.width - 720, name + ' portrait drag reaches the far end');
    window.innerWidth = 844; window.innerHeight = 390; canvas.parentElement.clientWidth = 812; view.fit();
    assert.equal(render(), model.scene.width - 960, name + ': rotating to landscape keeps the camera inside the field');
}
// Compare fixed-step rendering under RAF jitter against a continuously sampled
// reference. Both the camera and its target must use the same presentation time.
window.innerWidth = 375; window.innerHeight = 812;
const smooth = window.TrashTossView.create(canvas), reference = window.TrashTossView.create(canvas);
const moving = R.launch(scene, 45, 100, 0), velocity = 120;
const motion = { ...model, scene, qa: false, ball: moving, aiming: false, debris: [], trail: [] };
function camera(view, value) { translations = []; view.render(value); return -translations[0][0]; }
for (let i = 2; i < 120; i++) {
    const at = i / 60 + (i % 2 ? .001 : -.001), tick = Math.floor(at * 60) / 60;
    Object.assign(moving, { x: 500 + velocity * tick, y: 200 });
    const previous = { time: tick - 1 / 60, bodies: new Map([[moving, { x: 500 + velocity * (tick - 1 / 60), y: 200, rotation: moving.rotation }]]) };
    Object.assign(motion, { time: tick, previous, alpha: (at - tick) * 60 });
    const before = JSON.stringify(moving), expectedTime = at - 1 / 60;
    const expected = { ...motion, time: expectedTime, ball: { ...moving, x: 500 + velocity * expectedTime }, previous: null };
    assert.ok(Math.abs(camera(smooth, motion) - camera(reference, expected)) < 1e-7, 'Jittered RAF keeps the camera on a continuous timeline');
    assert.equal(JSON.stringify(moving), before, 'Presentation interpolation never moves the physical ball');
}
console.log('PASS: manual camera inspection, release reset, household/tool tracking, visible high arcs, isolated overview transforms, immutable model, desktop restoration and interpolated camera motion under RAF jitter.');
