/* Puzzle records in "Records & achievements": js/puzzle.js keeps solves and the fastest time per
   board; CloudSync carries them to a signed-in account (max count, min time), keeps a
   guest's solves out of the account, and writes the profile only when the cloud lacks
   something. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function storage(initial = {}) {
    const map = new Map(Object.entries(initial));
    return { map, get length() { return map.size; }, key: i => [...map.keys()][i] ?? null,
        getItem: key => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: key => map.delete(key) };
}
const plain = value => JSON.parse(JSON.stringify(value));
const flush = async () => { for (let i = 0; i < 4; i++) await new Promise(setImmediate); };

(async () => {
    const SCOPE = 'arcadeGames:activeScope', SUDOKU = 'puzzleGames:solves:sudoku';
    let user = null, auth, cloud = {}, reads = 0;
    const saves = [];
    const local = storage({
        [SCOPE]: 'guest',
        [SUDOKU]: JSON.stringify({ byBucket: { '6x6:easy': 2 }, best: { '6x6:easy': 30000 }, recent: [{ t: 1 }] }),
        'puzzleGames:solves:unshackle-free': JSON.stringify({ byBucket: { '12x12:easy': 9 }, recent: [] }),
    });
    const context = { localStorage: local, console, Promise, Date, JSON, Object, Math, window: {
        ArcadeNet: { ok: true, onAuth: fn => { auth = fn; }, currentUser: () => user, field: { delete: () => null },
            profile: {
                get: async () => { reads++; return plain(cloud); },
                save: async (_uid, data) => {
                    saves.push(plain(data));
                    // Firestore merge: true deep-merges maps.
                    const merge = (a, b) => { const out = Object.assign({}, a); for (const k of Object.keys(b)) out[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge(a?.[k] || {}, b[k]) : b[k]; return out; };
                    cloud = merge(cloud, plain(data));
                },
                saveFields: async () => {},
            } },
        addEventListener() {},
    } };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/cloud-sync.js'), 'utf8'), context);

    // What the homepage lists, for the guest here: Unshackle's own logs per mode are not records.
    assert.deepEqual(plain(context.window.CloudSync.records()), { scores: {}, beam: {}, rune: {}, solves: { sudoku: { c: { '6x6:easy': 2 }, b: { '6x6:easy': 30000 } } } });

    // Sign in to an account that solved more 9×9 boards elsewhere, and slower.
    cloud = { recordsMigratedAt: Date.now(), name: 'A', games: { sudoku: { solves: { '9x9:hard': 3, '6x6:easy': 1 }, fastest: { '9x9:hard': 400000, '6x6:easy': 45000 } } } };
    user = { uid: 'uid-a', anon: false, name: 'A' };
    auth(user); await flush();
    assert.equal(reads, 1, 'Puzzle records ride on the one profile read');
    const live = JSON.parse(local.getItem(SUDOKU));
    assert.deepEqual(live.byBucket, { '9x9:hard': 3, '6x6:easy': 1 }, 'Signing in shows the account, not the guest solves');
    assert.deepEqual(live.best, { '9x9:hard': 400000, '6x6:easy': 45000 });
    assert.equal(saves.length, 0, 'Nothing new for the cloud: no write');

    // Play on this device: more solves and a faster 6×6, then sync.
    local.setItem(SUDOKU, JSON.stringify({ byBucket: { '9x9:hard': 3, '6x6:easy': 4 }, best: { '9x9:hard': 400000, '6x6:easy': 20000 }, recent: [] }));
    let told = null; const off = context.window.CloudSync.onProfile(profile => { told = plain(profile); });
    await context.window.CloudSync.sync();
    assert.equal(saves.length, 1);
    assert.deepEqual(told.games.sudoku, saves[0].games.sudoku, 'onProfile hands over the records as merged, not the older cloud ones');
    if (off) off();
    assert.deepEqual(saves[0].games.sudoku, { solves: { '9x9:hard': 3, '6x6:easy': 4 }, fastest: { '9x9:hard': 400000, '6x6:easy': 20000 } }, 'Counts by max, times by min');
    assert.equal(saves[0].games['unshackle-free'], undefined, 'Per-mode Unshackle logs stay on the device');
    await context.window.CloudSync.sync();
    assert.equal(saves.length, 1, 'An unchanged sync must not write');

    // Another device was faster but solved fewer: keep the best of both.
    cloud.games.sudoku.fastest['9x9:hard'] = 300000; cloud.games.sudoku.solves['9x9:hard'] = 2;
    await context.window.CloudSync.sync();
    const merged = JSON.parse(local.getItem(SUDOKU));
    assert.equal(merged.best['9x9:hard'], 300000); assert.equal(merged.byBucket['9x9:hard'], 3);
    assert.equal(saves.length, 2, 'The cloud lacked the larger count');

    // Sign out: the guest's own solves come back, the account's are gone from the device.
    user = null; auth(null); await flush();
    const guest = JSON.parse(local.getItem(SUDOKU));
    assert.deepEqual(guest.byBucket, { '6x6:easy': 2 }); assert.deepEqual(guest.best, { '6x6:easy': 30000 });
    console.log('PASS: puzzle solves and fastest times sync per account (max/min), stay out of other identities and write only when the cloud lacks them.');
})().catch(error => { console.error(error); process.exit(1); });
