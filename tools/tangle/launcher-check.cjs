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
        source: "window.ArcadeAuth = { ok: true, currentUser: () => null, authState: () => 'ready', onAuth: fn => queueMicrotask(() => fn(null)) }",
    });
    noErrors('launcher');
    const card = 'a[href="./games/tangle.html"]';
    await evaluate("localStorage.removeItem('gamebox:backstage')");
    await open('/index.html');
    await waitFor('document.querySelector(' + JSON.stringify(card) + ')', 'Tangle card');
    await clickEl(card);
    await waitFor('!!document.querySelector(".wip-gate .stay")', 'standard WIP gate');
    assert.equal(await evaluate('location.pathname'), '/index.html');
    assert.equal(await evaluate('!!document.querySelector(".wip-gate.unlocked")'), false);

    try {
        await clickEl('.wip-gate .stay');
        await waitFor('!history.state?.gameboxOverlay', 'locked dialog history cleanup');
        await open('/index.html?backstage');
        await waitFor('document.querySelector(' + JSON.stringify(card) + ')', 'backstage launcher');
        assert.equal(await evaluate("localStorage.getItem('gamebox:backstage')"), '1', 'Backstage link unlocks the launcher');
        await clickEl(card);
        await waitFor('!!document.querySelector(".wip-gate.unlocked")', 'backstage confirmation');
    } catch (error) {
        const state = await evaluate(`({
            path: location.pathname + location.search,
            backstage: localStorage.getItem('gamebox:backstage'),
            overlayHistory: !!history.state?.gameboxOverlay,
            dialog: document.querySelector('.wip-gate')?.className,
            accessStatus: document.querySelector('[data-access-check] [role="status"]')?.textContent,
        })`);
        throw new Error(error.message + ' | Launcher state: ' + JSON.stringify(state), { cause: error });
    }

    await clickEl('.wip-gate .go');
    await waitFor('!!window.TanglePrototype', 'Tangle WIP launch');
    assert.equal(await evaluate('TanglePrototype.diagnostics().mode'), 'sliding');
    await clickEl('a.back-link');
    await waitFor('document.querySelector(\'a[href="./games/sumbreak.html"]\')', 'return');
    noErrors('Tangle WIP gate');
}

const mod = new Module(file, module);
mod.filename = file;
mod.paths = Module._nodeModulePaths(path.dirname(file));
mod._compile(source.replace(hook, () => 'await (' + checkLauncher.toString() + ')();'), file);
