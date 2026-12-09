/*
 * Site statistics model shared by the monitoring dashboard and its checks.
 *
 * Browsers add to one Firestore document per Taipei day (siteStats/YYYY-MM-DD):
 *   writes                       number of accepted writes that day (capped by rules)
 *   <page>.<cohort>.<metric>     counters; page keys use "_" for "-"
 * Cohorts: guest, signed, unknown. Metrics:
 *   v page views · n visits started on this page · w visits that viewed this page
 *   s game starts · c visits that viewed and started this game
 *   t active seconds · k attempts with an active-time sample
 * Front-end errors use siteErrors/YYYY-MM-DD: { writes, key, e<hash>: { p, m, n, t } }.
 * firestore.rules enforces the same pages, metrics and caps.
 */
(function (root, factory) {
    const model = factory();
    if (typeof module === 'object' && module.exports) module.exports = model;
    else root.GameBoxStatsModel = model;
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const GAMES = [
        ['queens', 'Queens', '#b341d1'], ['prime-zuma', 'Prime Zuma', '#f97316'],
        ['sudoku', 'Sudoku', '#2e7d32'], ['darts', 'Darts', '#22c55e'],
        ['beam', 'Beam', '#22d3ee'], ['zip', 'Zip', '#3b82f6'],
        ['rune-stones', 'Rune Stones', '#86cfc6'], ['bullet-storm', 'Bullet Storm', '#a78bfa'],
        ['birthday', 'Birthday Proceedings', '#f5a623'], ['colour-ladder', 'Colour Ladder', '#f472b6'],
        ['guards', 'Guards', '#4f46e5'], ['hashi', 'Hashi', '#8a5a2c'],
        ['impressions', 'Impressions', '#d7b98e'], ['nonogram', 'Nonogram', '#7c3aed'],
        ['patches', 'Patches', '#e5484d'], ['sumbreak', 'Sumbreak', '#0d9488'],
        ['tangle', 'Tangle', '#65bcaf'], ['tango', 'Tango', '#a55a2c'],
        ['trash-toss', 'Trash Toss', '#92969e'], ['unshackle', 'Unshackle', '#b5684e']
    ].map(([id, name, color]) => ({ id, key: statsKey(id), name, color }));
    const PAGES = ['home', ...GAMES.map(game => game.id)];
    const COHORTS = ['guest', 'signed', 'unknown'];
    const METRICS = ['v', 'n', 'w', 's', 'c', 't', 'k'];
    // The most one write may add to a metric; firestore.rules uses the same numbers.
    const STEP_LIMITS = { v: 20, n: 5, w: 5, s: 20, c: 5, t: 7200, k: 20 };
    const STATS_CAP = 8000;
    const ERRORS_CAP = 500;
    const DAY_MS = 86_400_000;
    const TAIPEI_OFFSET = 8 * 3_600_000;

    function statsKey(page) {
        return page.replace(/-/g, '_');
    }

    function taipeiDay(ms) {
        return new Date(ms + TAIPEI_OFFSET).toISOString().slice(0, 10);
    }

    // Oldest first, ending with today in Taipei.
    function dayRange(days, now) {
        return Array.from({ length: days }, (_, index) => taipeiDay(now - (days - 1 - index) * DAY_MS));
    }

    function nextTaipeiMidnight(now) {
        return Math.floor((now + TAIPEI_OFFSET) / DAY_MS) * DAY_MS + DAY_MS - TAIPEI_OFFSET;
    }

    // Firestore's free daily quota resets around midnight Pacific time.
    function nextPacificMidnight(now) {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: 'America/Los_Angeles', hourCycle: 'h23',
            year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric'
        }).formatToParts(now).reduce((all, part) => ({ ...all, [part.type]: Number(part.value) }), {});
        const sinceMidnight = ((parts.hour * 60 + parts.minute) * 60 + parts.second) * 1000 + now % 1000;
        return now - sinceMidnight + DAY_MS;
    }

    function cohortsFor(filter) {
        return filter === 'all' ? COHORTS : [filter === 'signed-in' ? 'signed' : filter];
    }

    function count(data, page, cohorts, metric) {
        const counts = data?.[statsKey(page)];
        return cohorts.reduce((sum, cohort) => {
            const value = counts?.[cohort]?.[metric];
            return sum + (Number.isFinite(value) ? value : 0);
        }, 0);
    }

    // docs: { 'YYYY-MM-DD': document data } for any subset of the range.
    function summarize(docs, { days, cohort = 'all', now = Date.now() }) {
        const cohorts = cohortsFor(cohort);
        const trend = dayRange(days, now).map(day => {
            const data = docs[day];
            const writes = Number.isFinite(data?.writes) ? data.writes : 0;
            return {
                day, writes, capped: writes >= STATS_CAP,
                visits: PAGES.reduce((sum, page) => sum + count(data, page, cohorts, 'n'), 0)
            };
        });
        const inRange = trend.map(day => docs[day.day]).filter(Boolean);
        const total = (page, metric) => inRange.reduce((sum, data) => sum + count(data, page, cohorts, metric), 0);
        return {
            trend,
            homepageViews: total('home', 'v'),
            games: GAMES.map(game => ({
                id: game.id, name: game.name, color: game.color,
                views: total(game.id, 'v'), visits: total(game.id, 'w'), startedVisits: total(game.id, 'c'),
                starts: total(game.id, 's'), seconds: total(game.id, 't'), samples: total(game.id, 'k')
            }))
        };
    }

    function quotaLevel(used, cap) {
        if (used >= cap) return 'full';
        return used >= cap * 0.7 ? 'high' : 'ok';
    }

    // When today's pace would reach the cap, or null if it would not today.
    function projectedFull(used, cap, now) {
        const start = nextTaipeiMidnight(now) - DAY_MS;
        if (used <= 0 || used >= cap || now <= start) return null;
        const at = start + (now - start) * cap / used;
        return at < nextTaipeiMidnight(now) ? at : null;
    }

    function millis(value) {
        if (Number.isFinite(value)) return value;
        if (value && typeof value.toMillis === 'function') return value.toMillis();
        return null;
    }

    // docs: { 'YYYY-MM-DD': siteErrors data }; returns the most frequent first.
    function summarizeErrors(docs) {
        const merged = new Map();
        for (const data of Object.values(docs)) {
            for (const [key, entry] of Object.entries(data || {})) {
                if (!/^e[0-9a-f]{8}$/.test(key) || !entry || typeof entry.m !== 'string') continue;
                const page = PAGES.find(id => statsKey(id) === entry.p) || entry.p;
                const row = merged.get(key) || { key, page, message: entry.m, count: 0, last: null };
                row.count += Number.isFinite(entry.n) ? entry.n : 0;
                const last = millis(entry.t);
                if (last !== null && (row.last === null || last > row.last)) row.last = last;
                merged.set(key, row);
            }
        }
        return [...merged.values()].sort((a, b) => b.count - a.count || (b.last || 0) - (a.last || 0));
    }

    function gameName(page) {
        if (page === 'home') return '首頁';
        return GAMES.find(game => game.id === page)?.name || page;
    }

    return {
        GAMES, PAGES, COHORTS, METRICS, STEP_LIMITS, STATS_CAP, ERRORS_CAP,
        statsKey, taipeiDay, dayRange, nextTaipeiMidnight, nextPacificMidnight,
        summarize, quotaLevel, projectedFull, summarizeErrors, gameName
    };
});
