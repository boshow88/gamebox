/* Feedback (fx.js) on real flights: what each kind of throw sounds and looks like, and no false alarms.
 * node tools/trash-toss/fx-check.js
 *
 * Throws are flown with the real rules at 60 Hz exactly as the game does, feeding fx.observe every frame and
 * the result once (like game.js finish()). Checks: basket tiers (top bin: arpeggio, 40 confetti, flash, shake,
 * longest hold; lowest bin: pling, no flash), heavy vs light ground landings, rim contacts (spark, wobble,
 * clang on metal bins), a near miss, one celebration per throw, and no impacts in mid-air during hurricane
 * tailwinds or tornado flings.
 */
'use strict';
const assert = require('node:assert/strict');
const R = require('../../js/games/trash-toss/rules.js');
const FX = require('../../js/games/trash-toss/fx.js')(R);
const { findCleanThrows } = require('./helpers/physics.js');
function recorder() {
    const calls = [];
    return { calls, tone: (f, d, o) => calls.push({ type: 'tone', f, d, o }), noise: (d, o) => calls.push({ type: 'noise', d, o }) };
}
global.setTimeout = fn => fn();   // arpeggios play at once here
function fly(scene, angle, power, options = {}) {
    const audio = recorder(), fx = FX.create(audio), ball = R.launch(scene, angle, power, 0);
    let time = 0, airborneImpacts = 0;
    const effectsBefore = () => fx.effects(time).length;
    while (!ball.result && time < 8) {
        R.advance(scene, ball, 1 / 60); time += 1 / 60;
        const before = effectsBefore(), soundsBefore = audio.calls.length;
        fx.observe(scene, ball, null, time, 'k1');
        if (options.watchAir && ball.y > ball.radius + 30 && audio.calls.length > soundsBefore && !scene.bins.some(b => Math.abs(ball.x - b.x) < b.width / 2 + 40)) airborneImpacts++;
        void before;
    }
    const position = { x: ball.x, y: ball.y };
    fx.observe(scene, null, ball.result, time, 'k1', { nearMiss: 'NEAR' }, position);
    const after = fx.effects(time).slice();
    fx.observe(scene, null, ball.result, time + .1, 'k1', { nearMiss: 'NEAR' }, position);
    return { fx, audio, ball, effects: after, again: fx.effects(time + .1).filter(e => e.kind === 'pop').length, airborneImpacts };
}
const base = id => ({ ...R.scenario({ scene: id }, 1, 42), qa: true, wind: 0, rain: 0, event: null, cleaning: R.createCleaning() });
const kinds = list => list.map(effect => effect.kind);
// Basket tiers.
for (const id of ['office', 'construction', 'arena', 'living']) {
    const scene = base(id), item = R.SCENES[id].items.find(key => R.ITEMS[key].wind === 'normal');
    Object.assign(scene, { item, grams: R.ITEMS[item].grams });
    const ranked = scene.bins.slice().sort((a, b) => a.points - b.points), top = ranked[ranked.length - 1], low = ranked[0];
    const shots = findCleanThrows(scene, { targets: [top.id, low.id] });
    for (const [bin, level] of [[top, 3], [low, 1]]) {
        const shot = shots[bin.id];
        assert.ok(shot, id + ': a clean ' + bin.id + ' basket exists');
        const run = fly(scene, shot.angle, shot.power);
        assert.equal(run.ball.result.kind, 'basket'); assert.equal(run.ball.result.bin, bin.id);
        const pop = run.effects.find(e => e.kind === 'pop');
        assert.equal(pop.tier, level, id + '/' + bin.id + ' celebrates as tier ' + level);
        assert.equal(pop.text, '+' + bin.points);
        const confetti = run.effects.find(e => e.kind === 'confetti');
        assert.equal(confetti.count, level === 3 ? 40 : 8);
        assert.equal(kinds(run.effects).includes('flash'), level === 3, 'only the top bin flashes');
        assert.equal(run.fx.holdSeconds(), level === 3 ? 1.25 : .65);
        const notes = run.audio.calls.filter(c => c.type === 'tone' && c.o && c.o.type === 'triangle' && c.f >= 500);
        assert.ok(notes.length >= (level === 3 ? 5 : 2), id + ' tier ' + level + ' plays its arpeggio');
        assert.equal(run.again, 1, 'a throw celebrates once, however often its result is observed');
    }
}
// Ground landings: heavy thuds with dust and shake; light puffs with a little dust and no thud.
{
    const scene = base('construction');
    const land = item => {
        const s = { ...scene, bins: [], item, grams: R.ITEMS[item].grams };
        return fly(s, 45, 40);
    };
    const heavy = land('brick'), light = land('notice');
    assert.ok(heavy.audio.calls.some(c => c.type === 'tone' && c.f === 105), 'heavy landing thuds');
    assert.ok(heavy.effects.some(e => e.kind === 'dust' && e.size > 1.2), 'heavy landing raises a big dust puff');
    assert.ok(heavy.effects.some(e => e.kind === 'shake'), 'a hard heavy landing shakes the view');
    assert.ok(!light.audio.calls.some(c => c.type === 'tone' && c.f === 105), 'light landing does not thud');
    assert.ok(light.audio.calls.some(c => c.type === 'noise'), 'light landing is a soft puff');
    assert.ok(light.effects.filter(e => e.kind === 'dust').every(e => e.size < 1), 'light landing raises only a little dust');
    assert.ok(!light.effects.some(e => e.kind === 'shake'));
}
// Rim contacts: spark and wobble; metal bins clang (high square tone), others tock.
let rimFound = { metal: false, plain: false }, nearFound = false;
for (const id of ['arena', 'office']) {
    const scene = { ...base(id), item: R.SCENES[id].items[0], grams: R.ITEMS[R.SCENES[id].items[0]].grams };
    for (let angle = 20; angle <= 75 && !(rimFound[id === 'arena' ? 'metal' : 'plain'] && nearFound); angle += 1) for (let power = 30; power <= 100; power += 1) {
        const run = fly(scene, angle, power);
        if (!run.effects.some(e => e.kind === 'spark')) continue;
        assert.ok(run.effects.some(e => e.kind === 'wobble'), 'a rim contact wobbles its bin');
        const clang = run.audio.calls.some(c => c.type === 'tone' && c.f === 1250 && c.o.type === 'square');
        assert.equal(clang, id === 'arena', id + ': metal bins clang, others do not');
        rimFound[id === 'arena' ? 'metal' : 'plain'] = true;
        if (run.ball.result.kind === 'miss' && run.ball.result.rim) {
            const pop = run.effects.find(e => e.kind === 'pop');
            assert.ok(pop && pop.text === 'NEAR' && pop.tier === 0, 'a rim-out miss is a near miss');
            assert.equal(run.fx.holdSeconds(), .75);
            nearFound = true;
        }
        break;
    }
}
assert.ok(rimFound.metal && rimFound.plain, 'rim contacts found on metal and plain bins');
assert.ok(nearFound, 'a rim-out near miss found');
// No false impacts: hurricane tailwinds accelerate hard but smoothly; tornado flings jump the position.
for (const id of ['park', 'office']) {
    const scene = { ...base(id), item: R.SCENES[id].items[0], grams: R.ITEMS[R.SCENES[id].items[0]].grams, event: 'hurricane', wind: R.EVENTS.hurricaneWind };
    for (const [angle, power] of [[30, 20], [50, 60], [70, 100]]) assert.equal(fly(scene, angle, power, { watchAir: true }).airborneImpacts, 0, id + ' hurricane flight has no mid-air impact');
}
{
    const scene = { ...base('park'), item: 'can', grams: R.ITEMS.can.grams, event: 'tornado', qaEvent: true, qa: true };
    let flung = 0;
    for (let power = 20; power <= 100; power += 4) {
        const run = fly(scene, 45, power, { watchAir: true });
        if (run.ball.flung) { flung++; assert.equal(run.airborneImpacts, 0, 'a tornado fling is not an impact'); }
    }
    assert.ok(flung > 0, 'some tornado flings were exercised');
}
// Hits: whoever was struck reacts (a carried prop counts as its carrier) with their own voice; birds shed feathers.
for (const [id, struck, owner, voice] of [['office', 'files', 'boss', 330], ['office', 'boss', 'boss', 330], ['living', 'mother', 'mother', 330],
    ['living', 'baby', 'baby', 620], ['living', 'parrot', 'parrot', 1500], ['park', 'bird', 'bird', 1500], ['park', 'cart', 'walker', 200],
    ['park', 'umbrella', 'walker', 200], ['construction', 'planks', 'worker', 200], ['construction', 'wheelbarrow', 'worker-far', 200], ['arena', 'cleaner', 'cleaner', 200]]) {
    const scene = { ...R.scenario({ scene: id }, 1, 42), item: R.SCENES[id].items[0] };
    const audio = recorder(), fx = FX.create(audio), ball = { x: 300, y: 120, radius: 10, item: scene.item, hits: [] };
    fx.observe(scene, ball, null, 1, 'h');
    ball.hits.push(struck); ball.x += 5;
    fx.observe(scene, ball, null, 1 + 1 / 60, 'h');
    const reactions = fx.reactions(1.2);
    assert.deepEqual(Object.keys(reactions), [owner], id + ': hitting ' + struck + ' makes ' + owner + ' react');
    assert.ok(audio.calls.some(c => c.type === 'tone' && c.f === voice), owner + ' has its own voice');
    assert.equal(fx.effects(1.2).some(e => e.kind === 'feathers'), owner === 'bird' || owner === 'parrot', 'only birds shed feathers');
    if (owner === 'bird') assert.ok(fx.effects(.9).length === 0 && fx.effects(1.2).some(e => e.kind === 'feathers'), 'asking for an earlier time does not lose effects that have not started');
    fx.observe(scene, ball, null, 1.3, 'h');
    assert.equal(audio.calls.filter(c => c.f === voice).length, 1, 'one hit, one reaction');
    assert.deepEqual(fx.reactions(3), {}, 'reactions end');
}
// A busy page (online, a slow phone) can be shown the last moment of a flight twice. Browsers throw on a sound of zero
// volume, and it has to sound like the same landing as on a page that kept up.
for (const id of Object.keys(R.SCENES)) {
    const land = repeat => {
        const audio = recorder(), fx = FX.create(audio), scene = { ...base(id), item: 'peel' }, ball = R.launch(scene, 20, 12, 0); let time = 0;
        if (id === 'truck') scene.truck = R.createTruck();
        while (!ball.result) { R.advance(scene, ball, 1 / 60); time += 1 / 60; fx.observe(scene, ball, null, time, 'k'); }
        for (let i = 0; i < repeat; i++) fx.observe(scene, ball, null, time + i / 60, 'k');
        fx.observe(scene, null, ball.result, time, 'k', { nearMiss: 'NEAR' }, { x: ball.x, y: ball.y }); return audio.calls.map(call => call.o.volume);
    };
    const once = land(0), twice = land(1); assert.ok(once.length && [...once, ...twice, ...land(2)].every(volume => volume > 0), id + ': no sound of zero volume: ' + twice); assert.deepEqual(twice, once, id + ': the same landing');
}
console.log('PASS: hit reactions (carriers react for their props; boss/mom snap, baby cries, birds squawk and shed feathers, others grunt).');
// A restart sets the world clock back to zero: the new match must be heard from its first landing.
{
    const audio = recorder(), fx = FX.create(audio), scene = base('office');
    const land = (startAt, key) => {
        audio.calls.length = 0;
        const ball = R.launch(scene, 45, 20, startAt);
        while (!ball.result) { R.advance(scene, ball, 1 / 60); fx.observe(scene, ball.result ? null : ball, ball.result, ball.time, key, null, ball.result ? { x: ball.x, y: ball.y } : null); }
        return audio.calls.length;
    };
    const first = land(100, 'L1'); fx.reset();
    assert.equal(land(1, 'L2'), first, 'after a restart the same landing sounds the same');
}
console.log('PASS: basket tiers (top: arpeggio, 40 confetti, flash, 1.25 s hold; lowest: pling, 8 confetti), one celebration per throw, heavy thud/dust/shake vs light puff, rim spark/wobble with metal clang, rim-out near miss, no false impacts in hurricanes or tornado flings.');
