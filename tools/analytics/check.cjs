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
    const delta = "n.get('" + metric + "', 0) - o.get('" + metric + "', 0)";
    const check = most === 5 || most === 20 ? 'upTo' + most + '(' + delta + ')' : 'within(' + delta + ', ' + most + ')';
    assert.ok(rules.includes(check), metric);
}
assert.deepEqual(client.VISIT_LIMITS, model.VISIT_LIMITS);
assert.deepEqual([...model.SOURCES, ...model.DEVICES, 'na', 'li'], Object.keys(model.VISIT_LIMITS));
for (const metric of Object.keys(model.VISIT_LIMITS)) {
    assert.ok(rules.includes("upTo5(n.get('" + metric + "', 0) - o.get('" + metric + "', 0))"), 'visit ' + metric);
}
assert.ok(rules.includes('validStats(day) {') && rules.includes('nextWrite(' + model.STATS_CAP + ')'));
assert.ok(rules.includes('nextWrite(' + model.ERRORS_CAP + ')'));

// Every game page loads the counter once and names a known page.
const pages = readdirSync(resolve(root, 'games')).filter(name => name.endsWith('.html'));
for (const filename of pages) {
    const page = readFileSync(resolve(root, 'games', filename), 'utf8');
    // The birthday and year recap pages are not games: never counted.
    if (!page.includes('page-transition.css') || ['birthday.html', 'recap.html'].includes(filename)) continue;
    const id = filename.slice(0, -5);
    assert.equal((page.match(/js\/site-analytics\.js/g) || []).length, 1, filename);
    const named = page.match(/data-analytics-page="([^"]+)"/)?.[1];
    assert.ok(model.PAGES.includes(named), filename + ' names ' + named);
    if (id !== 'fuse' && id !== 'memory') assert.equal(named, id, filename);
    // Loading the counter is not enough: the game has to report its starts. js/puzzle.js
    // does for every puzzle, the arcade shell when asked, and the rest call it themselves.
    if (page.includes('js/puzzle.js')) continue;
    const scripts = [...page.matchAll(/src="\.\.\/(js\/games\/[^"?]+)/g)].map(match => readFileSync(resolve(root, match[1]), 'utf8'));
    assert.ok(scripts.some(source => /GameBoxAnalytics\?*\.create(Run|Match)/.test(source)
        || (source.includes('shell.create(') && /^\s*analytics: /m.test(source))),
        filename + ' never counts a start: pass `analytics: true` to the arcade shell, or call GameBoxAnalytics');
}
assert.ok(readFileSync(resolve(root, 'index.html'), 'utf8').includes('data-analytics-page="home"'));
assert.ok(!readFileSync(resolve(root, 'games', 'birthday.html'), 'utf8').includes('site-analytics.js'), 'The birthday page must not be counted');
assert.ok(!model.PAGES.includes('birthday'));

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
assert.equal(all.totals.gamesPerVisit, 4 / 7); // c: queens 1 + 1, prime_zuma 2; n: 3 + 1 + 1 + 2

// Visit details: shares use their own totals; sign-ins are guests' and count against guest visits.
docs['2026-12-09'].visit = { guest: { rl: 3, rd: 1, di: 3, da: 1, na: 2, li: 1 }, signed: { rd: 1, dw: 1 } };
const details = model.summarize(docs, { days: 7, cohort: 'all', now });
assert.deepEqual(details.sources.rows.map(row => row.count), [2, 3, 0, 0, 0, 0]);
assert.equal(details.sources.total, 5);
assert.equal(details.sources.rows[1].share, 3 / 5);
assert.deepEqual(details.devices.rows.map(row => row.count), [3, 1, 1, 0, 0]);
assert.deepEqual([details.inApp.count, details.inApp.share], [2, 2 / 5]);
assert.deepEqual([details.totals.signIns, details.totals.signInRate], [1, 1 / 6]); // guest visits: 3 + 1 + 2
const signedDetails = model.summarize(docs, { days: 7, cohort: 'signed-in', now });
assert.deepEqual([signedDetails.sources.total, signedDetails.totals.signIns, signedDetails.totals.signInRate], [1, 0, null]);
delete docs['2026-12-09'].visit;

