// Reuse the existing local browser harness and offline account fixtures.
// node tools/tangle/launcher-check.cjs
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const assert = require('node:assert/strict');

const file = path.resolve(__dirname, '../sumbreak/browser-check.js');
const source = fs.readFileSync(file, 'utf8');
const hook = "noErrors('launcher');";
assert.equal(source.split(hook).length, 2, 'Launcher test hook must occur exactly once');

// The harness evaluates this function inside its browser session.
async function checkLauncher() {
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `if (location.pathname === '/index.html') {
            const role = new URLSearchParams(location.search).get('testRole');
            const user = role && { uid: role, name: role, email: role + '@example.test', anon: false };
            window.ArcadeAuth = window.ArcadeNet = {
                ok: true, currentUser: () => user, authState: () => 'ready',
                onAuth: fn => { queueMicrotask(() => fn(user)); return () => {}; },
                isAdmin: () => Promise.resolve(role === 'admin'),
                isVip: () => Promise.resolve(role === 'vip'),
            };
        }`,
    });
    noErrors('launcher');
    const card = 'a.game-card[href="./games/tangle.html"]', play = async () => { await clickEl(card); await follow('.game-preview .game-play'); };
    // A navigation destroys the previous JS context. Wait for the new page
    // before evaluating selectors, as in the parent harness's launcher check.
    async function follow(selector) {
        const loaded = cdp.once('Page.loadEventFired');
        await clickEl(selector);
        await loaded;
    }
    await evaluate("localStorage.setItem('gamebox:backstage', '1')");
    for (const url of ['/index.html?backstage', '/index.html?testRole=member']) {
        await open(url);
        await waitFor('document.querySelector(' + JSON.stringify(card) + ')', 'Tangle card');
        assert.equal(await evaluate('document.querySelector(".game-card[data-wip][data-game=tangle]") === null'), true);
        for (const id of ['trash-toss', 'memory']) {
            await clickEl('.game-card[data-game="' + id + '"]');
            await clickEl('.game-preview .game-play');
            await waitFor('!!document.querySelector(".wip-gate .stay")', 'standard WIP gate');
            assert.equal(await evaluate('location.pathname'), '/index.html');
            await clickEl('.wip-gate .stay');
            await waitFor('!history.state?.gameboxOverlay', 'locked dialog history cleanup');
        }
        await play();
        await waitFor('!!window.TanglePrototype', 'public Tangle launch');
        assert.equal(await evaluate('document.querySelector(".prototype, #hand-mode")'), null);
        await follow('a.back-link');
        await waitFor('document.querySelector(' + JSON.stringify(card) + ')', 'Tangle return');
    }
    for (const role of ['vip', 'admin']) {
        await open('/index.html?testRole=' + role);
        await waitFor('document.querySelector(' + JSON.stringify(card) + ')', 'Tangle card');
        assert.equal(await evaluate('document.getElementById("drawer-analytics-admin").hidden'), role !== 'admin');
        await play();
        await waitFor('!!window.TanglePrototype', 'Tangle launch for ' + role);
        assert.equal(await evaluate('TanglePrototype.diagnostics().mode'), 'sliding');
        await follow('a.back-link');
        await waitFor('document.querySelector(\'a[href="./games/sumbreak.html"]\')', 'return');
    }
    noErrors('public Tangle and remaining WIP gates');
}

const mod = new Module(file, module);
mod.filename = file;
mod.paths = Module._nodeModulePaths(path.dirname(file));
mod._compile(source.replace(hook, () => 'await (' + checkLauncher.toString() + ')();'), file);
