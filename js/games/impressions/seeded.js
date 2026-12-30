/* Impressions: numbers out of a question's seed, and plain copies of settings. Rooms and saved matches count on
 * each seed giving the same question for good, so neither formula may change (tools/impressions/seeded-check.js). */
(function (root, factory) {
    'use strict';
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.ImpressionsSeeded = factory();
})(typeof window === 'object' ? window : globalThis, function () {
    'use strict';
    // A stream of numbers from 0 up to 1 (Mulberry32). Not the shells' own (js/shell-core.js), which takes seed 0 as 1.
    function random(seed) {
        var state = seed >>> 0;
        return function () {
            state = (state + 0x6d2b79f5) | 0;
            var n = Math.imul(state ^ state >>> 15, 1 | state);
            n ^= n + Math.imul(n ^ n >>> 7, 61 | n);
            return ((n ^ n >>> 14) >>> 0) / 4294967296;
        };
    }
    // One number from 0 up to 1.
    function unit(seed) { var n = seed >>> 0; n = Math.imul(n ^ n >>> 16, 0x7feb352d); n = Math.imul(n ^ n >>> 15, 0x846ca68b); return ((n ^ n >>> 16) >>> 0) / 4294967296; }
    function copy(value) { return JSON.parse(JSON.stringify(value)); }
    function freeze(value) { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; }
    return { random: random, unit: unit, copy: copy, freeze: freeze };
});
