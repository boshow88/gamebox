/* The clock of the puzzle games (js/puzzle.js): right to the second, and at work only when the
   second turns. It once rewrote the same text at every screen refresh, 60 layouts a second. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/puzzle.js'), 'utf8');
const from = source.indexOf('function createTimer('), body = source.slice(from, source.indexOf('\n    }\n', from) + 6);

let now = 5_000_123, serial = 0, frames = 0;
const due = new Map(), listeners = [], writes = [];
const document = { hidden: false, addEventListener: (type, run) => { assert.equal(type, 'visibilitychange'); listeners.push(run); } };
const display = { set textContent(text) { writes.push(text); } };
const createTimer = vm.runInNewContext('(' + body + ')', {
    document, Date: { now: () => now }, Math, String,
    setTimeout: (run, ms) => { due.set(++serial, { run, at: now + ms }); return serial; }, clearTimeout: id => due.delete(id),
    requestAnimationFrame: () => { frames++; }, cancelAnimationFrame() {},
});
// Lets time pass; every wake-up comes `late` ms after it was asked for, as browsers do.
function pass(ms, late = 0) {
    const end = now + ms;
    for (;;) {
        const [id, next] = [...due].sort((a, b) => a[1].at - b[1].at)[0] || [];
        if (!next || next.at + late > end) break;
        now = next.at + late; due.delete(id); next.run();
    }
    now = end;
}
const shown = () => writes.at(-1), show = hidden => { document.hidden = hidden; listeners.forEach(run => run()); };

const timer = createTimer(display);
timer.start(); assert.equal(shown(), '00:00');
pass(999); assert.equal(shown(), '00:00'); pass(1); assert.equal(shown(), '00:01', 'The second turns on time');
writes.length = 0; pass(60_000, 7);
assert.ok(writes.length <= 61, 'One change a second, not ' + writes.length / 60); assert.equal(new Set(writes).size, writes.length, 'Never the same text twice');
assert.equal(frames, 0, 'Not tied to the screen refresh'); assert.ok(due.size <= 1);

show(true); writes.length = 0; pass(30_000); assert.deepEqual([writes.length, due.size], [0, 0], 'Nothing runs in the background');
show(false); assert.equal(shown(), '01:31', 'Back in front, the right time at once');

const at = timer.stop(); assert.equal(at, 91_000); pass(5000); show(true); show(false); assert.equal(shown(), '01:31', 'Stopped stays stopped');
timer.resume(); pass(1000); assert.deepEqual([shown(), timer.elapsed()], ['01:32', 92_000], 'Goes on from where it stopped');
timer.reset(); pass(3000); assert.deepEqual([shown(), timer.elapsed(), due.size], ['00:00', 0, 0]);
console.log('PASS: puzzle clock right to the second, one wake-up a second, none in the background');
