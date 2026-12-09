'use strict';

// Site statistics: dashboard model, browser write format, and their agreement
// with firestore.rules and the game pages. The rules themselves run in
// tools/analytics/rules-check.mjs against the Firestore emulator.
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { resolve } = require('node:path');
const model = require('../../js/site-stats-model.js');
const client = require('../../js/site-analytics.js');

const root = resolve(__dirname, '../..');
const rules = readFileSync(resolve(root, 'firestore.rules'), 'utf8');
const now = Date.parse('2026-12-09T06:30:00Z'); // 14:30 in Taipei

// Rules, dashboard and browser agree on pages, metrics, step limits and caps.
const rulePages = rules.match(/function statsPages\(\) \{\s*return \[([^\]]+)\]/)[1].match(/'([a-z_]+)'/g).map(item => item.slice(1, -1));
assert.deepEqual(rulePages, model.PAGES.map(model.statsKey));
assert.deepEqual(client.STEP_LIMITS, model.STEP_LIMITS);
for (const [metric, most] of Object.entries(model.STEP_LIMITS)) {
    assert.ok(rules.includes("grows(n, o, '" + metric + "', " + most + ')'), metric);
}
assert.ok(rules.includes('validStats(day) {') && rules.includes('nextWrite(' + model.STATS_CAP + ')'));
assert.ok(rules.includes('nextWrite(' + model.ERRORS_CAP + ')'));

// Every game page loads the counter once and names a known page.
const pages = readdirSync(resolve(root, 'games')).filter(name => name.endsWith('.html'));
for (const filename of pages) {
    const page = readFileSync(resolve(root, 'games', filename), 'utf8');
    if (!page.includes('page-transition.css')) continue;
    const id = filename.slice(0, -5);
    assert.equal((page.match(/js\/site-analytics\.js/g) || []).length, 1, filename);
    const named = page.match(/data-analytics-page="([^"]+)"/)?.[1];
    assert.ok(model.PAGES.includes(named), filename + ' names ' + named);
    if (id !== 'fuse' && id !== 'memory') assert.equal(named, id, filename);
}
assert.ok(readFileSync(resolve(root, 'index.html'), 'utf8').includes('data-analytics-page="home"'));

// Taipei days and resets.
assert.equal(model.taipeiDay(Date.parse('2026-12-09T15:59:59Z')), '2026-12-09');
assert.equal(model.taipeiDay(Date.parse('2026-12-09T16:00:00Z')), '2026-12-10');
assert.deepEqual(model.dayRange(3, now), ['2026-12-07', '2026-12-08', '2026-12-09']);
assert.equal(model.nextTaipeiMidnight(now), Date.parse('2026-12-09T16:00:00Z'));
assert.equal(model.nextPacificMidnight(now), Date.parse('2026-12-09T08:00:00Z')); // PST: 16:00 in Taipei
assert.equal(model.nextPacificMidnight(Date.parse('2026-07-01T06:30:00Z')), Date.parse('2026-07-01T07:00:00Z')); // PDT

// Summaries add cohorts, pages and days; the range and cohort filters apply.
const docs = {
    '2026-12-08': { writes: 8000, home: { guest: { v: 4, n: 3, w: 3 } }, queens: { guest: { v: 2, n: 1, w: 2, s: 3, c: 1, t: 120, k: 2 } } },
    '2026-12-09': {
        writes: 12,
        home: { signed: { v: 1, n: 1, w: 1 } },
        queens: { signed: { v: 1, w: 1, s: 1, c: 1, t: 60, k: 1 }, unknown: { v: 1 } },
        prime_zuma: { guest: { v: 5, n: 2, w: 4, s: 2, c: 2, t: 300, k: 2 } }
    },
    '2026-11-01': { writes: 1, home: { guest: { v: 100, n: 100 } } }
};
const all = model.summarize(docs, { days: 7, cohort: 'all', now });
assert.deepEqual(all.trend.map(day => day.visits), [0, 0, 0, 0, 0, 4, 3]);
assert.deepEqual(all.trend.map(day => day.capped), [false, false, false, false, false, true, false]);
assert.equal(all.homepageViews, 5);
const queens = all.games.find(game => game.id === 'queens');
assert.deepEqual([queens.views, queens.visits, queens.startedVisits, queens.starts, queens.seconds, queens.samples], [4, 3, 2, 4, 180, 3]);
assert.equal(all.games.find(game => game.id === 'prime-zuma').views, 5);
const signedIn = model.summarize(docs, { days: 7, cohort: 'signed-in', now });
assert.equal(signedIn.homepageViews, 1);
assert.equal(signedIn.games.find(game => game.id === 'queens').starts, 1);
assert.equal(model.summarize(docs, { days: 7, cohort: 'guest', now }).games.find(game => game.id === 'queens').views, 2);
assert.equal(model.summarize(docs, { days: 30, cohort: 'all', now }).homepageViews, 5);

// Quota levels and the projected time today's pace reaches the cap.
assert.equal(model.quotaLevel(5599, 8000), 'ok');
assert.equal(model.quotaLevel(5600, 8000), 'high');
assert.equal(model.quotaLevel(8000, 8000), 'full');
assert.equal(model.projectedFull(6000, 8000, now), Date.parse('2026-12-09T11:20:00Z')); // 6,000 by 14:30 → 8,000 at 19:20
assert.equal(model.projectedFull(4000, 8000, now), null); // Half by 14:30 never fills today
assert.equal(model.projectedFull(100, 8000, now), null);

// Errors merge across days, most frequent first.
const errors = model.summarizeErrors({
    '2026-12-08': { writes: 3, key: 'e00000001', e00000001: { p: 'prime_zuma', m: 'TypeError: x', n: 2, t: 10 } },
    '2026-12-09': { writes: 2, key: 'e00000002', e00000001: { p: 'prime_zuma', m: 'TypeError: x', n: 1, t: { toMillis: () => 30 } },
        e00000002: { p: 'home', m: 'Other', n: 1, t: 20 } }
});
assert.deepEqual(errors.map(row => [row.page, row.count, row.last]), [['prime-zuma', 3, 30], ['home', 1, 20]]);
assert.equal(model.gameName('prime-zuma'), 'Prime Zuma');

// Browser writes: one commit, `writes` + 1, counts clamped to the rules' step limits.
const commit = client.statsCommit('demo', '2026-12-09', 'prime-zuma', 'guest', { v: 3, s: 99, t: 0, x: 4 });
const write = commit.writes[0];
assert.equal(write.update.name, 'projects/demo/databases/(default)/documents/siteStats/2026-12-09');
assert.deepEqual(write.update.fields, { page: { stringValue: 'prime_zuma' }, cohort: { stringValue: 'guest' } });
assert.deepEqual(write.updateTransforms.map(item => [item.fieldPath, item.increment.integerValue]),
    [['writes', '1'], ['prime_zuma.guest.v', '3'], ['prime_zuma.guest.s', '20']]);
assert.equal(client.statsCommit('demo', '2026-12-09', 'home', 'guest', { t: 0 }), null);
const error = client.errorCommit('demo', '2026-12-09', 'queens', 'Boom').writes[0];
assert.match(client.errorKey('queens', 'Boom'), /^e[0-9a-f]{8}$/);
assert.equal(error.update.fields.key.stringValue, client.errorKey('queens', 'Boom'));
assert.notEqual(client.errorKey('queens', 'Boom'), client.errorKey('zip', 'Boom'));

console.log('site statistics checks passed');
