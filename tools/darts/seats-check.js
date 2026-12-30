/* Who sits where in Darts (js/games/darts/seats.js), for a lobby on one device and for a room.
     node tools/darts/seats-check.js */
'use strict';
const assert = require('node:assert/strict'), Seats = require('../../js/games/darts/seats.js');
const names = table => table && table.seatOrder.map(id => table.participants[id].name + (table.participants[id].type === 'cpu' ? '*' : ''));
const table = (mode, ...seats) => ({ options: { mode }, seatOrder: seats.map(s => s[0]),
    participants: Object.fromEntries(seats.map(([id, controllerId, type, more]) => [id, { id, name: id, controllerId, type, ...more }])) });
const with2 = next => ({ options: { mode: 'cricket' }, ...next });

const lobby = table('cricket', ['Ann', 'one', 'human', { accountDefault: true }], ['Bob', 'two', 'human']), before = JSON.stringify(lobby);
const three = with2(Seats.addCpu(lobby, 'c', 'one', 'CPU 1')), full = with2(Seats.addHuman(three, 'd', 'two', '  Dee  '));
assert.deepEqual(names(full), ['Ann', 'Bob', 'CPU 1*', 'Dee']);
assert.equal(Seats.addHuman(full, 'e', 'one', 'Eve'), null, 'four seats'); assert.equal(Seats.addCpu(full, 'e', 'one', 'x'), null);
assert.equal(Seats.addCpu(table('practice', ['Ann', 'one', 'human']), 'c', 'one', 'CPU'), null, 'no CPU in Practice');
assert.equal(Seats.addCpu(lobby, 'c', 'three', 'CPU'), null, 'a CPU needs a player on its device');
assert.equal(Seats.addCpu(lobby, 'c', 'one', 'CPU', 99), null);

// Only one's own seats, and a device keeps one player.
assert.equal(Seats.rename(full, 'Bob', 'one', 'Mine'), null); assert.equal(Seats.remove(full, 'c', 'two'), null); assert.equal(Seats.setDifficulty(full, 'c', 'two', 3), null);
assert.equal(Seats.remove(full, 'Ann', 'one'), null, 'its last player stays, whatever CPUs it has');
assert.deepEqual(names(Seats.remove(full, 'Bob', 'two')), ['Ann', 'CPU 1*', 'Dee']); assert.deepEqual(names(Seats.remove(full, 'c', 'one')), ['Ann', 'Bob', 'Dee']);

assert.equal(Seats.setDifficulty(full, 'c', 'one', 3).participants.c.difficulty, 3); assert.equal(Seats.setDifficulty(full, 'Ann', 'one', 3), null, 'a person has no difficulty');
assert.equal(Seats.setDifficulty(full, 'c', 'one', full.participants.c.difficulty), null, 'nothing changes, nothing is written');
assert.equal(Seats.rename(full, 'Bob', 'two', 'Bob'), null); assert.equal(Seats.rename(full, 'Bob', 'two', '  '), null);
assert.equal(Seats.rename(full, 'Bob', 'two', 'B'.repeat(50)).participants.Bob.name.length, 32);
assert.equal(Seats.rename(full, 'Ann', 'one', 'Ann').participants.Ann.accountDefault, undefined, 'a name typed by hand stops following the account');
assert.equal(JSON.stringify(lobby), before, 'the table that was handed in stays as it was');
console.log('PASS: Darts seats: four of them, one\'s own only, a player for every device with a CPU, and nothing written when nothing changes');