// Visit classification in the browser.
const source = (agent, referrer) => client.visitSource(agent, referrer, 'https://gamebox-play.pages.dev');
assert.equal(source('Mozilla/5.0 (iPhone) Safari Line/14.1.0', ''), 'rl');
assert.equal(source('Mozilla/5.0 [FBAN/FBIOS;FBAV/400.0]', ''), 'rf');
assert.equal(source('Mozilla/5.0 Instagram 300.0', ''), 'ri');
assert.equal(source('Chrome', 'https://www.google.com.tw/'), 'rs');
assert.equal(source('Chrome', 'https://tw.search.yahoo.com/search'), 'rs');
assert.equal(source('Chrome', 'https://l.facebook.com/l.php'), 'rf');
assert.equal(source('Chrome', 'https://line.me/R/'), 'rl');
assert.equal(source('Chrome', ''), 'rd');
assert.equal(source('Chrome', 'https://gamebox-play.pages.dev/games/beam.html'), 'rd');
assert.equal(source('Chrome', 'https://www.ptt.cc/bbs/'), 'ro');
assert.equal(source('Chrome', 'https://notgoogle.example/'), 'ro');
assert.equal(client.visitDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5), 'di');
assert.equal(client.visitDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 5), 'di'); // iPad asking for desktop pages
assert.equal(client.visitDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 0), 'dc');
assert.equal(client.visitDevice('Mozilla/5.0 (Linux; Android 14; Pixel 8)', 5), 'da');
assert.equal(client.visitDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 0), 'dw');
assert.equal(client.visitDevice('Mozilla/5.0 (X11; CrOS x86_64)', 0), 'dx');
assert.ok(client.inAppBrowser('Mozilla/5.0 (iPhone) Line/14.1.0') && client.inAppBrowser('Mozilla/5.0 (Linux; Android 14; wv) Chrome/130'));
assert.ok(!client.inAppBrowser('Mozilla/5.0 (Windows NT 10.0) Chrome/130 Safari/537.36'));
const visitBody = client.visitCommit('demo', '2026-12-09', 'guest', { rl: 1, di: 1, na: 1, zz: 4 });
assert.deepEqual(visitBody.writes[0].updateTransforms.map(item => item.fieldPath), ['writes', 'visit.guest.rl', 'visit.guest.di', 'visit.guest.na']);
assert.equal(client.visitCommit('demo', '2026-12-09', 'guest', {}), null);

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
assert.deepEqual(write.update.fields, { page: { stringValue: 'prime_zuma' }, cohort: { stringValue: 'guest' }, variant: { stringValue: '' } });
assert.deepEqual(write.updateTransforms.map(item => [item.fieldPath, item.increment.integerValue]),
    [['writes', '1'], ['prime_zuma.guest.v', '3'], ['prime_zuma.guest.s', '20']]);
assert.equal(client.statsCommit('demo', '2026-12-09', 'home', 'guest', { t: 0 }), null);
const error = client.errorCommit('demo', '2026-12-09', 'queens', 'Boom').writes[0];
assert.match(client.errorKey('queens', 'Boom'), /^e[0-9a-f]{8}$/);
assert.equal(error.update.fields.key.stringValue, client.errorKey('queens', 'Boom'));
assert.notEqual(client.errorKey('queens', 'Boom'), client.errorKey('zip', 'Boom'));


// Difficulty/size variants go under <page>.x.<variant> in the same write.
const varied = client.statsCommit('demo', '2026-12-09', 'queens', 'signed', { s: 1 }, 'Hard-11', { s: 1, e: 0 }).writes[0];
assert.equal(varied.update.fields.variant.stringValue, 'hard_11');
assert.deepEqual(varied.updateTransforms.map(item => item.fieldPath), ['writes', 'queens.signed.s', 'queens.x.hard_11.s']);
assert.equal(client.variantKey('easy-7'), 'easy_7');
assert.equal(client.variantKey('!!!'), '');
assert.equal(client.variantKey('x'.repeat(40)).length, 24);
assert.deepEqual(client.VARIANT_LIMITS, model.VARIANT_LIMITS);
assert.deepEqual(client.MEMBER_LIMITS, model.MEMBER_LIMITS);
assert.deepEqual(client.MONTH_LIMITS, model.MONTH_LIMITS);
assert.ok(rules.includes('<= ' + client.LONGEST_ROUND), 'longest round');
assert.ok(rules.includes('<= ' + model.MAX_VARIANTS) || rules.includes('<= ' + model.MAX_VARIANTS + ')'), 'variant cap');
assert.ok(rules.includes('<= ' + model.MEMBER_DAILY_WRITES), 'member daily cap');

