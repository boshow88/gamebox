/* The arcade game loop (js/arcade.js, loop.create) under a hand-driven
   requestAnimationFrame: stopping from inside update() leaves nothing scheduled, and
   however a game stops and restarts there is only ever one frame chain. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup(options) {
    let clock = 0, next = 0;
    const queue = new Map();
    const document = { readyState: 'loading', addEventListener() {}, documentElement: {} };
    const window = { document, addEventListener() {} };
    const context = vm.createContext({
        window, document, console, navigator: { languages: ['en'], language: 'en' }, performance: { now: () => clock },
        localStorage: { getItem: () => null, setItem() {} },
        requestAnimationFrame(fn) { queue.set(++next, fn); return next; },
        cancelAnimationFrame(id) { queue.delete(id); },
    });
    for (const file of ['shell-core.js', 'arcade.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', file), 'utf8'), context);
    const calls = { updates: 0, renders: 0 };
    const loop = window.ArcadeCommon.loop.create(Object.assign({}, options, {
        update: () => { calls.updates++; if (calls.onUpdate) calls.onUpdate(loop); },
        render: () => { calls.renders++; },
    }));
    // One display refresh: run what was scheduled before it, like a browser does.
    function frame(ms = 1000 / 60) {
        clock += ms;
        const due = [...queue]; queue.clear();
        due.forEach(([, fn]) => fn(clock));
        return due.length;
    }
    return { loop, calls, frame, scheduled: () => queue.size };
}

// Plain running, stopping and restarting.
{
    const { loop, calls, frame, scheduled } = setup();
    loop.start(); loop.start();
    for (let i = 0; i < 60; i++) assert.equal(frame(), 1);
    assert.ok(calls.updates >= 59 && calls.updates <= 60); assert.equal(calls.renders, 60);
    loop.stop(); assert.equal(scheduled(), 0); assert.equal(loop.isRunning(), false);
    loop.start(); assert.equal(scheduled(), 1);
}
// A run that ends inside update() (gameOver), then restarts before the next refresh.
{
    const { loop, calls, frame, scheduled } = setup();
    loop.start(); calls.onUpdate = l => { calls.onUpdate = null; l.stop(); };
    frame(20);
    assert.equal(calls.onUpdate, null, 'The run ended inside update()');
    assert.equal(calls.renders, 1, 'The final state is still painted');
    assert.equal(scheduled(), 0, 'A stopped loop schedules nothing');
    loop.start();
    for (let i = 0; i < 5; i++) assert.equal(frame(), 1, 'One frame chain after restarting');
    loop.stop(); assert.equal(scheduled(), 0);
}
// Stopped and restarted within the same update().
{
    const { loop, calls, frame, scheduled } = setup({ steadyStep: true });
    loop.start(); calls.onUpdate = l => { calls.onUpdate = null; l.stop(); l.start(); };
    frame(20);
    assert.equal(calls.onUpdate, null);
    for (let i = 0; i < 5; i++) assert.equal(frame(), 1, 'One frame chain after an immediate restart');
    loop.stop(); assert.equal(scheduled(), 0);
}
console.log('PASS: the arcade loop keeps one frame chain across stops and restarts inside update().');
