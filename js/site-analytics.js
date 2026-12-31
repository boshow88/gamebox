(function () {
    'use strict';

    /*
     * Site statistics and front-end error counts, written straight into the
     * existing Firestore as daily counters (no Cloud Function, no paid plan).
     * firestore.rules caps the writes per Taipei day; docs/analytics/PLAN.md
     * describes the counters and the free-quota budget.
     */
    const STEP_LIMITS = {
        v: 20, n: 5, w: 5, s: 20, c: 5, t: 7200, k: 20, e: 20, q1: 20, q2: 20, q3: 20,
        nm: 5, nz: 5, u: 5, f: 5, b1: 5, b7: 5, oc: 5, os: 5, or: 5, l: 600000, ln: 20
    };
    const VARIANT_LIMITS = { s: 20, e: 20 };
    // Visit details, sent as their own small write (see visitCommit).
    const VISIT_LIMITS = {
        rd: 5, rl: 5, rf: 5, ri: 5, rs: 5, ro: 5, di: 5, da: 5, dw: 5, dc: 5, dx: 5, na: 5, li: 5
    };
    const MEMBER_LIMITS = { s: 20, t: 7200, e: 20 };
    const MONTH_LIMITS = { ...MEMBER_LIMITS, r: 20 };   // r: own records beaten
    const LONGEST_ROUND = 86_400;
    const COHORT_KEYS = { 'signed-in': 'signed', guest: 'guest', unknown: 'unknown' };
    const PAUSE_MS = 3_600_000;
    // About three writes per game page played, so 40 pages a day; the site's daily cap is 8,000.
    const DAILY_WRITES_PER_BROWSER = 120;
    const UNSENT_TRIES = 3;    // refusals before a write is given up
    const UNSENT_MOST = 20;    // writes kept on the device
    const DAILY_ERRORS_PER_BROWSER = 5;
    const DAY_MS = 86_400_000;
    const SEEN_MS = 600_000;   // coming back sooner than this is the same visit
    const IDLE_MS = 180_000;   // untouched this long, a game left open stops counting as played

    function statsKey(page) {
        return page.replace(/-/g, '_');
    }

    function variantKey(value) {
        const key = String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24);
        return /^[a-z0-9_]{1,24}$/.test(key) ? key : '';
    }

    function taipeiDay(ms) {
        return new Date(ms + 8 * 3_600_000).toISOString().slice(0, 10);
    }

    function documentsPath(projectId) {
        return 'projects/' + projectId + '/databases/(default)/documents';
    }

    function increments(prefix, counts, limits) {
        const list = [];
        for (const metric of Object.keys(limits)) {
            const value = Math.min(limits[metric], Math.max(0, Math.floor(counts?.[metric] || 0)));
            if (value) list.push({ fieldPath: prefix + metric, increment: { integerValue: String(value) } });
        }
        return list;
    }

    // One Firestore REST commit that adds a page's counters for one cohort and
    // at most one difficulty/size variant.
    function statsCommit(projectId, day, page, cohort, counts, variant = '', variantCounts = {}) {
        const key = statsKey(page);
        variant = variantKey(variant);
        const updateTransforms = [{ fieldPath: 'writes', increment: { integerValue: '1' } },
            ...increments(key + '.' + cohort + '.', counts, STEP_LIMITS),
            ...(variant ? increments(key + '.x.' + variant + '.', variantCounts, VARIANT_LIMITS) : [])];
        if (updateTransforms.length === 1) return null;
        return { writes: [{
            update: {
                name: documentsPath(projectId) + '/siteStats/' + day,
                fields: { page: { stringValue: key }, cohort: { stringValue: cohort }, variant: { stringValue: variant } }
            },
            updateMask: { fieldPaths: ['page', 'cohort', 'variant'] },
            updateTransforms
        }] };
    }

    // Visit details for one cohort, under `visit` in the same daily document. They are a
    // write of their own because the page counters' rule is near Firestore's expression
    // limit; it happens once per visit, plus when a guest signs in.
    function visitCommit(projectId, day, cohort, counts) {
        const added = increments('visit.' + cohort + '.', counts, VISIT_LIMITS);
        if (!added.length) return null;
        return { writes: [{
            update: {
                name: documentsPath(projectId) + '/siteStats/' + day,
                fields: { page: { stringValue: 'visit' }, cohort: { stringValue: cohort }, variant: { stringValue: '' } }
            },
            updateMask: { fieldPaths: ['page', 'cohort', 'variant'] },
            updateTransforms: [{ fieldPath: 'writes', increment: { integerValue: '1' } }, ...added]
        }] };
    }

    // Where a visit came from. App browsers often send no referrer, so their user
    // agent decides first; a referrer from this site (or none) means direct.
    function visitSource(userAgent, referrer, origin) {
        if (/\bLine\//i.test(userAgent)) return 'rl';
        if (/FBAN|FBAV|FB_IAB|FBIOS|Messenger/i.test(userAgent)) return 'rf';
        if (/Instagram/i.test(userAgent)) return 'ri';
        let host = '';
        try {
            const from = new URL(referrer);
            if (from.origin !== origin) host = from.hostname.toLowerCase();
        } catch (_) { /* No referrer. */ }
        if (!host) return 'rd';
        const on = pattern => new RegExp('(^|\\.)(' + pattern + ')$').test(host);
        if (on('line\\.me|line\\.naver\\.jp')) return 'rl';
        if (on('facebook\\.com|fb\\.com|fb\\.me|messenger\\.com|m\\.me')) return 'rf';
        if (on('instagram\\.com')) return 'ri';
        if (on('google\\.[a-z.]+|bing\\.com|yahoo\\.com|yahoo\\.co\\.jp|duckduckgo\\.com|ecosia\\.org|baidu\\.com|search\\.brave\\.com')) return 'rs';
        return 'ro';
    }

    // The visit's operating system. iPads ask for desktop pages and say Macintosh,
    // but unlike a Mac they have a touch screen.
    function visitDevice(userAgent, touchPoints) {
        if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)) return 'di';
        if (/Android/.test(userAgent)) return 'da';
        if (/Windows/.test(userAgent)) return 'dw';
        if (/Macintosh|Mac OS X/.test(userAgent)) return 'dc';
        return 'dx';
    }

    // An app's built-in browser (LINE, Facebook, Instagram, WeChat, Android WebViews).
    function inAppBrowser(userAgent) {
        return /\bLine\/|FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|; wv\)/i.test(userAgent);
    }

    // Test scripts, AI agents and crawlers that run the page's scripts are not visitors.
    function automated(browser) {
        return browser.webdriver === true || /HeadlessChrome|Lighthouse|bot\/|crawl|spider/i.test(browser.userAgent || '');
    }

    // A signed-in member's own totals for one game (memberStats/{uid}), ever and this month.
    // For the month also: records beaten, the longest round (`x`, seconds; the larger one is
    // kept) and how many rounds began in each Taipei hour (`h`). Only totals: no round is
    // logged on its own. `hour` is when this is sent, minutes after the rounds began.
    function memberCommit(projectId, uid, day, page, counts, hour) {
        const key = statsKey(page);
        const added = increments(key + '.', counts, MEMBER_LIMITS);
        const path = 'm.`' + day.slice(0, 7) + '`.';
        const month = increments(path + key + '.', counts, MONTH_LIMITS);
        if (!month.length) return null;
        const longest = Math.min(LONGEST_ROUND, Math.floor(counts.x || 0));
        if (longest > 0) month.push({ fieldPath: path + key + '.x', maximum: { integerValue: String(longest) } });
        const fields = { page: { stringValue: key } };
        if (counts.s > 0 && Number.isInteger(hour)) {
            fields.hour = { stringValue: String(hour) };
            month.push(...increments(path + 'h.', { ['`' + hour + '`']: counts.s }, { ['`' + hour + '`']: MEMBER_LIMITS.s }));
        }
        return { writes: [{
            update: { name: documentsPath(projectId) + '/memberStats/' + uid, fields },
            updateMask: { fieldPaths: Object.keys(fields) },
            updateTransforms: [
                { fieldPath: 'd.`' + day + '`', increment: { integerValue: '1' } },
                { fieldPath: 'last', setToServerValue: 'REQUEST_TIME' },
                ...added, ...month
            ]
        }] };
    }

    // When a member was last here: the member's own entry, which the home page creates.
    function seenCommit(projectId, uid) {
        return { writes: [{
            update: { name: documentsPath(projectId) + '/members/' + uid, fields: {} },
            updateMask: { fieldPaths: [] },
            updateTransforms: [{ fieldPath: 'seen', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { exists: true }
        }] };
    }

    function errorKey(page, message) {
        let hash = 0x811c9dc5;
        const text = page + '|' + message;
        for (let index = 0; index < text.length; index++) {
            hash ^= text.charCodeAt(index);
            hash = Math.imul(hash, 0x01000193) >>> 0;
        }
        return 'e' + hash.toString(16).padStart(8, '0');
    }

    function errorCommit(projectId, day, page, message) {
        const key = errorKey(page, message);
        return { writes: [{
            update: {
                name: documentsPath(projectId) + '/siteErrors/' + day,
                fields: {
                    key: { stringValue: key },
                    [key]: { mapValue: { fields: { p: { stringValue: statsKey(page) }, m: { stringValue: message } } } }
                }
            },
            updateMask: { fieldPaths: ['key', key + '.p', key + '.m'] },
            updateTransforms: [
                { fieldPath: 'writes', increment: { integerValue: '1' } },
                { fieldPath: key + '.n', increment: { integerValue: '1' } },
                { fieldPath: key + '.t', setToServerValue: 'REQUEST_TIME' }
            ]
        }] };
    }

    // How long an abandoned attempt was played: under 30 s, up to 3 min, or longer.
    function quitBucket(seconds) {
        return seconds < 30 ? 'q1' : seconds < 180 ? 'q2' : 'q3';
    }

    // New-browser and return counters for the first visit of a day.
    function browserVisit(record, day) {
        const counts = {};
        const first = record?.first || day;
        if (record?.lastDay !== day) {
            counts.u = 1;
            if (!record) counts.f = 1;
            const since = Math.round((Date.parse(day) - Date.parse(first)) / DAY_MS);
            if (since === 1) counts.b1 = 1;
            if (since === 7) counts.b7 = 1;
        }
        return { counts, record: { first, lastDay: day } };
    }

    // The Realtime Database key of the Taipei day containing ms: its start in milliseconds,
    // as text. database.rules.json computes the same from the server clock and accepts
    // play counts for today only (js/game-popularity.js has the same function).
    function playsDay(ms) {
        return String(ms - ((ms + 8 * 3_600_000) % DAY_MS));
    }

    // One play for the launcher's Popular sort: a public counter in the Realtime Database,
    // plays/<day>/<game>, raised by exactly one, together with a private mark that this
    // account has counted that game that day. database.rules.json accepts the counter
    // only with a new mark, so each account adds at most one per game per day.
    function playsUpdate(day, page, uid) {
        const key = statsKey(page);
        return {
            ['plays/' + day + '/' + key]: { '.sv': { increment: 1 } },
            ['voters/' + day + '/' + key + '/' + uid]: true
        };
    }

    // Counts plays from one browser: at most once per game per Taipei day, under a Firebase
    // account. account() gives the page's own account when there is one (a member, or a
    // guest who already has an anonymous one) as { uid, token }; otherwise the browser
    // gets an anonymous account of its own, made and refreshed over REST so it never
    // touches the page's sign-in. Firebase rate-limits making accounts, which is what makes
    // stuffing the counts slow. storage(key) reads, storage(key, value) writes.
    function createPlayCounter({ database, ns, auth = 'https://', apiKey, storage, account = async () => null, fetch = globalThis.fetch, now = Date.now }) {
        const identityKey = 'gamebox:plays-identity';
        const countedKey = 'gamebox:plays-counted';
        const RETRY_MS = 600_000;
        const endpoint = api => auth + api + '?key=' + encodeURIComponent(apiKey);

        async function identity() {
            const saved = storage(identityKey);
            if (saved?.uid && saved.token && saved.until > now()) return saved;
            let fresh = null;
            if (saved?.refresh) {
                const response = await fetch(endpoint('securetoken.googleapis.com/v1/token'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(saved.refresh)
                });
                if (response.ok) {
                    const body = await response.json();
                    fresh = { uid: body.user_id, token: body.id_token, refresh: body.refresh_token, expires: body.expires_in };
                }
            }
            if (!fresh) {
                const response = await fetch(endpoint('identitytoolkit.googleapis.com/v1/accounts:signUp'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ returnSecureToken: true })
                });
                if (!response.ok) return null;
                const body = await response.json();
                fresh = { uid: body.localId, token: body.idToken, refresh: body.refreshToken, expires: body.expiresIn };
            }
            if (!fresh.uid || !fresh.token) return null;
            const kept = { uid: fresh.uid, token: fresh.token, refresh: fresh.refresh,
                until: now() + (Number(fresh.expires) || 3600) * 1000 - 300_000 };
            storage(identityKey, kept);
            return kept;
        }

        function databaseUrl(token) {
            const url = new URL('.json', database);
            if (ns) url.searchParams.set('ns', ns);
            url.searchParams.set('print', 'silent');
            url.searchParams.set('auth', token);
            return url;
        }

        // The dedupe needs only today's marks: each browser, after its first count of a
        // day, deletes the week of marks before yesterday (the rules allow nothing newer
        // to be deleted). One small request a day; best effort.
        function tidy(day, token) {
            const old = {};
            for (let back = 2; back <= 8; back++) old['voters/' + String(Number(day) - back * DAY_MS)] = null;
            return fetch(databaseUrl(token), { method: 'PATCH', body: JSON.stringify(old) }).catch(() => {});
        }

        // Resolves to 'counted', 'already' (this browser counted it today), 'refused'
        // (by the rules), 'failed' (offline, or no account; tried again on a later start
        // after ten minutes) or 'later' (still waiting to try again). Never rejects.
        // Starts at the same moment (two local seats) share one try, so a browser without an
        // account never makes two and counts twice.
        const counting = new Map();
        function count(page) {
            if (!counting.has(page)) counting.set(page, tryCount(page).finally(() => counting.delete(page)));
            return counting.get(page);
        }

        async function tryCount(page) {
            const day = playsDay(now());
            const saved = storage(countedKey);
            const counted = saved?.day === day && Array.isArray(saved.games) ? saved : { day, games: [] };
            if (counted.games.includes(page)) return 'already';
            if (counted.retryAt > now()) return 'later';
            let result = 'failed', token = null;
            try {
                const own = await account().catch(() => null);
                const who = own?.uid && own.token ? own : await identity();
                if (who) {
                    token = who.token;
                    const response = await fetch(databaseUrl(token), { method: 'PATCH', body: JSON.stringify(playsUpdate(day, page, who.uid)) });
                    result = response.ok ? 'counted' : 'refused';
                }
            } catch (_) { /* Offline: try again on a later start. */ }
            // Another tab may have counted meanwhile: add to what is stored now.
            const latest = storage(countedKey);
            const stored = latest?.day === day && Array.isArray(latest.games) ? latest : { day, games: [] };
            if (result === 'failed') {
                storage(countedKey, { ...stored, retryAt: now() + RETRY_MS });
                return result;
            }
            storage(countedKey, { day, games: [...new Set([...stored.games, page])], tidied: !!stored.tidied || result === 'counted' });
            if (result === 'counted' && !stored.tidied) await tidy(day, token);
            return result;
        }

        return { count };
    }

    if (typeof document === 'undefined') {
        module.exports = {
            STEP_LIMITS, VARIANT_LIMITS, VISIT_LIMITS, MEMBER_LIMITS, MONTH_LIMITS, LONGEST_ROUND, statsKey, variantKey, taipeiDay,
            statsCommit, visitCommit, visitSource, visitDevice, inAppBrowser, automated,
            memberCommit, seenCommit, errorKey, errorCommit, quitBucket, browserVisit, playsDay, playsUpdate, createPlayCounter
        };
        return;
    }

    const script = document.currentScript;
    const page = script.dataset.analyticsPage;

    // Not a statistic: when this game was last played, for the homepage's "Continue" row, its
    // "Recently played" sort and the game it picks. Opening the page is not playing (an old tab
    // even reloads by itself): a run that starts or goes on is. Kept under whoever the
    // device's records belong to now ('guest' or a uid, see js/cloud-sync.js). Stays on the
    // device; CloudSync copies a signed-in account's list into its own profile.
    let playedAt = 0;
    function markPlayed() {
        const now = Date.now();
        if (!page || page === 'home' || Math.abs(now - playedAt) < 60_000) return;   // a puzzle says so at every move
        playedAt = now;
        try {
            const scope = localStorage.getItem('arcadeGames:activeScope') || 'guest';
            const all = JSON.parse(localStorage.getItem('gamebox:recent-games')) || {};
            const mine = all[scope] && typeof all[scope] === 'object' ? all[scope] : {};
            // Cloudflare Pages serves games/x.html at games/x; the launcher looks up x.html.
            mine[location.pathname.split('/').pop().replace(/(\.html)?$/, '.html')] = now;
            all[scope] = mine;
            localStorage.setItem('gamebox:recent-games', JSON.stringify(all));
        } catch (_) { /* Storage may be unavailable: nothing counts as played. */ }
    }
    // Where nothing is counted, a run still says that the game was played.
    window.GameBoxAnalytics = {
        createRun: () => ({ start: markPlayed, pause() {}, settle() {}, finish() {} }),
        createMatch: () => ({ sync(matchKey, seats, active) { if (seats && active) markPlayed(); }, settle() {} })
    };

    if (!page || !/^https?:$/.test(location.protocol) || !window.crypto?.randomUUID) return;

    const root = new URL('../', script.src);
    // Only the published site counts. Checks point the counters at an emulator.
    const target = window.GAMEBOX_STATS_TARGET
        || (['gamebox-play.pages.dev', 'boshow88.github.io'].includes(location.hostname)
            ? { base: 'https://firestore.googleapis.com/v1/' } : null);
    if (!target || (!window.GAMEBOX_STATS_TARGET && automated(navigator))) return;
    // Play counts go to production from the published site; a check names its emulators.
    const playsTarget = window.GAMEBOX_STATS_TARGET ? window.GAMEBOX_STATS_TARGET.plays || null : {};

    const visitKey = 'gamebox:analytics-visit';
    const browserKey = 'gamebox:stats-browser';
    const pauseKey = 'gamebox:stats-paused-until';
    const budgetKey = 'gamebox:stats-budget';
    const unsentKey = 'gamebox:stats-unsent';
    const timeoutMs = 30 * 60_000;
    const runs = new Set();
    const pending = new Map();
    const pendingVisit = new Map();   // cohort -> visit details (visitCommit)
    let member = null;
    let commitUrl, projectId, memoryVisit, pendingView, enabled = false;
    let playCounter = null;
    let readCohort = () => 'unknown';
    let readMember = async () => null;

    function storage(key, value) {
        try {
            if (value === undefined) return JSON.parse(localStorage.getItem(key));
            localStorage.setItem(key, JSON.stringify(value));
        } catch (_) { /* Private modes may refuse storage; counting still works per page. */ }
        return null;
    }

    // A signed-in account's uid and a fresh ID token, cached so a page that is
    // closing can still send its member totals without waiting.
    function tokenReader(getUser) {
        let cached = null;
        return async () => {
            const user = getUser();
            if (!user || user.isAnonymous || user.anon) return null;
            if (cached?.uid === user.uid && cached.until > Date.now()) return cached;
            if (!user.getIdToken) return null;
            const token = await user.getIdToken();
            cached = { uid: user.uid, token, until: Date.now() + 45 * 60_000 };
            return cached;
        };
    }

    function useArcadeAuth(auth) {
        if (!auth?.ok) return Promise.resolve();
        readCohort = () => {
            if (auth.authState() !== 'ready') return 'unknown';
            const user = auth.currentUser();
            return user && !user.anon ? 'signed-in' : 'guest';
        };
        // A guest who signs in on this page (a restored session is not a sign-in).
        let known = readCohort();
        auth.onAuth(() => {
            const now = readCohort();
            if (known === 'guest' && now === 'signed-in') record(() => addVisit('guest', 'li'));
            if (now !== 'unknown') known = now;
            seen();
        });
        readMember = async () => {
            if (readCohort() !== 'signed-in') return null;
            const { getAnalyticsAuth } = await import(new URL('js/net/analytics-auth.mjs', root));
            const firebaseAuth = await getAnalyticsAuth();
            readMember = tokenReader(() => firebaseAuth.currentUser);
            return readMember();
        };
        if (readCohort() !== 'unknown') return Promise.resolve();
        return new Promise(resolve => {
            const stop = auth.onAuth(() => { queueMicrotask(() => stop()); resolve(); });
        });
    }

    async function readIdentity() {
        if (window.ArcadeAuth) return useArcadeAuth(window.ArcadeAuth);
        if (document.querySelector('script[src$="/js/net/net.js"]')) {
            return new Promise(resolve => {
                window.addEventListener('arcade-auth-ready', () => {
                    useArcadeAuth(window.ArcadeAuth).then(resolve);
                }, { once: true });
            });
        }

        // Puzzle pages only need the account state. They can share the existing
        // Firebase session without loading the room, profile, or feedback API.
        const { getAnalyticsAuth } = await import(new URL('js/net/analytics-auth.mjs', root));
        const auth = await getAnalyticsAuth();
        readCohort = () => auth.currentUser && !auth.currentUser.isAnonymous ? 'signed-in' : 'guest';
        readMember = tokenReader(() => auth.currentUser);
    }

    // The account this page is signed in with, anonymous or not, for play counts.
    async function pageAccount() {
        const { getAnalyticsAuth } = await import(new URL('js/net/analytics-auth.mjs', root));
        const user = (await getAnalyticsAuth()).currentUser;
        return user ? { uid: user.uid, token: await user.getIdToken() } : null;
    }

    function loadConfig() {
        if (window.FIREBASE_CONFIG) return Promise.resolve(window.FIREBASE_CONFIG);
        return new Promise((resolve, reject) => {
            const config = document.createElement('script');
            config.src = new URL('js/firebase-config.js', root);
            config.onload = () => resolve(window.FIREBASE_CONFIG);
            config.onerror = reject;
            document.head.append(config);
        });
    }

    const ready = loadConfig().then(async config => {
        if (!config?.projectId || !config.apiKey) return false;
        projectId = target.projectId || config.projectId;
        commitUrl = target.base + documentsPath(projectId) + ':commit?key=' + encodeURIComponent(config.apiKey);
        const database = playsTarget && (playsTarget.database || window.FIREBASE_ROOMS?.databaseURL);
        if (database) {
            playCounter = createPlayCounter({
                database, ns: playsTarget.ns, auth: playsTarget.auth, apiKey: config.apiKey, storage, account: pageAccount
            });
        }
        await Promise.race([
            readIdentity().then(seen).catch(() => {}),
            new Promise(resolve => setTimeout(resolve, 2500))
        ]);
        enabled = true;
        setInterval(() => runs.forEach(run => run.checkpoint()), 60_000);
        setInterval(() => flush(false), 5 * 60_000);
        return true;
    }).catch(() => false);

    // Preserving capture order also makes a first interaction during startup
    // reuse the same visit as the page view.
    function record(callback) {
        if (enabled) { callback(); return; }
        ready.then(enabled => { if (enabled) callback(); }).catch(() => {});
    }

    function add(cohort, metric, amount = 1, variant = '') {
        const key = (COHORT_KEYS[cohort] || 'unknown') + '|' + variant;
        const entry = pending.get(key) || { counts: {}, variant: {} };
        entry.counts[metric] = (entry.counts[metric] || 0) + amount;
        pending.set(key, entry);
    }

    function addVisit(cohort, metric) {
        const key = COHORT_KEYS[cohort] || 'unknown';
        const counts = pendingVisit.get(key) || {};
        counts[metric] = (counts[metric] || 0) + 1;
        pendingVisit.set(key, counts);
    }

    function addVariant(cohort, variant, metric) {
        if (!variant) return;
        const key = (COHORT_KEYS[cohort] || 'unknown') + '|' + variant;
        const entry = pending.get(key) || { counts: {}, variant: {} };
        entry.variant[metric] = (entry.variant[metric] || 0) + 1;
        pending.set(key, entry);
    }

    function keepMember(counts) {
        member ||= {};
        Object.entries(counts).forEach(([metric, value]) => {
            member[metric] = metric === 'x' ? Math.max(member.x || 0, value) : (member[metric] || 0) + value;
        });
    }

    // Signed-in members also keep their own totals per game.
    function addMember(cohort, metric, amount = 1) {
        if (cohort !== 'signed-in' || page === 'home') return;
        keepMember({ [metric]: amount });
        readMember().catch(() => null); // Warm the token before the page closes.
    }

    function readVisit() {
        return storage(visitKey) || memoryVisit;
    }

    function saveVisit(visit) {
        memoryVisit = visit;
        storage(visitKey, visit);
    }

    function isMobile() {
        return !!(window.matchMedia?.('(pointer: coarse)').matches || /Mobi|Android|iPad|iPhone/.test(navigator.userAgent));
    }

    function isChinese() {
        let lang = storage('gamebox:lang');
        if (typeof lang !== 'string') lang = document.documentElement.lang || '';
        return /^zh/i.test(lang);
    }

    function visitAt(at) {
        let visit = readVisit();
        if (!visit || !Array.isArray(visit.viewed) || at - visit.lastAt > timeoutMs || at < visit.visitAt - timeoutMs) {
            visit = { visitId: crypto.randomUUID(), visitAt: at, visitCohort: readCohort(), lastAt: at, viewed: [], started: [] };
            add(visit.visitCohort, 'n');
            if (isMobile()) add(visit.visitCohort, 'nm');
            if (isChinese()) add(visit.visitCohort, 'nz');
            addVisit(visit.visitCohort, visitSource(navigator.userAgent, document.referrer, location.origin));
            addVisit(visit.visitCohort, visitDevice(navigator.userAgent, navigator.maxTouchPoints || 0));
            if (inAppBrowser(navigator.userAgent)) addVisit(visit.visitCohort, 'na');
            const { counts, record } = browserVisit(storage(browserKey), taipeiDay(at));
            storage(browserKey, record);
            Object.keys(counts).forEach(metric => add(visit.visitCohort, metric));
        }
        visit.visitAt = Math.min(visit.visitAt, at);
        visit.lastAt = Math.max(visit.lastAt, at);
        saveVisit(visit);
        return visit;
    }

    function pageView() {
        const view = { at: Date.now(), reported: false };
        pendingView = view;
        record(() => reportView(view));
    }

    function reportView(view) {
        if (!view || view.reported || !enabled) return;
        view.reported = true;
        const visit = visitAt(view.at);
        add(visit.visitCohort, 'v');
        if (!visit.viewed.includes(page)) {
            visit.viewed.push(page);
            add(visit.visitCohort, 'w');
            saveVisit(visit);
        }
    }

    function reportLoadTime() {
        const entry = performance.getEntriesByType?.('navigation')?.[0];
        const ms = entry ? (entry.loadEventEnd || entry.domComplete) - entry.startTime : 0;
        if (!(ms > 0)) return;
        record(() => {
            const cohort = readVisit()?.visitCohort || readCohort();
            add(cohort, 'l', Math.min(30_000, Math.round(ms)));
            add(cohort, 'ln');
        });
    }

    function allowance(key, limit) {
        const day = taipeiDay(Date.now());
        const used = storage(key);
        const count = used?.day === day ? used.count : 0;
        if (count >= limit) return false;
        storage(key, { day, count: count + 1 });
        return true;
    }

    function paused() {
        return (storage(pauseKey) || 0) > Date.now();
    }

    async function send(body, keepalive, token) {
        try {
            const headers = { 'Content-Type': 'application/json' };
            if (token) headers.Authorization = 'Bearer ' + token;
            const response = await fetch(commitUrl, { method: 'POST', body: JSON.stringify(body), keepalive, headers });
            // Rejected by the rules: today's cap is full (or this clock is off).
            if (response.status === 403 && !token) storage(pauseKey, Date.now() + PAUSE_MS);
            if (response.ok) return 'sent';
            // Refused, lost to another write at the same moment, or over quota: none of
            // these were applied. Other failures may have been, so they are not repeated.
            return [403, 409, 429].includes(response.status) ? 'refused' : 'rejected';
        } catch (_) {
            return 'offline';
        }
    }

    // Counts that could not be sent wait on the device, for whichever page sends next: the
    // rules take today's only, so they are dropped at midnight, or after UNSENT_TRIES
    // refusals so that one bad write cannot hold up the rest.
    function readUnsent(day) {
        const saved = storage(unsentKey);
        return saved?.day === day && Array.isArray(saved.items) ? saved.items : [];
    }

    function keepUnsent(day, item) {
        if (item.tries >= UNSENT_TRIES) return;
        const items = readUnsent(day);
        const same = items.find(other => ['page', 'cohort', 'variant', 'tries'].every(name => other[name] === item[name]));
        if (same) {
            for (const part of ['counts', 'variantCounts']) {
                Object.entries(item[part]).forEach(([metric, value]) => { same[part][metric] = (same[part][metric] || 0) + value; });
            }
        } else if (items.length < UNSENT_MOST) items.push(item);
        storage(unsentKey, { day, items });
    }

    // A member opened a page or came back to it, played or not.
    let telling = false;
    async function seen() {
        if (telling || document.hidden || !commitUrl) return;
        telling = true;
        try {
            const identity = await readMember(), last = storage('gamebox:seen'), now = Date.now();
            if (!identity || last?.uid === identity.uid && last.at <= now && now - last.at < SEEN_MS) return;
            if (await send(seenCommit(projectId, identity.uid), false, identity.token) === 'sent') {
                storage('gamebox:seen', { uid: identity.uid, at: now });
            }
        } catch (_) { /* the next page or return tries again */ } finally { telling = false; }
    }

    function sendItem(day, item, keepalive) {
        const body = item.page === 'visit' ? visitCommit(projectId, day, item.cohort, item.counts)
            : statsCommit(projectId, day, item.page, item.cohort, item.counts, item.variant, item.variantCounts);
        if (!body || !allowance(budgetKey, DAILY_WRITES_PER_BROWSER)) return;
        send(body, keepalive).then(result => {
            if (result === 'offline') keepUnsent(day, item);
            if (result === 'refused') keepUnsent(day, { ...item, tries: item.tries + 1 });
        });
    }

    function flushMember(keepalive, day) {
        if (!member) return;
        const counts = member, hour = new Date(Date.now() + 8 * 3_600_000).getUTCHours();   // Taipei
        member = null;
        // Only a cached token: a closing page cannot wait for a refresh.
        const sendWith = identity => {
            const body = identity && memberCommit(projectId, identity.uid, day, page, counts, hour);
            if (!body) return;
            send(body, keepalive, identity.token).then(result => {
                if (result === 'offline') keepMember(counts);
            });
        };
        const identity = readMember();
        identity.then(sendWith, () => {});
    }

    // Developer mode (an admin switch in the launcher menu, kept per device): this
    // browser's plays are dropped instead of counted. Error reports still go out.
    function devMode() {
        return storage('gamebox:dev-mode') === true;
    }

    function flush(keepalive) {
        if (!enabled) return;
        if (devMode()) { pending.clear(); pendingVisit.clear(); member = null; return; }
        const day = taipeiDay(Date.now());
        flushMember(keepalive, day);
        const items = [
            ...[...pendingVisit].map(([cohort, counts]) => ({ page: 'visit', cohort, variant: '', counts, variantCounts: {}, tries: 0 })),
            ...[...pending].map(([key, entry]) => {
                const [cohort, variant] = key.split('|');
                return { page, cohort, variant, counts: entry.counts, variantCounts: entry.variant, tries: 0 };
            })
        ];
        pending.clear();
        pendingVisit.clear();
        if (paused()) { items.forEach(item => keepUnsent(day, item)); return; }
        const waiting = readUnsent(day);
        if (waiting.length) storage(unsentKey, { day, items: [] });
        for (const item of [...waiting, ...items]) sendItem(day, item, keepalive);
    }

    function reportError(message, file, line) {
        if (!message || message === 'Script error.' || !commitUrl || paused()) return;
        // The browser put off a resize notice to the next frame: nothing went wrong.
        if (/^ResizeObserver loop/.test(message)) return;
        if (file) {
            try {
                const source = new URL(file);
                if (source.origin !== location.origin) return; // Extensions and third parties.
                message += ' @ ' + source.pathname.split('/').pop() + (line ? ':' + line : '');
            } catch (_) { return; }
        }
        message = String(message).replace(/\s+/g, ' ').trim().slice(0, 200);
        const day = taipeiDay(Date.now());
        const sent = storage('gamebox:errors-sent');
        const keys = sent?.day === day ? sent.keys : [];
        const key = errorKey(page, message);
        if (keys.includes(key) || keys.length >= DAILY_ERRORS_PER_BROWSER) return;
        storage('gamebox:errors-sent', { day, keys: [...keys, key] });
        send(errorCommit(projectId, day, page, message), false);
    }

    // The last touch, mouse movement or key anywhere on the page. Time played stops
    // IDLE_MS after it, so a game left open on a screen does not keep counting.
    let lastInput = performance.now();
    const isIdle = () => performance.now() - lastInput > IDLE_MS;
    function noteInput() {
        if (isIdle()) runs.forEach(run => run.settleIdle());
        lastInput = performance.now();
    }
    for (const type of ['pointerdown', 'pointermove', 'touchmove', 'wheel', 'keydown']) {
        window.addEventListener(type, noteInput, { capture: true, passive: true });
    }

    // options.outcomes: the caller reports endings with settle(), so attempts
    // finished without one count as abandoned. options.variant: difficulty or size.
    function createRun(options = {}) {
        const outcomes = !!options.outcomes;
        const variant = variantKey(options.variant);
        let attempt, running = false, ended = false, countingSince = null;
        let elapsed = 0;

        function tick(canCount) {
            const now = performance.now();
            if (countingSince !== null) elapsed += Math.max(0, Math.min(now, lastInput + IDLE_MS) - countingSince);
            countingSince = canCount ? now : null;
        }

        function playedSeconds() {
            return Math.floor(Math.min(86_400_000, elapsed) / 1000);
        }

        function update() {
            if (!attempt) return;
            const capture = attempt;
            const played = playedSeconds();
            record(() => {
                touchVisit(capture);
                const seconds = played - capture.reported;
                if (seconds <= 0) return;
                capture.reported = played;
                add(capture.cohort, 't', seconds);
                addMember(capture.cohort, 't', seconds);
                addMember(capture.cohort, 'x', played);
                if (!capture.sampled) {
                    capture.sampled = true;
                    add(capture.cohort, 'k');
                }
            });
        }

        function touchVisit(capture) {
            if (isIdle()) return;
            // A foreground run remains active. A checkpoint for an older
            // visit must never replace a newer session from another tab.
            const visit = readVisit();
            if (visit?.visitId !== capture.visitId || Date.now() - visit.lastAt > timeoutMs) return;
            visit.lastAt = Date.now();
            saveVisit(visit);
        }

        function abandon() {
            if (!outcomes || !attempt || ended || attempt.abandoned || attempt.completed) return;
            const capture = attempt;
            capture.abandoned = true;
            if (running) tick(!document.hidden); // Up to now, not to the last minute's checkpoint.
            const bucket = quitBucket(playedSeconds());
            record(() => add(capture.cohort, bucket));
        }

        const run = {
            start() {
                markPlayed();
                if (running) return;
                if (!attempt) {
                    const capture = { startedAt: Date.now(), reported: 0, sampled: false, abandoned: false, completed: false };
                    attempt = capture;
                    record(() => {
                        const visit = visitAt(capture.startedAt);
                        capture.visitId = visit.visitId;
                        capture.cohort = readCohort();
                        add(capture.cohort, 's');
                        addVariant(capture.cohort, variant, 's');
                        addMember(capture.cohort, 's');
                        // A visit can begin on a page that was already open (back after 30
                        // minutes without reloading): it viewed this page all the same.
                        if (!visit.viewed.includes(page)) {
                            visit.viewed.push(page);
                            add(visit.visitCohort, 'w');
                        }
                        if (!visit.started.includes(page)) {
                            visit.started.push(page);
                            add(visit.visitCohort, 'c');
                        }
                        saveVisit(visit);
                        // Every start asks: the counter itself keeps to one a day, and a
                        // visit can outlast midnight or a try that failed.
                        if (playCounter && !devMode()) playCounter.count(page);
                    });
                }
                noteInput();
                running = true;
                ended = false;
                runs.add(run);
                tick(!document.hidden);
            },
            pause() {
                if (!running) return;
                running = false;
                tick(false);
                update();
            },
            settle() {
                if (!attempt || ended) return;
                running = false;
                ended = true;
                tick(false);
                update();
                runs.delete(run);
                const capture = attempt;
                if (outcomes && !capture.abandoned && !capture.completed) {
                    capture.completed = true; // Undoing out of a win and solving again is one ending.
                    record(() => {
                        add(capture.cohort, 'e');
                        addVariant(capture.cohort, variant, 'e');
                        addMember(capture.cohort, 'e');
                    });
                }
            },
            finish() {
                if (!attempt) return;
                abandon();
                run.settle();
                attempt = null;
                countingSince = null;
                elapsed = 0;
            },
            checkpoint() {
                if (!running || document.hidden) return;
                tick(true);
                update();
            },
            // Someone is back after a while away: the time in between does not count.
            settleIdle() {
                if (countingSince !== null) tick(true);
            },
            visibility(visible) {
                if (!running) return;
                if (visible === (countingSince !== null)) return;
                tick(visible);
                if (!visible) update();
            },
            leave() {
                // The page is going away for good with this attempt unfinished.
                if (running) { tick(false); update(); }
                abandon();
            }
        };
        return run;
    }

    // One run per local seat in a shared match. With outcomes, the caller reports
    // endings with settle(matchKey); seats dropped before that count as abandoned.
    function createMatch() {
        let key, attempts = [];
        return {
            sync(matchKey, seats, active, outcomes = false) {
                if (key !== matchKey || seats !== attempts.length) {
                    attempts.forEach(run => run.finish());
                    key = matchKey;
                    attempts = Array.from({ length: seats }, () => createRun({ outcomes }));
                }
                attempts.forEach(run => active ? run.start() : run.pause());
            },
            settle(matchKey) {
                if (matchKey === key) attempts.forEach(run => run.settle());
            }
        };
    }

    // Online rooms (js/net/rooms.mjs): created, first match started, rematch.
    function room(kind) {
        const metric = { created: 'oc', started: 'os', rematch: 'or' }[kind];
        if (!metric) return;
        record(() => add(readVisit()?.visitCohort || readCohort(), metric));
    }

    // The player beat a record of their own (a first result is not one).
    function beat() {
        record(() => addMember(readCohort(), 'r'));
    }

    function leave(closing) {
        // A short visit can end while account restoration is still pending.
        reportView(pendingView);
        if (closing) runs.forEach(run => run.leave());
        else runs.forEach(run => run.visibility(false));
        flush(true);
    }

    // playing(): a round has begun and not ended, paused or not (js/shell-core.js waits for it).
    window.GameBoxAnalytics = { createRun, createMatch, room, beat, playing: () => runs.size > 0, flush: () => flush(false) };
    window.addEventListener('pageshow', event => {
        pageView();
        if (event.persisted) seen();
        runs.forEach(run => run.visibility(!document.hidden));
    });
    window.addEventListener('load', () => setTimeout(reportLoadTime, 0), { once: true });
    window.addEventListener('pagehide', event => leave(!event.persisted));
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) leave(false);
        else { runs.forEach(run => run.visibility(true)); seen(); }
    });
    window.addEventListener('error', event => record(() => reportError(event.message, event.filename, event.lineno)));
    window.addEventListener('unhandledrejection', event => {
        const reason = event.reason;
        const text = reason instanceof Error ? reason.name + ': ' + reason.message : typeof reason === 'string' ? reason : '';
        if (text) record(() => reportError('Unhandled rejection: ' + text));
    });
})();
