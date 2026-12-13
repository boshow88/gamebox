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

    // Every launcher card can be counted and ranked.
    const launcherPages = [...read('js/launcher.js').matchAll(/href: '(\.\/games\/[a-z0-9-]+\.html)'/g)].map(match => match[1]);
    assert.ok(launcherPages.length >= model.GAMES.length - 1, 'launcher cards were not found in js/launcher.js');
    for (const href of launcherPages) {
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
    assert.ok(counter['.write'].includes('newData.val() <= ' + popularity.DAILY_CAP), 'daily cap');
    assert.ok(counter['.write'].includes('newData.val() === (data.exists() ? data.val() : 0) + 1'), 'exactly one more');
    assert.ok(counter['.write'].includes("!root.child('voters/' + $day + '/' + $game + '/' + auth.uid).exists()"), 'one per identity');
    assert.equal(rules.plays['.read'], true);
    assert.equal(rules['.read'], false, 'voters stay private');
    assert.equal(rules.voters['.read'], undefined, 'voters stay private');
    assert.ok(read('index.html').includes('<script src="./js/game-popularity.js"></script>'));
    assert.ok(read('index.html').includes('<option value="popular">'));

    // ---- The write -----------------------------------------------------------------
    assert.deepEqual(client.playsUpdate('2026-12-14', 'prime-zuma', 'uid1'), {
        'plays/2026-12-14/prime_zuma': { '.sv': { increment: 1 } },
        'voters/2026-12-14/prime_zuma/uid1': true
    });

    // ---- The browser's counter -----------------------------------------------------
    let clock = Date.parse('2026-12-14T03:00:00Z'); // 11:00 in Taipei
    const store = {};
    const storage = (key, value) => (value === undefined ? (store[key] ?? null) : (store[key] = value));
    const calls = [];
    let online = true, refuse = false, signUps = 0;
    const fetch = async (url, init) => {
        url = String(url);
        calls.push({ url, init });
        if (!online) throw new TypeError('offline');
        if (url.includes('accounts:signUp')) {
            signUps++;
            return { ok: true, json: async () => ({ localId: 'anon' + signUps, idToken: 'id' + signUps, refreshToken: 'r' + signUps, expiresIn: '3600' }) };
        }
        if (url.includes('securetoken')) {
            assert.equal(init.body, 'grant_type=refresh_token&refresh_token=r1');
            return { ok: true, json: async () => ({ user_id: 'anon1', id_token: 'id1b', refresh_token: 'r1', expires_in: '3600' }) };
        }
        return { ok: !refuse, status: refuse ? 401 : 204 };
    };
    const counterOf = () => client.createPlayCounter({
        database: 'https://db.example/', apiKey: 'KEY', storage, fetch, now: () => clock
    });
    const plays = counterOf();
    assert.equal(await plays.count('queens'), 'counted');
    assert.equal(calls[0].url, 'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=KEY');
    const patch = new URL(calls[1].url);
    assert.equal(patch.origin + patch.pathname, 'https://db.example/.json');
    assert.equal(patch.searchParams.get('auth'), 'id1');
    assert.equal(patch.searchParams.get('print'), 'silent');
    assert.equal(calls[1].init.method, 'PATCH');
    assert.deepEqual(JSON.parse(calls[1].init.body), client.playsUpdate('2026-12-14', 'queens', 'anon1'));
    // Once per game per day from this browser, without asking the server again.
    assert.equal(await plays.count('queens'), 'already');
    assert.equal(calls.length, 2);
    // Another game reuses the identity.
    assert.equal(await counterOf().count('sudoku'), 'counted');
    assert.equal(calls.length, 3);
    assert.equal(signUps, 1);
    // Next Taipei day, an hour and more later: the token is refreshed, same identity.
    clock = Date.parse('2026-12-14T16:30:00Z');
    assert.equal(await plays.count('queens'), 'counted');
    assert.ok(calls[3].url.startsWith('https://securetoken.googleapis.com/v1/token?key=KEY'));
    assert.equal(new URL(calls[4].url).searchParams.get('auth'), 'id1b');
    assert.ok(calls[4].init.body.includes('plays/2026-12-15/queens'));
    assert.equal(signUps, 1);
    // Refused by the rules, or offline: reported, never thrown, and not retried that day.
    refuse = true;
    assert.equal(await plays.count('zip'), 'refused');
    refuse = false;
    online = false;
    assert.equal(await plays.count('hashi'), 'failed');
    assert.equal(await plays.count('hashi'), 'already');
    online = true;
    // A page already signed in (a member, or a guest with an anonymous account) counts
    // under that account and makes no account of its own.
    calls.length = 0;
    const blank = () => { const kept = {}; return (key, value) => (value === undefined ? (kept[key] ?? null) : (kept[key] = value)); };
    const member = client.createPlayCounter({
        database: 'https://db.example/', apiKey: 'KEY', storage: blank(), fetch, now: () => clock,
        account: async () => ({ uid: 'member1', token: 'memberToken' })
    });
    assert.equal(await member.count('queens'), 'counted');
    assert.equal(calls.length, 1);
    assert.equal(new URL(calls[0].url).searchParams.get('auth'), 'memberToken');
    assert.deepEqual(JSON.parse(calls[0].init.body), client.playsUpdate('2026-12-15', 'queens', 'member1'));
    // No page account, or one that cannot give a token: the browser's own anonymous account.
    for (const account of [async () => null, async () => { throw new Error('auth unavailable'); }, async () => ({ uid: 'x' })]) {
        calls.length = 0;
        const before = signUps;
        const guest = client.createPlayCounter({ database: 'https://db.example/', apiKey: 'KEY', storage: blank(), fetch, now: () => clock, account });
        assert.equal(await guest.count('queens'), 'counted');
        assert.equal(signUps, before + 1);
        assert.ok(calls[0].url.includes('accounts:signUp'));
    }
    // Emulators: their own auth host and database name.
    const emulated = client.createPlayCounter({
        database: 'http://127.0.0.1:9008/', ns: 'demo-gamebox', auth: 'http://127.0.0.1:9099/',
        apiKey: 'KEY', storage: (key, value) => (value === undefined ? null : value), fetch, now: () => clock
    });
    calls.length = 0;
    assert.equal(await emulated.count('tango'), 'counted');
    assert.equal(calls[0].url, 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=KEY');
    assert.equal(new URL(calls[1].url).searchParams.get('ns'), 'demo-gamebox');

    // ---- Scores ----------------------------------------------------------------------
    const now = Date.parse('2026-12-14T03:00:00Z');
    assert.equal(popularity.taipeiDay(Date.parse('2026-12-14T16:00:00Z')), '2026-12-15');
    const url = new URL(popularity.playsUrl('https://db.example/', now));
    assert.equal(url.origin + url.pathname, 'https://db.example/plays.json');
    assert.equal(url.searchParams.get('orderBy'), '"$key"');
    assert.equal(url.searchParams.get('startAt'), '"2026-12-01"');
    assert.equal(url.searchParams.get('endAt'), '"2026-12-14"');
    assert.equal(new URL(popularity.playsUrl('http://127.0.0.1:9008/', now, 'demo')).searchParams.get('ns'), 'demo');

    const weights = days => Array.from({ length: days }, (_, age) => 0.5 ** (age / 7)).reduce((a, b) => a + b, 0);
    const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' != ' + expected);
    // The same plays a week ago count half as much as today's.
    let s = popularity.scores({ '2026-12-14': { queens: 10 }, '2026-12-07': { sudoku: 10 } }, now);
    close(s.queens, 10 / weights(14));
    close(s.sudoku, 5 / weights(14));
    // Days outside the window, future days, and anything that is not a count are ignored.
    s = popularity.scores({
        '2026-11-30': { queens: 1000 }, '2026-12-20': { queens: 1000 }, 'junk': { queens: 1000 },
        '2026-12-14': { queens: 2, zip: 'x', hashi: -3, tango: 0 }, '2026-12-13': null
    }, now);
    assert.deepEqual(Object.keys(s), ['queens']);
    close(s.queens, 2 / weights(14));
    // A game released two days ago is averaged over at least three days, then over its days out.
    const releases = { tangle: '2026-12-12T15:00:00Z', beam: '2026-12-08T00:00:00Z', zip: '2026-10-01T00:00:00Z' };
    s = popularity.scores({ '2026-12-14': { tangle: 6, beam: 6, zip: 6 } }, now, releases);
    close(s.tangle, 6 / weights(3)); // released 23:00 on 12-12 in Taipei: days 12, 13, 14
    close(s.beam, 6 / weights(7));
    close(s.zip, 6 / weights(14));
    // A steady new game outranks an old game with the same daily plays only by rounding, not by its age.
    const steady = {};
    for (let age = 0; age < 14; age++) steady[popularity.taipeiDay(now - age * 86_400_000)] = age < 4 ? { tangle: 5, zip: 5 } : { zip: 5 };
    s = popularity.scores(steady, now, { tangle: '2026-12-11T00:00:00Z' });
    close(s.tangle, 5);
    close(s.zip, 5);

    // ---- Loading and the hour-long cache -------------------------------------------------
    const kept = {};
    const local = { getItem: key => kept[key] ?? null, setItem: (key, value) => { kept[key] = value; } };
    let reads = 0, answer = { '2026-12-14': { queens: 3 } }, status = 200;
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
    status = 200; answer = { '2026-12-15': { zip: 1 } };
    await popularity.load({ ...args, now: Date.parse('2026-12-14T15:30:00Z') });
    assert.equal(popularity.cached({ ...args, now: Date.parse('2026-12-14T16:10:00Z') }), null);

    console.log('PASS: play counter games match the stats model, launcher and game pages; browser counter, scores and cache.');
})().catch(error => { console.error(error); process.exit(1); });
