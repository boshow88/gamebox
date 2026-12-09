(function () {
    'use strict';

    /*
     * Site statistics and front-end error counts, written straight into the
     * existing Firestore as daily counters (no Cloud Function, no paid plan).
     * firestore.rules caps the writes per Taipei day; docs/analytics/PLAN.md
     * describes the counters and the free-quota budget.
     */
    const STEP_LIMITS = { v: 20, n: 5, w: 5, s: 20, c: 5, t: 7200, k: 20 };
    const COHORT_KEYS = { 'signed-in': 'signed', guest: 'guest', unknown: 'unknown' };
    const PAUSE_MS = 3_600_000;
    const DAILY_WRITES_PER_BROWSER = 30;
    const DAILY_ERRORS_PER_BROWSER = 5;

    function statsKey(page) {
        return page.replace(/-/g, '_');
    }

    function taipeiDay(ms) {
        return new Date(ms + 8 * 3_600_000).toISOString().slice(0, 10);
    }

    function documentsPath(projectId) {
        return 'projects/' + projectId + '/databases/(default)/documents';
    }

    // One Firestore REST commit that adds a page's counters for one cohort.
    function statsCommit(projectId, day, page, cohort, counts) {
        const key = statsKey(page);
        const updateTransforms = [{ fieldPath: 'writes', increment: { integerValue: '1' } }];
        for (const metric of Object.keys(STEP_LIMITS)) {
            const value = Math.min(STEP_LIMITS[metric], Math.max(0, Math.floor(counts[metric] || 0)));
            if (value) updateTransforms.push({ fieldPath: key + '.' + cohort + '.' + metric, increment: { integerValue: String(value) } });
        }
        if (updateTransforms.length === 1) return null;
        return { writes: [{
            update: {
                name: documentsPath(projectId) + '/siteStats/' + day,
                fields: { page: { stringValue: key }, cohort: { stringValue: cohort } }
            },
            updateMask: { fieldPaths: ['page', 'cohort'] },
            updateTransforms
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

    if (typeof document === 'undefined') {
        module.exports = { STEP_LIMITS, statsKey, taipeiDay, statsCommit, errorKey, errorCommit };
        return;
    }

    const script = document.currentScript;
    const page = script.dataset.analyticsPage;
    if (!page || !/^https?:$/.test(location.protocol) || !window.crypto?.randomUUID) return;

    const root = new URL('../', script.src);
    // Only the published site counts. Checks point the counters at an emulator.
    const target = window.GAMEBOX_STATS_TARGET
        || (location.hostname === 'boshow88.github.io' ? { base: 'https://firestore.googleapis.com/v1/' } : null);
    if (!target) return;

    const visitKey = 'gamebox:analytics-visit';
    const pauseKey = 'gamebox:stats-paused-until';
    const budgetKey = 'gamebox:stats-budget';
    const timeoutMs = 30 * 60_000;
    const runs = new Set();
    const pending = new Map();
    let commitUrl, projectId, memoryVisit, pendingView, enabled = false;
    let readCohort = () => 'unknown';

    function storage(key, value) {
        try {
            if (value === undefined) return JSON.parse(localStorage.getItem(key));
            localStorage.setItem(key, JSON.stringify(value));
        } catch (_) { /* Private modes may refuse storage; counting still works per page. */ }
        return null;
    }

    function useArcadeAuth(auth) {
        if (!auth?.ok) return Promise.resolve();
        readCohort = () => {
            if (auth.authState() !== 'ready') return 'unknown';
            const user = auth.currentUser();
            return user && !user.anon ? 'signed-in' : 'guest';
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
        await Promise.race([
            readIdentity().catch(() => {}),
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

    function add(cohort, metric, amount = 1) {
        const key = COHORT_KEYS[cohort] || 'unknown';
        const counts = pending.get(key) || {};
        counts[metric] = (counts[metric] || 0) + amount;
        pending.set(key, counts);
    }

    function readVisit() {
        return storage(visitKey) || memoryVisit;
    }

    function saveVisit(visit) {
        memoryVisit = visit;
        storage(visitKey, visit);
    }

    function visitAt(at) {
        let visit = readVisit();
        if (!visit || !Array.isArray(visit.viewed) || at - visit.lastAt > timeoutMs || at < visit.visitAt - timeoutMs) {
            visit = { visitId: crypto.randomUUID(), visitAt: at, visitCohort: readCohort(), lastAt: at, viewed: [], started: [] };
            add(visit.visitCohort, 'n');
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

    async function send(body, keepalive) {
        try {
            const response = await fetch(commitUrl, {
                method: 'POST', body: JSON.stringify(body), keepalive,
                headers: { 'Content-Type': 'application/json' }
            });
            // Rejected by the rules: today's cap is full (or this clock is off).
            if (response.status === 403) storage(pauseKey, Date.now() + PAUSE_MS);
            return response.ok ? 'sent' : 'rejected';
        } catch (_) {
            return 'offline';
        }
    }

    function flush(keepalive) {
        if (!enabled || !pending.size) return;
        const day = taipeiDay(Date.now());
        const batches = [...pending.entries()];
        pending.clear();
        if (paused()) return;
        for (const [cohort, counts] of batches) {
            const body = statsCommit(projectId, day, page, cohort, counts);
            if (!body || !allowance(budgetKey, DAILY_WRITES_PER_BROWSER)) continue;
            send(body, keepalive).then(result => {
                // Only a request that never arrived is safe to retry later.
                if (result === 'offline') Object.entries(counts).forEach(([metric, value]) => {
                    const back = pending.get(cohort) || {};
                    back[metric] = (back[metric] || 0) + value;
                    pending.set(cohort, back);
                });
            });
        }
    }

    function reportError(message, file, line) {
        if (!message || message === 'Script error.' || !commitUrl || paused()) return;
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

    function createRun() {
        let attempt, running = false, ended = false, countingSince = null;
        let elapsed = 0;

        function tick(canCount) {
            const now = performance.now();
            if (countingSince !== null) elapsed += now - countingSince;
            countingSince = canCount ? now : null;
        }

        function update() {
            if (!attempt) return;
            const capture = attempt;
            const played = Math.floor(Math.min(86_400_000, elapsed) / 1000);
            record(() => {
                touchVisit(capture);
                const seconds = played - capture.reported;
                if (seconds <= 0) return;
                capture.reported = played;
                add(capture.cohort, 't', seconds);
                if (!capture.sampled) {
                    capture.sampled = true;
                    add(capture.cohort, 'k');
                }
            });
        }

        function touchVisit(capture) {
            // A foreground run remains active. A checkpoint for an older
            // visit must never replace a newer session from another tab.
            const visit = readVisit();
            if (visit?.visitId !== capture.visitId || Date.now() - visit.lastAt > timeoutMs) return;
            visit.lastAt = Date.now();
            saveVisit(visit);
        }

        const run = {
            start() {
                if (running) return;
                if (!attempt) {
                    const capture = { startedAt: Date.now(), reported: 0, sampled: false };
                    attempt = capture;
                    record(() => {
                        const visit = visitAt(capture.startedAt);
                        capture.visitId = visit.visitId;
                        capture.cohort = readCohort();
                        add(capture.cohort, 's');
                        if (visit.viewed.includes(page) && !visit.started.includes(page)) {
                            visit.started.push(page);
                            add(visit.visitCohort, 'c');
                            saveVisit(visit);
                        }
                    });
                }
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
            },
            finish() {
                if (!attempt) return;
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
            visibility(visible) {
                if (!running) return;
                if (visible === (countingSince !== null)) return;
                tick(visible);
                if (!visible) update();
            }
        };
        return run;
    }

    function createMatch() {
        let key, attempts = [];
        return {
            sync(matchKey, seats, active) {
                if (key !== matchKey || seats !== attempts.length) {
                    attempts.forEach(run => run.finish());
                    key = matchKey;
                    attempts = Array.from({ length: seats }, createRun);
                }
                attempts.forEach(run => active ? run.start() : run.pause());
            }
        };
    }

    function leave() {
        // A short visit can end while account restoration is still pending.
        reportView(pendingView);
        runs.forEach(run => run.visibility(false));
        flush(true);
    }

    window.GameBoxAnalytics = { createRun, createMatch, flush: () => flush(false) };
    window.addEventListener('pageshow', () => {
        pageView();
        runs.forEach(run => run.visibility(!document.hidden));
    });
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) leave();
        else runs.forEach(run => run.visibility(true));
    });
    window.addEventListener('error', event => record(() => reportError(event.message, event.filename, event.lineno)));
    window.addEventListener('unhandledrejection', event => {
        const reason = event.reason;
        const text = reason instanceof Error ? reason.name + ': ' + reason.message : typeof reason === 'string' ? reason : '';
        if (text) record(() => reportError('Unhandled rejection: ' + text));
    });
})();
