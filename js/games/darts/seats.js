/* Darts: who sits where. The same rules for a lobby on this device and for an online room.
 * A table is { options, participants: { id: seat }, seatOrder }; `owner` is the device asking.
 * Each function answers the table's new { participants, seatOrder }, or null when it is not allowed or
 * changes nothing. The table it is given stays as it was: a room's is a snapshot of the server's. */
(function (root, factory) {
    'use strict';
    var node = typeof module === 'object' && module.exports;
    var seats = factory(node ? require('./rules.js') : root.DartsRules, node ? require('./cpu-difficulty.js') : root.DartsCpuDifficulty);
    if (node) module.exports = seats;
    else root.DartsSeats = seats;
})(typeof window === 'object' ? window : globalThis, function (Rules, Difficulty) {
    'use strict';
    var MAX = 4;
    function name(value) { return String(value || '').trim().slice(0, 32); }
    function mine(table, id, owner) { var seat = table.participants[id]; return seat && seat.controllerId === owner ? seat : null; }
    function humans(table, owner) {
        return Object.values(table.participants).filter(function (seat) { return seat.controllerId === owner && seat.type !== 'cpu'; }).length;
    }
    function put(table, seat, order) {
        return { participants: Object.assign({}, table.participants, { [seat.id]: seat }), seatOrder: order || table.seatOrder };
    }
    function addHuman(table, id, owner, label) {
        if (table.seatOrder.length >= MAX) return null;
        return put(table, { id: id, name: name(label), controllerId: owner, type: 'human' }, table.seatOrder.concat(id));
    }
    // A CPU throws on the device that added it, so that device keeps a player of its own; Practice has none.
    function addCpu(table, id, owner, label, difficulty) {
        difficulty = difficulty == null ? Difficulty.defaultLevel : difficulty;
        if (table.seatOrder.length >= MAX || Rules.options(table.options).mode === 'practice' || !humans(table, owner) || !Difficulty.valid(difficulty)) return null;
        return put(table, { id: id, name: name(label) || 'CPU', controllerId: owner, type: 'cpu', difficulty: Difficulty.normalize(difficulty) }, table.seatOrder.concat(id));
    }
    function setDifficulty(table, id, owner, difficulty) {
        var seat = mine(table, id, owner);
        if (!seat || seat.type !== 'cpu' || !Difficulty.valid(difficulty) || Difficulty.normalize(seat.difficulty) === Difficulty.normalize(difficulty)) return null;
        return put(table, Object.assign({}, seat, { difficulty: Difficulty.normalize(difficulty) }));
    }
    // A name typed by hand no longer follows the account's (`accountDefault`), even when it is the same one.
    function rename(table, id, owner, label) {
        var seat = mine(table, id, owner);
        if (!seat || !name(label) || seat.name === name(label) && !seat.accountDefault) return null;
        var next = Object.assign({}, seat, { name: name(label) }); delete next.accountDefault;
        return put(table, next);
    }
    function remove(table, id, owner) {
        var seat = mine(table, id, owner);
        if (!seat || seat.type !== 'cpu' && humans(table, owner) < 2) return null;
        var left = Object.assign({}, table.participants); delete left[id];
        return { participants: left, seatOrder: table.seatOrder.filter(function (other) { return other !== id; }) };
    }
    return { MAX: MAX, addHuman: addHuman, addCpu: addCpu, setDifficulty: setDifficulty, rename: rename, remove: remove };
});
