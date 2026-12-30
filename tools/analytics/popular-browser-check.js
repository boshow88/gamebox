/**
 * The launcher's Popular sort in the real home page, with local play counts standing in
 * for the Realtime Database (a local account stub; never loads Firebase).
 *
 *   node tools/analytics/popular-browser-check.js <chrome> [--screenshot]
 */
'use strict';
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { accountStub } = require('../helpers/birthday-browser-fixtures.js');
const popularity = require('../../js/game-popularity.js');

const { dumpPage } = require('../helpers/chrome.js');
const { serveSite } = require('../helpers/site-server.js');
const args = process.argv.slice(2);
const chrome = args.find(arg => !arg.startsWith('--')) || 'google-chrome';
const screenshot = args.includes('--screenshot') ? path.join(os.tmpdir(), 'gamebox-popular-sort.png') : null;
const DAY_MS = 86_400_000;
const today = popularity.dayKey(Date.now());
const daysAgo = n => popularity.dayKey(Date.now() - n * DAY_MS);
const wipIds = require('../../js/game-catalog.js').GAMES.filter(game => game.wip).map(game => game.card || game.id);

async function run({ plays, status = 200, lang = 'en', shot = false }) {
    const reads = [];
    const site = await serveSite({
        answer(url) {
            if (url.pathname === '/js/net/net.js') return { body: accountStub };
            if (url.pathname !== '/rtdb/plays.json') return undefined;
            reads.push(url.searchParams);
            return { status, body: status === 200 ? JSON.stringify(plays) : '{"error":"unavailable"}', type: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' } };
        },
        edit: (file, body) => !file.endsWith('.html') ? body : body.replace('<head>', '<head><script>'
            + 'localStorage.setItem("gamebox:launcher-sort", "popular");'
            + 'localStorage.setItem("gamebox:lang", JSON.stringify(' + JSON.stringify(lang) + '));'
            + 'window.GAMEBOX_STATS_TARGET = { base: "' + site.base + '/firestore/", projectId: "demo-gamebox", plays: { database: "' + site.base + '/rtdb/" } };'
            + '</script>'),
    });
    try {
        const flags = ['--window-size=1100,1400', '--explicitly-allowed-ports=' + site.port];
        if (screenshot && shot) flags.push('--screenshot=' + screenshot);
        const dom = await dumpPage({ bin: chrome, flags, url: site.base + '/index.html?testAccount=popular&suppressAuto=1', budget: 4000 });
        assert.ok(dom.includes('games-grid'), 'the home page shows its games');
        const cards = [...dom.matchAll(/<a [^>]*class="game-card"[^>]*data-game="([a-z-]+)"/g)].map(match => match[1]);
        const select = dom.match(/<select[^>]*id="game-sort"[\s\S]*?<\/select>/)[0];
        const headings = [...dom.matchAll(/<h2 class="games-section-title">([^<]*)/g)].map(match => match[1]);
        return { cards, select, reads, headings };
    } finally {
        await site.close();
    }
}

(async () => {
    assert.ok(wipIds.length >= 1, 'no game in js/game-catalog.js is in progress any more: this check needs one');

    // Most played first, recent days weighing more; work in progress stays last.
    const plays = {
        [today]: { zip: 9, sudoku: 4, queens: 2 },
        [daysAgo(1)]: { sudoku: 6, queens: 2 },
        [daysAgo(10)]: { queens: 40 },
        [daysAgo(20)]: { hashi: 500 }, // outside the window
    };
    for (const id of wipIds) plays[today][id.replace(/-/g, '_')] = 1000;
    const shown = await run({ plays, shot: true });
    assert.equal(shown.reads.length, 1, 'one read per page');
    assert.equal(shown.reads[0].get('orderBy'), '"$key"');
    assert.equal(shown.reads[0].get('limitToLast'), String(popularity.WINDOW_DAYS));
    const scores = popularity.scores(plays, Date.now());
    assert.ok(scores.queens > scores.sudoku && scores.sudoku > scores.zip, 'fixture order');
    assert.deepEqual(shown.cards.slice(0, 3), ['queens', 'sudoku', 'zip']);
    assert.deepEqual(shown.cards.slice(-wipIds.length).sort(), [...wipIds].sort(), 'work in progress last, however popular');
    assert.ok(!shown.cards.slice(0, -wipIds.length).some(id => wipIds.includes(id)));
    assert.match(shown.select, /<option value="popular"[^>]*>Popular<\/option>/);
    assert.deepEqual(shown.headings, ['Popular'], 'one unbroken list, under its own heading');

    // Chinese label.
    const zh = await run({ plays, lang: 'zh' });
    assert.match(zh.select, /<option value="popular"[^>]*>熱門<\/option>/);

    // Counts that cannot be read: every game still shows, in the default order, wip last.
    const down = await run({ plays, status: 503 });
    assert.equal(down.cards.length, shown.cards.length);
    assert.deepEqual([...down.cards].sort(), [...shown.cards].sort());
    assert.deepEqual(down.cards.slice(-wipIds.length).sort(), [...wipIds].sort());

    console.log('PASS: Popular sort on the real home page: most played first, one read of the two-week window, '
        + 'work in progress last, English and Chinese labels, default order when the counts cannot be read.'
        + (screenshot ? ' ' + screenshot : ''));
})().catch(error => { console.error(error); process.exit(1); });
