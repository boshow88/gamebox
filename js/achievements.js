/**
 * Achievements of every game: the one list of them, whether each is earned, and how they
 * are shown. The launcher ("Records & achievements", Achievements) and the games that have some load it.
 *
 *   GameBoxAchievements.games()          ids of the games with something to show, in order
 *   GameBoxAchievements.list(game)       [{ id, name, how, got, soon }]
 *   GameBoxAchievements.count(game)      '1 / 2': earned, of those within reach; of every game without one
 *   GameBoxAchievements.latest()         { game, id } of the last one earned on this device, or null
 *   GameBoxAchievements.has(game, id)
 *   GameBoxAchievements.earn(game, id)   true the first time; keeps it and syncs
 *   GameBoxAchievements.name(game, id)   in the page's language
 *   GameBoxAchievements.all, badge(game, id)   the whole list as written and a picture's address: the admin panel
 *   GameBoxAchievements.view(game)       the wall of badges as an element
 *   GameBoxAchievements.won(game, ids)   HTML for a results panel: badges just earned
 *   GameBoxAchievements.mount(game, before)   the trophy in a game page's top bar
 *
 * Every achievement has a badge of its own, js/games/<game>/badges/<id>.svg, drawn for it.
 *
 * An earned achievement is `ach_<id>` 1 among the game's bests (arcadeGames:scores:<game>),
 * so js/cloud-sync.js carries it to the account like any best. Never rename an id without a
 * record migration there. Adding a game: docs/DEV.md, "Achievements".
 */
