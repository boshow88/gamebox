/**
 * How a game page counts plays and statistics over a long life: a tab left open, a count
 * that failed, statistics the server refused. The real js/site-analytics.js in Chrome,
 * with its clock and every request faked (never touches Firebase).
 *
 *   node tools/analytics/counting-browser-check.js <chrome>
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const { dumpPage } = require('../helpers/chrome.js');
const root = path.resolve(__dirname, '../..');
const chrome = process.argv[2] || 'google-chrome';

// One game page. Its clock and the server's answers come from the page around it.
const frame = page => `<!doctype html><script>
const world = parent.world, RealDate = Date;
window.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [world.now])); } static now() { return world.now; } };
performance.now = () => world.now - world.start;
window.GAMEBOX_STATS_TARGET = { base: 'https://stats.test/', projectId: 'demo', plays: { database: 'https://plays.test/', auth: 'https://auth.test/' } };
window.fetch = async (url, init) => {
    url = String(url);
    if (world.offline) throw new TypeError('offline');
    if (url.startsWith('https://auth.test/')) {
        world.accounts++;
        return new Response(JSON.stringify({ localId: 'a' + world.accounts, idToken: 't', refreshToken: 'r', expiresIn: '3600000' }));
    }
    const body = JSON.parse(init.body);
    if (url.startsWith('https://plays.test/')) {
        const play = Object.keys(body).find(key => key.startsWith('plays/'));
        if (play) world.plays.push(play.split('/')[2]);
        return new Response(null, { status: 204 });
    }
    if (body.writes[0].update.name.includes('/members/')) {
        if (world.status === 200) world.visits.push([body.writes[0].update.name.split('/').pop(), init.headers.Authorization]);
        return new Response('{}', { status: world.status });
    }
    const added = body.writes[0].updateTransforms.filter(item => item.fieldPath !== 'writes');
    if (body.writes[0].update.name.includes('/memberStats/')) {
        world.memberWrites++;
        for (const item of added) if (item.increment) world.member[item.fieldPath] = (world.member[item.fieldPath] || 0) + Number(item.increment.integerValue);
            else if (item.maximum) world.member[item.fieldPath] = Math.max(world.member[item.fieldPath] || 0, Number(item.maximum.integerValue));
    } else if (world.status === 200) for (const item of added) world.stats[item.fieldPath] = (world.stats[item.fieldPath] || 0) + Number(item.increment.integerValue);
    else world.refused++;
    return new Response('{}', { status: world.status });
};
</script><script src="/js/site-analytics.js" data-analytics-page="${page}"></script>`;

async function driver() {
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms)), settle = () => wait(50);
    const MIN = 60_000, HOUR = 60 * MIN;
    const results = {};
    let view;
    window.world = {};
    async function open(page) {
        if (view) view.remove();
        view = document.createElement('iframe');
        view.src = '/frame/' + page;
        const loaded = new Promise(resolve => { view.onload = resolve; });
        document.body.append(view);
        await loaded;
        await settle();
    }
    async function play(seats = 1) {
        for (let seat = 0; seat < seats; seat++) view.contentWindow.GameBoxAnalytics.createRun({ outcomes: true }).start();
        await wait(50);
        view.contentWindow.GameBoxAnalytics.flush();
        await wait(50);
    }
    async function scenario(name, run) {
        if (view) { view.remove(); view = null; }
        await wait(20);
        localStorage.clear();
        const at = Date.parse('2026-12-27T10:00:00+08:00');
        window.world = { now: at, start: at - HOUR, status: 200, offline: false, accounts: 0, refused: 0, plays: [], stats: {}, user: null, member: {}, memberWrites: 0, visits: [] };
        const steps = [];
        await run(() => steps.push(JSON.parse(JSON.stringify(world))));
        results[name] = steps;
    }
    // Statistics keep the account state apart; these checks only care about the sum.
    await scenario('once', async note => { await open('sumbreak'); await play(); await play(); note(); });
    await scenario('leftOpen', async note => {
        await open('sumbreak'); await play(); note();
        world.now += 40 * MIN; await play(); note();
        world.now += 24 * HOUR; await play(); note();
    });
    await scenario('acrossMidnight', async note => {
        world.now = Date.parse('2026-12-27T23:50:00+08:00');
        await open('sumbreak'); await play();
        world.now += 20 * MIN; await play(); note();
    });
    await scenario('retry', async note => {
        await open('sumbreak'); world.offline = true; await play(); note();
        world.offline = false; world.now += 5 * MIN; await play(); note();
        world.now += 6 * MIN; await play(); note();
    });
    await scenario('twoSeats', async note => { await open('darts'); await play(2); note(); });
    await scenario('refused', async note => {
        await open('zip'); world.status = 403; await play(); note();
        world.status = 200; await open('sumbreak'); await play(); note();
        world.now += 61 * MIN; await open('hashi'); await play(); note();
    });
    await scenario('contention', async note => {
        await open('zip'); world.status = 409; await play(); note();
        world.status = 200; view.contentWindow.GameBoxAnalytics.flush(); await wait(50); note();
    });
    await scenario('alwaysRefused', async note => {
        await open('zip'); world.status = 403; await play();
        for (let hour = 0; hour < 6; hour++) { world.now += 61 * MIN; view.contentWindow.GameBoxAnalytics.flush(); await wait(50); }
        note();
    });
    await scenario('nextDay', async note => {
        world.now = Date.parse('2026-12-27T23:30:00+08:00');
        await open('zip'); world.status = 403; await play(); world.status = 200;
        world.now += 61 * MIN; await open('hashi'); view.contentWindow.GameBoxAnalytics.flush(); await wait(50); note();
    });
    await scenario('idle', async note => {
        await open('zip'); await play();
        const touch = () => view.contentWindow.dispatchEvent(new Event('pointerdown'));
        const send = async () => { view.contentWindow.dispatchEvent(new Event('pagehide')); await wait(50); };
        world.now += 60_000; touch();
        world.now += 2 * HOUR; touch();
        world.now += 60_000; await send(); note();
    });
    await scenario('quits', async note => {
        await open('zip');
        for (const seconds of [20, 40, 200]) {
            const run = view.contentWindow.GameBoxAnalytics.createRun({ outcomes: true });
            run.start();
            world.now += seconds * 1000 / 2; view.contentWindow.dispatchEvent(new Event('pointerdown'));
            world.now += seconds * 1000 / 2; run.finish();
        }
        view.contentWindow.GameBoxAnalytics.flush(); await wait(50); note();
    });
    await scenario('manyGames', async note => {
        for (let round = 0; round < 25; round++) { await open(['queens', 'zip', 'hashi'][round % 3]); await play(); }
        note();
    });
    // A member's month: two rounds at 1 a.m. (three minutes, then one) with one record beaten.
    await scenario('member', async note => {
        world.now = Date.parse('2027-01-05T01:10:00+08:00'); world.start = world.now - HOUR;
        world.user = { uid: 'm1', isAnonymous: false, getIdToken: async () => 'token' };
        await open('zip');
        for (const seconds of [180, 60]) {
            const run = view.contentWindow.GameBoxAnalytics.createRun({ outcomes: true });
            run.start();
            world.now += seconds * 500; view.contentWindow.dispatchEvent(new Event('pointerdown'));
            world.now += seconds * 500; run.settle(); run.finish();
        }
        view.contentWindow.GameBoxAnalytics.beat();
        await wait(50); view.contentWindow.GameBoxAnalytics.flush(); await wait(80); note();
        view.contentWindow.GameBoxAnalytics.flush(); await wait(50); note();
    });
    // A member who keeps one game open and only looks: every return says so, played or not.
    await scenario('visits', async note => {
        const back = async () => { view.contentDocument.dispatchEvent(new Event('visibilitychange')); await settle(); };
        await open('sudoku'); note();                                  // signed out
        world.user = { uid: 'm1', isAnonymous: false, getIdToken: async () => 'token' }; world.status = 403;
        await open('sudoku'); note();                                  // refused: not counted as told
        world.status = 200; await back(); note();
        world.now += 5 * MIN; await back(); await open('zip'); note();  // still the same visit
        world.now += 6 * MIN; await back(); note();
        world.user = { uid: 'm2', isAnonymous: false, getIdToken: async () => 'token' }; await open('zip'); note();
    });
    await scenario('devMode', async note => {
        localStorage.setItem('gamebox:dev-mode', 'true');
        await open('zip'); await play(); note();
    });
    document.getElementById('results').textContent = JSON.stringify(results);
}

(async () => {
    const server = http.createServer((request, response) => {
        const url = new URL(request.url, 'http://localhost');
        let body, type = 'text/html';
        if (url.pathname === '/') body = '<!doctype html><body><pre id="results"></pre><script>(' + driver + ')().catch(error => { document.getElementById("results").textContent = "ERROR " + error.stack; });</script>';
        else if (url.pathname.startsWith('/frame/')) body = frame(url.pathname.split('/')[2]);
        else {
            type = 'text/javascript';
            if (url.pathname === '/js/net/analytics-auth.mjs') body = 'export async function getAnalyticsAuth() { return { currentUser: parent.world.user }; }';
            else if (['/js/site-analytics.js', '/js/firebase-config.js'].includes(url.pathname)) body = fs.readFileSync(path.join(root, url.pathname));
            else { response.writeHead(404); response.end(); return; }
        }
        response.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(body);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    let dom;
    try {
        const port = server.address().port;
        dom = await dumpPage({ bin: chrome, flags: ['--explicitly-allowed-ports=' + port], url: 'http://127.0.0.1:' + port + '/', budget: 20000 });
    } finally {
        server.close();
    }
    const text = dom.match(/<pre id="results">([\s\S]*?)<\/pre>/)?.[1];
    assert.ok(text?.startsWith('{'), (text || dom).slice(0, 1500));
    const results = JSON.parse(text);
    const sum = (step, page, metric) => Object.entries(step.stats)
        .filter(([field]) => field.startsWith(page + '.') && field.endsWith('.' + metric)).reduce((total, [, value]) => total + value, 0);
    const counts = (step, page) => ['w', 's', 'c'].map(metric => sum(step, page, metric)).join('/');

    // Two games in one visit: one play, one visit that started it.
    assert.deepEqual(results.once[0].plays, ['sumbreak']);
    assert.equal(counts(results.once[0], 'sumbreak'), '1/2/1');
    // A tab left open: a later visit counts as one without reloading, and a new day as a new play.
    assert.deepEqual(results.leftOpen.map(step => step.plays.length), [1, 1, 2]);
    assert.deepEqual(results.leftOpen.map(step => counts(step, 'sumbreak')), ['1/1/1', '2/2/2', '3/3/3']);
    // One visit over midnight is a play on each day.
    assert.equal(results.acrossMidnight[0].plays.length, 2);
    assert.equal(counts(results.acrossMidnight[0], 'sumbreak'), '1/2/1');
    // A failed play is tried again ten minutes later, in the same visit.
    assert.deepEqual(results.retry.map(step => step.plays.length), [0, 0, 1]);
    assert.equal(counts(results.retry[2], 'sumbreak'), '1/3/1', 'statistics made offline arrive once');
    // Two local seats are one play under one account.
    assert.equal(results.twoSeats[0].plays.length, 1);
    assert.equal(results.twoSeats[0].accounts, 1);
    // Refused statistics wait an hour on the device, then another page sends them all.
    assert.deepEqual(results.refused[0].stats, {});
    assert.deepEqual(results.refused[1].stats, {}, 'nothing is sent during the pause');
    for (const page of ['zip', 'sumbreak', 'hashi']) assert.equal(counts(results.refused[2], page), '1/1/1', page);
    assert.equal(sum(results.refused[2], 'zip', 'v'), 1);
    // Losing to another write at the same moment only waits for the next send.
    assert.deepEqual(results.contention[0].stats, {});
    assert.equal(counts(results.contention[1], 'zip'), '1/1/1');
    // A write that is always refused is given up, and yesterday's are never sent as today's.
    const first = results.contention[0].refused;
    assert.equal(results.alwaysRefused[0].refused, first * 3);
    assert.equal(counts(results.nextDay[0], 'zip'), '0/0/0');
    // Two hours away from an open game add only the three minutes before the clock stops.
    assert.equal(sum(results.idle[0], 'zip', 't'), 60 + 180 + 60);
    // A game given up goes by the time played up to that moment.
    assert.deepEqual(['q1', 'q2', 'q3', 't'].map(metric => sum(results.quits[0], 'zip', metric)), [1, 1, 1, 260]);
    // A long evening of games is counted to the end.
    assert.equal(['queens', 'zip', 'hashi'].reduce((total, page) => total + sum(results.manyGames[0], page, 's'), 0), 25);
    // Developer mode counts nothing.
    assert.deepEqual([results.devMode[0].plays, results.devMode[0].stats], [[], {}]);
    {
        const [sent, again] = results.member;
        assert.deepEqual(Object.fromEntries(Object.entries(sent.member).filter(([path]) => path.startsWith('m.'))), { 'm.`2027-01`.zip.s': 2, 'm.`2027-01`.zip.t': 240,
            'm.`2027-01`.zip.e': 2, 'm.`2027-01`.zip.r': 1, 'm.`2027-01`.zip.x': 180, 'm.`2027-01`.h.`1`': 2 });
        assert.deepEqual([sent.memberWrites, again.memberWrites], [1, 1], 'All of it in the one write the totals already took');
    }
    {
        const ann = ['m1', 'Bearer token'], bob = ['m2', 'Bearer token'];
        assert.deepEqual(results.visits.map(step => step.visits), [[], [], [ann], [ann], [ann, ann], [ann, ann, bob]], 'A visit is told once per ten minutes and account');
        assert.equal(results.visits.at(-1).memberWrites, 0, 'Looking is not playing');
    }
    console.log('PASS: visits of a member who never leaves a game page; plays and statistics from a tab left open, over midnight, after a failure or a refusal, for two seats, left idle, over many games, for a member and in developer mode');
})().catch(error => { console.error(error); process.exit(1); });
