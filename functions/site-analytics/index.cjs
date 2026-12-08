'use strict';

const { onRequest } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { createEndpoint } = require('./endpoint.cjs');

initializeApp();
const db = getFirestore();
const events = db.collection('siteAnalyticsEvents');
const origin = 'https://boshow88.github.io';
let minute = 0, writesThisMinute = 0;

const handle = createEndpoint({
    async write(batch) {
        const writer = db.bulkWriter();
        const writes = batch.map(({ id, ...event }) => {
            const expiresAt = new Date(event.at + 90 * 86_400_000);
            return writer.create(events.doc(id), { ...event, expiresAt }).catch(error => {
                if (error.code !== 6) throw error; // An already accepted event is safe to retry.
            });
        });
        const result = Promise.all(writes);
        await Promise.all([result, writer.close()]);
    },
    async read({ from, to }, limit) {
        const snapshot = await events.where('at', '>=', from).where('at', '<', to).limit(limit).get();
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    },
    async canRead(authorization) {
        if (!authorization.startsWith('Bearer ')) return false;
        let user;
        try { user = await getAuth().verifyIdToken(authorization.slice(7)); } catch (_) { return false; }
        if (!user.email_verified || typeof user.email !== 'string') return false;
        const roster = await db.doc('config/admins').get();
        return Object.hasOwn(roster.data()?.members || {}, user.email.toLowerCase());
    },
    acceptWrite() {
        const currentMinute = Math.floor(Date.now() / 60_000);
        if (minute !== currentMinute) {
            minute = currentMinute;
            writesThisMinute = 0;
        }
        return ++writesThisMinute <= 180;
    }
});

exports.gameBoxAnalytics = onRequest({ cors: [origin], region: 'asia-east1', maxInstances: 2 }, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (req.method === 'POST' && req.get('Origin') !== origin) {
        res.status(403).end();
        return;
    }
    try {
        const result = await handle({
            method: req.method,
            query: req.query,
            body: req.rawBody || '',
            authorization: req.get('Authorization') || ''
        });
        if (result.data) res.status(result.status).json(result.data);
        else res.status(result.status).end();
    } catch (error) {
        console.error('Site analytics request failed', error.code || error.name);
        res.status(503).end();
    }
});
