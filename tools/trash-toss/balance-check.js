/* Bin balance: how precise a release each bin needs, measured with the real physics.
 * node tools/trash-toss/balance-check.js [--output=docs/trash-toss/balance-results.json] [--scene=arena]
 *
 * For every scene, every native item and a fixed set of weathers, scan angle 15–80 (step 2)
 * and power 0–100 (step 0.25) with actors removed. Per bin and condition, the "window" is the
 * widest run of consecutive scoring powers at the best angle, in power units (1 unit = 13 ms of
 * the 1.3 s charge sweep). A bin's difficulty is its mean window over all conditions (0 when out
 * of reach). Checks: within a scene, points never fall as the mean window narrows, and every bin
 * gives at least MIN_ITEMS native items a calm window of MIN_WINDOW or more, so even the top bin is
 * a skill shot for the right object rather than a few-millisecond lottery.
 */
'use strict';
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const path = require('node:path');
const R = require('../../js/games/trash-toss/rules.js');
const POWER_STEP = .25, ANGLE_STEP = 2, MIN_WINDOW = 3, MIN_ITEMS = 2;
const CONDITIONS = {
    indoor: [['calm', 1], ['calm', -1], ['breeze', 1], ['breeze', -1]],
    outdoor: [['calm', 1], ['strong', 1], ['strong', -1], ['rain', 1], ['storm', -1]],
};
function conditions(scene) { return CONDITIONS[R.SCENES[scene].outdoor ? 'outdoor' : 'indoor']; }
function environment(scene, item, weather, sign) {
    const base = R.scenario({ scene, mode: 'practice', item }, 1, 1);
    const wind = Math.round(sign * R.WEATHER[weather].wind * R.SCENES[scene].windScale * .875);
    return Object.assign(base, { item, grams: R.ITEMS[item].grams, weather, wind, rain: R.WEATHER[weather].rain, qa: true, cleaning: R.createCleaning() });
}
// Widest scoring power run per bin, at the best angle, for one item and weather.
function windows(scene, item, weather, sign) {
    const env = environment(scene, item, weather, sign), best = {};
    for (let angle = 15; angle <= 80; angle += ANGLE_STEP) {
        const run = {};
        for (let power = 0; power <= 100; power += POWER_STEP) {
            const shot = R.simulate(env, angle, power, 0, []);
            const bin = shot.result.kind === 'basket' ? shot.result.bin : null;
            for (const id of Object.keys(run)) if (id !== bin) run[id] = 0;
            if (bin) {
                run[bin] = (run[bin] || 0) + POWER_STEP;
                if (!best[bin] || run[bin] > best[bin].window) best[bin] = { window: run[bin], angle };
            }
        }
    }
    return best;
}
if (!isMainThread) {
    const { scene, item, weather, sign } = workerData;
    parentPort.postMessage(windows(scene, item, weather, sign));
    return;
}
(async () => {
    const outputArg = process.argv.find(arg => arg.startsWith('--output='));
    const only = (process.argv.find(arg => arg.startsWith('--scene=')) || '').slice(8);
    const scenes = Object.keys(R.SCENES).filter(id => !only || id === only);
    const jobs = [];
    for (const scene of scenes) for (const item of R.SCENES[scene].items) for (const [weather, sign] of conditions(scene)) jobs.push({ scene, item, weather, sign });
    const results = new Array(jobs.length), threads = Math.max(1, require('node:os').availableParallelism() - 1);
    let next = 0, done = 0;
    await Promise.all(Array.from({ length: threads }, async () => {
        while (next < jobs.length) {
            const index = next++;
            results[index] = await new Promise((resolve, reject) => {
                const worker = new Worker(__filename, { workerData: jobs[index] });
                worker.once('message', resolve); worker.once('error', reject);
            });
            if (++done % 20 === 0) process.stderr.write(done + '/' + jobs.length + '\r');
        }
    }));
    const report = {}, failures = [];
    for (const scene of scenes) {
        const rows = R.SCENES[scene].bins.map(bin => {
            const own = jobs.map((job, i) => [job, results[i]]).filter(([job]) => job.scene === scene);
            const values = own.map(([, result]) => result[bin.id] ? result[bin.id].window : 0);
            const calmByItem = {};
            for (const [job, result] of own) if (job.weather === 'calm') calmByItem[job.item] = Math.max(calmByItem[job.item] || 0, result[bin.id] ? result[bin.id].window : 0);
            const calm = Object.values(calmByItem).sort((a, b) => b - a);
            return { id: bin.id, points: bin.points, meanWindow: +(values.reduce((a, b) => a + b, 0) / values.length).toFixed(3),
                reach: +(values.filter(v => v > 0).length / values.length).toFixed(3), bestCalmWindow: calm[0], calmWindowForMinItems: calm[MIN_ITEMS - 1] };
        }).sort((a, b) => b.meanWindow - a.meanWindow);
        report[scene] = rows;
        console.log('\n== ' + scene);
        console.log('bin          points  meanWindow  reach  bestCalm  ' + MIN_ITEMS + 'ndCalm');
        for (const row of rows) console.log(row.id.padEnd(12), String(row.points).padStart(6), row.meanWindow.toFixed(2).padStart(11), (row.reach * 100).toFixed(0).padStart(5) + '%', row.bestCalmWindow.toFixed(2).padStart(9), row.calmWindowForMinItems.toFixed(2).padStart(8));
        for (let i = 1; i < rows.length; i++) if (rows[i].points < rows[i - 1].points) failures.push(scene + ': ' + rows[i].id + ' (' + rows[i].points + ') is harder than ' + rows[i - 1].id + ' (' + rows[i - 1].points + ') but scores less');
        for (const row of rows) if (row.calmWindowForMinItems < MIN_WINDOW) failures.push(scene + ': ' + row.id + ' gives only ' + row.calmWindowForMinItems + ' power units to its #' + MIN_ITEMS + ' item in calm weather (< ' + MIN_WINDOW + ')');
    }
    if (outputArg) require('node:fs').writeFileSync(path.resolve(outputArg.slice(9)), JSON.stringify({ powerStep: POWER_STEP, angleStep: ANGLE_STEP, minWindow: MIN_WINDOW, minItems: MIN_ITEMS, conditions: CONDITIONS, scenes: report }, null, 2) + '\n');
    if (failures.length) { console.log('\nFAIL:\n' + failures.join('\n')); process.exitCode = 1; }
    else console.log('\nPASS: points rise with difficulty in every scene and every bin gives ' + MIN_ITEMS + '+ items a calm window of at least ' + MIN_WINDOW + ' power units.');
})();
