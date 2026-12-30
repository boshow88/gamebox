/* GameBoxCore.guardDoubleTap (js/shell-core.js): a quick second tap in the same place is cancelled, so an
   iPhone does not zoom, and sends a click of its own; a swipe that ends there sends none.
     node tools/double-tap-check.js */
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

let now = 1000000, clicks = [], listeners = {};
const window = {
    addEventListener() {}, document: { readyState: 'loading', documentElement: { lang: 'en' }, addEventListener() {}, querySelectorAll: () => [], querySelector: () => null,
        elementFromPoint: (x, y) => ({ dispatchEvent: event => clicks.push([event.type, x, y]) }) },
    location: { protocol: 'file:', hostname: '', href: 'file:///x' }, navigator: {}, localStorage: { getItem: () => null, setItem() {} },
    MouseEvent: class { constructor(type) { this.type = type; } }, Date: class extends Date { static now() { return now; } }, setTimeout() {}, clearTimeout() {}, console,
};
window.window = window;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/shell-core.js'), 'utf8'), window);
window.GameBoxCore.guardDoubleTap({ addEventListener: (type, fn) => { listeners[type] = fn; } });

// One touch from a to b, `after` ms since the last one ended. True when the browser's own answer is cancelled.
function touch(after, a, b = a) {
    now += after; let cancelled = false;
    const event = ([clientX, clientY]) => ({ changedTouches: [{ clientX, clientY }], preventDefault() { cancelled = true; } });
    listeners.touchstart(event(a)); listeners.touchend(event(b));
    return cancelled;
}
assert.equal(touch(5000, [100, 100]), false); assert.equal(touch(200, [105, 98]), true);
assert.deepEqual(clicks, [['click', 105, 98]], 'the second tap still presses');
clicks = []; assert.equal(touch(400, [105, 98]), false, 'a slow second tap is an ordinary one');
assert.equal(touch(200, [200, 98]), false, 'so is a quick one somewhere else'); assert.deepEqual(clicks, []);
touch(5000, [100, 300], [100, 100]); assert.equal(touch(200, [100, 300], [100, 100]), true, 'two swipes that end in one place do not zoom');
assert.deepEqual(clicks, [], 'and press nothing');
console.log('PASS: a double tap presses twice without zooming; a swipe presses nothing');