// Members add their own totals: day counter, server time, per-game counters.
const member = client.memberCommit('demo', 'uid1', '2026-12-09', 'prime-zuma', { s: 2, t: 9999, e: 1 }).writes[0];
assert.equal(member.update.name, 'projects/demo/databases/(default)/documents/memberStats/uid1');
assert.deepEqual(member.update.fields, { page: { stringValue: 'prime_zuma' } });
assert.deepEqual(member.updateTransforms, [
    { fieldPath: 'd.`2026-12-09`', increment: { integerValue: '1' } },
    { fieldPath: 'last', setToServerValue: 'REQUEST_TIME' },
    { fieldPath: 'prime_zuma.s', increment: { integerValue: '2' } },
    { fieldPath: 'prime_zuma.t', increment: { integerValue: '7200' } },
    { fieldPath: 'prime_zuma.e', increment: { integerValue: '1' } },
    { fieldPath: 'm.`2026-12`.prime_zuma.s', increment: { integerValue: '2' } },
    { fieldPath: 'm.`2026-12`.prime_zuma.t', increment: { integerValue: '7200' } },
    { fieldPath: 'm.`2026-12`.prime_zuma.e', increment: { integerValue: '1' } }
]);
assert.equal(client.memberCommit('demo', 'uid1', '2026-12-09', 'queens', {}), null);
// The month alone also gets records beaten, the longest round and the hour rounds began.
const late = client.memberCommit('demo', 'uid1', '2027-03-09', 'queens', { s: 2, r: 1, x: 100000 }, 23).writes[0];
assert.deepEqual([late.update.fields.hour, late.updateMask.fieldPaths], [{ stringValue: '23' }, ['page', 'hour']]);
assert.deepEqual(late.updateTransforms.slice(2), [
    { fieldPath: 'queens.s', increment: { integerValue: '2' } },
    { fieldPath: 'm.`2027-03`.queens.s', increment: { integerValue: '2' } },
    { fieldPath: 'm.`2027-03`.queens.r', increment: { integerValue: '1' } },
    { fieldPath: 'm.`2027-03`.queens.x', maximum: { integerValue: '86400' } },
    { fieldPath: 'm.`2027-03`.h.`23`', increment: { integerValue: '2' } }
]);
assert.equal(client.memberCommit('demo', 'uid1', '2027-03-09', 'queens', { t: 5 }, 23).writes[0].update.fields.hour, undefined, 'No round began');

// Abandon buckets and per-browser retention.
assert.deepEqual([0, 29, 30, 179, 180].map(client.quitBucket), ['q1', 'q1', 'q2', 'q2', 'q3']);
assert.deepEqual(client.browserVisit(null, '2026-12-09'), { counts: { u: 1, f: 1 }, record: { first: '2026-12-09', lastDay: '2026-12-09' } });
assert.deepEqual(client.browserVisit({ first: '2026-12-09', lastDay: '2026-12-09' }, '2026-12-09').counts, {});
assert.deepEqual(client.browserVisit({ first: '2026-12-08', lastDay: '2026-12-08' }, '2026-12-09').counts, { u: 1, b1: 1 });
assert.deepEqual(client.browserVisit({ first: '2026-12-02', lastDay: '2026-12-05' }, '2026-12-09').counts, { u: 1, b7: 1 });

// Totals: completion, abandon buckets, variants, rooms, devices, language, load time, returns.
const rich = {
    '2026-12-08': { writes: 3, home: { guest: { n: 10, u: 10, f: 10 } } },
    '2026-12-09': { writes: 5,
        home: { guest: { n: 4, nm: 3, nz: 2, u: 4, f: 1, b1: 3, l: 4000, ln: 4 } },
        queens: { guest: { s: 6, e: 3, q1: 1, q2: 1, q3: 1 }, x: { hard_11: { s: 2, e: 1 }, easy_7: { s: 4, e: 2 } } },
        darts: { signed: { s: 4, oc: 3, os: 2, or: 1 } } }
};
const totals = model.summarize(rich, { days: 7, cohort: 'all', now });
assert.deepEqual([totals.totals.mobileShare, totals.totals.chineseShare, totals.totals.loadMs], [3 / 14, 2 / 14, 1000]);
assert.deepEqual(totals.totals.d1, { back: 0, base: 0, rate: null }); // yesterday's newcomers have until midnight
assert.equal(totals.totals.d7.rate, null);
// Return rates: a day nobody came still counts its newcomers as not back, and today waits.
const homeDay = counts => ({ writes: 1, home: { guest: counts } });
const returns = model.summarize({
    '2026-12-04': homeDay({ n: 10, f: 10 }), '2026-12-06': homeDay({ n: 1, f: 1 }), '2026-12-07': homeDay({ n: 1, b1: 1 }),
    '2026-12-08': homeDay({ n: 5, f: 5 }), '2026-12-09': homeDay({ n: 1, b1: 1 })
}, { days: 7, now }).totals.d1;
assert.deepEqual(returns, { back: 1, base: 11, rate: 1 / 11 });

