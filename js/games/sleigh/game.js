/**
 * Sleigh Express — input, HUD and arcade-shell wiring around js/games/sleigh/world.js
 * (simulation, with js/games/sleigh/bosses.js) and js/games/sleigh/gl.js (3D view).
 *
 * The pointer only steers: the sleigh drifts toward the spot the pointer marks in its
 * flying box. Aiming is automatic (the simulation rings a chimney coming into range, or
 * a boss's lit weak point); the player chooses when to shoot, guided by the ring as it
 * shrinks onto the target. Mouse: move to steer, click to shoot. Touch: drag anywhere to
 * steer (relative, so the finger never covers the view), tap to shoot (a second finger
 * throws at once while the first steers).
 * Keyboard: WASD or arrows to steer, Space, Enter or X to shoot.
 *
 * Three stacked canvases: #sky (2D sky, stars, moon, hills), #stage (WebGL world,
 * transparent where nothing is drawn) and #hud (2D hearts, boss bar, lock ring, popups).
 */
(function () {
    'use strict';
    const AC = window.ArcadeCommon, S = window.SleighWorld, B = window.SleighBosses, K = S.constants;
    const GAME_ID = 'sleigh';

    Object.assign(AC.i18n.STRINGS.en, {
        sleighName: 'Sleigh Express',
        sleighIntro: 'One night, five districts. Deliver each district’s presents down the chimneys, dodge everything in the sky, and reach dawn in one piece.',
        sleighStartHintHtml: 'The sleigh flies where you point · click when the ring turns gold · or <kbd>WASD</kbd> and <kbd>Space</kbd>',
        sleighStartHintTouchHtml: 'Drag to steer · tap the screen when the ring turns gold',
        sleighStart: 'Take off',
        sleighDeadTitle: 'The sleigh went down',
        sleighOverMsgHtml: place => `Reached <strong>${place}</strong>`,
        sleighFight: 'Boss',
        sleighFirstWinHtml: name => `<strong>${name} beaten for the first time!</strong>`,
        sleighUnlockHtml: name => `New starting point: <strong>${name}</strong>`,
        sleighGifts: 'Presents',
        sleighDawn: 'Dawn',
        sleighFilled: 'All delivered here!',
        sleighFull: 'Already full',
        sleighHeartLost: 'The heart flew off',
        sleighOverHintHtml: 'Press <kbd>R</kbd> or the button to fly another night.',
        sleighAgain: 'Fly again',
        sleighLeave: 'Exit full screen',
        sleighStage: 'District',
        sleighStages: ['Countryside', 'Forest village', 'Town', 'City', 'Downtown at dawn'],
        sleighBosses: { snowman: 'Giant Snowman', nutcracker: 'Nutcracker Regiment', bear: 'Wind-up Teddy', rival: 'The Black Sleigh', mechSnowman: 'Mech Snowman', dragon: 'Ice Dragon',
            birds: 'Bird Squad', gingerbread: 'Gingerbread Man', yuleCat: 'Yule Cat', mechSoldiers: 'Mech Soldier Squad', mechBirds: 'Mech Bird Squad', icebird: 'Frost Phoenix',
            treant: 'Treant', krampus: 'Krampus', rageCat: 'Raging Yule Cat', mechTeddy: 'Mech Teddy', mechSleigh: 'Mech Sleigh', iceQueen: 'Ice Queen',
            santa2: 'Santa No. 2', dragonPlus: 'Ice Dragon Unleashed', icebirdPlus: 'Frost Phoenix Unleashed', iceQueenPlus: 'Ice Queen Unleashed', crazySanta: 'Mad Santa No. 2' },
        sleighWip: name => `${name} (in the works)`,
        sleighArenas: { lake: 'The frozen lake', canyon: 'The ice crystal canyon', palace: 'The ice palace', northpole: 'The North Pole' },
        sleighNights: 'Which night',
        sleighNight1: 'Night one',
        sleighNight2: 'Night two',
        sleighNight3: 'Night three',
        sleighNight4: 'Final night',
        sleighIntro2: 'The second night: five districts under the aurora, each with its boss, and the Frost Phoenix waiting in its canyon at the end.',
        sleighIntro3: 'The third night: five districts in a blizzard, each with its boss, and the Ice Queen waiting in her palace at the end.',
        sleighIntro4: 'The final night: no districts. Santa No. 2 and the foes he calls up, five fights at the North Pole.',
        sleighClearTitles: ['Dawn: every district delivered!', 'Dawn under the aurora: night two done!', 'Dawn after the blizzard: night three done!', 'Santa No. 2 is beaten: every night done!'],
        sleighNightOpenHtml: name => `<strong>${name} is now open</strong>`,
        sleighNightLocked: { 2: 'Opens once the Ice Dragon on night one is defeated.', 3: 'Opens once the Frost Phoenix on night two is defeated.', 4: 'Opens once the first three nights are complete.' },
        sleighNightWip: 'Under construction.',
        sleighBossDown: name => `${name} defeated!`,
        sleighHit: 'Hit',
        sleighPerfect: 'Perfect',
        sleighRainbow: 'Bullseye',
        sleighLate: 'Too late!',
        sleighEarly: 'Too early!',
        sleighHeal: 'Health back',
        sleighCharge: 'Incoming!',
        sleighBlocked: 'Blocked',
        sleighBeam: 'Ice beam!',
        sleighVolley: 'Presents incoming!',
        sleighNoGl: 'This browser cannot show 3D graphics, so Sleigh Express cannot run here.',
        sleighCanvasLabel: 'Sleigh Express play field',
        sleighHelp1Html: 'The sleigh flies where you point (drag on a phone, <kbd>WASD</kbd> on a keyboard). <strong>The diamond in the middle is you</strong>: only what touches it hits.',
        sleighHelp2Html: 'When a ring closes in, <strong>no need to aim: click or tap anywhere</strong>. It turns from white to green to gold, and rainbow the instant it meets the dashed circle: the truer, the more the presents bar fills. While it is still white is too early: a miss, and you wait for the red arc before throwing again. Grey means something is in the way.',
        sleighHelp3Html: 'Fill the bar to fly on; a boss is hit the same way, on its glowing weak spots. Bumps cost health; after each district and boss a heart waits ahead, as long as you like, but you get one throw: hit it to heal, the truer the more; miss and it flies off (each night’s first heart lets you try again).',
        sleighHelp4Html: 'Every district and boss reached becomes a starting point. Defeating a night’s final boss opens the next night. Tick <strong>Tutorial</strong> before setting off to have each element explained the first time it appears.',
        sleighRestartLoses: 'This flight starts over. Places you have reached stay open.',
        sleighHelp5Html: '<kbd>P</kbd> pause · <kbd>R</kbd> restart · <kbd>M</kbd> mute',
        sleighClickAnywhere: 'Click anywhere',
        sleighTapAnywhere: 'Tap anywhere',
        sleighFrom: 'Start from',
        sleighRestartFrom: 'Restart from',
        sleighFromPrev: 'Earlier starting point',
        sleighFromNext: 'Later starting point',
        sleighLearn: 'Tutorial',
        sleighLearnGo: 'Click to go on',
        sleighLearnGoTouch: 'Tap to go on',
        sleighLearnMove: ['Steering', 'The sleigh flies toward the pointer, faster the further it is from the middle. WASD or the arrow keys work too.'],
        sleighLearnMoveTouch: ['Steering', 'Drag anywhere on the screen like a joystick: the further you drag, the faster the sleigh turns.'],
        sleighLearnYou: ['This is you', 'The diamond in the middle is where the sleigh really is: only what touches it hits you. Anything touching the reindeer at the bottom does not count.'],
        sleighLearnThreat: ['Look out!', 'Red corners: keep flying this way and it will hit you. Move aside and they go away.'],
        sleighLearnRing: ['Throwing presents', 'A ring shows what to throw at: a chimney, a heart or a boss’s weak spot. No need to aim: when the ring closes onto the dashed circle, click anywhere to throw.'],
        sleighLearnRingTouch: ['Throwing presents', 'A ring shows what to throw at: a chimney, a heart or a boss’s weak spot. No need to aim: when the ring closes onto the dashed circle, tap anywhere to throw.'],
        sleighLearnGrades: ['Green, gold, rainbow', 'As the ring closes it turns from white to green, then gold, and flashes rainbow the instant it meets the dashed circle. The truer, the better: more on the presents bar, more health from a heart, more damage to a boss.'],
        sleighLearnEarly: ['Too early', 'Clicking while the ring is still white is a miss, and you must wait for the red arc to wind down before throwing again; misses in a row make the wait longer. A grey ring means something is in the way and will stop the present.'],
        sleighLearnEarlyTouch: ['Too early', 'Tapping while the ring is still white is a miss, and you must wait for the red arc to wind down before throwing again; misses in a row make the wait longer. A grey ring means something is in the way and will stop the present.'],
        sleighLearnGifts: ['Presents bar', 'Every delivery fills the bar at the top right, more for truer throws. Fill it to fly on.'],
        sleighLearnHeart: ['Hearts', 'A heart waits ahead as long as you like: hit its ring to get health back and fly on, the truer the more it heals. You get one throw: too early or too late and it flies off (each night’s first heart lets you try again).'],
        sleighLearnBoss: ['Boss', 'Throw at the ring on its glowing weak spot; the weak spot moves round the boss. Truer hits do more damage.'],
        sleighLearnBossBar: ['Boss health', 'Its health is at the top: empty it to beat the boss. Dodge what it throws!'],
        sleighLearnHurt: ['Health', 'Knocks cost health, and when the bar at the top left runs out the sleigh goes down. A heart comes after every district and every boss.'],
    });
    Object.assign(AC.i18n.STRINGS.zh, {
        sleighName: '雪橇快遞',
        sleighIntro: '一個晚上、五個地區。把每區的禮物送進煙囪、閃開天上的一切，撐到天亮。',
        sleighStartHintHtml: '游標指向哪裡，雪橇就往哪裡飛 · 圈變金色時點擊 · 或用 <kbd>WASD</kbd> 和 <kbd>空白鍵</kbd>',
        sleighStartHintTouchHtml: '拖動轉向 · 圈變金色時點一下畫面',
        sleighStart: '出發',
        sleighDeadTitle: '雪橇墜落了',
        sleighOverMsgHtml: place => `打到<strong>${place}</strong>`,
        sleighFight: '王',
        sleighFirstWinHtml: name => `<strong>第一次打敗${name}！</strong>`,
        sleighUnlockHtml: name => `解鎖出發點：<strong>${name}</strong>`,
        sleighGifts: '禮物',
        sleighDawn: '天亮',
        sleighFilled: '這區送完了！',
        sleighFull: '血量已滿',
        sleighHeartLost: '愛心飛走了',
        sleighOverHintHtml: '按 <kbd>R</kbd> 或按鈕再飛一晚。',
        sleighAgain: '再飛一晚',
        sleighLeave: '離開全螢幕',
        sleighStage: '地區',
        sleighStages: ['鄉間', '森林小村', '小鎮', '城市', '黎明市中心'],
        sleighBosses: { snowman: '巨型雪人', nutcracker: '胡桃鉗士兵隊', bear: '發條泰迪熊', rival: '黑色雪橇', mechSnowman: '機械雪人', dragon: '冰龍',
            birds: '鳥隊', gingerbread: '薑餅人', yuleCat: '聖誕貓', mechSoldiers: '機械士兵隊', mechBirds: '機械鳥隊', icebird: '冰鳳凰',
            treant: '樹妖', krampus: '坎卜斯', rageCat: '狂暴聖誕貓', mechTeddy: '機械泰迪熊', mechSleigh: '機械雪橇', iceQueen: '冰女',
            santa2: '聖誕老人2號', dragonPlus: '強化冰龍', icebirdPlus: '強化冰鳳凰', iceQueenPlus: '強化冰女', crazySanta: '瘋狂聖誕老人2號' },
        sleighWip: name => `${name}（施工中）`,
        sleighArenas: { lake: '冰封湖面', canyon: '冰晶峽谷', palace: '冰之宮殿', northpole: '北極聖誕村' },
        sleighNights: '哪一夜',
        sleighNight1: '第一夜',
        sleighNight2: '第二夜',
        sleighNight3: '第三夜',
        sleighNight4: '最終夜',
        sleighIntro2: '第二夜：極光下的五個地區，每區都有王，最後在冰晶峽谷等著你的是冰鳳凰。',
        sleighIntro3: '第三夜：暴風雪中的五個地區，每區都有王，最後在冰之宮殿等著你的是冰女。',
        sleighIntro4: '最終夜：沒有地區，只有聖誕老人2號和他召喚來的強敵，在北極連打五戰。',
        sleighClearTitles: ['天亮了：全部地區送達！', '極光下天亮了：第二夜完成！', '暴風雪過去了：第三夜完成！', '打倒聖誕老人2號：全部完成！'],
        sleighNightOpenHtml: name => `<strong>${name}已開放</strong>`,
        sleighNightLocked: { 2: '擊敗第一夜的冰龍後開放。', 3: '擊敗第二夜的冰鳳凰後開放。', 4: '完成前三夜後開放。' },
        sleighNightWip: '施工中。',
        sleighBossDown: name => `擊倒${name}！`,
        sleighHit: '命中',
        sleighPerfect: '正中',
        sleighRainbow: '神準',
        sleighLate: '太晚了！',
        sleighEarly: '太早了！',
        sleighHeal: '補血',
        sleighCharge: '小心衝撞！',
        sleighBlocked: '被擋住了',
        sleighBeam: '冰光束！',
        sleighVolley: '小心禮物！',
        sleighNoGl: '這個瀏覽器無法顯示 3D 畫面，所以沒辦法玩雪橇快遞。',
        sleighCanvasLabel: '雪橇快遞遊戲畫面',
        sleighHelp1Html: '游標指向哪，雪橇就往哪飛（手機用拖的，鍵盤用 <kbd>WASD</kbd>）。<strong>中央的菱形就是你</strong>，只有碰到它才算撞到。',
        sleighHelp2Html: '圈出現時<strong>不用瞄準，點畫面任何地方</strong>就會丟出禮物。圈會從白色變綠、再變金，碰到虛線圈的瞬間變彩虹：越準，禮物條漲越多。白色時點算太早，要等紅色進度圈轉完才能再丟；灰色代表被擋住。',
        sleighHelp3Html: '禮物條送滿即可繼續前進；遇到王時，同樣對準它發光的弱點丟禮物。撞到東西會扣血；每送完一區、每擊敗一個王，前方會出現愛心，可以等候不限時間，但只能丟一次：丟中即補血，越準補越多；未丟中愛心便會飛走（每一夜的第一顆可以重試）。',
        sleighHelp4Html: '到過的地區與王會成為出發點。擊敗一夜最後的王即開放下一夜。出發前勾選<strong>教學</strong>，各項元素第一次出現時會暫停並說明。',
        sleighRestartLoses: '這一趟會從頭飛起，到過的地方都還在。',
        sleighHelp5Html: '<kbd>P</kbd> 暫停 · <kbd>R</kbd> 重新開始 · <kbd>M</kbd> 靜音',
        sleighClickAnywhere: '點任何地方',
        sleighTapAnywhere: '點畫面任何地方',
        sleighFrom: '從哪裡出發',
        sleighRestartFrom: '重新開始時從哪裡出發',
        sleighFromPrev: '前一個出發點',
        sleighFromNext: '下一個出發點',
        sleighLearn: '教學',
        sleighLearnGo: '點一下繼續',
        sleighLearnGoTouch: '點一下畫面繼續',
        sleighLearnMove: ['移動', '游標指向哪裡，雪橇就往哪裡飛；離中間越遠，飛得越快。也可以用 WASD 或方向鍵。'],
        sleighLearnMoveTouch: ['移動', '在畫面上任何地方按住拖曳，就像搖桿一樣；拖得越遠，轉得越快。'],
        sleighLearnYou: ['這就是你', '中央的菱形就是雪橇真正的位置：只有碰到它的東西才算撞到你。畫面下方的馴鹿就算碰到東西也不算。'],
        sleighLearnThreat: ['小心！', '被紅色角框框住的東西，照現在的方向飛就會撞上。往旁邊閃開，角框就會消失。'],
        sleighLearnRing: ['丟禮物', '圈會出現在要丟的目標上：煙囪、愛心或王的弱點。不用瞄準：等圈縮到中間的虛線圈時，點畫面任何地方就會丟出禮物。'],
        sleighLearnRingTouch: ['丟禮物', '圈會出現在要丟的目標上：煙囪、愛心或王的弱點。不用瞄準：等圈縮到中間的虛線圈時，點一下畫面任何地方就會丟出禮物。'],
        sleighLearnGrades: ['綠、金、彩虹', '圈縮小時會從白色變成綠色、再變金色，碰到虛線圈的那一瞬間變成彩虹。越準效果越好：禮物條漲得多、愛心補得多、打王傷害大。'],
        sleighLearnEarly: ['太早了', '圈還是白色時就點，算沒丟中，而且要等紅色的進度圈轉完才能再丟；連續沒中會等更久。灰色的圈代表被擋住了，丟了也會被擋下來。'],
        sleighLearnGifts: ['禮物條', '每送進一個煙囪，右上的禮物條就會漲，丟得越準漲越多。送滿就能繼續前進。'],
        sleighLearnHeart: ['愛心', '愛心會在前方等你，等多久都可以：丟中它的圈就能回血、繼續前進，越準回越多。但只有一次機會，太早或太晚愛心就會飛走（每一夜的第一顆愛心可以重試）。'],
        sleighLearnBoss: ['王', '對著王身上發亮弱點的圈丟禮物；弱點會在王身上換位置。越準，傷害越大。'],
        sleighLearnBossBar: ['王的血條', '上方是王的血條，打光就打倒它了。也要閃開它丟過來的東西！'],
        sleighLearnHurt: ['血條', '被撞到會扣血，左上的血條空了，雪橇就會墜落。每區送完、每打倒一個王，前方都會飛來愛心可以回血。'],
    });
    const t = AC.i18n.t;
    const tx = key => AC.i18n.STRINGS[AC.i18n.locale === 'zh' ? 'zh' : 'en'][key];

    const wrap = document.querySelector('.stage-wrap');
    const skyCanvas = document.getElementById('sky'), sky = skyCanvas.getContext('2d');
    const glCanvas = document.getElementById('stage');
    const hudCanvas = document.getElementById('hud'), hud = hudCanvas.getContext('2d');
    const dom = { gifts: document.getElementById('sleigh-gifts'), stage: document.getElementById('stage-no'), from: document.getElementById('sleigh-from'), night: document.getElementById('sleigh-night'), nightNote: document.getElementById('sleigh-night-note'),
        pause: document.getElementById('sleigh-pause'), menu: document.getElementById('sleigh-menu'), learn: document.getElementById('sleigh-learn'), lesson: document.getElementById('sleigh-lesson') };
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let view = null;
    try { view = window.SleighGL.create(glCanvas); } catch (e) { console.warn('[sleigh] WebGL setup failed', e); }

    let shell, run, ended = false, endedFor = 0, startedAt = 0, fireQueued = false;
    // The stick: (u, v) in -1..1 each way, from the pointer's place against the stage (mouse),
    // a drag from where the finger went down (touch, `drag`) or the keys.
    let u = 0, v = 0, drag = null, width = 900, height = 560, dpr = 1;
    // Feedback: a red flash and a shake on a knock (FLASH, QUAKE), a pink glow when a
    // heart comes back (HEAL_GLOW), and the heart itself bursting or swelling (HEART_FX).
    // A present landing on a boss: it flashes, recoils and shudders for BOSS_HIT seconds,
    // and the lost health shows as a pale piece of its bar that drains after a moment.
    // A boss going on to its next bar: the bar refills over BAR_FILL seconds.
    const FLASH = 0.6, QUAKE = 0.45, HEAL_GLOW = 0.8, HEART_FX = 0.6, GIFT_FX = 0.6, WHEEL_TIME = 0.6, BOSS_HIT = 0.28, BAR_FILL = 1.1;
    let popups = [], sparks = [], wheels = [], banner = null, nextBanner = null, flash = 0, whiteout = 0, quake = 0, healGlow = 0, heartFx = null, giftFx = 0, giftShown = 0, arenaFx = null;
    // The arena's whiteout clears over ARENA_CLEAR once the world beyond is swapped.
    const ARENA_CLEAR = 1.3;
    let bossHit = 0, bossJolt = 0, barTrail = 1, barHold = 0, barFill = 1, hpTrail = 1, hpHold = 0;
    // The sleigh's mark answers what happens to it, so players learn that it alone is
    // what gets hit: red while something is about to hit (`threatened`), a red burst for
    // SELF_HIT when something does, a white glint for SELF_GLINT when something just misses.
    const SELF_HIT = 0.5, SELF_GLINT = 0.3;
    let selfHit = 0, selfGlint = 0, threatened = false;
    const SKY_STARS = Array.from({ length: 80 }, (_, i) => ({ x: hash(i), y: hash(i + 99) * 0.6, r: hash(i + 7) < 0.15 ? 1.5 : 0.8, ph: hash(i + 3) * 6 }));
    // Falling snow: small, soft and faint, so it never passes for a thrown snowball
    // (those wear a warm halo).
    const FLAKES = Array.from({ length: 230 }, (_, i) => ({ x: hash(i + 500), y: hash(i + 600), r: 0.6 + hash(i + 700) * 1.5, v: 0.12 + hash(i + 800) * 0.18 }));

    function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
    function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
    function smooth(a, b, x) { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }
    function rgb(c) { return [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); }
    function mixRgb(a, b, k) { const x = rgb(a), y = rgb(b); return x.map((n, i) => Math.round(n + (y[i] - n) * k)); }
    function css(c) { return 'rgb(' + c.join(',') + ')'; }
    function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }

    // ---------------- Layout ----------------
    // Phones play full screen (`full`): from a run's start until the player leaves from
    // the pause menu or the results, the stage covers the page in the phone's own
    // orientation. Back leaves it, pausing, instead of leaving the page; where the
    // browser allows, its own bars are hidden too.
    let full = false;
    function screenCall(target, names, arg) {
        const fn = names.map(n => target[n]).find(Boolean);
        if (!fn) return;
        try { const p = fn.call(target, arg); if (p && p.catch) p.catch(() => {}); } catch (e) { /* refused: the page still covers the view */ }
    }
    function inBrowserFull() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
    function enterFull() {
        if (!coarse) return;
        if (!inBrowserFull()) screenCall(document.documentElement, ['requestFullscreen', 'webkitRequestFullscreen'], { navigationUI: 'hide' });
        if (full) return;
        full = true;
        document.body.classList.add('sleigh-full');
        try { history.pushState({ sleighFull: true }, ''); } catch (e) { /* no history: Back leaves the page */ }
        fit(); render();
    }
    function leaveFull() {
        if (!full) return;
        full = false;
        document.body.classList.remove('sleigh-full');
        if (history.state && history.state.sleighFull) history.back();
        if (inBrowserFull()) screenCall(document, ['exitFullscreen', 'webkitExitFullscreen']);
        fit(); render();
    }
    function fit() {
        width = wrap.clientWidth || 900; height = full && wrap.clientHeight || Math.round(width * 560 / 900);
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        [skyCanvas, hudCanvas].forEach(c => { c.width = Math.round(width * dpr); c.height = Math.round(height * dpr); });
        sky.setTransform(dpr, 0, 0, dpr, 0, 0); hud.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (view) view.resize(width, height, Math.min(dpr, 1.5));
    }
    // The stick steers: the sleigh flies toward where it points, faster the further from
    // the middle, past a small dead zone, at full speed from FULL out (the mouse sooner than a
    // finger's drag, which has its own reach). The camera looks down +z, so screen right is
    // world −x.
    const DEAD = 0.07, FULL = { mouse: 0.6, touch: 0.85 };
    function axis(a) { const m = Math.abs(a), full = drag || keysHeld ? FULL.touch : FULL.mouse; return m < DEAD ? 0 : Math.sign(a) * Math.min(1, (m - DEAD) / (full - DEAD)); }
    function steer() { return { x: -axis(u), y: axis(v) }; }
    // First person from where the sleigh hits (almost a point), so whatever crosses the
    // middle of the view hits it and nothing else does. The reindeer is drawn DEER_DROP
    // lower in this view so its head and antlers peek in at the bottom instead of filling
    // the middle. At a district's end and when the night is over the camera swings out to
    // look back at Santa (`show` 0 → 1, over SWING seconds), then returns. A night opens
    // out there too (the start screen shows it): a pure animation (`opening`), drifting
    // in on Santa for OPEN_HOLD then swinging into his seat, while the world waits and
    // the sleigh cannot be steered; only then does it fly. A click, tap or key that would
    // throw skips to the swing. `lead` keeps the picture's clock (`clock`) running
    // through it.
    const DEER_DROP = 3.05, SWING = 0.625, OPEN_HOLD = 2.4;
    let eye = [0, 0, 0], show = 0, showUntil = -1, wasShowing = false, opening = false, openT = 0, lead = 0;
    function clock() { return run.time + lead; }
    function mix3(a, b, k) { return a.map((n, i) => n + (b[i] - n) * k); }
    // Where the swing-out camera may sit, relative to the sleigh, best first: the first
    // with a clear line to Santa (no roof, tower, smoke or flying thing in between) wins.
    const SHOW_VIEWS = [[5, 2.4, 6.5], [-5, 2.4, 6.5], [6.5, 1.6, 2.5], [-6.5, 1.6, 2.5], [0, 5, 7], [4, 4.5, -6.5], [-4, 4.5, -6.5]];
    let showView = SHOW_VIEWS[0];
    function santa() { return [run.x + 0.35, run.y + 1.2, run.z - 0.5]; }
    function solidAt(p) {
        const box = { x0: p[0] - 0.4, x1: p[0] + 0.4, y0: p[1] - 0.4, y1: p[1] + 0.4, z0: p[2] - 0.4, z1: p[2] + 0.4 };
        if (box.y0 < S.surfaceBelow(run, p[0], p[2])) return true;
        if (run.pillars.some(q => Math.abs(q.z - p[2]) < q.half + 0.4 && Math.abs(q.x - p[0]) < S.pillarHalfAt(q, p[1]) + 0.4)) return true;
        if (run.buildings.some(b => b.chimneys.some(c => c.smoke && Math.abs(c.x - p[0]) < K.SMOKE_R + 0.4 && Math.abs(c.z - p[2]) < K.SMOKE_R + 0.4 && p[1] > c.top && p[1] < c.smokeTop))) return true;
        return run.hazards.some(h => S.hazardHits(h, box));
    }
    function pickShowView() {
        const to = santa();
        let best = Infinity;
        SHOW_VIEWS.forEach((o, i) => {
            const from = [run.x + o[0], run.y + o[1], run.z + o[2]];
            let blocked = 0;
            for (let k = 0; k <= 10; k++) if (solidAt(mix3(from, to, k / 12))) blocked++;
            if (blocked + i * 0.01 < best) { best = blocked + i * 0.01; showView = o; }
        });
    }
    function camera() {
        const k = smooth(0, 1, show), far = opening ? 1 + 0.3 * smooth(0, 1, 1 - openT / OPEN_HOLD) : 1;
        // A knock shakes the view for a moment.
        const s = reduced ? 0 : 0.35 * quake / QUAKE, jolt = [Math.sin(run.time * 91) * s, Math.cos(run.time * 77) * s, 0];
        eye = mix3([run.x, run.y + 0.1, run.z - 1.2], [run.x + showView[0] * far, run.y + showView[1] * far, run.z + showView[2] * far], k).map((n, i) => n + jolt[i]);
        view.camera(eye, mix3([run.x, run.y, run.z + 30], santa(), k));
    }

    // ---------------- Drawing ----------------
    // Each night's look (S.nights' `mood`), dusk to dawn: the sky's top, middle and
    // horizon, the far hills, how bright the stars are, how much snow falls (`flakes` of
    // FLAKES), how fast and how hard the wind drives it, and how close the fog comes. A
    // blizzard hides the stars and thickens the snow and fog; the aurora lights the sky
    // with curtains of green, cyan and violet.
    const MOODS = {
        clear: { top: ['#060b1c', '#34437a'], mid: ['#15213f', '#7a6a9e'], horizon: ['#5d6b91', '#f2b08e'], hills: ['#2c3a5e', '#9a82a2'], stars: 1, flakes: 70, wind: 0.03, fall: 1, fog: [30, K.AHEAD - 15] },
        blizzard: { top: ['#141a2a', '#4d5566'], mid: ['#29344a', '#808898'], horizon: ['#7b879e', '#c8ced8'], hills: ['#39445a', '#8f96a4'], stars: 0.12, flakes: 230, wind: 0.24, fall: 1.7, fog: [16, 118] },
        aurora: { top: ['#030d18', '#1d3b5a'], mid: ['#0a2232', '#4d6f88'], horizon: ['#2f5a6b', '#e6b8a0'], hills: ['#17303e', '#6f8092'], stars: 1, aurora: 1, flakes: 50, wind: 0.02, fall: 0.8, fog: [30, K.AHEAD - 15] },
    };
    function mood() { return MOODS[S.nights[run.night].mood] || MOODS.clear; }
    function palette() {
        const dawn = smooth(0.72, 1, S.progress(run)), m = mood(), at = c => mixRgb(c[0], c[1], dawn);
        // The horizon is a pale snow haze, so far fogged snow and the sky meet without a seam.
        return { dawn, mood: m, top: at(m.top), mid: at(m.mid), horizon: at(m.horizon), hills: at(m.hills) };
    }
    // Curtains of the aurora: three bands waving slowly across the upper sky, each lit
    // from its foot and fading upward, fainter toward dawn.
    function drawAurora(horizon, strength) {
        if (strength <= 0) return;
        sky.save(); sky.globalCompositeOperation = 'lighter';
        ['90,255,170', '80,225,255', '185,125,255'].forEach((rgb, b) => {
            const base = horizon * (0.34 + 0.13 * b), reach = horizon * 0.2, wave = x => {
                const w = (x + run.x * 2) / width * 5 + b * 2.1;
                return [base + horizon * (0.06 * Math.sin(w + clock() * 0.25 + b) + 0.025 * Math.sin(w * 2.4 - clock() * 0.18)), reach * (0.7 + 0.3 * Math.sin(w * 1.6 + clock() * 0.4 + b))];
            };
            const g = sky.createLinearGradient(0, base - reach * 1.4, 0, base + horizon * 0.09);
            g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(0.75, `rgba(${rgb},${(0.2 * strength).toFixed(3)})`); g.addColorStop(1, `rgba(${rgb},0)`);
            sky.fillStyle = g; sky.beginPath();
            for (let x = 0; x <= width; x += 16) { const [y] = wave(x); if (x) sky.lineTo(x, y); else sky.moveTo(x, y); }
            for (let x = width; x >= 0; x -= 16) { const [y, h] = wave(x); sky.lineTo(x, y - h); }
            sky.closePath(); sky.fill();
        });
        sky.restore();
    }
    function drawSky(pal) {
        const horizon = view.project([eye[0], eye[1], eye[2] + 2000]).y;
        const g = sky.createLinearGradient(0, 0, 0, horizon);
        g.addColorStop(0, css(pal.top)); g.addColorStop(0.65, css(pal.mid)); g.addColorStop(1, css(pal.horizon));
        sky.fillStyle = g; sky.fillRect(0, 0, width, horizon);
        sky.fillStyle = css(pal.horizon); sky.fillRect(0, horizon, width, height - horizon);
        sky.fillStyle = '#fdf6df';
        SKY_STARS.forEach(s => {
            sky.globalAlpha = pal.mood.stars * (1 - pal.dawn) * (reduced ? 0.8 : 0.55 + 0.45 * Math.sin(clock() * 2 + s.ph));
            const x = ((s.x * width - run.x * 3) % width + width) % width;
            sky.fillRect(x, s.y * horizon, s.r * 1.6, s.r * 1.6);
        });
        if (pal.mood.aurora) drawAurora(horizon, pal.mood.aurora * (1 - pal.dawn * 0.8));
        // In a blizzard the moon is only a glow through the snow.
        sky.globalAlpha = (1 - pal.dawn * 0.6) * (pal.mood.stars < 0.5 ? 0.35 : 1);
        const mx = width * (0.78 - 0.25 * S.progress(run)) - run.x * 2, my = height * 0.1;
        const halo = sky.createRadialGradient(mx, my, 6, mx, my, 70);
        halo.addColorStop(0, 'rgba(255,244,214,.35)'); halo.addColorStop(1, 'rgba(255,244,214,0)');
        sky.fillStyle = halo; sky.fillRect(mx - 70, my - 70, 140, 140);
        sky.fillStyle = '#f6efd8'; sky.beginPath(); sky.arc(mx, my, 22, 0, Math.PI * 2); sky.fill();
        sky.globalAlpha = 1;
        sky.fillStyle = css(pal.hills);
        sky.beginPath(); sky.moveTo(0, horizon);
        for (let x = 0; x <= width; x += 12) {
            const w = (x + run.x * 4) / width * 9;
            sky.lineTo(x, horizon - height * (0.05 + 0.03 * Math.sin(w) + 0.02 * Math.sin(w * 2.7 + 1)));
        }
        sky.lineTo(width, horizon); sky.fill();
        if (run.arena === 'northpole') drawPole(horizon, pal);
        if (run.arena === 'palace') drawSpires(horizon, pal);
    }
    // At the ice palace, far ahead through the snow: its spires of ice, pale against the
    // sky, their tips glowing.
    function drawSpires(horizon, pal) {
        const u = height / 560, cx = width * 0.5 - run.x * 3, base = horizon - height * 0.03;
        [[-150, 14, 90], [-105, 18, 130], [-60, 22, 175], [0, 30, 230], [60, 22, 175], [105, 18, 130], [150, 14, 90]].forEach(([dx, w, h], i) => {
            const x = cx + dx * u, g = sky.createLinearGradient(0, base - h * u, 0, base);
            g.addColorStop(0, 'rgba(214,240,255,.75)'); g.addColorStop(1, 'rgba(150,190,220,.45)');
            sky.fillStyle = g;
            sky.beginPath(); sky.moveTo(x - w / 2 * u, base); sky.lineTo(x - w * 0.35 * u, base - h * 0.75 * u); sky.lineTo(x, base - h * u); sky.lineTo(x + w * 0.35 * u, base - h * 0.75 * u); sky.lineTo(x + w / 2 * u, base); sky.fill();
            const glow = sky.createRadialGradient(x, base - h * u, 1, x, base - h * u, 18 * u);
            glow.addColorStop(0, 'rgba(180,240,255,.8)'); glow.addColorStop(1, 'rgba(180,240,255,0)');
            sky.fillStyle = glow; sky.fillRect(x - 18 * u, base - h * u - 18 * u, 36 * u, 36 * u);
        });
    }
    // At the North Pole, far over the snow: Santa's castle, its towers' windows lit, and
    // beside it the Pole itself, striped red and white, a golden ball glowing on top.
    function drawPole(horizon, pal) {
        const u = height / 560, cx = width * 0.46 - run.x * 3, base = horizon - height * 0.03, dark = css(pal.hills.map(v => Math.round(v * 0.72)));
        sky.fillStyle = dark;
        sky.fillRect(cx - 70 * u, base - 46 * u, 140 * u, 46 * u);
        [[-80, 22, 66], [-46, 20, 92], [0, 26, 128], [46, 20, 92], [80, 22, 66]].forEach(([dx, w, h]) => {
            const x = cx + dx * u;
            sky.fillRect(x - w / 2 * u, base - h * u, w * u, h * u);
            sky.beginPath(); sky.moveTo(x - (w / 2 + 3) * u, base - h * u); sky.lineTo(x, base - (h + w * 1.3) * u); sky.lineTo(x + (w / 2 + 3) * u, base - h * u); sky.fill();
        });
        sky.fillStyle = 'rgba(255,214,130,.85)';
        for (let i = 0; i < 26; i++) {
            const tower = i % 5, dx = [-80, -46, 0, 46, 80][tower], h = [66, 92, 128, 92, 66][tower], y = base - (12 + hash(i + 40) * (h - 22)) * u;
            sky.fillRect(cx + (dx + (hash(i + 70) - 0.5) * 10) * u - 1.5 * u, y, 3 * u, 4.5 * u);
        }
        const px = cx + 150 * u, top = base - 170 * u;
        for (let y = base, k = 0; y > top; y -= 12 * u, k++) { sky.fillStyle = k % 2 ? 'rgba(244,240,236,.85)' : 'rgba(200,60,64,.85)'; sky.fillRect(px - 3 * u, Math.max(top, y - 12 * u), 6 * u, Math.min(12 * u, y - top)); }
        const glow = sky.createRadialGradient(px, top - 6 * u, 2, px, top - 6 * u, 40 * u);
        glow.addColorStop(0, 'rgba(255,220,120,.75)'); glow.addColorStop(1, 'rgba(255,220,120,0)');
        sky.fillStyle = glow; sky.fillRect(px - 40 * u, top - 46 * u, 80 * u, 80 * u);
        sky.fillStyle = '#ffd35a'; sky.beginPath(); sky.arc(px, top - 6 * u, 8 * u, 0, Math.PI * 2); sky.fill();
    }
    function edgeGlow(rgb, alpha, inner) {
        const g = hud.createRadialGradient(width / 2, height / 2, Math.min(width, height) * inner, width / 2, height / 2, Math.hypot(width, height) / 2);
        g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(1, `rgba(${rgb},${alpha.toFixed(3)})`);
        hud.fillStyle = g; hud.fillRect(0, 0, width, height);
    }
    // A ring painted all the way round the colour wheel, turned by `spin`.
    function wheel(x, y, r, lineWidth, spin) {
        const n = 24;
        hud.lineWidth = lineWidth;
        for (let i = 0; i < n; i++) {
            hud.strokeStyle = `hsl(${Math.round(i * 360 / n)},95%,64%)`;
            hud.beginPath(); hud.arc(x, y, r, spin + i / n * Math.PI * 2, spin + (i + 1.08) / n * Math.PI * 2); hud.stroke();
        }
    }
    function rainbowFill(x, span) {
        const g = hud.createLinearGradient(x - span / 2, 0, x + span / 2, 0);
        ['#ff6b6b', '#ffb84d', '#ffe45c', '#6ee08a', '#5cc8ff', '#b78cff'].forEach((c, i) => g.addColorStop(i / 5, c));
        return g;
    }
    // Health: a heart and a bar. A knock shakes it and leaves the lost piece pale for a
    // moment before it drains; a heart won back swells the heart and glows the bar; low,
    // the bar pulses.
    function drawHealth(k) {
        const fx = heartFx ? heartFx.t / HEART_FX : 1, gain = heartFx && heartFx.gain, life = run.hp / K.HP;
        const jolt = heartFx && !gain ? Math.sin(run.time * 80) * 3 * (1 - fx) : 0;
        const x = 40 * k + jolt, y = 20 * k, w = 130 * k, h = 12 * k;
        heartShape(24 * k + jolt, 26 * k, 11 * k * (gain ? 1 + 0.7 * (1 - fx) * (1 - fx) : 1), '#ff4d6d');
        hud.fillStyle = 'rgba(10,14,30,.55)'; rr(hud, x - 2, y - 2, w + 4, h + 4, h / 2 + 2); hud.fill();
        hud.fillStyle = 'rgba(255,255,255,.14)'; rr(hud, x, y, w, h, h / 2); hud.fill();
        if (hpTrail > life) { hud.fillStyle = 'rgba(255,236,236,.85)'; rr(hud, x, y, w * hpTrail, h, h / 2); hud.fill(); }
        const low = life < 0.3 ? 0.5 + 0.5 * Math.sin(run.time * 8) : 0;
        hud.fillStyle = gain && fx < 1 ? `rgb(255,${Math.round(77 + 110 * (1 - fx))},${Math.round(109 + 90 * (1 - fx))})` : `rgb(255,${Math.round(77 + 60 * low)},${Math.round(109 + 40 * low)})`;
        if (life > 0) { rr(hud, x, y, Math.max(h, w * life), h, h / 2); hud.fill(); }
    }
    // The district's presents, mirroring health on the right: a gift and a gold bar with a
    // notch for each present's worth, easing up as deliveries land (more on gold and
    // rainbow) and glowing as it does; shown while the district is being delivered, and
    // full until its boss comes.
    function deliveringNow() { return run.districts && !run.beaten && (run.phase === 'travel' || (run.phase === 'rest' && run.fill >= S.quotaOf(run))); }
    function drawGifts(k, right) {
        const w = 130 * k, h = 12 * k, x = right - w, y = 20 * k, fx = giftFx / GIFT_FX;
        giftShape(x - 16 * k, 26 * k, 9 * k * (1 + 0.5 * fx * fx));
        hud.fillStyle = 'rgba(10,14,30,.55)'; rr(hud, x - 2, y - 2, w + 4, h + 4, h / 2 + 2); hud.fill();
        hud.fillStyle = 'rgba(255,255,255,.14)'; rr(hud, x, y, w, h, h / 2); hud.fill();
        hud.fillStyle = `rgb(255,${Math.round(212 + 40 * fx)},${Math.round(92 + 150 * fx)})`;
        if (giftShown > 0) { rr(hud, x, y, Math.max(h, w * giftShown), h, h / 2); hud.fill(); }
        hud.fillStyle = 'rgba(10,14,30,.3)';
        const quota = S.quotaOf(run);
        for (let i = 1; i < quota; i++) hud.fillRect(x + w * i / quota - 0.5, y + 2, 1, h - 4);
    }
    function giftShape(x, y, s) {
        hud.fillStyle = '#e0473f'; rr(hud, x - s, y - s * 0.6, 2 * s, 1.5 * s, s * 0.2); hud.fill();
        hud.fillStyle = '#ffd45c'; hud.fillRect(x - s * 0.17, y - s * 0.6, s * 0.34, 1.5 * s); hud.fillRect(x - s, y - s * 0.05, 2 * s, s * 0.3);
        hud.beginPath(); hud.arc(x - s * 0.33, y - s * 0.8, s * 0.3, 0, Math.PI * 2); hud.arc(x + s * 0.33, y - s * 0.8, s * 0.3, 0, Math.PI * 2); hud.fill();
    }
    function heartShape(x, y, s, fill) {
        hud.fillStyle = fill; hud.beginPath();
        hud.moveTo(x, y + s * 0.35);
        hud.bezierCurveTo(x - s * 1.1, y - s * 0.4, x - s * 0.45, y - s * 1.05, x, y - s * 0.45);
        hud.bezierCurveTo(x + s * 0.45, y - s * 1.05, x + s * 1.1, y - s * 0.4, x, y + s * 0.35);
        hud.fill();
    }
    // The stick: a faint ring for the dead zone in the middle (or where the finger went
    // down), and a line out to the pointer while it steers.
    function drawStick() {
        const cx = drag ? drag.x0 : width / 2, cy = drag ? drag.y0 : height / 2, r = DEAD * Math.min(width, height) / 2 + (drag ? 10 : 0);
        const px = drag ? cx + u * drag.reach : (u + 1) / 2 * width, py = drag ? cy - v * drag.reach : (1 - v) / 2 * height;
        hud.strokeStyle = 'rgba(255,255,255,.28)'; hud.lineWidth = 1.5;
        hud.beginPath(); hud.arc(cx, cy, r, 0, Math.PI * 2); hud.stroke();
        if (axis(u) || axis(v)) { hud.beginPath(); hud.moveTo(cx, cy); hud.lineTo(px, py); hud.stroke(); }
        hud.strokeStyle = 'rgba(255,255,255,.55)';
        hud.beginPath(); hud.moveTo(px - 7, py); hud.lineTo(px + 7, py); hud.moveTo(px, py - 7); hud.lineTo(px, py + 7); hud.stroke();
    }
    // HUD scale: smaller on narrow (phone) stages, less so when one fills the screen.
    function ui() { return clamp(width / 800, full ? 0.75 : 0.62, 1); }
    // Full screen on a narrow phone: the top row holds the hearts, the score and the pause
    // button, so the boss bar and banners sit a row lower.
    function narrowFull() { return full && width < 600; }
    // How far along the sleigh's line its own warnings (the bear's aim, the beam) sit.
    const MARK_AHEAD = 12, SPOT_AHEAD = 28;
    // Whatever will hit the sleigh within THREAT_AHEAD seconds if it holds its course gets
    // red corners, brighter as it closes in; moving off its line clears them.
    const THREAT_AHEAD = 1.6;
    function drawThreats() {
        const x = run.x, y = run.y, hw = K.HALF_W, hh = K.HALF_H;
        const when = (z0, z1, vz) => { const v = run.speed - vz; return (z1 - run.z + K.BACK) / v < 0 ? Infinity : Math.max(0, (z0 - run.z - K.FRONT) / v); };
        threatened = false;
        const mark = (p, size, t) => {
            const s = view.project(p);
            if (!s.visible || t > THREAT_AHEAD) return;
            threatened = true;
            if (!threatMark || t < threatMark.t) threatMark = { p, size, t };
            const edge = view.project([p[0] + size, p[1], p[2]]), r = clamp(Math.abs(edge.x - s.x), 9, 140) + 5;
            hud.globalAlpha = clamp(1.15 - t / THREAT_AHEAD, 0.3, 1);
            corners(s.x, s.y, r, '#ff4a3d');
            hud.globalAlpha = 1;
        };
        run.hazards.forEach(h => {
            const size = h.hz || h.r || 0, t = when(h.z - size, h.z + size, h.vz);
            if (t > THREAT_AHEAD) return;
            // A slash's blade (or a spinning cane, where its slant and spin will have taken
            // it; a falling pine, down by then; a swinging chain, where its swing will have
            // taken it): marked where it would cut across the sleigh's path.
            if (h.shape === 'line') {
                const pivot = h.fall || h.swing;
                const a = h.fall ? h.fall.to : h.swing ? S.swingAt(h.swing, h.age + t) : h.twirl ? h.turn + h.twirl * t : Math.atan2(h.ay, h.ax), ax = Math.cos(a), ay = Math.sin(a);
                const cx = pivot ? x - pivot.px - ax * h.len : x - h.x - (h.glide ? h.vx * t : 0), cy = pivot ? y - pivot.py - ay * h.len : y - h.y - (h.glide ? h.vy * t : 0);
                const k = h.hook ? S.hookAt(ax, ay, h.len, h.hook) : null;
                if ((Math.abs(cx * ax + cy * ay) <= h.len && Math.abs(cx * ay - cy * ax) <= h.w + hw) || (k && Math.abs(Math.hypot(cx - k[0], cy - k[1]) - h.hook) <= h.w + hw)) mark([x, y, h.z], 1.2, t);
                return;
            }
            // A ring of sound: marked where its rim, widened by then, would cross the sleigh.
            if (h.shape === 'ring') {
                if (Math.abs(Math.hypot(x - h.x, y - h.y) - (h.r + h.grow * t)) <= h.w + hw) mark([x, y, h.z], 1.2, t);
                return;
            }
            // A wisp where it will be; a tossed snowball where it will hang by then; a glide
            // or a weave where its slant or sway has taken it.
            const toss = h.thrown ? S.tossAt(h, h.age + t) : null;
            const drift = h.drift || [0, 0], path = h.glide ? [h.x + h.vx * t, h.y + h.vy * t]
                : h.weave ? S.weaveAt(h, h.age + t).map((v, i) => v + drift[i] * t) : null;
            const hx = h.homing && h.z - run.z <= h.commit ? h.x + h.vx * t : path ? path[0] : toss ? toss[0] : h.x;
            let hy = h.homing && h.z - run.z <= h.commit ? h.y + h.vy * t : path ? path[1] : toss ? toss[1] : h.y;
            // A yarn ball bounces along the floor of its band; a mech soldier's piston has it
            // at its last height by the time it gets here.
            if (h.bounce) hy = S.bounceAt(h.band[0] + h.r, h.gravity, h.y, h.vy, t)[0];
            const hit = h.shape === 'sphere' ? Math.hypot(Math.max(0, Math.abs(hx - x) - hw), Math.max(0, Math.abs(hy - y) - hh)) < h.r
                : h.rise ? Math.abs(hx - x) < h.hx + hw && y - hh < h.rise.to
                : Math.abs(hx - x) < h.hx + hw && Math.abs(hy - y) < h.hy + hh;
            // Something taller than the band (a soldier, a twister) is marked where the
            // sleigh would meet it.
            const tall = h.hy > 6;
            if (hit) mark([hx, tall ? y : hy, h.z], h.r || (tall ? h.hx : Math.max(h.hx, h.hy)), t);
        });
        run.pillars.forEach(p => {
            if (Math.abs(p.x - x) < S.pillarHalfAt(p, y - hh) + hw) mark([p.x, y, p.z], Math.max(p.half, 1), when(p.z - p.half, p.z + p.half, 0));
        });
        run.buildings.forEach(b => {
            const roof = S.heightUnder(b, x - hw, x + hw, b.z0, b.z1);
            if (roof > y - hh) mark([x, roof, Math.max(b.z0, run.z + K.FRONT)], 2, when(b.z0, b.z1, 0));
        });
    }
    function onScreen(s, pad) { return s.visible && s.x > pad && s.x < width - pad && s.y > pad && s.y < height - pad; }
    // An arrow at the edge of the view, pointing toward something outside it.
    function edgeArrow(p, color) {
        const s = view.project(p), cx = width / 2, cy = height / 2;
        let dx = s.x - cx, dy = s.y - cy;
        if (!s.visible) { dx = -dx; dy = -dy; }
        const k = Math.min((width / 2 - 26) / Math.max(1e-3, Math.abs(dx)), (height / 2 - 26) / Math.max(1e-3, Math.abs(dy))), a = Math.atan2(dy, dx);
        const x = cx + dx * k, y = cy + dy * k;
        hud.fillStyle = color; hud.beginPath();
        hud.moveTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12); hud.lineTo(x + Math.cos(a + 2.5) * 10, y + Math.sin(a + 2.5) * 10); hud.lineTo(x + Math.cos(a - 2.5) * 10, y + Math.sin(a - 2.5) * 10);
        hud.closePath(); hud.fill();
    }
    // The lock: a ring that shrinks onto the target, reaching the dashed inner circle at
    // the perfect moment; an arrow at the edge when the target is out of view. After a
    // miss, a red arc winds down until the next present is ready, and the ring dims.
    function drawLock() {
        const lock = run.lock, base = 14, reloading = run.misses > 0 && run.cooldown > 0;
        const s = lock ? view.project(lock.pos) : null;
        // Grey while something hard stands between the sleigh and the target; a whole
        // colour wheel at once in the rainbow instant.
        const color = lock && (lock.blocked ? '#8a93a6' : lock.phase === 'perfect' || lock.phase === 'rainbow' ? '#ffd45c' : lock.phase === 'window' ? '#7cf0a0' : 'rgba(255,255,255,.75)');
        if (s && onScreen(s, 4)) {
            const r = lock.k >= 0 ? base + lock.k * 58 : base * (1 - lock.k / lock.end);
            hud.globalAlpha = reloading ? 0.4 : 1;
            hud.setLineDash([4, 4]); hud.strokeStyle = 'rgba(255,255,255,.55)'; hud.lineWidth = 1.5;
            hud.beginPath(); hud.arc(s.x, s.y, base, 0, Math.PI * 2); hud.stroke();
            hud.setLineDash([]);
            if (lock.phase === 'rainbow' && !lock.blocked) wheel(s.x, s.y, Math.max(1, r), 6, run.time * 4);
            else {
                hud.strokeStyle = color; hud.lineWidth = lock.phase === 'perfect' ? 4 : 3;
                hud.beginPath(); hud.arc(s.x, s.y, Math.max(1, r), 0, Math.PI * 2); hud.stroke();
            }
            hud.globalAlpha = 1;
            // Until a few presents have gone (TAUGHT), new players are told under the ring
            // that a click or tap anywhere throws: there is no need to aim at it.
            if (taught < TAUGHT && !lock.blocked) {
                const size = Math.round(13 * ui()), text = t(coarse ? 'sleighTapAnywhere' : 'sleighClickAnywhere');
                hud.font = `800 ${size}px system-ui, "Noto Sans TC", sans-serif`; hud.textAlign = 'center';
                const half = hud.measureText(text).width / 2 + 6, x = clamp(s.x, half, width - half), y = Math.min(s.y + base + size + 8, height - 8);
                hud.lineWidth = 4; hud.strokeStyle = 'rgba(8,10,24,.75)'; hud.strokeText(text, x, y);
                hud.fillStyle = lock.phase === 'early' ? '#eaf2ff' : color; hud.fillText(text, x, y);
            }
        } else if (lock) edgeArrow(lock.pos, color);
        if (!reloading) return;
        const at = s && onScreen(s, 4) ? s : view.project(sleighPoint());
        if (!at.visible) return;
        hud.strokeStyle = '#ff6a5a'; hud.lineWidth = 3;
        hud.beginPath(); hud.arc(at.x, at.y, base + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * run.cooldown / run.reload); hud.stroke();
    }
    // The edges of the flying box: a frosty glow on the side of the view the sleigh is
    // close to, and a small map of the box with the sleigh in it.
    function drawEdges() {
        const [lo, hi] = S.band(run), reach = 3.5;
        // Screen left is world +x.
        const near = { left: run.x - (K.X_MAX - reach), right: -K.X_MAX + reach - run.x, top: run.y - (hi - reach), bottom: lo + reach - run.y };
        Object.keys(near).forEach(side => {
            const k = clamp(near[side] / reach, 0, 1);
            if (!k) return;
            const horizontal = side === 'left' || side === 'right', depth = 70;
            const x0 = side === 'right' ? width : 0, y0 = side === 'bottom' ? height : 0;
            const g = horizontal ? hud.createLinearGradient(x0, 0, x0 + (side === 'left' ? depth : -depth), 0) : hud.createLinearGradient(0, y0, 0, y0 + (side === 'top' ? depth : -depth));
            g.addColorStop(0, `rgba(190,230,255,${(0.55 * k).toFixed(3)})`); g.addColorStop(1, 'rgba(190,230,255,0)');
            hud.fillStyle = g;
            if (horizontal) hud.fillRect(side === 'left' ? 0 : width - depth, 0, depth, height); else hud.fillRect(0, side === 'top' ? 0 : height - depth, width, depth);
        });
        // Bottom right.
        const w = clamp(width * 0.13, 56, 88), h = w * (hi - lo) / (2 * K.X_MAX), x = width - w - 14, y = height - h - 14;
        hud.fillStyle = 'rgba(10,14,30,.45)'; rr(hud, x - 4, y - 4, w + 8, h + 8, 6); hud.fill();
        hud.strokeStyle = 'rgba(255,255,255,.45)'; hud.lineWidth = 1.2; hud.strokeRect(x, y, w, h);
        hud.fillStyle = '#ffd27a'; hud.beginPath();
        hud.arc(x + (K.X_MAX - run.x) / (2 * K.X_MAX) * w, y + (hi - run.y) / (hi - lo) * h, 3.5, 0, Math.PI * 2); hud.fill();
    }
    function warning(p) {
        const s = view.project(p);
        if (!s.visible) return;
        hud.fillStyle = '#ff5a4f'; hud.beginPath(); hud.moveTo(s.x, s.y - 15); hud.lineTo(s.x - 13, s.y + 8); hud.lineTo(s.x + 13, s.y + 8); hud.closePath(); hud.fill();
        hud.fillStyle = '#fff'; hud.font = '900 13px system-ui, sans-serif'; hud.textAlign = 'center'; hud.fillText('!', s.x, s.y + 6);
    }
    // A slash's cut lingers a moment in the sleigh's plane after its blade has passed (its
    // `trail`): a bright line across the view, drawn MARK_AHEAD along like the other marks,
    // fading as the moment ends. Being on it then still hurts.
    function drawCuts() {
        run.hazards.forEach(h => {
            if (h.shape !== 'line' || !h.trail) return;
            const span = h.trail + 2 * h.hz + K.FRONT + K.BACK, past = run.z + K.FRONT - (h.z - h.hz);
            if (past < 0 || past > span) return;
            const fade = 1 - past / span, z = run.z + MARK_AHEAD;
            const p = view.project([h.x + h.ax * h.len, h.y + h.ay * h.len, z]), q = view.project([h.x - h.ax * h.len, h.y - h.ay * h.len, z]);
            if (!p.visible || !q.visible) return;
            hud.lineCap = 'round';
            [[12, '#7ff6ff', 0.35], [3, '#ffffff', 0.95]].forEach(([lineWidth, color, alpha]) => {
                hud.globalAlpha = alpha * fade; hud.strokeStyle = color; hud.lineWidth = lineWidth;
                hud.beginPath(); hud.moveTo(p.x, p.y); hud.lineTo(q.x, q.y); hud.stroke();
            });
            hud.globalAlpha = 1; hud.lineCap = 'butt';
        });
    }
    // Where the sleigh is, and so where things hit it: a small coral diamond the size of
    // its hit box, on its line MARK_AHEAD along like the other marks (the middle of the
    // view). The reindeer below it is only scenery. It answers what happens to the sleigh:
    // red and beating while something is about to hit, a red burst when something does,
    // a white glint when something just misses.
    function drawSelf() {
        const s = view.project([run.x, run.y, run.z + MARK_AHEAD]), e = view.project([run.x + K.HALF_W, run.y, run.z + MARK_AHEAD]);
        if (!s.visible) return;
        const base = clamp(Math.abs(e.x - s.x) * 1.6, 6, 14), hit = selfHit / SELF_HIT, glint = selfGlint / SELF_GLINT;
        const r = base * (threatened ? 1.12 + 0.12 * Math.sin(run.time * 18) : 1) * (1 + 0.3 * glint);
        const diamond = d => { hud.beginPath(); hud.moveTo(s.x, s.y - d); hud.lineTo(s.x + d, s.y); hud.lineTo(s.x, s.y + d); hud.lineTo(s.x - d, s.y); hud.closePath(); };
        if (hit) {
            hud.globalAlpha = hit;
            hud.fillStyle = 'rgba(255,60,50,.55)'; diamond(base * 1.15); hud.fill();
            hud.lineWidth = 2.5; hud.strokeStyle = '#ff5a4a'; diamond(base * (1.2 + 2.4 * (1 - hit))); hud.stroke();
            hud.globalAlpha = 1;
        }
        if (threatened && !hit && !glint) { hud.fillStyle = 'rgba(255,59,48,.35)'; diamond(r); hud.fill(); }
        hud.lineWidth = 4; hud.strokeStyle = 'rgba(8,10,24,.55)'; diamond(r); hud.stroke();
        hud.lineWidth = threatened || hit ? 2.6 : 2;
        hud.strokeStyle = glint ? '#ffffff' : threatened || hit ? '#ff3b30' : 'rgba(255,120,110,.95)';
        diamond(r); hud.stroke();
        hud.fillStyle = glint ? '#ffffff' : '#ffe0da'; hud.beginPath(); hud.arc(s.x, s.y, 1.8, 0, Math.PI * 2); hud.fill();
    }
    function corners(x, y, g, color) {
        hud.strokeStyle = color; hud.lineWidth = 3;
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(c => {
            hud.beginPath(); hud.moveTo(x + c[0] * g, y + c[1] * (g - 8)); hud.lineTo(x + c[0] * g, y + c[1] * g); hud.lineTo(x + c[0] * (g - 8), y + c[1] * g); hud.stroke();
        });
    }
    // Things flying head-on are still deep in the fog when they matter: flag them early.
    function drawWarnings() {
        const b = run.boss;
        // The bear is taking aim: red corners close in on the sleigh's line until it throws.
        if (b && b.aim) {
            const s = view.project([run.x, run.y, run.z + MARK_AHEAD]);
            if (s.visible) corners(s.x, s.y, 18 + Math.max(0, b.aim.next - b.time) * 40, '#ff4a3d');
        }
        // The dragon's beam (cyan, following) and its shafts (lilac, fixed): where they
        // will burn, closing in until they fire.
        if (b && b.beam && b.time < b.beam.fire) {
            const left = b.beam.fire - b.time, s = view.project([b.beam.x, b.beam.y, run.z + MARK_AHEAD]);
            if (s.visible) corners(s.x, s.y, 16 + left * 36, '#7ff6ff');
            b.beam.shafts.forEach(f => { const p = view.project([f.x, f.y, run.z + MARK_AHEAD]); if (p.visible) corners(p.x, p.y, 10 + left * 24, '#d4bdff'); });
        }
        // The tin owl's searchlight: a pale beam from its eyes to a disc of light following
        // the sleigh, as wide as the owl's reach; red, pulsing and still once it locks, until
        // the owl dives at it. Drawn SPOT_AHEAD on, where it and how far it is from the
        // sleigh both shrink alike, so whether the sleigh is in the light still reads true.
        if (b && b.spot) {
            const C = B.constants, s = view.project([b.spot.x, b.spot.y, run.z + SPOT_AHEAD]), e = view.project([b.spot.x + C.SPOT_R, b.spot.y, run.z + SPOT_AHEAD]);
            const owl = C.SQUAD[5], eye = view.project([b.x + owl[1][0], b.y + owl[1][1] + 0.4 * owl[2], b.z + owl[1][2] - 0.6 * owl[2]]);
            if (s.visible) {
                const r = Math.max(6, Math.abs(e.x - s.x)), locked = b.time >= b.spot.lockAt, pulse = 0.5 + 0.5 * Math.sin(run.time * 18);
                if (eye.visible) {
                    hud.fillStyle = locked ? 'rgba(255,70,60,.14)' : 'rgba(255,246,200,.12)'; hud.strokeStyle = locked ? 'rgba(255,90,80,.4)' : 'rgba(255,246,200,.35)'; hud.lineWidth = 1.5;
                    hud.beginPath(); hud.moveTo(s.x - r, s.y); hud.lineTo(eye.x, eye.y); hud.lineTo(s.x + r, s.y); hud.closePath(); hud.fill(); hud.stroke();
                }
                hud.fillStyle = locked ? `rgba(255,60,50,${0.2 + 0.15 * pulse})` : 'rgba(255,246,200,.2)';
                hud.beginPath(); hud.arc(s.x, s.y, r, 0, Math.PI * 2); hud.fill();
                hud.lineWidth = 2.5; hud.strokeStyle = locked ? '#ff4a3d' : 'rgba(255,246,200,.9)'; hud.stroke();
            }
        }
        if (Math.floor(run.time * 5) % 2) return;
        run.hazards.forEach(h => { if ((h.kind === 'plane' || h.kind === 'jet') && h.z - run.z > 35) warning([h.x, h.y, h.z]); });
        // The black sleigh lining up to charge or to fire its presents; the dragon to lunge.
        if (b && (b.charge === 'warn' || (b.volley && b.time < b.volley.fire))) warning([b.x, b.y + (b.kind === 'dragon' ? 7.5 * B.constants.DRAGON_SCALE : b.kind === 'rageCat' ? B.constants.CAT_MID : 3.2 * B.constants.RIVAL_SCALE), b.z]);
    }
    // A boss by its name on the route; one still being built (a stand-in) says so.
    function bossName(name, wip) { const n = tx('sleighBosses')[name] || name; return wip ? tx('sleighWip')(n) : n; }
    // A boss with another bar still to come shows it as a thin cyan bar under the first.
    function bossLife(b) { return Math.min(b.hp / b.max, barFill); }
    function drawBossBar() {
        const b = run.boss;
        if (!b) return;
        const k = ui(), w = Math.min(320, width * 0.5), x = width / 2 - w / 2, y = narrowFull() ? 58 : 16 * k, more = b.bar < b.bars;
        hud.fillStyle = 'rgba(10,14,30,.7)'; rr(hud, x - 8, y - 4, w + 16, (more ? 39 : 34) * k, 9); hud.fill();
        hud.fillStyle = '#f4ead6'; hud.font = `700 ${Math.round(12 * k)}px system-ui, "Noto Sans TC", sans-serif`; hud.textAlign = 'center';
        hud.fillText(bossName(b.name, b.wip), width / 2, y + 10 * k);
        const jolt = Math.sin(run.time * 80) * 3 * bossJolt * bossHit / BOSS_HIT, life = bossLife(b);
        hud.fillStyle = 'rgba(255,255,255,.15)'; rr(hud, x + jolt, y + 16 * k, w, 8 * k, 4 * k); hud.fill();
        hud.fillStyle = 'rgba(255,244,222,.9)'; rr(hud, x + jolt, y + 16 * k, w * Math.max(barTrail, life), 8 * k, 4 * k); hud.fill();
        hud.fillStyle = bossHit > 0 ? '#ffb3a8' : '#ff6b5a'; rr(hud, x + jolt, y + 16 * k, w * life, 8 * k, 4 * k); hud.fill();
        if (more) { hud.fillStyle = '#8ff3ff'; rr(hud, x + jolt, y + 26 * k, w, 3 * k, 1.5 * k); hud.fill(); }
    }
    // The sleigh and its reindeer as gl.js draws them: bobbing, dropped DEER_DROP in first
    // person, pitched as they climb or dive and rolled as they turn. Returns where a
    // point of the model (relative to the sleigh) is in the world.
    function bob() { return reduced ? 0 : Math.sin(clock() * 4) * 0.08; }
    function onSleigh(p) {
        const pitch = -run.vy * 0.025, roll = -run.vx * 0.035, cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
        const x = p[0] * cr - p[1] * sr, y = p[0] * sr + p[1] * cr;
        return [run.x + x, run.y + bob() - (show < 0.3 ? DEER_DROP : 0) + y * cp - p[2] * sp, run.z + y * sp + p[2] * cp];
    }
    // Flying through smoke clouds the view for a moment: grey puffs drifting over the
    // world, thinning as the haze clears. The marks drawn after them stay readable.
    function drawHaze() {
        const k = run.haze / K.SMOKE_HAZE;
        if (!(k > 0)) return;
        const r = Math.max(width, height) * 0.42;
        for (let i = 0; i < 6; i++) {
            const a = i / 6 * Math.PI * 2 + run.time * 0.4, x = width / 2 + Math.cos(a) * width * 0.22, y = height / 2 + Math.sin(a) * height * 0.2;
            const g = hud.createRadialGradient(x, y, 0, x, y, r);
            g.addColorStop(0, `rgba(138,134,148,${(0.28 * k).toFixed(3)})`); g.addColorStop(1, 'rgba(138,134,148,0)');
            hud.fillStyle = g; hud.fillRect(0, 0, width, height);
        }
    }
    function drawHud() {
        hud.clearRect(0, 0, width, height);
        threatMark = null;
        if (show < 0.3) drawHaze();
        // The reindeer's red nose glows where the nose is (dimmed with the reindeer in first
        // person, where it is only scenery).
        const nose = view.project(onSleigh([0, 0.85, 3.7]));
        if (nose.visible) {
            const g = hud.createRadialGradient(nose.x, nose.y, 1, nose.x, nose.y, 14);
            g.addColorStop(0, `rgba(255,80,80,${show < 0.3 ? 0.55 : 0.85})`); g.addColorStop(1, 'rgba(255,80,80,0)');
            hud.fillStyle = g; hud.fillRect(nose.x - 14, nose.y - 14, 28, 28);
        }
        hud.fillStyle = '#e8f0ff';
        // Driven snow (a blizzard's) streaks along the wind.
        const m = mood(), streak = m.wind > 0.1;
        if (streak) { hud.strokeStyle = hud.fillStyle; hud.lineCap = 'round'; }
        FLAKES.slice(0, m.flakes).forEach(f => {
            hud.globalAlpha = streak ? 0.5 : 0.38;
            if (streak) { hud.lineWidth = f.r * 1.2; hud.beginPath(); hud.moveTo(f.x * width, f.y * height); hud.lineTo(f.x * width + f.r * 4.5 * m.wind / m.fall * 4, f.y * height - f.r * 4.5); hud.stroke(); }
            else { hud.beginPath(); hud.arc(f.x * width, f.y * height, f.r, 0, Math.PI * 2); hud.fill(); }
        });
        hud.globalAlpha = 1;
        sparks.forEach(p => {
            hud.globalAlpha = Math.max(0, p.life / p.max);
            hud.fillStyle = p.color; hud.beginPath(); hud.arc(p.x, p.y, p.r, 0, Math.PI * 2); hud.fill();
        });
        // A rainbow hit: a colour wheel bursting outward from the target.
        wheels.forEach(w => {
            const s = view.project(w.at), k = w.t / WHEEL_TIME;
            if (!s.visible) return;
            hud.globalAlpha = 1 - k; wheel(s.x, s.y, 14 + 70 * k, 6 * (1 - k) + 1, w.t * 3);
        });
        hud.globalAlpha = 1;
        hud.textAlign = 'center';
        // Popups float up from where things happened, kept inside the view; one whose spot
        // is behind the camera shows in the upper middle instead.
        const k = ui();
        popups.forEach(p => {
            const s = view.project(p.at), size = Math.round(p.size * k);
            hud.globalAlpha = Math.max(0, Math.min(1, (p.max - p.t) / 0.35));
            hud.font = `800 ${size}px system-ui, "Noto Sans TC", sans-serif`;
            hud.lineWidth = 4; hud.strokeStyle = 'rgba(8,10,24,.75)';
            const half = hud.measureText(p.text).width / 2 + 8;
            const x = clamp(s.visible ? s.x : width / 2, half, width - half), y = clamp((s.visible ? s.y : height * 0.38) - (p.lift + p.t * 30) * k, size + 6, height - 8);
            hud.strokeText(p.text, x, y);
            hud.fillStyle = p.rainbow ? rainbowFill(x, size * 4) : p.color; hud.fillText(p.text, x, y);
        });
        hud.globalAlpha = 1;
        drawHealth(k);
        // Full screen hides the page's readouts: the district goes under the presents bar,
        // which makes room for the pause button.
        const right = full ? width - 58 : width - 16 * k, presents = deliveringNow();
        if (presents) drawGifts(k, right);
        if (full) {
            hud.textAlign = 'right';
            hud.font = `700 ${Math.max(10, Math.round(11 * k))}px system-ui, sans-serif`; hud.fillStyle = 'rgba(244,234,214,.75)';
            hud.fillText(run.districts ? t('sleighStage') + ' ' + (run.stage + 1) + ' / 5' : t('sleighFight') + ' ' + fightNo(), right, (presents ? 50 : 30) * k);
        }
        hud.textAlign = 'center';
        drawBossBar();
        if (banner) {
            // Shrunk to fit a narrow stage.
            hud.globalAlpha = Math.max(0, Math.min(1, banner.t / 0.3, (banner.life - banner.t) / 0.4));
            let size = Math.round(19 * k);
            hud.font = `700 ${size}px system-ui, "Noto Sans TC", sans-serif`;
            const fits = (width - 24) / (hud.measureText(banner.text).width + 34 * k);
            if (fits < 1) { size = Math.floor(size * fits); hud.font = `700 ${size}px system-ui, "Noto Sans TC", sans-serif`; }
            const w = hud.measureText(banner.text).width + 34 * k, h = size + 15 * k;
            const y = narrowFull() ? (run.boss ? 58 + 34 * k + 8 : 58) : (run.boss ? 66 : 46) * k;
            hud.fillStyle = 'rgba(10,14,30,.72)'; rr(hud, width / 2 - w / 2, y, w, h, h / 2); hud.fill();
            hud.fillStyle = banner.color; hud.textAlign = 'center'; hud.fillText(banner.text, width / 2, y + h / 2 + size * 0.36);
            hud.globalAlpha = 1;
        }
        // A knock: red closing in from the edges. A heart won back: a warm pink glow.
        if (flash > 0) edgeGlow('255,45,45', 0.7 * flash / FLASH, 0.22);
        if (healGlow > 0) edgeGlow('255,140,190', 0.5 * healGlow / HEAL_GLOW, 0.3);
        if (whiteout > 0) { hud.fillStyle = `rgba(255,250,235,${(whiteout * 0.7).toFixed(3)})`; hud.fillRect(0, 0, width, height); }
        if (arenaFx) {
            const a = arenaFx.t < K.ARENA_SWAP ? arenaFx.t / K.ARENA_SWAP : 1 - (arenaFx.t - K.ARENA_SWAP) / ARENA_CLEAR;
            hud.fillStyle = `rgba(240,248,255,${smooth(0, 1, a).toFixed(3)})`; hud.fillRect(0, 0, width, height);
        }
        if (shell && shell.isPlaying() && show < 0.3) { drawEdges(); drawWarnings(); drawCuts(); drawThreats(); drawSelf(); drawLock(); drawStick(); }
        if (lesson && shell && shell.isPlaying()) drawLesson();
    }
    // On the first night, a glimpse of the second's Frost Phoenix: partway through the
    // countryside's flight (CAMEO, seconds) it crosses the far sky, high over the band.
    const CAMEO = [24, 33];
    function cameo() {
        if (!insider || run.night !== 1 || run.stage !== 0 || run.phase !== 'travel' || run.phaseTime < CAMEO[0] || run.phaseTime > CAMEO[1]) return null;
        const k = (run.phaseTime - CAMEO[0]) / (CAMEO[1] - CAMEO[0]);
        return { at: [150 - 300 * k, S.band(run)[1] + 14 + 3 * Math.sin(k * 6), run.z + 70], dir: -1, scale: 1.4 };
    }
    function render() {
        if (!view) return;
        camera();
        const pal = palette();
        drawSky(pal);
        view.render({ run, time: clock(), fog: pal.horizon.map(n => n / 255), fogNear: pal.mood.fog[0], fogFar: pal.mood.fog[1], ambient: [0.4 + pal.dawn * 0.2, 0.44 + pal.dawn * 0.12, 0.58],
            blink: run.invuln > 0 && !run.over && Math.floor(run.time * 14) % 2 === 1, bob: bob(), cameo: cameo(),
            firstPerson: show < 0.3, deerDrop: DEER_DROP, spotlight: 0.4 * smooth(0.3, 1, show), bossHit: reduced ? 0 : bossJolt * bossHit / BOSS_HIT });
        drawHud();
    }

    // ---------------- Feedback ----------------
    function popup(text, at, color, size, lift) { popups.push({ text, at, color, size: size || 18, lift: lift || 0, t: 0, max: 1 }); }
    function burst(at, color, n) {
        if (reduced) return;
        const s = view.project(at);
        if (!s.visible) return;
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 120;
            sparks.push({ x: s.x, y: s.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 0.6, max: 0.6, r: 1.5 + Math.random() * 2.5, color });
        }
    }
    // ---------------- Sound ----------------
    // All synthesised (js/shell-core.js): tones and filtered noise, layered and sequenced.
    const A = AC.audio;
    function later(ms, fn) { setTimeout(fn, ms); }
    function bell(f, vol, dur) { A.tone(f, dur || 0.45, { type: 'sine', volume: vol, detune: 6 }); A.tone(f * 2.76, (dur || 0.45) * 0.35, { type: 'sine', volume: vol * 0.3 }); }
    function jingle(vol) { [0, 55, 120].forEach(ms => later(ms, () => A.noise(0.07, { volume: vol, filter: { type: 'highpass', freq: 6500 } }))); }
    function kick(f, vol, dur) { A.tone(f, dur || 0.2, { type: 'sine', slideTo: f * 0.35, volume: vol }); }
    function snare(vol) { A.noise(0.1, { volume: vol, filter: { type: 'highpass', freq: 1700 } }); A.tone(200, 0.06, { type: 'triangle', volume: vol * 0.5 }); }
    function whoosh(vol, from, to, dur) { A.noise(dur, { volume: vol, attack: dur * 0.4, filter: { type: 'bandpass', freq: from, to } }); }
    function clack(vol) { A.tone(500 + Math.random() * 700, 0.045, { type: 'square', volume: vol, filter: { type: 'bandpass', freq: 1500 } }); A.noise(0.03, { volume: vol * 0.8, filter: { type: 'bandpass', freq: 2200 } }); }
    function brass(notes, vol, dur) { notes.forEach(f => A.tone(f, dur, { type: 'sawtooth', volume: vol, detune: 9, attack: 0.03, filter: { type: 'lowpass', freq: 1400, to: 500 } })); }
    function arpeggio(notes, gap, vol, type) { notes.forEach((f, i) => later(i * gap, () => A.tone(f, 0.16, { type: type || 'triangle', volume: vol }))); }
    // Each boss arrives with its own call.
    const BOSS_CALLS = {
        snowman() { brass([98, 147], 0.07, 0.8); kick(70, 0.2, 0.5); [320, 640].forEach(ms => later(ms, () => A.tone(131, 0.28, { type: 'sawtooth', slideTo: 104, volume: 0.07, filter: { type: 'lowpass', freq: 700 } }))); whoosh(0.06, 300, 1200, 1.2); },
        // A flurry of chirps, then the owl's hoot.
        birds() { for (let i = 0; i < 7; i++) later(i * 70 + Math.random() * 40, () => A.tone(2200 + Math.random() * 1400, 0.08, { type: 'sine', slideTo: 3200 + Math.random() * 800, volume: 0.035 })); later(600, () => { A.tone(392, 0.35, { type: 'sine', volume: 0.07 }); later(380, () => A.tone(349, 0.5, { type: 'sine', volume: 0.07 })); }); },
        // Servos whining up, a few beeps, the jet roaring.
        mechSnowman() { A.tone(180, 0.7, { type: 'square', slideTo: 420, volume: 0.035, filter: { type: 'lowpass', freq: 1300 } }); A.noise(1, { volume: 0.07, attack: 0.25, filter: { type: 'bandpass', freq: 380, to: 1300 } }); kick(60, 0.2, 0.6); later(420, () => arpeggio([880, 660, 1175], 90, 0.04, 'square')); },
        nutcracker() { for (let i = 0; i < 10; i++) later(i * 45, () => snare(0.02 + i * 0.006)); later(480, () => { brass([196, 294], 0.08, 0.5); kick(80, 0.2); }); later(760, () => brass([262, 392], 0.08, 0.6)); },
        bear() { for (let i = 0; i < 8; i++) later(i * (95 - i * 7), () => clack(0.06)); later(560, () => [1046, 784, 880, 659, 698].forEach((f, i) => later(i * 130, () => bell(f, 0.06, 0.35)))); },
        rival() { jingle(0.05); later(150, () => jingle(0.05)); A.tone(65, 0.9, { type: 'sawtooth', slideTo: 98, detune: 20, volume: 0.09, filter: { type: 'lowpass', freq: 500, to: 1200 } }); later(350, () => brass([110, 131, 165], 0.06, 0.9)); },
        dragon() { A.noise(1.3, { volume: 0.2, attack: 0.3, filter: { type: 'bandpass', freq: 500, to: 140 } }); A.tone(82, 1.3, { type: 'sawtooth', slideTo: 52, detune: 30, volume: 0.1, attack: 0.25, filter: { type: 'lowpass', freq: 900, to: 260 } }); later(900, () => [2637, 3136, 3951].forEach((f, i) => later(i * 70, () => A.tone(f, 0.3, { type: 'sine', volume: 0.03 })))); },
        gingerbread() { [1568, 1319, 1568, 2093, 1760, 1568].forEach((f, i) => later(i * 110, () => bell(f, 0.06, 0.25))); later(700, () => jingle(0.05)); },
        // Servos clicking, the squad's chirps gone metallic, a jet's roar.
        mechBirds() { for (let i = 0; i < 6; i++) later(i * 80, () => clack(0.04)); later(520, () => { for (let i = 0; i < 6; i++) later(i * 60, () => A.tone(2000 + Math.random() * 1200, 0.07, { type: 'square', slideTo: 2900, volume: 0.02 })); }); later(950, () => A.noise(0.8, { volume: 0.08, attack: 0.1, filter: { type: 'bandpass', freq: 900, to: 300 } })); },
        // The regiment's drum roll, then hydraulics hissing and a clank.
        mechSoldiers() { for (let i = 0; i < 8; i++) later(i * 45, () => snare(0.02 + i * 0.006)); later(420, () => { A.noise(0.5, { volume: 0.08, filter: { type: 'highpass', freq: 2500 } }); A.tone(160, 0.4, { type: 'square', slideTo: 320, volume: 0.03, filter: { type: 'lowpass', freq: 900 } }); }); later(800, () => { kick(70, 0.18, 0.3); clack(0.06); }); },
        // Cowbells clanging and chains rattling, then a deep snarling growl.
        krampus() { for (let i = 0; i < 6; i++) later(i * 110 + Math.random() * 40, () => { bell(520 + Math.random() * 180, 0.05, 0.3); clack(0.04); }); later(650, () => { A.tone(70, 1.1, { type: 'sawtooth', slideTo: 52, detune: 35, volume: 0.09, attack: 0.08, filter: { type: 'lowpass', freq: 520 } }); A.noise(1, { volume: 0.07, attack: 0.1, filter: { type: 'bandpass', freq: 380, to: 160 } }); }); },
        // A deep rumbling purr, a long low meow, its collar bell.
        // The playful one: a bright meow, a purr and its bell jingling.
        yuleCat() { A.tone(620, 0.5, { type: 'triangle', slideTo: 880, attack: 0.05, volume: 0.05 }); later(260, () => A.tone(900, 0.4, { type: 'triangle', slideTo: 520, volume: 0.05 })); later(500, () => A.noise(0.7, { volume: 0.04, attack: 0.1, filter: { type: 'lowpass', freq: 240 } })); later(700, () => { bell(1760, 0.05, 0.3); later(120, () => bell(2093, 0.04, 0.3)); }); },
        rageCat() { A.tone(55, 1.1, { type: 'sawtooth', detune: 20, volume: 0.07, attack: 0.2, filter: { type: 'lowpass', freq: 260 } }); A.noise(1.1, { volume: 0.06, attack: 0.2, filter: { type: 'lowpass', freq: 220 } }); later(650, () => A.tone(330, 0.9, { type: 'sawtooth', slideTo: 220, attack: 0.12, volume: 0.06, filter: { type: 'bandpass', freq: 900, to: 600 } })); later(1250, () => bell(1760, 0.05, 0.4)); },
        icebird() { [0, 260].forEach(ms => later(ms, () => A.tone(1400, 0.5, { type: 'sawtooth', slideTo: 2300, detune: 30, attack: 0.04, volume: 0.05, filter: { type: 'bandpass', freq: 2200 } }))); whoosh(0.1, 300, 1400, 0.9); later(700, () => [2093, 2637, 3136].forEach((f, i) => later(i * 80, () => A.tone(f, 0.35, { type: 'sine', volume: 0.03 })))); },
    };
    // What each boss throws sounds like what it is.
    const THROWS = {
        snowballs() { whoosh(0.09, 250, 900, 0.45); kick(90, 0.12, 0.3); },
        snowball() { whoosh(0.035, 500, 1500, 0.22); },
        // The bird squad's murmuration: a soft rush of many wings and chirps; its V: a swoop
        // and a cry. The mech birds' lanes: tin wings rattling.
        cloud() { A.noise(1.2, { volume: 0.08, attack: 0.3, filter: { type: 'bandpass', freq: 1400, to: 2200 } }); for (let i = 0; i < 9; i++) later(i * 90 + Math.random() * 60, () => A.tone(2800 + Math.random() * 1200, 0.05, { type: 'sine', volume: 0.02 })); },
        lanes() { A.noise(0.9, { volume: 0.07, attack: 0.15, filter: { type: 'bandpass', freq: 2400, to: 1200 } }); for (let i = 0; i < 8; i++) later(i * 50, () => clack(0.025)); },
        vee() { whoosh(0.08, 600, 2400, 0.4); A.tone(1800, 0.18, { type: 'triangle', slideTo: 2600, volume: 0.04 }); },
        // A flock of sparrows: a burst of chirps; a mob of crows: harsh caws, one after
        // another; an owl coming out of the dark: a soft hoot, and nothing as it swoops.
        sparrows() { for (let i = 0; i < 8; i++) later(i * 55 + Math.random() * 30, () => A.tone(1500 + Math.random() * 900, 0.1, { type: 'sawtooth', slideTo: 2600, volume: 0.025, filter: { type: 'lowpass', freq: 3200 } })); },
        mob() { [0, 190, 380].forEach(ms => later(ms + Math.random() * 40, () => { A.tone(640 + Math.random() * 80, 0.17, { type: 'sawtooth', slideTo: 470, detune: 30, volume: 0.05, filter: { type: 'lowpass', freq: 1900 } }); A.noise(0.12, { volume: 0.03, filter: { type: 'bandpass', freq: 1400 } }); })); },
        owl() { [0, 420].forEach((ms, i) => later(ms, () => A.tone(i ? 340 : 380, i ? 0.5 : 0.28, { type: 'sine', slideTo: i ? 300 : 350, attack: 0.06, volume: 0.05 }))); },
        // The mech birds: a tin crow's clanking caw as it sets off; the owl's searchlight
        // humming on, a double beep as it locks, a falling screech as it dives.
        crow() { A.tone(720, 0.14, { type: 'square', slideTo: 520, volume: 0.025, filter: { type: 'lowpass', freq: 2200 } }); clack(0.03); },
        spot() { A.tone(180, 0.9, { type: 'sawtooth', slideTo: 240, attack: 0.2, volume: 0.025, filter: { type: 'lowpass', freq: 900 } }); },
        lock() { [0, 110].forEach(ms => later(ms, () => A.tone(1760, 0.07, { type: 'square', volume: 0.035 }))); },
        dive() { A.tone(2400, 0.6, { type: 'sawtooth', slideTo: 700, volume: 0.025, filter: { type: 'lowpass', freq: 3000 } }); whoosh(0.07, 400, 1800, 0.5); },
        // The Yule Cat's web of yarn: soft twangs as the strands pull taut.
        web() { [0, 90, 180].forEach((ms, i) => later(ms, () => A.tone(330 + i * 110, 0.25, { type: 'triangle', slideTo: 260 + i * 110, volume: 0.04 }))); },
        // The mech snowman's grid barrage: a cannon thump and a clank; its sweeping
        // column: a rising mechanical whirr.
        grid() { kick(70, 0.14, 0.25); A.tone(320, 0.14, { type: 'square', slideTo: 160, volume: 0.04 }); A.noise(0.18, { volume: 0.05, filter: { type: 'bandpass', freq: 900 } }); },
        sweep() { A.tone(170, 0.9, { type: 'sawtooth', slideTo: 340, volume: 0.04, filter: { type: 'lowpass', freq: 900 } }); whoosh(0.06, 300, 1500, 0.8); },
        row() { kick(78, 0.16); later(110, () => snare(0.07)); later(220, () => snare(0.05)); },
        aimed() { A.tone(540, 0.09, { type: 'triangle', slideTo: 260, volume: 0.07 }); clack(0.05); },
        blocks() { for (let i = 0; i < 6; i++) later(Math.random() * 240, () => clack(0.05)); },
        present() { A.tone(1250, 0.07, { type: 'square', slideTo: 480, volume: 0.035, filter: { type: 'lowpass', freq: 3000 } }); },
        coal() { A.noise(0.25, { volume: 0.022, filter: { type: 'highpass', freq: 2600 } }); whoosh(0.03, 200, 700, 0.25); },
        crows() { [0, 170].forEach(ms => later(ms, () => A.tone(640, 0.13, { type: 'sawtooth', slideTo: 470, volume: 0.04, filter: { type: 'lowpass', freq: 1600 } }))); },
        icicles() { for (let i = 0; i < 4; i++) later(i * 45, () => A.tone(2200 + Math.random() * 1600, 0.12, { type: 'sine', volume: 0.025 })); },
        wisps() { A.tone(900, 0.7, { type: 'sine', slideTo: 1500, detune: 25, attack: 0.25, volume: 0.04 }); },
        beam() { A.noise(0.5, { volume: 0.13, filter: { type: 'bandpass', freq: 1400, to: 400 } }); A.tone(220, 2, { type: 'sawtooth', slideTo: 165, detune: 15, attack: 0.05, volume: 0.05, filter: { type: 'lowpass', freq: 1300 } }); A.tone(1760, 2, { type: 'sine', detune: 30, volume: 0.015 }); },
        twister() { A.noise(1.4, { volume: 0.09, attack: 0.4, filter: { type: 'bandpass', freq: 300, to: 1100 } }); A.tone(140, 1.2, { type: 'sawtooth', slideTo: 210, detune: 25, attack: 0.3, volume: 0.025, filter: { type: 'lowpass', freq: 600 } }); },
        slash() { whoosh(0.06, 900, 3800, 0.16); A.tone(2400, 0.08, { type: 'sine', slideTo: 3600, volume: 0.02 }); },
        gingerlings() { [0, 90, 180, 270].forEach((ms, i) => later(ms, () => A.tone(1300 + i * 220, 0.09, { type: 'square', slideTo: 1900 + i * 220, volume: 0.03 }))); },
        // The gingerbread man's syrup: a squelchy squeeze and a glug; his cream: a soft hiss;
        // a cane: a light whirr.
        syrup() { A.tone(180, 0.35, { type: 'sine', slideTo: 90, volume: 0.08 }); A.noise(0.3, { volume: 0.05, attack: 0.05, filter: { type: 'lowpass', freq: 700, to: 250 } }); [0, 140, 280].forEach(ms => later(ms + 200, () => A.tone(260, 0.12, { type: 'sine', slideTo: 170, volume: 0.05 }))); },
        cream() { A.noise(0.35, { volume: 0.05, attack: 0.05, filter: { type: 'bandpass', freq: 900, to: 400 } }); A.tone(300, 0.25, { type: 'sine', slideTo: 200, volume: 0.05 }); },
        cane() { whoosh(0.05, 900, 2600, 0.3); A.tone(1500, 0.2, { type: 'triangle', slideTo: 1200, volume: 0.015 }); },
        feathers() { whoosh(0.07, 1200, 4200, 0.3); for (let i = 0; i < 3; i++) later(i * 40, () => A.tone(2600 + i * 400, 0.1, { type: 'sine', volume: 0.02 })); },
        // A frost-fire pinwheel: a roar of cold flame, each spoke whooshing round, a high
        // shimmer over it; a crystal curtain: a long glassy rustle of falling ice.
        pinwheel() { A.noise(2.6, { volume: 0.1, attack: 0.3, filter: { type: 'bandpass', freq: 600, to: 1800 } }); for (let i = 0; i < 8; i++) later(i * 320, () => whoosh(0.05, 500, 1600, 0.25)); A.tone(1320, 2.4, { type: 'sine', volume: 0.015, detune: 20 }); },
        curtain() { A.noise(2.2, { volume: 0.06, attack: 0.4, filter: { type: 'highpass', freq: 5200 } }); for (let i = 0; i < 10; i++) later(i * 170 + Math.random() * 80, () => A.tone(2800 + Math.random() * 2000, 0.12, { type: 'sine', volume: 0.018 })); },
        // Krampus: his chain rattling as it swings out; a cowbell's clang; the swish and
        // crack of his birch switch. The reborn phoenix's comets: a deep icy roar.
        chain() { for (let i = 0; i < 7; i++) later(i * 45, () => clack(0.045)); whoosh(0.07, 250, 900, 0.6); },
        bell() { bell(600 + Math.random() * 120, 0.06, 0.35); A.tone(300, 0.2, { type: 'square', slideTo: 260, volume: 0.02, filter: { type: 'lowpass', freq: 1200 } }); },
        birch() { whoosh(0.08, 1200, 4200, 0.22); later(160, () => A.noise(0.06, { volume: 0.12, filter: { type: 'highpass', freq: 2400 } })); },
        comets() { A.noise(0.9, { volume: 0.1, attack: 0.05, filter: { type: 'bandpass', freq: 900, to: 300 } }); for (let i = 0; i < 5; i++) later(i * 60, () => A.tone(2400 + Math.random() * 1400, 0.25, { type: 'sine', volume: 0.02 })); },
        // The mech soldiers: a gunner's pop as its jaw snaps; a musician's brassy blast; a
        // charger's clanking dash; the squad's popguns, a quick triple pop.
        gunner() { A.tone(620, 0.07, { type: 'sine', slideTo: 260, volume: 0.05 }); A.noise(0.05, { volume: 0.05, filter: { type: 'bandpass', freq: 1700 } }); clack(0.03); },
        horn() { [0, 400, 800].forEach(ms => later(ms, () => A.tone(233, 0.32, { type: 'sawtooth', slideTo: 247, detune: 12, attack: 0.03, volume: 0.04, filter: { type: 'lowpass', freq: 1600 } }))); },
        charge() { for (let i = 0; i < 6; i++) later(i * 70, () => clack(0.04)); whoosh(0.06, 300, 1100, 0.5); },
        // The squad's wall: a snare roll as the soldiers fly in to line up (its bugle call is
        // the charge warning); a rush as the row charges.
        wall() { for (let i = 0; i < 20; i++) later(200 + i * 60, () => snare(0.02 + i * 0.002)); },
        wallCharge() { A.noise(1.1, { volume: 0.12, attack: 0.08, filter: { type: 'bandpass', freq: 500, to: 1800 } }); kick(70, 0.12, 0.3); for (let i = 0; i < 6; i++) later(i * 70, () => clack(0.04)); },
        goldnuts() { [0, 40, 80].forEach(ms => later(ms, () => { A.tone(880, 0.06, { type: 'sine', slideTo: 420, volume: 0.05 }); A.noise(0.04, { volume: 0.05, filter: { type: 'bandpass', freq: 2200 } }); })); },
        // The Yule Cat: a hiss and a rush as it pounces; soft bounces of yarn; a pine's
        // creak and crash; a spire's stone cracking and its blocks tumbling; the rake of its
        // claws; a long angry hiss as it bristles, and a rattling spray as its needles fly.
        hiss() { A.noise(0.6, { volume: 0.1, attack: 0.05, filter: { type: 'highpass', freq: 2600 } }); A.tone(520, 0.5, { type: 'sawtooth', slideTo: 380, detune: 40, volume: 0.02, filter: { type: 'lowpass', freq: 1400 } }); },
        needles() { for (let i = 0; i < 6; i++) later(i * 25, () => A.noise(0.08, { volume: 0.05, filter: { type: 'bandpass', freq: 3600 + i * 300, to: 1800 } })); whoosh(0.06, 900, 3400, 0.3); },
        spire() { kick(55, 0.18, 0.4); A.noise(0.5, { volume: 0.14, filter: { type: 'lowpass', freq: 1800, to: 300 } }); for (let i = 0; i < 6; i++) later(120 + i * 60 + Math.random() * 30, () => clack(0.06)); },
        pounce() { A.noise(0.35, { volume: 0.09, filter: { type: 'highpass', freq: 3000 } }); later(200, () => whoosh(0.12, 300, 1200, 0.7)); },
        grab() { [0, 70].forEach(ms => later(ms, () => A.noise(0.12, { volume: 0.07, filter: { type: 'bandpass', freq: 2600, to: 1300 } }))); A.tone(420, 0.25, { type: 'sawtooth', slideTo: 300, volume: 0.03, filter: { type: 'lowpass', freq: 1200 } }); },
        yarn() { for (let i = 0; i < 4; i++) later(i * 90 + Math.random() * 40, () => A.tone(240 + Math.random() * 120, 0.14, { type: 'sine', slideTo: 420, volume: 0.05 })); },
        tree() { A.tone(140, 0.6, { type: 'sawtooth', slideTo: 90, volume: 0.035, filter: { type: 'lowpass', freq: 500 } }); later(500, () => { A.noise(0.6, { volume: 0.12, filter: { type: 'lowpass', freq: 1200, to: 200 } }); kick(60, 0.15, 0.4); }); },
        claw() { [0, 40, 80, 120].forEach(ms => later(ms, () => A.noise(0.1, { volume: 0.045, filter: { type: 'bandpass', freq: 3200, to: 1600 } }))); A.tone(1900, 0.12, { type: 'sawtooth', slideTo: 1100, volume: 0.015 }); },
        lunge() { A.noise(0.9, { volume: 0.16, attack: 0.05, filter: { type: 'bandpass', freq: 700, to: 200 } }); A.tone(90, 0.9, { type: 'sawtooth', slideTo: 55, detune: 30, volume: 0.09, filter: { type: 'lowpass', freq: 800, to: 300 } }); },
    };
    let whooshAt = 0;
    function sound(name, e) {
        if (name === 'shoot') { whoosh(0.05, 1500, 4200, 0.13); A.tone(660, 0.08, { type: 'sine', slideTo: 990, volume: 0.04 }); }
        else if (name === 'deliver') { bell(1319, 0.08); later(80, () => bell(1760, 0.08)); jingle(0.03); }
        else if (name === 'perfect') later(150, () => arpeggio([2093, 2637, 3136], 55, 0.05, 'sine'));
        else if (name === 'rainbow') later(120, () => { arpeggio([2093, 2637, 3136, 4186, 5274], 45, 0.05, 'sine'); jingle(0.05); later(240, () => bell(2093, 0.06, 0.6)); });
        else if (name === 'heart') arpeggio([660, 880, 1320, 1760], 55, 0.07, 'sine');
        else if (name === 'heartIn') { whoosh(0.05, 2400, 900, 0.35); later(120, () => bell(1568, 0.05, 0.4)); }
        else if (name === 'heartLost') { arpeggio([880, 660, 494], 90, 0.06, 'sine'); whoosh(0.05, 1800, 600, 0.6); }
        else if (name === 'miss') A.tone(170, 0.12, { type: 'triangle', slideTo: 90, volume: 0.07 });
        else if (name === 'blocked') { A.noise(0.14, { volume: 0.12, filter: { type: 'lowpass', freq: 600 } }); A.tone(120, 0.12, { type: 'square', slideTo: 60, volume: 0.05, filter: { type: 'lowpass', freq: 500 } }); }
        else if (name === 'hit') { A.noise(0.42, { volume: 0.2, filter: { type: 'lowpass', freq: 2500, to: 150 } }); A.tone(110, 0.35, { type: 'sawtooth', slideTo: 40, volume: 0.12, filter: { type: 'lowpass', freq: 800 } }); later(40, () => A.tone(880, 0.12, { type: 'square', slideTo: 440, volume: 0.03 })); }
        else if (name === 'dead') A.tone(440, 1, { type: 'sawtooth', slideTo: 90, volume: 0.07, filter: { type: 'lowpass', freq: 1500, to: 300 } });
        // Into smoke: a soft, muffled rush.
        else if (name === 'smoke') A.noise(0.6, { volume: 0.07, attack: 0.1, filter: { type: 'lowpass', freq: 700, to: 250 } });
        else if (name === 'whoosh') {
            // Something just flew past close by; not straight after a knock, and not a flurry.
            if (run.time - whooshAt < 0.25 || run.invuln > 0) return;
            whooshAt = run.time; whoosh(0.07, 450 + Math.random() * 200, 2600, 0.24);
        }
        else if (name === 'stage') arpeggio([659, 659, 659], 150, 0.06, 'sine');
        else if (name === 'stomp') { kick(55, 0.07, 0.25); later(60, () => bell(1760, 0.015, 0.25)); }
        else if (name === 'boss') { (BOSS_CALLS[e.kind] || BOSS_CALLS.snowman)(); }
        else if (name === 'throw') { if (THROWS[e.what]) THROWS[e.what](); }
        else if (name === 'bossHit') {
            // Higher as the boss weakens.
            const f = 280 + 420 * (1 - e.hp / e.max);
            A.noise(0.06 + 0.03 * e.damage, { volume: 0.06 + 0.05 * e.damage, filter: { type: 'bandpass', freq: 1500 } }); A.tone(f, 0.13, { type: 'square', slideTo: f / 2, volume: 0.07 }); kick(125 - 15 * e.damage, 0.06 + 0.05 * e.damage, 0.12 + 0.05 * e.damage);
            if (e.perfect) bell(f * 4, 0.05, 0.3);
        }
        else if (name === 'bossDown') {
            A.noise(1.3, { volume: 0.24, filter: { type: 'lowpass', freq: 2200, to: 100 } }); kick(90, 0.28, 0.9);
            later(450, () => { arpeggio([523, 659, 784, 1046], 110, 0.1); arpeggio([262, 330, 392, 523], 110, 0.04, 'square'); });
            later(900, () => { [1046, 1319, 1568].forEach(f => A.tone(f, 0.7, { type: 'triangle', volume: 0.06 })); jingle(0.05); });
        }
        else if (name === 'aim') { for (let i = 0; i < 7; i++) later(i * 70, () => clack(0.05)); later(520, () => [0, 120].forEach(ms => later(ms, () => A.tone(1760, 0.08, { type: 'square', volume: 0.04 })))); }
        else if (name === 'charge') {
            // Each boss's own warning: the dragon rears up with a growl; the raging cat
            // yowls; the toy soldiers' bugle sounds the charge; the black sleigh sounds its klaxon.
            const kind = run.boss && run.boss.kind;
            if (kind === 'dragon') { A.tone(70, 1, { type: 'sawtooth', slideTo: 140, detune: 35, attack: 0.2, volume: 0.09, filter: { type: 'lowpass', freq: 500, to: 1400 } }); A.noise(1, { volume: 0.08, attack: 0.4, filter: { type: 'bandpass', freq: 400, to: 900 } }); }
            else if (kind === 'rageCat') { A.tone(420, 0.7, { type: 'sawtooth', slideTo: 760, detune: 25, attack: 0.08, volume: 0.05, filter: { type: 'lowpass', freq: 1800 } }); later(450, () => A.tone(760, 0.4, { type: 'sawtooth', slideTo: 380, detune: 25, volume: 0.045, filter: { type: 'lowpass', freq: 1800 } })); }
            else if (kind === 'mechSoldiers') [[392, 0], [523, 140], [659, 280], [784, 420], [659, 640], [784, 780]].forEach(([f, ms], i) => later(ms, () => brass([f], 0.045, i === 5 ? 0.6 : 0.13)));
            else { [880, 660, 880, 660].forEach((f, i) => later(i * 120, () => A.tone(f, 0.1, { type: 'square', volume: 0.05 }))); A.tone(60, 1, { type: 'sawtooth', slideTo: 180, volume: 0.08, filter: { type: 'lowpass', freq: 400, to: 1600 } }); }
        }
        // A boss going on to its next bar: a roar and a crack of ice; the phoenix reborn: a
        // burst of cold flame and its cry, rising.
        else if (name === 'bossBar' && e.kind === 'icebird') {
            A.noise(1.4, { volume: 0.06, attack: 0.5, filter: { type: 'highpass', freq: 3500 } }); A.tone(660, 1.2, { type: 'sine', slideTo: 1320, attack: 0.4, volume: 0.03 });
            later(250, () => BOSS_CALLS.icebird()); later(700, () => arpeggio([1046, 1319, 1568, 2093, 2637], 70, 0.06, 'sine'));
        }
        // The dragon on its second bar: a deep swell, then a roar that rises (a knock falls),
        // and ice ringing.
        else if (name === 'bossBar') {
            A.tone(48, 1.6, { type: 'sine', slideTo: 62, attack: 0.6, volume: 0.09 });
            later(400, () => { A.tone(70, 1.1, { type: 'sawtooth', slideTo: 118, detune: 25, attack: 0.35, volume: 0.07, filter: { type: 'lowpass', freq: 700, to: 1500 } }); A.noise(1.1, { volume: 0.05, attack: 0.45, filter: { type: 'bandpass', freq: 800, to: 1600 } }); });
            later(1000, () => [2637, 3136, 3951].forEach((f, i) => later(i * 90, () => A.tone(f, 0.4, { type: 'sine', volume: 0.02 }))));
        }
        else if (name === 'beam') {
            const aim = B.constants.BEAM_AIM;
            A.tone(200, aim, { type: 'sine', slideTo: 900, attack: aim * 0.85, volume: 0.07 }); A.tone(400, aim, { type: 'triangle', slideTo: 1800, attack: aim * 0.85, volume: 0.03 });
            for (let i = 0; i < 6; i++) later(aim * 1000 * (1 - 0.5 / (i + 1)), () => A.tone(1400 + i * 180, 0.06, { type: 'sine', volume: 0.03 }));
        }
        else if (name === 'volley') [0, 90, 180, 270].forEach(ms => later(ms, () => A.tone(1500, 0.04, { type: 'square', volume: 0.045 })));
        else if (name === 'learn') arpeggio([784, 1175], 90, 0.05, 'sine');
    }
    // While a boss fights, a low drum keeps time, quickening as it weakens.
    let beatIn = 0, beat = 0;
    function bossDrum(dt) {
        const b = run.boss;
        if (!b || run.over) { beatIn = 0; return; }
        if ((beatIn -= dt) > 0) return;
        beatIn = 60 / (108 + 52 * (1 - b.hp / b.max));
        if (beat++ % 2) A.noise(0.03, { volume: 0.015, filter: { type: 'highpass', freq: 7000 } });
        else kick(62, 0.07, 0.22);
    }
    // Every hit says so: green a plain "hit", gold and rainbow louder, with their own sparkle.
    function graded(e, size, lift) {
        if (e.phase === 'rainbow') {
            popups.push({ text: t('sleighRainbow'), at: e.at, color: '#ffffff', rainbow: true, size: size + 3, lift, t: 0, max: 1.1 });
            ['#ff6b6b', '#ffe45c', '#6ee08a', '#5cc8ff', '#b78cff'].forEach(c => burst(e.at, c, 6));
            wheels.push({ at: e.at, t: 0 });
            sound('rainbow');
        } else if (e.phase === 'perfect') { popup(t('sleighPerfect'), e.at, '#ffd45c', size, lift); sound('perfect'); }
        else popup(t('sleighHit'), e.at, '#7cf0a0', size - 2, lift);
    }
    // Just ahead of the sleigh, in view from the first-person seat.
    function sleighPoint() { return [run.x, run.y + 0.6, run.z + 10]; }
    function handle(e) {
        if (e.type === 'shoot') { sound(e.miss ? 'miss' : 'shoot'); if (!e.miss) learn(); }
        else if (e.type === 'deliver') {
            graded(e, 15, 36);
            burst(e.at, '#ffd77a', 18); burst(e.at, '#ffffff', 8);
            if (e.fill) giftFx = GIFT_FX;
            if (e.fill && !giftsAt && due('gifts')) giftsAt = run.time + 0.7;
            sound('deliver');
        } else if (e.type === 'filled') {
            // A district done is shown like a boss beaten: the camera swings out to Santa.
            banner = { text: t('sleighFilled'), color: '#ffd45c', t: 0, life: 2.4 };
            giftFx = GIFT_FX;
            showUntil = run.time + 2.6;
            sound('stage');
        } else if (e.type === 'miss') {
            if (e.reason === 'early') popup(t('sleighEarly'), e.at, '#ffb3a3', 16, 14);
            if (e.reason === 'late') popup(t('sleighLate'), e.at, '#ffb3a3', 16, 14);
            if (e.reason === 'blocked') { popup(t('sleighBlocked'), e.at, '#c9d2e3', 16, 14); sound('blocked'); }
            burst(e.at, '#eef3fa', 8);
        } else if (e.type === 'bossHit') {
            graded(e, 16, 18);
            burst(e.at, '#ffd77a', 14 + 8 * e.damage); sound('bossHit', e);
            // The harder the hit, the harder the boss reels.
            bossHit = BOSS_HIT; bossJolt = e.damage / 2; barHold = 0.35; quake = Math.max(quake, 0.08 * e.damage);
        } else if (e.type === 'whoosh') { sound('whoosh'); if (!selfHit) selfGlint = SELF_GLINT; }
        else if (e.type === 'throw') {
            sound('throw', e);
            // A tin crow setting off: a spray of cyan sparks.
            if (e.what === 'crow' && e.at) burst(e.at, '#7ff6ff', 10);
            if ((e.what === 'goldnuts' || e.what === 'gunner') && e.at) { burst(e.at, '#ffd45c', e.what === 'gunner' ? 8 : 14); burst(e.at, '#ffffff', 5); }
        }
        else if (e.type === 'dead') sound('dead');
        else if (e.type === 'bossDown') {
            // Past this boss: the next point on the night (or, after the last, dawn); a
            // great boss beaten is an achievement (not one standing in for another).
            reach(after(fightPoint(e.place), runNight));
            if (!run.route[e.fight].wip && ACH_BEATS[e.name]) earn(ACH_BEATS[e.name]);
            view.explode(e.kind, e.at, run.speed);
            e.debris.slice(0, 40).forEach(p => burst(p, '#ffe7b0', 6));
            whiteout = 0.6;
            showUntil = run.time + 2.6;
            banner = { text: tx('sleighBossDown')(bossName(e.name, run.route[e.fight].wip)), color: '#ffd27a', t: 0, life: 3 };
            sound('bossDown');
        } else if (e.type === 'bossBar') {
            e.debris.slice(0, 30).forEach(p => burst(p, '#bff6ff', 5));
            // Nothing that could pass for a knock (no shake, no red, no thud): the boss's own
            // show (gl.js) and a shower of ice from it. The phoenix is reborn in a blaze of light,
            // violet and white; the dragon rears and roars.
            burst(e.at, '#8ff3ff', 30); barFill = 0; barTrail = 0;
            if (e.kind === 'icebird') { burst(e.at, '#b9a3ff', 30); burst(e.at, '#ffffff', 16); whiteout = 0.15; }
            sound('bossBar', e);
        } else if (e.type === 'boss') {
            // Reaching a boss, or (beating it) the next district, makes it a starting point.
            reach(fightPoint(e.place));
            banner = { text: bossName(e.name, run.route[e.fight].wip), color: '#ff9d8a', t: 0, life: 2.6 }; sound('boss', e);
        } else if (e.type === 'stage') { reach(districtPoint(e.index)); nextBanner = { at: Math.max(run.time, run.shownUntil - 0.4), index: e.index }; }
        // Off to a great boss's arena: a whiteout swells while the world beyond is swapped
        // (ARENA_SWAP), then clears on the arena, named.
        else if (e.type === 'arena') { arenaFx = { t: 0, id: e.id }; sound('stage'); }
        else if (e.type === 'heart') {
            // The heart after a district or a boss, shot on its ring: graded, and how much it
            // gave back.
            graded(e, 15, 36);
            popup(e.heal ? t('sleighHeal') + ' +' + e.gain : t('sleighFull'), e.at, '#ff8aa0', e.heal ? 22 : 17, 10); burst(e.at, '#ff8aa0', 22); sound('heart');
            if (e.heal) { healGlow = HEAL_GLOW; heartFx = { t: 0, gain: true }; }
        }
        else if (e.type === 'heartIn') { burst(e.at, '#ff8aa0', 16); burst(e.at, '#ffffff', 8); sound('heartIn'); }
        else if (e.type === 'heartLost') { popup(t('sleighHeartLost'), e.at, '#ffb3c1', 18, 10); burst(e.at, '#ff8aa0', 10); sound('heartLost'); }
        else if (e.type === 'hit') {
            flash = FLASH; quake = QUAKE; heartFx = { t: 0, gain: false }; hpHold = 0.35; selfHit = SELF_HIT; selfGlint = 0; sound('hit');
            if (!hurtAt && due('hurt')) hurtAt = run.time + 0.6;
        }
        else if (e.type === 'smoke') sound('smoke');
        // The Yule Cat landing on the roofs: a soft thud, its bell, a puff of snow.
        else if (e.type === 'stomp') { burst(e.at, '#eef4ff', 10); quake = Math.max(quake, 0.06); sound('stomp'); }
        // A wall of soldiers is called well before it charges: its warning stays up while it lines up.
        else if (e.type === 'charge') { banner = { text: t('sleighCharge'), color: '#ff8a7a', t: 0, life: run.boss && run.boss.kind === 'mechSoldiers' ? 2 : 1.2 }; sound('charge'); }
        else if (e.type === 'aim') sound('aim');
        else if (e.type === 'beam') { banner = { text: t('sleighBeam'), color: '#8ff3ff', t: 0, life: 1.4 }; sound('beam'); }
        else if (e.type === 'volley') { banner = { text: t('sleighVolley'), color: '#c9a7ff', t: 0, life: 1.2 }; sound('volley'); }
    }
    function stepEffects(dt) {
        flash = Math.max(0, flash - dt); whiteout = Math.max(0, whiteout - dt); quake = Math.max(0, quake - dt); healGlow = Math.max(0, healGlow - dt);
        selfHit = Math.max(0, selfHit - dt); selfGlint = Math.max(0, selfGlint - dt);
        if (heartFx && (heartFx.t += dt) > HEART_FX) heartFx = null;
        giftFx = Math.max(0, giftFx - dt);
        giftShown = run.fill / S.quotaOf(run) < giftShown ? run.fill / S.quotaOf(run) : giftShown + (run.fill / S.quotaOf(run) - giftShown) * Math.min(1, dt * 6);
        const health = run.hp / K.HP;
        if ((hpHold -= dt) <= 0 || hpTrail < health) hpTrail = Math.max(health, hpTrail - dt * 0.8);
        sparks.forEach(p => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 240 * dt; });
        sparks = sparks.filter(p => p.life > 0);
        wheels.forEach(w => { w.t += dt; }); wheels = wheels.filter(w => w.t < WHEEL_TIME);
        bossHit = Math.max(0, bossHit - dt);
        barFill = Math.min(1, barFill + dt / BAR_FILL);
        const life = run.boss ? bossLife(run.boss) : 1;
        if ((barHold -= dt) <= 0 || barTrail < life) barTrail = Math.max(life, barTrail - dt * 0.8);
        popups.forEach(p => { p.t += dt; }); popups = popups.filter(p => p.t < p.max);
        if (banner) { banner.t += dt; if (banner.t > banner.life) banner = null; }
        if (arenaFx) {
            const was = arenaFx.t;
            arenaFx.t += dt;
            if (was < K.ARENA_SWAP && arenaFx.t >= K.ARENA_SWAP) banner = { text: tx('sleighArenas')[arenaFx.id], color: '#dff6ff', t: 0, life: 2.6 };
            if (arenaFx.t > K.ARENA_SWAP + ARENA_CLEAR) arenaFx = null;
        }
        // The next stage is announced once the boss-defeated banner has had its moment.
        if (nextBanner && run.time >= nextBanner.at) {
            banner = { text: tx('sleighStages')[nextBanner.index], color: '#eaf2ff', t: 0, life: 2.6 };
            nextBanner = null;
            sound('stage');
        }
        // Swing out to Santa at a district's end and once the night is over (the opening
        // runs its own).
        if (!opening) {
            const showing = run.over || run.phase === 'clear' || run.time < showUntil;
            if (showing && !wasShowing) pickShowView();
            wasShowing = showing;
            show = clamp(show + (showing ? 1 : -1) * dt / SWING, 0, 1);
        }
        const m = mood();
        FLAKES.forEach(f => {
            f.y += f.v * m.fall * dt; f.x -= (m.wind + run.vx * 0.004) * dt;
            if (f.y > 1) { f.y = -0.02; f.x = Math.random(); }
            if (f.x < 0) f.x += 1; else if (f.x > 1) f.x -= 1;
        });
    }
    // On the final night the stage readout counts fights instead of districts.
    function fightNo() { return (Math.min(run.fight, run.route.length - 1) + 1) + ' / ' + run.route.length; }
    function write(element, text) { if (element.textContent !== text) element.textContent = text; }   // runs every frame: write only what changed
    function updateHud() {
        dom.gifts.parentElement.hidden = !run.districts;
        write(dom.gifts, Math.round(100 * (run.phase === 'travel' || (run.phase === 'rest' && !run.beaten && run.bossAt === Infinity) ? run.fill / S.quotaOf(run) : 1)) + '%');
        write(dom.stage, run.districts ? (run.stage + 1) + ' / 5' : fightNo());
        const label = dom.stage.parentElement.querySelector('.hud-label [data-i18n]'), key = run.districts ? 'sleighStage' : 'sleighFight';
        if (label && label.dataset.i18n !== key) { label.dataset.i18n = key; label.textContent = t(key); }
    }

    // ---------------- Loop + input ----------------
    function update(dt) {
        if (opening) {
            openT += dt; lead += dt;
            stepEffects(dt);
            show = openT < OPEN_HOLD ? 1 : Math.max(0, 1 - (openT - OPEN_HOLD) / SWING);
            if (!show) { opening = false; wasShowing = false; }
            return;
        }
        // A lesson holds the whole picture still.
        if (lesson) { lesson.t += dt; return; }
        const kb = shell.keyboard;
        const dx = (kb.isDown('ArrowRight', 'd', 'D') ? 1 : 0) - (kb.isDown('ArrowLeft', 'a', 'A') ? 1 : 0);
        const dy = (kb.isDown('ArrowUp', 'w', 'W') ? 1 : 0) - (kb.isDown('ArrowDown', 's', 'S') ? 1 : 0);
        // Keys steer while held; otherwise the pointer does.
        if (dx || dy) { u = dx; v = dy; keysHeld = true; } else if (keysHeld) { u = 0; v = 0; keysHeld = false; }
        const events = S.step(run, dt, { steer: steer(), fire: fireQueued });
        fireQueued = false;
        events.forEach(handle);
        bossDrum(dt);
        stepEffects(dt);
        updateHud();
        flown += dt;
        checkLessons();
        // The night is over: hold on Santa for a moment before the results.
        if (run.over && !ended && (endedFor += dt) > 2.2) {
            ended = true;
            // Flown through from its very start, none of its fights a stand-in.
            if (run.cleared && runFrom === 0 && run.route.every(f => !f.wip)) earn(ACH_NIGHT[runNight]);
            shell.gameOver({ score: 0, win: run.cleared, meta: { at: run.cleared ? points(runNight).length : whereNow(), cleared: run.cleared, night: runNight, newest, earned: earned.slice(), openBefore } });
        }
    }
    let keysHeld = false;
    function reset() {
        runNight = night;
        run = S.create(Math.floor(Math.random() * 2147483647), runNight, { preview: insider });
        S.step(run, 0, {});
        ended = false; endedFor = 0; fireQueued = false; u = 0; v = 0; drag = null; keysHeld = false;
        show = 1; showUntil = -1; wasShowing = true; opening = false; openT = 0; lead = 0; pickShowView();
        popups = []; sparks = []; wheels = []; banner = null; nextBanner = null; flash = 0; whiteout = 0; quake = 0; healGlow = 0; heartFx = null; arenaFx = null;
        bossHit = 0; bossJolt = 0; barTrail = 1; barHold = 0; barFill = 1; hpTrail = 1; hpHold = 0; selfHit = 0; selfGlint = 0; taught = 0; giftFx = 0; giftShown = 0; newest = -1;
        lesson = null; flown = 0; lessonEnd = -9; giftsAt = 0; hurtAt = 0; threatMark = null; dom.lesson.textContent = '';
        updateHud();
    }
    function queueFire() {
        if (!view || !shell.isPlaying() || performance.now() - startedAt <= 200) return;
        if (opening) { openT = Math.max(openT, OPEN_HOLD); return; }
        if (lesson) { nextSlide(); return; }
        fireQueued = true;
    }
    function relabelSound() {
        const muted = AC.audio.isMuted(), btn = dom.menu.querySelector('[data-act="sound"]'), label = document.createElement('span');
        label.textContent = t(muted ? 'soundOff' : 'soundOn');
        btn.replaceChildren(AC.icon(muted ? 'volume-x' : 'volume-2'), label); btn.setAttribute('aria-pressed', String(!muted));
    }
    // Presents thrown well this night, up to TAUGHT: until then the rings say that a click
    // or tap anywhere throws. Every night, so a returning player who has forgotten is
    // reminded too; a sure hand has it gone in seconds.
    const TAUGHT = 3;
    let taught = 0;
    function learn() { if (taught < TAUGHT) taught++; }
    // ---------------- Lessons ----------------
    // The first time each thing comes up, the night stops on it like a slide: the view
    // dims but for what it is about, ringed in gold, with an arrow to it from a card of a
    // few words; a click, tap or throw key goes on (that press throws nothing, and one in
    // a slide's first LESSON_READ seconds is ignored, so a throw already on its way does
    // not skip it). Each lesson is its own flag, kept on the device (`learn` in the
    // game's prefs: the ones still to show) and cleared once its last slide is done, so
    // one cut short by leaving the night still comes next time. Everyone starts with them
    // all; the Tutorial tick on the start and results screens sets them all again, or
    // clears them. Lessons come at least LESSON_GAP seconds of flight apart, steering
    // first; one about a ring waits for a ring well in view with time left to try it.
    // Throwing is taught on the first ring of any kind (a chimney's, a heart's or a boss's,
    // whichever a night started from meets first), and the heart's and the boss's own
    // lessons only after it, so none of them leans on another having come first.
    const LESSONS = ['move', 'threat', 'ring', 'gifts', 'heart', 'boss', 'hurt'];
    const LESSON_READ = 0.6, LESSON_GAP = 1.5, LESSON_MOVE = 1.2, LESSON_THREAT = 1.25;
    let lesson = null, flown = 0, lessonEnd = -9, giftsAt = 0, hurtAt = 0, threatMark = null, toLearnNow = null;
    function toLearn() {
        if (!toLearnNow) { const p = AC.prefs.get(GAME_ID).learn; toLearnNow = Array.isArray(p) ? p.filter(id => LESSONS.includes(id)) : LESSONS.slice(); }
        return toLearnNow;
    }
    function due(id) { return toLearn().includes(id); }
    function setLearn(list) { toLearnNow = null; AC.prefs.set(GAME_ID, { learn: list }); renderLearn(); }
    function renderLearn() {
        dom.learn.hidden = !view || overlayState === 'paused';
        dom.learn.querySelector('input').checked = toLearn().length > 0;
    }
    function lessonText(key) { return (coarse && tx(key + 'Touch')) || tx(key); }
    // Where a lesson points: the ring (as big as it is), the sleigh's mark, the nearest
    // red corners, or a bar of the HUD.
    function ringMark() {
        const lock = run.lock, s = lock && view.project(lock.pos);
        return s && s.visible ? [{ x: s.x, y: s.y, r: 34 + Math.max(0, lock.k) * 58 }] : [];
    }
    function selfMark() { const s = view.project([run.x, run.y, run.z + MARK_AHEAD]); return s.visible ? [{ x: s.x, y: s.y, r: 30 }] : []; }
    function threatSpot() {
        const m = lesson.threat, s = view.project(m.p), e = view.project([m.p[0] + m.size, m.p[1], m.p[2]]);
        return s.visible ? [{ x: s.x, y: s.y, r: clamp(Math.abs(e.x - s.x), 9, 140) + 20 }] : [];
    }
    function healthBox() { const k = ui(); return { x: 8 * k, y: 8 * k, w: 176 * k, h: 30 * k }; }
    function giftsBox() { const k = ui(), w = 130 * k, right = full ? width - 58 : width - 16 * k; return { x: right - w - 30 * k, y: 8 * k, w: w + 38 * k, h: 30 * k }; }
    function bossBarBox() {
        const k = ui(), w = Math.min(320, width * 0.5), y = narrowFull() ? 58 : 16 * k, more = run.boss && run.boss.bar < run.boss.bars;
        return { x: width / 2 - w / 2 - 14, y: y - 10, w: w + 28, h: (more ? 39 : 34) * k + 12 };
    }
    const SLIDES = {
        move: [{ key: 'sleighLearnMove', demo: true }, { key: 'sleighLearnYou', marks: selfMark }],
        threat: [{ key: 'sleighLearnThreat', marks: threatSpot }],
        ring: [{ key: 'sleighLearnRing', marks: ringMark }, { key: 'sleighLearnGrades', marks: ringMark }, { key: 'sleighLearnEarly', marks: ringMark }],
        gifts: [{ key: 'sleighLearnGifts', marks: () => [giftsBox()] }],
        heart: [{ key: 'sleighLearnHeart', marks: ringMark }],
        boss: [{ key: 'sleighLearnBoss', marks: ringMark }, { key: 'sleighLearnBossBar', marks: () => [bossBarBox()] }],
        hurt: [{ key: 'sleighLearnHurt', marks: () => [healthBox()] }],
    };
    function announce() { const [title, body] = lessonText(lesson.slides[lesson.at].key); dom.lesson.textContent = title + (AC.i18n.locale === 'zh' ? '：' : ': ') + body; }
    function teach(id) {
        lesson = { id, slides: SLIDES[id], at: 0, t: 0, threat: threatMark };
        announce(); sound('learn');
    }
    function nextSlide() {
        if (lesson.t < LESSON_READ) return;
        AC.audio.play('click');
        if (++lesson.at < lesson.slides.length) { lesson.t = 0; announce(); return; }
        const id = lesson.id;
        lesson = null; lessonEnd = flown; dom.lesson.textContent = '';
        setLearn(toLearn().filter(x => x !== id));
    }
    // Called after each step of the night: whichever lesson is due and ready, in order.
    function checkLessons() {
        if (lesson || run.over || show > 0 || flown - lessonEnd < LESSON_GAP) return;
        const list = toLearn();
        if (!list.length) return;
        const lock = run.lock, s = lock && view.project(lock.pos), ring = !!(s && onScreen(s, 60) && !lock.blocked && lock.k <= 0.9 && lock.k > 0.4);
        const ready = {
            move: flown >= LESSON_MOVE,
            threat: !!threatMark && threatMark.t <= LESSON_THREAT,
            ring,
            gifts: giftsAt > 0 && run.time >= giftsAt,
            heart: ring && lock.type === 'mend' && !list.includes('ring'),
            boss: ring && lock.type === 'weak' && !list.includes('ring'),
            hurt: hurtAt > 0 && run.time >= hurtAt,
        };
        const id = LESSONS.find(k => list.includes(k) && ready[k] && (k === 'move' || !list.includes('move')));
        if (id) teach(id);
    }
    // Words broken into lines that fit `max` in the current font: by word in English, by
    // character in Chinese, keeping closing punctuation with what it closes.
    function wrapText(text, max) {
        const tokens = [];
        (text.match(/[A-Za-z0-9'’.,!?:;()\-]+\s*|\s+|./gu) || []).forEach(p => {
            if (tokens.length && /^[，。、；：！？）」…]/.test(p)) tokens[tokens.length - 1] += p; else tokens.push(p);
        });
        const lines = [];
        let line = '';
        tokens.forEach(tok => {
            if (line && hud.measureText(line + tok).width > max) { lines.push(line.trimEnd()); line = tok.trimStart(); }
            else line += tok;
        });
        if (line) lines.push(line.trimEnd());
        return lines;
    }
    function markPath(m, grow) {
        if (m.r) { hud.moveTo(m.x + m.r + grow, m.y); hud.arc(m.x, m.y, m.r + grow, 0, Math.PI * 2); return; }
        if (hud.roundRect) hud.roundRect(m.x - grow, m.y - grow, m.w + 2 * grow, m.h + 2 * grow, 10 + grow);
        else hud.rect(m.x - grow, m.y - grow, m.w + 2 * grow, m.h + 2 * grow);
    }
    // Steering, shown: the stick swinging round the middle of the view (a finger on touch).
    function drawSteerDemo() {
        const cx = width / 2, cy = height / 2, R = Math.min(width, height) * 0.2, a = lesson.t * 1.5;
        const px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R * 0.6;
        hud.strokeStyle = 'rgba(255,255,255,.55)'; hud.lineWidth = 2;
        hud.beginPath(); hud.arc(cx, cy, DEAD * Math.min(width, height) / 2, 0, Math.PI * 2); hud.stroke();
        hud.strokeStyle = 'rgba(255,212,92,.9)'; hud.lineWidth = 3;
        hud.beginPath(); hud.moveTo(cx, cy); hud.lineTo(px, py); hud.stroke();
        if (coarse) { hud.fillStyle = 'rgba(255,255,255,.35)'; hud.beginPath(); hud.arc(px, py, 18, 0, Math.PI * 2); hud.fill(); hud.strokeStyle = '#ffffff'; hud.lineWidth = 2; hud.stroke(); }
        else { hud.strokeStyle = '#ffffff'; hud.lineWidth = 2.5; hud.beginPath(); hud.moveTo(px - 10, py); hud.lineTo(px + 10, py); hud.moveTo(px, py - 10); hud.lineTo(px, py + 10); hud.stroke(); }
    }
    function arrow(x0, y0, x1, y1) {
        const a = Math.atan2(y1 - y0, x1 - x0), head = 12;
        hud.lineCap = 'round';
        [[7, 'rgba(8,10,24,.7)'], [3, '#ffd45c']].forEach(([lineWidth, color]) => {
            hud.strokeStyle = color; hud.lineWidth = lineWidth;
            hud.beginPath(); hud.moveTo(x0, y0); hud.lineTo(x1, y1);
            hud.moveTo(x1 + Math.cos(a + 2.6) * head, y1 + Math.sin(a + 2.6) * head); hud.lineTo(x1, y1); hud.lineTo(x1 + Math.cos(a - 2.6) * head, y1 + Math.sin(a - 2.6) * head);
            hud.stroke();
        });
        hud.lineCap = 'butt';
    }
    function drawLesson() {
        const slide = lesson.slides[lesson.at], k = ui(), [title, body] = lessonText(slide.key);
        const marks = slide.marks ? slide.marks() : [], pulse = 0.5 + 0.5 * Math.sin(lesson.t * 5);
        hud.fillStyle = slide.demo ? 'rgba(5,8,20,.5)' : 'rgba(5,8,20,.62)';
        hud.beginPath(); hud.rect(0, 0, width, height); marks.forEach(m => markPath(m, 0)); hud.fill('evenodd');
        hud.strokeStyle = `rgba(255,212,92,${(0.55 + 0.45 * pulse).toFixed(3)})`; hud.lineWidth = 3;
        marks.forEach(m => { hud.beginPath(); markPath(m, 3 + 3 * pulse); hud.stroke(); });
        if (slide.demo) drawSteerDemo();
        // The card: on the side away from what it points at, as close to it as fits.
        const pad = Math.round(14 * k + 2), size = Math.round(14 * k + 2), titleSize = Math.round(17 * k + 2), lineH = Math.round(size * 1.5);
        const cardW = Math.min(width - 24, Math.round(400 * k + 40));
        hud.font = `600 ${size}px system-ui, "Noto Sans TC", sans-serif`;
        const lines = wrapText(body, cardW - 2 * pad), cardH = pad * 2 + titleSize + 10 + lines.length * lineH + size + 6;
        const area = marks.length ? marks.map(m => m.r ? { x0: m.x - m.r, x1: m.x + m.r, y0: m.y - m.r, y1: m.y + m.r } : { x0: m.x, x1: m.x + m.w, y0: m.y, y1: m.y + m.h })
            : [{ x0: width / 2 - 40, x1: width / 2 + 40, y0: height * 0.3, y1: height * 0.7 }];
        const top = Math.min(...area.map(a => a.y0)), bottom = Math.max(...area.map(a => a.y1)), mid = area.reduce((s, a) => s + (a.x0 + a.x1) / 2, 0) / area.length;
        const below = (top + bottom) / 2 < height * 0.45;
        const cy = below ? Math.min(bottom + 34, height - cardH - 12) : Math.max(12, top - 34 - cardH);
        const cx = clamp(mid - cardW / 2, 12, width - cardW - 12);
        marks.forEach(m => {
            const sx = clamp(m.r ? m.x : m.x + m.w / 2, cx + 24, cx + cardW - 24), sy = below ? cy : cy + cardH;
            let ex, ey;
            if (m.r) { const d = Math.hypot(m.x - sx, m.y - sy) || 1; ex = m.x - (m.x - sx) / d * (m.r + 10); ey = m.y - (m.y - sy) / d * (m.r + 10); }
            else { ex = clamp(sx, m.x + 10, m.x + m.w - 10); ey = below ? m.y + m.h + 10 : m.y - 10; }
            if (Math.hypot(ex - sx, ey - sy) > 16) arrow(sx, sy, ex, ey);
        });
        hud.fillStyle = 'rgba(14,18,38,.95)'; rr(hud, cx, cy, cardW, cardH, 14); hud.fill();
        hud.strokeStyle = 'rgba(255,212,92,.6)'; hud.lineWidth = 1.5; hud.stroke();
        hud.textAlign = 'left';
        hud.font = `800 ${titleSize}px system-ui, "Noto Sans TC", sans-serif`; hud.fillStyle = '#ffd45c';
        hud.fillText(title, cx + pad, cy + pad + titleSize * 0.85);
        hud.font = `600 ${size}px system-ui, "Noto Sans TC", sans-serif`; hud.fillStyle = '#f4ead6';
        lines.forEach((line, i) => hud.fillText(line, cx + pad, cy + pad + titleSize + 10 + i * lineH + size * 0.9));
        hud.textAlign = 'right'; hud.font = `700 ${Math.round(size * 0.85)}px system-ui, "Noto Sans TC", sans-serif`;
        hud.globalAlpha = lesson.t < LESSON_READ ? 0.35 : 0.6 + 0.4 * pulse;
        const count = lesson.slides.length > 1 ? (lesson.at + 1) + ' / ' + lesson.slides.length + '  ·  ' : '';
        hud.fillText(count + t(coarse ? 'sleighLearnGoTouch' : 'sleighLearnGo'), cx + cardW - pad, cy + cardH - pad + size * 0.2);
        hud.globalAlpha = 1; hud.textAlign = 'center';
    }
    // Where a night starts: any point already reached, in the order they come: each
    // district, then the fights after it (`points()`, the night's whole route; the final
    // night's are its fights). A fight still being built is met only on a preview
    // (`insider`), so everyone else's points skip it (`open()`). Each night's record
    // (`reach`, kept and synced with the other records) counts its points up to the
    // furthest reached, and one more once its last boss falls (dawn): reaching a boss
    // unlocks starting at it, beating it the next point. The choice is offered on the
    // start, results and pause screens; while paused it applies to the next restart, as
    // does which night to fly (`night`), offered beside it once more than one is open;
    // the night being flown (`runNight`, set with each fresh run) keeps its own record.
    // The results say what a night did for the first time (`newest`, the furthest point
    // it newly reached): a boss beaten, a starting point unlocked (`firsts`), any
    // achievement earned and any night opened.
    // Achievements (listed in js/achievements.js): beating each night's
    // great boss (`ACH_BEATS`, by name) and flying through each night from its very
    // start in one go (`runFrom` 0), none of a night's fights a stand-in. Beating a
    // night's great boss opens the next night; flying through the first three opens the
    // final one. A night with fights still being built, or not yet released to everyone
    // (past RELEASED), is open only to administrators and VIPs (`insider`, the WIP rule),
    // who may fly every night. Releasing one also takes `soon` off its achievements.
    const NIGHTS = [1, 2, 3, 4], KEYS = { 1: { reach: 'reach1', start: 'start' }, 2: { reach: 'reach2', start: 'start2' }, 3: { reach: 'reach3', start: 'start3' }, 4: { reach: 'reach4', start: 'start4' } };
    const POINTS = {};
    NIGHTS.forEach(n => {
        const fights = S.nights[n].route.map((f, at) => ({ fight: at, boss: true, wip: !!f.wip, stage: f.stage, name: f.name }));
        POINTS[n] = S.nights[n].final ? fights : S.stages.flatMap((s, i) => [{ stage: i, boss: false }, ...fights.filter(p => p.stage === i)]);
    });
    const achievements = window.GameBoxAchievements;
    const ACH_BEATS = { dragon: 'dragon', icebird: 'phoenix', iceQueen: 'queen', crazySanta: 'santa' }, ACH_NIGHT = { 1: 'night1', 2: 'night2', 3: 'night3', 4: 'final' };
    const OPENED_BY = { 2: () => has('dragon'), 3: () => has('phoenix'), 4: () => has('night1') && has('night2') && has('night3') };
    function has(a) { return achievements.has(GAME_ID, a); }
    let newest = -1, earned = [], openBefore = [];
    function earn(a) {
        if (!achievements.earn(GAME_ID, a)) return;
        earned.push(a);
    }
    let insider = false, insiderAsk = 0;
    const RELEASED = 1, built = n => n <= RELEASED && S.nights[n].route.every(f => !f.wip);
    function nightOpen(n) { return n === 1 || insider || (built(n) && OPENED_BY[n]()); }
    const openNights = () => NIGHTS.filter(nightOpen);
    let night = 1, runNight = 1;
    let startFrom = Number(AC.prefs.get(GAME_ID)[KEYS[night].start]) || 0, runFrom = 0, overlayState = 'idle';
    const points = n => POINTS[n || night];
    // The points a player may meet on a night: all of them on a preview.
    const open = n => points(n).map((p, i) => i).filter(i => insider || !points(n)[i].wip);
    function pointName(i, n) { const p = points(n)[i]; return !p ? t('sleighDawn') : p.boss ? bossName(p.name, p.wip) : tx('sleighStages')[p.stage]; }
    function districtPoint(stage) { return points(runNight).findIndex(p => !p.boss && p.stage === stage); }
    function fightPoint(at) { return points(runNight).findIndex(p => p.fight === at); }
    // The next point after i the run can meet, or dawn.
    function after(i, n) { return open(n).find(j => j > i) ?? points(n).length; }
    function unlocked() { return clamp(AC.scores.best(GAME_ID, KEYS[night].reach), 1, points().length) - 1; }
    // The starting point chosen, or the nearest open one before it.
    function startPoint() { const max = Math.min(startFrom, unlocked()); return open().filter(i => i <= max).pop() || 0; }
    function reach(i) {
        if (i < 0 || !AC.scores.raise(GAME_ID, KEYS[runNight].reach, i + 1)) return;
        newest = Math.max(newest, i);
        if (window.CloudSync) window.CloudSync.sync();
    }
    // Point i newly reached: when the point before it (that the run could meet) is a
    // boss, that boss was beaten for the first time; any point but dawn and the night's
    // first (where every night may start) is a new starting point.
    function firsts(i, n) {
        const lines = [], before = open(n).filter(j => j < i).pop();
        if (i < 0) return lines;
        if (before != null && points(n)[before].boss) lines.push(t('sleighFirstWinHtml', pointName(before, n)));
        if (i < points(n).length && i > 0) lines.push(t('sleighUnlockHtml', pointName(i, n)));
        return lines;
    }
    function chooseFrom(i) { startFrom = clamp(i, 0, unlocked()); AC.prefs.set(GAME_ID, { [KEYS[night].start]: startFrom }); renderFrom(); }
    function runActive() { return !!shell && (shell.state === 'playing' || shell.state === 'paused'); }
    function intro(n) { return t(n === 1 ? 'sleighIntro' : 'sleighIntro' + n); }
    function chooseNight(n, keep) {
        if (n === night || !nightOpen(n)) return;
        night = n; startFrom = Number(AC.prefs.get(GAME_ID)[KEYS[night].start]) || 0;
        if (!keep) AC.prefs.set(GAME_ID, { night });
        if (!runActive()) runNight = night;
        if (shell && shell.state === 'idle') reset();
        if (shell && overlayState === 'idle') document.getElementById('overlay-message').textContent = intro(night);
        renderFrom();
    }
    // Every night is shown; one not open yet is locked, and picking it says what opens it
    // (or, past RELEASED for everyone else, only that it is under construction).
    function lockedNote(n) { return !insider && n > RELEASED ? t('sleighNightWip') : tx('sleighNightLocked')[n]; }
    function renderNight() {
        dom.night.hidden = !view;
        dom.night.querySelectorAll('[data-night]').forEach(b => {
            const n = Number(b.dataset.night), locked = !nightOpen(n);
            b.classList.toggle('locked', locked);
            b.setAttribute('aria-disabled', String(locked));
            b.setAttribute('aria-checked', String(n === night));
            b.title = locked ? lockedNote(n) : '';
        });
        if (dom.nightNote.dataset.night && nightOpen(Number(dom.nightNote.dataset.night))) showLocked(0);
    }
    function showLocked(n) {
        dom.nightNote.hidden = !n;
        dom.nightNote.dataset.night = n || '';
        dom.nightNote.textContent = n ? lockedNote(n) : '';
    }
    // Whether the signed-in account is an administrator or VIP, kept up as it changes; a
    // later night chosen before stays chosen once confirmed.
    function watchInsider() {
        const N = window.ArcadeNet;
        if (!N || !N.ok || !N.onAuth) return;
        N.onAuth(user => {
            const ask = ++insiderAsk, settle = ok => {
                if (ask !== insiderAsk) return;
                insider = ok;
                const want = Number(AC.prefs.get(GAME_ID).night) || 1;
                if (!nightOpen(night)) chooseNight(1, true);
                else if (want !== night && nightOpen(want)) chooseNight(want, true);
                renderFrom();
            };
            if (!user || user.anon) { settle(false); return; }
            Promise.all([N.isAdmin ? N.isAdmin() : false, N.isVip ? N.isVip() : false]).then(([admin, vip]) => settle(!!(admin || vip)), () => settle(false));
        });
    }
    // The starting points the night offers: those reached that the run can meet.
    function starts() { const max = unlocked(); return open().filter(i => i <= max); }
    function renderFrom() {
        renderNight();
        const max = unlocked(), from = startPoint(), offered = starts();
        dom.from.hidden = !view || offered.length < 2;
        document.getElementById('sleigh-from-label').textContent = t(overlayState === 'paused' ? 'sleighRestartFrom' : 'sleighFrom');
        dom.from.querySelector('.sleigh-from-name').textContent = pointName(from);
        const [prev, next] = dom.from.querySelectorAll('.sleigh-from-step');
        prev.disabled = from === offered[0]; next.disabled = from === offered[offered.length - 1];
        prev.setAttribute('aria-label', t('sleighFromPrev')); next.setAttribute('aria-label', t('sleighFromNext'));
        dom.from.querySelector('.sleigh-from-dots').replaceChildren(...open().map(i => {
            const dot = document.createElement('i');
            const p = points()[i];
            dot.className = (p.boss ? (ACH_BEATS[p.name] ? 'great' : 'boss') : '') + (i <= max ? ' open' : '') + (i === from ? ' on' : '');
            return dot;
        }));
    }
    // Where a night ended: its district, the fight under way or on its way, or (after a
    // boss beaten, its heart waiting) the point after it.
    function whereNow() {
        if (run.phase === 'travel') return districtPoint(run.stage);
        if (run.phase === 'boss' || run.bossAt < Infinity) return fightPoint(S.fightOf(run).at);
        if (run.beaten || !run.districts) return after(fightPoint(run.route[run.fight - 1].at), runNight);
        return districtPoint(run.stage);
    }
    function overlayContent(state, result) {
        dom.menu.dataset.state = state; relabelSound();
        overlayState = state; renderFrom(); renderLearn();
        if (!view) return { badge: 'gift', title: t('sleighName'), message: t('sleighNoGl'), button: t('sleighStart'), hint: '' };
        if (state === 'idle') {
            return { badge: 'gift', title: t('sleighName'), message: intro(night), button: t('sleighStart'),
                hint: t(coarse ? 'sleighStartHintTouchHtml' : 'sleighStartHintHtml') };
        }
        if (state === 'over' && result) {
            const meta = result.meta || {}, n = meta.night || 1, opened = openNights().filter(m => !(meta.openBefore || []).includes(m));
            return { badge: meta.cleared ? 'trophy' : 'gift', title: meta.cleared ? tx('sleighClearTitles')[n - 1] : t('sleighDeadTitle'),
                message: [meta.cleared ? '' : t('sleighOverMsgHtml', pointName(meta.at || 0, n)), ...firsts(meta.newest == null ? -1 : meta.newest, n),
                    ...opened.map(m => t('sleighNightOpenHtml', t('sleighNight' + m)))]
                    .filter(Boolean).join('<br>') + achievements.won(GAME_ID, meta.earned || []),
                button: t('sleighAgain'), hint: t('sleighOverHintHtml') };
        }
        return null;
    }
    function startRun() {
        enterFull();
        startedAt = performance.now();
        runFrom = startPoint(); openBefore = openNights(); earned = [];
        const p = points()[runFrom];
        if (runFrom) { if (p.boss) S.jumpToFight(run, run.route.findIndex(f => f.at === p.fight)); else S.jumpTo(run, p.stage, false); S.step(run, 0, {}); }
        // Taking off reaches the countryside (the final night's first fight is reached as
        // its boss arrives).
        else if (run.districts) reach(0);
        updateHud();
        pickShowView();
        show = 1; showUntil = -1; wasShowing = true; opening = true; openT = 0;
        // A boss start (the final night's own start included) is announced by the boss
        // itself as it arrives.
        if (!p.boss) { banner = { text: tx('sleighStages')[run.stage], color: '#eaf2ff', t: 0, life: 2.6 }; sound('stage'); }
    }
    function init() {
        fit();
        reset();
        shell = AC.shell.create({
            gameId: GAME_ID,
            analytics: true,
            step: 1 / 60,
            preventKeys: ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'],
            update, render, reset,
            onStart: startRun,
            onResume: enterFull,
            canRecord: () => false,
            restartLoses: 'sleighRestartLoses',
            overlayContent,
        });
        if (window.CloudSync) window.CloudSync.onApplied(renderFrom);
        achievements.mount(GAME_ID, () => shell.pause());
        if (window.ArcadeNet) watchInsider(); else window.addEventListener('arcade-net-ready', watchInsider, { once: true });
        // The starting point steps with its arrows, or ←/→ while a panel is up.
        const stepFrom = d => { const offered = starts(); chooseFrom(offered[clamp(offered.indexOf(startPoint()) + d, 0, offered.length - 1)]); };
        dom.from.querySelectorAll('.sleigh-from-step').forEach(b => b.addEventListener('click', () => { AC.audio.play('click'); stepFrom(Number(b.dataset.step)); }));
        dom.night.querySelectorAll('[data-night]').forEach(b => b.addEventListener('click', () => {
            const n = Number(b.dataset.night);
            AC.audio.play('click');
            if (nightOpen(n)) { showLocked(0); chooseNight(n); } else showLocked(n);
        }));
        dom.learn.querySelector('input').addEventListener('change', e => { AC.audio.play('click'); setLearn(e.target.checked ? LESSONS.slice() : []); });
        shell.keyboard.onPress(k => {
            if ((k === 'ArrowLeft' || k === 'ArrowRight') && !shell.isPlaying() && !dom.from.hidden && !document.getElementById('overlay').hidden) stepFrom(k === 'ArrowLeft' ? -1 : 1);
        });
        if (!view) document.getElementById('overlay-btn').disabled = true;
        // Mouse: the pointer's place relative to the stage is the stick, wherever it is on
        // the page (past the stage's edge is full deflection), and while flying a click
        // anywhere but on a control throws: an excited hand that strays off the stage
        // neither stops steering nor loses its throw. Touch: the first finger down steers
        // by dragging from where it went down (full deflection at `reach`), and a quick tap
        // with it that barely moves throws as it lifts; any other finger throws the moment
        // it touches, anywhere, while the first keeps steering.
        const TAP_MS = 250, TAP_MOVE = 12;
        window.addEventListener('pointermove', e => {
            if (e.pointerType === 'touch') return;
            const r = wrap.getBoundingClientRect();
            u = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1); v = clamp(1 - (e.clientY - r.top) / r.height * 2, -1, 1);
        });
        window.addEventListener('pointerdown', e => {
            if (e.pointerType === 'touch' || e.button !== 0 || !shell.isPlaying()) return;
            if (e.target.closest('a, button, input, select, textarea, label, [role="button"], .overlay, #sleigh-pause')) return;
            e.preventDefault(); queueFire();
        });
        wrap.addEventListener('pointermove', e => {
            if (e.pointerType !== 'touch' || !drag || drag.id !== e.pointerId) return;
            const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
            drag.moved = Math.max(drag.moved, Math.hypot(x - drag.x0, y - drag.y0));
            u = clamp((x - drag.x0) / drag.reach, -1, 1); v = clamp((drag.y0 - y) / drag.reach, -1, 1);
        });
        wrap.addEventListener('pointerdown', e => {
            if (e.pointerType !== 'touch' || e.target.closest('.overlay, #sleigh-pause')) return;
            if (drag || lesson) { e.preventDefault(); queueFire(); return; }
            const r = wrap.getBoundingClientRect();
            drag = { id: e.pointerId, x0: e.clientX - r.left, y0: e.clientY - r.top, reach: Math.min(r.width, r.height) * 0.2, at: performance.now(), moved: 0 };
            wrap.setPointerCapture?.(e.pointerId);
        });
        ['pointerup', 'pointercancel'].forEach(n => wrap.addEventListener(n, e => {
            if (!drag || drag.id !== e.pointerId) return;
            if (n === 'pointerup' && performance.now() - drag.at < TAP_MS && drag.moved < TAP_MOVE) queueFire();
            drag = null; u = 0; v = 0;
        }));
        shell.keyboard.onPress(k => { if (k === 'Space' || k === 'Enter' || k === 'x' || k === 'X') queueFire(); });
        window.addEventListener('resize', () => { fit(); render(); });
        // Full screen: the pause button, the pause menu (restart, sound, leave) and Back.
        dom.pause.addEventListener('click', () => { AC.audio.play('click'); shell.pause(); });
        dom.menu.addEventListener('click', e => {
            const act = e.target.closest('[data-act]')?.dataset.act;
            if (act === 'restart') { AC.audio.play('click'); shell.requestRestart(); }
            else if (act === 'leave') { AC.audio.play('click'); leaveFull(); }
            else if (act === 'sound') {
                const topbar = document.getElementById('sound-toggle');
                if (topbar) topbar.click(); else AC.audio.toggleMuted();
                relabelSound();
            }
        });
        window.addEventListener('popstate', () => { if (!full) return; shell.pause(); leaveFull(); });
        ['fullscreenchange', 'webkitfullscreenchange'].forEach(n => document.addEventListener(n, () => { if (full && !inBrowserFull()) shell.pause(); }));
        function relabel() {
            glCanvas.setAttribute('aria-label', t('sleighCanvasLabel'));
            relabelSound(); renderFrom(); updateHud(); render();
        }
        AC.i18n.subscribe(relabel);
        relabel();
    }
    AC.whenParsed(init);
})();
