'use strict';
// Drive a page the way a player does, so that a slow machine changes how long a check takes
// and nothing else:
//   until(expr | function, what, { timeout, state })   wait for something, never for a time
//   press(selector | {find})   click once the control is there and enabled
//   tap(selector)              a real touch, once the control stands still with nothing on top;
//                              a touch that would land on anything else never reaches the page
// Waiting on the server's data and then pressing is not enough: the page may still be busy
// and drop the press, and no later wait brings it back.
//
// What a wait was stuck on is in its error: the page's address, its open dialog, its errors
// and `state`, an expression of the check's own. "Timed out" alone says nothing.
const SLOW = Number(process.env.GAMEBOX_SLOW) || 1;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const PAGE = `(() => { const s = e => e && (e.id ? '#' + e.id : e.className || e.tagName);
    return { at: location.pathname + location.search, loaded: document.readyState, hidden: document.hidden,
        dialog: s(document.querySelector('dialog[open]')) || undefined, focus: s(document.activeElement),
        busy: [...document.querySelectorAll('button:disabled')].filter(e => e.getClientRects().length).map(s).slice(0, 12) }; })()`;

/** Wait until check() is truthy and return it. describe() adds what it was stuck on. */
async function until(check, what, { timeout = 30000, every = 25, describe } = {}) {
    let last, thrown;
    timeout *= SLOW;
    for (const end = Date.now() + timeout; ;) {
        try { last = await check(); thrown = null; if (last) return last; } catch (error) { thrown = error; }
        if (Date.now() >= end) break;
        await pause(every);
    }
    let stuck = '';
    if (describe) try { stuck = '\n  ' + JSON.stringify(await describe()); } catch (error) { stuck = '\n  the page did not answer: ' + error.message; }
    throw Error(`Still waiting after ${timeout / 1000} s: ${what}; last answer ${thrown ? thrown.message : JSON.stringify(last)}${stuck}`);
}

/** Write down how long something took. Never a reason to fail: the machine decides, not the game. */
function measured(what, ms, usual) {
    console.log(`MEASURED ${what}: ${Math.round(ms)} ms` + (ms > usual ? ` — more than the usual ${Math.round(usual)}` : ''));
}

module.exports = function pageActions({ evaluate, send, errors = [] }) {
    const element = target => (typeof target === 'string' ? `document.querySelector(${JSON.stringify(target)})` : target.find);
    const name = target => (typeof target === 'string' ? target : target.name || target.find);
    const wait = (expression, what, { state, ...options } = {}) => until(
        typeof expression === 'function' ? expression : () => evaluate(expression), what || expression, {
            describe: async () => ({ page: await evaluate(PAGE), ...(state ? { state: await evaluate(state) } : {}), ...(errors.length ? { errors: errors.slice(-3) } : {}) }), ...options });
    const usable = (target, options) => wait(`(() => { const e = ${element(target)}; return !!e && !e.matches(':disabled') && !e.closest('[hidden], [inert]'); })()`, name(target) + ' can be used', options);
    async function press(target, options) {
        await usable(target, options);
        await evaluate(`${element(target)}.click()`);
    }
    async function tap(target, options) {
        await usable(target, options);
        let beside = '';
        // Right after a swipe Chrome spends the first tap on stopping the scroll and sends no
        // click; a player taps again, and so does this.
        for (let tries = 0; tries < 3; tries++) {
            const at = await evaluate(`(async () => {
                const find = () => ${element(target)}, el = find();
                if (!el) return 'gone';
                if (!el.closest('dialog')) el.scrollIntoView({ block: 'center', behavior: 'instant' });
                let r = el.getBoundingClientRect();
                for (let still = 0, i = 0; still < 3 && i < 60; i++) {
                    await new Promise(requestAnimationFrame);
                    const now = el.getBoundingClientRect();
                    still = now.top === r.top && now.left === r.left ? still + 1 : 0; r = now;
                }
                // The page may still move before the finger is down (Trash Toss scrolls smoothly as
                // it starts). What then lies under the finger must not be pressed instead.
                window.__tap?.end();
                const tap = window.__tap = { clicked: false, beside: '', end() { for (const type of TYPES) removeEventListener(type, guard, { capture: true }); } };
                const TYPES = ['pointerdown', 'touchstart', 'pointerup', 'touchend', 'click'];
                const guard = e => {
                    if (!tap.beside && find()?.contains(e.target)) { if (e.type === 'click') tap.clicked = true; return; }
                    tap.beside ||= e.target.id || e.target.className || e.target.tagName || 'the page';
                    e.stopImmediatePropagation();
                    if (e.cancelable) e.preventDefault();
                };
                for (const type of TYPES) addEventListener(type, guard, { capture: true, passive: false });
                const x = r.left + r.width / 2, y = r.top + r.height / 2, hit = document.elementFromPoint(x, y);
                return hit && el.contains(hit) ? [x, y] : 'covered by ' + (hit && (hit.id || hit.className || hit.tagName));
            })()`);
            if (!Array.isArray(at)) { await evaluate('window.__tap?.end()'); throw Error(name(target) + ' cannot be tapped: ' + at); }
            await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at[0], y: at[1] }] });
            await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            const clicked = await until(() => evaluate('window.__tap.clicked || window.__tap.beside && "beside"'), 'a click', { timeout: 300 }).catch(() => false);
            beside = clicked === 'beside' ? await evaluate('window.__tap.beside') : '';
            await evaluate('window.__tap?.end()');
            if (clicked === true) return;
        }
        throw Error(name(target) + ': no click after three taps' + (beside ? '; it moved away and the last touch was over ' + beside : ''));
    }
    return { until: wait, usable, press, tap };
};
Object.assign(module.exports, { until, measured, PAGE, SLOW });

// The same wait for code that runs inside a page (birthday-browser-check.js and friends):
// put ${IN_PAGE_UNTIL} in its script. Time, not a count of rounds, so a slow machine only waits.
module.exports.IN_PAGE_UNTIL = `async function until(check, what, timeout = ${30000 * SLOW}) {
    let last, thrown;
    for (const end = performance.now() + timeout; ;) {
        const failed = typeof errors === 'undefined' ? [] : errors;
        if (failed.length) throw Error(failed.join('; '));
        try { last = await check(); thrown = null; if (last) return last; } catch (error) { thrown = error; }
        if (performance.now() >= end) throw Error('Still waiting after ' + timeout / 1000 + ' s: ' + what + (thrown ? '; last answer ' + thrown.message : ''));
        await new Promise(done => setTimeout(done, 10));
    }
}`;

// A flick's speed comes from the page's clock. Held and moved by hand, a busy machine cannot
// turn the same flick into one too slow to count. Also for code inside a page; w is its window.
module.exports.IN_PAGE_HOLD_CLOCK = `function holdClock(w) {
    const at = w.performance.now(); let passed = 0;
    w.performance.now = () => at + passed;
    return { step(ms) { passed += ms; }, release() { delete w.performance.now; } };
}`;
