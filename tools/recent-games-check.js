/* "Recently played": each game page stamps its open time under the device's current
   identity (js/site-analytics.js), and CloudSync merges a signed-in account's list with
   its profile (js/cloud-sync.js) without extra reads and without repeat writes. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const KEY = 'gamebox:recent-games', SCOPE = 'arcadeGames:activeScope';
function storage(initial = {}) {
    const map = new Map(Object.entries(initial));
    return { map, getItem: key => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: key => map.delete(key) };
}
const read = local => JSON.parse(local.getItem(KEY) || '{}');

// 1. Opening a game page stamps it under the live scope, even off the published site.
function openGame(local, file, page) {
    const source = fs.readFileSync(path.join(__dirname, '../js/site-analytics.js'), 'utf8');
    const window = { addEventListener() {} };
    vm.runInNewContext(source, { window, localStorage: local, JSON, Date, Object, console,
        location: { protocol: 'file:', pathname: '/games/' + file, hostname: '' },
        document: { currentScript: { dataset: { analyticsPage: page }, src: 'file:///js/site-analytics.js' } } });
}
{
    const local = storage({ [SCOPE]: 'uid-a' });
    openGame(local, 'hashi.html', 'hashi');
    assert.ok(read(local)['uid-a']['hashi.html'] > 0, 'A game page must stamp the signed-in scope');
    local.setItem(SCOPE, 'guest'); openGame(local, 'zip.html', 'zip');
    assert.deepEqual(Object.keys(read(local)['uid-a']), ['hashi.html'], 'A guest open must not touch the account list');
    assert.ok(read(local).guest['zip.html'] > 0);
    openGame(local, 'index.html', 'home');
    assert.equal(read(local).guest['index.html'], undefined, 'The launcher itself is not a game');
    openGame(local, 'sudoku', 'sudoku');
    assert.ok(read(local).guest['sudoku.html'] > 0, 'An extensionless URL must stamp the file name the launcher looks up');
    assert.equal(read(local).guest.sudoku, undefined);
}

// 2. CloudSync merges the account's list with the profile it already reads.
(async () => {
    const now = Date.now(), user = { uid: 'uid-a', anon: false, name: 'A' };
    let auth, reads = 0, cloud = {};
    const saves = [];
    const local = storage({ [SCOPE]: 'uid-a', [KEY]: JSON.stringify({
        'uid-a': { 'hashi.html': now - 5000, 'zip.html': now - 9000 },
        guest: { 'darts.html': now },
    }) });
    const applied = [];
    const context = { localStorage: local, console, Promise, Date, JSON, Object, window: {
        ArcadeNet: { ok: true, onAuth: fn => { auth = fn; }, currentUser: () => user, field: { delete: () => null },
            profile: {
                get: async () => { reads++; return JSON.parse(JSON.stringify(cloud)); },
                // Firestore merge: true deep-merges maps, so the stored list only gains entries.
                save: async (_uid, data) => { saves.push(data); const plain = JSON.parse(JSON.stringify(data)); cloud = Object.assign({}, cloud, plain, { recentGames: Object.assign({}, cloud.recentGames, plain.recentGames) }); },
                saveFields: async () => {},
            } },
        addEventListener() {},
    } };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/cloud-sync.js'), 'utf8'), context);
    context.window.CloudSync.onApplied(() => applied.push(1));
    // Another device played zip later and tangle; the profile also holds junk to ignore.
    cloud = { recentGames: { 'zip.html': now - 1000, 'tangle.html': now - 2000, '../evil': now, 'beam.html': 'soon' } };
    auth(user); await new Promise(setImmediate); await new Promise(setImmediate);
    assert.equal(reads, 1, 'Recently played must ride on the existing profile read');
    assert.deepEqual(read(local)['uid-a'], { 'zip.html': now - 1000, 'tangle.html': now - 2000, 'hashi.html': now - 5000 },
        'Newest time per game from both sides, junk dropped');
    assert.deepEqual(read(local).guest, { 'darts.html': now }, 'The guest list never merges into an account');
    assert.equal(saves.length, 1); assert.deepEqual(JSON.parse(JSON.stringify(saves[0].recentGames)), read(local)['uid-a'], 'The merged list goes back to the profile');  // (sandbox objects: compare as plain JSON)
    assert.ok(applied.length >= 1, 'The launcher hears about a list brought from the cloud');

    // Nothing new since: same list on both sides, so no write at all (this account has no records).
    await context.window.CloudSync.sync();
    assert.equal(saves.length, 1, 'An unchanged list must not write again');

    // Played again on this device: the next sync writes once more.
    const all = read(local); all['uid-a']['hashi.html'] = now + 10; local.setItem(KEY, JSON.stringify(all));
    await context.window.CloudSync.sync();
    assert.equal(saves.length, 2); assert.equal(saves[1].recentGames['hashi.html'], now + 10);
    console.log('PASS: recently played stamps per identity, merges with the profile read, ignores junk and writes only on change.');
})().catch(error => { console.error(error); process.exit(1); });
