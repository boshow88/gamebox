// Regression checks for account startup isolation and account-scoped permissions.
// No packages, real accounts or Firebase traffic: node tools/auth-startup-audit.js
'use strict';
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const { webcrypto } = require('node:crypto');
const source = fs.readFileSync(require('node:path').join(__dirname, '../js/net/net.js'), 'utf8')
    .replace(/^import .*;\r?\n/gm, '').replace(/\bimport\(/g, '__import(');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const flush = async () => { for (let i = 0; i < 4; i++) await new Promise(setImmediate); };
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const admin = { uid: 'admin-a', email: 'admin@example.test', displayName: 'Admin', isAnonymous: false };
const entry = role => async () => ({ exists: () => true, data: () => ({ email: admin.email, name: 'Admin', role }) });
function fixture({ delayed, initial = admin, failed, holdAuth = false, legacyMode } = {}) {
    const gate = deferred(), started = performance.now(), events = [], downloads = [], times = {}, writes = [];
    let emit, emitError, reads = 0, read = entry('admin');
    let popupArgs, anonymousCalls = 0, restoredUser, defaultAuthCalls = 0;
    let storeOptions, serviceOptions, roomClockOptions;
    const cleanupClock = {};
    const authReady = deferred();
    const auth = {
        getAuth() { defaultAuthCalls++; times.authInit = Math.round(performance.now() - started); return { authStateReady: () => authReady.promise, get currentUser() { return restoredUser; } }; },
        onAuthStateChanged(_auth, next, error) { emit = value => { restoredUser = value; next(value); authReady.resolve(); }; emitError = error; if (!holdAuth) queueMicrotask(() => { times.restored = Math.round(performance.now() - started); emit(initial); }); },
        signInAnonymously() { anonymousCalls++; return {}; }, signOut() {}, GoogleAuthProvider: class {}, signInWithPopup(...args) { popupArgs = args; },
    };
    const firestore = {
        getFirestore: () => ({}), doc: (_db, ...parts) => parts.join('/'),
        getDoc: async () => { throw Error('Roles must use a server-verified read'); },
        getDocFromServer: (...args) => { reads++; return read(...args); },
        setDoc: async (ref, data) => { writes.push(['set', ref, data]); },
        updateDoc: async (ref, data) => { writes.push(['update', ref, data]); },
        serverTimestamp() {}, deleteField() {},
    };
    const modules = { 'firebase-app.js': { initializeApp: () => ({}) }, 'firebase-auth.js': auth,
        'firebase-firestore.js': firestore, 'firebase-database.js': { getDatabase: () => ({}), ref: (_db, name) => name, onValue: (_ref, next) => next({ val: () => 0 }) },
        'rooms.mjs': { createRoomService: (dependencies, config) => { serviceOptions = {dependencies, config}; return {}; }, createRoomPresence() {}, generateRoomCode() {} },
        'room-lobby.mjs': { createRoomLobby() {} }, 'rtdb-rooms.mjs': { createRealtimeRoomStore: (_sdk, _db, collection, options) => { storeOptions = {collection, options}; return {}; } },
        'rtdb-clock.mjs': { createRealtimeCleanupClock: () => cleanupClock, createRealtimeRoomClock: (_sdk, _db, options) => { roomClockOptions = options; return {}; } } };
    const storage = new Map([['gamebox:score:fixture', '42']]);
    if (legacyMode) storage.set('gamebox:auth-ab-test:v1', JSON.stringify({mode:legacyMode,events:[]}));
    const localStorage = { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) };
    const window = { FIREBASE_READY: true, FIREBASE_CONFIG: {}, FIREBASE_ROOMS: { databaseURL: 'https://fixture.firebaseio.com/' },
        addEventListener() {},   // net.js listens for nickname changes from other tabs
        dispatchEvent(event) {
            events.push(event.type);
            if (event.type === 'arcade-auth-ready' && window.ArcadeAuth.ok) window.ArcadeAuth.onAuth(() => { times.delivered = Math.round(performance.now() - started); });
        },
    };
    const context = { window, console: { warn() {} }, crypto: webcrypto, localStorage, queueMicrotask,
        CustomEvent: class { constructor(type) { this.type = type; } },
        createRoomService: () => ({}), createRoomPresence() {}, generateRoomCode() {}, createRoomLobby() {},
        createRealtimeRoomStore: () => ({}), createFeedbackService: () => ({}), createAnnouncementService: () => ({}),
        createAnalyticsWriter: () => async () => ({ status: 'unavailable' }),
        __import: async url => { const name = url.split('/').pop(); downloads.push(name); if (name === delayed) await gate.promise; if (name === failed) throw Error('SDK unavailable'); return modules[name]; },
    };
    const boot = vm.runInNewContext(source, context);
    return { window, boot, gate, times, events, downloads, auth, storage, emit: next => emit(next), error: e => emitError(e),
        anonymousCalls: () => anonymousCalls, defaultAuthCalls: () => defaultAuthCalls, setRead: fn => { read = fn; }, reads: () => reads, popup: () => popupArgs,
        writes: () => JSON.parse(JSON.stringify(writes)),
        roomOptions: () => ({ storeOptions, serviceOptions, roomClockOptions, cleanupClock }) };
}
(async () => {
    const slow = fixture({ delayed: 'firebase-firestore.js' });
    await flush();
    assert.equal(slow.window.ArcadeAuth.currentUser().uid, admin.uid);
    assert.equal(slow.window.ArcadeNet, undefined);
    await pause(800);
    assert(slow.times.delivered < 800, 'Auth must be delivered before the held Firestore download');
    slow.gate.resolve(); await slow.boot;
    console.log('PASS: 800 ms Firestore hold does not block Auth:', JSON.stringify(slow.times));

    // Nickname: the profile's value renames the account at once and is remembered on this
    // device for the next start; empty or missing falls back to the Google name.
    {
        const N = slow.window.ArcadeAuth, names = [], dispatch = slow.window.dispatchEvent;
        slow.window.dispatchEvent = event => { if (event.type === 'arcade-name-change') names.push(N.currentUser().name); dispatch(event); };
        assert.equal(N.currentUser().googleName, 'Admin');
        N.applyNickname(admin.uid, '  Night \t Owl ');
        assert.equal(N.currentUser().name, 'Night Owl'); assert.deepEqual(names, ['Night Owl']);
        assert.equal(JSON.parse(slow.storage.get('gamebox:nickname')).name, 'Night Owl');
        assert.equal(JSON.parse(slow.storage.get('gamebox:account-name')).name, 'Night Owl');
        N.applyNickname(admin.uid, 'Night Owl'); assert.equal(names.length, 1, 'An unchanged nickname must not announce a change');
        N.applyNickname('someone-else', 'Intruder'); assert.equal(N.currentUser().name, 'Night Owl', 'Another uid must not rename this account');
        assert.equal(JSON.parse(slow.storage.get('gamebox:nickname')).name, 'Night Owl', 'Another uid must not replace the remembered nickname');
        N.applyNickname(admin.uid, null);
        assert.equal(N.currentUser().name, 'Admin'); assert.equal(slow.storage.has('gamebox:nickname'), false);
        slow.window.dispatchEvent = dispatch;
        console.log('PASS: nickname applies, persists per account and falls back to the Google name');
    }
    assert.equal(slow.downloads.includes('firebase-database.js'), false, 'Homepage must not download RTDB');
    assert.equal(slow.defaultAuthCalls(), 1, 'Always use SDK default initialization for Safari/Home Screen popup support');
    slow.window.ArcadeAuth.signInGoogle();
    assert.equal(slow.popup().length, 2, 'Popup uses the resolver installed by getAuth');

    for (const legacyMode of ['A', 'B', 'invalid']) {
        const sample = fixture({ legacyMode }); await sample.boot;
        assert.equal(sample.defaultAuthCalls(), 1, 'Old diagnostic settings must never select an initialization mode');
        assert.equal(sample.storage.has('gamebox:auth-ab-test:v1'), false);
        assert.equal(sample.storage.get('gamebox:score:fixture'), '42', 'Diagnostic cleanup preserves unrelated data');
    }
    console.log('PASS: SDK defaults for every device; obsolete diagnostic settings removed without clearing scores');

    const room = fixture({ delayed: 'firebase-database.js' }); await room.boot;
    const loading = room.window.ArcadeNet.rooms.ready();
    await flush(); await pause(800);
    assert.equal(room.window.ArcadeAuth.currentUser().uid, admin.uid);
    assert.equal(await room.window.ArcadeNet.isAdmin(), true);
    assert(room.times.delivered < 800);
    room.gate.resolve(); await loading;
    assert.equal(room.window.ArcadeNet.rooms.ok, true);
    const rooms = room.window.ArcadeNet.rooms, now = () => 1234;
    rooms.create({ collection: 'memory_rooms', identity: 'tab', sessionId: 'restored-tab', now, nativeDisconnect: false });
    const memory = room.roomOptions();
    assert.equal(memory.storeOptions.options.getPlayerId(), admin.uid + '_restored-tab');
    assert.equal(memory.serviceOptions.dependencies.sessionId, 'restored-tab');
    assert.equal(memory.storeOptions.options.now, now);
    assert.equal(memory.serviceOptions.dependencies.now, now);
    assert.equal(memory.storeOptions.options.nativeDisconnect, false);
    assert.equal(memory.storeOptions.options.cleanupClock, memory.cleanupClock);
    const clockOptions = { onError() {} }; rooms.clock(clockOptions);
    assert.equal(room.roomOptions().roomClockOptions, clockOptions);
    rooms.create({ collection: 'trash_toss_rooms', identity: 'tab' });
    const firstTab = room.roomOptions().serviceOptions.dependencies.sessionId;
    rooms.create({ collection: 'darts_rooms', identity: 'tab' });
    assert.equal(room.roomOptions().serviceOptions.dependencies.sessionId, firstTab, 'Other games retain the shared page identity');
    assert.notEqual(firstTab, 'restored-tab');
    assert.equal(room.downloads.filter(name => name === 'rtdb-clock.mjs').length, 1);
    console.log('PASS: 800 ms RTDB hold does not block Auth or admin lookup:', JSON.stringify(room.times));
    console.log('PASS: lazy room loading retains Impressions recovery/clock options and other games\' page identities');

    const net = slow.window.ArcadeNet;
    const pending = deferred(); slow.setRead(() => pending.promise);
    const first = net.isAdmin(), second = net.isVip();
    assert.equal(slow.reads(), 1, 'Concurrent lookups must share a single read');
    pending.reject(Object.assign(Error('offline'), { code: 'unavailable' }));
    await Promise.all([assert.rejects(first, /offline/), assert.rejects(second, /offline/)]);
    slow.setRead(entry('admin'));
    assert.equal(await net.isAdmin(), true, 'Transient failure must be retryable');
    assert.equal(slow.reads(), 2);
    assert.equal(await net.isAdmin(), true); assert.equal(await net.isVip(), false);
    assert.equal(slow.reads(), 2, 'Successful member entry is reused by both role checks');
    await net.isAdmin({refresh:true}); assert.equal(slow.reads(), 3, 'Explicit retry can bypass an in-flight or cached entry');
    slow.emit(null);
    assert.equal(await net.isAdmin(), false);
    slow.emit(admin);
    slow.setRead(async () => { throw Object.assign(Error('not allowed'), { code: 'permission-denied' }); });
    assert.equal(await net.isAdmin(), false, 'Server denial is confirmed non-membership');

    const stale = deferred(); slow.emit(admin); slow.setRead(() => stale.promise);
    const oldAdmin = net.isAdmin();
    slow.emit({ ...admin, uid: 'admin-b' }); slow.emit(admin);
    stale.resolve(await entry('admin')());
    assert.equal(await oldAdmin, false, 'A→B→A must invalidate an old permission response');
    let calls = 0; const unsubscribe = net.onAuth(() => calls++); unsubscribe(); slow.emit(null);
    assert.equal(calls, 1, 'Auth subscription can be disposed');

    // Registration reuses the role read, creates a missing entry only as a member and
    // otherwise updates just the email and name; it never writes a role.
    {
        const reg = fixture(); await reg.boot;
        const N = reg.window.ArcadeNet, ref = 'members/' + admin.uid;
        reg.setRead(async () => ({ exists: () => false, data: () => undefined }));
        assert.equal(await N.isAdmin(), false);
        await N.registerMember();
        assert.equal(reg.reads(), 1, 'Registration must reuse the role read');
        assert.deepEqual(reg.writes(), [['set', ref, { email: admin.email, name: 'Admin', role: 'member' }]]);
        await N.registerMember();
        assert.equal(reg.writes().length, 1, 'An unchanged entry is not rewritten');
        reg.setRead(async () => ({ exists: () => true, data: () => ({ email: 'old@example.test', name: 'Admin', role: 'vip' }) }));
        assert.equal(await N.isAdmin({refresh:true}), false);
        await N.registerMember();
        assert.deepEqual(reg.writes()[1], ['update', ref, { email: admin.email, name: 'Admin' }]);
        assert.equal(await N.isVip(), true, 'Registration keeps the granted role');
        await Promise.all([N.registerMember(), N.registerMember({ birthday: true })]);
        await N.registerMember({ birthday: true });
        assert.deepEqual(reg.writes().slice(2), [['update', ref, { email: admin.email, name: 'Admin', birthday: true }]], 'One write says a birthday is set');
        const late = N.registerMember({ birthday: false }); reg.emit({ ...admin, uid: 'someone-else' }); await late;
        assert.equal(reg.writes().length, 3, 'A birthday answer never reaches the next account');
        reg.emit(admin);
        assert.equal(reg.reads(), 2);
        console.log('PASS: member registration shares the role read, starts as member and never writes a role');
    }

    const restoring = fixture({holdAuth:true}); await restoring.boot;
    const earlyGuest = restoring.window.ArcadeAuth.signInGuest(); await flush();
    assert.equal(restoring.anonymousCalls(), 0, 'Guest fallback must wait for initial session restoration');
    restoring.emit(admin); await earlyGuest;
    assert.equal(restoring.anonymousCalls(), 0, 'Restoring Google session must never be replaced with anonymous Auth');

    const guest = fixture({ initial: null }); await guest.boot;
    await guest.window.ArcadeAuth.signInGuest(); assert.equal(guest.anonymousCalls(), 1);
    guest.emit(admin); await guest.window.ArcadeAuth.signInGuest();
    assert.equal(guest.anonymousCalls(), 1, 'Guest fallback must reuse a restored Google session');

    const failure = fixture({ failed: 'firebase-firestore.js' }); await failure.boot;
    assert.equal(failure.window.ArcadeAuth.currentUser().uid, admin.uid);
    assert.equal(failure.window.ArcadeNet.ok, false);
    const badAuth = fixture({failed:'firebase-auth.js'}); await badAuth.boot;
    assert.equal(badAuth.window.ArcadeAuth.ok, false); assert.equal(badAuth.window.ArcadeNet.ok, false);
    const badRoom = fixture({ failed: 'firebase-database.js' }); await badRoom.boot;
    await assert.rejects(badRoom.window.ArcadeNet.rooms.ready(), /SDK unavailable/);
    await assert.rejects(badRoom.window.ArcadeNet.rooms.ready(), /SDK unavailable/);
    assert.equal(badRoom.downloads.filter(n => n === 'firebase-database.js').length, 2, 'Room failures can retry');
    assert.equal(badRoom.window.ArcadeNet.ok, true);
    failure.error(Error('Auth unavailable'));
    assert.equal(failure.window.ArcadeAuth.authState(), 'error');
    badRoom.error(Error('Auth unavailable'));
    await assert.rejects(badRoom.window.ArcadeNet.isAdmin(), /Auth unavailable/);
    console.log('PASS: single-flight roster, retries, permission denial, stale-account guards, unsubscribe and isolated SDK failures');
})().catch(error => { console.error(error); process.exitCode = 1; });
