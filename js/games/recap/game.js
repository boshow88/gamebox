/* The year recap page: signs the member in, gets their numbers and shows the slides. */
(function () {
    'use strict';
    var R = window.GameBoxRecap, S = window.GameBoxRecapStory;
    var TEXT = {
        zh: { page: R.YEAR + ' 年度回顧 · GameBox', home: '返回首頁', panel: '返回後台', close: '關閉', lang: 'EN', mute: '關掉音樂', unmute: '打開音樂', next: '下一頁', back: '上一頁',
            loading: ['正在幫你回顧這一年', '別緊張，馬上就好。'],
            signin: ['先登入，我們才知道你是誰', '回顧是用你帳號裡的遊玩紀錄做的，只有你看得到。'], signinButton: '以 Google 登入',
            failed: ['紀錄暫時拿不到', '可能是網路不順，等一下再試一次。'], retry: '再試一次',
            closed: ['現在沒有年度回顧', '開放的時候，首頁會通知你。'],
            share: '分享圖片', save: '存圖片', site: '分享網站', invited: '邀請文字和網址複製好了，貼給朋友吧', again: '再看一次', copied: '圖片已存，文字和網址也複製好了', saved: '圖片已存到下載項目', photo: '點「儲存影像」就會存進相簿', hold: '長按上面的圖片就能存', noPicture: '圖片做不出來，先截圖頂著用吧', cardAlt: function (c) { return '分享圖片：' + c.name + '，' + c.award; } },
        en: { page: R.YEAR + ' Recap · GameBox', home: 'Home', panel: 'Admin', close: 'Close', lang: '中文', mute: 'Turn the music off', unmute: 'Turn the music on', next: 'Next', back: 'Back',
            loading: ['Looking back at your year', 'Don’t be nervous. Almost done.'],
            signin: ['Sign in so we know who you are', 'The recap is made from your own account’s play records. Only you can see it.'], signinButton: 'Sign in with Google',
            failed: ['We couldn’t get your records', 'The connection may be unstable. Try again in a moment.'], retry: 'Try again',
            closed: ['There is no recap right now', 'When it opens, the home page will tell you.'],
            share: 'Share', save: 'Save', site: 'Share site', invited: 'Invitation and link copied. Paste it to a friend', again: 'Watch again', copied: 'Picture saved; text and link copied', saved: 'Picture saved to your downloads', photo: 'Tap “Save Image” to put it in your photos', hold: 'Press and hold the picture above to save it', noPicture: 'The picture didn’t work out. A screenshot will have to do', cardAlt: function (c) { return 'Share picture: ' + c.name + ', ' + c.award; } },
    };
    var INK = '#1b1033', PAPER = '#fff8e7';
    var COLORS = { intro: ['#ffd23f', INK], time: ['#ff8a5c', INK], type: ['#5ce1c3', INK], mystery: ['#35215c', PAPER], records: ['#8fb8ff', INK], next: ['#f6eedc', INK], share: ['#ffb3cf', INK], gate: ['#ffd23f', INK] };
    var GAME_COLORS = { 'trash-toss': '#b9e34d' };      // its own grey reads as switched off at this size
    var ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
    var $ = function (id) { return document.getElementById(id); };
    var root = $('recap'), slide = $('recap-slide');
    var locale = 'en', input = null, story = null, index = 0, gate = 'opening', picture = null, drawing = null, failTimer = null;
    var OWN = /[?&]own\b/.test(location.search), fromPanel = false;
    // Set when this page floats over the home page or the admin panel (overlay.js): { sound, close, paint, leave }.
    var over = null;
    try { over = (window.frameElement && window.frameElement.recap) || null; } catch (e) { /* framed by another site */ }
    var SITE = window.GameBoxShare.SITE;

    function readLocale() {
        var saved = null;
        try { saved = JSON.parse(localStorage.getItem('gamebox:lang')); } catch (e) { /* no storage */ }
        return saved === 'zh' || saved === 'en' ? saved : /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
    }
    function node(tag, name, text) { var n = document.createElement(tag); if (name) n.className = name; if (text) n.textContent = text; return n; }
    function button(text, name, run) { var b = node('button', 'recap-button' + (name ? ' ' + name : ''), text); b.type = 'button'; b.addEventListener('click', run); return b; }
    // Dark or light text, whichever reads better on a game's own colour.
    function inkOn(hex) {
        var c = [1, 3, 5].map(function (i) { var v = parseInt(hex.substr(i, 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
        return .2126 * c[0] + .7152 * c[1] + .0722 * c[2] > .22 ? INK : PAPER;
    }
    function game(id) { return window.GameBoxStatsModel.GAMES.filter(function (g) { return g.id === id; })[0]; }
    function paint(colors) { root.style.setProperty('--bg', colors[0]); root.style.setProperty('--ink', colors[1]); if (over) over.paint(colors[0]); }

    // 'opening': whose recap this is, or whether there is one, is not known yet, so it says nothing
    // that may turn out wrong. Over the home page there is one, and the device remembers its member.
    function firstGate() {
        var scope = null;
        try { scope = localStorage.getItem('arcadeGames:activeScope'); } catch (e) { /* no storage */ }
        return over && scope && scope !== 'guest' ? 'loading' : 'opening';
    }
    function renderGate() {
        var t = TEXT[locale], copy = t[gate];
        paint(COLORS.gate); $('recap-nav').hidden = true; $('recap-progress').replaceChildren();
        slide.className = 'recap-slide' + (copy ? ' is-in' : '');      // its words come in as a slide's do
        if (!copy) { slide.replaceChildren(node('span', 'recap-opening')); return; }
        slide.replaceChildren(node('h1', 'recap-title', copy[0]), node('p', 'recap-line', copy[1]));
        if (gate === 'signin') slide.append(button(t.signinButton, '', function () {
            Promise.resolve(window.ArcadeAuth.signInGoogle()).catch(function (error) { console.warn('[GameBox] Sign-in:', error && error.code); });
        }));
        if (gate === 'failed') slide.append(button(t.retry, '', function () { location.reload(); }));
    }
    function copy(text) { return navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error('recap/clipboard')); }
    // Recommend the site itself.
    function invite(status) {
        var t = TEXT[locale];
        window.GameBoxShare.site(story.card.invite).then(function (how) { if (how !== 'shared') status.textContent = how === 'copied' ? t.invited : SITE; });
    }
    // iPhones and iPads (which say Macintosh): a download there goes to Files or opens the bare
    // picture; the way into Photos is the share sheet with nothing but the picture.
    function onApple() { return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
    function shareView(t) {
        var img = node('img', 'recap-card'), status = node('p', 'recap-note');
        img.alt = t.cardAlt(story.card); status.setAttribute('role', 'status');
        var message = story.card.text + '\n' + SITE;
        function save() {
            var only = { files: [picture.file] };
            if (!onApple()) { var a = node('a'); a.href = picture.url; a.download = picture.file.name; a.target = '_self'; a.click(); status.textContent = t.saved; return; }
            if (!navigator.canShare || !navigator.canShare(only)) { status.textContent = t.hold; return; }
            status.textContent = t.photo;
            navigator.share(only).then(function () { status.textContent = ''; }, function (error) { status.textContent = error.name === 'AbortError' ? '' : t.hold; });
        }
        var shareButton = button(t.share, '', function () {
            var data = { files: [picture.file], text: message };
            if (navigator.canShare && navigator.canShare(data)) {
                navigator.share(data).catch(function (error) { if (error.name !== 'AbortError') { if (onApple()) status.textContent = t.hold; else save(); } });
                return;
            }
            save();
            if (!onApple()) copy(message).then(function () { status.textContent = t.copied; }, function () { status.textContent = t.saved; });
        });
        var saveButton = button(t.save, 'is-plain', save);
        shareButton.disabled = saveButton.disabled = true;
        drawing.then(function (made) { picture = made; img.src = made.url; shareButton.disabled = saveButton.disabled = false; },
            function (error) { console.warn('[GameBox] Recap picture:', error); status.textContent = t.noPicture; });
        var actions = node('div', 'recap-actions'); actions.append(shareButton, saveButton, button(t.site, 'is-plain', function () { invite(status); }));
        return [img, actions, status];
    }
    // Drawn as soon as the numbers are in, so it is ready by the last slide: iOS only shares
    // from inside the tap itself.
    function drawPicture() {
        var before = drawing;
        if (before) before.then(function (made) { URL.revokeObjectURL(made.url); }, function () {});
        picture = null;
        drawing = window.GameBoxRecapCard.make(story.card, { bg: '#ffd23f', ink: INK }, SITE.replace(/^https:\/\/|\/$/g, ''));
        drawing.catch(function () { /* reported on the share slide */ });
    }
    function render(focus) {
        var t = TEXT[locale];
        document.title = t.page; document.documentElement.lang = locale === 'zh' ? 'zh-Hant' : 'en';
        $('recap-home').textContent = over ? t.close : fromPanel ? t.panel : t.home; $('recap-lang').textContent = t.lang;
        paintSound();
        if (!story) { renderGate(); return; }
        var s = story.slides[index], last = index === story.slides.length - 1, g = s.game && game(s.game);
        var own = g && (GAME_COLORS[g.id] || g.color);
        paint(s.id === 'game' ? [own, inkOn(own)] : COLORS[s.id]);
        $('recap-progress').replaceChildren.apply($('recap-progress'), story.slides.map(function (_, i) { return node('i', i <= index ? 'is-done' : ''); }));
        $('recap-nav').hidden = false;
        $('recap-back').setAttribute('aria-label', t.back); $('recap-back').disabled = index === 0;
        $('recap-next').setAttribute('aria-label', t.next); $('recap-again').textContent = t.again;
        var parts = [];
        if (g) { var icon = node('div', 'recap-icon'); icon.innerHTML = window.GameBoxStatsModel.iconSvg(g.icon); parts.push(icon); }
        if (s.id !== 'intro' && s.kicker) parts.push(node(s.big || s.title ? 'p' : 'h1', 'recap-kicker', s.kicker));
        if (s.big) parts.push(node('p', 'recap-big' + (s.big.length > (locale === 'zh' ? 6 : 12) ? ' is-long' : ''), s.id === 'intro' ? s.big.replace(/^(..)/, '$1\n') : s.big));
        if (s.title) parts.push(node('h1', 'recap-title', s.title));
        s.lines.forEach(function (line) { parts.push(node('p', 'recap-line', line)); });
        if (s.rows) {
            var rows = node('div', s.id === 'records' ? 'recap-records' : 'recap-stats');
            s.rows.forEach(function (row) { var item = node('div'); item.append(node('b', '', row.value), node('span', '', row.label)); rows.append(item); });
            parts.push(rows);
        }
        if (s.tasks) {
            var list = node('ul', 'recap-tasks');
            s.tasks.forEach(function (task) {
                var item = node('li'), body = node('div', '', task.text);
                if (task.action === 'birthday') { var go = node('a', 'recap-button', task.button); go.href = '../index.html#personalization'; if (over) go.addEventListener('click', function (e) { e.preventDefault(); over.leave(go.href); }); body.append(node('br'), go); }
                if (task.action === 'invite') {
                    var said = node('p', 'recap-note'); said.setAttribute('role', 'status');
                    body.append(node('br'), button(task.button, '', function () { invite(said); }), said);
                }
                item.append(body); list.append(item);
            });
            parts.push(list);
        }
        if (s.id === 'share') parts = parts.concat(shareView(t));
        if (s.note) parts.push(node('p', 'recap-note', s.note));
        if (s.fine) parts.push(node('p', 'recap-fine', s.fine));
        $('recap-again').hidden = !last; $('recap-next').hidden = last;
        slide.className = 'recap-slide is-' + s.id;
        slide.replaceChildren.apply(slide, parts); slide.scrollTop = 0;
        void slide.offsetWidth; slide.classList.add('is-in');
        if (focus) slide.focus({ preventScroll: true });
    }
    function go(step) {
        if (!story) return;
        var to = Math.min(story.slides.length - 1, Math.max(0, index + step));
        if (to !== index) { index = to; render(true); }
    }
    function tell() { story = S.tell(input, locale); index = Math.min(index, story.slides.length - 1); drawPicture(); render(); }
    function show(state) { story = null; gate = state; render(); }
    function start(next, at) { clearTimeout(failTimer); input = next; index = at || 0; tell(); if (over && !muted()) play(); }
    function wait() { clearTimeout(failTimer); failTimer = setTimeout(function () { if (!story && (gate === 'opening' || gate === 'loading')) show('failed'); }, 15000); }
    // The admin panel (viewer.js) frames this page and hands it prepared numbers: no account, no reads.
    function reviewing() { try { return !over && window.parent !== window && !!window.parent.GAMEBOX_RECAP_REVIEW; } catch (e) { return false; } }

    $('recap-back').innerHTML = ARROW.replace('<svg ', '<svg style="transform:scaleX(-1)" '); $('recap-next').innerHTML = ARROW;
    document.documentElement.classList.toggle('is-over', !!over);
    if (over) $('recap-home').addEventListener('click', function (e) { e.preventDefault(); over.close(); });
    $('recap-back').addEventListener('click', function () { go(-1); });
    $('recap-next').addEventListener('click', function () { go(1); });
    $('recap-again').addEventListener('click', function () { go(-index); });
    $('recap-lang').addEventListener('click', function () {
        locale = locale === 'zh' ? 'en' : 'zh';
        try { localStorage.setItem('gamebox:lang', JSON.stringify(locale)); } catch (e) { /* no storage */ }
        if (story) tell(); else render();
    });
    // Floating, the tap that opened the recap already unlocked the sound, so the music comes with the
    // first slide. On this page's own address it needs a tap here: a phone allows no sound before one.
    // The switch is the site's own, so turning it off here silences the games too.
    var MUTE_KEY = 'gamebox:muted', music = window.GameBoxRecapMusic;
    function muted() { try { return /^(1|true)$/.test(localStorage.getItem(MUTE_KEY)); } catch (e) { return false; } }
    function play() { music.start(over && over.sound); }
    function paintSound() {
        var button = $('recap-sound'), off = muted(), label = TEXT[locale][off ? 'unmute' : 'mute'];
        button.hidden = !story; button.classList.toggle('is-muted', off); button.setAttribute('aria-label', label); button.title = label;
    }
    function sing(event) { if (story && !muted() && !(event.target.closest && event.target.closest('a, #recap-sound'))) play(); }
    ['pointerup', 'click', 'keydown'].forEach(function (type) { document.addEventListener(type, sing); });
    $('recap-sound').addEventListener('click', function () {
        var off = !muted();
        try { localStorage.setItem(MUTE_KEY, String(off)); } catch (e) { /* no storage */ }
        if (off) music.stop(); else play();
        paintSound();
    });
    // Tap the slide to move on, its left third to go back; swipes work too. Heard on the whole recap,
    // so the margins beside the slide, up to the screen's edges, count as well.
    var down = null;
    root.addEventListener('pointerdown', function (e) { down = e.isPrimary ? { x: e.clientX, y: e.clientY } : null; });
    root.addEventListener('pointercancel', function () { down = null; });
    root.addEventListener('pointerup', function (e) {
        if (!down || !story || e.target.closest('a, button, img, .recap-bar, .recap-nav')) { down = null; return; }
        var dx = e.clientX - down.x, dy = e.clientY - down.y, box = slide.getBoundingClientRect(); down = null;
        if (String(getSelection())) return;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
        else if (Math.abs(dx) < 10 && Math.abs(dy) < 10) go(e.clientX - box.left < box.width / 3 ? -1 : 1);
    });
    document.addEventListener('keydown', function (e) {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (over && e.key === 'Escape') { over.close(); return; }
        if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1);
    });

    locale = readLocale(); gate = firstGate();
    window.GameBoxRecapPage = { start: start };
    if (reviewing()) { render(); return; }
    render(); wait();
    // recap.html?own, from the admin panel: administrators see their own recap whether or not it is open.
    function isAdmin(N) {
        return new Promise(function (resolve) { N.onAuth(resolve); }).then(function (user) { return !!user && !user.anon && N.isAdmin(); });
    }
    function connect(N) {
        if (!N || !N.ok) { clearTimeout(failTimer); show('failed'); return; }
        N.recaps.release(R.YEAR).then(function (release) {
            var open = R.isOpen(release, Date.now());
            return Promise.resolve(OWN && isAdmin(N)).then(function (admin) {
                if (admin) { fromPanel = true; $('recap-home').href = '../docs/analytics/preview.html#recap'; }
                if (open || admin) begin(N); else { clearTimeout(failTimer); show('closed'); }
            });
        }).catch(function (error) {
            console.warn('[GameBox] Recap dates:', error);
            if (R.previewing()) begin(N); else { clearTimeout(failTimer); show('failed'); }
        });
    }
    function begin(N) {
        var asked = null;
        N.onAuth(function (user) {
            if (!user || user.anon) { asked = null; clearTimeout(failTimer); show('signin'); }
            else if (asked !== user.uid && (gate === 'opening' || gate === 'signin')) { show('loading'); wait(); }
        });
        window.CloudSync.onProfile(function (profile, uid) {
            var user = N.currentUser();
            if (!user || user.uid !== uid || asked === uid) return;
            asked = uid;
            R.load({ profile: profile, user: user, now: Date.now(), readStats: N.memberStats, store: N.recaps }).then(function (numbers) {
                if (asked !== uid) return;
                start({ uid: uid, name: user.name, joined: user.joined, birthday: !!window.GameBoxBirthday.normalizeBirthday(profile && profile.birthday), numbers: numbers });
            }).catch(function (error) { console.warn('[GameBox] Recap:', error); if (asked === uid) { asked = null; show('failed'); } });
        });
    }
    if (window.ArcadeNet) connect(window.ArcadeNet);
    else window.addEventListener('arcade-net-ready', function () { connect(window.ArcadeNet); }, { once: true });
})();
