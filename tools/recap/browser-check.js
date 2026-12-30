/**
 * The year recap from the home page banner to the share picture, in Chrome with a
 * stand-in account and clock (never touches Firebase).
 *
 *   node tools/recap/browser-check.js <chrome>
 *   node tools/recap/browser-check.js <chrome> --phone              pictures of it over the home page
 *   node tools/recap/browser-check.js --phone --engine webkit       (or firefox: needs Playwright)
 *
 * --phone looks where an iPhone shows the page behind its clock and its address bar. No desktop
 * browser draws those two strips itself: see "iPhone Safari's edges" in docs/DEV.md.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const { dumpPage, openChrome } = require('../helpers/chrome.js');
// Errors in the pages end a wait at once.
const WAITS = `Object.defineProperty(window, 'errors', { get: () => (window.world ? window.world.errors : []) });\n` + require('../helpers/page-actions.js').IN_PAGE_UNTIL;
const root = path.resolve(__dirname, '../..');
const engine = process.argv.includes('--engine') ? process.argv[process.argv.indexOf('--engine') + 1] : null;
const chrome = process.argv[2] || 'google-chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

const clock = `<script>
const RealDate = Date, world = top.world, started = performance.now();
const clockNow = () => world.now + performance.now() - started;
window.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [clockNow()])); } static now() { return clockNow(); } };
addEventListener('error', e => world.errors.push(e.message)); addEventListener('unhandledrejection', e => world.errors.push(String(e.reason)));
</script>`;
const net = `
const world = top.world, callbacks = [];
const user = () => world.user;
window.ArcadeNet = window.ArcadeAuth = { ok: true, authState: () => 'ready', currentUser: user, onAuth(fn) { callbacks.push(fn); if (world.held) world.held.push(() => fn(user())); else queueMicrotask(() => fn(user())); return () => {}; },
    signInGoogle: async () => { world.user = world.member; callbacks.forEach(fn => fn(user())); }, signOut: async () => { world.user = null; callbacks.forEach(fn => fn(user())); }, field: { delete: () => null },
    isAdmin: async () => !!world.admin, isVip: async () => false, applyNickname() {}, cleanNickname: v => v || null,
    registerMember: async details => { world.registered.push(details || null); },
    memberStats: async uid => { world.reads++; if (world.fail) throw new Error('offline'); return world.stats; },
    recaps: { release: async () => { if (world.fail) throw new Error('offline'); return world.release; }, get: async () => world.recap, save: async (year, uid, copy) => { world.saved.push([year, uid, copy.final]); world.recap = structuredClone(copy); } },
    profile: { get: async () => world.profile, save: async (uid, data) => { Object.assign(world.profile, data); },
        saveFields: async (uid, data) => { Object.assign(world.profile, structuredClone(data)); } } };
window.dispatchEvent(new CustomEvent('arcade-auth-ready')); window.dispatchEvent(new CustomEvent('arcade-net-ready'));
`;

// The admin panel's data with an account, without Firebase: world.roles are the saved changes.
const monitor = `
window.FIREBASE_ROOMS = null;
export async function openMonitor() { const world = parent.world; return { uid: 'boss', readStats: async () => ({}), readErrors: async () => ({}), readRooms: async () => { if (world.silent) await new Promise(() => {}); return []; }, readRecapRelease: async () => null, feedback: { countNew: async () => 0 },
    readMembers: async () => ({ stats: {}, people: { boss: { name: 'Boss', email: 'boss@example.test', role: 'admin' }, p: { name: 'Pat <i>', email: 'pat@example.test', role: 'member' } } }),
    setMemberRole: async (uid, role) => { if (world.fail) throw Object.assign(new Error('no'), { code: 'denied' }); world.roles.push([uid, role]); } }; }
export async function readHealth() { return parent.world.silent ? new Promise(() => {}) : null; }
`;

async function driver(phone) {
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms)), out = {};
    const member = { uid: 'u1', name: 'Ann <b>', anon: false, email: 'ann@example.test', joined: Date.UTC(2026, 9, 20) };
    let view;
    window.world = { errors: [] };
    const doc = () => view.contentDocument, $ = id => doc().getElementById(id);
    async function open(path) {
        if (view) view.remove();
        view = document.createElement('iframe'); view.width = 390; view.height = 664; view.src = path;
        const loaded = new Promise(resolve => { view.onload = resolve; });
        document.body.append(view); await loaded; await wait(120);
    }
    function reset(now, more) {
        localStorage.clear(); localStorage.setItem('gamebox:lang', '"zh"');
        Object.assign(world, { now, user: member, member, reads: 0, saved: [], recap: null, release: { on: true, from: '2026-12-29', to: '2027-01-31' }, registered: [], fail: false, admin: false, held: null,
            profile: { recordsMigratedAt: 9e15, birthday: { month: 1, day: 22 }, games: { fuse: { solves: { '0x0:hard': 3 }, fastest: { '0x0:hard': 9000 } } } },
            stats: { page: 'zip', zip: { s: 9, t: 600, e: 4 }, d: { '2026-12-10': 1, '2027-01-02': 1 }, m: { '2027-01': { zip: { s: 2, t: 100 } } } } }, more);
    }
    const slides = async () => { await until(() => doc().querySelector('.is-intro'), 'intro'); };
    const last = async () => { while (!doc().querySelector('.is-share')) { $('recap-next').click(); await wait(5); } };
    const local = (...p) => new Date(...p).getTime();

    if (phone) {
        reset(local(2026, 11, 30, 12)); await open('/index.html'); view.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0';
        await until(() => doc().querySelector('#recap-entry a'), 'banner'); return;
    }

    // The banner is up only while the recap is open; the copy is kept either way, once the year is over.
    out.banner = [];
    for (const now of [local(2026, 11, 28, 12), local(2026, 11, 30, 12), local(2027, 1, 1, 12)]) {
        reset(now); await open('/index.html'); await until(() => world.registered.length > 1, 'registered'); await wait(30);
        out.banner.push([!$('recap-entry').hidden, world.reads, world.saved.length]);
    }
    await open('/index.html'); await until(() => world.registered.length > 3, 'again'); await wait(30); out.sameDay = world.saved.length;
    reset(local(2027, 0, 5, 12), { release: null }); localStorage.setItem('gamebox:recap-release', JSON.stringify({ on: true, from: '2026-12-29', to: '2027-01-31' }));
    await open('/index.html'); await until(() => $('recap-entry').hidden, 'switched off'); await until(() => world.saved.length, 'copy while off'); out.off = world.saved.length;
    await until(() => world.registered.length > 1, 'registered');
    out.birthday = world.registered.slice();
    reset(local(2026, 11, 30, 12)); delete world.profile.birthday; await open('/index.html'); await until(() => world.registered.length > 1, 'no birthday');
    out.noBirthday = world.registered.at(-1);

    // After the banner's last day the menu has it, and it opens over the home page from there too.
    reset(local(2027, 0, 16, 12), { release: { on: true, from: '2026-12-29', banner: '2027-01-15', to: '2027-01-31' } }); await open('/index.html');
    await until(() => !$('drawer-recap').hidden, 'menu entry'); $('menu-btn').click();
    out.menu = [$('recap-entry').hidden, $('drawer-recap').textContent, $('drawer-recap').getClientRects().length]; $('drawer-recap').click();
    await until(() => doc().querySelector('.recap-overlay[open] iframe')?.contentDocument?.querySelector('.is-intro'), 'opened from the menu');
    doc().querySelector('.recap-overlay[open] iframe').contentDocument.getElementById('recap-home').click(); await until(() => !doc().querySelector('.recap-overlay[open]'), 'back in the menu'); out.menu.push($('drawer').classList.contains('open'));

    // The whole recap in December.
    reset(local(2026, 11, 30, 12)); await open('/games/recap.html'); await slides();
    out.name = [doc().querySelector('.recap-title').textContent, doc().querySelectorAll('.recap-slide b').length];
    out.december = [world.reads, world.saved.length];
    const box = $('recap-slide').getBoundingClientRect(), PE = view.contentWindow.PointerEvent;
    const tap = x => ['pointerdown', 'pointerup'].forEach(type => $('recap-slide').dispatchEvent(new PE(type, { bubbles: true, isPrimary: true, clientX: x, clientY: box.top + 300 })));
    const at = () => doc().querySelectorAll('.recap-progress .is-done').length;
    // Music: silent until the first tap, off and on with the site's own switch.
    const tune = () => view.contentWindow.GameBoxRecapMusic.isPlaying(), sound = $('recap-sound'), heard = [sound.hidden, tune()];
    tap(box.right - 40); heard.push(tune()); sound.click(); heard.push(tune(), localStorage.getItem('gamebox:muted'), sound.getAttribute('aria-label')); tap(box.left + 20); heard.push(tune());
    sound.click(); heard.push(tune(), localStorage.getItem('gamebox:muted')); out.heard = heard;
    tap(box.right - 40); out.taps = [at()]; tap(box.left + 20); out.taps.push(at());
    $('recap-lang').click(); out.english = doc().querySelector('.recap-title').textContent; $('recap-lang').click();
    await last();
    await until(() => doc().querySelector('.recap-card').naturalWidth, 'picture');
    out.picture = [doc().querySelector('.recap-card').naturalWidth, doc().querySelector('.recap-card').naturalHeight];
    const w = view.contentWindow; let shared = null;
    Object.defineProperty(w.navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(w.navigator, 'share', { configurable: true, value: async data => { shared = data; } });
    doc().querySelector('.recap-actions button').click(); await wait(10);
    out.shared = [shared.files[0].type, shared.files[0].size > 5000, shared.text];
    // Saving: a download that stays on this page, or on an iPhone the share sheet with the picture alone.
    const press = n => doc().querySelectorAll('.recap-actions button')[n].click(), click = w.HTMLAnchorElement.prototype.click;
    out.save = []; shared = null; w.HTMLAnchorElement.prototype.click = function () { out.save.push(this.download, this.target); };
    press(1); out.save.push(shared, doc().querySelector('.is-share [role=status]').textContent);
    Object.defineProperty(w.navigator, 'userAgent', { configurable: true, value: 'iPhone' });
    press(1); out.save.push(Object.keys(shared).join()); await wait(10); delete w.navigator.userAgent; w.HTMLAnchorElement.prototype.click = click;
    // Recommending the site: the system's share sheet, or a copied message where there is none.
    shared = null; [...doc().querySelectorAll('.recap-actions button')].at(-1).click(); await wait(10);
    out.siteShared = [shared, doc().querySelector('.is-share [role=status]').textContent];
    Object.defineProperty(w.navigator, 'share', { configurable: true, value: undefined });
    let copied = null; Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: { writeText: async text => { copied = text; } } });
    [...doc().querySelectorAll('.recap-actions button')].at(-1).click(); await wait(10);
    out.invite = [copied, doc().querySelector('.is-share [role=status]').textContent];
    $('recap-back').click(); copied = null; [...doc().querySelectorAll('.recap-tasks button')].at(-1).click(); await wait(10);
    out.inviteTask = [copied, doc().querySelector('.recap-tasks [role=status]').textContent]; $('recap-next').click();
    $('recap-again').click(); out.again = at();

    // The banner opens it over the home page: music from the first slide, and closing leaves the home page there.
    reset(local(2026, 11, 30, 12)); delete world.profile.birthday; await open('/index.html'); await until(() => doc().querySelector('#recap-entry a') && world.registered.length > 1, 'banner');
    // The year rolls once, to its own digits; a redraw (another language here) must not start it over.
    const rolling = doc().querySelector('.recap-entry-art'); doc().querySelector('[data-lang="en"]').click(); const english = $('recap-entry').querySelector('h2').textContent; doc().querySelector('[data-lang="zh"]').click();
    rolling.getAnimations({ subtree: true }).forEach(a => a.finish());
    out.year = [doc().querySelector('.recap-entry-art') === rolling, english, [...rolling.querySelectorAll('i')].map(cell => { const top = cell.getBoundingClientRect().top; return [...cell.firstChild.children].find(n => Math.abs(n.getBoundingClientRect().top - top) < 1)?.textContent; }).join('')];
    const inside = () => doc().querySelector('.recap-overlay[open] iframe')?.contentDocument, press1 = id => inside().getElementById(id).click();
    const float = async () => { doc().querySelector('#recap-entry a').click(); await until(() => inside()?.querySelector('.is-intro'), 'floating'); };
    await float(); out.float = [inside().defaultView.GameBoxRecapMusic.isPlaying(), inside().querySelectorAll('.is-done').length, inside().getElementById('recap-home').textContent];
    // One surface paints the colour, behind the see-through recap and on below it, where an iPhone has its address bar.
    const shade = () => inside().getElementById('recap').style.getPropertyValue('--bg'), hex = n => '#' + n.style.backgroundColor.match(/\d+/g).map(v => (+v).toString(16).padStart(2, '0')).join('');
    const under = doc().querySelector('.recap-overlay[open]'), was = shade(), css = n => n.ownerDocument.defaultView.getComputedStyle(n); press1('recap-next');
    out.above = css(under).boxShadow;
    out.under = [was !== shade(), hex(under) === shade(), css(under).position, under.scrollHeight - under.querySelector('iframe').offsetHeight,
        ...[inside().body, inside().getElementById('recap')].map(n => css(n).backgroundColor)];
    press1('recap-lang'); press1('recap-home'); await until(() => doc().documentElement.lang === 'en', 'home page language'); out.float.push(!doc().querySelector('.recap-overlay[open]'), view.contentWindow.location.pathname);
    localStorage.setItem('gamebox:muted', '1'); await float(); out.float.push(inside().defaultView.GameBoxRecapMusic.isPlaying());
    while (!inside().querySelector('.recap-tasks')) { press1('recap-next'); await wait(5); }
    inside().querySelector('.recap-tasks a').click(); await until(() => $('birthday-manual-form'), 'birthday setting over the home page'); out.float.push(!doc().querySelector('.recap-overlay[open]'));

    // New year: opening the home page is enough to keep 2026 as it was; later play and records don't count.
    reset(local(2027, 0, 5, 12)); await open('/index.html'); await until(() => world.saved.length, 'snapshot');
    out.snapshot = [world.saved, world.recap.stats, world.recap.days, world.recap.joined, world.reads];
    world.stats.zip.s = 500; world.profile.games.fuse.solves['0x0:hard'] = 77;
    await open('/index.html'); await wait(200); out.finalReads = world.reads; await open('/games/recap.html'); await slides();
    out.kept = [world.reads, world.saved.length]; await last(); $('recap-back').click(); $('recap-back').click();
    out.solves = doc().querySelector('.recap-records b').textContent;

    // The banner promises a recap only to a member: signed out it invites, and it follows signing in and out.
    reset(local(2026, 11, 30, 12), { user: null }); await open('/index.html');
    const words = () => ['h2', 'p'].map(tag => $('recap-entry').querySelector(tag)?.textContent), auth = () => view.contentWindow.ArcadeAuth;
    const titled = async (title, when) => { await until(() => words()[0] === title, when); out.guestBanner.push(words()); }; out.guestBanner = [];
    await titled('2026 年度回顧來了', 'signed-out banner'); await auth().signInGoogle(); await titled('你的 2026 年度回顧來了', 'the banner after signing in');
    await auth().signOut(); await titled('2026 年度回顧來了', 'the banner after signing out');

    // Until the account has answered, the page says nothing that may turn out wrong: no "looking back at
    // your year" to a guest. Only over the home page, on a member's device, is that known at once.
    const said = page => page.getElementById('recap-slide').textContent, answer = () => { const all = world.held; world.held = null; all.forEach(fn => fn()); };
    out.unsure = [];
    for (const user of [null, member]) {
        reset(local(2026, 11, 30, 12), { user, held: [] }); await open('/games/recap.html'); await until(() => world.held.length > 1, 'the account is asked');
        out.unsure.push(said(doc()), !!doc().querySelector('.recap-opening')); answer();
        if (user) await slides(); else { await until(() => said(doc()), 'an answer'); out.unsure.push(said(doc()).includes('先登入')); out.enters = [...$('recap-slide').children].map(n => view.contentWindow.getComputedStyle(n).animationName); }
    }
    for (const scope of ['guest', 'u1']) {
        reset(local(2026, 11, 30, 12), { user: scope === 'u1' ? member : null }); await open('/index.html'); await until(() => !$('recap-entry').hidden && (localStorage.getItem('arcadeGames:activeScope') || 'guest') === scope, 'the home page of ' + scope);
        world.held = []; doc().querySelector('#recap-entry a').click(); await until(() => inside()?.getElementById('recap-slide')?.firstChild && world.held.length > 1, 'opened by ' + scope);
        out.unsure.push(said(inside()).includes('正在幫你回顧')); answer(); await until(() => (scope === 'u1' ? inside().querySelector('.is-intro') : said(inside()).includes('先登入')), 'the right one for ' + scope);
    }

    // Signed out, no numbers, and outside the dates.
    reset(local(2026, 11, 30, 12), { user: null }); localStorage.setItem('gamebox:muted', '1'); await open('/games/recap.html');
    await until(() => doc().querySelector('.recap-button'), 'sign-in'); out.reads = world.reads; out.quiet = [$('recap-sound').hidden];
    [...doc().querySelectorAll('#recap-slide .recap-button')].at(-1).click(); await slides(); $('recap-next').click(); out.quiet.push($('recap-sound').hidden, view.contentWindow.GameBoxRecapMusic.isPlaying());
    reset(local(2026, 11, 30, 12), { fail: true }); await open('/games/recap.html');
    await until(() => /拿不到/.test($('recap-slide').textContent), 'failure');
    reset(local(2027, 1, 2, 12)); await open('/games/recap.html'); await until(() => /沒有年度回顧/.test($('recap-slide').textContent), 'closed');
    out.closed = [$('recap-slide').textContent.includes('沒有年度回顧'), world.reads];

    // ?own: closed or not, an administrator sees their own; nobody else gets in early.
    const closed = { release: null };
    for (const more of [{}, { user: null }]) { reset(local(2026, 11, 30, 12), { ...closed, ...more }); await open('/games/recap.html?own'); await until(() => /沒有年度回顧/.test($('recap-slide').textContent), 'own refused'); (out.refusedOwn ||= []).push(world.reads); }
    reset(local(2026, 11, 30, 12), { ...closed, admin: true }); await open('/games/recap.html'); await until(() => /沒有年度回顧/.test($('recap-slide').textContent), 'plain address');
    await open('/games/recap.html?own'); await slides(); out.own = [doc().querySelector('.recap-title').textContent.includes('Ann'), $('recap-home').textContent, $('recap-home').getAttribute('href'), world.reads, world.saved.length];

    // The birthday reminder opens the setting on the home page.
    reset(local(2026, 11, 30, 12), { stats: null }); delete world.profile.birthday; await open('/games/recap.html'); await slides();
    await last(); $('recap-back').click(); const link = doc().querySelector('.recap-tasks a'); out.link = link.getAttribute('href');
    await open('/index.html#personalization'); await until(() => doc().getElementById('birthday-manual-form'), 'birthday setting');
    out.hash = view.contentWindow.location.hash;
    // The admin panel shows the same slides for any member, without their account.
    reset(local(2026, 11, 30, 12)); await open('/docs/analytics/preview.html?sample'); await until(() => $('kpis')?.children.length, 'panel');
    // One kind of data at a time; the tab stays in the address, and the filters go where they do nothing.
    // Every section's first panel starts at the same height.
    const tops = new Set(), views = () => tops.add(doc().querySelector('.view:not([hidden]) .panel').getBoundingClientRect().top) && [...doc().querySelectorAll('.view:not([hidden])')].map(v => v.id) + ($('controls').hidden ? '' : ' filters');
    out.framesBefore = doc().querySelectorAll('iframe').length;
    out.views = [views()]; for (const id of ['games', 'members', 'system', 'recap']) { $('tab-' + id).click(); out.views.push(views()); }
    $('tab-achievements').click(); views(); out.tops = tops.size;
    $('tab-members').click(); $('tab-members').dispatchEvent(new view.contentWindow.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    out.viewKey = [views(), view.contentWindow.location.hash, $('system-count').textContent]; $('tab-recap').click();
    // Going live is set right here.
    const set = (id, value) => { $(id).value = value; $(id).dispatchEvent(new view.contentWindow.Event('input')); };
    out.release = [[$('release-badge').textContent, $('release-save').disabled, $('release-from').disabled]];
    set('release-on', 'on'); set('release-from', '2027-02-10'); out.release.push([$('release').checkValidity(), $('release-save').disabled]);
    set('release-from', '2026-12-31'); $('release-save').click(); await until(() => $('release-note').textContent, 'saved');
    out.release.push([$('release-badge').textContent, $('release-text').textContent, $('release-save').disabled]);
    set('release-banner', '2027-02-01'); out.release.push([$('release').checkValidity(), $('release-banner').validationMessage]);
    set('release-to', ''); set('release-on', 'off'); $('release-save').click(); await until(() => $('release-badge').textContent === '未上線', 'off again'); out.release.push($('release-to').value);
    set('release-to', '2027-12-31'); set('release-on', 'on'); out.release.push([$('release').checkValidity(), $('release-to').validationMessage]);
    set('release-to', '2027-01-31'); set('release-on', 'off');
    // On a phone: three parts, and one sample at a time from a menu. Nobody's own recap is there.
    const part = name => $('recap-parts').querySelector(`[data-part=${name}]`).click(), seen = id => $(id).getClientRects().length > 0;
    const picks = () => [...$('recap-choose').options], text = () => $('view-recap').textContent;
    out.parts = ['settings', 'words', 'preview'].map(name => { part(name); return [seen('release'), seen('recap-words'), seen('recap-slides')]; });
    part('settings'); const fields = ['release-from', 'release-banner', 'release-to'].map(id => $(id).getBoundingClientRect()), panel = $('recaps').getBoundingClientRect();
    out.dates = [fields[0].bottom <= fields[1].top, fields.every(f => f.left > panel.left && f.right <= panel.right - 12)]; part('preview');
    out.list = [picks().length, $('recap-choose').querySelectorAll('optgroup').length, seen('recap-samples'), /Sample Admin|example\.com/.test(text())];
    const frames = () => [...$('recap-slides').querySelectorAll('iframe')];
    await until(() => frames().length && frames().every(f => f.dataset.ready), 'panel slides');
    out.panel = [frames()[0].contentDocument.querySelector('.recap-title').textContent, frames().at(-1).contentDocument.querySelector('.is-share') !== null,
        frames().every(f => !f.contentWindow.ArcadeNet), picks().find(o => o.selected).textContent]; out.how = $('recap-status').textContent;
    out.fine = frames().at(-1).contentDocument.querySelector('.recap-fine').textContent;
    $('recap-slides').querySelectorAll('button')[1].click(); const large = () => doc().querySelector('.recap-dialog[open]');
    await until(() => large()?.querySelector('iframe').dataset.ready, 'enlarged');
    out.large = [large().querySelector('iframe').contentDocument.querySelectorAll('.recap-progress .is-done').length]; large().querySelector('button').click(); await until(() => !large(), 'closed');
    $('recap-choose').value = picks().at(-1).value; $('recap-choose').dispatchEvent(new view.contentWindow.Event('change')); await until(() => frames().length && frames().every(f => f.dataset.ready), 'last sample'); out.back = [picks().at(-1).selected, frames().length > 0];
    part('words'); out.words = [$('recap-slides').hidden, $('recap-words').querySelectorAll('h4').length, $('recap-words').querySelectorAll('li').length > 80, frames().length];
    // Next year's list: closed until November, then open with a number on the tab.
    out.next = [[$('next-year').open, $('recap-count').hidden]];
    Object.defineProperty(view.contentWindow.navigator, 'clipboard', { configurable: true, value: { writeText: async value => { copied = value; } } });
    $('next-copy').click(); await until(() => $('next-note').textContent, 'instructions'); out.nextCopy = copied;
    reset(local(2027, 10, 2, 12)); await open('/docs/analytics/preview.html?sample#recap'); await until(() => $('kpis')?.children.length, 'panel later');
    out.next.push([$('next-year').open, $('recap-count').hidden]);

    // Members and their roles. Nobody changes their own; a dialog confirms every change.
    reset(local(2026, 11, 30, 12)); world.roles = [];
    const rows = () => [...$('member-rows').rows].map(row => row.className ? '# ' + row.textContent : row.cells[0].firstChild.textContent + ':' + (row.querySelector('select')?.value || row.cells[1].textContent));
    const type = (id, value, event) => { $(id).value = value; $(id).dispatchEvent(new view.contentWindow.Event(event)); return rows(); };
    const asked = () => view.contentDocument.querySelector('.admin-ask[open]'), decide = yes => asked().querySelector(yes ? 'button:last-child' : 'button').click();
    const ask = to => { const select = $('member-rows').querySelector('select'); select.value = to; select.dispatchEvent(new view.contentWindow.Event('change')); return [!!asked(), asked().querySelector('h3').textContent, select.value]; };
    await open('/docs/analytics/preview.html?sample#members'); await until(() => $('member-rows').rows.length, 'sample members');
    out.members = [rows(), type('member-search', 'VIP@example', 'input'), type('member-search', 'nobody', 'input'), !$('member-none').hidden, type('member-search', '', 'input').length,
        type('member-filter', 'admin', 'change'), [...$('member-filter').options].map(o => o.textContent)];
    await open('/docs/analytics/preview.html#members'); await until(() => $('member-rows').rows.length, 'live members');
    out.ownLink = [$('recap-own').hidden, $('recap-own').textContent, $('recap-own').getAttribute('href')];
    out.ask = ask('vip'); decide(false); out.cancelled = [!!asked(), rows(), world.roles.length];
    ask('vip'); decide(true); await until(() => $('member-status').textContent, 'role saved'); out.role = [$('member-status').textContent, rows(), world.roles];
    world.fail = true; ask('admin'); out.means = asked().querySelector('p').textContent; decide(true); await until(() => /沒有改成功/.test($('member-status').textContent), 'role refused'); out.refused = [rows(), world.roles.length];
    // One source that never answers holds up only its own part.
    reset(local(2026, 11, 30, 12), { silent: true }); await open('/docs/analytics/preview.html#members'); await until(() => $('member-rows').rows.length, 'members without the rooms and GitHub');
    await until(() => $('kpis').textContent.includes('0'), 'statistics without the rooms and GitHub');
    out.silent = [$('health-state').textContent, $('online-state').textContent, $('members-state').textContent, $('quota-rooms').querySelector('.quota-note').textContent, $('quota-stats').querySelector('.quota-note').textContent];
    out.errors = world.errors;
    return out;
}

// In the page, for --phone. The recap's frame ends 120px early, so the picture has the strip an address bar would cover.
function phoneTools() {
    const home = () => document.querySelector('iframe').contentWindow, box = () => home().document.querySelector('.recap-overlay[open]'), frame = () => box().querySelector('iframe');
    const fades = () => [home().document, frame().contentDocument].flatMap(d => d.getAnimations()).filter(a => a.transitionProperty === 'background-color');
    window.phone = {
        async open() {
            home().scrollTo(0, 90); home().document.querySelector('#recap-entry a').click();
            for (let i = 0; !frame().contentDocument?.querySelector('.is-intro'); i++) { if (i > 400) throw new Error('timed out: recap'); await new Promise(r => setTimeout(r, 20)); }
            home().document.getAnimations().forEach(a => a.finish()); home().scrollBy(0, -60);
        },
        bare(on) { box().style.boxShadow = on ? 'none' : ''; },
        low() { home().scrollBy(0, 60); frame().style.height = innerHeight - 120 + 'px'; },
        half() { frame().contentDocument.getElementById('recap-next').click(); box().offsetTop; const all = fades(); all.forEach(a => { a.pause(); a.currentTime = 50; }); return all.length; },
        done() { fades().forEach(a => a.finish()); },
        // The colours in one part of a picture.
        async colours(png, x, y, w, h) {
            const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob()), c = document.createElement('canvas').getContext('2d');
            c.canvas.width = image.width; c.canvas.height = image.height; c.drawImage(image, 0, 0);
            const d = c.getImageData(x, y, w, h).data, seen = new Set(); for (let i = 0; i < d.length; i += 4) seen.add(d.slice(i, i + 3).join()); return [...seen];
        }
    };
}
async function phoneCheck(base) {
    const size = { width: 393, height: 760 }; let run, shot, close;
    if (engine) {
        const browser = await require('playwright')[engine].launch(); close = () => browser.close();
        const page = await browser.newPage({ viewport: size }); await page.goto(base + '?phone');
        run = code => page.evaluate(code); shot = async () => (await page.screenshot()).toString('base64');
    } else {
        const page = await openChrome({ bin: chrome, graphics: 'angle', flags: ['--hide-scrollbars', '--force-color-profile=srgb', '--explicitly-allowed-ports=' + new URL(base).port] }); close = page.close;
        await page.send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1, mobile: false }); await page.navigate(base + '?phone');
        run = code => page.run(code, true); shot = async () => (await page.send('Page.captureScreenshot', { format: 'png' })).data;
    }
    try {
        assert.equal(await run('ready'), 'ok');
        const colours = async (...part) => run(`phone.colours(${JSON.stringify(await shot())}, ${part})`);
        // Behind the clock: what the home page was scrolled past must not show.
        await run('phone.open()'); await run('phone.bare(true)'); const without = await colours(0, 0, 393, 58);
        await run('phone.bare(false)'); const behind = await colours(0, 0, 393, 58);
        assert.ok(without.length > 20, 'The home page is there to be hidden'); assert.deepEqual(behind, ['14,17,23'], 'Nothing of the home page shows behind the clock');
        // Behind the address bar: the slide's colour, also part-way through every change.
        await run('phone.low()'); const seen = new Set();
        for (let slide = 2; slide <= 7; slide++) {
            assert.ok(await run('phone.half()') > 0, 'Slide ' + slide + ' fades to its colour'); const [on, below] = [await colours(2, 300, 8, 60), await colours(2, 660, 8, 60)];
            assert.deepEqual([on.length, below], [1, on], 'Slide ' + slide + ' and the strip below it change together');
            seen.add(on[0]); await run('phone.done()'); seen.add((await colours(2, 300, 8, 60))[0]);
        }
        assert.ok(seen.size > 9, 'The pictures were taken during the changes: ' + seen.size);
    } finally { await close(); }
    console.log('PASS: on a phone nothing shows behind the clock, and the colour behind the address bar changes with the slide' + (engine ? ' (' + engine + ')' : ''));
}

(async () => {
    const server = http.createServer((request, response) => {
        const url = new URL(request.url, 'http://localhost'), file = path.join(root, url.pathname);
        let body, type = 'text/html';
        if (url.pathname === '/' && url.search === '?phone') body = `<!doctype html><meta charset="utf-8"><body><script>${WAITS}(${phoneTools})(); window.ready = (${driver})(true).then(() => 'ok', e => e.stack);</script>`;
        else if (url.pathname === '/') body = `<!doctype html><meta charset="utf-8"><pre id="results">RUNNING</pre><script>${WAITS}(${driver})().then(r => { results.textContent = JSON.stringify(r).replace(/</g, '\\\\u003c'); }, e => { results.textContent = 'FAILED ' + e.stack; }).finally(() => { document.querySelectorAll('iframe').forEach(f => f.remove()); document.title = 'done'; });</script>`;
        else if (url.pathname === '/js/net/net.js') { body = net; type = 'text/javascript'; }
        else if (url.pathname === '/js/net/monitor.mjs') { body = monitor; type = 'text/javascript'; }
        else if (/^\/(index\.html|games\/|js\/|css\/|docs\/analytics\/|favicon)/.test(url.pathname) && file.startsWith(root) && fs.existsSync(file)) {
            body = fs.readFileSync(file); type = TYPES[path.extname(file)] || 'application/octet-stream';
            if (type === 'text/html') body = body.toString().replace(/<head>/, '<head>' + clock).replace(/<link rel="(?:preconnect|modulepreload)"[^>]*>/g, '');
        } else { response.writeHead(404); response.end(); return; }
        response.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(body);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    if (process.argv.includes('--phone')) { try { await phoneCheck('http://127.0.0.1:' + server.address().port + '/'); } finally { server.closeAllConnections(); server.close(); } return; }
    let dom;
    try {
        const port = server.address().port;
        dom = await dumpPage({ bin: chrome, flags: ['--explicitly-allowed-ports=' + port], url: 'http://127.0.0.1:' + port + '/', budget: 60000 });
    } finally {
        server.close();
    }
    const text = dom.match(/<pre id="results">([\s\S]*?)<\/pre>/)?.[1];
    assert.ok(text?.startsWith('{'), (text || dom).slice(0, 1500));
    const r = JSON.parse(text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.members, [['# 管理員（1）', 'Sample Admin:管理員（你）', '# VIP（1）', 'Sample VIP:vip', '# 一般會員（1）', 'player@example.com:member'], ['# VIP（1）', 'Sample VIP:vip'], [], true, 6, ['# 管理員（1）', 'Sample Admin:管理員（你）'],
        ['所有身分（3）', '管理員（1）', 'VIP（1）', '一般會員（1）']]);
    assert.deepEqual(r.ask, [true, '把 Pat <i> 從「一般會員」改成「VIP」？', 'member'], 'Nothing changes before it is confirmed');
    assert.deepEqual(r.cancelled, [false, ['# 管理員（1）', 'Boss:管理員（你）', '# 一般會員（1）', 'Pat <i>:member'], 0]);
    assert.deepEqual(r.role, ['已把 Pat <i> 改成「VIP」。', ['# 管理員（1）', 'Boss:管理員（你）', '# VIP（1）', 'Pat <i>:vip'], [['p', 'vip']]]);
    assert.match(r.means, /管理員可以/); assert.deepEqual(r.refused, [['# 管理員（1）', 'Boss:管理員（你）', '# VIP（1）', 'Pat <i>:vip'], 1], 'A refused change leaves the role as it was');
    assert.deepEqual(r.banner, [[false, 0, 0], [true, 0, 0], [false, 1, 1]]);
    assert.deepEqual(r.year, [true, 'Your 2026 recap is here', '2026']);
    const invites = ['2026 年度回顧來了', '有帳號的話，登入就能看你的這一年。還沒有？現在加入，明年就有你的份。'];
    assert.deepEqual([r.guestBanner[0], r.guestBanner[2]], [invites, invites], 'Signed out the banner invites');
    assert.ok(r.guestBanner[1][1] && r.guestBanner[1][1] !== invites[1], 'A member is not invited');
    assert.deepEqual(r.menu, [true, '2026 年度回顧', 1, true], 'The menu takes over from the banner');
    assert.deepEqual([r.sameDay, r.off], [1, 1]); assert.equal(r.finalReads, 1);
    assert.deepEqual([r.birthday.at(-1), r.noBirthday], [{ birthday: true }, { birthday: false }], 'Only whether a birthday is set leaves the profile');
    assert.deepEqual(r.name, ['Ann <b>，這是你的年度回顧', 0], 'The name is text, never markup');
    assert.deepEqual(r.december, [1, 0], 'Live numbers while the year runs');
    assert.deepEqual(r.taps, [2, 1]);
    assert.match(r.english, /year in review/);
    assert.deepEqual(r.picture, [1080, 1350]);
    assert.deepEqual(r.save, ['gamebox-2026-recap.png', '_self', null, '圖片已存到下載項目', 'files']);
    assert.deepEqual(r.shared.slice(0, 2), ['image/png', true]);
    assert.match(r.shared[2], /一筆畫職人[\s\S]*https:\/\/gamebox-play\.pages\.dev\/$/);
    assert.equal(r.again, 1);
    assert.deepEqual([Object.keys(r.siteShared[0]), r.siteShared[0].url, r.siteShared[1]], [['text', 'url'], 'https://gamebox-play.pages.dev/', '']);
    assert.match(r.invite[0], /GameBox[\s\S]*https:\/\/gamebox-play\.pages\.dev\/$/);
    assert.ok(r.invite[1].includes('複製好了')); assert.deepEqual(r.inviteTask, r.invite);
    assert.deepEqual(r.snapshot, [[[2026, 'u1', true]], { zip: { s: 7, t: 500, e: 4 } }, 1, Date.UTC(2026, 9, 20), 1]);
    assert.deepEqual(r.kept, [1, 1], 'The final copy is written once');
    assert.equal(r.solves, '3');
    assert.equal(r.reads, 0, 'Nothing is read before signing in');
    assert.deepEqual(r.unsure, ['', true, true, '', true, false, true], 'Nothing wrong is said before the account has answered');
    assert.deepEqual(r.enters, ['recap-in', 'recap-in', 'recap-in'], 'The sign-in screen comes in like a slide: title, line and button');
    assert.deepEqual(r.heard, [false, false, true, false, 'true', '打開音樂', false, true, 'false']);
    assert.deepEqual(r.float, [true, 1, '關閉', true, '/index.html', false, true], 'Over the home page: music with the first slide, silent when muted');
    assert.equal(r.above, 'rgb(14, 17, 23) 0px -200px 0px 0px', 'Nothing of the home page shows behind an iPhone\'s clock');
    assert.deepEqual(r.under, [true, true, 'absolute', 200, 'rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)'], 'The colour behind an iPhone address bar is the slide\'s own');
    assert.deepEqual(r.quiet, [true, false, false], 'No switch before the slides, and a muted site stays silent');
    assert.deepEqual(r.closed, [true, 0]);
    assert.deepEqual(r.refusedOwn, [0, 0], 'Members and guests are not let in early');
    assert.deepEqual(r.own, [true, '返回後台', '../docs/analytics/preview.html#recap', 1, 0]);
    assert.deepEqual(r.silent, ['讀取中…', '讀取中…', '', '讀取中…', '正常'], 'The admin panel shows each part as soon as its answer is in');
    assert.deepEqual(r.ownLink, [false, '先看我的回顧', '../../games/recap.html?own']);
    assert.deepEqual([r.link, r.hash], ['../index.html#personalization', '']);
    assert.deepEqual(r.views, ['view-overview filters', 'view-games filters', 'view-members', 'view-system', 'view-recap']);
    assert.equal(r.tops, 1, 'The panels start at one height in every section');
    assert.deepEqual(r.viewKey, ['view-system', '#system', '4'], 'One full quota, one failed deploy, two kinds of errors');
    assert.deepEqual(r.panel, ['範例會員，這是你的年度回顧', true, true, '什麼都最多的人']); assert.match(r.fine, /自動產生.*偷看.*AI/);
    assert.match(r.how, /最大的數字.*不是某一位會員/);
    assert.deepEqual(r.list, [20, 2, false, false], 'Seven samples from statistics and thirteen made up; no member');
    assert.deepEqual([r.parts, r.dates], [[[true, false, false], [false, true, false], [false, false, true]], [true, true]]);
    assert.deepEqual(r.words, [true, 10, true, 0]);
    assert.deepEqual(r.next, [[false, true], [true, false]]); assert.match(r.nextCopy, /2027 年度回顧[\s\S]*Next year’s recap[\s\S]*5\. /);
    assert.deepEqual(r.release, [['未上線', true, true], [false, false], ['預計上線', '2026/12/31 到 2027/1/31 開放給會員，台北時間。首頁橫幅放到 2027/1/15，之後收進左側選單。', true], [false, '橫幅的最後一天要在開始和結束日期之間。'], '2027-01-31', [false, '這份是 2026 年的內容，只能開放到 2027/6/30。2027 年的回顧要先照下面的清單做好。']]);
    assert.equal(r.framesBefore, 0, 'No slides are built before they are asked for');
    assert.deepEqual([r.large, r.back], [[2], [true, true]]);
    console.log('PASS: year recap banner dates, slides, language, music, opening over the home page, sharing, new-year snapshot, sign-in, failure, closing, the birthday reminder, the admin panel and member roles');
})().catch(error => { console.error(error); process.exit(1); });
