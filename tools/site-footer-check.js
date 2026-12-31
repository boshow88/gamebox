/* The line at the foot of every game page (js/site-footer.js) in real headless Chrome, on a phone:
   it is there, last and inside the page; the other language leaves no word of the first behind;
   a swipe on the play field of the two games that fill the screen does not move the page; the
   feedback box opens with the game chosen, keeps the text when sending fails, and sends. Offline.
     node tools/site-footer-check.js [/path/to/chrome] */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { openChrome } = require('./helpers/chrome.js');
const { serveSite } = require('./helpers/site-server.js');

const root = path.resolve(__dirname, '..');
const games = fs.readdirSync(path.join(root, 'games')).filter(f => /js\/(arcade|puzzle)\.js/.test(fs.readFileSync(path.join(root, 'games', f), 'utf8'))).map(f => f.slice(0, -5));
// No connection, until the page is told to have one that notes what was sent.
const NET = `window.sent = []; window.ArcadeNet = { ok: false }; window.connect = () => { window.ArcadeNet = { ok: true, currentUser: () => ({ uid: 'a' }), feedback: async note => { sent.push(note); } }; };
window.dispatchEvent(new CustomEvent('arcade-net-ready'));`;
// Chinese that can be seen in an English page. A player's own name stays as it was typed.
const LEFT = `(() => { const found = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) { const text = walk.currentNode.textContent.trim(), box = walk.currentNode.parentElement;
        if (/[\\u3400-\\u9fff]/.test(text) && box.id !== 'footer-lang' && !box.closest('script, style, select, dialog:not([open])') && box.getClientRects().length) found.push(text); }
    return found; })()`;

(async () => {
    const site = await serveSite({ answer: url => url.pathname === '/js/net/net.js' ? { body: NET } : undefined });
    const page = await openChrome({ bin: process.argv[2], scripts: [`if (!localStorage.getItem('gamebox:lang')) localStorage.setItem('gamebox:lang', '"zh"');`],
        flags: ['--mute-audio', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
    const open = async id => {
        await page.navigate(`${site.base}/games/${id}.html`);
        await page.until(`!!document.querySelector('.site-footer') && !document.documentElement.classList.contains('i18n-pending')`, id + ' has the line');
        await page.run(`document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close())`);       // a room that starts open
    };
    try {
        await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 664, deviceScaleFactor: 1, mobile: true });
        await page.send('Emulation.setTouchEmulationEnabled', { enabled: true });
        const wrong = [];
        for (const id of games) {
            await page.run(`localStorage.setItem('gamebox:lang', '"zh"')`).catch(() => {});
            await open(id);
            const [below, sideways, label] = await page.run(`(() => { const line = document.querySelector('.site-footer').getBoundingClientRect();
                return [[...document.querySelectorAll('.game-topbar, .hud, .stage-wrap, .playground, .toolbar, .game-footer')].every(e => !e.getClientRects().length || e.closest('dialog') || e.getBoundingClientRect().bottom <= line.top + 1),
                    document.documentElement.scrollWidth > innerWidth, document.getElementById('footer-feedback').textContent]; })()`);
            if (!below || sideways || label !== '意見箱') wrong.push(`${id}: ${below ? '' : 'something is below the line; '}${sideways ? 'sticks out; ' : ''}${label}`);
            await page.press('#footer-lang');
            await page.until(`document.documentElement.lang === 'en' && localStorage.getItem('gamebox:lang') === '"en"'`, id + ' in English');
            const left = await page.run(LEFT);
            if (left.length) wrong.push(`${id} still says ${left.join(' / ')}`);
            await page.press('#footer-lang'); await page.until(`document.getElementById('footer-lang').textContent === 'English'`, id + ' in Chinese again');
        }
        assert.deepEqual(wrong, []);

        // The page can be scrolled to the line, but not by throwing a dart or swiping the cat.
        for (const [id, field] of [['darts', '.stage-pad'], ['darts', '.darts-mode-panel'], ['night-market', '#stage']]) {
            await open(id);
            if (id === 'darts') { await page.press('#lobby-start-btn'); await page.until(`document.getElementById('overlay').hidden`, 'practice'); }
            await page.run('scrollTo(0, 0)');
            const [x, y, room] = await page.run(`(() => { const r = document.querySelector('${field}').getBoundingClientRect(); return [r.left + r.width / 2, Math.min(r.bottom, innerHeight) - 30, document.documentElement.scrollHeight - innerHeight]; })()`);
            assert(room > 0, id + ' reaches further than the screen');
            assert.equal(await page.run(`getComputedStyle(document.querySelector('${field}')).touchAction`), 'none', `${field} of ${id} takes the swipe itself`);
            const touch = (type, at) => page.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [{ x, y: at }] });
            if (id === 'night-market') continue;      // its start screen lies over the field, and swiping that starts a run
            await touch('touchStart', y); for (let i = 1; i <= 8; i++) await touch('touchMove', y - i * 12); await touch('touchEnd');
            await page.run('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))', true);
            assert.equal(await page.run('scrollY'), 0, `a swipe on ${field} moved the page of ${id}`);
        }

        // The feedback box, on a page that has no connection of its own. The game's keys sleep behind it.
        const window_ = `document.querySelector('.feedback-window[open]')`, shut = `!${window_}`;
        await open('sumbreak'); await page.tap('#footer-feedback'); await page.until(window_ + ' !== null', 'the feedback box');
        assert.deepEqual(await page.run(`[...document.querySelectorAll('.feedback-select')].map(select => select.value)`), ['', 'fuse'], 'this game is chosen, by the id the inbox knows');
        await page.run(`window.reached = 0; addEventListener('keydown', () => reached++); document.querySelector('.feedback-input').focus()`);
        for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'r', code: 'KeyR', windowsVirtualKeyCode: 82, ...(type === 'keyDown' ? { text: 'r' } : {}) });
        assert.deepEqual(await page.run(`[document.querySelector('.feedback-input').value, reached]`), ['r', 0]);
        await page.run(`${window_}.click()`); assert.equal(await page.run(shut), false, 'a press beside it keeps what was written');
        await page.tap('.feedback-window .btn-primary'); await page.until(`document.querySelector('.feedback-error').textContent.startsWith('送出失敗')`, 'says that it was not sent');
        assert.equal(await page.run(`document.querySelector('.feedback-input').value`), 'r', 'the text is still there');
        await page.tap('.feedback-window .btn:not(.btn-primary)'); await page.until(shut, 'Cancel closes it');
        await page.run('connect()'); await page.tap('#footer-feedback'); await page.until(window_ + ' !== null', 'open again');
        await page.run(`document.querySelector('.feedback-window[open] .feedback-input').value = ' 很好玩 '`);
        await page.tap('.feedback-window[open] .btn-primary'); await page.until(shut, 'sent');
        assert.deepEqual(await page.run('sent'), [{ text: '很好玩', lang: 'zh', kind: null, game: 'fuse' }]);

        // A run pauses behind it.
        await open('colour-ladder'); await page.tap('#overlay-btn'); await page.until(`document.getElementById('overlay').hidden`, 'a run');
        await page.tap('#footer-feedback'); await page.until(window_ + ' !== null', 'the box over the run');
        assert.equal(await page.run(`document.getElementById('overlay').hidden`), false, 'the run is paused');
        console.log(`PASS: the line at the foot of ${games.length} games, both languages, no scrolling while playing, and the feedback box`);
    } finally { await page.close(); await site.close(); }
})().catch(error => { console.error(error); process.exit(1); });
