import { createFeedbackService } from './feedback.mjs';
import { createAnnouncementService } from './announcements.mjs';
import { createAnalyticsWriter } from './impressions-analytics.mjs';

/*
 * ArcadeNet — thin Firebase layer for online play (ES module, no build step).
 *
 * Loads the modular Firebase SDK from the CDN, signs players in (Google primary,
 * anonymous guest fallback), and exposes room CRUD + realtime listening on
 * `window.ArcadeNet`. It is game-agnostic: duel-specific logic stays in the game.
 *
 * Fails gracefully: if the SDK or config can't load, `window.ArcadeNet` is set to
 * a stub with `ok:false`, and a `arcade-net-ready` event still fires so callers
 * can disable online play while the offline/vs-AI experience keeps working.
 */
const SDK = '10.14.1';
const BASE = `https://www.gstatic.com/firebasejs/${SDK}`;

function fail(err) {
    console.warn('[ArcadeNet] disabled:', err && (err.message || err));
    window.ArcadeNet = { ok: false, error: String(err && (err.message || err) || err) };
    if (!window.ArcadeAuth) {
        window.ArcadeAuth = window.ArcadeNet;
        window.dispatchEvent(new CustomEvent('arcade-auth-ready'));
    }
    window.dispatchEvent(new CustomEvent('arcade-net-ready'));
}

