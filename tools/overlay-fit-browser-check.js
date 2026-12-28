/* Every arcade game's start panel fits its stage on phones held either way and on a
 * short laptop window, in both languages: the whole card inside the stage and its button
 * reachable with a tap. A landscape phone makes a wide but short stage that width-based
 * CSS never sees; the shell fits the panel (fitOverlay in js/arcade.js), and this keeps
 * any game from slipping out of it.
 *   node tools/overlay-fit-browser-check.js [/path/to/chrome]
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const fixtures = require('./helpers/birthday-browser-fixtures.js');

const games = fs.readdirSync(path.join(__dirname, '..', 'games'))
    .filter(f => f.endsWith('.html') && fs.readFileSync(path.join(__dirname, '..', 'games', f), 'utf8').includes('id="overlay-btn"'))
    .map(f => f.replace(/\.html$/, ''));

// Games whose whole layout is built for portrait phones, so a landscape phone is not
// one of their layouts at all (the board itself would be squeezed away).
const portraitOnly = { darts: 'its board is laid out for portrait phones (docs/DEV.md, Darts: Gameplay viewport)' };

fixtures.fixedClock = '';
fixtures.runner = `<!doctype html><meta charset="utf-8"><pre id="result">RUNNING</pre><script>
const games = ${JSON.stringify(games)}, portraitOnly = ${JSON.stringify(Object.keys(portraitOnly))};
const sizes = [[844, 390], [667, 375], [390, 844], [360, 640], [1280, 600]];
const landscapePhone = (w, h) => w > h && h < 500;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const frames = n => new Promise(resolve => { const step = () => (n-- > 0 ? requestAnimationFrame(step) : resolve()); step(); });
const check = (ok, message) => { if (!ok) throw Error(message); };
async function until(test, label) { for (let i = 0; i < 500; i++) { if (test()) return; await sleep(10); } throw Error('Timed out: ' + label); }
(async () => {
    let shown = 0;
    const lobbies = new Set();
    for (const game of games) for (const lang of ['en', 'zh']) {
        localStorage.setItem('gamebox:lang', JSON.stringify(lang));
        const f = document.createElement('iframe');
        f.style.width = sizes[0][0] + 'px'; f.style.height = sizes[0][1] + 'px'; f.src = '/games/' + game + '.html';
        document.body.append(f);
        const d = () => f.contentDocument, ov = () => d() && d().getElementById('overlay'), btn = () => d() && d().getElementById('overlay-btn');
        await until(() => ov() && btn() && btn().textContent.trim() && d().readyState === 'complete'
            && !d().querySelector('html.nm-loading'), game + ': start panel');   // Night Market Dash offers no start until its 3D art is in
        // A game that opens on a lobby: show its panel as the shell left it, if hidden.
        for (let i = 0; i < 100 && ov().hidden; i++) await sleep(10);
        if (ov().hidden || d().querySelector('dialog[open]')) { lobbies.add(game); ov().hidden = false; }
        for (const [w, h] of sizes) {
            if (portraitOnly.includes(game) && landscapePhone(w, h)) continue;
            f.style.width = w + 'px'; f.style.height = h + 'px';
            await frames(4);
            const label = game + ' (' + lang + ', ' + w + '×' + h + ')';
            const o = ov().getBoundingClientRect(), c = ov().querySelector('.overlay-card').getBoundingClientRect();
            const card = ov().querySelector('.overlay-card');
            check(c.top >= o.top - 1 && c.bottom <= o.bottom + 1 && c.left >= o.left - 1 && c.right <= o.right + 1, label + ': the panel fits its stage (card '
                + Math.round(c.width) + '×' + Math.round(c.height) + ' in ' + Math.round(o.width) + '×' + Math.round(o.height) + (ov().classList.contains('overlay-compact') ? ', compact' : '') + (card.style.zoom ? ', zoom ' + card.style.zoom : '') + ')');
            shown++;
            if (lobbies.has(game)) continue;   // the lobby itself sits on top
            btn().scrollIntoView({ block: 'center', inline: 'center' });
            await frames(1);
            const b = btn().getBoundingClientRect(), hit = d().elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
            const name = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\\s+/).join('.') : '');
            const chain = el => { const out = []; for (let e = el, i = 0; e && i < 4; e = e.parentElement, i++) out.push(name(e)); return out.join(' < '); };
            check(hit && btn().contains(hit), label + ': its button can be tapped (' + (hit ? chain(hit) : 'nothing') + ' is on top)');
        }
        f.remove();
    }
    document.getElementById('result').textContent = 'PASS: start panels fit their stage and their button can be tapped (' + games.join(', ') + '; ' + shown + ' layouts'
        + (lobbies.size ? '; shown by hand behind the lobby: ' + [...lobbies].join(', ') : '') + ')';
})().catch(error => { document.getElementById('result').textContent = 'FAIL: ' + error.message; });
</script>`;
require('./birthday-browser-check.js');