(function (global) {
    'use strict';

    // Each language: its name, then how to earn it, shown when the badge is pointed at or tapped. In the order a player meets them.
    // `soon`: not in players' reach yet. Only its badge's outline, lit in its colours, shows: to
    // look forward to without telling what it is. It is not counted unless already earned (administrators and VIPs meet it early).
    const GAMES = {
        'sleigh': [
            { id: 'dragon', en: ['Ice Dragon', 'Defeat the boss of night one'], zh: ['冰龍', '擊敗第一夜的王'] },
            { id: 'night1', en: ['Night one', 'To dawn in a single run'], zh: ['第一夜', '一次飛到天亮'] },
            { id: 'phoenix', soon: true, en: ['Frost Phoenix', 'Defeat the boss of night two'], zh: ['冰鳳凰', '擊敗第二夜的王'] },
            { id: 'night2', soon: true, en: ['Night two', 'To dawn in a single run'], zh: ['第二夜', '一次飛到天亮'] },
            { id: 'queen', soon: true, en: ['Ice Queen', 'Defeat the boss of night three'], zh: ['冰女', '擊敗第三夜的王'] },
            { id: 'night3', soon: true, en: ['Night three', 'To dawn in a single run'], zh: ['第三夜', '一次飛到天亮'] },
            { id: 'santa', soon: true, en: ['Mad Santa No. 2', 'Defeat the boss of the final night'], zh: ['瘋狂聖誕老人2號', '擊敗最終夜的王'] },
            { id: 'final', soon: true, en: ['Final night', 'To dawn in a single run'], zh: ['最終夜', '一次飛到天亮'] },
        ],
        'prime-zuma': [
            { id: 'world1', en: ['World one', '1-1 to 1-6'], zh: ['第一世界', '1-1～1-6'] },
            { id: 'world2', en: ['World two', '2-1 to 2-6'], zh: ['第二世界', '2-1～2-6'] },
            { id: 'world3', en: ['World three', '3-1 to 3-6'], zh: ['第三世界', '3-1～3-6'] },
            { id: 'world4', en: ['World four', '4-1 to 4-6'], zh: ['第四世界', '4-1～4-6'] },
            { id: 'world5', en: ['World five', '5-A to 5-D'], zh: ['第五世界', '5-A～5-D'] },
            { id: 'endless100k', en: ['Six Figures', '100,000 in one endless run'], zh: ['十萬火急', '無盡單場10萬分'] },
            { id: 'everywhere', en: ['Thirty-Six Ways', '4 styles on 9 boards'], zh: ['三十六計', '4種玩法×9個場地'] },
            { id: 'styles100k', en: ['Clean Sweep', '100,000 in each style'], zh: ['四大皆空', '四種玩法各10萬分'] },
            { id: 'prime', en: ['The Chosen Prime', 'A prime score over 100,000'], zh: ['天選之質', '10萬分以上的質數'] },
            { id: 'endless1m', en: ['No End in Sight', '1,000,000 in one endless run'], zh: ['永無止境', '無盡單場100萬分'] },
        ],
    };
    const WORDS = { en: { title: 'Achievements', close: 'Close', got: 'Earned', not: 'Not earned yet', next: 'Show more', back: 'Show previous', soon: 'Stay tuned', won: 'New achievement' }, zh: { title: '成就', close: '關閉', got: '已取得', not: '尚未取得', next: '往右看更多', back: '往左看', soon: '敬請期待', won: '新成就' } };
    const HERE = document.currentScript ? document.currentScript.src : '';
    const badge = (game, id) => new URL('games/' + game + '/badges/' + id + '.svg', HERE || location.href).href;
    // lucide: trophy, x, chevron-right, chevron-left
    const ICONS = {
        trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
        x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
        next: '<path d="m9 18 6-6-6-6"/>',
        back: '<path d="m15 18-6-6 6-6"/>',
    };

    const language = () => (/^zh/i.test(document.documentElement.lang) ? 'zh' : 'en');
    const word = key => WORDS[language()][key];
    const LATEST = 'gamebox:latest-achievement';
    const storeKey = game => 'arcadeGames:scores:' + game;
    function stored(game) {
        let data = null;
        try { data = JSON.parse(localStorage.getItem(storeKey(game))); } catch (e) { /* blocked or damaged: nothing earned */ }
        data = data || { best: {}, recent: [] };
        data.best = data.best || {};
        return data;
    }

    function has(game, id) { return stored(game).best['ach_' + id] > 0; }
    function earn(game, id) {
        const data = stored(game);
        if (data.best['ach_' + id] > 0) return false;
        data.best['ach_' + id] = 1;
        try { localStorage.setItem(storeKey(game), JSON.stringify(data)); } catch (e) { return false; }
        try { localStorage.setItem(LATEST, game + '/' + id); } catch (e) { /* only picks a picture */ }
        if (global.CloudSync) global.CloudSync.sync();
        return true;
    }
    // Earned elsewhere or by another account here: the last in the list this player has.
    function latest() {
        let kept = null;
        try { kept = localStorage.getItem(LATEST); } catch (e) { /* blocked */ }
        const got = Object.keys(GAMES).flatMap(game => list(game).filter(a => a.got).map(a => ({ game, id: a.id })));
        return got.find(a => a.game + '/' + a.id === kept) || got.pop() || null;
    }
    function list(game) {
        const best = stored(game).best;
        return (GAMES[game] || []).map(a => ({ id: a.id, soon: !!a.soon, name: a[language()][0], how: a[language()][1], got: best['ach_' + a.id] > 0 }))
            .map(a => Object.assign(a, { soon: a.soon && !a.got }));
    }
    function name(game, id) { const a = (GAMES[game] || []).find(entry => entry.id === id); return a ? a[language()][0] : id; }

    function part(tag, className, text) {
        const node = document.createElement(tag);
        node.className = className;
        if (text != null) node.textContent = text;
        return node;
    }
    function icon(which) {
        const node = part('span', 'ach-icon');
        node.setAttribute('aria-hidden', 'true');
        node.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICONS[which] + '</svg>';
        return node;
    }
    function picture(game, id) {
        const img = document.createElement('img');
        img.className = 'ach-badge'; img.src = badge(game, id); img.alt = ''; img.width = img.height = 120; img.draggable = false;
        return img;
    }
    function outline(game, id) {
        const node = part('span', 'ach-badge ach-outline'), cut = part('span', 'ach-cut'), light = picture(game, id);
        light.className = 'ach-light';
        cut.style.setProperty('--badge', 'url("' + light.src + '")');
        cut.append(light); node.append(cut);
        return node;
    }
    // One row a game: badges and their spacing never change size, the width only decides how many
    // whole ones are in view. The rest are a swipe or an arrow away.
    function row(wall) {
        const node = part('div', 'ach-row'), arrows = ['back', 'next'].map(way => {
            const button = part('button', 'ach-arrow ' + way);
            button.type = 'button'; button.hidden = true; button.setAttribute('aria-label', word(way)); button.append(icon(way));
            // To a whole badge, also when pressed again while the row is still moving.
            button.addEventListener('click', () => {
                const step = wall.children[1].offsetLeft - wall.children[0].offsetLeft, page = Math.round(wall.clientWidth / step);
                wall.scrollTo({ left: (Math.round(wall.scrollLeft / step) + (way === 'next' ? page : -page)) * step, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
            });
            return button;
        });
        const update = () => {
            const more = [wall.scrollLeft > 2, wall.scrollLeft + wall.clientWidth < wall.scrollWidth - 2], focus = arrows.indexOf(document.activeElement);
            arrows.forEach((button, i) => { button.hidden = !more[i]; });
            // An arrow that has done its work hands the keyboard to the other.
            if (focus !== -1 && !more[focus] && more[1 - focus]) arrows[1 - focus].focus();
        };
        wall.addEventListener('scroll', update, { passive: true });
        new ResizeObserver(update).observe(wall);
        node.append(wall, ...arrows);
        return node;
    }
    // How to earn it: over a badge while the mouse or the keyboard is on it. A click, tap or Enter hands the
    // badge to `choose`; without one a tap shows the tip, until the next.
    // It hangs on `node`, the box around the wall, as the wall cuts off what sticks out, and stays between its ends.
    function tips(node, wall, which, choose) {
        const tip = part('span', 'ach-tip');
        let on = null, touch = false;
        tip.hidden = true; tip.setAttribute('aria-hidden', 'true');   // a screen reader has it with the name
        const place = () => {
            if (!on) return;
            const r = on.getBoundingClientRect(), w = wall.getBoundingClientRect(), n = node.getBoundingClientRect(), middle = r.left + r.width / 2 - n.left;
            tip.hidden = r.left < w.left - 1 || r.right > w.right + 1;
            const left = Math.max(0, Math.min(n.width - tip.offsetWidth, middle - tip.offsetWidth / 2));
            tip.style.bottom = n.bottom - r.top - 1 + 'px'; tip.style.left = left + 'px'; tip.style.setProperty('--at', middle - left + 'px');
        };
        const elsewhere = e => { if (!on || !on.contains(e.target)) show(null); };
        const show = li => {
            on = li; tip.hidden = !li;
            document.removeEventListener('pointerdown', elsewhere, true);
            if (!li) return;
            tip.textContent = li.querySelector('.ach-how').textContent;
            place();
            document.addEventListener('pointerdown', elsewhere, true);
        };
        const at = e => e.target.closest(which);
        wall.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') show(at(e)); });
        wall.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') show(null); });
        wall.addEventListener('pointerdown', e => { touch = e.pointerType !== 'mouse'; });
        wall.addEventListener('click', e => {
            if (choose && at(e)) { show(null); choose(at(e)); } else if (touch) show(at(e) === on ? null : at(e));
        });
        wall.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) show(at(e)); });
        wall.addEventListener('focusout', () => show(null));
        wall.addEventListener('scroll', place, { passive: true });
        node.append(tip);
    }
    // A badge up close: it lifts off the wall to the middle of the screen, with its name and how to earn it.
    // The next click anywhere, or Esc, puts it back where it was.
    let near = null, putBack = null;
    function zoom(game, a, li) {
        if (near && near.isConnected) return;
        const layer = part('dialog', 'ach-near' + (a.got ? ' got' : '')), shade = part('div', 'ach-near-shade'), art = picture(game, a.id);
        const words = part('div', 'ach-near-words'), title = part('strong', 'ach-near-name', a.name), how = part('span', 'ach-near-how', a.how), from = li.querySelector('.ach-badge');
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
        title.id = 'ach-near-name'; how.id = 'ach-near-how'; art.decoding = 'sync';
        layer.setAttribute('aria-labelledby', title.id); layer.setAttribute('aria-describedby', how.id);
        words.append(title, how); layer.append(shade, art, words);
        // From here to there, wherever the wall's own badge is by then.
        const home = () => {
            const r = from.getBoundingClientRect(), x = art.offsetLeft + art.offsetWidth / 2, y = art.offsetTop + art.offsetHeight / 2;
            return `translate(${r.left + r.width / 2 - x}px, ${r.top + r.height / 2 - y}px) scale(${r.width / art.offsetWidth})`;
        };
        const move = (node, frames, duration, easing) => node.animate(frames, { duration: still ? 0 : duration, easing, fill: 'both' });
        const ring = li.matches(':focus-visible');   // the keyboard was on it
        let leaving = false;
        putBack = () => {
            if (leaving) return;
            leaving = true;
            const now = getComputedStyle(art).transform, faint = [shade, words].map(node => getComputedStyle(node).opacity);
            [shade, words].forEach((node, i) => move(node, [{ opacity: faint[i] }, { opacity: 0 }], i ? 110 : 240, 'ease-out'));
            move(art, [{ transform: now }, { transform: home() }], 260, 'cubic-bezier(0.4, 0, 0.2, 1)').onfinish = () => layer.close();
        };
        // The second half of a double click is not a wish to close it.
        layer.addEventListener('click', e => { if (e.detail < 2) putBack(); });
        layer.addEventListener('cancel', e => { e.preventDefault(); putBack(); });
        layer.addEventListener('close', () => { near = null; from.style.visibility = ''; layer.remove(); /* faded already */ if (!ring) li.blur(); });   // iPhone would frame it
        near = layer;
        li.closest('.ach-view').append(layer);
        layer.showModal();
        from.style.visibility = 'hidden';
        move(shade, [{ opacity: 0 }, { opacity: 1 }], 240, 'ease-out');
        move(words, [{ opacity: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1 }], 380, 'ease-out');
        move(art, [{ transform: home() }, { transform: 'none' }], 420, 'cubic-bezier(0.2, 1.2, 0.35, 1)');
    }
    function view(game) {
        const node = part('div', 'ach-view'), wall = part('ul', 'ach-wall');
        node.dataset.game = game;
        list(game).forEach(a => {
            const li = part('li', 'ach' + (a.got ? ' got' : a.soon ? ' soon' : ''));
            li.append(a.soon ? outline(game, a.id) : picture(game, a.id), part('span', 'ach-name', a.soon ? word('soon') : a.name));
            if (!a.soon) {
                li.append(part('span', 'ach-how', a.how), part('span', 'ach-state', word(a.got ? 'got' : 'not')));
                li.tabIndex = 0;
            }
            wall.append(li);
        });
        const line = row(wall);
        const all = list(game);
        tips(line, wall, '.ach:not(.soon)', global.HTMLDialogElement && (li => zoom(game, all[[...wall.children].indexOf(li)], li)));   // no <dialog> before Safari 15.4
        node.append(line);
        return node;
    }
    function count(game) { const all = (game ? [game] : Object.keys(GAMES)).flatMap(list).filter(a => !a.soon); return all.filter(a => a.got).length + ' / ' + all.length; }
    function won(game, ids) {
        const node = part('span', 'ach-won');
        ids.forEach(id => {
            const one = part('span', 'ach-won-one'), text = part('strong', 'ach-won-name', name(game, id));
            one.append(picture(game, id), part('span', 'ach-won-new', word('won')), text);
            node.append(one);
        });
        return ids.length ? node.outerHTML : '';
    }

    // A game page's dialog. While it is up the page's own shortcuts sleep: this file loads
    // before the games, so this listener comes before theirs. Esc still closes it.
    let shown = null;
    // The same goes for the homepage's dialog behind a badge up close.
    window.addEventListener('keydown', e => {
        const up = near && near.isConnected, press = e.key === 'Enter' || e.key === ' ', li = press && !up && e.target.matches && e.target.matches('.ach-view .ach') && e.target;
        if (shown || up || li) e.stopImmediatePropagation();
        if (!(press && up) && !li) return;
        e.preventDefault();
        if (!e.repeat) { if (up) putBack(); else li.click(); }
    }, true);
    function open(game, onClose) {
        const dialog = document.createElement('dialog');
        if (shown || !dialog.showModal) return;
        const card = part('div', 'ach-card'), head = part('div', 'ach-head'), title = part('h2', 'ach-title', word('title')), close = part('button', 'ach-close');
        title.id = 'ach-title';
        close.type = 'button'; close.setAttribute('aria-label', word('close')); close.append(icon('x'));
        head.append(title, part('span', 'ach-count', count(game)), close);
        card.append(head, view(game));
        card.style.setProperty('--many', Math.min(8, list(game).length));   // no wider than its row
        dialog.className = 'ach-dialog';
        dialog.setAttribute('aria-labelledby', title.id);
        dialog.append(card);
        close.addEventListener('click', () => dialog.close());
        dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
        dialog.addEventListener('close', () => { shown = null; Promise.allSettled(dialog.getAnimations().map(a => a.finished)).then(() => dialog.remove()); if (onClose) onClose(); });
        shown = dialog;
        document.body.append(dialog);
        dialog.showModal();
    }
    // The trophy sits with the sound and language controls: the one place every game page has.
    // Call it once the page is parsed. `before` runs first, e.g. to pause the run.
    function mount(game, before) {
        const button = part('button', 'sound-toggle ach-open'), next = document.getElementById('sound-toggle') || document.getElementById('lang-toggle');
        if (!next) return null;
        button.type = 'button'; button.setAttribute('aria-haspopup', 'dialog'); button.append(icon('trophy'));
        const label = () => { button.title = word('title'); button.setAttribute('aria-label', word('title')); };
        label();
        new MutationObserver(label).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
        next.before(button);
        const bar = button.closest('.game-topbar');
        if (bar) bar.classList.add('has-achievements');
        // Enter and Space press the button; they must not also start a run.
        button.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });
        button.addEventListener('click', e => {
            const pointer = e.detail > 0;
            if (before) before();
            // After a click or tap the keys go back to the game, not to this button.
            open(game, () => { if (pointer) button.blur(); });
        });
        return button;
    }

    global.GameBoxAchievements = { games: () => Object.keys(GAMES).filter(game => list(game).length), list, count, latest, has, earn, name, view, tips, won, mount, badge, all: GAMES };
})(window);
