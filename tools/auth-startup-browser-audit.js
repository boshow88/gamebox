// Real launcher UI regression checks with delayed Auth/Firestore/admin fixtures.
// No real accounts or Firebase reads/writes. Pass a Chrome executable as argv[2].
'use strict';
const { IN_PAGE_UNTIL } = require('./helpers/page-actions.js');
const fixtures = require('./helpers/birthday-browser-fixtures.js');
fixtures.fixedClock = '';
// Keep gate coverage even when every shipped game has been released.
fixtures.transformSource = (file, body) => file.endsWith(require('node:path').join('js', 'launcher.js'))
    ? body.toString().replace("id: 'unshackle',", "id: 'unshackle', wip: true,") : body;
fixtures.accountStub = `
let user;
const callbacks = new Set();
const nativeTimeout = window.setTimeout;
window.setTimeout = (fn, ms, ...args) => {
 if (ms === 12000) window.expireAccess = fn;
 return nativeTimeout(fn, ms, ...args);
};
window.audit = []; window.adminRequests = [];
const record = event => audit.push({ event, ms: Math.round(performance.now()) });
window.setTestUser = next => { user = next; record('auth-restored'); callbacks.forEach(fn => fn(user)); };
const account = window.ArcadeAuth = {
 ok: true, currentUser: () => user || null, authState: () => user === undefined ? 'loading' : 'ready',
 onAuth: fn => { callbacks.add(fn); if (user !== undefined) fn(user); return () => callbacks.delete(fn); },
 // Like js/net/net.js: signing out clears developer mode before the auth change arrives.
 signInGoogle: async () => {}, signOut: async () => { window.localStorage.removeItem('gamebox:dev-mode'); window.setTestUser(null); },
};
window.dispatchEvent(new CustomEvent('arcade-auth-ready'));
setTimeout(() => window.setTestUser({uid: 'admin-a', email: 'admin@example.test', name: 'Test Admin', anon: false}), 2200);
setTimeout(() => {
 window.ArcadeNet = { ...account,
  isAdmin: () => new Promise((resolve, reject) => { record('admin-query'); adminRequests.push({uid:user.uid,resolve,reject}); }),
  profile: { get: async () => ({recordsMigratedAt: Date.now()}), save: async () => {} }, field: {delete: () => null},
 };
 record('net-ready'); window.dispatchEvent(new CustomEvent('arcade-net-ready'));
}, 2800);
`;
fixtures.runner = `<!doctype html><meta charset="utf-8"><pre id="result">RUNNING</pre><script>
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function check(ok, message) { if (!ok) throw Error(message); }
${IN_PAGE_UNTIL}
(async () => {
 localStorage.setItem('gamebox:account-name', JSON.stringify({ uid: 'admin-a', name: '小明' })); localStorage.setItem('gamebox:menu-avatar', 'https://example.invalid/avatar.png');
 const f = document.createElement('iframe'); f.src = '/index.html'; document.body.append(f);
 await until(() => f.contentWindow.ArcadeAuth && f.contentDocument.querySelector('.game-card[data-wip]'), 'launcher');
 const w = f.contentWindow, d = f.contentDocument;
 const wip = () => d.querySelector('.game-card[data-wip]');
 // Playing an unfinished game: its card, then Play in the preview; the answer comes once that window has faded.
 const play = async () => { wip().click(); d.querySelector('.game-preview .game-play').click(); await until(() => !d.querySelector('.game-preview') && d.querySelector('.wip-gate'), 'an answer to playing an unfinished game'); };
 const adminSection = d.getElementById('drawer-admin-section');
 const generalSection = d.getElementById('drawer-general-section');
 const settingsSection = d.getElementById('drawer-settings-section');
 const roster = () => !adminSection.hidden && !d.getElementById('drawer-analytics-admin').hidden;
 // The year recap's entry is there for two weeks a year, named after that year.
 const labels = section => Array.from(section.querySelectorAll('.drawer-item:not(#drawer-recap)'), item => item.textContent.trim()).join(' | ');
 const change = uid => w.setTestUser({uid, name:uid, email:uid+'@example.test', anon:false});
 const close = () => d.querySelector('.modal-head button').click();
 const avatar = () => d.getElementById('menu-avatar');
 check(!avatar().hidden && avatar().textContent === '小' && !localStorage.getItem('gamebox:menu-avatar'), 'The first character of the last name shows while Auth restores, and the Google picture kept before is gone');
 const headerAccount = d.getElementById('header-account');
 check(!headerAccount.hidden && headerAccount.contains(avatar()) && headerAccount.querySelector('.header-account-ico').hasAttribute('hidden'), 'The header account shortcut shows the remembered avatar, not the generic icon, while Auth restores');
 d.getElementById('menu-btn').click();
 check(w.getComputedStyle(adminSection).display === 'none', 'The admin section must take up no space while permissions load');
 check(!d.querySelector('#account button'), 'Unknown auth must not offer sign-in');
 check(d.getElementById('account').textContent.includes('Restoring'), 'Unknown auth needs a status');
 d.getElementById('drawer-personalization').click();
 check(!d.querySelector('.personalization-button.primary'), 'Personalization must not offer sign-in while identity is unknown'); close();
 await play(); check(d.querySelector('[data-access-check]'), 'Early click should wait instead of denying'); close();
 await until(() => w.ArcadeAuth.currentUser(), 'auth');
 check(!w.ArcadeNet, 'Firestore should still be pending when identity renders');
 check(d.getElementById('account').textContent.includes('Test Admin'), 'Identity must render before Firestore');
 check(headerAccount.textContent.includes('Test Admin') && headerAccount.classList.contains('signed-in'), 'The header account shortcut names the signed-in account');
 d.getElementById('drawer-personalization').click();
 check(!d.querySelector('.personalization-button.primary'), 'Restored account settings must wait for profile rather than ask to sign in'); close();
 check(!d.querySelector('.wip-gate'), 'Canceled intent must stay closed');
 await until(() => w.adminRequests.length === 1, 'single permission query');
 d.querySelector('[data-lang="zh"]').click();
 d.querySelector('[data-lang="en"]').click();
 check(w.adminRequests.length === 1, 'Locale redraw must not duplicate lookup');
 await play(); check(d.querySelector('[data-access-check]'), 'Signed-in pending admin should wait'); close();
 await sleep(1500);
 w.adminRequests[0].resolve(true);
 await until(roster, 'admin verified');
 d.querySelector('[data-lang="zh"]').click();
 check(roster(), 'Verified admin menu must survive locale redraw');
 check(d.getElementById('drawer-admin-label').textContent === '管理員專區', 'The admin section must use the Chinese label');
 check(labels(settingsSection) === '個人化設定', 'Settings sit in their own section above the content items');
 check(labels(generalSection) === '意見箱 | 我的意見 | 紀錄與成就 | 分享給朋友', 'General items keep their fixed order');
 check(labels(adminSection) === '管理後台 | 開發者模式', 'Admin items keep their fixed order');
 const devSwitch = d.getElementById('drawer-dev-mode'), devBadge = d.getElementById('dev-mode-badge');
 check(devSwitch.getAttribute('aria-checked') === 'false' && devBadge.hidden, 'Developer mode starts off with no badge');
 devSwitch.click();
 check(devSwitch.getAttribute('aria-checked') === 'true' && !devBadge.hidden && w.localStorage.getItem('gamebox:dev-mode') === 'true', 'Developer mode turns on, stores the flag and shows the badge');
 devSwitch.click();
 check(devSwitch.getAttribute('aria-checked') === 'false' && devBadge.hidden && w.localStorage.getItem('gamebox:dev-mode') === null, 'Developer mode turns off and clears the flag');
 check(settingsSection.nextElementSibling === generalSection, 'Settings come right before the content items');
 for (const id of ['drawer-analytics-admin', 'drawer-dev-mode']) {
  check(adminSection.contains(d.getElementById(id)), id + ' must be grouped under Administration');
 }
 for (const id of ['drawer-personalization', 'drawer-records', 'drawer-feedback', 'drawer-feedback-mine']) {
  check(!adminSection.contains(d.getElementById(id)), id + ' must stay in the regular menu');
 }
 d.querySelector('[data-lang="en"]').click();
 check(labels(generalSection) === 'Feedback | My feedback | Records & achievements | Share with friends', 'General items keep their fixed order in English');
 check(labels(adminSection) === 'Admin | Developer mode', 'Admin items keep their fixed order in English');
 check(w.adminRequests.length === 1, 'Verified locale redraw must not refetch');
 const click = new w.MouseEvent('click', {bubbles:true,cancelable:true});
 wip().click(); d.addEventListener('click', e => e.preventDefault(), {once:true, capture:true}); d.querySelector('.game-preview .game-play').dispatchEvent(click); d.querySelector('.game-preview-close').click(); await until(() => !d.querySelector('.game-preview'), 'the preview is closed');
 check(!d.querySelector('.wip-gate'), 'Verified admin must enter without gate');

 // Ignore old results even if the account changes from A to B and back to A.
 devSwitch.click();
 change('admin-b'); change('admin-a');
 check(!roster(), 'Changing account must immediately revoke previous UI permissions');
 w.adminRequests[1].resolve(true); await sleep(30);
 check(!roster(), 'Stale B membership must not unlock A');
 w.adminRequests[2].resolve(false); await sleep(30);
 check(!roster() && w.getComputedStyle(adminSection).display === 'none', 'Regular members must not see the admin section');
 check(w.localStorage.getItem('gamebox:dev-mode') === null && devBadge.hidden, 'A confirmed non-admin turns developer mode off');
 var bell = d.getElementById('header-announcements');
 check(!bell.hidden && w.getComputedStyle(bell).visibility === 'visible' && bell.getAttribute('aria-label') === 'Announcements', 'Regular members must be able to see Announcements');
 await play();
 check(d.querySelector('.wip-gate') && !d.querySelector('[data-access-check]'), 'Only confirmed non-admin gets ordinary WIP gate');
 d.querySelector('.wip-gate .stay').click();

 // A transient server failure stays an error, offers retry, and never becomes denial.
 w.localStorage.setItem('gamebox:dev-mode', 'true');
 change('admin-retry');
 w.adminRequests[3].reject(Error('offline')); await sleep(30);
 check(w.localStorage.getItem('gamebox:dev-mode') === 'true', 'A failed role check leaves developer mode alone');
 await play();
 let modal = d.querySelector('[data-access-check]');
 check(modal && modal.textContent.includes('Unable to verify'), 'Lookup failure must have explicit retry state');
 modal.querySelector('.modal-body button').click();
 check(w.adminRequests.length === 5, 'Retry must start a new lookup');
 close();
 w.adminRequests[4].resolve(true); await until(roster, 'retry recovered');

 // Pending clicks must not continue under a different account.
 change('admin-other'); await play(); change('admin-last');
 check(!d.querySelector('[data-access-check]'), 'Identity change must cancel the previous click');
 w.adminRequests[5].resolve(true); await sleep(30);
 check(!roster(), 'Old result must stay ignored');
 w.adminRequests[6].resolve(true); await until(roster, 'latest account');
 if (w.localStorage.getItem('gamebox:dev-mode') !== 'true') d.getElementById('drawer-dev-mode').click();
 check(!d.getElementById('dev-mode-badge').hidden, 'Developer mode badge shows before logout');
 await w.ArcadeAuth.signOut();
 check(d.getElementById('dev-mode-badge').hidden, 'Logout removes the developer mode badge without a reload');
 check(!roster() && d.querySelector('#account button').textContent === 'Sign in', 'Confirmed logout must render sign-in and clear admin access');
 check(avatar().hidden && !avatar().textContent, 'Logout must clear the initial');
 check(!headerAccount.hidden && headerAccount.textContent.includes('Sign in') && !headerAccount.classList.contains('signed-in'), 'After logout the header account shortcut offers sign-in');
 d.getElementById('header-records').click();
 check(d.querySelector('.modal-head') && d.querySelector('.modal-head').textContent.includes('Records & achievements'), 'The header records shortcut opens Records & achievements'); close();
 check(w.localStorage.getItem('gamebox:dev-mode') === null, 'Logout turns developer mode off');

 // Keep the original click and continue automatically exactly once after approval.
 change('admin-enter');
 wip().setAttribute('href', '/favicon.svg?authorized=1'); await play();
 check(d.querySelector('[data-access-check]'), 'Queued entry should show checking');
 const measurements = JSON.stringify(w.audit);
 w.expireAccess();
 check(d.querySelector('[data-access-check]').textContent.includes('Unable to verify'), 'Long waits must stop and offer retry');
 w.adminRequests[7].resolve(true); await sleep(30);
 check(f.contentWindow.location.pathname === '/index.html', 'Late approval must not navigate after timeout');
 d.querySelector('[data-access-check] .modal-body button').click();
 await until(() => f.contentWindow.location.pathname === '/favicon.svg', 'automatic authorized continuation');
 check(f.contentWindow.location.search === '?authorized=1', 'Continue the original href');
 document.getElementById('result').textContent = 'PASS: early identity, pending/canceled/automatic entry, single lookup, stable menu, account switches, timeout/retry and logout; ' + measurements;
})().catch(error => { document.getElementById('result').textContent = 'FAIL: ' + error.stack; });
</script>`;
require('./birthday-browser-check.js');
