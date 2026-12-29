/*
 * CloudSync — one shared engine for per-account high-score sync (no build step).
 *
 * The problem it solves: local records live in localStorage keyed by DEVICE, so
 * without care they'd bridge accounts (play 10000 as guest → sign in A → A gets
 * 10000 → sign in B → B also gets 10000). CloudSync keeps the guest's records in
 * their own local "drawer" and CLEARS the live keys on sign-in, so an account only
 * ever holds what came from the cloud (plus an explicit per-game claim). A signed-in
 * account mirrors to Firestore `profiles/{uid}` and follows the player across devices.
 *
 * Design — the live localStorage keys are the WORKING copy; the cloud profile is the
 * source of truth for a signed-in account. Only the guest identity is cached locally
 * (a single "guest drawer"); accounts are never mirrored to a local drawer.
 *   1. Sign in: stash the guest's live records in the guest drawer, CLEAR the live
 *      keys (so guest scores never bleed into the account), then pull the account
 *      from the cloud into the live keys. Sign out: bring the guest drawer back.
 *   2. At sign-in, any games the account doesn't have yet but the device does are
 *      offered as a claim (move, not copy): accepting merges just those games in,
 *      pushes, and drops them from the guest drawer; games the account already has
 *      are left alone. "Already has the game" is the gate, so a game is claimable
 *      into a given account at most once. The prompt appears only at sign-in, so
 *      declining (or ignoring) it won't reappear until the next sign-in.
 *   3. Games register `CloudSync.onApplied(refresh)` to repaint, and call
 *      `CloudSync.sync()` after setting a new best so it reaches the cloud.
 *   4. Because this module also loads on the launcher, signing in there runs every
 *      descriptor at once — a single login syncs all games.
 *
 * Guests and offline are unaffected: everything is guarded and the cloud layer
 * (ArcadeNet) is optional.
 *
 * Record shapes are described by DESCRIPTORS (one per record family). Each reads/
 * writes the records portion of the game's own localStorage, merges two record
 * objects (max/min per field), and maps to/from the Firestore profile document.
 */
