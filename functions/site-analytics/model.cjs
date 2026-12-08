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
];
const INSTRUMENTED = new Set(['queens', 'prime-zuma', 'beam']);
const pages = new Set(['home', ...GAMES.map(([id]) => id)]);
const cohorts = new Set(['signed-in', 'guest', 'unknown']);
const kinds = new Set(['page_view', 'game_start', 'game_progress', 'game_end']);
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const dayMs = 86_400_000;
const taipeiOffset = 8 * 3_600_000;
const maxEventsPerBatch = 12;

function validateBatch(payload, now = Date.now()) {
    const events = payload?.events;
    if (!Array.isArray(events) || events.length < 1 || events.length > maxEventsPerBatch) return null;
    const clean = [];

    for (const event of events) {
        if (!event || typeof event !== 'object' || !kinds.has(event.type)) return null;
        const { id, type, page, at, visitId, visitAt, visitCohort } = event;
        if (typeof id !== 'string' || !uuid.test(id) || typeof visitId !== 'string' || !uuid.test(visitId)
            || !pages.has(page) || !cohorts.has(visitCohort)
            || !Number.isSafeInteger(at) || !Number.isSafeInteger(visitAt)
            || at < now - 2 * dayMs || at > now + 300_000 || visitAt > at || visitAt < at - 31 * dayMs) return null;

        const record = { id, type, page, at, visitId, visitAt, visitCohort };
        if (type !== 'page_view') {
            const { attemptId, startedAt, cohort, activeMs } = event;
            if (!INSTRUMENTED.has(page) || typeof attemptId !== 'string' || !uuid.test(attemptId)
                || !cohorts.has(cohort) || !Number.isSafeInteger(startedAt) || startedAt > at || startedAt < at - 31 * dayMs
                || !Number.isSafeInteger(activeMs) || activeMs < 0 || activeMs > Math.min(dayMs, at - startedAt + 5000)
                || (type === 'game_start' && (activeMs !== 0 || startedAt !== at))) return null;
            Object.assign(record, { attemptId, startedAt, cohort, activeMs });
        }
        if (Object.keys(event).length !== Object.keys(record).length) return null;
        clean.push(record);
    }

    return clean;
}

function reportWindow(days, now) {
    const today = Math.floor((now + taipeiOffset) / dayMs) * dayMs - taipeiOffset;
    return { from: today - (days - 1) * dayMs, to: today + dayMs };
}

function summarize(events, { days, cohort, now = Date.now() }) {
    const { from, to } = reportWindow(days, now);
    const trend = Array.from({ length: days }, (_, index) => ({
        date: new Date(from + index * dayMs + taipeiOffset).toISOString().slice(0, 10),
        visits: 0
    }));
    const games = new Map(GAMES.map(([id, name, color]) => [id, {
        name, color, instrumented: INSTRUMENTED.has(id), views: 0, starts: 0, samples: 0, activeMs: 0,
        visitors: new Set(), converted: new Set()
    }]));
    const siteVisits = new Set();
    const seen = new Set();
    const attempts = new Map();
    let homepageViews = 0;
    const matches = value => cohort === 'all' || cohort === value;

    for (const event of events) {
        if (event.at < from || event.at >= to || seen.has(event.id)) continue;
        seen.add(event.id);

        if (matches(event.visitCohort) && event.visitAt >= from && event.visitAt < to && !siteVisits.has(event.visitId)) {
            siteVisits.add(event.visitId);
            trend[Math.floor((event.visitAt - from) / dayMs)].visits++;
        }

        if (event.type === 'page_view') {
            if (!matches(event.visitCohort)) continue;
            if (event.page === 'home') homepageViews++;
            else {
                const game = games.get(event.page);
                game.views++;
                game.visitors.add(event.visitId);
            }
            continue;
        }

        if (event.startedAt < from || event.startedAt >= to) continue;
        const game = games.get(event.page);
        if (matches(event.visitCohort)) {
            game.visitors.add(event.visitId);
            game.converted.add(event.visitId);
        }

        if (!matches(event.cohort)) continue;
        const attempt = attempts.get(event.attemptId);
        const activeMs = event.type === 'game_start' ? null : event.activeMs;
        if (!attempt) attempts.set(event.attemptId, { game, activeMs });
        else if (attempt.game === game && activeMs !== null) attempt.activeMs = Math.max(attempt.activeMs ?? 0, activeMs);
    }

    for (const { game, activeMs } of attempts.values()) {
        game.starts++;
        if (activeMs !== null) {
            game.samples++;
            game.activeMs += activeMs;
        }
    }

    return {
        trend, homepageViews,
        games: [...games.values()].map(({ visitors, converted, ...game }) => ({
            ...game, visits: visitors.size, startedVisits: converted.size
        }))
    };
}

function reportQuery(query) {
    const days = Number(query.days);
    const cohort = query.cohort;
    return [7, 30].includes(days) && ['all', 'guest', 'signed-in'].includes(cohort) ? { days, cohort } : null;
}

module.exports = { validateBatch, reportWindow, summarize, reportQuery };
