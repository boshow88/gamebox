/* Demo Firestore and Auth emulators only; never touches a real project. See docs/DEBUG.md. */
'use strict';
const assert = require('node:assert/strict'), path = require('node:path'), cp = require('node:child_process');
const loopback = /^(127\.0\.0\.1|localhost):\d+$/;
if (!loopback.test(process.env.FIRESTORE_EMULATOR_HOST || '') || !loopback.test(process.env.FIREBASE_AUTH_EMULATOR_HOST || '')) {
    throw Error('Run with the demo Firestore and Auth emulators.');
}
const load = require('node:module').createRequire(path.resolve('tools/impressions/analytics/package.json'));
const { initializeApp } = load('firebase-admin/app'), { getFirestore } = load('firebase-admin/firestore'), { getAuth } = load('firebase-admin/auth');
// Its own project keeps this data apart from the other checks sharing the emulator.
const project = 'demo-members';

function cli(...args) {
    const result = cp.spawnSync(process.execPath, ['tools/members/migrate.cjs', '--project', project, '--json', ...args], { encoding: 'utf8', env: process.env });
    const last = result.stdout.trim().split('\n').pop();
    return { status: result.status, stderr: result.stderr, out: last ? JSON.parse(last) : null };
}

(async () => {
    process.env.METADATA_SERVER_DETECTION = 'none';
    const app = initializeApp({ projectId: project });
    const db = getFirestore(app), auth = getAuth(app);
    const entry = async uid => (await db.doc('members/' + uid).get()).data();

    // The retired layout: signed-in admin and VIP, an admin known only to Auth, a VIP who
    // never signed in, someone listed as both, and a regular member.
    await db.doc('config/admins').set({ members: {
        'ada@example.test': { name: 'Ada' }, 'Owner@Example.test': { name: 'Owner label' }, 'both@example.test': { name: null },
    } });
    await db.doc('vipMembers/vic@example.test').set({ name: 'Vic' });
    await db.doc('vipMembers/ghost@example.test').set({ name: 'Ghost' });
    await db.doc('vipMembers/both@example.test').set({ name: 'Both VIP' });
    await db.doc('registeredMembers/u-ada').set({ email: 'ada@example.test', name: 'Ada Nick' });
    await db.doc('registeredMembers/u-vic').set({ email: 'vic@example.test', name: null });
    await db.doc('registeredMembers/u-both').set({ email: 'both@example.test', name: 'Both' });
    await db.doc('registeredMembers/u-pat').set({ email: 'pat@example.test', name: 'Pat' });
    await auth.createUser({ uid: 'u-owner', email: 'owner@example.test', displayName: 'Owner Google' });

    const dry = cli();
    assert.equal(dry.status, 0, dry.stderr);
    assert.equal(dry.out.mode, 'dry-run');
    assert.deepEqual(dry.out.create.map(e => [e.uid, e.role]).sort(),
        [['u-ada', 'admin'], ['u-both', 'admin'], ['u-owner', 'admin'], ['u-pat', 'member'], ['u-vic', 'vip']]);
    assert.deepEqual(dry.out.unmatched, [{ email: 'ghost@example.test', role: 'vip' }]);
    assert.equal((await db.collection('members').get()).size, 0, 'A dry run writes nothing');
    const early = cli('--cleanup', '--confirm');
    assert.equal(early.status, 1, 'Cleanup must wait for the migration');
    assert((await db.doc('config/admins').get()).exists, 'A refused cleanup deletes nothing');

    const migrated = cli('--confirm');
    assert.equal(migrated.status, 0, migrated.stderr);
    assert.equal(migrated.out.mode, 'migrated');
    assert.deepEqual(await entry('u-ada'), { email: 'ada@example.test', name: 'Ada Nick', role: 'admin' });
    assert.deepEqual(await entry('u-owner'), { email: 'owner@example.test', name: 'Owner Google', role: 'admin' });
    assert.deepEqual(await entry('u-both'), { email: 'both@example.test', name: 'Both', role: 'admin' });
    assert.deepEqual(await entry('u-vic'), { email: 'vic@example.test', name: 'Vic', role: 'vip' });
    assert.deepEqual(await entry('u-pat'), { email: 'pat@example.test', name: 'Pat', role: 'member' });

    // A later run creates nothing and never undoes a role changed since the move.
    await db.doc('members/u-vic').update({ role: 'member' });
    const again = cli('--confirm');
    assert.equal(again.status, 0, again.stderr);
    assert.equal(again.out.create.length, 0);
    assert.deepEqual(again.out.kept, [{ uid: 'u-vic', email: 'vic@example.test', role: 'member', oldRole: 'vip' }]);
    assert.equal((await entry('u-vic')).role, 'member');

    const preview = cli('--cleanup');
    assert.equal(preview.status, 0, preview.stderr);
    assert.deepEqual(preview.out.retired, { 'config/admins': 1, vipMembers: 3, registeredMembers: 4 });
    assert((await db.doc('config/admins').get()).exists, 'A cleanup dry run deletes nothing');
    const cleaned = cli('--cleanup', '--confirm');
    assert.equal(cleaned.status, 0, cleaned.stderr);
    assert.equal((await db.doc('config/admins').get()).exists, false);
    for (const name of ['vipMembers', 'registeredMembers']) assert.equal((await db.collection(name).get()).size, 0, name);
    assert.equal((await db.collection('members').get()).size, 5, 'Cleanup keeps every member entry');
    await db.terminate();
    console.log('PASS: demo emulators: dry run, uid lookup through registeredMembers and Auth, admin over VIP, unmatched emails skipped, repeat runs keep later roles, cleanup refused before migration, then deletes only retired documents.');
})().catch(error => { console.error(error); process.exitCode = 1; });
