/* Feedback as players use it, on every page: sending, their own notes and the replies to them. An
   administrator's inbox is js/net/feedback-admin.mjs. The SDK is injected, so the rules check runs it locally. */
export const item = snapshot => ({ ...snapshot.data(), id: snapshot.id });
// One page of notes, newest first.
export function pages({ getDocs, query, orderBy, limit, startAfter }, root) {
    return async function page(filters, cursor, size) {
        const snapshot = await getDocs(query(root(), ...filters, orderBy('at', 'desc'), ...(cursor ? [startAfter(cursor)] : []), limit(size)));
        return { items: snapshot.docs.map(item), cursor: snapshot.docs.at(-1) || null, more: snapshot.docs.length === size };
    };
}

export function createFeedbackService({ sdk, db, getUser }) {
    const { collection, doc, getDocs, query, where, limit,
        setDoc, onSnapshot, runTransaction, serverTimestamp } = sdk;
    const root = () => collection(db, 'feedback');
    function account() {
        const user = getUser();
        if (!user || user.anon) throw new Error('feedback/sign-in-required');
        return user;
    }
    function text(value) {
        const result = typeof value === 'string' ? value.trim() : '';
        if (!result || result.length > 2000) throw new Error('feedback/invalid-text');
        return result;
    }
    const page = pages(sdk, root);
    return {
        async send(input) {
            const user = getUser();
            if (!user) throw new Error('feedback/sign-in-required');
            const ref = doc(root());
            await setDoc(ref, {
                text: text(input.text), lang: input.lang === 'zh' ? 'zh' : 'en',
                kind: ['idea', 'bug', 'other'].includes(input.kind) ? input.kind : null,
                game: typeof input.game === 'string' && input.game.length <= 80 ? input.game : null,
                uid: user.uid, name: user.name ? user.name.slice(0, 200) : null,
                email: user.email || null, anon: !!user.anon, at: serverTimestamp(),
                resolved: false, replyVersion: 0, unread: false, adminUnread: true,
            });
            return ref.id;
        },
        listMine(cursor = null) { return page([where('uid', '==', account().uid)], cursor, 20); },
        async listUnread() {
            const snapshot = await getDocs(query(root(), where('uid', '==', account().uid), where('unread', '==', true), limit(20)));
            return { items: snapshot.docs.map(item), cursor: null, more: false };
        },
        watchUnread(next, error) {
            const uid = account().uid;
            return onSnapshot(query(root(), where('uid', '==', uid), where('unread', '==', true), limit(20)),
                snapshot => next(snapshot.docs.map(item)), error);
        },
        // The dot on an administrator's own menu (js/feedback.js): notes nobody has looked at yet.
        watchAdminUnread(next, error) {
            account();
            return onSnapshot(query(root(), where('adminUnread', '==', true), limit(20)),
                snapshot => next(snapshot.docs.map(item)), error);
        },
        async markRead(id, expectedVersion) {
            const user = account(), ref = doc(db, 'feedback', id);
            return runTransaction(db, async transaction => {
                const snapshot = await transaction.get(ref);
                if (!snapshot.exists()) return false;
                const data = snapshot.data();
                if (data.uid !== user.uid || data.replyVersion !== expectedVersion || !data.unread) return false;
                transaction.update(ref, { unread: false });
                return true;
            });
        },
    };
}
