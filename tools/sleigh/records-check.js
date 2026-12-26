/* node tools/sleigh/records-check.js: Sleigh Express's starting-point records. The old
   `cleared` (districts cleared, 1-5) became `reached` (starting points reached, 1-10:
   each district and its boss, in the order met), which in turn becomes the first night's
   `reach1` over its new route (the mech snowman before the dragon: the dragon and dawn
   move one on; dawn also earns `ach_dragon`), and the old all-boss second night's
   `reached2` is dropped; once, on the device and in the cloud, by the CloudSync record
   migrations; other games are left alone. */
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
const source = fs.readFileSync(path.join(__dirname, '../../js/cloud-sync.js'), 'utf8');
const SLEIGH = 'arcadeGames:scores:sleigh', SUDOKU = 'arcadeGames:scores:sudoku', MARK = 'arcadeGames:migratedAt', BEFORE = '1797206400000';
const scores = best => JSON.stringify({ best, recent: [] });
const load = (local, net) => { const context = { localStorage: local, console, Promise, Date, JSON, Object, Math, window: Object.assign({ addEventListener() {} }, net ? { ArcadeNet: net } : {}) }; vm.runInNewContext(source, context); return context; };
const best = (local, key) => JSON.parse(local.getItem(key)).best;

(async () => {
    // A guest's device: cleared three districts, so it had reached the start of the fourth (point 7).
    const local = storage({ 'arcadeGames:activeScope': 'guest', [MARK]: BEFORE, [SLEIGH]: scores({ default: 100, cleared: 3 }), [SUDOKU]: scores({ easy: 42 }) });
    load(local);
    assert.deepEqual(best(local, SLEIGH), { default: 100, reach1: 7 }, 'Three districts cleared become seven starting points reached on the first night');
    assert.deepEqual(best(local, SUDOKU), { easy: 42 }, 'Other games are left alone');
    assert(Number(local.getItem(MARK)) > Number(BEFORE), 'The device is marked as migrated');
    load(local);
    assert.deepEqual(best(local, SLEIGH), { default: 100, reach1: 7 }, 'and it runs only once');

    // A higher `reached` already there is kept; every district cleared reached the dragon,
    // now point 11; dawn (old 11) is now 12, with the dragon beaten; the old second
    // night's record goes.
    for (const [old, want] of [[{ cleared: 1, reached: 6 }, { reach1: 6 }], [{ cleared: 5 }, { reach1: 11 }], [{ reached: 9, reached2: 4 }, { reach1: 9 }],
        [{ reached: 11, reached2: 7 }, { reach1: 12, ach_dragon: 1 }], [{ reached: 10, reach1: 12 }, { reach1: 12 }]]) {
        const device = storage({ [MARK]: BEFORE, [SLEIGH]: scores(old) });
        load(device);
        assert.deepEqual(best(device, SLEIGH), want, JSON.stringify(old) + ' becomes ' + JSON.stringify(want));
    }

    // A signed-in account whose cloud profile still holds `cleared`: the profile gets
    // `reached` and loses `cleared`.
    let user = null, auth, cloud = { recordsMigratedAt: Number(BEFORE), name: 'A', games: { sleigh: { bests: { default: 50, cleared: 2 } } } };
    const saves = [], deleted = {};
    const net = { ok: true, onAuth: fn => { auth = fn; }, currentUser: () => user, field: { delete: () => deleted },
        profile: {
            get: async () => plain(cloud),
            save: async (_uid, data) => {
                saves.push(data);
                const merge = (a, b) => { const out = Object.assign({}, a); for (const k of Object.keys(b)) { if (b[k] === deleted) delete out[k]; else out[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge(a?.[k] || {}, b[k]) : b[k]; } return out; };
                cloud = merge(cloud, data);
            },
            saveFields: async () => {},
        } };
    const account = storage({ 'arcadeGames:activeScope': 'guest' });
    load(account, net);
    user = { uid: 'uid-a', anon: false, name: 'A' };
    auth(user); await flush();
    assert(saves.length >= 1, 'The migrated record is written back');
    assert.deepEqual(plain(cloud.games.sleigh.bests), { default: 50, reach1: 5 }, 'The cloud profile now holds the first night’s reach1, not cleared');
    assert.deepEqual(best(account, SLEIGH), { default: 50, reach1: 5 }, 'and so does the device');
    console.log('PASS: sleigh districts cleared become the first night’s starting points reached (dawn the dragon’s achievement, the old second night dropped), once, on the device and in the cloud; other games untouched.');
})().catch(error => { console.error(error); process.exit(1); });
