// Data sources for the admin panel (docs/analytics/preview.html).
// Everything here uses the existing Firebase project and GitHub's public API:
// no extra service, token or paid plan. Each call reads once; nothing listens.
import { getAnalyticsAuth } from './analytics-auth.mjs';
import { createAnnouncementService } from './announcements.mjs';
import { createFeedbackInbox } from './feedback-admin.mjs';

const sdk = 'https://www.gstatic.com/firebasejs/10.14.1';
const ROOM_GROUPS = [
    ['beam_rooms', 'Beam'], ['duel_rooms', 'Rune Stones'], ['darts_rooms', 'Darts'],
    ['trash_toss_rooms', 'Trash Toss'], ['memory_rooms', 'Impressions']
];
const ACTIVE_ROOM_MS = 10 * 60_000;
const REPO = 'boshow88/gamebox';
const HEALTH_CACHE = 'gamebox:monitor-health';
const HEALTH_TTL = 5 * 60_000;

export class MonitorError extends Error {
    constructor(code, extra = {}) {
        super(code);
        this.code = code;
        Object.assign(this, extra);
    }
}

function firestoreError(error) {
    if (error?.code === 'resource-exhausted') return new MonitorError('quota');
    if (error?.code === 'permission-denied') return new MonitorError('denied');
    return new MonitorError('offline');
}

export async function openMonitor() {
    const auth = await getAnalyticsAuth();
    const user = auth.currentUser;
    if (!user || user.isAnonymous) throw new MonitorError('signed-out');
    const fs = await import(sdk + '/firebase-firestore.js');
    const db = fs.getFirestore(auth.app);

    async function readDays(name, from, to, max) {
        try {
            const snapshot = await fs.getDocs(fs.query(fs.collection(db, name),
                fs.where(fs.documentId(), '>=', from), fs.where(fs.documentId(), '<=', to), fs.limit(max)));
            return Object.fromEntries(snapshot.docs.map(doc => [doc.id, doc.data()]));
        } catch (error) {
            throw firestoreError(error);
        }
    }

    async function readRooms(now = Date.now()) {
        const base = window.FIREBASE_ROOMS?.databaseURL;
        if (!base) throw new MonitorError('offline');
        const token = await user.getIdToken();
        return Promise.all(ROOM_GROUPS.map(async ([group, name]) => {
            // REST reads hold no realtime connection, so they never take one of the 100 slots for long.
            const response = await fetch(new URL('rooms/' + group + '.json?auth=' + encodeURIComponent(token), base), { cache: 'no-store' });
            if (response.status === 401 || response.status === 403) throw new MonitorError('denied');
            if (!response.ok) throw new MonitorError('offline');
            const rooms = Object.values(await response.json() || {}).filter(room => room && typeof room === 'object');
            const active = rooms.filter(room => Number(room.lastActionAt) >= now - ACTIVE_ROOM_MS);
            const players = room => Object.keys(room.players || {}).length;
            return {
                group, name, rooms: rooms.length, activeRooms: active.length,
                players: active.reduce((sum, room) => sum + players(room), 0)
            };
        }));
    }

    async function readMembers(max = 300) {
        try {
            // Every member entry, so any role can be changed; play totals for up to `max`.
            const [stats, people] = await Promise.all([
                fs.getDocs(fs.query(fs.collection(db, 'memberStats'), fs.limit(max))),
                fs.getDocs(fs.collection(db, 'members'))
            ]);
            const byId = snapshot => Object.fromEntries(snapshot.docs.map(doc => [doc.id, doc.data()]));
            return { stats: byId(stats), people: byId(people) };
        } catch (error) {
            throw firestoreError(error);
        }
    }

    // The rules let administrators change any role but their own.
    async function setMemberRole(uid, role) {
        try {
            await fs.updateDoc(fs.doc(db, 'members', uid), { role });
        } catch (error) {
            throw firestoreError(error);
        }
    }

    // Whether and when members can open a year's recap: { on, from, banner, to, at }, or null.
    async function readRecapRelease(year) {
        try {
            const snapshot = await fs.getDocFromServer(fs.doc(db, 'recaps', String(year)));
            return snapshot.exists() ? snapshot.data() : null;
        } catch (error) {
            throw firestoreError(error);
        }
    }
    async function saveRecapRelease(year, { on, from, banner, to }) {
        try {
            await fs.setDoc(fs.doc(db, 'recaps', String(year)), { on, from, banner, to, at: fs.serverTimestamp() });
        } catch (error) {
            throw firestoreError(error);
        }
    }

    const content = { sdk: fs, db, getUser: () => user };
    return {
        uid: user.uid,
        announcements: createAnnouncementService(content),
        feedback: createFeedbackInbox(content),
        readRecapRelease, saveRecapRelease,
        readMembers, setMemberRole,
        readStats: (from, to, max) => readDays('siteStats', from, to, max),
        readErrors: (from, to, max) => readDays('siteErrors', from, to, max),
        readRooms
    };
}

function workflow(runs, name) {
    const run = runs.find(item => item.name === name);
    if (!run) return null;
    return {
        status: run.status, conclusion: run.conclusion, at: Date.parse(run.updated_at),
        url: run.html_url, sha: String(run.head_sha || '').slice(0, 7), title: run.display_title || ''
    };
}

// The repository is public, so GitHub answers without a token (60 requests an hour per IP).
export async function readHealth({ force = false } = {}) {
    try {
        const cached = JSON.parse(sessionStorage.getItem(HEALTH_CACHE));
        if (!force && cached && Date.now() - cached.at < HEALTH_TTL) return cached.data;
    } catch (_) { /* Storage may be unavailable. */ }
    let response;
    try {
        response = await fetch('https://api.github.com/repos/' + REPO + '/actions/runs?branch=main&per_page=30', {
            headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store', signal: AbortSignal.timeout(10_000)
        });
    } catch (_) {
        throw new MonitorError('offline');
    }
    if (response.status === 403 || response.status === 429) {
        throw new MonitorError('rate-limited', { reset: Number(response.headers.get('x-ratelimit-reset')) * 1000 || null });
    }
    if (!response.ok) throw new MonitorError('offline');
    const runs = (await response.json()).workflow_runs || [];
    const data = { checks: workflow(runs, 'checks'), pages: workflow(runs, 'pages build and deployment') };
    try { sessionStorage.setItem(HEALTH_CACHE, JSON.stringify({ at: Date.now(), data })); } catch (_) {}
    return data;
}
