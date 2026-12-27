/* Wind shift: how much power a player must add or remove, compared with calm air, to land the
 * same bin under each scene's strongest ordinary wind. Unified flight means calm air needs the same
 * power for every object, so this shift is the only thing a player has to judge per throw.
 * node tools/trash-toss/wind-shift-check.js [--scene=park]
 *
 * For every scene, every bin and every wind class (one native object per class), find the angle
 * with the widest calm scoring window, then the scoring window's centre under headwind and
 * tailwind at that angle. Power units: 1 unit = 13 ms of the 1.3 s charge sweep.
 * Checks:
 * - calm air: every object of the scene flies the identical arc (size alone decides what it fits into);
 * - heavy objects barely move (at most HEAVY_MAX units) and classes rank heavy < normal < light;
 * - wherever a class can still score, its shift stays within CLASS_MAX for that class.
 * "unreachable" (the bin cannot be scored at that angle in that wind) is reported, not failed:
 * reachability is balance-check's job.
 */
'use strict';
const assert = require('node:assert');
const R = require('../../js/games/trash-toss/rules.js');
const STEP = .25, ANGLES = Array.from({ length: 12 }, (_, i) => 20 + i * 5);
// Objects of different sizes can glance different shelves, so a class may out-drift the next one by
// up to RANK_SLACK power units (noise where every shift is under ~2) without failing the ranking.
const HEAVY_MAX = 4, CLASS_MAX = { heavy: HEAVY_MAX, normal: 12, light: 25 }, RANK_SLACK = 1;
const only = (process.argv.find(arg => arg.startsWith('--scene=')) || '').slice(8);
function environment(scene, item, wind) {
    return Object.assign(R.scenario({ scene, mode: 'practice', item }, 1, 1),
        { item, grams: R.ITEMS[item].grams, wind, rain: 0, qa: true, event: null, cleaning: R.createCleaning() });
}
// Widest run of scoring powers for one bin at one angle: { lo, hi } or null.
function window(env, angle, bin) {
    let best = null, run = null;
    const close = () => { if (run && (!best || run.hi - run.lo > best.hi - best.lo)) best = run; run = null; };
    for (let power = 0; power <= 100; power += STEP) {
        const result = R.simulate(env, angle, power, 0, []).result;
        if (result.kind === 'basket' && result.bin === bin) run = run ? { lo: run.lo, hi: power } : { lo: power, hi: power };
        else close();
    }
    close();
    return best;
}
const centre = w => (w.lo + w.hi) / 2;
const failures = [];
// The truck map is left out: its hopper moves, so there is no fixed target to compare (see truck-check.js).
for (const scene of Object.keys(R.SCENES).filter(id => !R.SCENES[id].truck && (!only || id === only))) {
    const layout = R.SCENES[scene];
    const strongest = Math.round((layout.outdoor ? R.WEATHER.strong.wind : R.WEATHER.breeze.wind) * layout.windScale);
    const sample = {};
    for (const item of layout.items) sample[R.ITEMS[item].wind] ||= item;
    // Calm air: every native object follows the same free-flight arc for the same inputs.
    for (const angle of [20, 45, 75]) for (const power of [30, 70, 100]) {
        const arc = item => R.traceFlight(environment(scene, item, 0), angle, power).points.slice(0, 40);
        const reference = JSON.stringify(arc(layout.items[0]));
        for (const item of layout.items) if (JSON.stringify(arc(item)) !== reference) failures.push(`${scene}: ${item} flies a different calm arc at ${angle}°/${power}`);
    }
    console.log(`\n== ${scene}: strongest ordinary wind ±${strongest} · ${Object.entries(sample).map(([c, i]) => c + '=' + i).join(' ')}`);
    for (const bin of layout.bins) {
        let angle = null, calm = null;
        for (const a of ANGLES) {
            const w = window(environment(scene, sample.light, 0), a, bin.id);
            if (w && (!calm || w.hi - w.lo > calm.hi - calm.lo)) { calm = w; angle = a; }
        }
        if (!calm) { failures.push(`${scene}/${bin.id}: unreachable in calm air`); continue; }
        const cells = [], worst = {};
        for (const windClass of ['heavy', 'normal', 'light']) {
            const item = sample[windClass];
            if (!item) { cells.push(`${windClass} —`); continue; }
            const shifts = [-1, 1].map(sign => { const w = window(environment(scene, item, sign * strongest), angle, bin.id); return w ? centre(w) - centre(calm) : null; });
            const reached = shifts.filter(v => v !== null).map(Math.abs);
            worst[windClass] = reached.length ? Math.max(...reached) : null;
            if (worst[windClass] !== null && worst[windClass] > CLASS_MAX[windClass]) failures.push(`${scene}/${bin.id}: ${windClass} shift ${worst[windClass].toFixed(1)} > ${CLASS_MAX[windClass]}`);
            cells.push(`${windClass} ${shifts.map(v => v === null ? 'unreachable' : (v >= 0 ? '+' : '') + v.toFixed(1)).join(' / ')}`);
        }
        if (worst.heavy != null && worst.normal != null && worst.heavy > worst.normal + RANK_SLACK) failures.push(`${scene}/${bin.id}: heavy drifts more than normal`);
        if (worst.normal != null && worst.light != null && worst.normal > worst.light + RANK_SLACK) failures.push(`${scene}/${bin.id}: normal drifts more than light`);
        console.log(`  ${String(bin.points).padStart(2)}pt ${bin.id.padEnd(12)} @${angle}° calm ${centre(calm).toFixed(1).padStart(5)} (window ${(calm.hi - calm.lo + STEP).toFixed(2)}) | headwind / tailwind: ${cells.join(' · ')}`);
    }
}
assert.deepEqual(failures, [], failures.join('\n'));
console.log('\nPASS: identical calm flights, heavy objects within ' + HEAVY_MAX + ' power, wind classes ranked heavy < normal < light within their caps.');
