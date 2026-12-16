// node tools/night-market-browser-check.js /usr/bin/google-chrome
// Use the same local Chrome harness as the other Canvas games. All simulation
// runs synchronously in the iframe, before the next animation frame can fire.
'use strict';
const fixtures = require('./helpers/birthday-browser-fixtures.js');
fixtures.transformSource = (file, body) => file.endsWith('night-market.js')
    ? body.toString().replace('(Date.now() % 100000)', '42') : body;
fixtures.runner = `<!doctype html><meta charset="utf-8"><pre id="result">RUNNING</pre>
<iframe width="360" height="740" src="/prototypes/night-market.html"></iframe>
<script>
onload = () => {
    const result = document.getElementById('result');
    try {
        const w = frames[0], doc = w.document, find = sel => doc.querySelector(sel);
        const D = w.NightMarketDebug, { G, shell, act, CONFIG } = D;
        const check = (ok, message) => { if (!ok) throw Error(message); };
        const advance = n => {
            for (let i = 0; i < n && shell.state === 'playing'; i++) D.update(1 / 60);
            D.render();
        };
        w.ArcadeCommon.audio.setMuted(true);
        w.ArcadeCommon.i18n.setLocale('zh');
        check(find('#stage').width <= 600 && find('#stage').height <= 900, 'Pixel budget');
        find('#overlay-btn').click();
        const setup = (build = []) => {
            D.resetRun();
            Object.assign(G, { obstacles: [], snacks: [], nextRowZ: Infinity, firstOfGroup: true, rowsLeft: 9, build });
        };
        setup(['air']);
        act('up'); advance(16); act('up'); advance(16);
        check(G.y > CONFIG.jumpPeak && G.doubleUsed, 'Extra jump');
        const vy = G.vy;
        act('up'); check(G.vy === vy, 'Third jump in air');
        act('down'); advance(20);
        check(!G.doubleUsed && G.slideT >= 0, 'Fast fall and landing');

        setup(['guard']);
        G.obstacles.push({ kind:'cart', lane:0, z:3.3, len:1.6 });
        act('right'); advance(23);
        check(G.progress === 1 && G.shield && G.lateDodges === 1, 'Late dodge charge');
        G.obstacles.push({ kind:'cart', lane:1, z:G.dist + 1, len:1.6 });
        advance(15);
        check(!G.shield && !G.caught && !G.chase, 'One hit absorbed');

        setup(['scoop','rush']);
        for (let i = 0; i < 5; i++) G.snacks.push({ lane:1, kind:'tea', y:.75, z:3 + i, gold:true });
        act('down'); advance(24);
        check(G.snacksEaten === 5 && G.dash > 0 && !G.charge && G.vouchers === 250, 'Skill combination');

        // Traverse an actual convoy. Taking the ramp and jumping at the
        // edge must work at full speed without invulnerability.
        setup();
        Object.assign(G, { zone:1, t:100, zoneStart:100, speed:29, nextRowZ:12 });
        advance(1);
        const [first, second] = G.obstacles;
        check(first.ramp && second.kind === 'roof', 'Convoy generated');
        G.px = G.lane = first.lane;
        advance(Math.floor((first.z + first.len - G.dist) / 29 * 60) - 7);
        check(G.y === CONFIG.roofH && !G.stumbles && G.progress === 5, 'Ramp and roof snacks');
        act('up'); advance(41);
        check(G.y === CONFIG.roofH && !G.stumbles, 'Jump across gap');

        setup();
        Object.assign(G, { zone:2, t:100, zoneStart:100, speed:29, nextRowZ:16 });
        advance(1);
        const gates = G.obstacles.filter(o => o.festival);
        check(gates.length === 4, 'Four festival gates');
        G.px = G.lane = gates[0].lane;
        for (const gate of gates) {
            advance(Math.floor((gate.z - G.dist) / 29 * 60) - 15);
            act(gate.kind === 'sign' ? 'down' : 'up');
            advance(22);
        }
        check(!G.stumbles && G.progress === 4, 'Alternating jump and slide');

        setup();
        Object.assign(G, { zone:5, t:100, zoneStart:100, speed:29, nextRowZ:16 });
        advance(1);
        const weave = G.obstacles.filter(o => o.festival);
        check(weave.length === 4 && weave[0].lane === -weave[3].lane, 'Later festival switches sides');
        check(G.obstacles.every(o => o.lane !== 0), 'Centre remains clear during the sequence');

        // Run through two complete cycles with collisions disabled only for
        // the pacing test. Each checkpoint must be surrounded by clear road.
        D.resetRun();
        for (let i = 1; i <= 6; i++) {
            const start = G.t;
            for (let frame = 0; frame < 4500 && shell.isPlaying(); frame++) { G.graceT = 1; D.update(1 / 60); }
            D.render();
            check(shell.state === 'paused' && G.choices && G.zone === i, 'Checkpoint ' + i);
            check(G.t - start > 35 && G.t - start < 65, 'District duration');
            check(G.obstacles.every(o => o.z - G.dist > 25), 'Clear restart stretch');
            check(G.choices.includes('exit') === (i % 3 === 0), 'Exit cadence');
            check(G.choices.every(key => !G.build.includes(key)), 'No duplicate offers');
            w.dispatchEvent(new w.KeyboardEvent('keydown', { key:'p', code:'KeyP' }));
            check(shell.state === 'paused', 'Shortcut bypassed choice');
            const choices = G.choices.join();
            w.ArcadeCommon.i18n.setLocale(i % 2 ? 'zh' : 'en');
            check(G.choices.join() === choices && doc.documentElement.scrollWidth <= w.innerWidth, 'Locale switch');
            const points = G.points, vouchers = G.vouchers;
            find(i === 6 ? '.exit' : i === 3 ? '.keep' : '.choice').click();
            if (i === 6) check(shell.state === 'over' && G.points === points + vouchers, 'Full cash out');
            else check(shell.state === 'playing' && G.build.length === Math.min(i, 2), 'Resume with skills');
        }
        find('#overlay-btn').click();
        check(!G.vouchers && !G.zone && !G.build.length && !G.choices, 'Restart resets run');
        G.vouchers = 300;
        G.obstacles = [{ kind:'cart', lane:0, z:.5, len:1.6 }];
        advance(1);
        const atCrash = G.points;
        advance(60);
        check(shell.state === 'over' && G.points === atCrash + 150, 'Half cash out after crash');
        result.textContent = 'PASS: Night Market skills, roof jumps, festival, six checkpoints, locales, restart and both endings';
    } catch (error) { result.textContent = 'FAIL: ' + error.stack; }
};
</script>`;
require('./birthday-browser-check.js');
