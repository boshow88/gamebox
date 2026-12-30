/*
 * Site statistics model shared by the admin panel and its checks.
 *
 * Browsers add to one Firestore document per Taipei day (siteStats/YYYY-MM-DD):
 *   writes                          accepted writes that day (capped by rules)
 *   page, cohort, variant           which counters the latest write changed
 *   <page>.<cohort>.<metric>        counters; page keys use "_" for "-"
 *   <page>.x.<variant>.{s,e}        starts and endings per difficulty/size
 *   visit.<cohort>.<metric>         visit details (VISIT_LIMITS), their own write once per visit
 * Cohorts: guest, signed, unknown. Metrics are listed in METRICS below.
 * Front-end errors use siteErrors/YYYY-MM-DD: { writes, key, e<hash>: { p, m, n, t } }.
 * Signed-in members add their own totals to memberStats/{uid}, and the same per month under `m`.
 * firestore.rules enforces the same pages, metrics and caps.
 */
(function (root, factory) {
    const node = typeof module === 'object' && module.exports;
    const model = factory(node ? require('./game-catalog.js') : root.GameBoxCatalog);
    if (node) module.exports = model;
    else root.GameBoxStatsModel = model;
})(typeof self !== 'undefined' ? self : this, function (catalog) {
    'use strict';

    // The games by the key their numbers are kept under. Firestore and Realtime Database rules list the same.
    const GAMES = catalog.GAMES.map(({ id, name, color, icon, wip }) => ({ id, key: statsKey(id), name, color, icon, wip }));
    const PAGES = ['home', ...GAMES.map(game => game.id)];
    const COHORTS = ['guest', 'signed', 'unknown'];
    // The most one write may add to each metric; firestore.rules uses the same numbers.
    const STEP_LIMITS = {
        v: 20,      // page views
        n: 5,       // visits started on this page
        w: 5,       // visits that viewed this page
        s: 20,      // game starts
        c: 5,       // visits that viewed and started this game
        t: 7200,    // active seconds
        k: 20,      // attempts with an active-time sample
        e: 20,      // attempts that reached an ending (solved / game over)
        q1: 20,     // attempts abandoned within 30 s of play
        q2: 20,     // abandoned after 30 s to 3 min
        q3: 20,     // abandoned after more than 3 min
        nm: 5,      // visits on a phone or tablet
        nz: 5,      // visits in Chinese
        u: 5,       // browsers seen for the first time today
        f: 5,       // browsers seen for the first time ever
        b1: 5,      // browsers first seen yesterday, back today
        b7: 5,      // browsers first seen seven days ago, back today
        oc: 5,      // online rooms created
        os: 5,      // online matches started (first in a room)
        or: 5,      // online rematches
        l: 600000,  // page load time, ms
        ln: 20      // page loads measured
    };
    const METRICS = Object.keys(STEP_LIMITS);
    // Visit details under `visit.<cohort>`, written once when a visit starts (and when a
    // guest signs in). firestore.rules (validVisitCounts) uses the same numbers.
    const VISIT_LIMITS = {
        rd: 5, rl: 5, rf: 5, ri: 5, rs: 5, ro: 5,   // source: direct, LINE, Facebook, Instagram, search, other site
        di: 5, da: 5, dw: 5, dc: 5, dx: 5,          // system: iPhone/iPad, Android, Windows, Mac, other
        na: 5,                                      // in an app's built-in browser
        li: 5                                       // a guest signed in (always under guest)
    };
    const SOURCES = ['rd', 'rl', 'rf', 'ri', 'rs', 'ro'];
    const DEVICES = ['di', 'da', 'dw', 'dc', 'dx'];
    const VARIANT_LIMITS = { s: 20, e: 20 };
    const MAX_VARIANTS = 40;
    const MEMBER_LIMITS = { s: 20, t: 7200, e: 20 };
    const MONTH_LIMITS = { ...MEMBER_LIMITS, r: 20 };
    const MEMBER_DAILY_WRITES = 40;
    const STATS_CAP = 8000;
    const ERRORS_CAP = 500;
    const DAY_MS = 86_400_000;
    const TAIPEI_OFFSET = 8 * 3_600_000;

    function statsKey(page) {
        return page.replace(/-/g, '_');
    }

    function variantKey(value) {
        const key = String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24);
        return /^[a-z0-9_]{1,24}$/.test(key) ? key : '';
    }

    function taipeiDay(ms) {
        return new Date(ms + TAIPEI_OFFSET).toISOString().slice(0, 10);
    }

    function shiftDay(day, days) {
        return new Date(Date.parse(day + 'T00:00:00Z') + days * DAY_MS).toISOString().slice(0, 10);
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

    function sitewide(data, cohorts, metric) {
        return PAGES.reduce((sum, page) => sum + count(data, page, cohorts, metric), 0);
    }

    function ratio(part, whole) {
        return whole > 0 ? part / whole : null;
    }

    // docs: { 'YYYY-MM-DD': document data } for any subset of the range (and earlier days for return rates).
    function summarize(docs, { days, cohort = 'all', now = Date.now() }) {
        const cohorts = cohortsFor(cohort);
        const range = dayRange(days, now);
        const trend = range.map(day => {
            const data = docs[day];
            const writes = Number.isFinite(data?.writes) ? data.writes : 0;
            return {
                day, writes, capped: writes >= STATS_CAP,
                visits: sitewide(data, cohorts, 'n'), visitors: sitewide(data, cohorts, 'u')
            };
        });
        const inRange = range.map(day => docs[day]).filter(Boolean);
        const total = (page, metric) => inRange.reduce((sum, data) => sum + count(data, page, cohorts, metric), 0);
        const site = metric => PAGES.reduce((sum, page) => sum + total(page, metric), 0);

        // Return rates compare a day's returning browsers with the new browsers of 1 or 7 days
        // before. A day without a document had no visits, so nobody returned; today is not
        // over, so it waits until tomorrow.
        const returning = (metric, offset) => {
            let back = 0, base = 0;
            for (const day of range) {
                const earlier = docs[shiftDay(day, -offset)];
                if (!earlier || day >= taipeiDay(now)) continue;
                back += sitewide(docs[day], cohorts, metric);
                base += sitewide(earlier, cohorts, 'f');
            }
            return { back, base, rate: ratio(back, base) };
        };

        const visits = site('n');
        const loads = site('ln');
        // Visit details started on the release that added them, so shares use their own
        // totals rather than all visits in the range.
        const detail = metric => inRange.reduce((sum, data) => sum + cohorts.reduce((part, name) => {
            const value = data?.visit?.[name]?.[metric];
            return part + (Number.isFinite(value) ? value : 0);
        }, 0), 0);
        const breakdown = keys => {
            const rows = keys.map(key => ({ key, count: detail(key) }));
            const all = rows.reduce((sum, row) => sum + row.count, 0);
            return { total: all, rows: rows.map(row => ({ ...row, share: ratio(row.count, all) })) };
        };
        const sources = breakdown(SOURCES), devices = breakdown(DEVICES);
        const guestVisits = cohorts.includes('guest') ? inRange.reduce((sum, data) => sum + sitewide(data, ['guest'], 'n'), 0) : 0;
        return {
            trend,
            homepageViews: total('home', 'v'),
            totals: {
                visits, visitors: site('u'), newVisitors: site('f'),
                mobile: site('nm'), chinese: site('nz'),
                mobileShare: ratio(site('nm'), visits), chineseShare: ratio(site('nz'), visits),
                loadMs: loads ? site('l') / loads : null,
                d1: returning('b1', 1), d7: returning('b7', 7),
                // Different games started per visit (c counts each game once per visit).
                gamesPerVisit: ratio(site('c'), visits),
                signIns: detail('li'), signInRate: ratio(detail('li'), guestVisits)
            },
            sources, devices,
            inApp: { count: detail('na'), share: ratio(detail('na'), devices.total) },
            games: GAMES.map(game => {
                const quits = total(game.id, 'q1') + total(game.id, 'q2') + total(game.id, 'q3');
                const endings = total(game.id, 'e');
                const variants = {};
                for (const data of inRange) {
                    for (const [key, value] of Object.entries(data?.[game.key]?.x || {})) {
                        const row = variants[key] || (variants[key] = { key, starts: 0, endings: 0 });
                        row.starts += Number.isFinite(value?.s) ? value.s : 0;
                        row.endings += Number.isFinite(value?.e) ? value.e : 0;
                    }
                }
                return {
                    id: game.id, name: game.name, color: game.color, icon: game.icon,
                    views: total(game.id, 'v'), visits: total(game.id, 'w'), startedVisits: total(game.id, 'c'),
                    starts: total(game.id, 's'), seconds: total(game.id, 't'), samples: total(game.id, 'k'),
                    endings, quits, quitEarly: total(game.id, 'q1'), quitMid: total(game.id, 'q2'), quitLate: total(game.id, 'q3'),
                    // Only games that report endings have a completion rate (not Tangle).
                    completion: endings + quits ? endings / (endings + quits) : null,
                    roomsCreated: total(game.id, 'oc'), matches: total(game.id, 'os'), rematches: total(game.id, 'or'),
                    variants: Object.values(variants).sort((a, b) => b.starts - a.starts)
                };
            })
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

    function pageFromKey(key) {
        return PAGES.find(id => statsKey(id) === key) || key;
    }

    // docs: { 'YYYY-MM-DD': siteErrors data }; returns the most frequent first.
    function summarizeErrors(docs) {
        const merged = new Map();
        for (const data of Object.values(docs)) {
            for (const [key, entry] of Object.entries(data || {})) {
                if (!/^e[0-9a-f]{8}$/.test(key) || !entry || typeof entry.m !== 'string') continue;
                const row = merged.get(key) || { key, page: pageFromKey(entry.p), message: entry.m, count: 0, last: null };
                row.count += Number.isFinite(entry.n) ? entry.n : 0;
                const last = millis(entry.t);
                if (last !== null && (row.last === null || last > row.last)) row.last = last;
                merged.set(key, row);
            }
        }
        return [...merged.values()].sort((a, b) => b.count - a.count || (b.last || 0) - (a.last || 0));
    }

    // stats: { uid: memberStats data }, directory: { uid: members data }. Members who have
    // not played yet are listed too, last.
    function summarizeMembers(stats, directory = {}) {
        return [...new Set([...Object.keys(stats), ...Object.keys(directory)])].map(uid => {
            const data = stats[uid];
            let plays = 0, seconds = 0, endings = 0, favourite = null;
            for (const game of GAMES) {
                const entry = data?.[game.key];
                if (!entry) continue;
                const starts = Number.isFinite(entry.s) ? entry.s : 0;
                plays += starts;
                seconds += Number.isFinite(entry.t) ? entry.t : 0;
                endings += Number.isFinite(entry.e) ? entry.e : 0;
                if (!favourite || starts > favourite.starts) favourite = { id: game.id, name: game.name, starts };
            }
            const person = directory[uid] || {};
            // d: { 'YYYY-MM-DD': writes that day } for each day the member played.
            const days = Object.keys(data?.d || {}).filter(day => /^\d{4}-\d{2}-\d{2}$/.test(day)).sort();
            return {
                uid, name: person.name || person.displayName || '', email: person.email || '',
                // Whether a birthday is set; null until the member next opens the home page.
                birthday: typeof person.birthday === 'boolean' ? person.birthday : null,
                // Accounts that never got a members/{uid} entry have no role to change.
                role: directory[uid] ? (person.role === 'admin' || person.role === 'vip' ? person.role : 'member') : null,
                first: days[0] || null, lastDay: days[days.length - 1] || null, activeDays: days.length,
                // Last here: a page opened or come back to (`seen`), or a round played.
                last: Math.max(millis(person.seen) || 0, millis(data?.last) || 0) || null,
                plays, seconds, endings, favourite: favourite?.starts ? favourite : null
            };
        }).sort((a, b) => (b.last || 0) - (a.last || 0));
    }

    // A page's name, from its own id or the homepage's older one.
    const gameName = (page, zh) => (page === 'home' ? 'GameBox' : catalog.name(page, zh));

    return {
        GAMES, PAGES, COHORTS, METRICS, STEP_LIMITS, VARIANT_LIMITS, VISIT_LIMITS, SOURCES, DEVICES, MAX_VARIANTS,
        MEMBER_LIMITS, MONTH_LIMITS, MEMBER_DAILY_WRITES, STATS_CAP, ERRORS_CAP,
        statsKey, variantKey, taipeiDay, shiftDay, dayRange, nextTaipeiMidnight, nextPacificMidnight,
        summarize, quotaLevel, projectedFull, summarizeErrors, summarizeMembers, pageOf: catalog.pageOf, gameName, iconSvg: catalog.iconSvg
    };
});
