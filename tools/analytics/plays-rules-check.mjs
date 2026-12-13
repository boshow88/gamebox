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
const DAY = '2026-12-14';
const db = uid => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).database();
const vote = (uid, { day = DAY, game = 'queens', as = uid, by = { '.sv': { increment: 1 } } } = {}) => db(as).ref().update({
    ['plays/' + day + '/' + game]: by,
    ['voters/' + day + '/' + game + '/' + uid]: true,
});
const count = async (day = DAY, game = 'queens') => (await db('reader').ref('plays/' + day + '/' + game).once('value')).val();

try {
    await env.clearDatabase();

    // One per identity, per game, per day.
    await assertSucceeds(vote('a'));
    await assertFails(vote('a'));
    await assertSucceeds(vote('b'));
    assert.equal(await count(), 2);
    await assertSucceeds(vote('a', { game: 'prime_zuma' }));
    await assertSucceeds(vote('a', { day: '2026-12-15' }));
    assert.equal(await count(), 2);

    // Anyone may read the counts; nobody may read who counted.
    assert.deepEqual((await db(null).ref('plays').once('value')).val(),
        { [DAY]: { queens: 2, prime_zuma: 1 }, '2026-12-15': { queens: 1 } });
    await assertSucceeds(db(null).ref('plays').orderByKey().startAt('2026-12-01').endAt(DAY).once('value'));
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
    // Nothing is taken away or replaced.
    await assertFails(db('a').ref('plays/' + DAY + '/queens').remove());
    await assertFails(db('a').ref('plays/' + DAY).remove());
    await assertFails(db('a').ref('voters/' + DAY + '/queens/a').remove());
    await assertFails(db('a').ref('plays/' + DAY).set({ queens: 3 }));
    assert.equal(await count(), 2);

    // Known games and real dates only; every game of the stats model can be counted.
    await assertFails(vote('c', { game: 'birthday' }));
    await assertFails(vote('c', { game: 'queens_x' }));
    await assertFails(vote('c', { day: '2026-13-01' }));
    await assertFails(vote('c', { day: 'today' }));
    for (const game of model.GAMES) await assertSucceeds(vote('every', { game: game.key }));

    // The daily cap.
    await env.withSecurityRulesDisabled(context => context.database().ref('plays/' + DAY + '/tango').set(popularity.DAILY_CAP - 1));
    await assertSucceeds(vote('x', { game: 'tango' }));
    await assertFails(vote('y', { game: 'tango' }));
    assert.equal(await count(DAY, 'tango'), popularity.DAILY_CAP);

    // The browser's counter end to end: a real anonymous account from the Auth emulator,
    // the REST write the page sends, and the read the launcher makes.
    await env.clearDatabase();
    const now = Date.parse('2026-12-14T03:00:00Z');
    const database = 'http://' + host + ':' + port + '/';
    const browser = () => {
        const store = {};
        return client.createPlayCounter({
            database, ns: NS, auth: 'http://' + authHost + '/', apiKey: 'demo-key', now: () => now,
            storage: (key, value) => (value === undefined ? (store[key] ?? null) : (store[key] = value)),
        });
    };
    const one = browser(), two = browser();
    assert.equal(await one.count('queens'), 'counted');
    assert.equal(await one.count('queens'), 'already');
    assert.equal(await one.count('zip'), 'counted');
    assert.equal(await two.count('queens'), 'counted');
    assert.equal(await browser().count('birthday'), 'refused');
    // A page already signed in counts under that account, once, like anyone else.
    const signUp = await (await fetch('http://' + authHost + '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'member@example.com', password: 'secret-123', returnSecureToken: true }),
    })).json();
    const memberStore = {};
    const member = client.createPlayCounter({
        database, ns: NS, auth: 'http://' + authHost + '/', apiKey: 'demo-key', now: () => now,
        storage: (key, value) => (value === undefined ? (memberStore[key] ?? null) : (memberStore[key] = value)),
        account: async () => ({ uid: signUp.localId, token: signUp.idToken }),
    });
    assert.equal(await member.count('zip'), 'counted');
    assert.equal(memberStore['gamebox:plays-identity'], undefined, 'no account of its own');
    await assertFails(vote(signUp.localId, { game: 'zip' }));
    const plays = await popularity.load({ database, ns: NS, now, storage: { getItem: () => null, setItem() {} } });
    assert.deepEqual(plays, { [DAY]: { queens: 2, zip: 2 } });
    const scores = popularity.scores(plays, now);
    assert.equal(scores.queens, scores.zip);

    console.log('PASS: demo RTDB play counters: one per identity per game per day, exactly +1 with a fresh private mark, '
        + 'public counts and private voters, known games and dates, daily cap, nothing removed; real anonymous REST flow '
        + 'and the launcher read. No production rules were deployed.');
} finally {
    await env.cleanup();
}