(function () {
    'use strict';

    var PREFIX = 'arcadeGames';
    var ACTIVE_KEY = PREFIX + ':activeScope';     // which identity the live keys currently hold ('guest' or a uid)
    var BUCKET = PREFIX + ':bucket:';             // guest drawer only (BUCKET+'guest'); accounts live in the cloud

    function rd(key, fb) { try { var r = localStorage.getItem(key); return r == null ? fb : JSON.parse(r); } catch (e) { return fb; } }
    function wr(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch (e) { return false; } }   // false: storage full or unavailable
    function del(key) { try { localStorage.removeItem(key); } catch (e) { /* ignore */ } }
    function idsUnder(prefix) {   // what follows `prefix` in every stored key that has it
        var out = [];
        try {
            for (var i = 0; i < localStorage.length; i++) {
                var k = localStorage.key(i);
                if (k && k.indexOf(prefix) === 0) out.push(k.slice(prefix.length));
            }
        } catch (e) { /* storage unavailable: no records */ }
        return out;
    }
    function isEmpty(o) { return !o || Object.keys(o).length === 0; }
    // Key-order-independent JSON, to tell whether the cloud already holds a record set.
    function stable(v) {
        if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
        if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined; }).map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
        return JSON.stringify(v);
    }

    // --- merge helpers ---------------------------------------------------------
    // Deep-merge nested number maps, keeping the better value per leaf. `pick` is
    // Math.max for scores (higher better) or Math.min for ranks/rounds.
    function mergeMap(a, b, pick) {
        var out = {}; var k;
        for (k in (a || {})) out[k] = a[k];
        for (k in (b || {})) out[k] = (out[k] == null) ? b[k] : pick(out[k], b[k]);
        return out;
    }

    // --- descriptors -----------------------------------------------------------
    // read():            -> canonical records object (from the live localStorage)
    // write(obj):        write a records object back to the live localStorage
    // clear():           wipe this family's records from the live localStorage
    // merge(a, b):       combine two records objects (keeping the better values)
    // toProfile(obj):    -> the Firestore profile fragment for this family
    // fromProfile(prof): -> a records object from a profile document
    var DESCRIPTORS = [];

    // (1) Generic arcade high scores — the `best` map of every arcadeGames:scores:<game>
    // key. Cloud: games.<game>.bests[<mode>] (max). A couple of games keep a scores key
    // for shell bookkeeping but own a bespoke descriptor below (Beam, and Rune Stones'
    // Sandbag) — EXCLUDE stops them being counted or offered twice. 'sleigh-dev' holds
    // Sleigh Express test scores from before its scores synced; they stay on the device.
    var EXCLUDE = { 'beam': 1, 'rune-stones': 1, 'sleigh-dev': 1 };
    function scoreGames() { return idsUnder(PREFIX + ':scores:'); }
    DESCRIPTORS.push({
        read: function () {
            var o = {};
            scoreGames().forEach(function (g) { if (EXCLUDE[g]) return; var d = rd(PREFIX + ':scores:' + g, null); if (d && d.best && !isEmpty(d.best)) o[g] = d.best; });
            return o;
        },
        write: function (obj) {
            // union of present games (bespoke ones excluded) and those in obj, so a
            // restore can both set and clear.
            var games = {}; scoreGames().forEach(function (g) { if (!EXCLUDE[g]) games[g] = 1; }); Object.keys(obj || {}).forEach(function (g) { games[g] = 1; });
            Object.keys(games).forEach(function (g) {
                var key = PREFIX + ':scores:' + g, d = rd(key, { best: {}, recent: [] }) || { best: {}, recent: [] };
                d.best = (obj && obj[g]) || {};
                wr(key, d);
            });
        },
        // clear() wipes ALL scores keys (incl. the excluded ones) so a sign-in can't
        // leave stale guest bests behind anywhere.
        clear: function () { scoreGames().forEach(function (g) { var key = PREFIX + ':scores:' + g, d = rd(key, null); if (d) { d.best = {}; wr(key, d); } }); },
        merge: function (a, b) { var out = {}, g; for (g in (a || {})) out[g] = a[g]; for (g in (b || {})) out[g] = mergeMap(out[g], b[g], Math.max); return out; },
        listGames: function (recs) { return Object.keys(recs || {}).map(function (g) { return { key: g, display: g }; }); },
        subset: function (recs, keys) { var o = {}; Object.keys(recs || {}).forEach(function (g) { if (keys[g]) o[g] = recs[g]; }); return o; },
        without: function (recs, keys) { var o = {}; Object.keys(recs || {}).forEach(function (g) { if (!keys[g]) o[g] = recs[g]; }); return o; },
        toProfile: function (obj) { var games = {}; Object.keys(obj || {}).forEach(function (g) { if (!isEmpty(obj[g])) games[g] = { bests: obj[g] }; }); return { games: games }; },
        fromProfile: function (prof) { var o = {}, games = (prof && prof.games) || {}; Object.keys(games).forEach(function (g) { if (EXCLUDE[g]) return; var b = games[g] && games[g].bests; if (b && !isEmpty(b)) o[g] = Object.assign({}, b); }); return o; },
    });

    // (2) Beam — best finishing place per difficulty notch (lower is better).
    // Local: arcadeGames:beam:solo:n<notch> = { played, wins, best }. Cloud: games.beam.ranks[<notch>] = best (min).
    function beamKey(n) { return PREFIX + ':beam:solo:n' + n; }
    DESCRIPTORS.push({
        read: function () { var o = {}; for (var n = 0; n < 32; n++) { var st = rd(beamKey(n), null); if (st && st.best) o[n] = st; } return o; },
        write: function (obj) { for (var n = 0; n < 32; n++) { var k = beamKey(n); if (obj && obj[n]) wr(k, obj[n]); else del(k); } },   // like the others, a restore both sets and clears
        clear: function () { for (var n = 0; n < 32; n++) del(beamKey(n)); },
        listGames: function (recs) { return isEmpty(recs) ? [] : [{ key: 'beam', display: 'beam' }]; },
        subset: function (recs, keys) { return keys['beam'] ? (recs || {}) : {}; },
        without: function (recs, keys) { return keys['beam'] ? {} : (recs || {}); },
        merge: function (a, b) {
            var out = {}, n; for (n in (a || {})) out[n] = Object.assign({}, a[n]);
            for (n in (b || {})) {
                var x = out[n] || {}, y = b[n];
                out[n] = {
                    best: (x.best && y.best) ? Math.min(x.best, y.best) : (x.best || y.best || 0),
                    wins: Math.max(x.wins || 0, y.wins || 0),
                    played: Math.max(x.played || 0, y.played || 0),
                };
            }
            return out;
        },
        toProfile: function (obj) { var ranks = {}; Object.keys(obj || {}).forEach(function (n) { if (obj[n].best) ranks[n] = obj[n].best; }); return isEmpty(ranks) ? { games: {} } : { games: { 'beam': { ranks: ranks } } }; },
        fromProfile: function (prof) { var o = {}, ranks = (prof && prof.games && prof.games.beam && prof.games.beam.ranks) || {}; Object.keys(ranks).forEach(function (n) { o[n] = { best: ranks[n] }; }); return o; },
    });

    // (3) Rune Stones — Sandbag bests (max) live in the prefs blob alongside device
    // settings, so we touch only the record fields. Cloud: games.rune-stones.sandbag[<level>] = {total,spin}.
    var RK = PREFIX + ':prefs:rune-stones';
    DESCRIPTORS.push({
        read: function () { var p = rd(RK, {}) || {}; var o = {}; if (p.sandbox) o.sandbox = p.sandbox; if (p.bestRounds) o.bestRounds = p.bestRounds; if (p.bestSpin) o.bestSpin = p.bestSpin; return o; },
        write: function (obj) { var p = rd(RK, {}) || {}; p.sandbox = (obj && obj.sandbox) || {}; p.bestRounds = (obj && obj.bestRounds) || {}; p.bestSpin = (obj && obj.bestSpin) || {}; wr(RK, p); },
        clear: function () { var p = rd(RK, null); if (!p) return; delete p.sandbox; delete p.bestRounds; delete p.bestSpin; wr(RK, p); },
        listGames: function (recs) { recs = recs || {}; var has = !isEmpty(recs.sandbox || {}) || !isEmpty(recs.bestRounds || {}) || !isEmpty(recs.bestSpin || {}); return has ? [{ key: 'rune-stones', display: 'rune-stones' }] : []; },
        subset: function (recs, keys) { return keys['rune-stones'] ? (recs || {}) : {}; },
        without: function (recs, keys) { return keys['rune-stones'] ? {} : (recs || {}); },
        merge: function (a, b) {
            a = a || {}; b = b || {};
            var sandbox = {}, lv; var la = a.sandbox || {}, lb = b.sandbox || {};
            var levels = {}; Object.keys(la).forEach(function (k) { levels[k] = 1; }); Object.keys(lb).forEach(function (k) { levels[k] = 1; });
            for (lv in levels) {
                var x = la[lv] || {}, y = lb[lv] || {};
                sandbox[lv] = {
                    bestTotal: Math.max(x.bestTotal || 0, y.bestTotal || 0) || undefined,
                    bestSpin: Math.max(x.bestSpin || 0, y.bestSpin || 0) || undefined,
                };
            }
            return { sandbox: sandbox, bestRounds: mergeMap(a.bestRounds, b.bestRounds, Math.min), bestSpin: mergeMap(a.bestSpin, b.bestSpin, Math.max) };
        },
        toProfile: function (obj) { var sandbag = {}, sb = (obj && obj.sandbox) || {}; Object.keys(sb).forEach(function (lv) { var e = sb[lv], p = {}; if (e.bestTotal != null) p.total = e.bestTotal; if (e.bestSpin != null) p.spin = e.bestSpin; if (Object.keys(p).length) sandbag[lv] = p; }); return isEmpty(sandbag) ? { games: {} } : { games: { 'rune-stones': { sandbag: sandbag } } }; },
        fromProfile: function (prof) { var o = { sandbox: {} }, sb = (prof && prof.games && prof.games['rune-stones'] && prof.games['rune-stones'].sandbag) || {}; Object.keys(sb).forEach(function (lv) { o.sandbox[lv] = { bestTotal: sb[lv].total, bestSpin: sb[lv].spin }; }); return o; },
    });

    // (4) Puzzle solves — count (max) and fastest time in ms (min) per board, i.e. per
    // "<size>x<size>:<difficulty>" bucket. Local: puzzleGames:solves:<game> = { byBucket,
    // best, recent } written by js/puzzle.js (recent is a device-only log). Cloud:
    // games.<game>.solves[<bucket>] and games.<game>.fastest[<bucket>]. Counts merge by
    // max, not sum: the same solves are seen again on every sync.
    var SOLVES = 'puzzleGames:solves:', SOLVE_EXCLUDE = { 'unshackle-free': 1, 'unshackle-match': 1 };   // per-mode logs Unshackle keeps beside its shell log
    function solveGames() { return idsUnder(SOLVES).filter(function (g) { return !SOLVE_EXCLUDE[g]; }); }
    function solveRecord(c, b) {
        var counts = {}, best = {};
        Object.keys(c || {}).forEach(function (k) { if (typeof c[k] === 'number' && c[k] > 0) counts[k] = Math.floor(c[k]); });
        Object.keys(b || {}).forEach(function (k) { if (typeof b[k] === 'number' && b[k] > 0) best[k] = Math.round(b[k]); });
        return isEmpty(counts) && isEmpty(best) ? null : { c: counts, b: best };
    }
    DESCRIPTORS.push({
        read: function () {
            var o = {};
            solveGames().forEach(function (g) { var d = rd(SOLVES + g, null), r = d && solveRecord(d.byBucket, d.best); if (r) o[g] = r; });
            return o;
        },
        write: function (obj) {
            var games = {}; solveGames().forEach(function (g) { games[g] = 1; }); Object.keys(obj || {}).forEach(function (g) { games[g] = 1; });
            Object.keys(games).forEach(function (g) {
                var key = SOLVES + g, d = rd(key, null) || {}, r = obj && obj[g];
                d.byBucket = (r && r.c) || {}; d.best = (r && r.b) || {};
                if (!r) d.recent = [];   // a cleared identity keeps no solve log either
                wr(key, d);
            });
        },
        clear: function () { solveGames().forEach(function (g) { wr(SOLVES + g, { byBucket: {}, best: {}, recent: [] }); }); },
        merge: function (a, b) {
            var out = {}, g;
            for (g in (a || {})) out[g] = a[g];
            for (g in (b || {})) {
                var x = out[g] || {}, y = b[g] || {};
                out[g] = solveRecord(mergeMap(x.c, y.c, Math.max), mergeMap(x.b, y.b, Math.min)) || { c: {}, b: {} };
            }
            return out;
        },
        listGames: function (recs) { return Object.keys(recs || {}).filter(function (g) { return !isEmpty(recs[g] && recs[g].c); }).map(function (g) { return { key: g, display: g }; }); },
        subset: function (recs, keys) { var o = {}; Object.keys(recs || {}).forEach(function (g) { if (keys[g]) o[g] = recs[g]; }); return o; },
        without: function (recs, keys) { var o = {}; Object.keys(recs || {}).forEach(function (g) { if (!keys[g]) o[g] = recs[g]; }); return o; },
        toProfile: function (obj) {
            var games = {};
            Object.keys(obj || {}).forEach(function (g) {
                var r = obj[g] || {}, frag = {};
                if (!isEmpty(r.c)) frag.solves = r.c;
                if (!isEmpty(r.b)) frag.fastest = r.b;
                if (!isEmpty(frag)) games[g] = frag;
            });
            return { games: games };
        },
        fromProfile: function (prof) {
            var o = {}, games = (prof && prof.games) || {};
            Object.keys(games).forEach(function (g) { var x = games[g] || {}, r = (x.solves || x.fastest) && solveRecord(x.solves, x.fastest); if (r && !SOLVE_EXCLUDE[g]) o[g] = r; });
            return o;
        },
    });

    // --- record migrations -----------------------------------------------------
    // A growing, ORDERED list of one-time transforms, for when a game changes its record
    // STRUCTURE (modes added/removed, keys renamed). To add one: append { at, note, scores }.
    //   at:     a fixed UTC-ms timestamp (its identity; must only ever increase down the list).
    //   scores: fn(map) → map, where map is the generic high-score map { gameId: { modeKey: best } }.
    //           ONLY touch the game(s) you mean to — anything you leave untouched is preserved.
    //           MUST be idempotent (re-running is a no-op): a failed/offline run gets retried.
    // A dedicated watermark records how far each store has migrated — profile.recordsMigratedAt for
    // an account, the arcadeGames:migratedAt key locally — so each migration runs at most once per store.
    // (Firestore setDoc(merge) can't DROP fields, so cloud removals are applied via deleteField below.)
    var MIGRATIONS = [
        {
            at: 1793577600000,   // 2026-11-02, this deploy. prime-zuma: levels became 4×6; endless keys became per (style, field).
            note: 'prime-zuma: drop high-score keys for modes that no longer exist',
            scores: function (map) {
                var pz = map && map['prime-zuma']; if (!pz) return map;     // every OTHER game is left untouched
                var valid = {}, w, l;
                for (w = 1; w <= 4; w++) for (l = 1; l <= 6; l++) valid['L' + w + '-' + l] = 1;                       // levels 1-1 … 4-6
                ['balanced', 'gnarly', 'blitz', 'hardPrimes'].forEach(function (d) {                                  // endless: one per (style, field)
                    ['vortex', 'box', 'serpent', 'star', 'twin', 'tri', 'maze', 'duo', 'trine'].forEach(function (f) { valid['E-' + d + '-' + f] = 1; });
                });
                var kept = {}; Object.keys(pz).forEach(function (k) { if (valid[k] || /^(L5-|clear_|ach_)/.test(k)) kept[k] = pz[k]; });   // and what came later: an account new today runs this too
                map['prime-zuma'] = kept;
                return map;
            },
        },
        {
            at: 1797206400000,   // 2026-12-14. trash-toss: unified flight replaced the per-object physics (and re-scored bins),
                                 // so every earlier CPU high is from a different game. Clear them all; new highs start fresh.
            note: 'trash-toss: drop every high score recorded under the old physics',
            scores: function (map) {
                if (!map || !map['trash-toss']) return map;   // every OTHER game is left untouched
                map['trash-toss'] = {};
                return map;
            },
        },
        {
            at: 1798131600000,   // 2026-12-25. sleigh: districts cleared (`cleared`, 1-5) became starting points reached
                                 // (`reached`, 1-10: each district and its boss, in the order met). Clearing c districts
                                 // reached the start of district c + 1, point 2c + 1.
            note: 'sleigh: cleared districts become starting points reached',
            scores: function (map) {
                var s = map && map.sleigh; if (!s || s.cleared == null) return map;   // every OTHER game is left untouched
                s.reached = Math.max(s.reached || 0, Math.min(10, 2 * s.cleared + 1));
                delete s.cleared;
                return map;
            },
        },
        {
            at: 1798286400000,   // 2026-12-26. sleigh: four nights, records per night and achievements. The first night's
                                 // `reached` (1-11: ten points, then dawn) becomes `reach1` over its new route, where the
                                 // mech snowman comes before the dragon: points up to downtown keep their place, the dragon
                                 // and dawn move one on. Dawn reached means the dragon was beaten (`ach_dragon`). The old
                                 // all-boss second night's `reached2` no longer matches any route and is dropped.
            note: 'sleigh: first-night progress becomes reach1, dawn the dragon achievement; reached2 dropped',
            scores: function (map) {
                var s = map && map.sleigh; if (!s || (s.reached == null && s.reached2 == null)) return map;   // every OTHER game is left untouched
                if (s.reached != null) {
                    s.reach1 = Math.max(s.reach1 || 0, s.reached >= 10 ? s.reached + 1 : s.reached);
                    if (s.reached >= 11) s.ach_dragon = 1;
                    delete s.reached;
                }
                delete s.reached2;
                return map;
            },
        },
    ];
    var MIGR_MARK = PREFIX + ':migratedAt';   // local (live-keys) watermark
    function migrationsLatestAt() { return MIGRATIONS.reduce(function (m, x) { return Math.max(m, x.at || 0); }, 0); }
    function migrateScoresMap(map, from) {   // apply every migration newer than `from`; returns { map, to }
        from = from || 0;
        MIGRATIONS.forEach(function (mg) { if ((mg.at || 0) > from && typeof mg.scores === 'function') map = mg.scores(map) || map; });
        return { map: map, to: Math.max(from, migrationsLatestAt()) };
    }
    // deleteField sentinels for score keys the migration dropped (so a merge-save actually removes them in the cloud)
    function scoreDeletes(before, after) {
        var N = net(), delFn = N && N.field && N.field.delete; if (!delFn) return null;
        var out = {};
        Object.keys(before || {}).forEach(function (g) {
            var b = before[g] || {}, a = (after && after[g]) || {}, gone = {};
            Object.keys(b).forEach(function (k) { if (!(k in a)) gone[k] = delFn(); });
            if (Object.keys(gone).length) out[g] = gone;
        });
        return Object.keys(out).length ? out : null;
    }
    // Run pending migrations on the LIVE localStorage high scores (guest, or an account's working copy). Idempotent + watermarked.
    function migrateLiveScores() {
        var from = 0; try { from = +(localStorage.getItem(MIGR_MARK) || 0) || 0; } catch (e) { from = 0; }
        if (from >= migrationsLatestAt()) return;
        var d = DESCRIPTORS[0], res = migrateScoresMap(d.read(), from);
        d.write(res.map);
        // While an account is signed in, the guest's records wait in their drawer: migrate them
        // too, or signing out would bring the retired ones back with the watermark already past.
        var drawer = bucketGet('guest');
        if (drawer && drawer[0]) {
            drawer[0] = migrateScoresMap(drawer[0], from).map;
            Object.keys(drawer[0]).forEach(function (g) { if (isEmpty(drawer[0][g])) delete drawer[0][g]; });   // an emptied game is not claimable
            bucketSet('guest', drawer);
        }
        try { localStorage.setItem(MIGR_MARK, String(res.to)); } catch (e) { /* ignore */ }
    }

    // --- bucket (drawer) management -------------------------------------------
    function snapshot() { var o = []; DESCRIPTORS.forEach(function (d) { o.push(d.read()); }); return o; }
    function restore(arr) { DESCRIPTORS.forEach(function (d, i) { var rec = arr && arr[i]; if (rec && !isEmpty(rec)) d.write(rec); else d.clear(); }); }
    function bucketGet(scope) { return rd(BUCKET + scope, null); }
    function bucketSet(scope, arr) { return wr(BUCKET + scope, arr); }
    function bucketHasRecords(scope) { var a = bucketGet(scope); return !!(a && a.some(function (r) { return !isEmpty(r); })); }

    // --- recently played (launcher sort) ----------------------------------------
    // js/site-analytics.js stamps each game page open into RECENT_KEY under the live
    // scope ('guest' or a uid), so a guest's list never mixes into an account. A signed-in
    // account's list also lives in profiles/{uid}.recentGames and follows the player: it
    // rides on the profile read/write below, adding no read and a write only when changed.
    var RECENT_KEY = 'gamebox:recent-games';
    function cleanRecent(map) {
        var limit = Date.now() + 86400000, list = [];
        Object.keys(map && typeof map === 'object' ? map : {}).forEach(function (file) {
            var at = map[file];
            if (/^[a-z0-9-]{1,40}\.html$/.test(file) && typeof at === 'number' && isFinite(at) && at > 0 && at < limit) list.push([file, Math.floor(at)]);
        });
        // Newest first: a stable order, so two equal lists also compare equal as JSON.
        list.sort(function (a, b) { return b[1] - a[1] || (a[0] < b[0] ? -1 : 1); });
        var out = {}; list.slice(0, 100).forEach(function (entry) { out[entry[0]] = entry[1]; });
        return out;
    }
    function mergeRecent(a, b) { return cleanRecent(mergeMap(a, b, Math.max)); }

    // --- state + callbacks -----------------------------------------------------
    var appliedCbs = [], claimCbs = [], claimOffered = false, pendingOffer = null;
    var profileCbs = [], lastProfile = null;
    var profileEpoch = 0, profileRevision = 0, profileEdits = {};
    var shownScope = null;   // the identity this tab last painted
    function fireProfile(uid, profile) {
        var current = account();
        if (!current || current.uid !== uid) return;
        lastProfile = { uid: uid, data: profile };
        // The profile is the nickname's source of truth: show it (or the Google name) everywhere.
        var N = net(); if (N && N.applyNickname) N.applyNickname(uid, profile && profile.nickname);
        profileCbs.forEach(function (fn) { try { fn(profile, uid); } catch (e) { /* ignore */ } });
    }
    function fireApplied() { appliedCbs.forEach(function (fn) { try { fn(); } catch (e) { /* ignore */ } }); }
    function net() { var N = window.ArcadeNet; return (N && N.ok && N.profile) ? N : null; }
    function account() { var N = net(); if (!N) return null; var u = N.currentUser(); return (u && !u.anon) ? u : null; }
    function liveScope() { try { return localStorage.getItem(ACTIVE_KEY) || 'guest'; } catch (e) { return 'guest'; } }
    function setLiveScope(s) { try { localStorage.setItem(ACTIVE_KEY, s); return true; } catch (e) { return false; } }

    // Pull the signed-in profile, merge both ways into the live keys, push anything
    // local holds better. Resolves with the profile doc (or null). No-op for guests.
    function pullMergePush() {
        var acct = account(); if (!acct) return Promise.resolve(null);
        var N = net(), epoch = profileEpoch, revision = profileRevision;
        return N.profile.get(acct.uid).then(function (prof) {
            prof = prof || {};
            // The account can change while the read is in flight, here or in another tab. The
            // live keys then hold someone else's records: merging would mix two identities.
            var current = account();
            if (!current || current.uid !== acct.uid) return null;
            if (liveScope() !== acct.uid) {
                if (epoch === profileEpoch && revision === profileRevision) fireProfile(acct.uid, prof);
                return null;
            }
            var cloudMark = +(prof.recordsMigratedAt || 0) || 0, runMigr = cloudMark < migrationsLatestAt();
            var games = {}, changed = false, dels = null, cloudBehind = false;
            DESCRIPTORS.forEach(function (d, i) {
                var local = d.read(), cloud = d.fromProfile(prof);
                var merged = d.merge(local, cloud);
                if (i === 0 && runMigr) {   // generic high scores: run any pending record migrations on the merged map
                    var before = {}; Object.keys(merged).forEach(function (g) { before[g] = Object.assign({}, merged[g]); });
                    merged = migrateScoresMap(merged, cloudMark).map;
                    dels = scoreDeletes(before, merged);   // keys the migration removed → explicit cloud field deletions
                }
                d.write(merged);
                if (JSON.stringify(merged) !== JSON.stringify(local)) changed = true;
                if (stable(d.toProfile(merged)) !== stable(d.toProfile(cloud))) cloudBehind = true;
                // Each descriptor contributes a { games: { <id>: {...} } } fragment; the
                // ids are disjoint across descriptors, so a shallow per-id assign is enough.
                var frag = d.toProfile(merged).games || {};
                Object.keys(frag).forEach(function (id) { games[id] = Object.assign(games[id] || {}, frag[id]); });
            });
            // What the account holds now, for onProfile: the cloud's answer is older than this device's newest records.
            var merged = Object.assign({}, prof.games);
            Object.keys(dels || {}).forEach(function (g) { delete merged[g]; });
            Object.keys(games).forEach(function (g) { merged[g] = Object.assign({}, merged[g], games[g]); });
            if (dels) Object.keys(dels).forEach(function (g) { games[g] = games[g] || {}; games[g].bests = Object.assign(games[g].bests || {}, dels[g]); });   // fold in deleteField() sentinels so the merge-save drops the removed cloud keys
            var save = { games: games, name: acct.name || null };
            if (runMigr) save.recordsMigratedAt = migrationsLatestAt();
            // Recently played: newest time per game from this device and the cloud.
            var allRecent = rd(RECENT_KEY, {}) || {}, localRecent = cleanRecent(allRecent[acct.uid]), cloudRecent = cleanRecent(prof.recentGames);
            var recent = mergeRecent(localRecent, cloudRecent);
            if (JSON.stringify(recent) !== JSON.stringify(localRecent)) { allRecent[acct.uid] = recent; wr(RECENT_KEY, allRecent); changed = true; }
            var recentChanged = JSON.stringify(recent) !== JSON.stringify(cloudRecent);
            if (recentChanged) save.recentGames = recent;
            // Write only what the cloud lacks: a record it doesn't hold yet, a migration, the
            // recently played list or a renamed account. An unchanged visit costs no write.
            if (cloudBehind || dels || runMigr || recentChanged || (prof.name || null) !== save.name) { try { N.profile.save(acct.uid, save); } catch (e) { /* ignore */ } }
            if (changed) fireApplied();
            if (epoch === profileEpoch) {
                // A read started before an acknowledged settings save must not
                // replace the newer metadata with its older response.
                var metadata = Object.assign({}, prof, { games: merged });
                Object.keys(profileEdits).forEach(function (key) { if (profileEdits[key].revision > revision) metadata[key] = profileEdits[key].value; });
                fireProfile(acct.uid, metadata);
            }
            return prof;
        }).catch(function () { return null; });
    }
    function sync() { return pullMergePush().then(function (prof) { return !!prof; }); }
    function rememberMetadata(acct, epoch, save) {
        if (epoch !== profileEpoch || !account() || account().uid !== acct.uid) return false;
        profileRevision++;
        Object.keys(save).forEach(function (key) { profileEdits[key] = { revision: profileRevision, value: save[key] }; });
        fireProfile(acct.uid, Object.assign({}, lastProfile && lastProfile.uid === acct.uid ? lastProfile.data : {}, save));
        return true;
    }
    function saveAnnouncementAcknowledgement(expectedUid, operation) {
        var acct = account(), N = net(), epoch = profileEpoch;
        if (!acct || acct.uid !== expectedUid || !N.announcements) return Promise.reject(new Error('profile/account-changed'));
        return Promise.resolve(operation(N.announcements)).then(function (result) {
            if (!result.saved || epoch !== profileEpoch || !account() || account().uid !== acct.uid) return false;
            var reads = Object.assign({}, lastProfile && lastProfile.uid === acct.uid ? lastProfile.data.announcementReads || {} : {});
            Object.keys(result.reads).forEach(function (key) {
                if (Number.isInteger(result.reads[key]) && (!Number.isInteger(reads[key]) || result.reads[key] > reads[key])) reads[key] = result.reads[key];
            });
            return rememberMetadata(acct, epoch, { announcementReads: reads });
        });
    }
    function saveAnnouncementRead(id, revision, expectedUid) {
        return saveAnnouncementAcknowledgement(expectedUid, function (announcements) { return announcements.markRead(id, revision); });
    }
    function saveAllAnnouncementReads(versions, expectedUid) {
        return saveAnnouncementAcknowledgement(expectedUid, function (announcements) { return announcements.markAllRead(versions); });
    }
    function saveProfileFields(patch, expectedUid) {
        var acct = account(), N = net(), epoch = profileEpoch;
        if (!acct || expectedUid && acct.uid !== expectedUid) return Promise.reject(new Error('profile/account-changed'));
        // Keep score payloads under the record engine; this API saves flat metadata.
        var allowed = ['birthday', 'nickname', 'face'];
        if (!patch || Object.keys(patch).some(function (key) { return allowed.indexOf(key) === -1; })) return Promise.reject(new Error('profile/invalid-fields'));
        var save = Object.assign({}, patch);
        if (!N.profile.saveFields) return Promise.reject(new Error('profile/unavailable'));
        return Promise.resolve(N.profile.saveFields(acct.uid, save)).then(function () {
            return rememberMetadata(acct, epoch, save);
        });
    }

    // Which of the guest drawer's games does the signed-in account NOT have yet? Those
    // are the only ones worth claiming ("has a game" = any record for it, so a game is
    // claimable into a given account at most once). Returns [{ i, key, display }].
    function computeOffers() {
        var guest = bucketGet('guest'); if (!guest) return [];
        var offers = [];
        DESCRIPTORS.forEach(function (d, i) {
            var acctKeys = {}; d.listGames(d.read()).forEach(function (x) { acctKeys[x.key] = 1; });
            d.listGames(guest[i] || {}).forEach(function (x) { if (!acctKeys[x.key]) offers.push({ i: i, key: x.key, display: x.display }); });
        });
        return offers;
    }

    // Claim = MOVE the offered games from the guest drawer into the account: merge them
    // into the live keys, push, then drop just those games from the drawer. Games the
    // account already had are left in the drawer untouched.
    function doClaim(offers) {
        if (!account() || !offers || !offers.length) return;
        var guest = bucketGet('guest') || [];
        var byDesc = {}; offers.forEach(function (o) { (byDesc[o.i] = byDesc[o.i] || {})[o.key] = 1; });
        DESCRIPTORS.forEach(function (d, i) {
            var keys = byDesc[i]; if (!keys) return;
            var moved = d.subset(guest[i] || {}, keys);
            if (isEmpty(moved)) return;
            d.write(d.merge(d.read(), moved));
            guest[i] = d.without(guest[i] || {}, keys);
        });
        bucketSet('guest', guest);
        pendingOffer = null;
        fireApplied();
        sync();
    }

    // Offer the per-game claim at sign-in, for games the account lacks but the device
    // has. Remembered as `pendingOffer` so a listener that registers slightly later
    // (the launcher) still receives it.
    function maybeOfferClaim(prof) {
        if (claimOffered || !prof) return;          // prof null = offline; try again next sign-in
        var offers = computeOffers(); if (!offers.length) return;
        claimOffered = true;
        pendingOffer = { games: offers.map(function (o) { return o.display; }), claim: function () { doClaim(offers); } };
        claimCbs.forEach(function (fn) { try { fn(pendingOffer); } catch (e) { /* ignore */ } });
    }

    // Put the guest's live records away and hand the live keys to `scope`. The guest has no
    // other copy, so with storage too full for the drawer nothing moves and this returns
    // false: the live keys stay the guest's and the account's records wait for room.
    function leaveGuest(scope) {
        var live = snapshot(), left = bucketGet('guest'), guest = left ? mergeAll(live, left) : live;
        if (bucketSet('guest', guest) && setLiveScope(scope)) { restore(null); return true; }
        restore(null);                              // clearing the live keys first usually makes the room
        if (bucketSet('guest', guest) && setLiveScope(scope)) return true;
        if (left) bucketSet('guest', left); else del(BUCKET + 'guest');
        restore(live);
        return false;
    }

    // Signing out: the live keys take the guest's drawer back. The drawer goes last, and only
    // once every record can be read back: with storage nearly full it is still the complete copy.
    // Another tab may do the same at any point, so read the drawer before checking the scope.
    function returnToGuest() {
        var guest = bucketGet('guest');
        if (liveScope() === 'guest') return;
        restore(null);
        restore(guest);
        if (!holds(guest)) {
            del(BUCKET + 'guest');                  // the records may need the drawer's room
            restore(guest);
            if (!holds(guest)) { restore(null); bucketSet('guest', guest); restore(guest); }
        }
        setLiveScope('guest');
        if (holds(guest)) del(BUCKET + 'guest');
    }
    // A drawer still there while the guest is live holds records that did not fit then: try again.
    function finishReturn() {
        var left = bucketGet('guest'); if (!left) return;
        var all = mergeAll(snapshot(), left);
        restore(all);
        if (holds(all)) del(BUCKET + 'guest');
        fireApplied();
    }
    function mergeAll(a, b) { return DESCRIPTORS.map(function (d, i) { return d.merge(a[i] || {}, b[i] || {}); }); }
    // Whether the live keys hold exactly these records (key order and empty maps aside).
    function holds(arr) {
        function tidy(v) {
            if (!v || typeof v !== 'object') return v;
            var out = {}; Object.keys(v).sort().forEach(function (k) { var x = tidy(v[k]); if (x !== undefined) out[k] = x; });
            return isEmpty(out) ? undefined : out;
        }
        return snapshot().every(function (rec, i) { return JSON.stringify(tidy(rec)) === JSON.stringify(tidy(arr && arr[i])); });
    }

    function onAuth(u) {
        var newScope = (u && !u.anon) ? u.uid : 'guest';
        var cur = liveScope(), stale = shownScope !== null && shownScope !== newScope;
        shownScope = newScope;
        if (newScope === cur) {                     // same identity still live (reload / navigation)
            if (stale) fireApplied();               // another tab already swapped the live records: only repaint
            if (newScope !== 'guest') pullMergePush();   // reconcile with the cloud; do NOT re-offer the claim
            else finishReturn();
            return;
        }
        // --- identity transition (an actual sign-in or sign-out) ---
        lastProfile = null;
        profileEpoch++; profileRevision = 0; profileEdits = {};
        claimOffered = false; pendingOffer = null;
        if (newScope === 'guest') {                 // signing out → bring the guest drawer back
            returnToGuest();
            fireApplied();
            return;
        }
        // signing in → keep the guest's records for later / for the claim, and clear live so they can't leak in
        if (cur === 'guest') {
            if (!leaveGuest(newScope)) { pullMergePush(); return; }   // still loads the profile (nickname, birthday)
        } else {
            restore(null);
            setLiveScope(newScope);
        }
        fireApplied();
        pullMergePush().then(maybeOfferClaim);      // fill from the cloud, then maybe offer the per-game claim
    }

    function start() {
        var N = window.ArcadeNet;
        if (N && N.ok && N.onAuth) N.onAuth(onAuth);
    }
    // Signing out used to leave the restored drawer behind. finishReturn() would take that stale
    // copy for records that did not fit and bring back what migrations have since retired, so
    // drop it once. A drawer kept while an account is live is still the guest's only copy.
    var DRAWER_MARK = PREFIX + ':drawerChecked';
    function dropStaleDrawer() {
        if (rd(DRAWER_MARK, 0) || !wr(DRAWER_MARK, 1)) return;
        if (liveScope() === 'guest') del(BUCKET + 'guest');
    }
    dropStaleDrawer();
    migrateLiveScores();   // prune the LIVE local high scores to the current record structure on every load (idempotent, watermarked); the cloud copy is handled in pullMergePush
    if (window.ArcadeNet) start();
    else window.addEventListener('arcade-net-ready', start, { once: true });

    window.CloudSync = {
        // games: repaint when the live records change
        onApplied: function (fn) { if (typeof fn === 'function') appliedCbs.push(fn); },
        // Account metadata from the existing profile read; never adds a read/listener.
        onProfile: function (fn) {
            if (typeof fn !== 'function') return;
            profileCbs.push(fn);
            var current = account();
            if (lastProfile && current && current.uid === lastProfile.uid) {
                try { fn(lastProfile.data, lastProfile.uid); } catch (e) { /* ignore */ }
            }
        },
        // games: call after writing a new local best so it reaches the cloud
        sync: sync,
        saveProfileFields: saveProfileFields,
        saveAnnouncementRead: saveAnnouncementRead,
        saveAllAnnouncementReads: saveAllAnnouncementReads,
        // launcher: receive the per-game claim offer, { games: [displayId], claim: fn }
        onClaimOffer: function (fn) { if (typeof fn !== 'function') return; claimCbs.push(fn); if (pendingOffer) { try { fn(pendingOffer); } catch (e) { /* ignore */ } } },
        hasGuestRecords: function () { return bucketHasRecords('guest'); },
    };
})();
