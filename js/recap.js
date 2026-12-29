/*
 * Year recap shared by the launcher and games/recap.html (see docs/site/recap.md).
 *   - when members can open it (an administrator's setting), and one year's numbers out of memberStats/{uid};
 *   - the copy kept once a year is over, which only that member can read;
 *   - EDITIONS: the wording that belongs to one year only;
 *   - the launcher's banner, and the menu entry that takes over from it.
 * The story and its wording live in js/games/recap/.
 */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.GameBoxRecap = api;
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';
    // What is true of one year only. The recap shown is the newest one here; what else a new
    // year needs is in docs/site/recap.md, "Next year's recap", and in the admin panel.
    var EDITIONS = {
        2026: {
            zh: { banner: '我們 10 月才開站，還是認真幫你回顧了一整年。',
                intro: '我們 10 月 14 日才開站，整個 2026 年只營業了不到 80 天。但別人都有年度回顧，我們也要有。',
                counted: '你的帳號 12 月 9 日才開始算時間和局數。在那之前玩的都不算，就像站著吃的宵夜沒有熱量。',
                uncounted: '合理的解釋是你的帳號 12 月 9 日才開始算時間。但我們決定相信你會輕功。' },
            en: { banner: 'We only opened in October and reviewed your whole year anyway.',
                intro: 'We only opened on 14 October, under 80 days ago by year’s end. Everyone else has a recap, so we want one too.',
                counted: 'Your account only began adding up time and rounds on 9 December. Anything before that doesn’t count, like snacks eaten standing up.',
                uncounted: 'The sensible explanation is that your account only began adding up time on 9 December. We prefer to believe you move like a ghost.' },
            // j: { month, day, nth } of joining, nth counted from the first day of the site.
            joined: function (j, zh) {
                if (j.nth < 1) return zh ? '你 10 月 ' + j.day + ' 日就加入了，比我們正式開站還早 ' + (1 - j.nth) + ' 天。到底是怎麼找到的？'
                    : 'You joined ' + (1 - j.nth) + (j.nth < 0 ? ' days' : ' day') + ' before we even opened. How did you find us?';
                return zh ? '你在 ' + j.month + ' 月 ' + j.day + ' 日加入，是開站的第 ' + j.nth + ' 天。' + (j.nth <= 14 ? '算是元老了。' : '來得剛剛好。')
                    : 'You joined on day ' + j.nth + ' of the site. ' + (j.nth <= 14 ? 'That makes you a founding elder.' : 'Perfect timing.');
            },
            joinDays: ['2026-10-11', '2026-10-20', '2026-12-13'],      // for the made-up members in js/games/recap/samples.js
        },
    };
    var FIRST = 2026, YEAR = Math.max.apply(null, Object.keys(EDITIONS).map(Number));
    var PREVIEW_KEY = 'gamebox:season-preview';      // 'recap' shows it at any time (testing)
    var RELEASE_KEY = 'gamebox:recap-release';       // the setting last read, so the banner needs no wait
    var COPY_KEY = 'gamebox:recap-copy';             // the last year this device knows is kept
    var METRICS = ['s', 't', 'e'];
    var COPY = {
        zh: { title: '你的 ' + YEAR + ' 年度回顧來了', body: EDITIONS[YEAR].zh.banner, cta: '看我的回顧', menu: YEAR + ' 年度回顧',
            guestTitle: YEAR + ' 年度回顧來了',
            guest: '有帳號的話，登入就能看你的這一年。還沒有？現在加入，明年就有你的份。' },
        en: { title: 'Your ' + YEAR + ' recap is here', body: EDITIONS[YEAR].en.banner, cta: 'See my recap', menu: YEAR + ' recap',
            guestTitle: 'The ' + YEAR + ' recap is here',
            guest: 'Have an account? Sign in to see your year. New here? Join now and next year’s will have you in it.' },
    };

    // recaps/{YEAR}: { on, from, banner, to }, set in the admin panel. Dates are Taipei days, all
    // included. Without a setting the recap stays closed. `banner` is the home page banner's last
    // day; from then to `to` the recap is in the menu. Without it the banner stays to the end.
    function taipeiDay(ms) { return new Date(ms + 8 * 3600000).toISOString().slice(0, 10); }
    // 'off', 'scheduled', 'open' or 'over'.
    function phase(release, ms) {
        if (!release || release.on !== true || !release.from || !release.to) return 'off';
        var today = taipeiDay(ms);
        return today < release.from ? 'scheduled' : today > release.to ? 'over' : 'open';
    }
    // The days this year's recap may be open: its wording is out of date by the next one.
    var SPAN = [YEAR + '-12-01', (YEAR + 1) + '-06-30'];
    // From November the panel asks for the next edition.
    function nextDue(ms) { return taipeiDay(ms) >= (YEAR + 1) + '-11-01'; }
    function previewing() { try { return localStorage.getItem(PREVIEW_KEY) === 'recap'; } catch (e) { return false; } }
    function isOpen(release, ms) { return previewing() || phase(release, ms) === 'open'; }
    // Where the home page has it: 'banner', 'menu' or '' (closed).
    function place(release, ms) {
        if (previewing()) return 'banner';
        if (phase(release, ms) !== 'open') return '';
        return release.banner && taipeiDay(ms) > release.banner ? 'menu' : 'banner';
    }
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
        if (year === FIRST) each(data, 1);
        Object.keys(months).forEach(function (month) {
            var y = parseInt(month, 10);
            if (year === FIRST ? y > FIRST : y === year) each(months[month], year === FIRST ? -1 : 1);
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
    function build(profile, data, year) {
        var own = yearOf(data, year || YEAR);
        return { stats: own.stats, days: own.days, games: records(profile && profile.games) };
    }

    // The numbers to show: live while the year runs. The first visit after it ends keeps them
    // in recaps/{year}/members/{uid}, final, so later play can't change them; only that
    // member can read the copy.
    function load(options) {
        var user = options.user, year = options.year || YEAR;
        function live() { return Promise.resolve(options.readStats(user.uid)).then(function (data) { return build(options.profile, data, year); }); }
        if (taipeiYear(options.now) <= year) return live();
        return Promise.resolve(options.store.get(year, user.uid)).then(function (saved) {
            if (saved && saved.final) { if (options.kept) options.kept(); return saved; }
            return live().then(function (numbers) {
                var copy = { stats: numbers.stats, days: numbers.days, games: numbers.games, joined: user.joined || null, final: true };
                Promise.resolve().then(function () { return options.store.save(year, user.uid, copy); })
                    .then(function () { if (options.kept) options.kept(); })
                    .catch(function (error) { console.warn('[GameBox] Recap copy:', error); });   // tried again on the next visit
                return numbers;
            });
        });
    }

    function create(options) {
        var root = document.getElementById('recap-entry'), item = document.getElementById('drawer-recap');
        var now = options.now || function () { return new Date(); };
        var user = null, asked = null, timer = null, banner = null, release = remembered(RELEASE_KEY);
        function node(tag, name, text) { var n = document.createElement(tag); n.className = name; if (text) n.textContent = text; return n; }
        function render() {
            var where = place(release, now().getTime()), copy = COPY[options.getLocale() === 'zh' ? 'zh' : 'en'], signed = user && !user.anon, title = signed ? copy.title : copy.guestTitle;
            if (item) { item.hidden = where !== 'menu'; item.textContent = copy.menu; }
            if (!root) return;
            root.hidden = where !== 'banner';
            if (root.hidden) return;
            root.setAttribute('aria-label', title);
            // Built once: signing in or another language only changes the words, so the year
            // isn't cut short while it rolls.
            if (!banner) { banner = buildBanner(); root.append(banner.link); }
            banner.title.textContent = title;
            banner.body.textContent = signed ? copy.body : copy.guest;
            banner.cta.textContent = copy.cta;
        }
        function buildBanner() {
            var link = node('a', 'christmas-entry-link'), text = node('div', 'christmas-entry-copy'), art = yearArt();
            var title = node('h2', 'christmas-entry-title'), body = node('p', 'christmas-entry-body'), cta = node('span', 'christmas-entry-cta');
            link.href = './games/recap.html';
            text.append(title, body, cta); link.append(text, art);
            if (window.GameBoxRecapOverlay) window.GameBoxRecapOverlay.bind(link, options.overlay);
            return { link: link, title: title, body: body, cta: cta };
        }
        // The year in two rows. Each digit is a strip that rolls whole turns up to its number
        // (css/recap-entry.css), so it never starts from another year, with one more digit below for
        // the moment it overshoots.
        function yearArt() {
            var art = node('span', 'recap-entry-art'); art.setAttribute('aria-hidden', 'true');
            String(YEAR).match(/../g).forEach(function (pair, row) {
                var line = node('b', '');
                pair.split('').forEach(function (digit, column) {
                    var order = row * 2 + column, steps = order < 2 ? 10 : 20, cell = node('i', ''), strip = node('span', '');
                    for (var i = 0; i <= steps + 1; i++) strip.append(node('span', '', String((+digit - steps + i + 100) % 10)));
                    strip.style.setProperty('--steps', steps); strip.style.setProperty('--order', order);
                    cell.append(strip); line.append(cell);
                });
                art.append(line);
            });
            return art;
        }
        function refresh() {
            clearTimeout(timer); render();
            var ms = now().getTime();
            if (release && release.on) timer = setTimeout(refresh, 86400000 - (ms + 8 * 3600000) % 86400000 + 50);   // the next Taipei day
        }
        function visible() { if (document.visibilityState !== 'hidden') refresh(); }
        document.addEventListener('visibilitychange', visible);
        window.addEventListener('pageshow', visible);
        if (item && window.GameBoxRecapOverlay) window.GameBoxRecapOverlay.bind(item, options.overlay);
        refresh();
        return {
            refreshLocale: render,
            setUser: function (next) { user = next; render(); },
            // The administrators' setting, once per page.
            connect: function (N) {
                if (!N || !N.recaps) return;
                N.recaps.release(YEAR).then(function (next) { release = next; remember(RELEASE_KEY, next && { on: next.on, from: next.from, banner: next.banner, to: next.to }); refresh(); })
                    .catch(function (error) { console.warn('[GameBox] Recap dates:', error); });
            },
            // Keeps the year that just ended, once per member and device. Every year is kept,
            // also before its recap is written: a later one can then count from there.
            update: function (next, profile) {
                user = next; render();
                var N = window.ArcadeNet, ms = now().getTime(), year = taipeiYear(ms) - 1;
                if (year < FIRST || !next || next.anon || asked === next.uid || !N || !N.recaps) return;
                if (next.joined && taipeiYear(next.joined) > year) return;
                var kept = remembered(COPY_KEY);
                if (kept && kept.uid === next.uid && kept.year === year && kept.final) return;
                asked = next.uid;
                load({ year: year, profile: profile, user: next, now: ms, readStats: N.memberStats, store: N.recaps,
                    kept: function () { remember(COPY_KEY, { uid: next.uid, year: year, final: true }); } })
                    .catch(function (error) { asked = null; console.warn('[GameBox] Recap:', error); });
            },
            destroy: function () { clearTimeout(timer); document.removeEventListener('visibilitychange', visible); window.removeEventListener('pageshow', visible); },
        };
    }
    return { YEAR: YEAR, EDITIONS: EDITIONS, COPY: COPY, SPAN: SPAN, nextDue: nextDue, isOpen: isOpen, phase: phase, place: place, previewing: previewing, taipeiYear: taipeiYear, yearOf: yearOf, build: build, load: load, create: create };
});
