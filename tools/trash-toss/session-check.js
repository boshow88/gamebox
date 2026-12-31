/* Execute the real game controller with a deterministic shell clock and minimal DOM. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const R = require('../../js/games/trash-toss/rules.js');
function fixture(mobile = false, savedPrefs = { mode: 'local', scene: 'park', item: 'mixed', difficulty: 'normal', version: 4, motion: 'efficient' }, sweepSeconds = 0, onlineApi = null, pannable = false) {
    let sweepLeft = 0, pans = 0;
    class Node {
        constructor(id) {
            this.id = id; this.value = ''; this.textContent = ''; this.hidden = false; this.disabled = false;
            this.listeners = {}; this.style = { setProperty() {} }; this.attributes = {}; this.dataset = {};
            this.clientWidth = mobile ? 375 : 960; this.clientHeight = mobile ? 667 : 600;
            this.children = [];
            const classes = new Set();
            this.classList = { toggle(name, on) { if (on) classes.add(name); else classes.delete(name); }, add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name) };
        }
        addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
        fire(type, props) {
            const e = Object.assign({ target: this, button: 0, isPrimary: true, pointerId: 1, preventDefault() {}, stopImmediatePropagation() {} }, props);
            for (const fn of this.listeners[type] || []) fn(e);
        }
        setAttribute(key, value) { this.attributes[key] = value; }
        get value() { return this._value; }
        set value(value) { this._value = String(value); }
        before() {}
        getBoundingClientRect() { return { left: 0, top: 0, right: 300, bottom: 60 }; }
        get offsetHeight() { return mobile ? 667 : 600; }
        appendChild(node) { this.children.push(node); }
        append(...nodes) { this.children.push(...nodes); }
        replaceChildren(...nodes) { this.children = nodes; }
        reportValidity() { return true; }
        focus() { document.activeElement = this; }
        setPointerCapture() {}
        closest() { return ['tt-mode', 'tt-scene', 'tt-item', 'tt-difficulty', 'tt-angle', 'tt-throw', 'pause-btn'].includes(this.id) ? this : null; }
        matches(selector) { return selector === 'button' && this.id === 'pause-btn'; }
    }
    const nodes = new Map(), get = id => {
        if (!nodes.has(id)) { const node = new Node(id); node.parentElement = { classList: node.classList }; nodes.set(id, node); }
        return nodes.get(id);
    };
    const events = {}, heldKeys = new Set();
    let prefs = savedPrefs ? Object.assign({}, savedPrefs) : null;
    let options, shell, model, result, wallMs = 0, renders = 0, accumulator = 0;
    let timerId = 0;
    const tasks = new Map(), runTasks = () => {
        const pending = [...tasks]; tasks.clear();
        for (const [, run] of pending) run();
    };
    const i18n = { STRINGS: { en: {}, zh: {} }, subscribe() {}, t(key, ...args) {
        const value = i18n.STRINGS.en[key]; return typeof value === 'function' ? value(...args) : value || key;
    } };
    const window = { matchMedia: () => ({ matches: mobile, addEventListener() {} }), innerWidth: mobile ? 375 : 960, performance: { now: () => wallMs }, setTimeout(run) { tasks.set(++timerId, run); return timerId; }, clearTimeout(id) { tasks.delete(id); }, TrashTossRules: R, TrashTossView: { create: () => ({ fit() {}, setSpace() {}, away: () => false, inOverview: () => false, aimAt: (scene, x) => x,   // the stand-in picture: the mouse at x aims at x degrees
         follow() {}, beginPan() { return false; }, panBy() { pans++; }, canPan: () => pannable, sweep: () => (sweepLeft = sweepSeconds), skipSweep() { sweepLeft = 0; }, sweeping: () => sweepLeft > 0, isPortrait: () => false, render(value) { model = value; renders++; } }) },
        addEventListener(type, fn) { (events[type] ||= []).push(fn); }, ArcadeCommon: {
            i18n, prefs: { get: () => prefs, set: (id, value) => { prefs = Object.assign(prefs || {}, value); } }, audio: { unlock() {}, play() {}, tone() {} },
            shell: { create(opts) {
                options = opts;
                assert.match(opts.mode(), /^(practice|cpu|local|online|qa)-(office|living|park|arena|construction|truck)-(standard|easy|normal|hard)$/, 'Record modes use stable scene/difficulty keys without rule-version suffixes');
                shell = require('../helpers/shell-stub.js')({ keyboard: { isDown: (...keys) => keys.some(key => heldKeys.has(key)) },
                    start() { shell.state = 'playing'; opts.onStart(); opts.render(); },
                    pause() { shell.state = 'paused'; opts.onPause(); opts.render(); },
                    resume() { shell.state = 'playing'; opts.onResume(); opts.render(); },
                    goIdle() { opts.reset(); shell.state = 'idle'; opts.render(); },
                    gameOver(value) { result = value; shell.state = 'over'; opts.render(); } });
                return shell;
            } },
        } };
    const document = { getElementById: get, querySelector: get, activeElement: new Node('body'), createElement: tag => new Node(tag) };
    // An online service stand-in: the real controller and replay, without a lobby or transport.
    if (onlineApi) { window.TrashTossRoom = require('../../js/games/trash-toss/room.js'); window.createTrashTossOnline = callbacks => Object.assign(onlineApi, { callbacks, now: () => wallMs }); }
    class Clock extends Date { static now() { return 42; } }
    const context = vm.createContext({ window, document, Element: Node, Date: Clock });
    vm.runInContext(fs.readFileSync(require.resolve('../../js/games/trash-toss/cpu.js'), 'utf8'), context);
    vm.runInContext(fs.readFileSync(require.resolve('../../js/games/trash-toss/qa.js'), 'utf8'), context);
    vm.runInContext(fs.readFileSync(require.resolve('../../js/games/trash-toss/fx.js'), 'utf8'), context);
    vm.runInContext(fs.readFileSync(require.resolve('../../js/games/trash-toss/game.js'), 'utf8'), context);
    return { get, shell, model: () => model, result: () => result,
        tick(seconds) { for (let i = 0; i < Math.round(seconds * 60); i++) { runTasks(); if (shell.isPlaying()) options.update(1 / 60); wallMs += 1000 / 60; options.render(); } },
        restart() { shell.goIdle(); },   // what the Restart button of the pause card does
        renders: () => renders, pans: () => pans, wallMs: () => wallMs,
        frame(milliseconds) {
            runTasks(); wallMs += milliseconds; accumulator += milliseconds / 1000;
            while (accumulator >= 1 / 60) {
                if (shell.isPlaying()) options.update(1 / 60);
                accumulator -= 1 / 60;
            }
            options.render(accumulator * 60);
        },
        key(type, key, props = {}) {
            const e = Object.assign({ target: document.activeElement, key, code: key, repeat: false, preventDefault() {}, stopImmediatePropagation() {} }, props);
            for (const fn of events[type] || []) fn(e);
            if (type === 'keydown') heldKeys.add(key); else heldKeys.delete(key);
        },
        highRefresh(seconds) { for (let i = 0; i < Math.round(seconds * 120); i++) { if (i % 2 === 0 && shell.isPlaying()) options.update(1 / 60); wallMs += 1000 / 120; options.render(); } },
        pointer(type, props = {}) { if (type === 'pointerdown') get('tt-throw').fire(type, props); else for (const fn of events[type] || []) fn(Object.assign({ pointerId: 1 }, props)); },
        touchEnd() { for (const fn of events.touchend || []) fn({ touches: [] }); },
    };
}
// Release between two 60 Hz steps uses the bar's value at that instant, not the last step's.
const precise = fixture(false);
precise.get('tt-mode').value = 'practice'; precise.restart(); precise.shell.start();
precise.pointer('pointerdown');
for (let i = 0; i < 30; i++) precise.frame(1000 / 60);
const stepPower = Number(precise.get('tt-power-value').textContent);
precise.frame(8); precise.pointer('pointerup');
const released = parseFloat(precise.get('tt-last-mark').style.left);
assert.ok(Math.abs(released - R.chargePower(.5 + .008)) < 1e-6, 'Sub-frame release power: ' + released);
assert.notEqual(Math.round(released), stepPower, 'The released power is not snapped to the last 60 Hz step');
// The angle stays adjustable mid-charge: a second finger on the angle button, or the arrow keys.
const steer = fixture(false);
steer.get('tt-mode').value = 'practice'; steer.restart(); steer.shell.start();
const steerStart = Number(steer.get('tt-angle').value);
steer.pointer('pointerdown'); steer.tick(.2);
assert.equal(steer.get('tt-angle-up').disabled, false, 'Angle controls stay enabled while charging');
steer.get('tt-angle-up').fire('pointerdown', { isPrimary: false, pointerId: 2 }); steer.get('tt-angle-up').fire('pointerup', { pointerId: 2 });
steer.key('keydown', 'ArrowUp'); steer.tick(1 / 60); steer.key('keyup', 'ArrowUp');
assert.equal(Number(steer.get('tt-angle').value), steerStart + 2, 'A second finger and the keyboard both adjust the angle mid-charge');
steer.pointer('pointerup'); steer.tick(1 / 60);
assert.match(steer.get('tt-last').textContent, new RegExp(' ' + (steerStart + 2) + '°'), 'The throw leaves at the angle set during the charge');
// A mouse aims and throws in the picture. The press fixes the angle, so a shaking hand cannot spoil it; the arrow keys still adjust it.
const mouse = fixture(false);
mouse.get('tt-mode').value = 'practice'; mouse.restart(); mouse.shell.start();
const field = mouse.get('stage'), at = x => ({ clientX: x, clientY: 50, pointerType: 'mouse' }), aimedAt = () => Number(mouse.get('tt-angle').value);
field.fire('pointermove', at(30)); mouse.tick(1 / 30); assert.equal(aimedAt(), 30, 'The angle follows the mouse');
field.fire('pointerdown', at(35)); field.fire('pointermove', at(60)); mouse.tick(.3);
assert.ok(mouse.model().charging); assert.equal(aimedAt(), 35, 'The press fixes the angle where the mouse was');
mouse.key('keydown', 'ArrowUp'); mouse.tick(1 / 60); mouse.key('keyup', 'ArrowUp'); assert.equal(aimedAt(), 36, 'The arrow keys adjust the fixed angle');
// The press can be taken back: the other mouse button, or Escape, which then does not pause.
mouse.pointer('pointermove', { ...at(60), buttons: 3 }); mouse.pointer('pointerup'); mouse.tick(1 / 30);
assert.ok(!mouse.model().charging && !mouse.model().ball, 'A right-click while charging throws nothing'); assert.equal(aimedAt(), 60, 'The angle follows the mouse again');
field.fire('pointerdown', at(50)); mouse.tick(.2); let toShell = true;
mouse.key('keydown', 'Escape', { stopImmediatePropagation() { toShell = false; } }); mouse.key('keyup', 'Escape'); mouse.pointer('pointerup'); mouse.tick(1 / 30);
assert.ok(!toShell && mouse.shell.isPlaying() && !mouse.model().charging && !mouse.model().ball, 'Escape while charging takes the press back and does not pause');
field.fire('pointerdown', at(50)); mouse.tick(.3); mouse.pointer('pointerup'); mouse.tick(1 / 60);
assert.ok(mouse.model().ball, 'The next press throws as usual'); assert.match(mouse.get('tt-last').textContent, / 50°/);
// On a phone the finger slides off the button (the stand-in button is 300 x 60) and lets go; back on it, the throw goes on.
const slide = fixture(true);
slide.get('tt-mode').value = 'practice'; slide.restart(); slide.shell.start();
slide.pointer('pointerdown'); slide.tick(.2); slide.pointer('pointermove', { clientX: 150, clientY: -100 }); slide.pointer('pointerup'); slide.tick(1 / 30);
assert.ok(!slide.model().charging && !slide.model().ball, 'Letting go off the button throws nothing');
slide.pointer('pointerdown'); slide.tick(.2); slide.pointer('pointermove', { clientX: 150, clientY: -100 }); slide.pointer('pointermove', { clientX: 150, clientY: 70 }); slide.pointer('pointerup'); slide.tick(1 / 60);
assert.ok(slide.model().ball, 'Sliding back on, or just past the edge, still throws');
// Setting the angle with the slider leaves it focused: Space must still charge and throw from there.
const slider = fixture(false);
slider.get('tt-mode').value = 'practice'; slider.restart(); slider.shell.start();
slider.get('tt-angle').focus(); slider.get('tt-angle').value = '60'; slider.get('tt-angle').fire('input');
slider.key('keydown', ' ', { code: 'Space' }); slider.tick(.3);
assert.ok(slider.model().charging, 'Space charges while the angle slider has focus');
slider.key('keyup', ' ', { code: 'Space' }); slider.tick(1 / 60);
assert.ok(slider.model().ball, 'Releasing Space throws while the angle slider has focus');
// A focused control keeps the keys it uses itself; the page shortcuts still reach the shell unless keys are typed into it.
function reachesShell(id, key, code = key) {
    let stopped = false;
    slider.key('keydown', key, { code, target: slider.get(id), stopImmediatePropagation() { stopped = true; } }); slider.key('keyup', key, { code });
    return !stopped;
}
for (const [key, code] of [['p', 'KeyP'], ['r', 'KeyR'], ['m', 'KeyM'], ['Escape', 'Escape']]) {
    for (const id of ['pause-btn', 'tt-angle']) assert.ok(reachesShell(id, key, code), key + ' works while ' + id + ' has focus');
    assert.ok(!reachesShell('tt-scene', key, code), key + ' stays with a focused menu, which uses letters to pick an option');
}
for (const [key, code] of [[' ', 'Space'], ['Enter', 'Enter'], ['ArrowRight', 'ArrowRight']])
    assert.ok(!reachesShell('pause-btn', key, code), 'A focused button keeps ' + code);
assert.ok(!reachesShell('tt-angle', 'ArrowRight'), 'The focused slider moves itself with the arrow keys');
const phone = fixture(true);
phone.get('tt-mode').value = 'practice'; phone.restart(); phone.shell.start();
const beforePaint = phone.renders(); phone.pointer('pointerdown'); phone.highRefresh(1.3);
assert.ok(phone.renders() - beforePaint <= 79, 'A 120 Hz mobile screen paints at most 60 frames per second');
assert.ok(phone.renders() - beforePaint >= 77, 'Mobile animation keeps a 60 FPS target');
assert.equal(phone.get('tt-power-value').textContent, 100, 'Charge keeps fixed 60 Hz simulation timing');
phone.pointer('pointerup'); phone.tick(1 / 30); assert.ok(phone.model().ball, 'Mobile release still launches normally');
const jitter = fixture(true);
jitter.get('tt-mode').value = 'practice'; jitter.restart(); jitter.shell.start();
jitter.pointer('pointerdown'); jitter.tick(.8); jitter.pointer('pointerup');
const beforeJitter = jitter.renders();
for (let i = 1; i <= 120; i++) {
    jitter.frame(1000 / 60 + (i % 2 ? -1.6 : 1.6));
    if (i < 15 && jitter.model().ball) {
        const shown = jitter.model(), old = shown.previous.bodies.get(shown.ball);
        assert.ok(shown.alpha >= 0 && shown.alpha < 1, 'Controller forwards the shell accumulator fraction');
        if (old) assert.notEqual(old.x, shown.ball.x, 'Captured positions survive mutation of the live ball');
    }
}
assert.ok(jitter.renders() - beforeJitter >= 118, 'Small 60 Hz RAF jitter must not discard normal paint callbacks');
assert.ok(jitter.renders() - beforeJitter <= 120, 'Jitter tolerance does not add paints beyond RAF callbacks');
const meter = fixture();
meter.get('tt-mode').value = 'practice'; meter.restart(); meter.shell.start();
meter.pointer('pointerdown');
for (let i = 1; i <= 156; i++) {
    meter.tick(1 / 60);
    const expected = R.chargePower(i / 60);
    const shown = Number(meter.get('tt-power-fill').style.transform.match(/scaleX\(([^)]+)\)/)[1]) * 100;
    assert.ok(Math.abs(shown - expected) < 1e-8, 'Meter follows every 60 Hz step on both charge sweeps, including endpoints');
    assert.equal(Number(meter.get('tt-power-value').textContent), Math.round(expected));
    assert.equal(Number(meter.get('tt-power-meter').attributes['aria-valuenow']), Math.round(expected));
}
const touch = fixture(true);
touch.get('tt-mode').value = 'practice'; touch.restart(); touch.shell.start();
touch.pointer('pointerdown'); touch.tick(.2);
touch.get('tt-throw').fire('lostpointercapture', { pointerId: 9 });
assert.ok(touch.model().charging, 'A stale capture-loss event must not cancel the active finger');
touch.get('tt-throw').fire('lostpointercapture', { pointerId: 1 });touch.tick(1 / 60);
assert.ok(touch.model().charging, 'Loss of capture alone is not cancellation');
touch.touchEnd(); touch.tick(1 / 60);
const touchBall = touch.model().ball; assert.ok(touchBall, 'Touchend launches if Safari omits pointerup');
touch.pointer('pointerup'); touch.tick(1 / 60);
assert.equal(touch.model().ball, touchBall, 'Touchend plus pointerup must never launch twice');
const interrupted = fixture(true);
interrupted.get('tt-mode').value = 'practice'; interrupted.restart(); interrupted.shell.start();
interrupted.pointer('pointerdown'); interrupted.tick(.2); interrupted.pointer('pointercancel'); interrupted.touchEnd(); interrupted.tick(1 / 60);
assert.equal(interrupted.model().ball, null, 'A cancelled gesture must not become an unintended throw');
assert.ok(interrupted.get('tt-status').textContent.includes('interrupted'), 'Gesture cancellation must be explained');
// Only the finger that started a hold or a drag ends it.
const fingers = fixture(true, undefined, 0, null, true);
fingers.get('tt-mode').value = 'practice'; fingers.restart(); fingers.shell.start();
const stage = fingers.get('stage'), pansWhile = move => { const at = fingers.pans(); move(); return fingers.pans() - at; };
stage.fire('pointerdown', { clientX: 300, clientY: 50 }); stage.fire('pointermove', { clientX: 280, clientY: 50 });
stage.fire('pointerdown', { pointerId: 2, isPrimary: false, clientX: 100, clientY: 60 }); stage.fire('pointerup', { pointerId: 2 }); stage.fire('lostpointercapture', { pointerId: 2 });
assert.equal(pansWhile(() => stage.fire('pointermove', { clientX: 250, clientY: 50 })), 1, 'A second finger touching the field does not end the first finger\u2019s drag');
stage.fire('pointerup'); assert.equal(pansWhile(() => stage.fire('pointermove', { clientX: 200, clientY: 50 })), 0, 'Lifting the dragging finger ends the drag');
fingers.get('tt-angle-down').fire('pointerdown'); fingers.pointer('pointerdown', { pointerId: 2, isPrimary: false });
fingers.get('tt-angle-up').fire('pointerdown', { pointerId: 3, isPrimary: false }); fingers.get('tt-angle-down').fire('pointerup');
const beforeHold = Number(fingers.get('tt-angle').value); fingers.tick(.6);
assert.ok(Number(fingers.get('tt-angle').value) > beforeHold, 'Lifting an earlier finger does not stop the button still held');
const f = fixture();
assert.deepEqual(['tt-mode', 'tt-scene', 'tt-difficulty'].map(id => f.get(id).value), ['cpu', 'park', 'easy'], 'A returning player opens on the easy CPU in their last scene');
const firstVisit = fixture(false, null);
assert.deepEqual(['tt-mode', 'tt-scene', 'tt-difficulty'].map(id => firstVisit.get(id).value), ['cpu', 'office', 'easy'], 'A first visit starts against an easy CPU in the office');
assert.equal(firstVisit.get('tt-online-room').hidden, true, 'The Online room button stays hidden unless Online duel is picked');
const oldPrefs = fixture(false, { mode: 'practice', scene: 'arena', item: 'mixed', difficulty: 'hard', version: 3 });
assert.deepEqual(['tt-mode', 'tt-scene', 'tt-difficulty'].map(id => oldPrefs.get(id).value), ['cpu', 'office', 'easy'], 'Preferences saved before version 4 start once on the new default');
f.get('tt-mode').value = 'local'; f.get('tt-scene').value = 'park'; f.restart(); f.shell.start();
assert.equal(f.model().players, 2);
assert.equal(f.get('tt-previous-wind').hidden, true, 'A first throw has no invented wind reference');
const first = [f.get('tt-material').textContent, f.get('tt-wind').textContent, f.get('tt-weather-name').textContent];
assert.equal(f.get('tt-wind-class').attributes['data-wind-class'], R.ITEMS[f.model().scene.item].wind, 'The trash card shows the object\u2019s wind class icon');
assert.match(f.get('tt-wind-class-label').textContent, /^(Light|Medium|Heavy)$/, 'The trash card names how hard the wind pushes this object in one word');
assert.doesNotMatch(f.get('tt-material').textContent + f.get('tt-next').textContent + f.get('tt-last').textContent, /\d\s*g\b/, 'No grams are shown: flight depends only on the wind class');
assert.match(f.get('tt-next').textContent, /\((light|medium|heavy)\)$/, 'The next object also shows its wind class');
assert.doesNotMatch(f.get('tt-weather-name').textContent, /rain|drizzle/i, 'Weather is named by wind alone: rain never changes a flight');
const angleBefore = Number(f.get('tt-angle').value);
f.get('tt-angle-up').fire('pointerdown'); f.tick(.2); f.get('tt-angle-up').fire('pointerup');
assert.equal(Number(f.get('tt-angle').value), angleBefore + 1, 'A short tap adjusts only one degree');
f.get('tt-angle-up').fire('pointerdown'); f.tick(.5); f.get('tt-angle-up').fire('pointerup');
assert.equal(Number(f.get('tt-angle').value), angleBefore + 4, 'Holding plus waits 300 ms then repeats at 12 degrees per second');
const heldAngle = f.get('tt-angle').value; f.tick(.2); assert.equal(f.get('tt-angle').value, heldAngle, 'Release stops angle repeat');
f.get('tt-angle-down').fire('pointerdown'); f.tick(.2); f.get('tt-angle-down').fire('pointercancel');
const cancelledAngle = f.get('tt-angle').value; f.tick(.2); assert.equal(f.get('tt-angle').value, cancelledAngle, 'Pointer cancellation stops repeat');
f.get('tt-angle-up').fire('pointerdown'); f.tick(.2); f.get('tt-angle-up').fire('lostpointercapture');
const captureAngle = Number(f.get('tt-angle').value); f.tick(.5);
assert.equal(Number(f.get('tt-angle').value), captureAngle, 'Capture loss stops angle repeat');
f.key('keydown', 'ArrowRight'); f.tick(.2); f.key('keyup', 'ArrowRight');
assert.equal(Number(f.get('tt-angle').value), captureAngle + 1, 'A brief keyboard press also moves only one degree');
f.key('keydown', 'ArrowLeft'); f.tick(.5); f.key('keyup', 'ArrowLeft'); f.tick(1 / 30);
assert.equal(Number(f.get('tt-angle').value), captureAngle - 2, 'Keyboard hold uses the same delayed slow repeat');
const keyboardAngle = f.get('tt-angle').value; f.tick(.2);
assert.equal(f.get('tt-angle').value, keyboardAngle, 'Key release stops repeat');
f.pointer('pointerdown'); f.tick(1.3); assert.equal(f.get('tt-power-value').textContent, 100);
f.tick(1.3); assert.equal(f.get('tt-power-value').textContent, 0);
f.tick(.5); f.pointer('pointerup');
const releaseTime = f.model().time;
assert.equal(f.get('tt-previous-wind').hidden, true, 'Releasing does not replace the previous reference with the current throw');
for (let i = 0; i < 420 && f.get('tt-ready').hidden; i++) f.tick(1 / 60);
assert.equal(f.get('tt-ready').hidden, false, 'Actual controller reaches handoff');
assert.equal(f.model().active, 1);
assert.equal(f.get('tt-previous-wind').hidden, true, 'Player B must not see player A as their previous throw');
assert.deepEqual([f.get('tt-material').textContent, f.get('tt-wind').textContent, f.get('tt-weather-name').textContent], first, 'Both turns receive the same round conditions');
assert.ok(f.model().time > releaseTime, 'Next turn does not reset world time');
assert.ok(f.model().debris.length > 0, 'The thrown object survives the turn transition');
const before = f.model().time, actorBefore = R.obstacles(f.model().scene, before)[0].x;
f.tick(2);
assert.ok(f.model().time >= before + 1.99, 'Handoff continues world animation');
assert.equal(f.get('tt-clock').textContent, '', 'Handoff does not consume release time');
assert.notEqual(R.obstacles(f.model().scene, f.model().time)[0].x, actorBefore);
f.get('tt-ready').fire('click'); f.tick(12.6);
assert.equal(f.get('tt-round').textContent, '2 / 5');
assert.equal(f.model().active, 0, 'Round two starts with player A again');
assert.equal(f.get('tt-ready').hidden, false, 'The device goes back to player A');
assert.notEqual(f.get('tt-weather-name').textContent, first[2], 'New round changes weather');
assert.ok(f.model().visualRain > 0 && f.model().visualRain < f.model().scene.rain, 'Rain particles fade in rather than jumping to the new intensity');
f.tick(1);
assert.ok(Math.abs(f.model().visualRain - f.model().scene.rain) < 1e-8);
assert.ok(f.model().debris.length > 0, 'Debris survives a round transition');
assert.ok(f.model().ghost.length > 1, 'Player A sees their own previous flight as a dashed reference');
assert.equal(f.get('tt-previous-wind').textContent, 'Last throw: ' + first[1], 'Player A sees their own previous wind across rounds (rain is scenery, so no weather name)');
f.get('tt-ready').fire('click'); f.tick(12.6);
assert.equal(f.get('tt-round').textContent, '2 / 5'); assert.equal(f.model().active, 1, 'Player B is second in round two as well');
assert.equal(f.get('tt-ready').hidden, false, 'Switching to player B hands the device over');
assert.equal(f.get('tt-previous-wind').hidden, true, 'Player B timed out in round one, so has no previous reference');
assert.equal(f.model().ghost.length, 0, 'Player B timed out, so has no previous flight to show');
f.get('tt-ready').fire('click');
f.pointer('pointerdown'); f.tick(.4); f.shell.pause(); f.pointer('pointerup');
const paused = f.model().time; f.tick(2); assert.equal(f.model().time, paused);
f.shell.resume(); assert.equal(f.get('tt-power-value').textContent, 0); assert.equal(f.model().ball, null, 'Pause cancellation does not throw');
f.pointer('pointerdown'); f.tick(.3); f.pointer('pointercancel'); assert.equal(f.get('tt-power-value').textContent, 0);
f.get('tt-mode').value = 'practice'; f.get('tt-mode').fire('input');
assert.equal(f.model().players, 2, 'Settings chosen for the next match do not replace the running one');
f.restart();
assert.equal(f.model().players, 1); assert.equal(f.model().debris.length, 0); assert.equal(f.model().time, 0, 'Only Restart resets the world');
assert.equal(f.get('tt-previous-wind').hidden, true, 'Restart clears wind references');
f.shell.start(); const oldItem = f.get('tt-material').textContent;
f.pointer('pointerdown'); f.tick(.5); f.pointer('pointerup'); f.tick(6);
assert.notEqual(f.get('tt-material').textContent, oldItem, 'Mixed practice advances the object with its fixed native weight');
assert.equal(f.result(), undefined, 'Practice never ends or submits a score');
const retained = f.model().debris.length;
for (const y of [20, 44, 68]) f.model().debris.push({ x: f.model().scene.bins[0].x, y, radius: 12, item: 'book', grams: 280, resting: true, result: { kind: 'basket', points: 10 } });
// Two steps: the HUD refreshes at most every 1/30 s.
f.tick(2 / 60);
assert.equal(f.get('tt-cleaning').hidden, false, 'The real controller announces a full-bin collection');
const collection = f.model().scene.cleaning.active;
f.tick(collection.clearAt - f.model().time + .1);
assert.ok(f.model().debris.length <= retained, 'The real controller removes collected bodies');
assert.ok(f.model().scene.cleaning.active.cleared);
f.tick(collection.endAt - f.model().time + .1);
assert.equal(f.model().scene.cleaning.active, null, 'Collection ends independently of throws');
f.pointer('pointerdown'); f.tick(.3); f.pointer('pointerup'); f.tick(1 / 60);
const actualBall = f.model().ball, scoreBefore = Number(f.get('tt-score-a').textContent);
actualBall.hits.push('cleaner'); f.tick(1 / 60);
assert.equal(Number(f.get('tt-score-a').textContent), scoreBefore - 5, 'Collision deduction appears before a later basket');
actualBall.result = { kind: 'basket', points: 5, basketPoints: 10, penalty: -5 }; f.tick(1 / 60);
assert.match(f.get('tt-status').textContent, /Collision −5 · Basket \+10/);
assert.equal(Number(f.get('tt-score-a').textContent), scoreBefore + 5, 'The basket adds ten after the separate five-point deduction');
assert.equal(f.model().result.basketPoints, 10, 'Canvas receives the full positive basket event');
f.get('tt-mode').value = 'qa'; f.get('tt-scene').value = 'office'; f.restart(); f.shell.start();
assert.equal(f.get('tt-qa-panel').hidden, false); assert.equal(f.get('tt-normal-controls').hidden, true);
for (const [id, value] of [['item', 'paper'], ['angle', '45'], ['power', '65'], ['wind', '30']]) f.get('tt-qa-' + id).value = value;
f.get('tt-qa-form').fire('submit');
f.tick(1 / 60);
assert.equal(f.model().scene.qa, true); assert.equal(f.model().scene.wind, 30); assert.equal(f.model().ball.grams, 8);
assert.equal(f.model().scene.freeFlight, false, 'QA defaults to real bucket collisions');
assert.ok(f.model().reference.length > 0, 'QA displays a separate no-wind reference from the real simulator');
f.tick(6);
assert.equal(f.get('tt-qa-fire').disabled, false, 'QA can repeat numeric throws without manual charging');
assert.equal(f.get('tt-qa-history').children.length, 1);
const previousTrail = JSON.stringify(f.model().trail);
f.get('tt-qa-power').value = '70'; f.get('tt-qa-wind').value = '-30'; f.get('tt-qa-form').fire('submit'); f.tick(1 / 60);
assert.match(f.get('tt-previous-wind').textContent, /→ A\/C airflow 30/, 'QA keeps the previous throw wind while the next throw uses a different wind');
assert.equal(JSON.stringify(f.model().ghost), previousTrail, 'QA preserves the actual previous trajectory on the next throw');
f.tick(6);
// QA's Event field forces the rare rounds so they can be tried on demand.
f.get('tt-qa-event').value = 'hurricane'; f.get('tt-qa-form').fire('submit'); f.tick(1 / 60);
assert.equal(f.model().scene.event, 'hurricane'); assert.equal(f.model().scene.wind, R.EVENTS.hurricaneWind, 'QA can force a hurricane tailwind');
assert.equal(f.get('tt-event').hidden, false, 'Events get a banner over the field');
assert.match(f.get('tt-event-title').textContent, /A\/C meltdown/, 'An office hurricane is the A/C running wild');
f.tick(6);
f.get('tt-qa-event').value = 'tornado'; f.get('tt-qa-form').fire('submit'); f.tick(1 / 60);
assert.ok(R.tornadoAt(f.model().scene, f.model().time), 'QA can force a tornado onto the field');
assert.equal(f.model().scene.wind, -30, 'A forced tornado keeps the typed wind');
assert.match(f.get('tt-event-title').textContent, /whirlwind/, 'An indoor tornado is a whirlwind');
f.tick(6);
f.get('tt-qa-event').value = '';
f.get('tt-qa-form').fire('submit'); f.tick(1 / 60);
assert.equal(f.get('tt-event').hidden, true, 'No banner without an event'); f.tick(6);
assert.equal(f.get('tt-qa-hud-metrics').children.length, 19, 'All diagnostics have in-field HUD values');
f.get('tt-qa-freeflight').checked = true;
f.get('tt-qa-form').fire('submit'); f.tick(1 / 60);
assert.equal(f.model().scene.freeFlight, true, 'Ignoring buckets requires an explicit checkbox');
f.tick(6);
assert.match(f.get('tt-status').textContent, /Bin collisions and scoring are off/, 'Free-flight results explain why buckets do not score');
f.get('tt-qa-sweep').fire('click');
assert.equal(f.get('tt-qa-history').children.length, 10, 'Wind comparison records five controlled experiments (history keeps the latest 10)');
f.get('tt-qa-freeflight').checked = false; f.get('tt-qa-wind').value = '0'; f.get('tt-qa-power').value = '66';
for (let i = 0; i < 2; i++) {
    f.get('tt-qa-form').fire('submit');
    assert.equal(f.get('tt-score-a').textContent, 0, 'Each QA throw starts with its own test score');
    f.tick(6);
    assert.equal(f.get('tt-score-a').textContent, 25, 'QA shows the actual basket judgement without accumulating scores');
    assert.equal(f.get('tt-player-label').textContent, 'Test points');
    assert.match(f.get('tt-status').textContent, /basket, \+25 points/);
}
assert.equal(f.result(), undefined, 'QA never submits a competitive score');
f.get('tt-qa-clear').fire('click');
assert.equal(f.get('tt-previous-wind').hidden, true, 'Clearing QA also clears its throw reference');
for (const [name, layout] of Object.entries(R.SCENES)) {
    f.get('tt-scene').value = name; f.restart(); f.shell.start();
    assert.deepEqual(f.get('tt-qa-item').children.map(n => n.value), layout.items, 'QA only lists the applied scene’s objects');
    assert.ok(layout.items.includes(f.get('tt-qa-item').value));
}
// Going online from a practice field: the match has its own clock from zero, so nothing seen in practice may replay in it.
let onlineGame = null;
const onlineApi = { game: () => onlineGame, isOpen: () => false, inRoom: () => !!onlineGame, canControl: () => true, seat: () => 0 };
const duel = fixture(false, { scene: 'office', version: 4 }, 0, onlineApi);
duel.get('tt-mode').value = 'practice'; duel.restart(); duel.shell.start();
duel.pointer('pointerdown'); duel.tick(.4); duel.pointer('pointerup');
let landedAt = null;
for (let i = 0; i < 300 && landedAt == null; i++) { duel.tick(1 / 60); if (duel.model().effects.length) landedAt = duel.model().time; }
assert.ok(landedAt > 0, 'The practice landing raises an effect');
const originAt = duel.wallMs();
onlineGame = { matchId: 'm1', seq: 0, status: 'aim', match: R.createMatch({ mode: 'online', scene: 'office' }, 7), seats: ['a', 'b'], names: ['A', 'B'],
    originAt, turnStartedAt: originAt, last: [null, null], world: { tick: 0, debris: [], cleaning: R.createCleaning() } };
onlineApi.callbacks.onChange({ game: onlineGame });
let replayed = 0;
for (let i = 0; i < Math.ceil((landedAt + .5) * 60); i++) { duel.tick(1 / 60); replayed += duel.model().effects.length; }
assert.ok(duel.model().time > landedAt && duel.model().time < landedAt + 1, 'The online clock has passed the practice landing time');
assert.equal(replayed, 0, 'An online match never replays effects left over from the field before it');
const cpu = fixture();
cpu.get('tt-mode').value = 'cpu'; cpu.get('tt-difficulty').value = 'normal'; cpu.get('tt-scene').value = 'construction'; cpu.restart(); cpu.shell.start();
assert.equal(cpu.model().scene.width, 1440); assert.equal(cpu.model().players, 2);
cpu.tick(12.6);
assert.equal(cpu.model().active, 1, 'CPU starts planning after the human timeout');
assert.equal(cpu.model().ball, null, 'The field keeps updating while CPU planning is pending');
// Unified flight (launch speed 1.2) lengthens construction flights slightly, and a basket holds its result up to
// 1.25 s for the celebration (fx.holdSeconds): allow 12 s for both CPU throws.
cpu.tick(12);
assert.equal(cpu.get('tt-round').textContent, '2 / 5', 'A construction CPU completes its throw after the human timeout');
assert.equal(cpu.model().active, 0);
const cancelledCpu = fixture();
cancelledCpu.get('tt-mode').value = 'cpu'; cancelledCpu.get('tt-difficulty').value = 'normal'; cancelledCpu.restart(); cancelledCpu.shell.start(); cancelledCpu.tick(12.6);
assert.equal(cancelledCpu.model().active, 1);
cancelledCpu.get('tt-mode').value = 'practice'; cancelledCpu.restart(); cancelledCpu.shell.start(); cancelledCpu.tick(2);
assert.equal(cancelledCpu.model().active, 0); assert.equal(cancelledCpu.model().ball, null, 'New game cancels pending CPU work without a late throw');
const relaxed = fixture(false, { mode: 'cpu', scene: 'office', difficulty: 'easy' });
relaxed.shell.start(); relaxed.tick(20);
assert.equal(relaxed.model().active, 0, 'Against the easy CPU the player is never timed out');
assert.equal(relaxed.get('tt-clock').textContent, '', 'No countdown is shown against the easy CPU');
// The opening camera sweep holds the turn clock (and the CPU) until it ends; any key skips it.
const swept = fixture(false, { mode: 'cpu', scene: 'office', difficulty: 'normal', version: 4 }, 2);
swept.get('tt-difficulty').value = 'normal'; swept.restart(); swept.shell.start(); swept.tick(1.5);
assert.ok(swept.get('tt-clock').textContent.includes('12'), 'The turn clock waits for the opening sweep: ' + swept.get('tt-clock').textContent);
swept.tick(2.5);
assert.ok(swept.get('tt-clock').textContent.includes('11'), 'The turn clock runs once the sweep ends: ' + swept.get('tt-clock').textContent);
const skipped = fixture(false, { mode: 'cpu', scene: 'office', difficulty: 'normal', version: 4 }, 2);
skipped.get('tt-difficulty').value = 'normal'; skipped.restart(); skipped.shell.start(); skipped.tick(.2); skipped.key('keydown', 'ArrowUp'); skipped.key('keyup', 'ArrowUp'); skipped.tick(1.2);
assert.ok(skipped.get('tt-clock').textContent.includes('11'), 'A key press skips the sweep and starts the clock: ' + skipped.get('tt-clock').textContent);
// The truck map through the real controller: one truck drives through the match; a knock-out is seen out before the
// next player's turn; pausing freezes it in the air; a restart puts it back at the start.
{
    const chase = fixture(); chase.get('tt-mode').value = 'local'; chase.get('tt-scene').value = 'truck'; chase.restart(); chase.shell.start(); chase.tick(.1);
    const truckX = () => R.truckAt(chase.model().scene, chase.model().time), power = 96;
    // Throws at the first comfortable moment for these inputs to earn the wanted grade.
    function throwFor(grade, angle, wanted) {
        chase.get('tt-angle').value = angle; chase.get('tt-angle').fire('input');
        const steps = Math.round(wanted / 100 * R.WORLD.chargeSeconds * 60), now = chase.model().time;
        const earns = (wait, held) => R.simulate(chase.model().scene, angle, R.chargePower(held / 60), now + (wait + steps) / 60).result.grade === grade;
        // The middle of a window: a tenth of a second early or late, or one step more charge, still earns it.
        for (let wait = 8; wait < 500; wait += 2) if ([-6, 0, 6].every(off => earns(wait + off, steps) && earns(wait + off, steps + 1))) {
            chase.tick(wait / 60); chase.pointer('pointerdown'); chase.tick(steps / 60); chase.pointer('pointerup'); chase.tick(1 / 60); assert.ok(chase.model().ball, 'The throw left the hand'); return;
        }
        assert.fail('No moment for grade ' + grade);
    }
    assert.equal(chase.get('tt-debris').hidden, true, 'Nothing stays on this field, so there is no litter count');
    const start = JSON.stringify(chase.model().scene.truck); throwFor(3, 15, power);
    for (let i = 0; i < 400 && chase.model().ball; i++) chase.tick(1 / 60);
    const paid = chase.model().result.points; assert.ok([30, 50, 70].includes(paid), 'A knock-out, with or without a load: ' + paid); assert.equal(chase.get('tt-score-a').textContent, paid); assert.match(chase.get('tt-status').textContent, /SMASHED/);
    chase.tick(.25); assert.ok(truckX().air > 0, 'The truck is in the air'); assert.equal(chase.model().active, 0, 'and it is still the same turn');
    const frozen = truckX().x; chase.shell.pause(); chase.tick(3); assert.equal(truckX().x, frozen, 'Pausing holds the truck in the air'); chase.shell.resume();
    chase.tick(1.4); assert.equal(truckX().air, 0); assert.equal(chase.model().active, 0, 'The next player waits until it has been caught up'); assert.equal(chase.get('tt-score-a').textContent, paid, 'It scored once');
    chase.tick(1.2); assert.equal(chase.model().active, 1); assert.equal(chase.get('tt-ready').hidden, false, 'Two players still hand the device over'); chase.get('tt-ready').fire('click');
    throwFor(1, 45, 42); for (let i = 0; i < 400 && chase.model().ball; i++) chase.tick(1 / 60);
    assert.equal(chase.model().result.points, 10, 'The truck is chaseable again right after a knock-out'); chase.tick(3);
    chase.restart(); chase.shell.start(); chase.tick(1 / 60); assert.equal(JSON.stringify(chase.model().scene.truck), start, 'A new game starts with the truck where it always starts');
    assert.equal(chase.get('tt-power-meter').classList.contains('has-zones'), true); chase.get('tt-scene').value = 'park'; chase.restart(); chase.shell.start(); chase.tick(.1);
    assert.equal(chase.get('tt-power-meter').classList.contains('has-zones'), false, 'Other maps keep the plain power bar'); assert.equal(chase.get('tt-debris').hidden, false); assert.equal(chase.model().scene.truck, undefined);
}
// A CPU match on the truck map runs to its end by itself, whoever wins.
{
    const chase = fixture(false, null); chase.get('tt-mode').value = 'cpu'; chase.get('tt-scene').value = 'truck'; chase.get('tt-difficulty').value = 'hard'; chase.restart(); chase.shell.start();
    for (let i = 0; i < 300 && chase.shell.state === 'playing'; i++) chase.tick(1);
    assert.equal(chase.shell.state, 'over'); assert.ok(Number(chase.get('tt-score-b').textContent) >= 30, 'The hard CPU scored: ' + chase.get('tt-score-b').textContent); assert.equal(chase.result().meta.scene, 'truck');
}
console.log('PASS: controller clock continuity, collection lifecycle, separate penalty/basket feedback, construction CPU turn, handoff/pause/cancel, one fixed throwing order, per-player wind and flight references, aiming while charging and numeric QA.');
