/*
 * Year recap shared by the launcher and games/recap.html (see docs/DEV.md, "Year recap").
 *   - when members can open it (an administrator's setting), and one year's numbers out of memberStats/{uid};
 *   - the saved copy, final once the year is over, that administrators can also open;
 *   - the launcher's banner.
 * The story and its wording live in js/games/recap/.
 */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.GameBoxRecap = api;
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';
    var YEAR = 2026;
    var PREVIEW_KEY = 'gamebox:season-preview';      // 'recap' shows it at any time (testing)
    var RELEASE_KEY = 'gamebox:recap-release';       // the setting last read, so the banner needs no wait
    var COPY_KEY = 'gamebox:recap-copy';             // the last copy this device saved
    var METRICS = ['s', 't', 'e'];
    var COPY = {
        zh: { title: '你的 2026 年度回顧來了', body: '我們 10 月才開站，還是認真幫你回顧了一整年。', cta: '看我的回顧',
            guest: '登入之後才看得到你的。沒登入的話，我們真的不知道你是誰。' },
        en: { title: 'Your 2026 recap is here', body: 'We only opened in October and reviewed your whole year anyway.', cta: 'See my recap',
            guest: 'Sign in to see yours. Without that, we honestly have no idea who you are.' },
    };

    // recaps/{YEAR}: { on, from, to }, set in the monitoring panel. Dates are Taipei days, both
    // included. Without a setting the recap stays closed.
    function taipeiDay(ms) { return new Date(ms + 8 * 3600000).toISOString().slice(0, 10); }
    // 'off', 'scheduled', 'open' or 'over'.
    function phase(release, ms) {
        if (!release || release.on !== true || !release.from || !release.to) return 'off';
        var today = taipeiDay(ms);
        return today < release.from ? 'scheduled' : today > release.to ? 'over' : 'open';
    }
    function previewing() { try { return localStorage.getItem(PREVIEW_KEY) === 'recap'; } catch (e) { return false; } }
    function isOpen(release, ms) { return previewing() || phase(release, ms) === 'open'; }
    function remembered(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } }
    function remember(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* no storage */ } }
    // Statistics are kept by Taipei day, so the year turns on Taipei time as well.
    function taipeiYear(ms) { return new Date(ms + 8 * 3600000).getUTCFullYear(); }
    function count(value) { return typeof value === 'number' && isFinite(value) && value > 0 ? value : 0; }

    // One year of memberStats: { stats: { <page>: { s, t, e } }, days }. The running totals
    // began in 2026 and the months (`m`) later that December, so 2026 is the totals less
    // every later month; any later year is the sum of its own months.
    function yearOf(data, year) {
        data = data || {};
        var months = data.m || {}, stats = {};
        function each(source, sign) {
            Object.keys(source || {}).forEach(function (page) {
                var entry = source[page];
                if (page === 'd' || page === 'm' || page === 'h' || !entry || typeof entry !== 'object') return;
                if (!METRICS.some(function (k) { return count(entry[k]); })) return;
                var row = stats[page] = stats[page] || { s: 0, t: 0, e: 0 };
                METRICS.forEach(function (k) { row[k] += sign * count(entry[k]); });
            });
        }
        if (year === 2026) each(data, 1);
        Object.keys(months).forEach(function (month) {
            var y = parseInt(month, 10);
            if (year === 2026 ? y > 2026 : y === year) each(months[month], year === 2026 ? -1 : 1);
        });
        Object.keys(stats).forEach(function (page) {
            METRICS.forEach(function (k) { stats[page][k] = Math.max(0, stats[page][k]); });
            if (!METRICS.some(function (k) { return stats[page][k]; })) delete stats[page];
        });
        return { stats: stats, days: Object.keys(data.d || {}).filter(function (day) { return day.indexOf(year + '-') === 0; }).length };
    }

    // The records a recap shows, out of a profile's `games`.
    function records(games) {
        var out = {};
        Object.keys(games || {}).forEach(function (id) {
            var kept = {};
            ['bests', 'solves', 'fastest', 'ranks'].forEach(function (kind) {
                var values = games[id] && games[id][kind], good = {};
                Object.keys(values || {}).forEach(function (key) { if (count(values[key])) good[key] = values[key]; });
                if (Object.keys(good).length) kept[kind] = good;
            });
            if (games[id] && games[id].sandbag) kept.sandbag = true;      // Rune Stones: played, nothing more
            if (Object.keys(kept).length) out[id] = kept;
        });
        return out;
    }
    function build(profile, data) {
        var year = yearOf(data, YEAR);
        return { stats: year.stats, days: year.days, games: records(profile && profile.games) };
    }

    // The numbers to show, also kept in recaps/{YEAR}/members/{uid} for the member and the
    // administrators, whether or not the recap is open yet. While the year runs they are live
    // and the copy follows; the first visit after it ends makes the copy final, so later play
    // can't change it.
    function load(options) {
        var user = options.user, over = taipeiYear(options.now) > YEAR;
        return Promise.resolve(over ? options.store.get(YEAR, user.uid) : null).then(function (saved) {
            if (saved && saved.final) { if (options.kept) options.kept(true); return saved; }
            return Promise.resolve(options.readStats(user.uid)).then(function (data) {
                var numbers = build(options.profile, data);
                var copy = { stats: numbers.stats, days: numbers.days, games: numbers.games, joined: user.joined || null, final: over };
                Promise.resolve().then(function () { return options.store.save(YEAR, user.uid, copy); })
                    .then(function () { if (options.kept) options.kept(over); })
                    .catch(function (error) { console.warn('[GameBox] Recap copy:', error); });   // tried again on the next visit
                return numbers;
            });
        });
    }
    // What an administrator can show for one member: records and joining date from the saved
    // copy, with live play totals until it is final. Without a copy, only the play totals.
    function review(saved, stats) {
        var live = saved && saved.stats && !saved.final && stats ? yearOf(stats, YEAR) : saved;
        if (saved && saved.stats) return { numbers: { stats: live.stats, days: count(live.days), games: records(saved.games) }, joined: count(saved.joined) || null, final: saved.final === true, at: saved.at || null, partial: false };
        return { numbers: build(null, stats), joined: null, final: false, at: null, partial: true };
    }

    function create(options) {
        var root = document.getElementById('recap-entry');
        var now = options.now || function () { return new Date(); };
        var user = null, asked = null, timer = null, release = remembered(RELEASE_KEY);
        function node(tag, name, text) { var n = document.createElement(tag); n.className = name; if (text) n.textContent = text; return n; }
        function render() {
            if (!root) return;
            root.hidden = !isOpen(release, now().getTime());
            root.replaceChildren();
            if (root.hidden) return;
            var copy = COPY[options.getLocale() === 'zh' ? 'zh' : 'en'], signed = user && !user.anon;
            root.setAttribute('aria-label', copy.title);
            var link = node('a', 'christmas-entry-link'); link.href = './games/recap.html';
            var text = node('div', 'christmas-entry-copy');
            text.append(node('h2', 'christmas-entry-title', copy.title), node('p', 'christmas-entry-body', signed ? copy.body : copy.guest), node('span', 'christmas-entry-cta', copy.cta));
            var art = node('span', 'recap-entry-art'); art.setAttribute('aria-hidden', 'true');
            String(YEAR).match(/../g).forEach(function (pair) { art.append(node('b', '', pair)); });
            link.append(text, art); root.append(link);
        }
        function refresh() {
            clearTimeout(timer); render();
            var ms = now().getTime();
            if (release && release.on) timer = setTimeout(refresh, 86400000 - (ms + 8 * 3600000) % 86400000 + 50);   // the next Taipei day
        }
        function visible() { if (document.visibilityState !== 'hidden') refresh(); }
        document.addEventListener('visibilitychange', visible);
        window.addEventListener('pageshow', visible);
        refresh();
        return {
            refreshLocale: render,
            setUser: function (next) { user = next; render(); },
            // The administrators' setting, once per page.
            connect: function (N) {
                if (!N || !N.recaps) return;
                N.recaps.release(YEAR).then(function (next) { release = next; remember(RELEASE_KEY, next && { on: next.on, from: next.from, to: next.to }); refresh(); })
                    .catch(function (error) { console.warn('[GameBox] Recap dates:', error); });
            },
            // Keeps this member's copy current: once a day per device, and never again once it is final.
            update: function (next, profile) {
                user = next; render();
                var N = window.ArcadeNet, ms = now().getTime();
                if (!next || next.anon || asked === next.uid || !N || !N.recaps) return;
                var kept = remembered(COPY_KEY), over = taipeiYear(ms) > YEAR;
                if (kept && kept.uid === next.uid && kept.year === YEAR && (kept.final || !over && kept.day === taipeiDay(ms))) return;
                asked = next.uid;
                load({ profile: profile, user: next, now: ms, readStats: N.memberStats, store: N.recaps,
                    kept: function (final) { remember(COPY_KEY, { uid: next.uid, year: YEAR, final: final, day: taipeiDay(ms) }); } })
                    .catch(function (error) { asked = null; console.warn('[GameBox] Recap:', error); });
            },
            destroy: function () { clearTimeout(timer); document.removeEventListener('visibilitychange', visible); window.removeEventListener('pageshow', visible); },
        };
    }
    return { YEAR: YEAR, isOpen: isOpen, phase: phase, previewing: previewing, taipeiYear: taipeiYear, yearOf: yearOf, build: build, load: load, review: review, create: create };
});
