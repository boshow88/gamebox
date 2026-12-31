/* "Recently played": a game is stamped as a run of it starts, not as its page opens, under the
   device's current identity (js/site-analytics.js), and CloudSync merges a signed-in account's list with
   its profile (js/cloud-sync.js) without extra reads and without repeat writes. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { openTab, storage } = require('./helpers/cloud-sync-tab.js');

const KEY = 'gamebox:recent-games', SCOPE = 'arcadeGames:activeScope';
const read = local => JSON.parse(local.getItem(KEY) || '{}');

// 1. Playing stamps the game under the live scope, even off the published site; opening its page does not.
function openGame(local, file, page, clock = Date) {
    const source = fs.readFileSync(path.join(__dirname, '../js/site-analytics.js'), 'utf8');
    const window = { addEventListener() {} };
    vm.runInNewContext(source, { window, localStorage: local, JSON, Date: clock, Math, Object, console,
        location: { protocol: 'file:', pathname: '/games/' + file, hostname: '' },
        document: { currentScript: { dataset: { analyticsPage: page }, src: 'file:///js/site-analytics.js' } } });
    return window.GameBoxAnalytics;
}
const play = (...game) => openGame(...game).createRun({ outcomes: true }).start();
{
    const local = storage({ [SCOPE]: 'uid-a' });
    openGame(local, 'hashi.html', 'hashi');
    assert.deepEqual(read(local), {}, 'Opening a game page is not playing it');
    play(local, 'hashi.html', 'hashi');
    assert.ok(read(local)['uid-a']['hashi.html'] > 0, 'A round must stamp the signed-in scope');
    local.setItem(SCOPE, 'guest'); play(local, 'zip.html', 'zip');
    assert.deepEqual(Object.keys(read(local)['uid-a']), ['hashi.html'], 'A guest round must not touch the account list');
    assert.ok(read(local).guest['zip.html'] > 0);
    play(local, 'index.html', 'home');
    assert.equal(read(local).guest['index.html'], undefined, 'The launcher itself is not a game');
    play(local, 'sudoku', 'sudoku');
    assert.ok(read(local).guest['sudoku.html'] > 0, 'An extensionless URL must stamp the file name the launcher looks up');
    assert.equal(read(local).guest.sudoku, undefined);

    // A match in a room: a seat of one's own counts, watching does not.
    const match = openGame(local, 'darts.html', 'darts').createMatch();
    match.sync('m', 0, true); match.sync('m', 1, false);
    assert.equal(read(local).guest['darts.html'], undefined, 'Watching a match, or waiting for it, is not playing');
    match.sync('m', 1, true);
    assert.ok(read(local).guest['darts.html'] > 0, 'A match one plays in counts');

    // A puzzle left open and gone on with later is the last one played; its every move is not a write.
    let now = 1e12, writes = 0;
    const kept = storage({ [SCOPE]: 'guest' }), set = kept.setItem.bind(kept);
    kept.setItem = (key, value) => { writes++; set(key, value); };
    const run = openGame(kept, 'zip.html', 'zip', { now: () => now }).createRun();
    for (let move = 0; move < 30; move++) { now += 1000; run.start(); }
    assert.equal(writes, 1, 'Thirty moves in half a minute write once');
    now += 3600e3; run.start();
    assert.equal(read(kept).guest['zip.html'], now, 'Going on after an hour counts anew');
}

// 2. CloudSync merges the account's list with the profile it already reads.
(async () => {
    const now = Date.now(), user = { uid: 'uid-a', anon: false, name: 'A' };
    const local = storage({ [SCOPE]: 'uid-a', [KEY]: JSON.stringify({
        'uid-a': { 'hashi.html': now - 5000, 'zip.html': now - 9000 },
        guest: { 'darts.html': now },
    }) });
    const applied = [], clouds = {}, tab = openTab(local, clouds), { saves } = tab;
    tab.sync.onApplied(() => applied.push(1));
    // Another device played zip later and tangle; the profile also holds junk to ignore.
    clouds['uid-a'] = { recentGames: { 'zip.html': now - 1000, 'tangle.html': now - 2000, '../evil': now, 'beam.html': 'soon' } };
    await tab.auth(user);
    assert.equal(tab.reads, 1, 'Recently played must ride on the existing profile read');
    assert.deepEqual(read(local)['uid-a'], { 'zip.html': now - 1000, 'tangle.html': now - 2000, 'hashi.html': now - 5000 },
        'Newest time per game from both sides, junk dropped');
    assert.deepEqual(read(local).guest, { 'darts.html': now }, 'The guest list never merges into an account');
    assert.equal(saves.length, 1); assert.deepEqual(saves[0].recentGames, read(local)['uid-a'], 'The merged list goes back to the profile');
    assert.ok(applied.length >= 1, 'The launcher hears about a list brought from the cloud');

    // Nothing new since: same list on both sides, so no write at all (this account has no records).
    await tab.sync.sync();
    assert.equal(saves.length, 1, 'An unchanged list must not write again');

    // Played again on this device: the next sync writes once more.
    const all = read(local); all['uid-a']['hashi.html'] = now + 10; local.setItem(KEY, JSON.stringify(all));
    await tab.sync.sync();
    assert.equal(saves.length, 2); assert.equal(saves[1].recentGames['hashi.html'], now + 10);
    console.log('PASS: recently played stamps per identity, merges with the profile read, ignores junk and writes only on change.');
})().catch(error => { console.error(error); process.exit(1); });
