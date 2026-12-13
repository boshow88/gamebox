/*
 * The public play counters (plays/<day>/<game>) under the actual database.rules.json,
 * on demo emulators only: Realtime Database for the rules, Auth for the browser's
 * real anonymous-account flow (js/site-analytics.js createPlayCounter) over REST.
 *
 *   emulators:exec --config firebase.json --only database,auth --project demo-gamebox \
 *     "node tools/analytics/plays-rules-check.mjs"
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const local = ['127.0.0.1', 'localhost', '::1'];
const [host, port] = (process.env.FIREBASE_DATABASE_EMULATOR_HOST || '').split(':');
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '';
if (!local.includes(host) || !local.includes(authHost.split(':')[0])) {
    throw new Error('Use emulators:exec --project demo-gamebox --only database,auth');
}
const require = createRequire(new URL('../../.cache/feedback-tests/package.json', import.meta.url));
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const own = createRequire(import.meta.url);
const client = own('../../js/site-analytics.js');
const popularity = own('../../js/game-popularity.js');
const model = own('../../js/site-stats-model.js');

const NS = 'demo-gamebox';
const env = await initializeTestEnvironment({ projectId: NS, database: {
    host, port: Number(port), rules: readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8'),
} });
// The rules only take today's key, from the server clock: stay clear of Taipei midnight.
const DAY_MS = 86_400_000;
while ((Date.now() + 28_800_000) % DAY_MS > DAY_MS - 20_000) await new Promise(resolve => setTimeout(resolve, 1000));
const DAY = client.playsDay(Date.now());
const back = days => String(Number(DAY) - days * DAY_MS);
const db = uid => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).database();
const vote = (uid, { day = DAY, game = 'queens', as = uid, by = { '.sv': { increment: 1 } } } = {}) => db(as).ref().update({
    ['plays/' + day + '/' + game]: by,
    ['voters/' + day + '/' + game + '/' + uid]: true,
});
const peek = async path => { let value; await env.withSecurityRulesDisabled(async context => { value = (await context.database().ref(path).once('value')).val(); }); return value; };
const count = (day = DAY, game = 'queens') => peek('plays/' + day + '/' + game);

try {
    await env.clearDatabase();

    // One per account, per game, per day.
    await assertSucceeds(vote('a'));
    await assertFails(vote('a'));
    await assertSucceeds(vote('b'));
    assert.equal(await count(), 2);
    await assertSucceeds(vote('a', { game: 'prime_zuma' }));

    // Today only, by the server's clock: no other day, nor any other kind of key.
    for (const day of [back(1), back(-1), back(400), back(0.5), '2026-12-14', 'today', DAY + '0']) {
        await assertFails(vote('c', { day }));
    }
    assert.equal(await peek('plays/' + back(1)), null);

    // Anyone may read the latest days, at most 31 at a time; nobody may read who counted.
    assert.deepEqual((await db(null).ref('plays').orderByKey().limitToLast(14).once('value')).val(), { [DAY]: { queens: 2, prime_zuma: 1 } });
    await assertSucceeds(db(null).ref('plays').orderByKey().limitToLast(31).once('value'));
    await assertFails(db(null).ref('plays').orderByKey().limitToLast(32).once('value'));
    await assertFails(db(null).ref('plays').orderByKey().startAt(back(13)).once('value'));
    await assertFails(db(null).ref('plays').once('value'));
    await assertFails(db(null).ref('plays/' + DAY).once('value'));
    await assertFails(db('a').ref('voters').once('value'));
    await assertFails(db('a').ref('voters/' + DAY + '/queens/a').once('value'));
    await assertFails(db('a').ref().once('value'));

    // Only exactly one more, only with a new mark of one's own, never alone.
    await assertFails(vote(null, { as: null }));
    await assertFails(vote('c', { as: 'd' }));
    await assertFails(vote('c', { by: { '.sv': { increment: 2 } } }));
    await assertFails(vote('c', { by: 100 }));
    await assertFails(db('c').ref('plays/' + DAY + '/queens').set(3));
    await assertFails(db('c').ref('plays/' + DAY + '/queens').set({ '.sv': { increment: 1 } }));
    await assertFails(db('c').ref('voters/' + DAY + '/queens/c').set(true));
    await assertFails(db('c').ref().update({ ['plays/' + DAY + '/queens']: { '.sv': { increment: 1 } }, ['voters/' + DAY + '/queens/c']: 'yes' }));
    await assertFails(db('c').ref().update({ ['plays/' + DAY + '/queens']: { '.sv': { increment: 1 } }, ['voters/' + DAY + '/zip/c']: true }));
    // Someone already counted cannot pay for another one with the same mark.
    await assertFails(db('a').ref().update({ ['plays/' + DAY + '/queens']: { '.sv': { increment: 1 } }, ['voters/' + DAY + '/queens/a']: true }));
    // Counts are never taken away or replaced.
    await assertFails(db('a').ref('plays/' + DAY + '/queens').remove());
    await assertFails(db('a').ref('plays/' + DAY).remove());
    await assertFails(db('a').ref('plays/' + DAY).set({ queens: 3 }));
    assert.equal(await count(), 2);

    // Marks from before yesterday may be deleted by anyone signed in; nothing newer, nothing else.
    await env.withSecurityRulesDisabled(context => context.database().ref('voters').update({
        [back(1)]: { queens: { a: true } }, [back(2)]: { queens: { a: true } }, [back(9)]: { zip: { b: true } },
    }));
    await assertFails(db('a').ref('voters/' + DAY).remove());
    await assertFails(db('a').ref('voters/' + DAY + '/queens/a').remove());
    await assertFails(db('a').ref('voters/' + back(1)).remove());
    await assertFails(db(null).ref('voters/' + back(2)).remove());
    await assertFails(db('a').ref('voters/' + back(2)).set({ queens: { a: true, z: true } }));
    await assertFails(db('a').ref('voters/' + back(2) + '/queens/z').set(true));
    await assertFails(db('a').ref('voters/junk').remove());
    await assertSucceeds(db('a').ref().update({ ['voters/' + back(2)]: null, ['voters/' + back(9)]: null, ['voters/' + back(5)]: null }));
    assert.equal(await peek('voters/' + back(2)), null);
    assert.equal(await peek('voters/' + back(9)), null);
    assert.deepEqual(await peek('voters/' + back(1)), { queens: { a: true } });
    assert.deepEqual(await peek('voters/' + DAY + '/queens'), { a: true, b: true });

    // Known games only; every game of the stats model can be counted.
    await assertFails(vote('c', { game: 'birthday' }));
    await assertFails(vote('c', { game: 'queens_x' }));
    for (const game of model.GAMES) await assertSucceeds(vote('every', { game: game.key }));

    // The daily cap.
    await env.withSecurityRulesDisabled(context => context.database().ref('plays/' + DAY + '/tango').set(popularity.DAILY_CAP - 1));
    await assertSucceeds(vote('x', { game: 'tango' }));
    await assertFails(vote('y', { game: 'tango' }));
    assert.equal(await count(DAY, 'tango'), popularity.DAILY_CAP);

    // The browser's counter end to end: a real anonymous account from the Auth emulator,
    // the REST writes the page sends (the count, then tidying old marks) and the reads
    // the launcher and the dashboard make.
    await env.clearDatabase();
    await env.withSecurityRulesDisabled(context => context.database().ref('voters/' + back(3)).set({ zip: { old: true } }));
    const database = 'http://' + host + ':' + port + '/';
    const browser = (account) => {
        const store = {};
        return client.createPlayCounter({
            database, ns: NS, auth: 'http://' + authHost + '/', apiKey: 'demo-key', account,
            storage: (key, value) => (value === undefined ? (store[key] ?? null) : (store[key] = value)),
        });
    };
    const one = browser(), two = browser();
    assert.equal(await one.count('queens'), 'counted');
    assert.equal(await peek('voters/' + back(3)), null, 'tidied');
    assert.equal(await one.count('queens'), 'already');
    assert.equal(await one.count('zip'), 'counted');
    assert.equal(await two.count('queens'), 'counted');
    assert.equal(await browser().count('birthday'), 'refused');
    // A page already signed in counts under that account, once, like anyone else.
    const signUp = await (await fetch('http://' + authHost + '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'member@example.com', password: 'secret-123', returnSecureToken: true }),
    })).json();
    const member = browser(async () => ({ uid: signUp.localId, token: signUp.idToken }));
    assert.equal(await member.count('zip'), 'counted');
    await assertFails(vote(signUp.localId, { game: 'zip' }));
    const plays = await popularity.load({ database, ns: NS, storage: { getItem: () => null, setItem() {} } });
    assert.deepEqual(plays, { [DAY]: { queens: 2, zip: 2 } });
    assert.equal(popularity.scores(plays, Date.now()).queens, popularity.scores(plays, Date.now()).zip);
    const wide = await fetch(popularity.playsUrl(database, NS, 31));
    assert.equal(wide.status, 200);
    assert.equal((await fetch(popularity.playsUrl(database, NS, 32))).status, 401);
    assert.equal((await fetch(new URL('plays.json?ns=' + NS, database))).status, 401);

    console.log('PASS: demo RTDB play counters: today only by the server clock, one per account per game per day, '
        + 'exactly +1 with a fresh private mark, reads of at most 31 days, private marks deleted only before yesterday, '
        + 'known games, daily cap; real anonymous and signed-in REST flows with tidying, launcher and dashboard reads. '
        + 'No production rules were deployed.');
} finally {
    await env.cleanup();
}
