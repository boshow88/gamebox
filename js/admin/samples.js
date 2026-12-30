/* Made-up announcements and feedback for the panel's ?sample (loopback only): the same calls as
   js/net/announcements.mjs and js/net/feedback-admin.mjs, kept in this tab until it is reloaded. */
(function () {
    'use strict';
    const HOUR = 3_600_000, DAY = 24 * HOUR, now = Date.now(), at = ago => ({ toDate: () => new Date(now - ago) });
    const ms = value => value.toDate().getTime(), copy = item => ({ ...item });
    const page = (items, cursor, size) => { const from = cursor || 0; return { items: items.slice(from, from + size).map(copy), cursor: from + size, more: items.length > from + size }; };
    const post = (id, ago, zh, en, more) => ({ id, title: { zh: zh[0], en: en[0] }, body: { zh: zh[1], en: en[1] }, games: [], important: false, published: true, revision: 1, publishedAt: at(ago), updatedAt: at(ago), ...more });
    let posts = [
        post('draft', 2 * HOUR, ['新年活動預告', '一月會有新年活動，敬請期待。'], ['', ''], { published: false, publishedAt: null }),
        post('sleigh', 5 * DAY, ['《雪橇快遞》正式上線', '駕著雪橇穿過冬夜，把禮物送進煙囪。共五個地區。'], ['Sleigh Express is here', 'Fly Santa’s sleigh through a winter night, five districts in all.'], { games: ['sleigh'], important: true }),
        post('records', 10 * DAY, ['舊紀錄將重新計算', '這週末會重新計算一次舊紀錄，你的成績不會消失。'], ['Old records will be recounted', 'Old records are counted again this weekend. Your scores stay.'], { important: true }),
        post('sumbreak', 13 * DAY, ['《Sumbreak》體驗調整', '拖曳合併與盤面形狀調整。'], ['Sumbreak update', 'Easier merging and new board shapes.'], { games: ['fuse'] }),
        post('achievements', 20 * DAY, ['新增「紀錄與成就」', '在首頁右上角。《雪橇快遞》和《質數祖瑪》先有成就。'], ['Records & achievements', 'At the top right of the home page.'], { games: ['sleigh', 'prime-zuma'] })
    ];
    const find = (list, id) => { const item = list.find(one => one.id === id); if (!item) throw new Error('not-found'); return item; };
    const announcements = {
        list: async cursor => page([...posts].sort((a, b) => ms(b.updatedAt) - ms(a.updatedAt)), cursor, 20),
        async save(id, input, expected) {
            const old = id && find(posts, id), time = new Date(), stamp = { toDate: () => time }, given = input.publishedAt;
            if ((old ? old.revision : 0) !== expected) throw new Error('announcements/changed');
            const item = { ...input, id: id || 'post-' + time.getTime(), revision: expected + 1, updatedAt: stamp,
                publishedAt: input.published ? (given ? { toDate: () => given } : (old && old.published && old.publishedAt) || stamp) : old ? old.publishedAt : null };
            posts = [...posts.filter(one => one.id !== id), item];
            return { id: item.id, revision: item.revision };
        },
        async remove(id, expected) {
            const old = find(posts, id);
            if (old.revision !== expected || old.published) throw new Error('announcements/changed');
            posts = posts.filter(one => one.id !== id);
        }
    };
    const fb = (id, ago, text, more) => ({ id, text, at: at(ago), uid: 'u2', name: 'Sample Player', email: 'player@example.com', anon: false, kind: null, game: null, resolved: false, replyVersion: 0, unread: false, adminUnread: false, ...more });
    let notes = [
        fb('n1', 40 * 60_000, '雪橇快遞第三區的煙囪有時候按了沒反應，禮物掉在屋頂上。手機是 iPhone 14 Pro。', { kind: 'bug', game: 'sleigh', adminUnread: true }),
        fb('n2', 5 * HOUR, '希望數獨可以加筆記功能。', { kind: 'idea', game: 'sudoku', adminUnread: true, anon: true, name: null, email: null }),
        fb('n3', 2 * DAY, '最近每天都會玩幾題，謝謝你們。\n\n有幾個小地方想分享：\n1. 質數祖瑪的球如果能再大一點，在手機上會比較好瞄準。\n2. 首頁的分類很清楚，找遊戲很快。\n3. 夜市逃亡的音樂很好聽，希望可以單獨調音量。\n4. 期待更多新遊戲！', { kind: 'other' }),
        fb('n4', 6 * DAY, '印象派連線時對方斷線後會卡住。', { kind: 'bug', game: 'memory', resolved: true, replyVersion: 1, reply: { text: '已經修好了，謝謝回報！', at: at(5 * DAY) } })
    ];
    const feedback = {
        list: async cursor => page([...notes].sort((a, b) => ms(b.at) - ms(a.at)), cursor, 50),
        countNew: async () => notes.filter(one => one.adminUnread).length,
        markSeen: async id => { find(notes, id).adminUnread = false; },
        async reply(id, text, expected) {
            const note = find(notes, id);
            if (note.replyVersion !== expected) throw new Error('feedback/reply-changed');
            Object.assign(note, { reply: { text, at: at(0) }, replyVersion: expected + 1, unread: true });
            return note.replyVersion;
        },
        setResolved: async (id, resolved) => { find(notes, id).resolved = resolved; },
        remove: async id => { notes = notes.filter(one => one.id !== id); }
    };
    window.GameBoxAdminSamples = { announcements, feedback };
})();
