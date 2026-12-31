/* Every model of Sleigh Express is loaded under a name of its own (js/games/sleigh/gl.js).
     node tools/sleigh/models-check.js
   A name given twice silently draws the later model for both: the airliner once flew as a
   soldier's jet flame, with the airliner's width still to be hit. */
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../../js/games/sleigh/gl.js'), 'utf8');
const start = source.indexOf('up = {'), names = []; assert(start > 0, 'the list of models');
let depth = 0;
for (let i = start + 5; ; i++) {
    const rest = source.slice(i), skip = /^(?:\/\/[^\n]*|'(?:[^'\\]|\\.)*')/.exec(rest);
    if (skip) { i += skip[0].length - 1; continue; }
    if ('{[('.includes(source[i])) depth++;
    if ('}])'.includes(source[i]) && --depth === 0) break;
    const name = depth === 1 && /[\s,{]/.test(source[i - 1]) && /^(\w+):/.exec(rest);
    if (name) names.push(name[1]);
}
assert(names.length > 60, 'all of them are read: ' + names.length);
assert.deepEqual(names.filter((name, i) => names.indexOf(name) !== i), [], 'names used twice');
// The hazards the world sends are drawn with the model of their own name.
for (const kind of ['plane', 'jet', 'blimp']) assert(new RegExp(`h\\.kind === '${kind}'\\) draw\\(up\\.${kind},`).test(source) && source.includes(`${kind}: upload(M.${kind}())`), kind);
console.log(`PASS: ${names.length} models, each with its own name`);
