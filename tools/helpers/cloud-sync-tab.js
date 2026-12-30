'use strict';
// A browser tab with js/cloud-sync.js in it and no page or Firebase: its storage, the account
// signed in and the profiles in the cloud are plain objects a check can fill and read.
//
//   const local = storage({ key: 'value' }, most);     localStorage; `most` characters at the most (or a function that says)
//   const clouds = { 'uid-a': profile };               what the cloud holds for each account
//   const tab = openTab(local, clouds, { gate, profile });
//       tab.sync             the module (window.CloudSync)      tab.window
//       await tab.auth(user) sign in, over or out (null), and let what follows happen
//       tab.reads            how many times a profile was read  tab.saves   what was written, in order
//   gate: a promise every read waits for; profile: calls of the network to answer otherwise.
//   Tabs given the same storage share it, as real ones do.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../../js/cloud-sync.js'), 'utf8');
const DELETED = '\u0000deleted';   // Firestore's "delete this field"

const plain = value => JSON.parse(JSON.stringify(value));   // also: compare what the module made with what a check wrote
const flush = async () => { for (let i = 0; i < 8; i++) await new Promise(setImmediate); };

function storage(initial = {}, most = Infinity) {
    const map = new Map(Object.entries(initial)), limit = typeof most === 'function' ? most : () => most;
    const used = () => [...map].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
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
// As Firestore merges (merge: true): maps deeply, anything else replaced.
function merge(old, next) {
    const out = { ...old };
    for (const [key, value] of Object.entries(next)) {
        if (value === DELETED) delete out[key];
        else out[key] = value && typeof value === 'object' && !Array.isArray(value) ? merge(out[key] || {}, value) : value;
    }
    return out;
}
function openTab(local, clouds = {}, network = {}) {
    const tab = { reads: 0, saves: [] };
    let user = null, tell;
    tab.window = {
        addEventListener() {},
        ArcadeNet: { ok: true, onAuth: fn => { tell = fn; }, currentUser: () => user, field: { delete: () => DELETED },
            profile: {
                get: async uid => { tab.reads++; const read = plain(clouds[uid] || null); await network.gate; return read; },
                save: async (uid, data) => { data = plain(data); tab.saves.push(data); clouds[uid] = merge(clouds[uid] || {}, data); },
                saveFields: async () => {},
                ...network.profile,
            } },
    };
    vm.runInNewContext(source, { localStorage: local, console, window: tab.window });
    tab.sync = tab.window.CloudSync;
    tab.auth = async next => { user = next; tell(next); await flush(); };
    return tab;
}

module.exports = { openTab, storage, plain, flush };
