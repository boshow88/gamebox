/* Launcher dialogs (openDialog): the WIP gate, the feedback composer stacked over the
 * menu, and the claim prompt, in the real launcher with local fake accounts.
 * Covers roles, initial focus, Tab wrapping, Esc on the topmost dialog only, backdrop
 * and button closes, focus return, closing on account change, and the inert fading
 * copy left behind on close. Never connects to Firebase.
 *   node tools/dialogs-browser-check.js [/path/to/chrome]
 */
'use strict';
const { IN_PAGE_UNTIL } = require('./helpers/page-actions.js');
const birthday = require('./helpers/birthday-browser-fixtures.js');
const feedback = require('./helpers/feedback-browser-fixtures.js');

// In <head>, before the launcher's scripts: capture CloudSync's claim-offer listener
// (the launcher's showClaimPrompt) and record each dialog's fading exit copy as it is
// added, before the shared harness removes it.
const hooks = `<script>(function () {
    var sync;
    Object.defineProperty(window, 'CloudSync', { configurable: true, get: function () { return sync; }, set: function (value) {
        var on = value.onClaimOffer;
        value.onClaimOffer = function (fn) { window.testClaimOffer = fn; return on.apply(this, arguments); };
        sync = value;
    } });
    window.exitCopies = [];
    new MutationObserver(function (records) {
        records.forEach(function (r) { r.addedNodes.forEach(function (n) { if (n.classList && n.classList.contains('wip-gate-exiting')) window.exitCopies.push(n); }); });
    }).observe(document.documentElement, { childList: true, subtree: true });
})();</script>`;

