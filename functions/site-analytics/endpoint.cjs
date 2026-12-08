'use strict';

const { validateBatch, reportWindow, summarize, reportQuery } = require('./model.cjs');

const maxBodyBytes = 12_000;
const maxReportEvents = 50_000;

function createEndpoint({ write, read, canRead, acceptWrite = () => true, now = Date.now }) {
    return async function handle({ method, query = {}, body = '', authorization = '' }) {
        if (method === 'POST') {
            if (Buffer.byteLength(body) > maxBodyBytes) return { status: 413 };
            if (!acceptWrite()) return { status: 429 };
            let payload;
            try { payload = JSON.parse(body); } catch (_) { return { status: 400 }; }
            const events = validateBatch(payload, now());
            if (!events) return { status: 400 };
            await write(events);
            return { status: 204 };
        }
        if (method !== 'GET') return { status: 405 };
        if (!await canRead(authorization)) return { status: 403 };
        const filter = reportQuery(query);
        if (!filter) return { status: 400 };
        const options = { ...filter, now: now() };
        const events = await read(reportWindow(filter.days, options.now), maxReportEvents + 1);
        if (events.length > maxReportEvents) return { status: 503, data: { error: 'report-too-large' } };
        return { status: 200, data: summarize(events, options) };
    };
}

module.exports = { createEndpoint, maxBodyBytes };
