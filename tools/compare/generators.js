// Every puzzle generator of one checkout, run outside the browser: prints one line per puzzle,
// "game size difficulty seed hash". See tools/compare/versions.js.
//   node tools/compare/generators.js <checkout> <game> <puzzles of each kind>
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), crypto = require('node:crypto');
const root = path.resolve(process.argv[2]), game = process.argv[3], count = Number(process.argv[4] || 5);
const KINDS = { queens: [5, 7, 8, 9, 10], tango: [6, 8, 10], sudoku: [6, 9], nonogram: [6, 10, 16], guards: [6, 8, 10, 12, 16], hashi: [7, 9, 11, 13], patches: [5, 7, 8, 10, 12], zip: [5, 7, 8, 9], sumbreak: [0], unshackle: null };
const FILES = { sumbreak: ['js/games/sumbreak/rules.js', 'js/games/sumbreak/solver.js', 'js/games/sumbreak/reasoning.js'], unshackle: ['js/games/unshackle/engine.js'] };
const w = { console, setTimeout, clearTimeout, performance, structuredClone, navigator: { languages: ['en'] }, localStorage: { getItem: () => null, setItem() {} } };
w.window = w.self = w.globalThis = w; vm.createContext(w);
const load = file => vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), w, { filename: file });
load('js/shell-core.js');
const c = w.GameBoxCore;
w.PuzzleCommon = { rng: { make: c.rng.make, pickInt: c.rng.int, shuffle: c.rng.shuffle }, clamp: c.clamp, i18n: { locale: 'en', t: key => key, STRINGS: { en: {}, zh: {} } } };
for (const file of [...(FILES[game] || []), `js/generators/${game}.js`]) load(file);
const plain = (key, value) => (/Ms$|^ms$|elapsed/i.test(key) ? undefined : value instanceof Map || value instanceof Set ? [...value] : value);
(async () => {
    const G = w.PuzzleGenerators, sizes = KINDS[game] || (game === 'unshackle' ? [...G.unshackleInternals.SIZES] : [0]);
    for (const size of sizes) for (const difficulty of ['easy', 'medium', 'hard']) for (let i = 0; i < count; i++) {
        const seed = 1000003 * (i + 1) + size;
        let p;
        try { p = game === 'sumbreak' ? await G.sumbreak(difficulty, seed, null) : await G[game](size, difficulty, seed, null); } catch (e) { p = 'throws ' + e.message; }
        console.log(game, size, difficulty, seed, crypto.createHash('sha1').update(JSON.stringify(p, plain) || 'none').digest('hex').slice(0, 16));
    }
})();
