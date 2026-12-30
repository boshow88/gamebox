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
    const model = factory();
    if (typeof module === 'object' && module.exports) module.exports = model;
    else root.GameBoxStatsModel = model;
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    // Icons and colours mirror the launcher cards (js/launcher.js); tools/analytics/check.cjs compares them.
    const ICONS = {
        // Three interwoven loops, shared by the launcher, game and dashboard.
        tangle: '<path d="M7.6 7.5C9 1.5 15 1.5 16.4 7.5C17.1 10.8 16.3 14.1 14.4 16.2"/><path transform="rotate(120 12 13.5)" d="M7.6 7.5C9 1.5 15 1.5 16.4 7.5C17.1 10.8 16.3 14.1 14.4 16.2"/><path transform="rotate(240 12 13.5)" d="M7.6 7.5C9 1.5 15 1.5 16.4 7.5C17.1 10.8 16.3 14.1 14.4 16.2"/>',
        "unlink": '<path d="m9 15-2 2a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 8a3.5 3.5 0 0 0 5 0l4-4a3.5 3.5 0 0 0-5-5l-2 2M9 3v2m-6 0 2 2m14 10 2 2m-6 0v2"/>',
        "trash-2": '<path d="M4 7h16M9 3h6l1 4H8l1-4Zm-3 4 1 14h10l1-14M10 10v7m4-7v7"/>',
        "stone": '<path d="M11.264 2.205A4 4 0 0 0 6.42 4.211l-4 8a4 4 0 0 0 1.359 5.117l6 4a4 4 0 0 0 4.438 0l6-4a4 4 0 0 0 1.576-4.592l-2-6a4 4 0 0 0-2.53-2.53z"/><path d="M11.99 22 14 12l7.822 3.184"/><path d="M14 12 8.47 2.302"/>',
        "ladder": '<path d="M8 3v18"/><path d="M16 3v18"/><path d="M8 8h8"/><path d="M8 13h8"/><path d="M8 18h8"/>',
        "target": '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
        "zap": '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
        "coins": '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M6.3 7.1Q6.3 5.8 8 5.8 9.7 5.8 9.7 7.3 9.7 8.6 6.3 10.2L9.8 10.2"/><g transform="rotate(12 16.3 16)"><path d="M14.8 14.1Q16 13.3 17.2 14.3 18 15.2 16.2 16.1 18 17 17.1 18 15.9 18.8 14.7 17.9"/></g>',
        "darts": '<circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="3.5"/><circle cx="11" cy="13" r="0.5"/><path d="m11 13 9-9"/><path d="M21 4h-3m3 0v3"/>',
        "blend": '<circle cx="15" cy="9" r="7"/><circle cx="9" cy="15" r="7"/>',
        "layout-template-ccw": '<g transform="rotate(-90 12 12)"><rect width="18" height="7" x="3" y="3" rx="1"/><rect width="9" height="7" x="3" y="14" rx="1"/><rect width="5" height="7" x="16" y="14" rx="1"/></g>',
        "graph-star": '<path d="m12.342 9.316 1.764-3.527"/><path d="m12.59 14.545 2.35 3.759"/><path d="m13.982 12.332 4.03.447"/><path d="M5.414 17.586 8.88 14.12"/><path d="M9.025 9.742 5.317 5.505"/><circle cx="11" cy="12" r="3"/><circle cx="15" cy="4" r="2"/><circle cx="16" cy="20" r="2"/><circle cx="20" cy="13" r="2"/><circle cx="4" cy="19" r="2"/><circle cx="4" cy="4" r="2"/>',
        "sun-moon-balance": '<path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/><g transform="translate(6 6) scale(0.5)" stroke-width="4"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/></g>',
        "grid-3x3": '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/><path d="M15 3v18"/>',
        "route": '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
        "user": '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
        "image": '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
        "crown": '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
        "combine": '<path d="M14 3a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1"/><path d="M19 3a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1"/><path d="m7 15 3 3"/><path d="m7 21 3-3H5a2 2 0 0 1-2-2v-2"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="3" width="7" height="7" rx="1"/>',
        cat: '<path d="M12 5c.67 0 1.35.09 2 .26 1.78-2 5.03-2.84 6.42-2.26 1.4.58-.42 7-.42 7 .57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3-9-7.56c0-1.25.5-2.4 1-3.44 0 0-1.89-6.42-.5-7 1.39-.58 4.72.23 6.5 2.23A9.04 9.04 0 0 1 12 5Z"/><path d="M10 5.3v3"/><path d="M14 5.3v3"/><path d="M8 13.5v.5"/><path d="M16 13.5v.5"/><path d="M11.25 16.25h1.5L12 17l-.75-.75Z"/>',
        "gift": '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>'
    };

    const GAMES = [
        ['queens', 'Queens', '#b341d1', 'crown'], ['prime-zuma', 'Prime Zuma', '#f97316', 'coins'],
        ['sudoku', 'Sudoku', '#2e7d32', 'grid-3x3'], ['darts', 'Darts', '#22c55e', 'darts'],
        ['beam', 'Beam', '#22d3ee', 'zap'], ['zip', 'Zip', '#3b82f6', 'route'],
        ['rune-stones', 'Rune Stones', '#86cfc6', 'stone'], ['bullet-storm', 'Bullet Storm', '#a78bfa', 'target'],
        ['colour-ladder', 'Colour Ladder', '#f472b6', 'ladder'],
        ['guards', 'Guards', '#4f46e5', 'user'], ['hashi', 'Hashi', '#8a5a2c', 'graph-star'],
        ['impressions', 'Impressions', '#d7b98e', 'blend'], ['night-market', 'Night Market Dash', '#ff8a3d', 'cat'],
        ['nonogram', 'Nonogram', '#7c3aed', 'image'],
        ['patches', 'Patches', '#e5484d', 'layout-template-ccw'], ['sleigh', 'Sleigh Express', '#ef5b5b', 'gift'],
        ['sumbreak', 'Sumbreak', '#0d9488', 'combine'],
        ['tangle', 'Tangle', '#65bcaf', 'tangle'], ['tango', 'Tango', '#f5a623', 'sun-moon-balance'],
        ['trash-toss', 'Trash Toss', '#92969e', 'trash-2'], ['unshackle', 'Unshackle', '#b5684e', 'unlink']
    ].map(([id, name, color, icon]) => ({ id, key: statsKey(id), name, color, icon }));
    // Launcher card ids that differ from the page id.
    // Games without a Chinese name keep the English one.
    const ZH_NAMES = { 'rune-stones': '盧恩符石', 'colour-ladder': '彩球梯', 'bullet-storm': '彈幕風暴', 'trash-toss': '丟垃圾', 'night-market': '夜市逃亡', sleigh: '雪橇快遞',
        beam: '追光', 'prime-zuma': '質數祖瑪', darts: '飛鏢', impressions: '印象派', unshackle: '枷鎖' };
    const LAUNCHER_IDS = { impressions: 'memory', sumbreak: 'fuse' };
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

    // A game's page, from the launcher's id for it (or from the page's own).
    const pageOf = id => Object.keys(LAUNCHER_IDS).find(page => LAUNCHER_IDS[page] === id) || id;
    function gameName(page, zh) {
        if (page === 'home') return 'GameBox';
        const id = pageOf(page);
        return (zh && ZH_NAMES[id]) || GAMES.find(game => game.id === id)?.name || id;
    }

    function iconSvg(name) {
        const inner = ICONS[name];
        if (!inner) return '';
        return '<svg class="icon" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor"'
            + ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
    }

    return {
        GAMES, ZH_NAMES, LAUNCHER_IDS, ICONS, PAGES, COHORTS, METRICS, STEP_LIMITS, VARIANT_LIMITS, VISIT_LIMITS, SOURCES, DEVICES, MAX_VARIANTS,
        MEMBER_LIMITS, MONTH_LIMITS, MEMBER_DAILY_WRITES, STATS_CAP, ERRORS_CAP,
        statsKey, variantKey, taipeiDay, shiftDay, dayRange, nextTaipeiMidnight, nextPacificMidnight,
        summarize, quotaLevel, projectedFull, summarizeErrors, summarizeMembers, pageOf, gameName, iconSvg
    };
});
