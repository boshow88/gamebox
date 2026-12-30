/* The numbers Impressions draws from a seed, which every saved match and room counts on.
     node tools/impressions/seeded-check.js */
'use strict';
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const S = require('../../js/games/impressions/seeded.js'), Match = require('../../js/games/impressions/match.js');
const hash = crypto.createHash('md5');
for (const seed of [0, 1, 7, 2 ** 31, 0xffffffff]) { const next = S.random(seed); for (let i = 0; i < 1000; i++) hash.update(String(next())); }
for (let seed = 0; seed < 5000; seed++) hash.update(String(S.unit(seed * 858993)));
assert.equal(hash.digest('hex'), '33e7a7e338764dc1042f1973714dbf52');

// Changing some settings keeps the rest of their group, however deep.
const base = Match.options({}), timing = Match.patch(base, { timing: { answerMs: base.timing.answerMs + 1000 }, pitch: { timing: { answerMs: 40000 } } });
assert.deepEqual(timing, { ...base, timing: { ...base.timing, answerMs: base.timing.answerMs + 1000 }, pitch: { ...base.pitch, timing: { ...base.pitch.timing, answerMs: 40000 } } });
const first = Match.patch(base, { adaptive: { initial: 3 } }).adaptive;
assert.deepEqual([first.initial, first.initialByType, first.step], [3, { color: 3, quantity: 3, pitch: 3 }, base.adaptive.step], 'one starting difficulty is every category\'s');
assert.deepEqual(Match.patch(base, {}), base);
console.log('PASS: Impressions draws the same numbers from the same seed, and changing one setting leaves the others');
