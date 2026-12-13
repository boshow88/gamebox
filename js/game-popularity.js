/*
 * The launcher's Popular sort, from the public play counts in the Realtime Database.
 *
 * Game pages add one to plays/<Taipei day>/<game> the first time a browser starts that
 * game on that day (js/site-analytics.js, countPlay); database.rules.json lets each
 * identity add at most one per game per day. This file reads the last two weeks in one
 * small REST request and turns them into a score per game: a daily average that weighs
 * recent days more, counted only from a game's release so new games are not held back.
 * docs/analytics/PLAN.md describes the counters and their cost.
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.GameBoxPopularity = api;
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const DAILY_CAP = 2000;    // most plays one game can collect in a day (database.rules.json)
    const WINDOW_DAYS = 14;    // days read, today included
    const HALF_LIFE_DAYS = 7;  // a play this many days ago weighs half as much as one today
    const MIN_DAYS = 3;        // a game released today is averaged over at least this many days
    const CACHE_MS = 3_600_000;
    const CACHE_KEY = 'gamebox:popular-plays';
    const DAY_MS = 86_400_000;

    function taipeiDay(ms) {
        return new Date(ms + 8 * 3_600_000).toISOString().slice(0, 10);
    }

    // './games/prime-zuma.html' -> 'prime_zuma', the key the counters use.
    function gameKey(href) {
        return String(href).split('/').pop().replace(/\.html$/, '').replace(/-/g, '_');
    }

    // The REST URL for the window ending today. `database` is the RTDB root URL;
    // `ns` names an emulator's database.
    function playsUrl(database, now, ns) {
        const url = new URL('plays.json', database);
        url.searchParams.set('orderBy', '"$key"');
        url.searchParams.set('startAt', '"' + taipeiDay(now - (WINDOW_DAYS - 1) * DAY_MS) + '"');
        url.searchParams.set('endAt', '"' + taipeiDay(now) + '"');
        if (ns) url.searchParams.set('ns', ns);
        return url.toString();
    }

    // plays: { day: { game: count } } as read. releases: { game: ISO time } (optional).
    // Returns { game: score }; games without plays are left out.
    function scores(plays, now, releases = {}) {
        const today = Date.parse(taipeiDay(now));
        const totals = {};
        for (const [day, games] of Object.entries(plays || {})) {
            const age = Math.round((today - Date.parse(day)) / DAY_MS);
            if (!(age >= 0 && age < WINDOW_DAYS) || !games || typeof games !== 'object') continue;
            const weight = Math.pow(0.5, age / HALF_LIFE_DAYS);
            for (const [game, count] of Object.entries(games)) {
                if (typeof count !== 'number' || !(count > 0)) continue;
                totals[game] = (totals[game] || 0) + weight * count;
            }
        }
        const out = {};
        for (const [game, total] of Object.entries(totals)) {
            const released = Date.parse(releases[game]);
            const daysOut = Number.isFinite(released)
                ? Math.round((today - Date.parse(taipeiDay(released))) / DAY_MS) + 1 : WINDOW_DAYS;
            const days = Math.min(WINDOW_DAYS, Math.max(MIN_DAYS, daysOut));
            let weights = 0;
            for (let age = 0; age < days; age++) weights += Math.pow(0.5, age / HALF_LIFE_DAYS);
            out[game] = total / weights;
        }
        return out;
    }

    // Plays for the window, from this browser's cache when it is under an hour old.
    // Resolves to null when they cannot be read; the launcher then keeps its default order.
    // cached() answers at once, so a page opened with the Popular sort paints in order.
    function cached({ database, now = Date.now(), storage = globalThis.localStorage } = {}) {
        try {
            const saved = JSON.parse(storage.getItem(CACHE_KEY));
            if (saved && saved.database === database && saved.at <= now && now - saved.at < CACHE_MS
                && saved.day === taipeiDay(now) && saved.plays && typeof saved.plays === 'object') return saved.plays;
        } catch (_) { /* No usable cache. */ }
        return null;
    }

    function load({ database, ns, now = Date.now(), storage = globalThis.localStorage, fetch = globalThis.fetch } = {}) {
        const saved = cached({ database, now, storage });
        if (saved) return Promise.resolve(saved);
        if (!database || !fetch) return Promise.resolve(null);
        return fetch(playsUrl(database, now, ns))
            // An empty window reads as null: no plays yet, which is still an answer.
            .then(response => (response.ok ? response.json().then(body => body ?? {}) : null))
            .then(plays => {
                if (!plays || typeof plays !== 'object') return null;
                try { storage.setItem(CACHE_KEY, JSON.stringify({ database, at: now, day: taipeiDay(now), plays })); } catch (_) { /* Uncached. */ }
                return plays;
            })
            .catch(() => null);
    }

    return { DAILY_CAP, WINDOW_DAYS, HALF_LIFE_DAYS, MIN_DAYS, CACHE_MS, CACHE_KEY, taipeiDay, gameKey, playsUrl, scores, cached, load };
});
