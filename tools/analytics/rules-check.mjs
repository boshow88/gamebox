/* Site statistics rules, run against the Firestore emulator only; see docs/DEBUG.md.
 * Browsers write through the Firestore REST API exactly as js/site-analytics.js does. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const local = createRequire(import.meta.url);
const client = local('../../js/site-analytics.js');
const require = createRequire(new URL('../../.cache/feedback-tests/package.json', import.meta.url));
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const sdk = require('firebase/firestore');
sdk.setLogLevel('silent');
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Run with firebase emulators:exec --project demo-gamebox --only firestore');

const project = 'demo-gamebox';
const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
const env = await initializeTestEnvironment({ projectId: project, firestore: {
    host, port: Number(port), rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'),
} });
const commitUrl = 'http://' + process.env.FIRESTORE_EMULATOR_HOST + '/v1/projects/' + project + '/databases/(default)/documents:commit';
const today = client.taipeiDay(Date.now());
const yesterday = client.taipeiDay(Date.now() - 86_400_000);

async function commit(body) {
    const response = await fetch(commitUrl, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
    return response.status;
}
const stats = (counts, page = 'queens', cohort = 'guest', day = today) => client.statsCommit(project, day, page, cohort, counts);
function edit(body, change) {
    const copy = structuredClone(body);
    change(copy.writes[0]);
    return copy;
}
const increment = (fieldPath, value) => ({ fieldPath, increment: { integerValue: String(value) } });
async function seeded(path, data) {
    await env.withSecurityRulesDisabled(context => sdk.setDoc(sdk.doc(context.firestore(), path), data));
}
async function read(path) {
    let data;
    await env.withSecurityRulesDisabled(async context => { data = (await sdk.getDoc(sdk.doc(context.firestore(), path))).data(); });
    return data;
}

const admin = env.authenticatedContext('admin', { email: 'admin@example.com', email_verified: true, firebase: { sign_in_provider: 'google.com' } }).firestore();
const player = env.authenticatedContext('player', { email: 'player@example.com', email_verified: true, firebase: { sign_in_provider: 'google.com' } }).firestore();
const visitor = env.unauthenticatedContext().firestore();

try {
    await env.clearFirestore();
    await seeded('config/admins', { members: { 'admin@example.com': { name: 'Admin' } } });

    // Visitors add counters without signing in; every write adds exactly 1 to `writes`.
    assert.equal(await commit(stats({ v: 3, n: 1, w: 1 })), 200);
    assert.equal(await commit(stats({ s: 2, c: 1, t: 90, k: 1 })), 200);
    assert.equal(await commit(stats({ v: 1 }, 'prime-zuma', 'signed')), 200);
    assert.equal(await commit(stats({ v: 1 }, 'home', 'unknown')), 200);
    let data = await read('siteStats/' + today);
    assert.equal(data.writes, 4);
    assert.deepEqual(data.queens.guest, { v: 3, n: 1, w: 1, s: 2, c: 1, t: 90, k: 1 });
    assert.equal(data.prime_zuma.signed.v, 1);

    // Only today, known pages, one page and one cohort per write, bounded steps.
    const valid = stats({ v: 1 });
    for (const [label, body] of [
        ['yesterday', stats({ v: 1 }, 'queens', 'guest', yesterday)],
        ['tomorrow', stats({ v: 1 }, 'queens', 'guest', client.taipeiDay(Date.now() + 86_400_000))],
        ['unknown page', edit(valid, w => { w.update.fields.page.stringValue = 'fuse'; w.updateTransforms[1].fieldPath = 'fuse.guest.v'; })],
        ['page mismatch', edit(valid, w => { w.updateTransforms[1].fieldPath = 'zip.guest.v'; })],
        ['two pages', edit(valid, w => { w.updateTransforms.push(increment('zip.guest.v', 1)); })],
        ['two cohorts', edit(valid, w => { w.updateTransforms.push(increment('queens.signed.v', 1)); })],
        ['unknown cohort', edit(valid, w => { w.update.fields.cohort.stringValue = 'admin'; w.updateTransforms[1].fieldPath = 'queens.admin.v'; })],
        ['step too large', edit(valid, w => { w.updateTransforms[1] = increment('queens.guest.v', 21); })],
        ['time step too large', edit(valid, w => { w.updateTransforms[1] = increment('queens.guest.t', 7201); })],
        ['negative step', edit(valid, w => { w.updateTransforms[1] = increment('queens.guest.v', -1); })],
        ['unknown metric', edit(valid, w => { w.updateTransforms[1] = increment('queens.guest.x', 1); })],
        ['writes + 2', edit(valid, w => { w.updateTransforms[0] = increment('writes', 2); })],
        ['writes unchanged', edit(valid, w => { w.updateTransforms.shift(); })],
        ['extra field', edit(valid, w => { w.update.fields.note = { stringValue: 'hi' }; w.updateMask.fieldPaths.push('note'); })],
        ['overwrite counter', edit(valid, w => { w.update.fields.queens = { mapValue: { fields: { guest: { mapValue: { fields: { v: { integerValue: '1' } } } } } } }; w.updateMask.fieldPaths.push('queens.guest.v'); w.updateTransforms.splice(1); })],
    ]) assert.equal(await commit(body), 403, label);
    assert.equal((await read('siteStats/' + today)).writes, 4);
    assert.equal(await read('siteStats/' + yesterday), undefined);

    // The daily cap: the 8,000th write is accepted, the next one refused.
    await seeded('siteStats/' + today, { writes: 7999 });
    assert.equal(await commit(stats({ v: 1 })), 200);
    assert.equal(await commit(stats({ v: 1 })), 403);
    assert.equal((await read('siteStats/' + today)).writes, 8000);

    // Only admins read, one bounded query at a time; nobody deletes.
    const day = (db, id = today) => sdk.doc(db, 'siteStats', id);
    const range = (db, size) => sdk.query(sdk.collection(db, 'siteStats'),
        sdk.where(sdk.documentId(), '>=', yesterday), sdk.where(sdk.documentId(), '<=', today), sdk.limit(size));
    await assertFails(sdk.getDoc(day(visitor)));
    await assertFails(sdk.getDoc(day(player)));
    await assertSucceeds(sdk.getDoc(day(admin)));
    await assertSucceeds(sdk.getDocs(range(admin, 31)));
    await assertFails(sdk.getDocs(range(admin, 32)));
    await assertFails(sdk.getDocs(range(player, 31)));
    await assertFails(sdk.deleteDoc(day(admin)));
    await assertFails(sdk.setDoc(day(admin), { writes: 0 }));

    // Front-end errors: one counted message per key, capped at 500 writes a day.
    const error = client.errorCommit(project, today, 'queens', 'TypeError: boom @ game.js:12');
    const key = error.writes[0].update.fields.key.stringValue;
    assert.equal(await commit(error), 200);
    assert.equal(await commit(error), 200);
    assert.equal(await commit(client.errorCommit(project, today, 'home', 'Another')), 200);
    data = await read('siteErrors/' + today);
    assert.equal(data.writes, 3);
    assert.equal(data[key].n, 2);
    assert.equal(data[key].p, 'queens');
    for (const [label, body] of [
        ['yesterday', client.errorCommit(project, yesterday, 'queens', 'Boom')],
        ['too long', client.errorCommit(project, today, 'queens', 'x'.repeat(201))],
        ['empty', client.errorCommit(project, today, 'queens', '')],
        ['unknown page', client.errorCommit(project, today, 'nowhere', 'Boom')],
        ['changed message', edit(error, w => { w.update.fields[key].mapValue.fields.m.stringValue = 'Rewritten'; })],
        ['count + 2', edit(error, w => { w.updateTransforms[1] = increment(key + '.n', 2); })],
        ['client time', edit(error, w => { w.updateTransforms.pop(); w.update.fields[key].mapValue.fields.t = { integerValue: '1' }; w.updateMask.fieldPaths.push(key + '.t'); })],
        ['bad key', edit(error, w => { w.update.fields.key.stringValue = 'writes'; })],
    ]) assert.equal(await commit(body), 403, label);
    await assertFails(sdk.getDoc(sdk.doc(visitor, 'siteErrors', today)));
    await assertSucceeds(sdk.getDoc(sdk.doc(admin, 'siteErrors', today)));
    await seeded('siteErrors/' + today, { writes: 499 });
    assert.equal(await commit(error), 200);
    assert.equal(await commit(error), 403);

    console.log('site statistics rules passed');
} finally {
    await env.cleanup();
}
