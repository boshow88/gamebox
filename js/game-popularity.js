/*
 * The launcher's Popular sort, from the public play counts in the Realtime Database.
 *
 * Game pages add one to plays/<day>/<game> the first time a browser starts that game on
 * that day (js/site-analytics.js, createPlayCounter); database.rules.json lets each
 * account add at most one per game per day, and only to today. <day> is the start of the
 * Taipei day in milliseconds, which the rules can compute from the server clock. This
 * file reads the last two weeks in one small REST request (the rules refuse larger
 * reads) and turns them into a score per game: a daily average that weighs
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

    // The key of the Taipei day containing ms: its start, in milliseconds, as text.
    // database.rules.json computes the same from the server clock.
    function dayKey(ms) {
        return String(ms - ((ms + 28_800_000) % DAY_MS));
    }

    // './games/prime-zuma.html' -> 'prime_zuma', the key the counters use.
    function gameKey(href) {
        return String(href).split('/').pop().replace(/\.html$/, '').replace(/-/g, '_');
    }

    // The REST URL for the latest `days` days with plays (the rules allow at most 31).
    // `database` is the RTDB root URL; `ns` names an emulator's database.
    function playsUrl(database, ns, days = WINDOW_DAYS) {
        const url = new URL('plays.json', database);
        url.searchParams.set('orderBy', '"$key"');
        url.searchParams.set('limitToLast', String(days));
        if (ns) url.searchParams.set('ns', ns);
        return url.toString();
    }

    // plays: { dayKey: { game: count } } as read. releases: { game: ISO time } (optional).
    // Returns { game: score }; games without plays are left out.
    function scores(plays, now, releases = {}) {
        const today = Number(dayKey(now));
        const totals = {};
        for (const [day, games] of Object.entries(plays || {})) {
            if (!/^[0-9]{13}$/.test(day)) continue;
            const age = Math.round((today - Number(day)) / DAY_MS);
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
                ? Math.round((today - Number(dayKey(released))) / DAY_MS) + 1 : WINDOW_DAYS;
            const days = Math.min(WINDOW_DAYS, Math.max(MIN_DAYS, daysOut));
            let weights = 0;
            for (let age = 0; age < days; age++) weights += Math.pow(0.5, age / HALF_LIFE_DAYS);
            out[game] = total / weights;
        }
        return out;
    }

    // For the monitoring dashboard: plays per game over the last `days` days, today included.
    function totals(plays, now, days) {
        const today = Number(dayKey(now));
        const out = {};
        for (const [day, games] of Object.entries(plays || {})) {
            const age = Math.round((today - Number(day)) / DAY_MS);
            if (!/^[0-9]{13}$/.test(day) || !(age >= 0 && age < days) || !games || typeof games !== 'object') continue;
            for (const [game, count] of Object.entries(games)) {
                if (typeof count === 'number' && count > 0) out[game] = (out[game] || 0) + count;
            }
        }
        return out;
    }

    // Each account counts once per game per day, while a visit that starts a game counts
    // once per visit, so honest public counts stay at or below the visits that started the
    // game (the dashboard's startedVisits, every cohort). Clearly more means stuffing.
    function inflated(plays, startedVisits) {
        return plays > startedVisits * 1.2 + 5;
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
        return fetch(playsUrl(database, ns))
            // An empty window reads as null: no plays yet, which is still an answer.
            .then(response => (response.ok ? response.json().then(body => body ?? {}) : null))
            .then(plays => {
                if (!plays || typeof plays !== 'object') return null;
                try { storage.setItem(CACHE_KEY, JSON.stringify({ database, at: now, day: taipeiDay(now), plays })); } catch (_) { /* Uncached. */ }
                return plays;
            })
            .catch(() => null);
    }

    return { DAILY_CAP, WINDOW_DAYS, HALF_LIFE_DAYS, MIN_DAYS, CACHE_MS, CACHE_KEY, taipeiDay, dayKey, gameKey, playsUrl, scores, totals, inflated, cached, load };
});