// Scripts and crawlers are not visitors; people's browsers are.
assert.equal(client.automated({ webdriver: true, userAgent: 'Mozilla/5.0 Chrome/161.0.0.0 Safari/537.36' }), true);
for (const userAgent of ['Mozilla/5.0 HeadlessChrome/161.0.0.0', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)']) {
    assert.equal(client.automated({ webdriver: false, userAgent }), true, userAgent);
}
for (const userAgent of ['Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (Linux; Android 16; CUBOT X70) AppleWebKit/537.36 Chrome/161.0.0.0 Mobile Safari/537.36', 'Mozilla/5.0 (iPhone) Mobile Line/15.0.0']) {
    assert.equal(client.automated({ webdriver: false, userAgent }), false, userAgent);
}
const richQueens = totals.games.find(game => game.id === 'queens');
assert.equal(richQueens.completion, 0.5);
assert.deepEqual([richQueens.quitEarly, richQueens.quitMid, richQueens.quitLate], [1, 1, 1]);
assert.deepEqual(richQueens.variants.map(row => row.key), ['easy_7', 'hard_11']);
const richDarts = totals.games.find(game => game.id === 'darts');
assert.deepEqual([richDarts.roomsCreated, richDarts.matches, richDarts.rematches, richDarts.completion], [3, 2, 1, null]);
assert.equal(model.summarize(rich, { days: 7, cohort: 'guest', now }).games.find(game => game.id === 'darts').roomsCreated, 0);

// Member summaries read the day map and per-game counters.
const members = model.summarizeMembers({
    a: { d: { '2026-12-01': 2, '2026-12-09': 1 }, last: { toMillis: () => 50 }, queens: { s: 3, t: 100, e: 2 }, zip: { s: 5, t: 50, e: 5 } },
    b: { d: { '2026-11-30': 1 }, last: 10, darts: { s: 1, t: 30 } }
}, { a: { name: 'Ann', email: 'ann@example.com', birthday: true, seen: 40 }, c: { name: 'Cat', birthday: false, seen: { toMillis: () => 20 } } });
assert.deepEqual(members.map(row => [row.uid, row.name, row.first, row.lastDay, row.activeDays, row.plays, row.seconds, row.favourite?.id]),
    [['a', 'Ann', '2026-12-01', '2026-12-09', 2, 8, 150, 'zip'], ['c', 'Cat', null, null, 0, 0, 0, undefined],
        ['b', '', '2026-11-30', '2026-11-30', 1, 1, 30, 'darts']]);
assert.deepEqual(members.map(row => row.last), [50, 20, 10], 'Last online: the later of a visit and a round; a visit alone counts');
assert.deepEqual(members.map(row => row.birthday), [true, false, null], 'Only whether a birthday is set; unknown stays unknown');

// Game colours and icons mirror the launcher cards.
const launcher = readFileSync(resolve(root, 'js/launcher.js'), 'utf8');
const cards = Object.fromEntries([...launcher.matchAll(/id: '([\w-]+)', theme: '\w+', icon: '([\w-]+)', color: '(#[0-9a-fA-F]+)'/g)]
    .map(([, id, icon, color]) => [id, { icon, color }]));
const iconBlock = launcher.slice(launcher.indexOf('var ICONS = {') + 'var ICONS = '.length);
const launcherIcons = new Function('return ' + iconBlock.slice(0, iconBlock.indexOf('\n    };') + 6))();
for (const game of model.GAMES) {
    const card = cards[model.LAUNCHER_IDS[game.id] || game.id];
    if (!card) continue; // Pages without a launcher card (Birthday Proceedings).
    assert.deepEqual([game.icon, game.color.toLowerCase()], [card.icon, card.color.toLowerCase()], game.id);
    assert.equal(model.ICONS[game.icon], launcherIcons[game.icon], game.icon);
}
assert.ok(Object.keys(cards).length >= 18, 'launcher cards parsed');
for (const game of model.GAMES) assert.ok(model.iconSvg(game.icon), game.id + ' icon');

console.log('site statistics checks passed');
