/* Sleigh Express: how far a player has come. Which nights are open, the points a night can start from, what
 * reaching one means. Pure: a player is { insider, has }: `insider`, whether an administrator or VIP (they fly
 * what is still being built too), and `has(id)`, whether an achievement is theirs. A night's record, `reach`,
 * counts its points up to the furthest reached, and one more once its last boss falls (dawn).
 * (tools/sleigh/nights-check.js) */
(function (root, factory) {
    'use strict';
    const nights = factory(typeof module === 'object' && module.exports ? require('./world.js') : root.SleighWorld);
    if (typeof module === 'object' && module.exports) module.exports = nights;
    else root.SleighNights = nights;
})(typeof window === 'object' ? window : globalThis, function (World) {
    'use strict';
    const NIGHTS = [1, 2, 3, 4];
    // Nights released to everyone. Releasing one also takes `soon` off its achievements (js/achievements.js).
    const RELEASED = 1;
    // Beating each night's great boss (by name) and flying through each night from its very start in one go are
    // achievements. Beating a night's great boss opens the next night; flying through the first three, the final one.
    const BEATS = { dragon: 'dragon', icebird: 'phoenix', iceQueen: 'queen', crazySanta: 'santa' };
    const FLOWN = { 1: 'night1', 2: 'night2', 3: 'night3', 4: 'final' };
    const OPENED_BY = { 1: [], 2: ['dragon'], 3: ['phoenix'], 4: ['night1', 'night2', 'night3'] };

    // A night's points in the order they come: each district, then the fights after it (the final night's are its fights).
    const POINTS = {};
    for (const n of NIGHTS) {
        const fights = World.nights[n].route.map((f, at) => ({ fight: at, boss: true, wip: !!f.wip, stage: f.stage, name: f.name }));
        POINTS[n] = World.nights[n].final ? fights : World.stages.flatMap((s, i) => [{ stage: i, boss: false }, ...fights.filter(p => p.stage === i)]);
    }
    const built = n => n <= RELEASED && World.nights[n].route.every(f => !f.wip);
    const isOpen = (n, player) => n === 1 || player.insider || (built(n) && OPENED_BY[n].every(player.has));
    // The points (by number) a player may meet on a night: a fight still being built only as an insider.
    const met = (n, player) => POINTS[n].map((p, i) => i).filter(i => player.insider || !POINTS[n][i].wip);
    // The next point after `i` the player can meet, or dawn.
    const after = (n, i, player) => met(n, player).find(j => j > i) ?? POINTS[n].length;
    // The furthest point a record allows starting from (a night always starts at its first).
    const furthest = (n, reach) => Math.max(1, Math.min(POINTS[n].length, reach)) - 1;
    const starts = (n, reach, player) => met(n, player).filter(i => i <= furthest(n, reach));
    // The starting point chosen, or the nearest open one before it.
    const startAt = (n, chosen, reach, player) => starts(n, Math.min(chosen + 1, reach), player).pop() || 0;
    // Point i newly reached: when the point before it (that the run could meet) is a boss, that boss was beaten
    // for the first time; any point but dawn and the night's first is a new starting point.
    function firsts(n, i, player) {
        if (i < 0) return { beaten: null, unlocked: null };
        const before = met(n, player).filter(j => j < i).pop();
        return { beaten: before != null && POINTS[n][before].boss ? before : null, unlocked: i > 0 && i < POINTS[n].length ? i : null };
    }
    return { NIGHTS, RELEASED, BEATS, FLOWN, points: n => POINTS[n], isOpen, met, after, furthest, starts, startAt, firsts };
});
