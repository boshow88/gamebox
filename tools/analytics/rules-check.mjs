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

async function commit(body, token) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(commitUrl, { method: 'POST', body: JSON.stringify(body), headers });
    return response.status;
}
// The emulator accepts unsigned ID tokens.
function idToken(uid, provider = 'google.com', claims = {}) {
    const part = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    return part({ alg: 'none', typ: 'JWT' }) + '.' + part({
        iss: 'https://securetoken.google.com/' + project, aud: project, sub: uid, user_id: uid,
        iat: now, exp: now + 3600, auth_time: now, firebase: { sign_in_provider: provider }, ...claims
    }) + '.';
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
    await seeded('members/admin', { email: 'admin@example.com', name: 'Admin', role: 'admin' });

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

    // Visit details: their own write under `visit`, one cohort, bounded steps, same daily count.
    const visitWrite = (counts, cohort = 'guest') => client.visitCommit(project, today, cohort, counts);
    const allDetails = { rd: 1, rl: 1, rf: 1, ri: 1, rs: 1, ro: 1, di: 1, da: 1, dw: 1, dc: 1, dx: 1, na: 1, li: 1 };
    assert.equal(await commit(visitWrite({ rl: 1, di: 1, na: 1 })), 200);
    assert.equal(await commit(visitWrite(allDetails)), 200, 'every visit detail');
    assert.equal(await commit(visitWrite({ ...allDetails, li: 0 }, 'signed')), 200, 'every visit detail but sign-ins, signed in');
    data = await read('siteStats/' + today);
    assert.equal(data.writes, 7);
    assert.deepEqual(data.visit.guest, { ...allDetails, rl: 2, di: 2, na: 2 });
    const okVisit = visitWrite({ rd: 1 });
    for (const [label, body] of [
        ['visit step too large', edit(okVisit, w => { w.updateTransforms[1] = increment('visit.guest.rd', 6); })],
        ['visit negative step', edit(okVisit, w => { w.updateTransforms[1] = increment('visit.guest.rd', -1); })],
        ['visit unknown metric', edit(okVisit, w => { w.updateTransforms[1] = increment('visit.guest.v', 1); })],
        ['visit two cohorts', edit(okVisit, w => { w.updateTransforms.push(increment('visit.signed.rd', 1)); })],
        ['visit cohort mismatch', edit(okVisit, w => { w.update.fields.cohort.stringValue = 'signed'; })],
        ['visit with page counters', edit(okVisit, w => { w.updateTransforms.push(increment('queens.guest.v', 1)); })],
        ['visit with a variant', edit(okVisit, w => { w.update.fields.variant.stringValue = 'easy_7'; })],
        ['page write touching visit', edit(valid, w => { w.updateTransforms.push(increment('visit.guest.rd', 1)); })],
        ['sign-in outside guest', visitWrite({ li: 1 }, 'signed')],
        ['visit page with page counters', edit(okVisit, w => { w.update.fields.page.stringValue = 'queens'; })],
    ]) assert.equal(await commit(body), 403, label);
    assert.equal((await read('siteStats/' + today)).writes, 7);

    // The daily cap: the 8,000th write is accepted, the next one refused.
    await seeded('siteStats/' + today, { writes: 7999 });
    assert.equal(await commit(stats({ v: 1 })), 200);
    assert.equal(await commit(stats({ v: 1 })), 403);
    assert.equal(await commit(visitWrite({ rd: 1 })), 403, 'visit details share the cap');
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

    // New metrics and one difficulty/size variant per write, in the same document.
    await env.clearFirestore();
    await seeded('members/admin', { email: 'admin@example.com', name: 'Admin', role: 'admin' });
    const full = { v: 1, n: 1, w: 1, s: 1, c: 1, t: 60, k: 1, e: 1, q1: 1, q2: 1, q3: 1, nm: 1, nz: 1, u: 1, f: 1,
        b1: 1, b7: 1, oc: 1, os: 1, or: 1, l: 1500, ln: 1 };
    assert.equal(await commit(stats(full)), 200);
    const variant = (name, counts = { s: 1, e: 1 }, page = 'queens') => client.statsCommit(project, today, page, 'guest', { s: 1 }, name, counts);
    assert.equal(await commit(variant('hard_11')), 200);
    assert.equal(await commit(variant('easy_7', { s: 1 })), 200);
    data = await read('siteStats/' + today);
    assert.equal(data.writes, 3);
    assert.deepEqual(data.queens.x, { hard_11: { s: 1, e: 1 }, easy_7: { s: 1 } });
    assert.equal(data.queens.guest.s, 3);
    assert.equal(data.queens.guest.l, 1500);
    const okVariant = variant('hard_11');
    for (const [label, body] of [
        ['load step too large', edit(stats({ l: 1 }), w => { w.updateTransforms[1] = increment('queens.guest.l', 600001); })],
        ['quit step too large', edit(stats({ q2: 1 }), w => { w.updateTransforms[1] = increment('queens.guest.q2', 21); })],
        ['variant step too large', edit(okVariant, w => { w.updateTransforms[2] = increment('queens.x.hard_11.s', 21); })],
        ['bad variant name', edit(okVariant, w => { w.update.fields.variant.stringValue = 'Hard!'; w.updateTransforms[2].fieldPath = 'queens.x.`Hard!`.s'; })],
        ['variant mismatch', edit(okVariant, w => { w.update.fields.variant.stringValue = 'easy_7'; })],
        ['two variants', edit(okVariant, w => { w.updateTransforms.push(increment('queens.x.easy_7.s', 1)); })],
        ['variant unannounced', edit(okVariant, w => { w.update.fields.variant.stringValue = ''; })],
        ['unknown variant metric', edit(okVariant, w => { w.updateTransforms[2] = increment('queens.x.hard_11.z', 1); })],
    ]) assert.equal(await commit(body), 403, label);
    const x = {};
    for (let index = 0; index < 40; index++) x['v' + index] = { s: 1 };
    const busy = { writes: 10 };
    for (const page of ['home', 'queens', 'prime_zuma', 'sudoku', 'darts', 'beam', 'zip', 'rune_stones', 'bullet_storm',
        'colour_ladder', 'guards', 'hashi', 'impressions', 'night_market', 'nonogram', 'patches', 'sleigh', 'sumbreak', 'tangle', 'tango', 'trash_toss', 'unshackle']) {
        busy[page] = { guest: { ...full }, signed: { ...full }, unknown: { ...full } };
    }
    busy.queens.x = x;
    await seeded('siteStats/' + today, busy);
    assert.equal(await commit(variant('v3')), 200);
    // Worst case for the rules' expression limit: every metric plus a variant, on a busy document.
    assert.equal(await commit(client.statsCommit(project, today, 'queens', 'guest', full, 'v4', { s: 1, e: 1 })), 200, 'every metric');
    assert.equal(await commit(variant('v40')), 403, 'more than 40 variants');

    // Members add only to their own totals, signed in, at most 40 writes a day.
    const ann = idToken('ann'), bob = idToken('bob');
    const mine = (counts, page = 'queens', uid = 'ann', day = today) => client.memberCommit(project, uid, day, page, counts);
    assert.equal(await commit(mine({ s: 1, t: 30 }), ann), 200);
    assert.equal(await commit(mine({ s: 1, e: 1 }, 'zip'), ann), 200);
    data = await read('memberStats/ann');
    assert.deepEqual(data.d, { [today]: 2 });
    assert.deepEqual([data.queens, data.zip], [{ s: 1, t: 30 }, { s: 1, e: 1 }]);
    assert.deepEqual(data.m, { [today.slice(0, 7)]: { queens: { s: 1, t: 30 }, zip: { s: 1, e: 1 } } });
    assert.ok(data.last.toMillis() > Date.now() - 60_000);
    const okMember = mine({ s: 1 });
    for (const [label, body, token] of [
        ['signed out', okMember, null],
        ['anonymous', okMember, idToken('ann', 'anonymous')],
        ['someone else', okMember, bob],
        ['yesterday', mine({ s: 1 }, 'queens', 'ann', yesterday), ann],
        ['home page', mine({ s: 1 }, 'home'), ann],
        ['step too large', edit(okMember, w => { w.updateTransforms[2] = increment('queens.s', 21); }), ann],
        ['unknown metric', edit(okMember, w => { w.updateTransforms[2] = increment('queens.v', 1); }), ann],
        ['another month', edit(okMember, w => { w.updateTransforms[3].fieldPath = 'm.`2020-01`.queens.s'; }), ann],
        ['another page this month', edit(okMember, w => { w.updateTransforms[3].fieldPath = w.updateTransforms[3].fieldPath.replace('queens', 'zip'); }), ann],
        ['month step too large', edit(okMember, w => { w.updateTransforms[3] = increment(w.updateTransforms[3].fieldPath, 21); }), ann],
        ['unknown month metric', edit(okMember, w => { w.updateTransforms[3].fieldPath = w.updateTransforms[3].fieldPath.replace(/s$/, 'v'); }), ann],
        ['page mismatch', edit(okMember, w => { w.updateTransforms[2] = increment('zip.s', 1); }), ann],
        ['day + 2', edit(okMember, w => { w.updateTransforms[0] = increment('d.`' + today + '`', 2); }), ann],
        ['client time', edit(okMember, w => { w.updateTransforms.splice(1, 1); }), ann],
        ['extra field', edit(okMember, w => { w.update.fields.name = { stringValue: 'x' }; w.updateMask.fieldPaths.push('name'); }), ann],
    ]) assert.equal(await commit(body, token), 403, label);
    // A member's visit touches only when they were here.
    const person = { email: 'cat@example.com', name: 'Cat', role: 'vip' }, cat = idToken('cat', 'google.com', { email: person.email, email_verified: true });
    assert.equal(await commit(client.seenCommit(project, 'cat'), cat), 403, 'no entry yet: the home page makes it');
    await seeded('members/cat', person);
    assert.equal(await commit(client.seenCommit(project, 'cat'), cat), 200);
    const { seen: first, ...untouched } = await read('members/cat');
    assert.deepEqual(untouched, person);
    assert.equal(await commit(client.seenCommit(project, 'cat'), cat), 200);
    const { seen: second, ...told } = await read('members/cat');
    assert.deepEqual(told, person);
    assert.ok(second.toMillis() > first.toMillis());
    assert.equal(await commit(client.seenCommit(project, 'cat'), ann), 403, 'someone else');
    // Records beaten, the longest round and the hour rounds began, for the month only.
    const all = (more, hour = 23) => client.memberCommit(project, 'bob', today, 'queens', { s: 2, t: 60, e: 2, ...more }, hour), month = today.slice(0, 7);
    assert.equal(await commit(all({ r: 1, x: 300 }), bob), 200, 'everything at once');
    assert.equal(await commit(all({ r: 1, x: 50 }, 0), bob), 200, 'another hour, a shorter round');
    data = (await read('memberStats/bob')).m[month];
    assert.deepEqual(data, { queens: { s: 4, t: 120, e: 4, r: 2, x: 300 }, h: { 0: 2, 23: 2 } });
    assert.equal(await commit(client.memberCommit(project, 'bob', today, 'zip', { s: 1 }), bob), 200, 'an older page, without the hour');
    const at = w => w.updateTransforms.find(item => item.fieldPath.includes('.h.'));
    for (const [label, body] of [
        ['no such hour', edit(all({}), w => { w.update.fields.hour.stringValue = '24'; at(w).fieldPath = 'm.`' + month + '`.h.`24`'; })],
        ['an hour not named', edit(all({}), w => { at(w).fieldPath = 'm.`' + month + '`.h.`5`'; })],
        ['hour step too large', edit(all({}), w => { at(w).increment.integerValue = '21'; })],
        ['round longer than a day', edit(all({ x: 9 }), w => { w.updateTransforms.find(item => item.maximum).maximum.integerValue = '86401'; })],
    ]) assert.equal(await commit(body, bob), 403, label);
    // Pages loaded before the monthly counters existed.
    assert.equal(await commit(edit(okMember, w => { w.updateTransforms.splice(3, 1); }), ann), 200, 'without months');
    await seeded('memberStats/ann', { d: { [today]: 39 } });
    assert.equal(await commit(okMember, ann), 200);
    assert.equal(await commit(okMember, ann), 403, 'member daily cap');
    const annDb = env.authenticatedContext('ann', { firebase: { sign_in_provider: 'google.com' } }).firestore();
    await assertSucceeds(sdk.getDoc(sdk.doc(annDb, 'memberStats', 'ann')));
    await assertFails(sdk.getDoc(sdk.doc(player, 'memberStats', 'ann')));
    await assertSucceeds(sdk.getDocs(sdk.query(sdk.collection(admin, 'memberStats'), sdk.limit(300))));
    await assertFails(sdk.getDocs(sdk.query(sdk.collection(admin, 'memberStats'), sdk.limit(301))));
    await assertFails(sdk.getDocs(sdk.query(sdk.collection(annDb, 'memberStats'), sdk.limit(10))));
    await assertFails(sdk.deleteDoc(sdk.doc(annDb, 'memberStats', 'ann')));

    // Year recap copies: the member's own, live during the year and final after it.
    const year = Number(today.slice(0, 4)), recap = (db, uid, y = year) => sdk.doc(db, 'recaps', String(y), 'members', uid);
    const copy = (more = {}) => ({ stats: { queens: { s: 1, t: 30, e: 1 } }, days: 1, games: { fuse: { solves: { '0x0:hard': 2 } } }, joined: 1790000000000, final: false, at: sdk.serverTimestamp(), ...more });
    await assertSucceeds(sdk.getDoc(recap(annDb, 'ann')));
    await assertSucceeds(sdk.setDoc(recap(annDb, 'ann'), copy()));
    await assertSucceeds(sdk.setDoc(recap(annDb, 'ann'), copy({ days: 2, joined: null })));
    await assertFails(sdk.setDoc(recap(annDb, 'ann'), copy({ final: true })), 'not final before the year ends');
    await assertSucceeds(sdk.setDoc(recap(annDb, 'ann', year - 1), copy({ final: true })));
    await assertFails(sdk.setDoc(recap(annDb, 'ann', year - 1), copy({ final: true, days: 3 })), 'final stays final');
    await assertFails(sdk.deleteDoc(recap(annDb, 'ann', year - 1)));
    await assertFails(sdk.setDoc(recap(annDb, 'bob'), copy()));
    const anon = env.authenticatedContext('anon', { firebase: { sign_in_provider: 'anonymous' } }).firestore();
    await assertFails(sdk.setDoc(recap(anon, 'anon'), copy()));
    for (const more of [{ birthday: { month: 1, day: 2 } }, { days: 400 }, { stats: 'x' }, { joined: 'x' }, { at: new Date(0) }]) await assertFails(sdk.setDoc(recap(annDb, 'ann'), copy(more)));
    for (const y of [year + 1, year - 2, 'x']) await assertFails(sdk.setDoc(recap(annDb, 'ann', y), copy({ final: y < year })));
    // Nobody else reads a copy, and nobody lists them: not even admins.
    await assertSucceeds(sdk.getDoc(recap(annDb, 'ann')));
    await assertFails(sdk.getDoc(recap(player, 'ann'))); await assertFails(sdk.getDoc(recap(admin, 'ann')));
    await assertFails(sdk.getDocs(sdk.query(sdk.collection(admin, 'recaps', String(year), 'members'), sdk.limit(10))));
    await assertFails(sdk.setDoc(recap(admin, 'bob'), copy()));

    // When members can open it: public to read, set by admins only.
    const dates = (db, y = year) => sdk.doc(db, 'recaps', String(y)), open = (more = {}) => ({ on: true, from: '2026-12-29', to: '2027-01-31', at: sdk.serverTimestamp(), ...more });
    await assertFails(sdk.setDoc(dates(annDb), open()));
    await assertSucceeds(sdk.setDoc(dates(admin), open()));
    await assertSucceeds(sdk.setDoc(dates(admin), open({ banner: '2027-01-15' })));
    for (const banner of ['', '2026-12-28', '2027-02-01', 15]) await assertFails(sdk.setDoc(dates(admin), open({ banner })), 'the banner ends while the recap is open');
    await assertSucceeds(sdk.setDoc(dates(admin), open({ on: false })));
    for (const more of [{ on: 'yes' }, { from: '2027-02-01' }, { to: '' }, { to: '2027/01/31' }, { by: 'admin' }, { at: new Date(0) }]) await assertFails(sdk.setDoc(dates(admin), open(more)));
    await assertFails(sdk.setDoc(dates(admin, 'x'), open())); await assertFails(sdk.deleteDoc(dates(admin)));
    assert.equal((await assertSucceeds(sdk.getDoc(dates(env.unauthenticatedContext().firestore())))).data().on, false);
    await assertFails(sdk.getDocs(sdk.query(sdk.collection(admin, 'recaps'), sdk.limit(5))));

    console.log('site statistics rules passed');
} finally {
    await env.cleanup();
}