(async function boot() {
    try {
        if (!window.FIREBASE_READY || !window.FIREBASE_CONFIG) throw new Error('config not set');

        // Start downloads together, but never make account restoration wait for Firestore.
        // Observe failure immediately even if the Auth download is still pending.
        const firestoreLoad = import(`${BASE}/firebase-firestore.js`).then(
            sdk => ({ sdk }), error => ({ error }));
        const [{ initializeApp }, authMod] = await Promise.all([
            import(`${BASE}/firebase-app.js`), import(`${BASE}/firebase-auth.js`),
        ]);
        const {
            getAuth,
            onAuthStateChanged, signInAnonymously, signOut,
            GoogleAuthProvider, signInWithPopup,
        } = authMod;
        const app = initializeApp(window.FIREBASE_CONFIG);
        // SDK defaults prepare popup communication early on Safari/iOS, including
        // Home Screen apps. Keep Auth independent of Firestore and room downloads.
        const auth = getAuth(app);
        // Retire the device-local diagnostic setting without touching sessions/scores.
        try { localStorage.removeItem('gamebox:auth-ab-test:v1'); } catch (_) { /* Storage may be unavailable. */ }
        let user; // undefined = restoring, null = confirmed signed out
        let authError = null, authEpoch = 0, adminPromise = null;
        const authCbs = new Set();
        // A member's own nickname lives in profiles/{uid}.nickname (saved from Personalization,
        // read with the profile CloudSync already loads). This device remembers it so every
        // page shows it from the first paint; the Google name stays as the fallback.
        const NICKNAME_KEY = 'gamebox:nickname', NICKNAME_MAX = 20;
        // Trimmed, single-spaced, no control characters, at most 20 characters; '' → null.
        function cleanNickname(value) {
            if (typeof value !== 'string') return null;
            const text = Array.from(value.replace(/\s+/g, ' ')
                .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim()).slice(0, NICKNAME_MAX).join('').trim();
            return text || null;
        }
        function cachedNickname(uid) {
            try { const entry = JSON.parse(localStorage.getItem(NICKNAME_KEY)); return entry && entry.uid === uid ? entry.name : null; }
            catch (_) { return null; }
        }
        function rememberName() {
            // Display hint only; never grants authentication or permissions.
            try {
                if (user && !user.anon && user.name && user.name.trim()) localStorage.setItem('gamebox:account-name', JSON.stringify({ uid: user.uid, name: user.name.trim() }));
                else localStorage.removeItem('gamebox:account-name');
            } catch (_) { /* Storage may be unavailable. */ }
        }
        function showNickname(uid, nickname) {
            if (!user || user.anon || user.uid !== uid) return;
            const name = nickname || user.googleName;
            if (user.name === name) return;
            user.name = name; rememberName();
            window.dispatchEvent(new CustomEvent('arcade-name-change', { detail: user }));
        }
        // Another tab saved a new nickname.
        window.addEventListener('storage', event => {
            if (event.key === NICKNAME_KEY && user && !user.anon) showNickname(user.uid, cachedNickname(user.uid));
        });
        const account = {
            ok: true,
            authState() { return authError ? 'error' : user === undefined ? 'loading' : 'ready'; },
            onAuth(fn) {
                authCbs.add(fn); if (user !== undefined) fn(user);
                return () => authCbs.delete(fn);
            },
            currentUser() { return user || null; },
            signInGoogle() { return signInWithPopup(auth, new GoogleAuthProvider()); },
            async signInGuest() {
                // A fast online/feedback action must not replace a still-restoring
                // Google session with an anonymous account.
                await auth.authStateReady();
                return auth.currentUser ? { user: auth.currentUser } : signInAnonymously(auth);
            },
            signOut() { return signOut(auth); },
            nicknameMax: NICKNAME_MAX,
            cleanNickname,
            // Called with each loaded or saved profile; null/empty falls back to the Google name.
            applyNickname(uid, value) {
                if (!user || user.anon || user.uid !== uid) return;   // only the signed-in account's own profile
                const nickname = cleanNickname(value);
                try {
                    if (nickname) localStorage.setItem(NICKNAME_KEY, JSON.stringify({ uid, name: nickname }));
                    else if (cachedNickname(uid) !== null) localStorage.removeItem(NICKNAME_KEY);
                } catch (_) { /* Storage may be unavailable. */ }
                showNickname(uid, nickname);
            },
        };
        onAuthStateChanged(auth, (u) => {
            authEpoch++; adminPromise = null; authError = null;
            const googleName = u ? u.displayName || null : null;
            user = u ? { uid: u.uid, name: (!u.isAnonymous && cachedNickname(u.uid)) || googleName, googleName,
                email: u.email || null, photo: u.photoURL || null, anon: u.isAnonymous } : null;
            rememberName();
            [...authCbs].forEach(fn => { if (!authCbs.has(fn)) return; try { fn(user); } catch (err) { console.warn('[ArcadeNet] auth subscriber:', err); } });
        }, (error) => {
            authError = error; authEpoch++; adminPromise = null;
            window.dispatchEvent(new CustomEvent('arcade-auth-error'));
        });
        window.ArcadeAuth = account;
        window.dispatchEvent(new CustomEvent('arcade-auth-ready'));

        const loaded = await firestoreLoad;
        if (loaded.error) throw loaded.error;
        const fsMod = loaded.sdk;
        const { getFirestore, collection, doc, getDoc, getDocFromServer, getDocsFromServer, setDoc, updateDoc, deleteDoc, FieldPath, serverTimestamp, deleteField } = fsMod;
        const db = getFirestore(app);
        function readAdmins(refresh = false) {
            if (refresh) adminPromise = null;
            if (!adminPromise) {
                const pending = getDocFromServer(doc(db, 'config', 'admins'))
                    .then(s => s.exists() ? (s.data().members || {}) : {})
                    .catch(error => {
                        // A transient error must remain retryable and must not become
                        // a cached empty roster. Ignore invalidation from older requests.
                        if (adminPromise === pending) adminPromise = null;
                        throw error;
                    });
                adminPromise = pending;
            }
            return adminPromise;
        }
        const roomSessionId = crypto.getRandomValues(new Uint32Array(4)).join('-');
        const roomSettings = window.FIREBASE_ROOMS || {};
        let rtdbSdk = null, rtdb = null, roomLoad = null, roomModule, lobbyModule, transportModule, clockModule, cleanupClock, roomClockOffset = 0;
        const rooms = {
            ok: null, backend: 'rtdb', error: null,
            now: () => Date.now() + roomClockOffset,
            // Download only for a game that actually uses rooms; account UI never waits.
            ready() {
                if (!roomLoad) roomLoad = (async () => {
                    if (!roomSettings.databaseURL || !/^https:\/\/[a-z0-9.-]+\.(firebaseio\.com|firebasedatabase\.app)\/?$/i.test(roomSettings.databaseURL)) {
                        throw new Error('Copy the Realtime Database URL from Firebase Console into FIREBASE_ROOMS.databaseURL');
                    }
                    [rtdbSdk, roomModule, lobbyModule, transportModule, clockModule] = await Promise.all([
                        import(`${BASE}/firebase-database.js`), import('./rooms.mjs'),
                        import('./room-lobby.mjs'), import('./rtdb-rooms.mjs'), import('./rtdb-clock.mjs'),
                    ]);
                    rtdb = rtdbSdk.getDatabase(app, roomSettings.databaseURL);
                    cleanupClock = clockModule.createRealtimeCleanupClock(rtdbSdk, rtdb);
                    rtdbSdk.onValue(rtdbSdk.ref(rtdb, '.info/serverTimeOffset'), snapshot => {
                        const offset = snapshot.val(); if (Number.isFinite(offset)) roomClockOffset = offset;
                    });
                    rooms.ok = true; rooms.error = null;
                })().catch(error => {
                    rooms.ok = false; rooms.error = error; roomLoad = null;
                    throw error;
                });
                return roomLoad;
            },
            create: configureRooms,
            presence(...args) { return roomModule.createRoomPresence(...args); },
            lobby(...args) { return lobbyModule.createRoomLobby(...args); },
            clock(options) {
                if (rooms.ok !== true) throw rooms.error || new Error('Await rooms.ready() before creating a room clock');
                return clockModule.createRealtimeRoomClock(rtdbSdk, rtdb, options);
            },
        };
        function configureRooms(options) {
            if (!options || !options.collection) throw new Error('Room collection is required');
            if (rooms.ok !== true) throw rooms.error || new Error('Await rooms.ready() before creating a room service');
            // Impressions can restore a same-tab controller; other games retain page identities.
            const sessionId = options.sessionId || roomSessionId;
            const store = transportModule.createRealtimeRoomStore(rtdbSdk, rtdb, options.collection, {
                now: options.now || Date.now,
                presenceField: options.presenceField,
                nativeDisconnect: options.nativeDisconnect,
                cleanupClock,
                getPlayerId: () => user ? (options.identity === 'tab' ? user.uid + '_' + sessionId : user.uid) : null,
            });
            return roomModule.createRoomService({
                store,
                getUser: () => user, sessionId,
                generateCode: roomModule.generateRoomCode,
                now: options.now || Date.now,
            }, Object.assign({}, options, { codeLength: 4 }));
        }

        const feedback = createFeedbackService({ sdk: fsMod, db, getUser: () => user });
        window.ArcadeNet = {
            ok: true,
            sdk: SDK,
            ...account,
            memoryAnalytics: { create: createAnalyticsWriter({ auth, projectId: window.FIREBASE_CONFIG.projectId }) },
            // per-user cloud profile — e.g. { bests: { "<gameId>:<mode>": score } } —
            // so a signed-in player's high scores follow them across devices.
            profile: {
                get(uid) { return getDoc(doc(db, 'profiles', uid)).then((s) => (s.exists() ? s.data() : null)); },
                save(uid, data) { return setDoc(doc(db, 'profiles', uid), Object.assign({ updatedAt: serverTimestamp() }, data), { merge: true }); },
                // Replace each named metadata field as a whole, so a birthday map
                // cannot retain a previously stored year through recursive merging.
                saveFields(uid, data) {
                    const patch = Object.assign({ updatedAt: serverTimestamp() }, data);
                    return setDoc(doc(db, 'profiles', uid), patch, { mergeFields: Object.keys(patch) });
                },
            },
            feedbackBox: feedback,
            announcements: createAnnouncementService({ sdk: fsMod, db, getUser: () => user }),
            feedback(data) { return feedback.send(data); },
            // Admin roster — a config doc readable/writable only by admins (see
            // firestore.rules). Shape: config/admins = { members: { "<email>": { name } } }.
            // No identifiers live in source; membership is keyed by Google email.
            getAdmins() { return readAdmins(); },
            isAdmin({ refresh = false } = {}) {
                if (authError) return Promise.reject(authError);
                if (!user || user.anon || !user.email) return Promise.resolve(false);
                const em = user.email.toLowerCase(), epoch = authEpoch;
                return readAdmins(refresh).then(m => epoch === authEpoch && !!m[em]).catch(error => {
                    // The roster is intentionally unreadable to non-admins.
                    if (error.code === 'permission-denied') return false;
                    throw error;
                });
            },
            adminAdd(email, name) {
                const em = (email || '').trim().toLowerCase();
                if (!em) return Promise.reject(new Error('no email'));
                adminPromise = null;                               // invalidate cache
                const patch = {}; patch[em] = { name: (name || '').trim() || null };
                return setDoc(doc(db, 'config', 'admins'), { members: patch }, { merge: true });
            },
            adminRemove(email) {
                const em = (email || '').trim().toLowerCase();
                adminPromise = null;
                return updateDoc(doc(db, 'config', 'admins'), new FieldPath('members', em), deleteField());
            },
            isVip() {
                if (authError) return Promise.reject(authError);
                if (!user || user.anon || !user.email) return Promise.resolve(false);
                const epoch = authEpoch;
                return getDocFromServer(doc(db, 'vipMembers', user.email.toLowerCase()))
                    .then(s => epoch === authEpoch && s.exists())
                    .catch(error => {
                        if (error.code === 'permission-denied') return false;
                        throw error;
                    });
            },
            vipAdd(email, name) {
                return setDoc(doc(db, 'vipMembers', email), { name: (name || '').trim().slice(0, 160) || null });
            },
            vipRemove(email) {
                return deleteDoc(doc(db, 'vipMembers', email));
            },
            async registerMember() {
                if (!user || user.anon || !user.email) return;
                const epoch = authEpoch;
                const entry = { email: user.email.toLowerCase(), name: (user.name || '').trim().slice(0, 160) || null };
                const ref = doc(db, 'registeredMembers', user.uid);
                const previous = (await getDocFromServer(ref)).data();
                if (epoch === authEpoch && (!previous || previous.email !== entry.email || previous.name !== entry.name)) {
                    await setDoc(ref, entry);
                }
            },
            async getMemberDirectory() {
                const [admins, vips, members] = await Promise.all([
                    readAdmins(true),
                    getDocsFromServer(collection(db, 'vipMembers')),
                    getDocsFromServer(collection(db, 'registeredMembers')),
                ]);
                return {
                    admins,
                    vips: vips.docs.map(s => ({ ...s.data(), email: s.id })),
                    members: members.docs.map(s => s.data()),
                };
            },
            field: { delete: deleteField, now: serverTimestamp },
            // Each game supplies its own matchmaking policy and initial match data.
            rooms,
        };
        window.dispatchEvent(new CustomEvent('arcade-net-ready'));
    } catch (err) {
        fail(err);
    }
})();
