/**
 * The launcher's Popular sort in the real home page, with local play counts standing in
 * for the Realtime Database (a local account stub; never loads Firebase).
 *
 *   node tools/analytics/popular-browser-check.js <chrome> [--screenshot]
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { accountStub } = require('../helpers/birthday-browser-fixtures.js');
const popularity = require('../../js/game-popularity.js');

const root = path.resolve(__dirname, '../..');
const args = process.argv.slice(2);
const chrome = args.find(arg => !arg.startsWith('--')) || 'google-chrome';
const screenshot = args.includes('--screenshot') ? path.join(os.tmpdir(), 'gamebox-popular-sort.png') : null;
const DAY_MS = 86_400_000;
const today = popularity.taipeiDay(Date.now());
const daysAgo = n => popularity.taipeiDay(Date.now() - n * DAY_MS);
const launcher = fs.readFileSync(path.join(root, 'js/launcher.js'), 'utf8');
const wipIds = [...launcher.matchAll(/id: '([a-z-]+)'[^}]*?wip: true/g)].map(match => match[1]);

async function run({ plays, status = 200, lang = 'en', shot = false }) {
    const reads = [];
    const server = http.createServer((request, response) => {
        const url = new URL(request.url, 'http://localhost');
        let body, type = 'text/javascript';
        if (url.pathname === '/rtdb/plays.json') {
            reads.push(url.searchParams);
            response.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
            response.end(status === 200 ? JSON.stringify(plays) : '{"error":"unavailable"}');
            return;
        }
        if (url.pathname === '/js/net/net.js') body = accountStub;
        else {
            const file = path.resolve(root, '.' + url.pathname);
            if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { response.writeHead(404); response.end(); return; }
            body = fs.readFileSync(file);
            if (file.endsWith('.html')) {
                type = 'text/html';
                const origin = 'http://127.0.0.1:' + server.address().port;
                body = body.toString().replace('<head>', '<head><script>'
                    + 'localStorage.setItem("gamebox:launcher-sort", "popular");'
                    + 'localStorage.setItem("gamebox:lang", JSON.stringify(' + JSON.stringify(lang) + '));'
                    + 'window.GAMEBOX_STATS_TARGET = { base: "' + origin + '/firestore/", projectId: "demo-gamebox", plays: { database: "' + origin + '/rtdb/" } };'
                    + '</script>');
            } else if (file.endsWith('.css')) type = 'text/css';
            else if (file.endsWith('.svg')) type = 'image/svg+xml';
        }
        response.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(body);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'gamebox-popular-browser-'));
    try {
        const flags = ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
            '--user-data-dir=' + profile, '--window-size=1100,1400', '--explicitly-allowed-ports=' + server.address().port,
            '--dump-dom', '--virtual-time-budget=4000'];
        if (screenshot && shot) flags.push('--screenshot=' + screenshot);
        flags.push('http://127.0.0.1:' + server.address().port + '/index.html?testAccount=popular&suppressAuto=1');
        const browser = spawn(chrome, flags, { windowsHide: true });
        let dom = '', diagnostics = '';
        browser.stdout.on('data', chunk => { dom += chunk; });
        browser.stderr.on('data', chunk => { diagnostics += chunk; });
        const timeout = setTimeout(() => browser.kill(), 40000);
        try { await new Promise((resolve, reject) => { browser.on('error', reject); browser.on('exit', resolve); }); }
        finally { clearTimeout(timeout); }
        assert.ok(dom.includes('games-grid'), diagnostics.slice(-2000));
        const cards = [...dom.matchAll(/<a [^>]*class="game-card"[^>]*data-game="([a-z-]+)"/g)].map(match => match[1]);
        const select = dom.match(/<select[^>]*id="game-sort"[\s\S]*?<\/select>/)[0];
        return { cards, select, reads };
    } finally {
        server.close();
        fs.rmSync(profile, { recursive: true, force: true });
    }
}

(async () => {
    assert.ok(wipIds.length >= 1, 'work-in-progress cards were not found in js/launcher.js');

    // Most played first, recent days weighing more; work in progress stays last.
    const plays = {
        [today]: { zip: 9, sudoku: 4, queens: 2 },
        [daysAgo(1)]: { sudoku: 6, queens: 2 },
        [daysAgo(10)]: { queens: 40 },
        [daysAgo(20)]: { hashi: 500 }, // outside the window, and not even asked for
    };
    for (const id of wipIds) plays[today][id.replace(/-/g, '_')] = 1000;
    const shown = await run({ plays, shot: true });
    assert.equal(shown.reads.length, 1, 'one read per page');
    assert.equal(shown.reads[0].get('orderBy'), '"$key"');
    assert.equal(shown.reads[0].get('startAt'), '"' + daysAgo(popularity.WINDOW_DAYS - 1) + '"');
    assert.equal(shown.reads[0].get('endAt'), '"' + today + '"');
    const scores = popularity.scores(plays, Date.now());
    assert.ok(scores.queens > scores.sudoku && scores.sudoku > scores.zip, 'fixture order');
    assert.deepEqual(shown.cards.slice(0, 3), ['queens', 'sudoku', 'zip']);
    assert.deepEqual(shown.cards.slice(-wipIds.length).sort(), [...wipIds].sort(), 'work in progress last, however popular');
    assert.ok(!shown.cards.slice(0, -wipIds.length).some(id => wipIds.includes(id)));
    assert.match(shown.select, /<option value="popular"[^>]*>Popular<\/option>/);
    assert.ok(!/class="games-section-title"/.test(shown.cards.join()), 'one unbroken list');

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