const runner = `<!doctype html><meta charset="utf-8"><pre id="result">RUNNING</pre><script>
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), errors = [];
addEventListener('message', event => { if (event.data && event.data.birthdayError) errors.push(event.data.birthdayError); });
${IN_PAGE_UNTIL}
function check(ok, label) { if (!ok) throw Error(label); }
function frame(uid) { const f = document.createElement('iframe'); f.width = '390'; f.height = '844'; f.src = '/index.html?locale=en&testAccount=' + uid; document.body.append(f); return f; }
(async () => {
    localStorage.removeItem('gamebox:backstage');
    const a = frame('player-a');
    await until(() => a.contentDocument && a.contentDocument.querySelector('a[href="./games/trash-toss.html"]') && a.contentWindow.testClaimOffer, 'launcher ready');
    const d = a.contentDocument, w = a.contentWindow;
    const key = (k, shift) => d.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, shiftKey: !!shift, bubbles: true, cancelable: true }));
    const gate = () => d.querySelector('.wip-gate');

    // --- WIP gate (locked): a dialog, focus on the safe button, Tab wraps, Esc closes
    const link = d.querySelector('a.game-card[href="./games/trash-toss.html"]');
    const play = async () => { await until(() => !d.querySelector('.game-preview'), 'the last preview is gone'); link.click(); d.querySelector('.game-preview .game-play').click(); };
    link.focus(); await play();
    // Clicked before the account's role is known, a dialog that says so comes first and gives way to the gate.
    await until(() => gate() && gate().querySelector('.wip-gate-card'), 'WIP gate opens');
    const card = gate().querySelector('.wip-gate-card');
    check(card.getAttribute('role') === 'dialog' && card.getAttribute('aria-modal') === 'true', 'gate card is a modal dialog');
    check(!gate().classList.contains('unlocked'), 'locked gate without ?backstage');
    const stay = card.querySelector('.stay'), go = card.querySelector('.go');
    check(d.activeElement === stay, 'locked gate focuses the safe button');
    go.focus(); key('Tab'); check(d.activeElement === stay, 'Tab wraps from the last button to the first');
    key('Tab', true); check(d.activeElement === go, 'Shift+Tab wraps from the first button to the last');
    w.exitCopies.length = 0;
    key('Escape');
    check(!gate(), 'Esc closes the gate at once');
    check(d.activeElement === link, 'focus returns to the game card');
    check(a.contentWindow.location.pathname === '/index.html', 'closing the gate stays on the launcher');
    await sleep(0);
    const ghost = w.exitCopies[0];
    if (!w.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        check(ghost, 'closing leaves a fading copy');
        check(ghost.inert && ghost.getAttribute('aria-hidden') === 'true' && !ghost.classList.contains('wip-gate'), 'the copy is inert, hidden and not a .wip-gate');
        check(!ghost.querySelector('[id], [data-feedback-composer]') && !ghost.id, 'the copy carries no ids or data hooks');
    }
    await play(); await until(gate, 'gate reopens');
    gate().click(); check(!gate(), 'a backdrop click closes the gate');
    await play(); await until(gate, 'gate reopens');
    gate().querySelector('.stay').click(); check(!gate(), 'Stay closes the gate');

    // --- Feedback composer over the open menu: Esc closes only the topmost layer
    d.getElementById('menu-btn').click();
    await until(() => d.getElementById('drawer').classList.contains('open'), 'menu opens');
    const entry = d.getElementById('drawer-feedback');
    entry.focus(); entry.click();
    const composer = () => d.querySelector('[data-feedback-composer]');
    await until(composer, 'composer opens');
    check(composer().querySelector('[role="dialog"][aria-modal="true"]'), 'composer card is a modal dialog');
    check(composer().contains(d.activeElement), 'focus moves into the composer');
    key('Escape');
    check(!composer(), 'Esc closes the composer');
    check(d.getElementById('drawer').classList.contains('open'), 'the menu behind it stays open');
    check(d.activeElement === entry, 'focus returns to the menu entry');
    key('Escape');
    await until(() => !d.getElementById('drawer').classList.contains('open'), 'second Esc closes the menu');

    // --- The same composer from the foot of the page, without the menu
    const foot = d.getElementById('footer-feedback'); foot.focus(); foot.click();
    await until(composer, 'composer opens from the foot of the page');
    key('Escape');
    check(!composer() && !d.getElementById('drawer').classList.contains('open') && d.activeElement === foot, 'Esc goes back to the foot of the page');

    // --- An account change closes an open composer through openDialog
    d.getElementById('menu-btn').click();
    await until(() => d.getElementById('drawer').classList.contains('open'), 'menu reopens');
    d.getElementById('drawer-feedback').click();
    await until(composer, 'composer reopens');
    w.setTestUser({ uid: 'player-b', name: 'B', anon: false });
    await until(() => !composer(), 'account change closes the composer');
    key('Escape');
    await until(() => !d.getElementById('drawer').classList.contains('open'), 'after that, Esc reaches the menu');

    // --- Claim prompt: lists the games, focuses Claim; Esc declines, Claim claims
    let claims = 0;
    w.testClaimOffer({ games: ['hashi', 'zip'], claim: () => { claims++; } });
    await until(gate, 'claim prompt opens');
    check(gate().querySelectorAll('.wip-gate-list li').length === 2, 'claim prompt lists the games');
    check(d.activeElement === gate().querySelector('.go'), 'claim prompt focuses Claim');
    key('Escape');
    check(!gate() && claims === 0, 'Esc declines without claiming');
    a.remove();

    const b = frame('player-c');
    await until(() => b.contentWindow && b.contentWindow.testClaimOffer, 'second launcher ready');
    b.contentWindow.testClaimOffer({ games: ['sudoku'], claim: () => { claims++; } });
    await until(() => b.contentDocument.querySelector('.wip-gate'), 'second claim prompt opens');
    b.contentDocument.querySelector('.wip-gate .go').click();
    check(claims === 1 && !b.contentDocument.querySelector('.wip-gate'), 'Claim claims once and closes');
    b.remove();
    document.getElementById('result').textContent = 'PASS: WIP gate, feedback composer over the menu, account-change close and claim prompt: roles, focus, Tab wrap, topmost Esc, backdrop/buttons, focus return, inert exit copy';
})().catch(error => { document.getElementById('result').textContent = 'FAIL: ' + error.stack; });
</script>`;

Object.assign(birthday, { accountStub: feedback.accountStub, runner, fixedClock: feedback.fixedClock + hooks });
require('./birthday-browser-check.js');
