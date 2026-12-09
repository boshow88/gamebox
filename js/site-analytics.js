(function () {
    'use strict';

    const script = document.currentScript;
    const page = script.dataset.analyticsPage;
    if (!page || !/^https?:$/.test(location.protocol) || !window.crypto?.randomUUID) return;

    const root = new URL('../', script.src);
    const storageKey = 'gamebox:analytics-visit';
    const timeoutMs = 30 * 60_000;
    const queue = [];
    const runs = new Set();
    let endpoint, memoryVisit, pendingView, sending = false;
    let readCohort = () => 'unknown';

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

    const ready = fetch(new URL('analytics-endpoint.json', root), { cache: 'no-cache' })
        .then(response => response.ok ? response.json() : null)
        .then(async config => {
            if (!config?.url) return false;
            const url = new URL(config.url, root);
            if (url.protocol !== 'https:' && url.origin !== location.origin) return false;
            endpoint = url.href;
            await Promise.race([
                readIdentity().catch(() => {}),
                new Promise(resolve => setTimeout(resolve, 2500))
            ]);
            enabled = true;
            setInterval(() => runs.forEach(run => run.checkpoint()), 60_000);
            return true;
        }).catch(() => false);

    // Preserving capture order also makes a first interaction during startup
    // reuse the same visit as the page view.
    let enabled = false;

    function record(callback) {
        if (enabled) { callback(); return; }
        ready.then(enabled => { if (enabled) callback(); }).catch(() => {});
    }

    function visitAt(at) {
        let visit = memoryVisit;
        try { visit = JSON.parse(localStorage.getItem(storageKey)) || visit; } catch (_) {}
        if (!visit || at - visit.lastAt > timeoutMs || at < visit.visitAt - timeoutMs) {
            visit = { visitId: crypto.randomUUID(), visitAt: at, visitCohort: readCohort(), lastAt: at };
        }
        visit.visitAt = Math.min(visit.visitAt, at);
        visit.lastAt = Math.max(visit.lastAt, at);
        memoryVisit = visit;
        try { localStorage.setItem(storageKey, JSON.stringify(visit)); } catch (_) {}
        return { visitId: visit.visitId, visitAt: visit.visitAt, visitCohort: visit.visitCohort };
    }

    function pageView() {
        const view = { at: Date.now(), reported: false };
        pendingView = view;
        record(() => reportView(view));
    }

    function reportView(view) {
        if (!view || view.reported || !endpoint) return;
        view.reported = true;
        enqueue({ type: 'page_view', at: view.at, ...visitAt(view.at) });
    }

    function enqueue(event) {
        if (queue.length >= 60) queue.shift();
        queue.push({ id: crypto.randomUUID(), page, ...event });
        queueMicrotask(flush);
    }

    async function flush() {
        if (sending || !endpoint || !queue.length) return;
        sending = true;
        const events = queue.splice(0, 12);
        const body = JSON.stringify({ events });
        try {
            for (const delay of [0, 1000, 5000]) {
                if (delay) await new Promise(resolve => setTimeout(resolve, delay));
                try {
                    const response = await fetch(endpoint, {
                        method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' }
                    });
                    if (response.ok || (response.status >= 400 && response.status < 500 && response.status !== 429)) break;
                } catch (_) { /* Preserve event IDs across short retries. */ }
            }
        } finally {
            sending = false;
            if (queue.length) queueMicrotask(flush);
        }
    }

    function createRun() {
        let attempt, running = false, ended = false, countingSince = null;
        let elapsed = 0;

        function tick(canCount) {
            const now = performance.now();
            if (countingSince !== null) elapsed += now - countingSince;
            countingSince = canCount ? now : null;
        }

        function update(type) {
            if (!attempt) return;
            const played = Math.min(86_400_000, Math.floor(elapsed));
            const capture = attempt;
            const at = Math.max(capture.startedAt, Date.now());
            record(() => {
                touchVisit(capture);
                enqueue({ type, at, ...capture, activeMs: played });
            });
        }

        function touchVisit(capture) {
            // A foreground run remains active. A checkpoint for an older
            // visit must never replace a newer session from another tab.
            let visit;
            try { visit = JSON.parse(localStorage.getItem(storageKey)) || memoryVisit; } catch (_) { visit = memoryVisit; }
            if (visit?.visitId !== capture.visitId || Date.now() - visit.lastAt > timeoutMs) return;
            visit.lastAt = Date.now();
            memoryVisit = visit;
            try { localStorage.setItem(storageKey, JSON.stringify(visit)); } catch (_) {}
        }

        const run = {
            start() {
                if (running) return;
                if (!attempt) {
                    const capture = { attemptId: crypto.randomUUID(), startedAt: Date.now() };
                    attempt = capture;
                    record(() => {
                        Object.assign(capture, visitAt(capture.startedAt), { cohort: readCohort() });
                        enqueue({ type: 'game_start', at: capture.startedAt, ...capture, activeMs: 0 });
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
                update('game_progress');
            },
            settle() {
                if (!attempt || ended) return;
                running = false;
                ended = true;
                tick(false);
                update('game_end');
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
                update('game_progress');
            },
            visibility(visible) {
                if (!running) return;
                if (visible === (countingSince !== null)) return;
                tick(visible);
                if (!visible) update('game_progress');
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

    window.GameBoxAnalytics = { createRun, createMatch };
    window.addEventListener('pageshow', () => {
        pageView();
        runs.forEach(run => run.visibility(!document.hidden));
    });
    window.addEventListener('pagehide', () => {
        // A short visit can end while account restoration is still pending.
        reportView(pendingView);
        runs.forEach(run => run.visibility(false));
        while (endpoint && queue.length && navigator.sendBeacon) {
            const events = queue.slice(0, 12);
            if (!navigator.sendBeacon(endpoint, JSON.stringify({ events }))) break;
            queue.splice(0, events.length);
        }
        void flush();
    });
    document.addEventListener('visibilitychange', () => runs.forEach(run => run.visibility(!document.hidden)));
})();
