import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../.cache/feedback-tests/package.json', import.meta.url));
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { collection, deleteDoc, doc, getDoc, getDocs, setDoc, setLogLevel } = require('firebase/firestore');
setLogLevel('silent');
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Run with firebase emulators:exec --project demo-gamebox --only firestore');
const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
const env = await initializeTestEnvironment({
    projectId: 'demo-gamebox',
    firestore: { host, port: Number(port), rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
});

function account(uid, email, verified = true) {
    return env.authenticatedContext(uid, { email, email_verified: verified }).firestore();
}
const admin = account('admin', 'admin@example.test');
const player = account('player', 'Player@example.test');
const other = account('other', 'other@example.test');
const unverified = account('unverified', 'player@example.test', false);
const visitor = env.unauthenticatedContext().firestore();
const vip = db => doc(db, 'vipMembers', 'player@example.test');
const member = db => doc(db, 'registeredMembers', 'player');

try {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), 'config', 'admins'), {
        members: { 'admin@example.test': { name: 'Admin' } },
    }));
    const identity = { email: 'player@example.test', name: 'Player' };
    assert.equal((await assertSucceeds(getDoc(vip(player)))).exists(), false);
    await assertFails(setDoc(vip(player), { name: 'Player' }));
    await assertSucceeds(setDoc(vip(admin), { name: 'Player' }));
    assert.equal((await assertSucceeds(getDoc(vip(player)))).exists(), true);
    await assertFails(getDoc(vip(other)));
    await assertFails(getDoc(vip(unverified)));
    await assertFails(getDoc(vip(visitor)));
    await assertFails(getDocs(collection(player, 'vipMembers')));
    await assertSucceeds(getDocs(collection(admin, 'vipMembers')));
    await assertFails(getDoc(doc(player, 'config', 'admins')));
    await assertFails(getDoc(doc(player, 'siteStats', '2000-01-01')));

    await assertSucceeds(setDoc(member(player), identity));
    await assertFails(setDoc(member(other), identity));
    await assertFails(setDoc(member(player), { ...identity, email: 'admin@example.test' }));
    await assertFails(setDoc(member(player), { ...identity, role: 'admin' }));
    await assertFails(getDoc(member(other)));
    await assertFails(getDocs(collection(player, 'registeredMembers')));
    assert.deepEqual((await assertSucceeds(getDocs(collection(admin, 'registeredMembers')))).docs[0].data(), identity);
    await assertFails(getDoc(doc(admin, 'profiles', 'player')));
    await assertFails(deleteDoc(vip(player)));
    await assertSucceeds(deleteDoc(vip(admin)));
    assert.equal((await assertSucceeds(getDoc(vip(player)))).exists(), false);
    console.log('PASS: verified self-registration, private directory, admin-only VIP grants and revocation, separated profiles and monitoring.');
} finally {
    await env.cleanup();
}
