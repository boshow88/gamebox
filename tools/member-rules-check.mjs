import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../.cache/feedback-tests/package.json', import.meta.url));
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { collection, deleteDoc, deleteField, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc, setLogLevel } = require('firebase/firestore');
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
const unverified = account('unverified', 'unverified@example.test', false);
const unverifiedAdmin = account('admin', 'admin@example.test', false);
const visitor = env.unauthenticatedContext().firestore();
const entry = (db, uid) => doc(db, 'members', uid);
const identity = { email: 'player@example.test', name: 'Player', role: 'member' };

try {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(ctx => setDoc(entry(ctx.firestore(), 'admin'), { email: 'admin@example.test', name: 'Admin', role: 'admin' }));

    // A verified account creates only its own entry, as a member, with its own email.
    assert.equal((await assertSucceeds(getDoc(entry(player, 'player')))).exists(), false);
    await assertFails(setDoc(entry(player, 'player'), { ...identity, role: 'vip' }));
    await assertFails(setDoc(entry(player, 'player'), { ...identity, role: 'admin' }));
    await assertFails(setDoc(entry(player, 'player'), { ...identity, email: 'admin@example.test' }));
    await assertFails(setDoc(entry(player, 'player'), { ...identity, extra: true }));
    await assertFails(setDoc(entry(player, 'player'), { ...identity, name: 'x'.repeat(161) }));
    await assertFails(setDoc(entry(other, 'player'), identity));
    await assertFails(setDoc(entry(unverified, 'unverified'), { ...identity, email: 'unverified@example.test' }));
    await assertFails(setDoc(entry(visitor, 'player'), identity));
    await assertSucceeds(setDoc(entry(player, 'player'), identity));
    await assertSucceeds(setDoc(entry(other, 'other'), { email: 'other@example.test', name: null, role: 'member' }));

    // Whether a birthday is set is a plain yes or no, never the date.
    await assertSucceeds(updateDoc(entry(player, 'player'), { birthday: true }));
    await assertSucceeds(updateDoc(entry(player, 'player'), { birthday: false }));
    await assertFails(updateDoc(entry(player, 'player'), { birthday: { month: 1, day: 22 } }));
    await assertFails(updateDoc(entry(other, 'player'), { birthday: true }));

    // When a member was last here is the server's time, or left as it was; only their own.
    await assertFails(updateDoc(entry(player, 'player'), { seen: Timestamp.fromMillis(Date.now() + 86_400_000) }));
    await assertFails(updateDoc(entry(player, 'player'), { seen: true }));
    await assertFails(updateDoc(entry(other, 'player'), { seen: serverTimestamp() }));
    await assertFails(updateDoc(entry(admin, 'player'), { seen: serverTimestamp() }));
    await assertSucceeds(updateDoc(entry(player, 'player'), { seen: serverTimestamp(), birthday: false }));
    await assertSucceeds(updateDoc(entry(player, 'player'), { name: 'Player' }));
    await assertFails(updateDoc(entry(player, 'player'), { seen: deleteField() }));

    // Members keep their name and email current but never change their role.
    await assertSucceeds(updateDoc(entry(player, 'player'), { name: 'Renamed' }));
    await assertFails(updateDoc(entry(player, 'player'), { role: 'vip' }));
    await assertFails(updateDoc(entry(player, 'player'), { role: 'admin' }));
    await assertFails(updateDoc(entry(player, 'player'), { email: 'admin@example.test' }));
    await assertFails(updateDoc(entry(other, 'player'), { name: 'Forged' }));
    await assertFails(deleteDoc(entry(player, 'player')));

    // Each member reads only their own entry; administrators read and list them all.
    await assertSucceeds(getDoc(entry(player, 'player')));
    await assertFails(getDoc(entry(other, 'player')));
    await assertFails(getDoc(entry(unverified, 'player')));
    await assertFails(getDoc(entry(visitor, 'player')));
    await assertFails(getDocs(collection(player, 'members')));
    assert.equal((await assertSucceeds(getDocs(collection(admin, 'members')))).size, 3);
    await assertFails(getDocs(collection(unverifiedAdmin, 'members')));

    // Only administrators change roles: other members' roles, nothing else, never their own.
    await assertFails(updateDoc(entry(admin, 'player'), { name: 'Forged' }));
    await assertFails(setDoc(entry(admin, 'away'), { email: 'away@example.test', name: 'Away', role: 'member' }));
    await assertFails(updateDoc(entry(admin, 'player'), { role: 'owner' }));
    await assertFails(updateDoc(entry(admin, 'admin'), { role: 'member' }));
    await assertFails(deleteDoc(entry(admin, 'admin')));
    await assertFails(updateDoc(entry(unverifiedAdmin, 'player'), { role: 'vip' }));
    await assertSucceeds(updateDoc(entry(admin, 'player'), { role: 'vip' }));
    await assertSucceeds(updateDoc(entry(player, 'player'), { name: 'Player' }));
    const { seen, ...kept } = (await getDoc(entry(player, 'player'))).data();
    assert.ok(Math.abs(seen.toMillis() - Date.now()) < 60_000, 'Later changes keep the time');
    assert.deepEqual(kept, { ...identity, role: 'vip', birthday: false }, 'A name update keeps the granted role');
    await assertFails(getDocs(collection(player, 'members')));
    await assertFails(updateDoc(entry(player, 'other'), { role: 'vip' }));

    // Promotion grants administrator access at once; demotion ends it.
    await assertFails(getDoc(doc(player, 'siteStats', '2000-01-01')));
    await assertSucceeds(updateDoc(entry(admin, 'player'), { role: 'admin' }));
    await assertSucceeds(getDocs(collection(player, 'members')));
    await assertSucceeds(getDoc(doc(player, 'siteStats', '2000-01-01')));
    await assertSucceeds(updateDoc(entry(admin, 'player'), { role: 'member' }));
    await assertFails(getDocs(collection(player, 'members')));

    // Private profiles stay private, and the retired role documents are closed.
    await assertFails(getDoc(doc(admin, 'profiles', 'player')));
    await assertFails(getDoc(doc(admin, 'config', 'admins')));
    await assertFails(setDoc(doc(admin, 'config', 'admins'), { members: {} }));
    await assertFails(getDocs(collection(admin, 'vipMembers')));
    await assertFails(getDocs(collection(admin, 'registeredMembers')));
    await assertFails(setDoc(doc(player, 'registeredMembers', 'player'), { email: 'player@example.test', name: 'Player' }));

    await assertFails(deleteDoc(entry(other, 'player')));
    await assertSucceeds(deleteDoc(entry(admin, 'player')));
    console.log('PASS: own member entry as a member, own-entry reads, admin-only role changes (never their own), immediate admin access after promotion, private profiles and closed retired documents.');
} finally {
    await env.cleanup();
}
