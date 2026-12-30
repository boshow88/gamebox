/* The feedback inbox of the admin panel. Who may do this is decided by firestore.rules. */
import { pages } from './feedback.mjs';

const MOST_NEW = 100;      // no list may ask for more (firestore.rules)

export function createFeedbackInbox({ sdk, db, getUser }) {
    const { collection, doc, query, where, limit, getCountFromServer, updateDoc, deleteDoc, runTransaction, serverTimestamp } = sdk;
    const root = () => collection(db, 'feedback'), note = id => doc(db, 'feedback', id), page = pages(sdk, root);
    return {
        list(cursor = null) { return page([], cursor, 50); },
        // How many notes no administrator has looked at yet, up to MOST_NEW: one read, however many.
        async countNew() { return (await getCountFromServer(query(root(), where('adminUnread', '==', true), limit(MOST_NEW)))).data().count; },
        // Idempotent: several administrators may look at the same note. No extra read.
        markSeen(id) { return updateDoc(note(id), { adminUnread: false }); },
        async reply(id, value, expectedVersion) {
            const text = typeof value === 'string' ? value.trim() : '';
            if (!text || text.length > 2000) throw new Error('feedback/invalid-text');
            return runTransaction(db, async transaction => {
                const snapshot = await transaction.get(note(id));
                if (!snapshot.exists()) throw new Error('feedback/not-found');
                const version = snapshot.data().replyVersion || 0;
                if (version !== expectedVersion) throw new Error('feedback/reply-changed');
                transaction.update(note(id), { reply: { text, by: getUser().uid, at: serverTimestamp() }, replyVersion: version + 1, unread: true });
                return version + 1;
            });
        },
        setResolved(id, resolved) { return updateDoc(note(id), { resolved: !!resolved }); },
        remove(id) { return deleteDoc(note(id)); },
    };
}
