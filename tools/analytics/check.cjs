'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync, readdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { validateBatch, reportWindow, summarize } = require('../../functions/site-analytics/model.cjs');
const { createEndpoint } = require('../../functions/site-analytics/endpoint.cjs');

const now = Date.parse('2026-12-09T16:01:00Z');
const start = now - 62_000;
const guest = { visitId: randomUUID(), visitAt: start - 3000, visitCohort: 'guest' };
const signedIn = { visitId: randomUUID(), visitAt: now - 1000, visitCohort: 'signed-in' };
const attempt = { attemptId: randomUUID(), startedAt: start, cohort: 'guest' };
const event = (type, page, at, fields) => ({ id: randomUUID(), type, page, at, ...fields });
const home = event('page_view', 'home', start - 3000, guest);
const firstView = event('page_view', 'queens', start - 500, guest);
const firstStart = event('game_start', 'queens', start, { ...guest, ...attempt, activeMs: 0 });
const progress = event('game_progress', 'queens', start + 30_000, { ...guest, ...attempt, activeMs: 29_000 });
const end = event('game_end', 'queens', now, { ...guest, ...attempt, activeMs: 60_000 });
const signedInView = event('page_view', 'queens', now - 500, signedIn);
const data = [home, firstView, firstStart, end, progress, signedInView, firstView];

assert.equal(reportWindow(7, now).to, Date.parse('2026-12-10T16:00:00Z'));
assert.equal(validateBatch({ events: data }, now).length, data.length);
assert.equal(validateBatch({ events: [{ ...home, email: 'discard@example.invalid' }] }, now), null);
assert.equal(validateBatch({ events: [{ ...progress, activeMs: 199_000 }] }, now), null);
assert.equal(validateBatch({ events: [{ ...firstStart, page: 'home' }] }, now), null);
assert.equal(validateBatch({ events: Array(13).fill(home) }, now), null);

const all = summarize(data, { days: 7, cohort: 'all', now });
const queens = all.games.find(row => row.name === 'Queens');
assert.deepEqual([queens.views, queens.visits, queens.starts, queens.samples, queens.activeMs, queens.startedVisits],
    [2, 2, 1, 1, 60_000, 1]);
assert.equal(all.homepageViews, 1);
assert.deepEqual(all.trend.slice(-2).map(day => day.visits), [1, 1]);

const signedInOnly = summarize([firstView, { ...firstStart, cohort: 'signed-in' }, end], { days: 7, cohort: 'signed-in', now });
const signedInQueens = signedInOnly.games.find(row => row.name === 'Queens');
assert.deepEqual([signedInQueens.views, signedInQueens.starts, signedInQueens.samples, signedInQueens.startedVisits], [0, 1, 0, 0]);

const recovered = summarize([end], { days: 7, cohort: 'all', now }).games.find(row => row.name === 'Queens');
assert.deepEqual([recovered.starts, recovered.samples, recovered.activeMs, recovered.visits, recovered.startedVisits],
    [1, 1, 60_000, 0, 0]);

const secondAttempt = { ...firstStart, id: randomUUID(), attemptId: randomUUID() };
const repeated = summarize([firstView, firstStart, secondAttempt, progress], { days: 7, cohort: 'all', now })
    .games.find(row => row.id === 'queens');
assert.deepEqual([repeated.starts, repeated.visits, repeated.startedVisits], [2, 1, 1]);
const midnight = Date.parse('2026-12-09T16:00:00Z');
const earlierView = { ...firstView, visitAt: midnight - 1000 };
const laterView = { ...firstView, id: randomUUID(), at: midnight + 2000, visitAt: midnight + 1000 };
assert.deepEqual(summarize([laterView, earlierView], { days: 7, cohort: 'all', now }).trend.slice(-2).map(day => day.visits), [1, 0]);

const root = resolve(__dirname, '../..');
const pages = readdirSync(resolve(root, 'games')).filter(name => name.endsWith('.html'));
for (const filename of pages) {
    const page = readFileSync(resolve(root, 'games', filename), 'utf8');
    if (!page.includes('page-transition.css')) continue;
    const id = filename.slice(0, -5);
    assert.equal((page.match(/js\/site-analytics\.js/g) || []).length, 1, filename);
    assert.equal(page.includes('data-analytics-page="' + id + '"'), true, filename);
    assert.ok(validateBatch({ events: [{ ...home, page: id }] }, now), filename);
    assert.ok(validateBatch({ events: [{ ...firstStart, page: id }] }, now), filename);
    assert.ok(all.games.find(row => row.id === id), filename);
}

async function checkEndpoint() {
    const stored = new Map();
    const handle = createEndpoint({
        now: () => now,
        write: events => events.forEach(item => stored.set(item.id, item)),
        read: () => [...stored.values()],
        canRead: token => token === 'Bearer admin-test'
    });
    const body = JSON.stringify({ events: data });
    assert.equal((await handle({ method: 'POST', body })).status, 204);
    assert.equal((await handle({ method: 'POST', body })).status, 204);
    assert.equal(stored.size, 6);
    assert.equal((await handle({ method: 'POST', body: 'invalid' })).status, 400);
    const query = { days: '7', cohort: 'all' };
    assert.equal((await handle({ method: 'GET', query })).status, 403);
    assert.equal((await handle({ method: 'GET', query: { ...query, days: '90' }, authorization: 'Bearer admin-test' })).status, 400);
    const report = await handle({ method: 'GET', query, authorization: 'Bearer admin-test' });
    assert.equal(report.status, 200);
    assert.equal(report.data.games.find(game => game.name === 'Queens').activeMs, 60_000);
}

checkEndpoint().then(() => console.log('Site analytics checks passed.')).catch(error => {
    console.error(error);
    process.exitCode = 1;
});
