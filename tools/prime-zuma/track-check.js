/* Prime Zuma's tracks (js/games/prime-zuma/track.js) for every field of js/games/prime-zuma-levels.js.
     node tools/prime-zuma/track-check.js */
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const T = require('../../js/games/prime-zuma/track.js');
const page = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../js/games/prime-zuma-levels.js'), 'utf8'), page);
const onBoard = p => p.x >= 0 && p.x <= T.W && p.y >= 0 && p.y <= T.H, distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

for (const field of page.window.PrimeZumaData.FIELDS) {
    const { paths, cannon } = T.build(field), lanes = { twin: 2, duo: 2, trine: 3 }[field.id] || 1;
    assert.equal(paths.length, lanes, field.id + ' has ' + lanes + ' lanes'); assert(onBoard(cannon));
    for (const track of paths) {
        assert(onBoard(T.at(track, 0)), field.id + ': the death end can be seen');
        assert(!onBoard(T.at(track, track.len)), field.id + ': balls come in from outside the board');
        assert(track.len > T.D * 25, field.id + ': room for a chain');
        // A ball rolls on without a jump, past the entrance too, where chains that were knocked back wait.
        for (let s = 0; s < track.len + 300; s += 3) {
            const step = distance(T.at(track, s), T.at(track, s + 3)); assert(step > 1.5 && step < 3.001, `${field.id}: moves ${step} for 3 at ${s}`);
        }
        // A shot that touches the track goes in where it touched: the nearest place on it is within a step of its points.
        for (let s = 0; s < track.len; s += 41) { const p = T.at(track, s); assert(distance(p, T.at(track, T.nearest(track, p.x, p.y))) < 9, field.id); }
        for (const [from, to] of track.under) assert(T.buried(track, (from + to) / 2) && to > from, field.id);
        assert.equal(T.buried(track, -1), false);
    }
}
console.log('PASS: every Prime Zuma field is a track that comes in from outside, runs on without a jump and ends in sight');
