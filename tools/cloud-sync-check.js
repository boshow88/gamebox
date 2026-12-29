/* CloudSync identity edges (js/cloud-sync.js): records must never cross between the guest
   and an account, or between two accounts, and a guest's own records must survive a
   sign-in and sign-out. Runs the real module against in-memory storage and profiles. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/cloud-sync.js'), 'utf8');
const MARK = 'arcadeGames:migratedAt', SCOPE = 'arcadeGames:activeScope', DRAWER = 'arcadeGames:bucket:guest';
const LADDER = 'arcadeGames:scores:colour-ladder', STORM = 'arcadeGames:scores:bullet-storm';
const A = { uid: 'uid-a', anon: false, name: 'A' }, B = { uid: 'uid-b', anon: false, name: 'B' };
const now = Date.now();
const scores = best => JSON.stringify({ best, recent: [] });
const bests = (local, key) => (JSON.parse(local.getItem(key)) || {}).best || {};
const plain = value => JSON.parse(JSON.stringify(value));
const flush = async () => { for (let i = 0; i < 8; i++) await new Promise(setImmediate); };

// `limit`: total characters the storage holds, like a browser's quota.
function storage(initial = {}, max = Infinity) {
    const map = new Map(Object.entries(initial));
    const used = () => [...map].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
    const limit = typeof max === 'function' ? max : () => max;
    return {
        before: null,   // called ahead of every access: where another tab can cut in
        used, get length() { return map.size; }, key: i => [...map.keys()][i] ?? null,
        getItem(key) { this.before?.(); return map.has(key) ? map.get(key) : null; },
        setItem(key, value) {
            this.before?.();
            const old = map.has(key) ? key.length + map.get(key).length : 0;
            if (used() - old + key.length + String(value).length > limit()) throw new Error('QuotaExceededError');
            map.set(key, String(value));
        },
        removeItem(key) { this.before?.(); map.delete(key); },
    };
}
// Firestore merge: true deep-merges maps.
function merge(a, b) {
    const out = Object.assign({}, a);
    for (const key of Object.keys(b)) out[key] = b[key] && typeof b[key] === 'object' ? merge(out[key] || {}, b[key]) : b[key];
    return out;
}
// One browser tab. Tabs given the same `local` share storage, as real ones do.
function openTab(local, clouds, network = {}) {
    let user = null, auth;
    const context = { localStorage: local, console, window: {
        addEventListener() {},
        ArcadeNet: { ok: true, onAuth: fn => { auth = fn; }, currentUser: () => user, field: { delete: () => null },
            profile: {
                get: async uid => { const read = plain(clouds[uid] || null); await network.gate; return read; },
                save: async (uid, data) => { clouds[uid] = merge(clouds[uid] || {}, plain(data)); },
                saveFields: async () => {},
            } },
    } };
    vm.runInNewContext(source, context);
    return { sync: context.window.CloudSync, auth: async next => { user = next; auth(next); await flush(); } };
}
const cloudOf = (name, best, extra) => ({ name, recordsMigratedAt: now, games: Object.assign({ 'colour-ladder': { bests: { default: best } } }, extra) });

(async () => {
    // 1. The account changes while its profile is still being read (slow network).
    for (const next of [null, B]) {
        const local = storage({ [MARK]: String(now), [LADDER]: scores({ default: 10 }), [STORM]: scores({ default: 77 }) });
        const clouds = { 'uid-a': cloudOf('A', 900), 'uid-b': cloudOf('B', 5) };
        let open; const network = { gate: new Promise(resolve => { open = resolve; }) };
        const tab = openTab(local, clouds, network);
        await tab.auth(null); await tab.auth(A); await tab.auth(next);
        open(); await flush();
        assert.equal(bests(local, LADDER).default, next ? 5 : 10, 'A late profile must not overwrite the records of whoever is live now');
        assert.deepEqual(clouds['uid-a'].games, cloudOf('A', 900).games, 'Another identity\'s records must not reach the first account');
        assert.deepEqual(clouds['uid-b'].games, cloudOf('B', 5).games, 'The first account\'s records must not reach the second');
    }
    {   // The same, signed out from another tab before this one hears about it.
        const local = storage({ [MARK]: String(now), [LADDER]: scores({ default: 10 }) });
        const clouds = { 'uid-a': cloudOf('A', 900) }, network = {};
        const first = openTab(local, clouds), second = openTab(local, clouds, network);
        await first.auth(null); await first.auth(A); await second.auth(A);
        let open; network.gate = new Promise(resolve => { open = resolve; });
        const pending = second.sync.sync();
        await first.auth(null); open(); await pending; await flush();
        assert.equal(bests(local, LADDER).default, 10, 'A read pending in another tab must not refill the guest\'s records');
    }

    // 2. Signing out brings back exactly the guest's Beam ranks, not the account's as well.
    {
        const local = storage({ [MARK]: String(now), 'arcadeGames:beam:solo:n2': '{"best":4}' });
        const tab = openTab(local, { 'uid-a': cloudOf('A', 900, { beam: { ranks: { 1: 1, 2: 1, 5: 2 } } }) });
        const ranks = () => { const out = {}; for (let n = 0; n < 32; n++) { const raw = local.getItem('arcadeGames:beam:solo:n' + n); if (raw) out[n] = JSON.parse(raw).best; } return out; };
        await tab.auth(null); await tab.auth(A);
        assert.deepEqual(ranks(), { 1: 1, 2: 1, 5: 2 }, 'Signed in: the account\'s ranks');
        await tab.auth(null);
        assert.deepEqual(ranks(), { 2: 4 }, 'Signed out: only the guest\'s own ranks');
    }

    // 3. Storage nearly full, from no spare room at all to plenty: whatever fits, the
    //    guest's only copy of their records survives a sign-in, a reload and a sign-out.
    for (let spare = 0; spare <= 1600; spare += 20) {
        const guest = {}; for (let i = 0; i < 40; i++) guest['mode-' + i] = 1000 + i;
        const initial = { [MARK]: String(now), [LADDER]: scores(guest), other: 'x'.repeat(500) };
        const local = storage(initial, storage(initial).used() + spare), clouds = { 'uid-a': cloudOf('A', 900) };
        let tab = openTab(local, clouds), profile = null;
        tab.sync.onProfile(value => { profile = value; });
        await tab.auth(null); await tab.auth(A);
        assert.equal(profile && profile.name, 'A', 'The profile still loads');
        const moved = local.getItem(SCOPE) === 'uid-a';
        if (spare === 1600) assert.ok(moved && bests(local, LADDER).default === 900, 'With room, signing in shows the account');
        if (!moved) assert.deepEqual(bests(local, LADDER), guest, 'Without room the live records stay the guest\'s');
        tab = openTab(local, clouds); await tab.auth(A);     // a reload while signed in
        await tab.auth(null);
        assert.deepEqual(bests(local, LADDER), guest, 'Guest records lost with ' + spare + ' characters to spare');
        assert.deepEqual(clouds['uid-a'].games['colour-ladder'], { bests: { default: 900 } }, 'Guest records must not reach the account');
    }

    //    The same when the storage fills up while signed in: signing out may not find room for
    //    every record, but the complete copy stays, and the records return once there is room.
    for (let spare = 0; spare <= 800; spare += 20) {
        const beam = {}; for (let n = 0; n < 12; n++) beam['arcadeGames:beam:solo:n' + n] = JSON.stringify({ best: 1, wins: 2, played: 5 + n });
        const initial = Object.assign({ [MARK]: String(now) }, beam), limits = { chars: Infinity };
        const local = storage(initial, () => limits.chars), clouds = { 'uid-a': cloudOf('A', 900) };
        const tab = openTab(local, clouds);
        await tab.auth(null); await tab.auth(A);
        limits.chars = local.used() + spare;
        await tab.auth(null);
        limits.chars = Infinity;
        await openTab(local, clouds).auth(null);            // the next page, with room again
        for (const key in beam) assert.equal(local.getItem(key), beam[key], 'Beam record lost with ' + spare + ' characters to spare');
        assert.equal(local.getItem(DRAWER), null, 'Everything is back, so the second copy goes');
    }
    //    And when the leftover meets another sign-in while storage is still full.
    for (let spare = 0; spare <= 800; spare += 40) {
        const beam = {}; for (let n = 0; n < 12; n++) beam['arcadeGames:beam:solo:n' + n] = JSON.stringify({ best: 1, wins: 2, played: 5 + n });
        const limits = { chars: Infinity }, local = storage(Object.assign({ [MARK]: String(now) }, beam), () => limits.chars), clouds = { 'uid-a': cloudOf('A', 900) };
        const tab = openTab(local, clouds);
        await tab.auth(null); await tab.auth(A);
        limits.chars = local.used() + spare;
        await tab.auth(null); await tab.auth(A); await tab.auth(null);
        limits.chars = Infinity;
        await openTab(local, clouds).auth(null);
        for (const key in beam) assert.equal(local.getItem(key), beam[key], 'Beam record lost after signing in again with ' + spare + ' characters to spare');
    }
    //    Another tab signing out at any single storage access of this one.
    for (let at = 1, done = false; !done; at++) {
        const local = storage({ [MARK]: String(now), [LADDER]: scores({ default: 10 }), 'arcadeGames:beam:solo:n2': '{"best":4}' }), clouds = { 'uid-a': cloudOf('A', 900) };
        const first = openTab(local, clouds), second = openTab(local, clouds);
        await first.auth(null); await second.auth(null); await first.auth(A); await second.auth(A);
        let count = 0, other = null;
        local.before = () => { if (++count === at) { local.before = null; other = second.auth(null); } };
        await first.auth(null);
        done = !other; local.before = null;
        await (other || second.auth(null));
        assert.equal(bests(local, LADDER).default, 10, 'Guest score lost when the other tab signs out at access ' + at);
        assert.equal(JSON.parse(local.getItem('arcadeGames:beam:solo:n2') || '{}').best, 4, 'Guest rank lost when the other tab signs out at access ' + at);
        assert.ok(at < 2000);
    }

    // 4. A record migration that lands while an account is signed in also reaches the guest's
    //    drawer, so retired records neither return on sign-out nor get claimed by an account.
    {
        const local = storage({ [SCOPE]: 'uid-a', [DRAWER]: JSON.stringify([{ 'trash-toss': { 'cpu-arena-easy': 999 }, 'colour-ladder': { default: 3 } }, {}, {}, {}]) });
        const tab = openTab(local, { 'uid-a': cloudOf('A', 900), 'uid-b': { name: 'B', recordsMigratedAt: now } });
        let offer = null; tab.sync.onClaimOffer(value => { offer = value; });
        await tab.auth(A); await tab.auth(null);
        assert.deepEqual(bests(local, 'arcadeGames:scores:trash-toss'), {}, 'Retired guest records must not come back');
        assert.equal(bests(local, LADDER).default, 3, 'Other guest records are untouched');
        await tab.auth(B);
        assert.deepEqual(plain(offer.games), ['colour-ladder'], 'Only current records are offered to an account');
    }

    //    An account that never synced runs every migration on what this device brings: Prime Zuma's
    //    first one keeps the kinds of keys that came after it.
    {
        const ZUMA = 'arcadeGames:scores:prime-zuma', kept = { 'L1-6': 5, 'L5-A': 7, 'clear_1-6': 1, ach_world1: 1 };
        const local = storage({ [SCOPE]: 'uid-b', [MARK]: String(now), [ZUMA]: scores({ ...kept, easy: 3 }) }), clouds = { 'uid-b': { name: 'B' } }, tab = openTab(local, clouds);
        await tab.auth(B);
        assert.deepEqual(bests(local, ZUMA), kept, 'Cleared levels and achievements stay; only the retired mode goes');
    }

    //    Older versions left the drawer behind on sign-out, and a migration has since retired what
    //    is in it: that copy is stale, not records waiting for room, so it must not come back.
    {
        const local = storage({ [MARK]: String(now), [LADDER]: scores({ default: 10 }),
            [DRAWER]: JSON.stringify([{ 'trash-toss': { 'cpu-arena-easy': 999 }, 'colour-ladder': { default: 3 } }, {}, {}, {}]) });
        const clouds = { 'uid-b': { name: 'B', recordsMigratedAt: now } }, tab = openTab(local, clouds);
        let offer = null; tab.sync.onClaimOffer(value => { offer = value; });
        await tab.auth(null);
        assert.deepEqual(bests(local, 'arcadeGames:scores:trash-toss'), {}, 'A retired record must not return from a leftover drawer');
        assert.equal(bests(local, LADDER).default, 10, 'The live guest records stay as they are');
        await tab.auth(B);
        assert.deepEqual(plain(offer.games), ['colour-ladder'], 'A retired record must not be offered to an account');
        offer.claim(); await flush();
        assert.equal((clouds['uid-b'].games || {})['trash-toss'], undefined, 'A retired record must not reach the cloud');
        await tab.auth(null);
        // From here on a leftover drawer is this version's own, and may be the only copy.
        local.setItem(DRAWER, JSON.stringify([{ 'colour-ladder': { default: 50 } }, {}, {}, {}]));
        await openTab(local, clouds).auth(null);
        assert.equal(bests(local, LADDER).default, 50, 'Records that did not fit at sign-out still come back');
    }

    // 5. Two open tabs: whichever hears of the sign-in or sign-out second finds the live
    //    records already swapped, and must still repaint them.
    {
        const local = storage({ [MARK]: String(now), [LADDER]: scores({ default: 10 }) }), clouds = { 'uid-a': cloudOf('A', 900) };
        const first = openTab(local, clouds), second = openTab(local, clouds);
        let shown = null; second.sync.onApplied(() => { shown = bests(local, LADDER).default; });
        await first.auth(null); await second.auth(null);
        assert.equal(shown, null, 'Loading a page repaints nothing by itself');
        await first.auth(A); await second.auth(A);
        assert.equal(shown, 900, 'The second tab shows the account\'s records');
        await first.auth(null); await second.auth(null);
        assert.equal(shown, 10, 'The second tab shows the guest\'s records again');
    }

    // 6. Storage blocked by the browser (every access throws): the page must still get its
    //    account, just without records.
    {
        const refuse = () => { throw new Error('SecurityError'); };
        const local = { get length() { return refuse(); }, key: refuse, getItem: refuse, setItem: refuse, removeItem: refuse };
        const clouds = { 'uid-a': cloudOf('A', 900) }, tab = openTab(local, clouds);
        let profile = null; tab.sync.onProfile(value => { profile = value; });
        await tab.auth(null); await tab.auth(A);
        assert.equal(profile && profile.name, 'A', 'The profile loads without storage');
        await tab.auth(null);
        assert.deepEqual(clouds['uid-a'], cloudOf('A', 900), 'Nothing is written to the account');
    }

    console.log('PASS: CloudSync keeps guest and account records apart.');
})().catch(error => { console.error(error); process.exit(1); });
