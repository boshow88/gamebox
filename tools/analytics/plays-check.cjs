'use strict';

// Public play counts for the launcher's Popular sort: the game list in
// database.rules.json against every other list of games, the browser's counter, and
// the scores. The rules themselves run in tools/analytics/plays-rules-check.mjs.
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { resolve } = require('node:path');
const model = require('../../js/site-stats-model.js');
const client = require('../../js/site-analytics.js');
const popularity = require('../../js/game-popularity.js');

const root = resolve(__dirname, '../..');
const read = path => readFileSync(resolve(root, path), 'utf8');
const ADD_GAME = 'When adding a game, list it in js/site-stats-model.js GAMES, in firestore.rules statsPages() '
    + 'and in the plays rule of database.rules.json (see docs/analytics/PLAN.md).';

(async () => {
    // ---- One list of games everywhere --------------------------------------------
    const rules = JSON.parse(read('database.rules.json')).rules;
    const counter = rules.plays.$day.$game;
    const ruleGames = counter['.validate'].match(/\$game\.matches\(\/\^\(([a-z0-9_|]+)\)\$\/\)/)[1].split('|');
    assert.deepEqual(ruleGames, model.GAMES.map(game => game.key), 'database.rules.json plays games differ from js/site-stats-model.js. ' + ADD_GAME);

    // Every launcher card can be counted and ranked, except games still in development,
    // which count no plays until release (docs/DEV.md, Sleigh Express).
    const IN_DEVELOPMENT = ['./games/sleigh.html'];
    const launcherPages = [...read('js/launcher.js').matchAll(/href: '(\.\/games\/[a-z0-9-]+\.html)'/g)].map(match => match[1]);
    assert.ok(launcherPages.length >= model.GAMES.length - 1, 'launcher cards were not found in js/launcher.js');
    for (const href of launcherPages) {
        if (IN_DEVELOPMENT.includes(href)) continue;
        assert.ok(ruleGames.includes(popularity.gameKey(href)), href + ' is on the launcher but has no play counter. ' + ADD_GAME);
    }
    // Every game page that counts plays names a game the rules accept.
    for (const filename of readdirSync(resolve(root, 'games')).filter(name => name.endsWith('.html'))) {
        const named = read('games/' + filename).match(/data-analytics-page="([^"]+)"/)?.[1];
        if (!named) continue;
        assert.ok(ruleGames.includes(client.statsKey(named)), 'games/' + filename + ' counts "' + named + '", which has no play counter. ' + ADD_GAME);
        // The launcher links the page itself, so its href gives the same key as the page.
        if (launcherPages.includes('./games/' + filename)) assert.equal(popularity.gameKey('./games/' + filename), client.statsKey(named), filename);
    }

    // ---- Rule limits match the code ------------------------------------------------
    const TODAY = "$day === '' + (now - ((now + 28800000) % 86400000))";
    assert.ok(counter['.write'].includes(TODAY), 'counts go to today only');
    assert.ok(rules.voters.$day.$game.$uid['.write'].includes(TODAY), 'marks go to today only');
    assert.ok(counter['.write'].includes('newData.val() <= ' + popularity.DAILY_CAP), 'daily cap');
    assert.ok(counter['.write'].includes('newData.val() === (data.exists() ? data.val() : 0) + 1'), 'exactly one more');
    assert.ok(counter['.write'].includes("!root.child('voters/' + $day + '/' + $game + '/' + auth.uid).exists()"), 'one per account');
    assert.equal(rules.plays['.read'], 'query.orderByKey === true && query.limitToLast <= 31', 'bounded reads');
    assert.ok(popularity.WINDOW_DAYS <= 31);
    assert.ok(rules.voters.$day['.write'].startsWith('auth != null && !newData.exists() &&'), 'old marks may only be deleted');
    assert.equal(rules['.read'], false, 'voters stay private');
    assert.equal(rules.voters['.read'], undefined, 'voters stay private');
    assert.ok(read('index.html').includes('<script src="./js/game-popularity.js"></script>'));
    assert.ok(read('index.html').includes('<option value="popular">'));
    const dashboard = read('docs/analytics/preview.html');
    assert.ok(dashboard.includes('<script src="../../js/game-popularity.js"></script>'));
    assert.ok(dashboard.includes('data-sort="plays" data-text="colPublic"'));
    assert.equal((dashboard.match(/colPublic: '/g) || []).length, 2, 'Popular count label in both languages');
    assert.equal((dashboard.match(/publicNote: '/g) || []).length, 2, 'Popular count note in both languages');
    assert.ok(dashboard.includes('playsUrl(base, undefined, 31)'), 'the dashboard reads no more than the rules allow');

    // ---- Day keys: the start of the Taipei day in milliseconds, as the rules compute it --
    const ruleDay = now => String(now - ((now + 28800000) % 86400000)); // the rule's expression
    for (const at of ['2026-12-14T15:59:59.999Z', '2026-12-14T16:00:00Z', '2026-12-14T03:00:00Z', '2027-03-01T00:00:00Z']) {
        const ms = Date.parse(at);
        assert.equal(client.playsDay(ms), ruleDay(ms), at);
        assert.equal(popularity.dayKey(ms), ruleDay(ms), at);
    }
    assert.equal(client.playsDay(Date.parse('2026-12-14T03:00:00Z')), String(Date.parse('2026-12-14T00:00:00+08:00')));
    assert.equal(client.playsDay(Date.parse('2026-12-14T16:00:00Z')), String(Date.parse('2026-12-15T00:00:00+08:00')));

    // ---- The write -----------------------------------------------------------------
    assert.deepEqual(client.playsUpdate('1797177600000', 'prime-zuma', 'uid1'), {
        'plays/1797177600000/prime_zuma': { '.sv': { increment: 1 } },
        'voters/1797177600000/prime_zuma/uid1': true
    });

    // ---- The browser's counter -----------------------------------------------------
    const DAY = 86_400_000;
    let clock = Date.parse('2026-12-14T03:00:00Z'); // 11:00 in Taipei
    const day1 = client.playsDay(clock);
    const store = {};
    const storage = (key, value) => (value === undefined ? (store[key] ?? null) : (store[key] = value));
    const calls = [];
    let online = true, refuse = false, signUps = 0, signUpDown = false;
    const fetch = async (url, init) => {
        url = String(url);
        calls.push({ url, init });
        if (!online) throw new TypeError('offline');
        if (url.includes('accounts:signUp')) {
            if (signUpDown) return { ok: false, status: 400, json: async () => ({ error: { message: 'TOO_MANY_ATTEMPTS_TRY_LATER' } }) };
            signUps++;
            return { ok: true, json: async () => ({ localId: 'anon' + signUps, idToken: 'id' + signUps, refreshToken: 'r' + signUps, expiresIn: '3600' }) };
        }
        if (url.includes('securetoken')) {
            assert.equal(init.body, 'grant_type=refresh_token&refresh_token=r1');
            return { ok: true, json: async () => ({ user_id: 'anon1', id_token: 'id1b', refresh_token: 'r1', expires_in: '3600' }) };
        }
        return { ok: !refuse, status: refuse ? 401 : 204 };
    };
    const writes = () => calls.filter(call => call.init?.method === 'PATCH');
    const votes = () => writes().filter(call => call.init.body.includes('"plays/'));
    const tidies = () => writes().filter(call => !call.init.body.includes('"plays/'));
    const counterOf = (more = {}) => client.createPlayCounter({
        database: 'https://db.example/', apiKey: 'KEY', storage, fetch, now: () => clock, ...more
    });
    const plays = counterOf();
    assert.equal(await plays.count('queens'), 'counted');
    assert.equal(calls[0].url, 'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=KEY');
    const patch = new URL(votes()[0].url);
    assert.equal(patch.origin + patch.pathname, 'https://db.example/.json');
    assert.equal(patch.searchParams.get('auth'), 'id1');
    assert.equal(patch.searchParams.get('print'), 'silent');
    assert.deepEqual(JSON.parse(votes()[0].init.body), client.playsUpdate(day1, 'queens', 'anon1'));
    // After its first count of the day the browser deletes the week of marks before yesterday.
    assert.equal(tidies().length, 1);
    assert.deepEqual(JSON.parse(tidies()[0].init.body),
        Object.fromEntries([2, 3, 4, 5, 6, 7, 8].map(back => ['voters/' + String(Number(day1) - back * DAY), null])));
    // Once per game per day from this browser, without asking the server again.
    assert.equal(await plays.count('queens'), 'already');
    assert.equal(calls.length, 3);
    // Another game reuses the account, and tidies no more that day.
    assert.equal(await counterOf().count('sudoku'), 'counted');
    assert.equal(votes().length, 2);
    assert.equal(tidies().length, 1);
    assert.equal(signUps, 1);
    // Next Taipei day, an hour and more later: the token is refreshed, same account, tidied again.
    clock = Date.parse('2026-12-14T16:30:00Z');
    const day2 = client.playsDay(clock);
    assert.equal(Number(day2) - Number(day1), DAY);
    assert.equal(await plays.count('queens'), 'counted');
    assert.ok(calls.some(call => call.url.startsWith('https://securetoken.googleapis.com/v1/token?key=KEY')));
    assert.equal(new URL(votes()[2].url).searchParams.get('auth'), 'id1b');
    assert.ok(votes()[2].init.body.includes('plays/' + day2 + '/queens'));
    assert.equal(tidies().length, 2);
    assert.equal(signUps, 1);
    // Refused by the rules: not tried again that day.
    refuse = true;
    assert.equal(await plays.count('zip'), 'refused');
    refuse = false;
    assert.equal(await plays.count('zip'), 'already');
    // Offline, or no account to be had (Firebase limits new accounts per network): tried
    // again on a start ten minutes later, not before.
    online = false;
    assert.equal(await plays.count('hashi'), 'failed');
    online = true;
    assert.equal(await plays.count('hashi'), 'later');
    clock += 11 * 60_000;
    assert.equal(await plays.count('hashi'), 'counted');
    assert.equal(await plays.count('hashi'), 'already');
    const fresh = () => { const kept = {}; return (key, value) => (value === undefined ? (kept[key] ?? null) : (kept[key] = value)); };
    signUpDown = true;
    const crowded = counterOf({ storage: fresh() });
    assert.equal(await crowded.count('tango'), 'failed');
    assert.equal(await crowded.count('tango'), 'later');
    signUpDown = false;
    clock += 11 * 60_000;
    assert.equal(await crowded.count('tango'), 'counted');

    // A page already signed in (a member, or a guest with an anonymous account) counts
    // under that account and makes no account of its own.
    calls.length = 0;
    const member = counterOf({ storage: fresh(), account: async () => ({ uid: 'member1', token: 'memberToken' }) });
    assert.equal(await member.count('queens'), 'counted');
    assert.ok(!calls.some(call => call.url.includes('identitytoolkit') || call.url.includes('securetoken')));
    assert.equal(new URL(votes()[0].url).searchParams.get('auth'), 'memberToken');
    assert.deepEqual(JSON.parse(votes()[0].init.body), client.playsUpdate(client.playsDay(clock), 'queens', 'member1'));
    // No page account, or one that cannot give a token: the browser's own anonymous account.
    for (const account of [async () => null, async () => { throw new Error('auth unavailable'); }, async () => ({ uid: 'x' })]) {
        calls.length = 0;
        const before = signUps;
        assert.equal(await counterOf({ storage: fresh(), account }).count('queens'), 'counted');
        assert.equal(signUps, before + 1);
        assert.ok(calls[0].url.includes('accounts:signUp'));
    }
    // Emulators: their own auth host and database name.
    calls.length = 0;
    const emulated = counterOf({ database: 'http://127.0.0.1:9008/', ns: 'demo-gamebox', auth: 'http://127.0.0.1:9099/', storage: fresh() });
    assert.equal(await emulated.count('tango'), 'counted');
    assert.equal(calls[0].url, 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=KEY');
    assert.equal(new URL(votes()[0].url).searchParams.get('ns'), 'demo-gamebox');

    // ---- Scores ----------------------------------------------------------------------
    const now = Date.parse('2026-12-14T03:00:00Z');
    const key = back => popularity.dayKey(now - back * DAY);
    assert.equal(popularity.taipeiDay(Date.parse('2026-12-14T16:00:00Z')), '2026-12-15');
    const url = new URL(popularity.playsUrl('https://db.example/'));
    assert.equal(url.origin + url.pathname, 'https://db.example/plays.json');
    assert.equal(url.searchParams.get('orderBy'), '"$key"');
    assert.equal(url.searchParams.get('limitToLast'), String(popularity.WINDOW_DAYS));
    assert.equal(new URL(popularity.playsUrl('http://127.0.0.1:9008/', 'demo', 31)).searchParams.get('limitToLast'), '31');
    assert.equal(new URL(popularity.playsUrl('http://127.0.0.1:9008/', 'demo')).searchParams.get('ns'), 'demo');

    const weights = days => Array.from({ length: days }, (_, age) => 0.5 ** (age / 7)).reduce((a, b) => a + b, 0);
    const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' != ' + expected);
    // The same plays a week ago count half as much as today's.
    let s = popularity.scores({ [key(0)]: { queens: 10 }, [key(7)]: { sudoku: 10 } }, now);
    close(s.queens, 10 / weights(14));
    close(s.sudoku, 5 / weights(14));
    // Days outside the window, future days, other keys and anything that is not a count are ignored.
    s = popularity.scores({
        [key(14)]: { queens: 1000 }, [key(-1)]: { queens: 1000 }, '2026-12-14': { queens: 1000 }, junk: { queens: 1000 },
        [key(0)]: { queens: 2, zip: 'x', hashi: -3, tango: 0 }, [key(1)]: null
    }, now);
    assert.deepEqual(Object.keys(s), ['queens']);
    close(s.queens, 2 / weights(14));
    // A game released two days ago is averaged over at least three days, then over its days out.
    const releases = { tangle: '2026-12-12T15:00:00Z', beam: '2026-12-08T00:00:00Z', zip: '2026-10-01T00:00:00Z' };
    s = popularity.scores({ [key(0)]: { tangle: 6, beam: 6, zip: 6 } }, now, releases);
    close(s.tangle, 6 / weights(3)); // released 23:00 on 12-12 in Taipei: days 12, 13, 14
    close(s.beam, 6 / weights(7));
    close(s.zip, 6 / weights(14));
    // A steady new game and an old one with the same daily plays score the same.
    const steady = {};
    for (let back = 0; back < 14; back++) steady[key(back)] = back < 4 ? { tangle: 5, zip: 5 } : { zip: 5 };
    s = popularity.scores(steady, now, { tangle: '2026-12-11T00:00:00Z' });
    close(s.tangle, 5);
    close(s.zip, 5);

    // ---- The dashboard's totals and stuffing flag ------------------------------------------
    assert.deepEqual(popularity.totals({ [key(0)]: { queens: 2, zip: 1 }, [key(6)]: { queens: 3 }, [key(7)]: { queens: 100 }, [key(-1)]: { zip: 9 }, junk: { zip: 9 } }, now, 7),
        { queens: 5, zip: 1 });
    assert.equal(popularity.totals({ [key(7)]: { queens: 100 } }, now, 30).queens, 100);
    assert.equal(popularity.inflated(10, 10), false);
    assert.equal(popularity.inflated(17, 10), false);
    assert.equal(popularity.inflated(18, 10), true);
    assert.equal(popularity.inflated(5, 0), false);
    assert.equal(popularity.inflated(6, 0), true);

    // ---- Loading and the hour-long cache -------------------------------------------------
    const kept = {};
    const local = { getItem: k => kept[k] ?? null, setItem: (k, value) => { kept[k] = value; } };
    let reads = 0, answer = { [key(0)]: { queens: 3 } }, status = 200;
    const read2 = async () => { reads++; return { ok: status === 200, json: async () => answer }; };
    const args = { database: 'https://db.example/', now, storage: local, fetch: read2 };
    assert.equal(popularity.cached(args), null);
    assert.deepEqual(await popularity.load(args), answer);
    assert.deepEqual(popularity.cached(args), answer);
    assert.deepEqual(await popularity.load({ ...args, now: now + 59 * 60_000 }), answer);
    assert.equal(reads, 1);
    assert.equal(popularity.cached({ ...args, database: 'https://other.example/' }), null);
    answer = null; // no plays yet
    assert.deepEqual(await popularity.load({ ...args, now: now + 61 * 60_000 }), {});
    assert.equal(reads, 2);
    status = 500;
    assert.equal(await popularity.load({ ...args, now: now + 3 * 3_600_000 }), null);
    assert.equal(await popularity.load({ ...args, now: now + 4 * 3_600_000, fetch: async () => { throw new TypeError('offline'); } }), null);
    // A new Taipei day starts a fresh read even within the hour.
    status = 200; answer = { [key(-1)]: { zip: 1 } };
    await popularity.load({ ...args, now: Date.parse('2026-12-14T15:30:00Z') });
    assert.equal(popularity.cached({ ...args, now: Date.parse('2026-12-14T16:10:00Z') }), null);

    console.log('PASS: play counter games match the stats model, launcher and game pages; today-only day keys, '
        + 'bounded reads, browser counter (retries, tidying, page accounts), scores, dashboard flag and cache.');
})().catch(error => { console.error(error); process.exit(1); });
