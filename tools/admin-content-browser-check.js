/* Announcements and the feedback inbox in the admin panel (js/admin/), with its sample data, in real
   headless Chrome: writing, publishing, withdrawing and deleting a post; every way out of an open post,
   which asks only when something would be lost; the preview beside it; which notes are waiting and what
   counts as having seen one; replies that survive; both on narrow windows; and the looks the panel shares with the homepage. Offline. The real store and its rules: announcements-rules-check.mjs
   and feedback-rules-check.mjs.
     node tools/admin-content-browser-check.js [/path/to/chrome] */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const { openChrome } = require('./helpers/chrome.js');

const root = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((request, response) => {
    const file = path.join(root, new URL(request.url, 'http://localhost').pathname);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { response.writeHead(404).end(); return; }
    response.writeHead(200, { 'Content-Type': (TYPES[path.extname(file)] || 'application/octet-stream') + '; charset=utf-8' }).end(fs.readFileSync(file));
});
const LANG = `if (!localStorage.getItem('gamebox:lang')) localStorage.setItem('gamebox:lang', '"zh"');`;

(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const page = await openChrome({ bin: process.argv[2], scripts: [LANG], flags: ['--mute-audio', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
    const panel = 'http://127.0.0.1:' + server.address().port + '/docs/analytics/preview.html?sample';
    const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const type = (selector, value) => page.run(`(el => { el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('input', { bubbles: true })); })(document.querySelector(${JSON.stringify(selector)}))`);
    const labelled = (scope, text) => page.press({ find: `[...document.querySelectorAll('${scope} button')].find(b => b.textContent === '${text}')` });
    const text = selector => page.run(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? null`);
    const ASK = '.admin-ask[open]', EDITOR = `!!document.querySelector('.post-editor')`, LIST = `!document.querySelector('.post-editor') && !document.querySelector('.admin-list.is-loading') && !document.querySelector('.post-board').hidden`;
    const row = id => `[data-announcement-id="${id}"]`;
    const open = async id => { await page.press(row(id)); await page.until(EDITOR, 'the editor of ' + id); };
    const answer = async yes => { await page.until(`!!document.querySelector('${ASK}')`, 'the question'); await page.press(`${ASK} button:${yes ? 'last' : 'first'}-child`); await page.until(`!document.querySelector('${ASK}')`, 'the question to close'); };
    const inRow = async (title, state) => {
        await page.until(`${LIST} && [...document.querySelectorAll('.post-row')].some(r => r.querySelector('.post-title').textContent === ${JSON.stringify(title)} && r.querySelector('.post-state').textContent === '${state}')`, `${title}: ${state}`);
        return page.run(`[...document.querySelectorAll('.post-row')].find(r => r.querySelector('.post-title').textContent === ${JSON.stringify(title)}).dataset.announcementId`);
    };
    const start = async hash => {
        await page.navigate(panel + '&' + Math.random() + hash);
        // Notes the calls; \`fail\` names one that is refused.
        await page.until(`!!window.GameBoxAdminSamples`, 'the sample store');
        await page.run(`(() => { window.calls = []; window.fail = ''; for (const box of Object.values(GameBoxAdminSamples)) for (const [name, run] of Object.entries(box))
            box[name] = async (...args) => { calls.push([name, ...args]); if (fail === name) throw new Error('refused'); return run(...args); }; })()`);
    };
    const called = name => page.run(`calls.filter(call => call[0] === '${name}').length`);
    const fits = async what => { for (const width of [320, 390, 768, 1280]) { await size(width, 844); const over = await page.run('document.documentElement.scrollWidth - innerWidth'); assert.ok(over <= 0, `${what} is ${over}px too wide at ${width}`); } };
    try {
        // ---------- what the panel shares with the homepage (css/launcher.css) ----------
        // A game's icon is a tile in its colour with the drawing in the middle; a state is a pill.
        const tiles = view => page.run(`[...document.querySelectorAll('#view-${view} .game-icon')].filter(tile => tile.getClientRects().length).map(tile => {
            const box = tile.getBoundingClientRect(), art = tile.querySelector('svg').getBoundingClientRect(), look = getComputedStyle(tile), probe = document.createElement('i');
            probe.style.color = 'var(--game-color)'; tile.append(probe); const own = getComputedStyle(probe).color; probe.remove();
            return look.color === own && look.backgroundColor !== 'rgba(0, 0, 0, 0)' && Math.abs(box.left + box.right - art.left - art.right) <= 1 && Math.abs(box.top + box.bottom - art.top - art.bottom) <= 1;
        })`);
        for (const view of ['games', 'members', 'achievements']) {
            await start('#' + view); await page.until(`[...document.querySelectorAll('#view-${view} .game-icon')].some(tile => tile.getClientRects().length)`, 'the icons in ' + view);
            assert.ok((await tiles(view)).every(Boolean), 'an icon in ' + view + ' has lost its tile');
        }
        await start('#system'); await page.until(`document.querySelectorAll('#view-system .badge').length`, 'the states');
        assert.equal(await page.run(`[...document.querySelectorAll('#view-system .badge')].some(pill => getComputedStyle(pill).display === 'inline')`), false, 'a state has lost its pill');

        // ---------- announcements ----------
        await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });      // focus events, as in the window in front
        await size(1280, 900);
        await start('#announcements');
        await page.until(`${LIST} && document.querySelectorAll('.post-row').length === 5`, 'the list');
        assert.deepEqual(await page.run(`[...document.querySelectorAll('.post-row')].filter(r => r.querySelector('.news-mark')).map(r => r.dataset.announcementId)`), ['sleigh', 'records'], 'only important posts have the icon');
        assert.equal(await text('.post-row .is-draft'), '草稿');

        // Nothing changed: every way out is immediate, and nothing can be published again.
        for (const leave of [() => labelled('.post-actions', '取消'), () => page.press('.post-back'), () => page.run('history.back()')]) {
            await open('sleigh');
            assert.equal(await page.run(`document.querySelector('.post-actions .is-primary').disabled`), true, 'an unchanged post is not published again');
            await leave();
            await page.until(LIST, 'the list again');
            assert.equal(await page.run(`document.querySelectorAll('.admin-ask').length`), 0, 'nothing to lose, nothing to ask');
            assert.equal(await page.run('location.hash'), '#announcements');
        }
        // Something changed: every way out asks, and "keep" keeps the words.
        await open('sleigh');
        await type('[name="title-zh"]', '改過 <b>x</b>');
        for (const leave of [() => labelled('.post-actions', '取消'), () => page.press('.post-back'), () => page.run('history.back()'), () => page.press('#tab-members')]) {
            await leave(); await answer(false);
            assert.equal(await page.run(`document.querySelector('[name="title-zh"]').value`), '改過 <b>x</b>');
        }
        // The preview is the players' own list with this post in its place, the words as text, in the language being written.
        const seen = () => page.run(`[...document.querySelectorAll('.post-news .news-item')].map(box => box.querySelector('.news-title').firstChild.textContent + (box.querySelector('.news-mark') ? '*' : '') + (box.open ? ':' + box.querySelectorAll('a').length : ''))`);
        assert.deepEqual(await seen(), ['改過 <b>x</b>*:1', '舊紀錄將重新計算*', '《Sumbreak》體驗調整', '新增「紀錄與成就」'], 'drafts are not in it');
        assert.equal(await page.run(`document.querySelectorAll('.post-news .news-title b, .post-news a[href]').length`), 0);
        await page.run(`document.querySelector('[name="title-en"]').focus()`);
        assert.equal((await seen())[0], 'Sleigh Express is here*:1', 'it follows the language being written');
        await page.run(`(el => { el.value = 'darts'; el.dispatchEvent(new Event('change', { bubbles: true })); })(document.querySelector('.post-add'))`);
        await page.press('[name="important"]'); await type('[name="time"]', '2026-01-01T00:00');
        assert.equal((await seen()).at(-1), 'Sleigh Express is here:2', 'pages, the icon and the date show at once');
        // Another language redraws the panel, not the post.
        await page.press('#lang-toggle [data-lang="en"]');
        assert.equal(await text('.post-back'), 'Announcements');
        assert.equal(await page.run(`document.querySelector('[name="title-zh"]').value`), '改過 <b>x</b>');
        await fits('the editor in English');
        await page.press('#lang-toggle [data-lang="zh"]');
        await fits('the editor');
        await page.press('#tab-members'); await answer(true);
        await page.until(`!document.getElementById('view-members').hidden && !document.querySelector('.post-editor')`, 'the members');
        assert.equal(await page.run('location.hash'), '#members');
        assert.equal(await called('save'), 0);
        await page.press('#tab-announcements'); await page.until(LIST, 'the list');
        await fits('the list');

        // A new post: a half-written one is not saved; then draft, publish, change, withdraw, delete.
        await page.press('.post-new'); await page.until(EDITOR, 'an empty editor');
        await type('[name="title-zh"]', '新遊戲'); await page.press('.post-actions .is-primary');
        assert.match(await text('.post-head .admin-status'), /至少填好一種語言/);
        assert.equal(await page.run('document.activeElement.name'), 'body-zh', 'the missing field is where to write next');
        await type('[name="body-zh"]', '上線了。'); await type('[name="time"]', '2999-01-01T00:00'); await page.press('.post-actions .is-primary');
        assert.match(await text('.post-head .admin-status'), /不能晚於現在/);
        assert.equal(await called('save'), 0);
        await type('[name="time"]', '');
        await page.press('[name="important"]');
        const add = id => page.run(`(el => { el.value = '${id}'; el.dispatchEvent(new Event('change', { bubbles: true })); })(document.querySelector('.post-add'))`);
        for (const id of ['darts', 'recap', 'sleigh']) await add(id);
        await page.press('.post-chip[data-page="sleigh"]');
        await labelled('.post-actions', '儲存草稿');
        const id = await inRow('新遊戲', '草稿');
        assert.deepEqual(await page.run(`(([, , post]) => [post.published, post.important, post.games.join()])(calls.find(call => call[0] === 'save'))`), [false, true, 'recap,darts']);
        await open(id); await labelled('.post-actions', '發布公告'); await inRow('新遊戲', '已發布');
        await open(id); await type('[name="title-zh"]', '新遊戲上線');
        assert.match(await text('.post-head .admin-status'), /鈴鐺會再亮一次/);
        await labelled('.post-actions', '儲存並發布'); await inRow('新遊戲上線', '已發布');
        await open(id); await labelled('.post-form', '下架為草稿'); await answer(false);
        await labelled('.post-form', '下架為草稿'); await answer(true); await inRow('新遊戲上線', '草稿');
        await open(id); await labelled('.post-form', '刪除草稿'); await answer(true);
        await page.until(`${LIST} && !document.querySelector('${row(id)}')`, 'the draft to be gone');

        // Changed elsewhere, or no connection: it says so and the words stay.
        await open('records'); await type('[name="title-zh"]', '我的版本');
        await page.run(`GameBoxAdminSamples.announcements.save('records', { title: { zh: '別人的版本', en: '' }, body: { zh: 'x', en: '' }, games: [], important: false, published: true, publishedAt: null }, 1)`);
        await labelled('.post-actions', '儲存並發布');
        await page.until(`/別的地方改過/.test(document.querySelector('.post-head .admin-status').textContent)`, 'word that it was changed elsewhere');
        await page.run(`fail = 'save'`); await labelled('.post-actions', '儲存並發布');
        await page.until(`/沒有成功/.test(document.querySelector('.post-head .admin-status').textContent)`, 'word that it failed');
        assert.equal(await page.run(`document.querySelector('[name="title-zh"]').value + document.querySelector('.post-actions .is-primary').disabled`), '我的版本false');

        // Narrow: writing and the preview take turns, and a field that is missing is shown.
        await size(390, 844);
        const visible = selector => page.run(`!!document.querySelector('${selector}')?.getClientRects().length`);
        assert.deepEqual([await visible('.post-form'), await visible('.post-preview')], [true, false]);
        await page.press('.post-turns button:last-child');
        assert.deepEqual([await visible('.post-form'), await visible('.post-preview'), (await seen())[0]], [false, true, '《雪橇快遞》正式上線*']);
        await type('[name="body-zh"]', ''); await labelled('.post-actions', '儲存並發布');
        assert.deepEqual([await visible('.post-form'), await page.run('document.activeElement.name')], [true, 'body-zh']);

        // ---------- the inbox ----------
        const names = () => page.run(`[...document.querySelectorAll('.inbox-row')].map(r => r.dataset.feedbackId + (r.classList.contains('is-new') ? '*' : '') + (r.getAttribute('aria-current') ? '<' : ''))`);
        const note = id => page.press(`.inbox-row[data-feedback-id="${id}"]`), filter = n => page.press(`.inbox-top .admin-choices button:nth-child(${n})`);
        await size(1280, 900);
        await start('#feedback');
        await page.until(`document.querySelectorAll('.inbox-row').length === 3 && !document.getElementById('feedback-count').hidden`, 'what is waiting');
        assert.equal(await text('.inbox-top [aria-pressed="true"]'), '待處理3');
        await page.until(`calls.some(call => call[0] === 'markSeen') && document.getElementById('feedback-count').textContent === '1'`, 'the open note to count as seen');
        assert.deepEqual(await page.run(`calls.filter(call => call[0] === 'markSeen').map(call => call[1])`), ['n1'], 'a note that is only in the list has not been seen');
        assert.deepEqual(await names(), ['n1<', 'n2*', 'n3']);
        // A failed write keeps it new; opening it again tries again.
        await page.run(`fail = 'markSeen'`); await note('n2');
        await page.until(`/沒有成功/.test(document.querySelector('.inbox-foot .admin-status').textContent)`, 'word that it failed');
        assert.deepEqual([await names(), await text('#feedback-count')], [['n1', 'n2*<', 'n3'], '1']);
        await page.run(`fail = ''`); await note('n1'); await note('n2');
        await page.until(`document.getElementById('feedback-count').hidden && !document.querySelector('.inbox-new')`, 'nothing new');
        assert.equal(await called('setResolved'), 0, 'seeing a note does not handle it');

        // Handled: it stays in place until the list is made again, and can be taken back.
        await page.press('.inbox-done'); await page.until(`document.querySelector('.inbox-done').getAttribute('aria-pressed') === 'true'`, 'handled');
        assert.deepEqual([await names(), await text('.inbox-top [aria-pressed="true"]')], [['n1', 'n2<', 'n3'], '待處理2']);
        await filter(2); assert.deepEqual(await names(), ['n2<', 'n4']);
        await page.press('.inbox-done'); await page.until(`document.querySelector('.inbox-done').getAttribute('aria-pressed') === 'false'`, 'waiting again');
        await filter(3); assert.deepEqual((await names()).length, 4);

        // A reply being written survives another note, another filter and a refresh.
        const draft = () => page.run(`document.querySelector('.inbox-write textarea')?.value ?? null`);
        await note('n3'); assert.equal(await page.run(`document.querySelector('.inbox-write .is-primary').disabled`), true, 'nothing to send yet');
        await type('.inbox-write textarea', '寫到一半 <b>x</b>');
        await note('n4'); assert.equal(await draft(), null, 'an answered note shows its reply');
        assert.equal(await text('.inbox-says.is-mine'), '已經修好了，謝謝回報！');
        await filter(1); await note('n3'); assert.equal(await draft(), '寫到一半 <b>x</b>');
        // Answered elsewhere meanwhile: refused, and the words stay. After a refresh it goes through.
        await page.run(`GameBoxAdminSamples.feedback.reply('n3', '別人的回覆', 0)`);
        await page.press('.inbox-write .is-primary');
        await page.until(`/別的地方回覆過/.test(document.querySelector('.inbox-foot .admin-status').textContent)`, 'word that it was answered elsewhere');
        await page.run(`document.getElementById('refresh').click()`);
        await page.until(`document.querySelector('.inbox-says.is-mine')?.textContent === '別人的回覆' || document.querySelector('.inbox-write .is-primary')?.textContent === '更新回覆'`, 'the reply from elsewhere');
        assert.equal(await draft(), '寫到一半 <b>x</b>');
        await page.press('.inbox-write .is-primary');
        await page.until(`document.querySelector('.inbox-says.is-mine')?.textContent === '寫到一半 <b>x</b>' && !document.querySelector('.inbox-write')`, 'the reply to be sent');
        // Changing one's mind about changing it.
        await page.press('.inbox-edit'); await type('.inbox-write textarea', '別的'); await labelled('.inbox-write', '取消');
        assert.deepEqual([await draft(), await text('.inbox-says.is-mine')], [null, '寫到一半 <b>x</b>']);
        await fits('the inbox');

        // Narrow: the list first; an open note is one step, closed by its arrow and by Back.
        await size(390, 844);
        assert.deepEqual([await visible('.inbox-side'), await visible('.inbox-note')], [true, false]);
        for (const leave of [() => page.press('.inbox-back'), () => page.run('history.back()')]) {
            await note('n3'); assert.deepEqual([await visible('.inbox-side'), await visible('.inbox-note')], [false, true]);
            await fits('an open note'); await size(390, 844);
            await leave(); await page.until(`!!document.querySelector('.inbox-side').getClientRects().length && history.state === null`, 'the list again');
            assert.equal(await page.run('location.hash'), '#feedback');
        }
        await note('n3');
        await page.press('.inbox-head .is-danger'); await answer(false); assert.equal(await called('remove'), 0);
        await page.press('.inbox-head .is-danger'); await answer(true);
        await page.until(`!!document.querySelector('.inbox-side').getClientRects().length && !document.querySelector('[data-feedback-id="n3"]')`, 'the note to be gone');
        await note('n1'); await page.press('#tab-members');
        await page.until(`!document.getElementById('view-members').hidden && location.hash === '#members'`, 'another section from an open note');
        assert.deepEqual(page.errors, []);
        console.log('PASS: posts and feedback in the admin panel: every way out of an open post, the live preview, drafts to deletion, stale and failed saves, what is waiting and what counts as seen, replies that survive, narrow windows.');
    } finally { await page.close(); server.close(); }
})().catch(error => { console.error(error); process.exit(1); });
