/**
 * Night Market Dash — a three-lane endless runner through a Taiwanese night market.
 *
 * Three districts alternate late dodges, rooftop runs and timed festival gates.
 * Checkpoints pause the arcade loop in a safe stretch for a skill or an exit.
 *
 * Rendering is Canvas 2D in a fixed 600×900 portrait space with a simple
 * pseudo-3D projection (things far away are smaller and nearer the horizon).
 * The world is measured in metres: x across the road (lanes at -1.3, 0, 1.3),
 * y up, z along the road. Canvas drawing uses art.js and two WebP stall sheets.
 *
 * Built on window.ArcadeCommon (shell / loop / i18n / scores / rng / audio).
 */
(function () {
    'use strict';

    const AC = window.ArcadeCommon;
    const GAME_ID = 'night-market';
    const t = AC.i18n.t;
    const canvas = document.getElementById('stage');
    // games/night-market.html marks the stage with data-view-3d. There a
    // WebGL view (window.NightMarketView) draws the world from G, and this canvas
    // keeps only the popups, meters, speed lines and flash on a transparent layer.
    const view3d = canvas.hasAttribute('data-view-3d');


    // =================================================================
    // i18n
    // =================================================================

    Object.assign(AC.i18n.STRINGS.en, {
        nmName: 'Night Market Dash',
        nmReady: 'Night Market Dash',
        nmShout: 'Stop right there!',
        nmOverMsgHtml: (score, m, s, l, h) => `Score <strong>${score}</strong> · ${m} m · ${s} snacks · ${l} late dodges · best multiplier ×${h}`,
        nmOverHintHtml: 'Press <kbd>Space</kbd> or the button to run again.',
        nmAgain: 'Run again',
        nmHeat: 'Multiplier',
        nmLate: (h) => `Late dodge! ×${h}`,
        nmCombo: (n, h) => `${n} in a row! ×${h}`,
        nmCrash: 'Crash!',
        nmWhyCaught: 'The owner caught you',
        nmWhyCart: 'Ran into a stall',
        nmWhyQueue: 'Ran into the queue',
        nmWhyTruck: 'Ran into a food truck',
        nmWhyRider: 'Ran into someone coming the other way', nmWhyScooter: 'Ran into a parked scooter',
        nmWhySign: 'Ran into a low sign', nmWhyBar: 'Ran into the traffic cones',
        nmChaseBar: 'Don\'t trip again!',
        nmDashBar: 'Bubble-tea dash',
        nmDashExit: 'Dash protection',
        nmChased: 'The owner is after you!',
        nmCaught: 'Caught!',
        nmDash: 'Bubble-tea dash!',
        nmHelp1Html: 'Run through the night market for as long as you can. <strong>Swipe left / right</strong> to change lanes, <strong>up</strong> to jump, <strong>down</strong> to slide.',
        nmHelp2Html: 'Jump over <strong>scooters</strong>, slide under <strong>hanging signs</strong>, go around <strong>stalls</strong> and <strong>queues</strong>, and run up the ramp onto <strong>food trucks</strong>. Bump into something and the <strong>stall owner chases you</strong>: bump again before he gives up and you are caught. A <strong>bubble tea</strong> gives you a dash.',
        nmHelp3Html: 'Metres and snacks (gold ones are worth 30) are multiplied by your <strong>multiplier</strong>. It rises with <strong>late dodges</strong> (dodge in the last instant) and snack streaks, and drops back to ×1 when you trip. A head-on collision with a stall or queue ends the run. Missing a roof jump trips you. Keyboard: arrow keys or WASD · <kbd>P</kbd> pause · <kbd>M</kbd> mute.',
        nmIntro: 'Bring the midnight snacks home!',
        nmStartHintHtml: '← → Switch lanes　↑ Jump　↓ Slide',
        nmZone: i => ['Snack Alley', 'Truck Row', 'Lantern Lane'][i],
        nmTask: i => ['Late dodges', 'Roof gold', 'Jump / slide'][i],
        nmRoute: i => ['Dodge late to raise your multiplier.', 'Take the ramp and jump the gaps for gold.', 'Alternate jumps and slides on the gold trail or take the open lane.'][i],
        nmSkill: key => ({ air:'Double jump', scoop:'Slide magnet', guard:'Lucky charm', rush:'Gold rush' })[key],
        nmEffect: key => ({ air:'Swipe up again in midair.', scoop:'Slide to pull in nearby ground snacks.', guard:'Dodge late for a one-hit shield.', rush:'Grab 5 gold snacks between dashes for a 2s dash.' })[key],
        nmWeave: 'Gold switches sides. Take the middle to skip the combo.',
        nmSoon: exit => exit ? 'Exit ahead' : 'Skill stop ahead',
        nmNext: 'Next', nmPick: held => held ? 'Pick one more. You keep both.' : 'Pick a skill', nmHeld: 'You have', nmKeep: 'Keep both skills',
        nmSwap: key => 'A new skill replaces ' + t('nmSkill', key),
        nmExit: n => 'Go home · +' + n + ' pts',
        nmContinue: n => 'Stay for ' + n + ' pts per gold snack. Crash and lose half your vouchers.',
        nmVoucher: n => 'Vouchers ' + n, nmBonus: n => 'Goal! +' + n + ' vouchers',
        nmBank: (n, total) => 'Vouchers +' + n + ' pts (' + total + ' held)',
        nmEscaped: 'Made it home!', nmBlocked: 'Saved by the charm!',
        nmHelp4Html: view3d ? 'Meet district goals and collect gold snacks for <strong>vouchers</strong>. Choose a skill between districts and carry up to two. All vouchers count toward your final score.' : 'Each district lasts about 45s. Meet goals and collect gold snacks for <strong>vouchers</strong>. Choose a skill between districts and carry up to two. After every third district, <strong>go home</strong> for full voucher points or continue for higher rewards. Crashing banks half.',
    });
    Object.assign(AC.i18n.STRINGS.zh, {
        nmName: '夜市逃亡',
        nmOverMsgHtml: (score, m, s, l, h) => `得分 <strong>${score}</strong> · ${m} 公尺 · 小吃 ${s} · 極限閃避 ${l} 次 · 最高倍率 ×${h}`,
        nmOverHintHtml: '按 <kbd>空白鍵</kbd> 或按鈕再跑一次。',
        nmAgain: '再跑一次',
        nmHeat: '倍率',
        nmLate: (h) => `極限閃避！×${h}`,
        nmCombo: (n, h) => `連吃 ${n} 份！×${h}`,
        nmCrash: '撞上了！',
        nmWhyCaught: '被老闆抓到了',
        nmWhyCart: '正面撞上攤車',
        nmWhyQueue: '撞進排隊人潮',
        nmWhyTruck: '撞上餐車',
        nmWhyRider: '撞上迎面來客', nmWhyScooter: '撞上停放的機車',
        nmWhySign: '撞上低垂招牌', nmWhyBar: '撞上三角錐',
        nmChaseBar: '別再絆倒！',
        nmDashBar: '珍奶衝刺',
        nmDashExit: '衝刺保護',
        nmChased: '老闆追來了！',
        nmCaught: '被抓到了！',
        nmDash: '珍奶衝刺！',
        nmHelp1Html: '在夜市裡盡量跑遠。<strong>左右滑</strong>換線、<strong>上滑</strong>跳、<strong>下滑</strong>滑行。',
        nmHelp2Html: '<strong>跳過</strong>機車、<strong>滑過</strong>低垂的招牌、<strong>繞過</strong>攤車和排隊人潮，還能從斜板跑上<strong>餐車車頂</strong>。撞到東西<strong>老闆會追你</strong>，他放棄前再撞一次就被抓。吃到<strong>珍奶</strong>可以衝刺。',
        nmHelp3Html: '公尺數和小吃（金色的 30 分）都會乘上<strong>倍率</strong>。<strong>極限閃避</strong>（最後一瞬間才閃）和連續吃小吃會提高倍率，絆倒就回到 ×1。正面撞上攤車或人潮直接結束。錯過車頂跳躍會絆倒。電腦：方向鍵或 WASD · <kbd>P</kbd> 暫停 · <kbd>M</kbd> 靜音。',
        nmReady: '夜市逃亡',
        nmShout: '站住！',
        nmIntro: '橘貓出動，帶著宵夜逃出夜市！',
        nmStartHintHtml: '左右換線　↑ 跳躍　↓ 滑行',
        nmZone: i => ['小吃街', '餐車大道', '燈會街'][i],
        nmTask: i => ['極限閃避', '車頂小吃', '跳滑過關'][i],
        nmRoute: i => ['貼近障礙再閃，賺更多倍率。', '沿斜坡上車，跳過車縫收集金色小吃。', '跟著金色路線交替跳躍與滑行，或換線走避。'][i],
        nmSkill: key => ({ air:'飛簷走壁', scoop:'滑行磁鐵', guard:'護身符', rush:'金色衝刺' })[key],
        nmEffect: key => ({ air:'空中再上滑一次，二段跳。', scoop:'滑行時吸取鄰線的地面小吃。', guard:'極限閃避可抵銷下次撞擊，最多存一次。', rush:'非衝刺時吃滿 5 份金色小吃，衝刺 2 秒。' })[key],
        nmWeave: '金色路線會換邊，中線可避開連續跳滑。',
        nmSoon: exit => exit ? '即將抵達撤離點' : '準備選能力',
        nmNext: '下一站', nmPick: held => held ? '再選一個，兩個能力都能用' : '選一個能力', nmHeld: '已有能力', nmKeep: '保留目前能力',
        nmSwap: key => '選新能力將替換「' + t('nmSkill', key) + '」',
        nmExit: n => '安全撤離，兌換 ' + n + ' 分',
        nmContinue: n => '繼續跑，每份金色小吃可賺 ' + n + ' 點夜市券。失敗只留一半。',
        nmVoucher: n => '夜市券 ' + n, nmBonus: n => '達標！夜市券 +' + n,
        nmBank: (n, total) => '夜市券兌換 +' + n + ' 分（持有 ' + total + '）',
        nmEscaped: '帶著宵夜回家了！', nmBlocked: '護身符擋下了！',
        nmHelp4Html: view3d ? '完成區域任務和吃金色小吃能賺<strong>夜市券</strong>，結算時全數計分。每區結束可選能力，最多同時持有兩個。' : '每區約 45 秒，達標和吃金色小吃都能賺<strong>夜市券</strong>。區間休息時選能力，最多同時持有兩個。每過三區可<strong>安全撤離</strong>兌換全部券分，或留下挑戰更高收益。失敗時只兌換一半。',
    });

    // =================================================================
    // Districts and in-run skills
    // =================================================================

    // A run carries two skills. Once both slots are filled, the player can
    // keep the pair or trade the oldest one for a new action.
    const skills = ['air', 'scoop', 'guard', 'rush'];
    const goals = [3, 8, 5];
    const district = () => G.zone % goals.length;
    const lap = () => Math.floor(G.zone / goals.length);
    const goldValue = () => 50 * (lap() + 1);
    const has = key => G.build.includes(key);
    const routeHint = () => district() === 2 && lap() > 0 ? t('nmWeave') : t('nmRoute', district());

    function progress(zone) {
        if (district() !== zone || G.progress >= goals[zone]) return;
        if (++G.progress === goals[zone]) {
            const bonus = 500 * (lap() + 1);
            G.vouchers += bonus;
            popup(t('nmBonus', bonus), '#ffdf83', true);
        }
    }

    function finish(escaped) {
        const bonus = (view3d || escaped) ? G.vouchers : Math.floor(G.vouchers / 2);
        G.points += bonus;
        window.NightTape?.finish(escaped);
        updateHud(true);
        shell.gameOver({ score: score(), win: escaped, meta: {
            m: Math.floor(G.dist), snacks: G.snacksEaten, lates: G.lateDodges,
            heat: G.maxHeat, reason: escaped ? 'home' : G.deathReason, bonus, vouchers: G.vouchers,
        } });
    }

    function checkpoint() {
        G.zone++;
        G.zoneStart = G.t;
        G.gate = null;
        G.progress = 0;
        G.choices = G.rng.shuffle(skills.filter(key => !has(key))).slice(0, 2);
        if (G.build.length === 2) G.choices.push('keep');
        if (!view3d && district() === 0) G.choices.push('exit');
        swipes.clear();
        G.buffered = null;
        updateHud(true);
        shell.keyboard.setEnabled(false);
        shell.pause();
    }
    function choose(key) {
        if (!G.choices || !G.choices.includes(key) || shell.state !== 'paused' || !drawable()) return;
        window.NightTape?.pick(key, G.choices);
        G.choices = null;
        shell.keyboard.setEnabled(true);
        if (key === 'exit') { finish(true); return; }
        if (key !== 'keep') {
            if (G.build.length === 2) G.build.shift();
            G.build.push(key);
            if (!has('guard')) G.shield = false;
            if (!has('rush')) G.charge = 0;
        }
        updateHud(true);
        shell.resume();
        render();
    }
    // A tap or a key lights its card up for a moment before the run goes on, so it is clear which
    // one was taken. A script's own click() goes on at once.
    // The next swipe often comes while the card is still lit. It is kept, and done as the run goes on.
    let picked = false, early = [];
    function pick(btn, key) {
        if (picked) return;
        if (!view3d) { choose(key); return; }
        picked = true;
        early = [];
        AC.audio.unlock();   // iOS may refuse once the tap itself is over
        btn.classList.add('picked');
        setTimeout(() => {
            picked = false;
            btn.classList.remove('picked');
            if (document.hidden) return;
            choose(key);
            early.splice(0).forEach(act);
        }, 350);
    }
    function showChoices() {
        const box = document.getElementById('choices');
        box.replaceChildren();
        for (const key of G.choices) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn choice ' + key;
            if (key === 'keep') btn.textContent = t('nmKeep');
            else if (key === 'exit') btn.textContent = t('nmExit', G.vouchers);
            else {
                const name = document.createElement('strong');
                name.textContent = t('nmSkill', key);
                btn.append(name, document.createTextNode(t('nmEffect', key)));
            }
            btn.addEventListener('click', e => { if (e.isTrusted || e.clientX) pick(btn, key); else if (!picked) choose(key); });
            box.append(btn);
        }
    }

    const W = 600, H = 900;

    const CONFIG = {
        // Camera / projection
        horizonY: 263,
        focal: 900,
        camHeight: 3.18,
        camBack: 6.0,          // camera sits this far behind the runner
        drawFar: 120,          // metres ahead that are drawn / populated
        fogStart: 0.72,        // fraction of drawFar where things start fading in
        laneX: 1.3,            // metres between lane centres
        shopFront: 3.14,       // recessed behind the pavement on each side
        streetAhead: 120,      // scenery generation and fade distance

        // Quadratic ease-out to a fixed cruising speed (metres/sec).
        speedStart: 15,
        speedMax: 29,
        speedCapSec: 90,       // top speed is reached here
        speedTop: 0,           // the 3D course climbs on to this over speedTopSec (0: never)
        speedTopSec: 120,
        // After the cap, difficulty comes in waves instead of more speed:
        waveSec: 36,           // one wave = a dense climax followed by a calm stretch
        calmSec: 12,

        // Runner
        laneChangeSec: 0.13,   // time to move one lane
        jumpPeak: 1.5,
        jumpUpSec: 0.31,       // time to the top of a jump (a jump lasts twice this on flat ground)
        camFollow: 0.52,       // how much of a jump the camera rises with; the rest is seen as height
        fastFallV: 14,         // swipe down in the air: drop at this speed, then slide
        slideSec: 0.66,
        standH: 1.7,
        slideH: 0.8,
        bodyHalfW: 0.28,       // half-width of the runner across the road (m)
        bodyHalfLen: 0.3,
        bufferSec: 0.4,        // a jump/slide asked for in the air is fired on landing within this
        swipeFrac: 0.045,      // a swipe fires after moving this fraction of the shorter screen side

        // Stumbles and the chasing stall owner
        chaseSec: 6,           // after a stumble the owner chases you this long
        stumbleSlowSec: 0.8,   // you run slower for a moment after a stumble…
        stumbleSlowMul: 0.8,   // …at this fraction of the speed
        stumbleGraceSec: 0.6,  // no second stumble from the same pile-up

        // Pacing
        warmupSec: 2.5,        // obstacle-free start of every run
        gapStart: 0.95,        // seconds between obstacle rows at the start…
        gapEnd: 0.55,          // …and at full difficulty
        gapJitter: 0.25,
        vertGapMin: 0.8,       // after a row that forces a jump/slide, the next is at least this far (s)
        groupMin: 7, groupMax: 11,   // rows per challenge group
        restSec: 2.0,          // calm stretch between groups (snacks only)

        // Moving obstacles
        riderSpeed: 7,         // oncoming scooters ride toward you at this speed (m/s)
        shiftFar: 42,          // a shifting cart starts sliding over when this far ahead…
        shiftNear: 24,         // …and is in its final lane by here

        // Food-truck roofs you can run along
        roofH: 1.25,
        rampLen: 6,
        districtSec: 45,       // checkpoint at the next safe gap

        // Bubble-tea dash
        dashSec: 4,
        dashMul: 1.5,
        dashGraceSec: 1.2,     // invulnerable on contact for this long after a dash
        dashEvery: [30, 50],   // seconds between dash pickups
        magnetLanes: 1.6,

        snackPoints: 10,
        goldPoints: 30,        // risky snacks (in front of obstacles, over scooters, on roofs)
        comboWindow: 0.9,      // snacks within this many seconds keep a combo going

        // Heat multiplier: every point is multiplied by it
        heatMax: 5,
        lateWindow: 0.25,      // a dodge started this close (seconds) to impact counts as a late dodge
        lateHeat: 0.5,         // heat per late dodge
        headOn: false,         // fun=patterns: straight into anything ends the run, its edge is a stumble
        lateDareOnly: false,   // I1 experiment: only obstacles marked dare (gold bait) count
        comboHeat: 0.25,       // heat per 5 snacks in a row
        heatHoldSec: 5,        // heat starts cooling after this long without a gain…
        heatCool: 0.15,        // …at this many per second
        crashSec: 0.7,         // caught animation before the game-over panel
    };
    // I1 experiments (games/night-market.html?pace=…&course=…) may tune CONFIG
    // and supply a chunk-based course. Neither exists on the 2D page.
    if (window.NightMarketTuning) window.NightMarketTuning(CONFIG);
    const course = window.NightMarketCourse || null, options = course?.options ?? {};
    if (options.market) {
        for (const [lang, zh] of [['zh', true], ['en', false]]) {
            const labels = AC.i18n.STRINGS[lang];
            const { nmZone, nmTask, nmRoute } = labels;
            labels.nmZone = i => i !== 1 ? nmZone(i) : zh ? '棚架街' : 'Canopy Street';
            labels.nmTask = i => i !== 1 ? nmTask(i) : zh ? '棚頂小吃' : 'Canopy gold';
            labels.nmRoute = i => i !== 1 ? nmRoute(i) : zh ? '沿斜板或貨箱上棚，左右換棚，遇到黃線就跳。' : 'Run up the ramp or crates. Switch roofs sideways and jump yellow edges.';
            labels.nmIntro = zh ? '中線自動上棚，右線走地面。' : 'Go up in the middle or stay on the right.';
            labels.nmStartHintHtml = zh ? '綠箭頭左右換棚　黃線起跳' : 'Green arrows · switch lanes　Yellow edge · jump';
            labels.nmHelp2Html = zh ? '從貨車斜板或貨箱自動上棚。並排時左右換棚，黃線處跳過缺口。也能換到空道回地面。跳過機車、滑過低招牌、繞過攤車和人潮。連續絆倒會被抓，珍奶可衝刺。' :
                'Run up ramps or crates. Move sideways between parallel roofs, jump yellow edges or drop into an open lane. Jump scooters, slide under signs and avoid stalls and queues. Two quick stumbles end the run. Bubble tea gives a dash.';
            if(options.cast){
                labels.nmHelp2Html=zh?'沿斜板或貨箱自動上棚，左右換棚，黃線起跳。跳過停放的機車，滑過低牌。迎面騎士、行人和推車可換道閃，取得二段跳後也能跳過。連續絆倒會被抓，珍奶可衝刺。':
                    'Run up ramps or crates, switch roofs and jump yellow edges. Jump parked scooters and slide under signs. Dodge riders, pedestrians and moving carts or use Double Jump to clear them. Two quick stumbles end the run. Bubble tea gives a dash.';
            }
            labels.nmHelp3Html = zh
                ? labels.nmHelp3Html.replace('錯過車頂跳躍會絆倒。', '側撞斜坡會絆倒，正面撞上長攤車會結束這局。')
                : labels.nmHelp3Html.replace('Missing a roof jump trips you.', 'Clipping a ramp trips you. Hitting a food truck head-on ends the run.');
            if (options.rare) {
                const route = labels.nmRoute;
                labels.nmTask = i => i === 1 ? (zh ? '棚頂小吃' : 'Canopy snacks') : nmTask(i);
                labels.nmRoute = i => i !== 2 ? route(i) : zh ? '跟著小吃跳或滑，金色那份有額外獎勵。' : 'Follow the snacks over scooters or under signs. Gold gives a bonus.';
                labels.nmWeave = zh ? '跟著小吃換邊，走中線可避開連續跳滑。' : 'Switch sides with the snacks or stay in the middle to skip the combo.';
            }
        }
    }
    const GRAVITY = 2 * CONFIG.jumpPeak / (CONFIG.jumpUpSec * CONFIG.jumpUpSec);
    const JUMP_V = GRAVITY * CONFIG.jumpUpSec;

    // Obstacle kinds. w/len in metres, h = height of the part you collide with.
    // need: 'around' (change lane), 'jump', 'slide'.
    const KINDS = {
        cart:    { w: 1.15, len: 1.6, need: 'around' },
        queue:   { w: 1.05, len: 2.6, need: 'around' },
        scooter: { w: 0.8,  len: 1.5, h: 0.85, need: 'jump' },
        rider:   { w: 0.8,  len: 1.5, h: 0.9, need: 'jump' },     // oncoming, moves toward you
        sign:    { w: 1.25, len: 0.3, bottom: 1.05, need: 'slide' },
        bar:     { w: 1.25, len: 0.3, bottom: 0.78, h: 1.0, need: 'either' },   // fun=patterns: over it or under it
        shifter: { w: 1.15, len: 1.6, need: 'around' },            // cart that slides into its lane
        roof:    { w: 1.15, len: 12, need: 'roof' },               // food truck; the first of a convoy has a ramp
    };
    // Legacy rider without fitted dimensions.
    const bear = { w: 1.14, len: KINDS.rider.len, need: 'around' };
    // 保留生成長度與交會點。碰撞略過耳尖、車輪兩端及擺動的提袋。
    const body = (w,h,trim) => ({w,h,trim,need:'around'});
    const visitors = {
        bear:body(.98,1.94,.12), boar:body(1,1.92,.12),
        cases:body(1,1.94,.15), greens:body(1,1.91,.15),
        solo:body(.72,1.86,.10), duo:body(1.06,1.86,.12),
        pair:body(.90,1.90,.10), trio:body(.94,1.97,.10)
    };
    function obstacleShape(o) {
        const original=o.approach || (o.bear ? bear : KINDS[o.kind]);
        if (!fitted || o.kind!=='rider') return original;
        return visitors[o.actor || (o.bear?'bear':'')] || original;
    }
    const isBlock = k => k === 'cart' || k === 'queue' || k === 'shifter';

    const SNACKS = ['cutlet', 'tea', 'skewer', 'sausage'];

    // =================================================================
    // State
    // =================================================================

    // resetRun initialises all per-run state, including the generator and skills.
    const G = {};

    let shell = null;
    let seedCounter = (Date.now() % 100000) | 0;
    // Optional repeatable obstacle course for I1 camera comparisons. The street
    // uses its own independent seed; ordinary restarts still get new routes.
    const viewParams = view3d ? new URLSearchParams(globalThis.NightPlayer?.search??location.search) : null;
    const fitted = view3d && viewParams.get('collision') !== 'legacy';
    if (fitted) Object.assign(CONFIG, {bodyHalfW:.24, bodyHalfLen:.20, standH:1.08, slideH:.67});
    if (course?.lab?.live && viewParams?.get('home') === '1') {
        AC.i18n.STRINGS.zh.nmReady = '夜市逃亡';
        AC.i18n.STRINGS.zh.nmIntro = '跟著小吃穿越夜市，閃開迎面來客。';
        AC.i18n.STRINGS.zh.nmStartHintHtml = '左右滑換道　上滑跳躍　下滑滑行';
        AC.i18n.STRINGS.en.nmIntro = 'Follow the snacks and dodge oncoming traffic.';
        AC.i18n.STRINGS.en.nmStartHintHtml = 'Swipe sideways to change lanes, up to jump and down to slide.';
        Object.assign(AC.i18n.STRINGS.zh, course.style.words?.zh);
        Object.assign(AC.i18n.STRINGS.en, course.style.words?.en);
    }
    const route = viewParams?.get('route');
    const routeSeed = /^\d{1,9}$/.test(route) ? Number(route) : null;
    const ctx = canvas.getContext('2d', { alpha: view3d });
    const dom = {
        score: document.getElementById('score'),
        snacks: document.getElementById('snacks'),
        pad: document.getElementById('stage-pad'),
        route: document.getElementById('route'),
        vouchers: document.getElementById('vouchers'),
        build: document.getElementById('build'),
    };
    let fontCache = null;
    function font() {
        if (!fontCache) fontCache = (getComputedStyle(document.body).getPropertyValue('--font-display') || '').trim()
            || '"Segoe UI", system-ui, sans-serif';
        return fontCache;
    }

    // The street keeps its original scale. Only screen effects cover the
    // extra height. Read layout on resize, never in the animation loop.
    const hud = window.createMarketHud({ G, CONFIG, ctx, W, H, t, font, lastDistrict: () => !view3d && district() === 2 });
    let overlayH = H;
    function fitCanvas() {
        const width = canvas.clientWidth || W;
        const pixels = width * (window.devicePixelRatio || 1);
        const dpr = Math.min(1, Math.ceil(10 * pixels / W) / 10) || 1;
        if (view3d) {
            overlayH = Math.round(W * canvas.clientHeight / width) || H;
            const fit = viewParams.get('fit') || 'up';
            const sceneTop = Math.max(0, overlayH - H) * (fit === 'up' ? 1 : fit === 'mid' ? .5 : 0);
            const top = canvas.getBoundingClientRect().top;
            const bottom = Math.max(...Array.from(document.querySelectorAll('.hud, .control-row, #run-clock, #practice-tag'),
                el => el.getBoundingClientRect().bottom));
            hud.place({ height: overlayH, top: sceneTop, bar: Math.max(22, (bottom - top + 8) * W / width) });
        }
        canvas.width = W * dpr;
        canvas.height = Math.round(overlayH * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // =================================================================
    // Helpers
    // =================================================================

    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const lerp = (a, b, t) => a + (b - a) * t;
    // Small seeded random helper: int(min, max) is inclusive.
    function makeRand(seed) {
        const r = AC.rng.make(seed);
        return {
            float: () => r(),
            int: (a, b) => a + Math.floor(r() * (b - a + 1)),
            one: (arr) => arr[Math.floor(r() * arr.length)],
            shuffle: (arr) => AC.rng.shuffle(arr, r),
        };
    }
    function speedAt(t) {
        const f = options.peakStart ? 1 : clamp(t / CONFIG.speedCapSec, 0, 1);
        const v = CONFIG.speedStart + (CONFIG.speedMax - CONFIG.speedStart) * (CONFIG.speedLinear ? f : 1 - (1 - f) * (1 - f));
        if (!CONFIG.speedTop) return v;
        // One more, slower climb once the whole course has opened up.
        const late = clamp((options.peakStart ? t : t - CONFIG.speedCapSec) / CONFIG.speedTopSec, 0, 1);
        return v + (CONFIG.speedTop - CONFIG.speedMax) * late * late * (3 - 2 * late);
    }
    // Course intensity at time t: d (0..1) drives pattern choice and spacing; calm = breather.
    function phaseAt(t) {
        if (options.peakStart) t += CONFIG.speedCapSec;
        if (t < CONFIG.speedCapSec) return { d: 0.85 * t / CONFIG.speedCapSec, calm: false };
        const since = t - CONFIG.speedCapSec;
        const n = Math.floor(since / CONFIG.waveSec), w = since % CONFIG.waveSec;
        if (w >= CONFIG.waveSec - CONFIG.calmSec) return { d: 0.3, calm: true };
        return { d: Math.min(1, 0.9 + n * 0.05), calm: false };
    }

    function score() { return Math.floor(G.points); }

    // Where an obstacle is across the road right now (moving carts slide between lanes).
    function lanePos(o) {
        if (o.kind !== 'shifter') return o.lane;
        const rel = o.z - G.dist;
        const f = clamp((rel - CONFIG.shiftNear) / (CONFIG.shiftFar - CONFIG.shiftNear), 0, 1);
        const e = f * f * (3 - 2 * f);
        return lerp(o.lane, o.from, e);
    }

    const checkRampSides=view3d && viewParams.get('ramp')!=='legacy';
    function rampHeight(o,climbed){
        return o.market ? options.market.surface(o.entry, climbed) : CONFIG.roofH * climbed / CONFIG.rampLen;
    }
    // Sample the edge at the instant the feet cross lanes. Once above the
    // surface, let gravity land the cat even as the ramp rises underneath.
    function enterRamp(beforeX,dt){
        const travel=G.speed*dt;
        for(const o of G.obstacles){
            if(!o.ramp || o.kind!=='roof')continue;
            const climbed=G.dist-o.z+CONFIG.rampLen;
            if(climbed<0 || climbed>=CONFIG.rampLen)continue;
            const dx=Math.abs(G.px-o.lane);
            if(dx>.5){o.boarded=false;continue;}
            if(o.boarded)continue;
            const before=Math.abs(beforeX-o.lane);
            const fraction=before>.5 ? (before-.5)/(before-dx) : 0;
            const atEdge=climbed-travel*(1-fraction);
            const t=dt*fraction;
            const feet=G.y+G.vy*t-GRAVITY*t*t*.5;
            if(atEdge<=0 || rampHeight(o,atEdge)<=Math.max(0,feet)+.02){
                o.boarded=true;
                continue;
            }
            bounceOffRoof(o,beforeX);
        }
    }
    function bounceOffRoof(o,x){
        const dir=Math.sign(x-o.lane);
        G.lane=G.fromLane=o.lane+dir;
        // Clear the body as well as the centre, including at the deck seam.
        const edge=(KINDS.roof.w/2+CONFIG.bodyHalfW)/CONFIG.laneX;
        G.px=o.lane+dir*(edge+.001);
        if(G.dash>0 || G.graceT>0)return;
        if(G.shield)blockHit();
        else stumble(null);
    }
    // One jump from the street reaches no roof and clears no visitor, however high it is set.
    // Only the course with canopies keeps launchY; elsewhere a ramp must still lead on to the roof.
    const overStreetJump = h => options.market && G.launchY < 0.08 ? Math.max(h, CONFIG.jumpPeak + 0.01) : h;
    const roofLip = () => overStreetJump(CONFIG.roofH - 0.3);
    // Height of the ground under the runner: food-truck ramps and roofs lift it.
    function groundAt(px) {
        let g = 0;
        for (const o of G.obstacles) {
            if (o.kind !== 'roof' || Math.abs(px - o.lane) > 0.5) continue;
            const rel = o.z - G.dist;
            if (rel <= 0 && rel + o.len >= 0 && G.y >= roofLip()) g = Math.max(g, CONFIG.roofH);
            else if (o.ramp && (!checkRampSides || o.boarded) && rel > 0 && rel <= CONFIG.rampLen) {
                const climbed = CONFIG.rampLen - rel;
                g = Math.max(g, rampHeight(o,climbed));
            }
        }
        return g;
    }

    // The crates raise the feet a whole step at a time, over ten times a second: drawn as it is,
    // the cat shakes. How far the line along their edges runs above the feet; for drawing only.
    // null: not on a staircase.
    function stairs(px, ground) {
        if (!options.market) return null;
        for (const o of G.obstacles) {
            if (!o.ramp || !o.market || o.entry === 'truck' || o.kind !== 'roof' || Math.abs(px - o.lane) > 0.5) continue;
            const climbed = G.dist - o.z + CONFIG.rampLen;
            if (climbed <= 0 || climbed >= CONFIG.rampLen || checkRampSides && !o.boarded) continue;
            return Math.max(0, options.market.edgeLine(o.entry, climbed) - ground);
        }
        return null;
    }

    // =================================================================
    // Course generation
    // =================================================================

    function addObstacle(kind, lane, z, extra) {
        const o = Object.assign({ kind, lane, z, len: KINDS[kind].len, variant: extra?.variant ?? G.rng.int(0, 1000), hit: false }, extra);
        if (kind === 'rider') { o.zMeet = z; o.z = z + CONFIG.riderSpeed * (z - G.dist) / Math.max(1, G.speed); }
        G.obstacles.push(o);
        return o;
    }
    function addSnackLine(lane, z0, count, spacing, yFn, gold, roof = false) {
        let first;
        for (let i = 0; i < count; i++) {
            // Consume every draw even when C repeats the first icon on this line.
            const kind = SNACKS[G.rng.int(0, SNACKS.length - 1)];
            if (!i) first = kind;
            G.snacks.push({ lane, z: z0 + i * spacing, y: yFn ? yFn(i, count) : 0.75,
                kind: options.rare ? first : kind, got: false, gold: !!gold, roof });
        }
    }

    function pickPattern(d) {
        const r = G.rng.float();
        const lanes = [null, null, null];
        const L = () => G.rng.int(0, 2);
        const block = () => (G.rng.float() < 0.65 ? 'cart' : 'queue');
        const low = () => (d > 0.25 && G.rng.float() < 0.35 ? 'rider' : 'scooter');
        if (d < 0.12 || r < 0.22 - d * 0.1) {
            lanes[L()] = G.rng.one(['cart', 'queue', 'scooter', 'sign', d > 0.25 ? 'rider' : 'cart']);
        } else if (r < 0.45) {
            // two blockers, one open lane (one of them may slide over late)
            const open = L();
            for (let i = 0; i < 3; i++) if (i !== open) lanes[i] = block();
            if (d > 0.3 && G.rng.float() < 0.4) lanes[G.rng.one([0, 1, 2].filter(i => i !== open))] = 'shifter';
        } else if (r < 0.58) {
            const k = G.rng.float() < 0.5 ? 'scooter' : 'sign';
            lanes[0] = lanes[1] = lanes[2] = k;
        } else if (r < 0.76) {
            const open = L();
            for (let i = 0; i < 3; i++) lanes[i] = i === open ? (G.rng.float() < 0.5 ? low() : 'sign') : block();
        } else if (r < 0.88) {
            const ks = G.rng.shuffle(['cart', low(), 'sign']);
            for (let i = 0; i < 3; i++) lanes[i] = ks[i];
        } else {
            // an oncoming scooter plus a blocker
            const a = L(); let b = L(); if (b === a) b = (a + 1) % 3;
            lanes[a] = 'rider'; lanes[b] = block();
        }
        return lanes;
    }

    // A convoy of food trucks: a ramp onto the first, gaps to jump between them,
    // and now and then a sign over a roof to slide under. Most snacks are up there.
    function addConvoy(lane, z0, v) {
        const n = G.rng.int(2, 3);
        let z = z0;
        for (let i = 0; i < n; i++) {
            const len = v * (0.92 + G.rng.float() * 0.15);
            addObstacle('roof', lane, z, { len, ramp: i === 0, gap: i < n - 1 });
            addSnackLine(lane, z + 1.5, 5, (len - 6) / 5, () => CONFIG.roofH + 0.75, true, true);
            if (i === n - 1 && G.rng.float() < 0.5) addObstacle('sign', lane, z + len * 0.55, { base: CONFIG.roofH });
            z += len;
            if (i < n - 1) z += lerp(.24, .31, G.rng.float()) * v;   // gap to jump
        }
        return z;
    }

    function fillCourse() {
        const ahead = G.dist + CONFIG.drawFar;
        while (G.nextRowZ < ahead) {
            const tAt = G.t + (G.nextRowZ - G.dist) / Math.max(1, G.speed);
            const v = speedAt(tAt);
            const ph = phaseAt(tAt);
            const d = ph.d;
            const split = options.split && v >= CONFIG.speedMax;
            const zone = (G.zone + (G.gate !== null ? 1 : 0)) % goals.length;
            if (G.rowsLeft <= 0) {
                // Short rest between groups: a few snacks (and now and then a bubble tea).
                // Commit to a physical point in the road, so dashes and stumbles
                // never put a menu in front of a hazard or split a convoy.
                G.nextRowZ = Math.max(G.nextRowZ, G.roofEnd);
                if (G.gate === null && tAt - G.zoneStart >= CONFIG.districtSec - 3) {
                    const [near, all] = course?.style.gate ?? [1, 3.4];   // seconds
                    G.gate = G.nextRowZ + near * v;
                    G.street.rests.push([G.nextRowZ, G.nextRowZ + all * v]);
                    G.nextRowZ += all * v;
                    G.rowsLeft = G.rng.int(CONFIG.groupMin, CONFIG.groupMax);
                    G.firstOfGroup = true;
                    continue;
                }
                const tea = tAt >= G.nextDashT;
                const len = (course?.restSec(tea, split) ?? CONFIG.restSec) * v;
                const lane = G.rng.int(-1, 1);
                if (tea) {
                    G.snacks.push({ lane, z: G.nextRowZ + len * 0.5, y: 0.9, kind: 'boba', got: false });
                    course?.lab?.tea(G.nextRowZ + len * 0.5);
                    G.nextDashT = tAt + G.rng.int(CONFIG.dashEvery[0], CONFIG.dashEvery[1]);
                } else {
                    if (course) course.rest({ lane, from: G.nextRowZ, to: G.nextRowZ + len, v, split, world: G, snacks: addSnackLine });
                    else addSnackLine(lane, G.nextRowZ + v * 0.3, 3, 3.2);
                }
                G.street.rests.push([G.nextRowZ, G.nextRowZ + len]);
                G.nextRowZ += len;
                G.rowsLeft = G.rng.int(CONFIG.groupMin, CONFIG.groupMax);
                G.firstOfGroup = true;
                continue;
            }
            if (course) {
                // One chunk replaces the festival, convoy and row patterns below.
                // Rests, gates, dash pickups and the clean-up still run as before.
                const r = course.chunk({ z: G.nextRowZ, v, d, calm: ph.calm, zone, lap: lap(), rng: G.rng,
                    split, rowsLeft: G.rowsLeft, world: G, config: CONFIG, kinds: KINDS,
                    obstacle: addObstacle, snacks: addSnackLine, convoy: addConvoy, rampLen: CONFIG.rampLen });
                if (r.rewardFrom != null) G.street.rests.push([r.rewardFrom, r.end]);
                G.nextRowZ = r.end;
                G.rowsLeft -= r.rows;
                G.firstOfGroup = false;
                if (r.roofEnd) G.roofEnd = Math.max(G.roofEnd, r.roofEnd);
                continue;
            }
            if (G.firstOfGroup && zone === 2 && !ph.calm) {
                // One lane offers a jump/slide sequence. An adjacent lane is
                // clear throughout, even when the player opts out halfway.
                // Later laps swap sides between pairs. The centre stays safe.
                const weave = lap() > 0;
                let lane = weave ? G.rng.one([-1, 1]) : G.rng.int(-1, 1);
                const block = lane === 0 ? G.rng.one([-1, 1]) : -lane;
                const start = G.rng.int(0, 1);
                for (let i = 0; i < 4; i++) {
                    if (weave && i === 2) lane = -lane;
                    const up = (i + start) % 2;
                    const z = G.nextRowZ;
                    addObstacle(up ? 'scooter' : 'sign', lane, z, { festival: true });
                    addObstacle('cart', weave ? -lane : block, z);
                    addSnackLine(lane, z, 1, 1, () => up ? 2.2 : 0.5, true);
                    G.nextRowZ += v * Math.max(0.94, 1.17 - lap() * 0.05);
                }
                G.rowsLeft -= 4;
                G.firstOfGroup = false;
                continue;
            }
            if (G.firstOfGroup && zone === 1 && G.roofEnd < G.nextRowZ && !ph.calm) {
                const lane = G.rng.int(-1, 1);
                const z = G.nextRowZ + CONFIG.rampLen;
                const end = addConvoy(lane, z, v);
                G.roofLane = lane;
                G.roofEnd = end + v * 0.9;   // keep its lane clear for a moment after the drop
                G.nextRowZ = z + 4;
                G.firstOfGroup = false;
            }
            let lanes;
            if (ph.calm) {
                lanes = [null, null, null];
                if (G.rng.float() < 0.6) lanes[G.rng.int(0, 2)] = G.rng.one(['cart', 'scooter', 'sign']);
            } else lanes = G.firstOfGroup ? [null, null, null] : pickPattern(d);
            if (G.firstOfGroup && !ph.calm) lanes[G.rng.int(0, 2)] = 'cart';   // re-ease after a rest
            G.firstOfGroup = false;
            const z = G.nextRowZ;
            if (G.roofEnd >= z - 2 && G.roofLane !== null) {
                // Beside a truck convoy: its lane stays clear on the ground and at most one other lane is blocked.
                lanes[G.roofLane + 1] = null;
                const others = [0, 1, 2].filter(i => i !== G.roofLane + 1);
                if (others.every(i => lanes[i])) lanes[others[1]] = null;
            }
            for (let i = 0; i < 3; i++) {
                const k = lanes[i];
                if (!k) continue;
                if (k === 'shifter') {
                    const from = [i - 1, i + 1].filter(j => j >= 0 && j <= 2);
                    addObstacle(k, i - 1, z, { from: G.rng.one(from) - 1 });
                } else addObstacle(k, i - 1, z);
            }
            const vertical = lanes.every(k => k);

            // Risk over safety: gold snacks right in front of blockers (grab, then dodge late)
            // or at the top of a scooter jump; ordinary snacks in open lanes are rarer.
            // Only bait a blocker whose neighbouring lane is open in the same row: a late
            // dodge must always have somewhere to go.
            const onRoad = i => !(G.roofEnd >= z - 2 && i === G.roofLane + 1);
            const blocks = [0, 1, 2].filter(i => isBlock(lanes[i]) && lanes[i] !== 'shifter'
                && [i - 1, i + 1].some(j => j >= 0 && j <= 2 && !lanes[j] && onRoad(j)));
            const lows = [0, 1, 2].filter(i => lanes[i] === 'scooter');
            const openLanes = [0, 1, 2].filter(i => !lanes[i] && onRoad(i));
            const roll = G.rng.float();
            if (ph.calm) {
                if (openLanes.length) addSnackLine(G.rng.one(openLanes) - 1, z - v * 0.6, 4, 2.6);
            } else if (blocks.length && roll < 0.4) {
                addSnackLine(G.rng.one(blocks) - 1, z - v * 0.17, 1, 1, null, true);
            } else if (lows.length && roll < 0.65) {
                addSnackLine(G.rng.one(lows) - 1, z - 1.2, 3, 1.4, (i) => [1.6, 2.2, 1.6][i], true);
            } else if (openLanes.length && roll < 0.8) {
                addSnackLine(G.rng.one(openLanes) - 1, z - v * 0.5, 2, 2.6);
            }

            G.rowsLeft--;
            let gap = lerp(CONFIG.gapStart, CONFIG.gapEnd, d) + G.rng.float() * CONFIG.gapJitter;
            if (ph.calm) gap *= 1.7;
            if (vertical) gap = Math.max(gap, CONFIG.vertGapMin);
            if (lanes.includes('rider')) gap = Math.max(gap, 0.75);
            G.nextRowZ += Math.max(...lanes.map(k => (k ? KINDS[k].len : 0))) + gap * v;
        }
        // Discard spent items in place. Riders and roof groups need not be
        // ordered by distance, so trimming just the front is insufficient.
        const behind = G.dist - CONFIG.camBack;
        let n = 0;
        for (const o of G.obstacles) if (o.z + o.len > behind) G.obstacles[n++] = o;
        G.obstacles.length = n;
        n = 0;
        for (const s of G.snacks) if (s.z > behind && !s.got) G.snacks[n++] = s;
        G.snacks.length = n;
    }

    // =================================================================
    // Input
    // =================================================================

    function grounded() { return G.vy <= 0 && G.y <= groundAt(G.px) + 0.02; }

    // A dodge started in the last instant before impact: remember it, and if the
    // obstacle then passes without a hit it counts as a late dodge (heat).
    function markLate(kind, lane) {
        if (Math.abs(G.px - lane) > 0.3) return;
        for (const o of G.obstacles) {
            if (o.hit || o.passed || o.late || o.kind === 'roof') continue;
            if (CONFIG.lateDareOnly && !o.dare) continue;
            if (Math.abs(lanePos(o) - lane) > 0.5) continue;
            const closing = G.speed + (o.kind === 'rider' ? (o.approach?.speed ?? CONFIG.riderSpeed) : 0);
            const tt = (o.z - G.dist - CONFIG.bodyHalfLen) / closing;
            if (tt < -0.03 || tt > CONFIG.lateWindow) continue;
            const need = obstacleShape(o).need;
            if (kind === 'lane' || kind === need) o.late = true;
        }
    }

    function act(action) {
        if (!shell || shell.state !== 'playing' || G.caught) return;
        window.NightTape?.act(action);
        AC.audio.unlock();
        if (action === 'left' || action === 'right') {
            const next = clamp(G.lane + (action === 'left' ? -1 : 1), -1, 1);
            if (next !== G.lane) { markLate('lane', G.lane); G.fromLane = G.lane; G.lane = next; sfx('swish'); }
            return;
        }
        if (action === 'up') {
            if (!grounded()) {
                if (has('air') && !G.doubleUsed && G.vy > -CONFIG.fastFallV) {
                    G.doubleUsed = true;
                    G.buffered = null;
                    startJump();
                } else bufferAction('up');
                return;
            }
            G.slideT = -1;
            G.buffered = null;
            markLate('jump', G.lane);
            startJump();
        } else if (action === 'down') {
            if (!grounded()) {
                G.vy = Math.min(G.vy, -CONFIG.fastFallV);   // fast-fall, then slide on landing
                bufferAction('down');
                return;
            }
            // A slide is finished before the next one, as a jump is.
            if (view3d && G.slideT >= 0) { bufferAction('down'); return; }
            markLate('slide', G.lane);
            startSlide();
        }
    }

    function bufferAction(a) { G.buffered = { action: a, until: G.t + CONFIG.bufferSec }; }
    function startJump() { G.vy = JUMP_V; G.y += 0.01; sfx('jump'); }
    const INTRO_CHASE = 2.6;   // seconds the owner is shown chasing at the start of a 3D run
    function startSlide() { G.slideT = 0; sfx('slide'); }

    // One swipe = one action: a gesture fires once, as soon as it has moved far enough,
    // and the next action needs a new touch.
    // Passive listeners. The stage CSS (touch-action) owns scroll suppression.
    // Listener type has no effect on the iPhone touch-down hitch, which ui/video-out.js avoids; see
    // docs/night-market/engineering/iphone.md.
    const study = view3d ? window.NightStudy : null;
    const recordInput = viewParams?.get('input') === 'record';
    // One entry per finger, so a resting or tapping second finger never drops the first.
    const swipes = new Map();
    function onPointerDown(e) {
        const probe = view3d && window.NightFrameLog?.press;
        const entered = probe && performance.now();
        // A card is taken when the finger lifts, so a finger that comes down after that is a new one.
        if (e.target.closest('button, a, .overlay') && !(picked && e.target.closest('.overlay'))) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (e.isPrimary) swipes.clear();   // iOS can lose an 'up'; a new first finger starts clean
        swipes.set(e.pointerId, { x: e.clientX, y: e.clientY, fired: false });
        if (probe) {
            const end = performance.now();
            probe(e.timeStamp, entered, end);
            study?.down(true, e.timeStamp, entered, end);
        }
        else if (view3d) window.NightFrameLog?.gesture?.('down');
    }
    function onPointerMove(e) {
        const swipe = swipes.get(e.pointerId);
        if (!swipe || swipe.fired) return;
        study?.move(e.timeStamp);
        const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
        const th = Math.max(14, Math.min(window.innerWidth, window.innerHeight) * CONFIG.swipeFrac);
        if (Math.abs(dx) < th && Math.abs(dy) < th) return;
        const start = study && performance.now();
        if (view3d) window.NightFrameLog?.gesture?.('swipe');
        const action = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
        if (picked) early.push(action); else act(action);
        swipe.fired = true;
        study?.swipe(start);
    }
    function onPointerUp(e) {
        if (!swipes.delete(e.pointerId)) return;
        if (view3d) window.NightFrameLog?.gesture?.('up');
        study?.up(e.type === 'pointercancel');
    }

    // Skill stop: arrows move along the cards, Enter or Space takes the marked one, 1 to 3 take one
    // at once. Nothing is marked at first, so a key still held from the run picks nothing.
    function chooseByKey(e, move) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const cards = [...document.querySelectorAll('#choices .choice')], n = cards.length;
        const at = cards.indexOf(document.activeElement);
        const digit = /^Digit[1-9]$/.test(e.code) ? cards[e.code[5] - 1] : null;
        const take = ['Enter', 'NumpadEnter', 'Space'].includes(e.code);
        if (!digit && !take && !move) return;
        e.preventDefault();
        const card = digit || (take && cards[at]);
        if (card) pick(card, G.choices[cards.indexOf(card)]);
        else {
            const back = move === 'up' || move === 'left';
            cards[at < 0 ? (back ? n - 1 : 0) : (at + (back ? n - 1 : 1)) % n]?.focus();
        }
    }

    function onKey(e) {
        if (e.repeat) return;
        const map = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
            ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
        const pad = view3d && { Numpad8: 'up', Numpad5: 'down', Numpad4: 'left', Numpad6: 'right' };
        const a = map[e.code] || pad?.[e.code];
        if (G.choices && shell?.state === 'paused') { chooseByKey(e, a); return; }
        if (!a) return;
        if (shell && shell.state === 'playing') { e.preventDefault(); act(a); }
    }

    // =================================================================
    // Sound (synthesised)
    // =================================================================

    function sfx(name, arg) {
        const A = AC.audio;
        if (A.isMuted()) return;
        study?.mark('audio');
        switch (name) {
            case 'swish': A.noise(0.08, { volume: 0.05, filter: { type: 'bandpass', freq: 1800, to: 900 } }); break;
            case 'jump': A.tone(330, 0.14, { type: 'triangle', volume: 0.1, slideTo: 660 }); break;
            case 'slide': A.noise(0.18, { volume: 0.06, filter: { type: 'lowpass', freq: 900, to: 300 } }); break;
            case 'snack': A.tone(660 * Math.pow(2, Math.min(arg || 0, 18) / 12), 0.07, { type: 'square', volume: 0.07 }); break;
            case 'near': A.tone(1320, 0.05, { type: 'triangle', volume: 0.08 }); break;
            case 'knock': A.noise(0.12, { volume: 0.1, filter: { type: 'lowpass', freq: 2500, to: 600 } }); break;
            case 'stumble': A.tone(180, 0.16, { type: 'sawtooth', volume: 0.12, slideTo: 90 });
                A.noise(0.15, { volume: 0.1, filter: { type: 'lowpass', freq: 1500, to: 200 } }); break;
            case 'shout': [520, 440].forEach((f, i) => setTimeout(() => A.tone(f, 0.09, { type: 'square', volume: 0.07 }), i * 90)); break;
            case 'dash': [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => A.tone(f, 0.08, { type: 'square', volume: 0.08 }), i * 50)); break;
            case 'caught': A.noise(0.35, { volume: 0.16, filter: { type: 'lowpass', freq: 1200, to: 120 } });
                A.tone(200, 0.3, { type: 'sawtooth', volume: 0.1, slideTo: 50 }); break;
        }
    }

    // =================================================================
    // Update
    // =================================================================

    function update(dt) {
        tick++;
        window.NightTape?.step();
        G.shake = Math.max(0, G.shake - dt * 30);
        G.flash = Math.max(0, G.flash - dt * 2);
        if (G.caught > 0) {
            G.caught -= dt;
            if (G.caught <= 0) finish(false);
            return;
        }
        G.t += dt;
        // Opening only: the cat is already in mid-air and leaps higher than a normal jump
        // (peak about 3.7 m instead of 2.2 m) for a sense of escape. Any higher and the head leaves the picture.
        if (G.startLeap) { G.startLeap = false; G.y = 1; G.vy = JUMP_V * 1.11; sfx('jump'); popup(t('nmShout'), '#ff9a7a', true); }
        if (G.introChase > 0) G.introChase = Math.max(0, G.introChase - dt);
        let v = speedAt(G.t);
        if (G.dash > 0) v *= CONFIG.dashMul;
        else if (G.slowT > 0) v *= CONFIG.stumbleSlowMul;
        G.speed = v;
        G.dist += v * dt;
        updateStreet(dt);
        G.points += v * dt * G.heat;
        if (G.t - G.lastHeatT > CONFIG.heatHoldSec) G.heat = Math.max(1, G.heat - CONFIG.heatCool * dt);
        G.runPhase += dt * (6 + v * 0.32);
        G.slowT = Math.max(0, G.slowT - dt);
        G.graceT = Math.max(0, G.graceT - dt);
        if (!G.graceT) G.dashExit = false;
        G.chase = Math.max(0, G.chase - dt);
        if (G.dash > 0) {
            G.dash -= dt;
            if (G.dash <= 0) endDash();
        }

        // Lateral move toward the target lane.
        const beforeX = G.px, step = dt / CONFIG.laneChangeSec;
        if (CONFIG.laneEase && G.px !== G.lane) {
            // Preserve the immediate response and the midpoint. A quadratic
            // tail decelerates over the last fraction of a lane. Integrate
            // remaining travel time so frame rate and reversals need no state.
            const edge = CONFIG.laneEase, d = Math.abs(G.lane - G.px);
            const left = (d > edge ? d + edge : 2 * Math.sqrt(d * edge)) - step;
            const remain = left > 2 * edge ? left - edge : Math.max(0, left) ** 2 / (4 * edge);
            G.px = G.lane + Math.sign(G.px - G.lane) * remain;
        } else if (G.px < G.lane) G.px = Math.min(G.lane, G.px + step);
        else if (G.px > G.lane) G.px = Math.max(G.lane, G.px - step);

        if(checkRampSides)enterRamp(beforeX,dt);

        // Filter actual lateral speed for the 3D pose only. Reversals act
        // immediately, but the body takes a moment to lean the other way.
        if (options.glide && step > 0) {
            const velocity = (G.px - beforeX) / step;
            G.bank += (velocity - G.bank) * (1 - Math.exp(-dt / .055));
        }

        // Oncoming scooters ride toward you.
        for (const o of G.obstacles) {
            // hold (fun=patterns): how far off they wait, so as not to come through what stands behind them.
            if (o.kind === 'rider' && !o.hit) o.z = o.zMeet + Math.min(o.hold ?? Infinity, (o.approach?.speed ?? CONFIG.riderSpeed) * (o.zMeet - G.dist) / Math.max(1, speedAt(G.t)));
            if (o.supply) {
                // Long runs can change speed with tea or a stumble. Keep the truck tail
                // on its planned meeting point, like other oncoming traffic.
                o.z = o.tailMeet == null ? o.origin - G.t * o.velocity :
                    o.tailMeet - o.len + o.velocity * (o.tailMeet - G.dist) / speedAt(G.t);
            }
            if (o.hit) o.knockT = (o.knockT || 0) + dt;
        }

        // Vertical movement follows gravity above a ramp or roof.
        const ground = groundAt(G.px);
        // Follow part of a jump so the cat never covers the vanishing point.
        // Keep tracking the launch surface while airborne across a seam.
        if (options.market && G.y <= ground + 0.02) G.launchY = ground;
        const baseY = options.market ? Math.max(ground, Math.min(G.y, G.launchY)) : ground;
        const stair = view3d && G.vy <= 0 && G.y <= ground + 0.02 ? stairs(G.px, ground) : null;
        G.onStairs = clamp(G.onStairs + (stair === null ? -9 : 9) * dt, 0, 1);
        G.stairs = stair !== null ? stair * Math.min(1, G.onStairs * 2) : G.stairs * Math.max(0, 1 - 16 * dt);
        const targetLift = baseY + Math.max(0, G.y - baseY) * CONFIG.camFollow + G.stairs;
        G.camLift += (targetLift - G.camLift) * Math.min(1, dt * 10);
        if (G.vy > 0 || G.y > ground + 0.001) {
            G.vy -= GRAVITY * dt;
            // Match the preview parabola by using the mean vertical velocity.
            G.y += (G.vy + (options.motion ? GRAVITY * dt * .5 : 0)) * dt;
            if (G.y <= ground) {
                G.y = ground; G.vy = 0;
                if (ground > 0 && course?.lab?.short) course.lab.landed(G);
                if (G.buffered && G.t <= G.buffered.until) {
                    const a = G.buffered.action; G.buffered = null;
                    if (a === 'up') { markLate('jump', G.lane); startJump(); } else { markLate('slide', G.lane); startSlide(); }
                } else G.buffered = null;
            }
        } else { G.y = ground; G.vy = 0; }
        if (grounded()) G.doubleUsed = false;
        if (G.slideT >= 0) {
            G.slideT += dt;
            if (G.slideT >= CONFIG.slideSec) {
                G.slideT = -1;
                if (view3d && grounded() && G.buffered) {
                    const again = G.buffered.action === 'down' && G.t <= G.buffered.until;
                    G.buffered = null;
                    if (again) { markLate('slide', G.lane); startSlide(); }
                }
            }
        }

        fillCourse();
        if (!G.caught) collide(beforeX);
        if (course?.lab?.short && !G.caught && G.t >= G.nightFinish) return finish(true);
        if (!G.caught && G.gate !== null && G.dist >= G.gate) checkpoint();
        updateHud();
        for (const p of G.popups) p.t += dt;
        if (G.popups.length) G.popups = G.popups.filter(p => p.t < p.life);
    }

    function popup(text, color, big) {
        const numeric = text.startsWith('+');
        if (!big && !numeric && G.popups.some(p => p.big)) return;
        G.popups = G.popups.filter(p => p.numeric !== numeric);
        G.popups.push({ text, color: color || '#ffe9a8', t: 0, life: big ? 1.0 : 0.55, big, numeric });
    }

    function addHeat(n) {
        G.heat = Math.min(CONFIG.heatMax, G.heat + n);
        G.maxHeat = Math.max(G.maxHeat, G.heat);
        G.lastHeatT = G.t;
    }

    function blockHit() {
        G.shield = false;
        G.graceT = CONFIG.stumbleGraceSec;
        popup(t('nmBlocked'), '#85ffef', true);
    }

    // Whether standing in this lane meets something solid while the stumble protection lasts.
    function walled(lane) {
        return G.obstacles.some(o => !o.hit && !o.passed && (isBlock(o.kind) || o.kind === 'roof') &&
            Math.abs(lanePos(o) - lane) < 0.5 && o.z + o.len > G.dist - CONFIG.bodyHalfLen &&
            o.z < G.dist + G.speed * CONFIG.stumbleGraceSec);
    }

    function collide(beforeX) {
        const feet = G.y;
        const head = feet + (G.slideT >= 0 ? CONFIG.slideH : CONFIG.standH);
        const half = CONFIG.bodyHalfW / CONFIG.laneX;   // body half-width in lane units
        const safe = G.dash > 0 || G.graceT > 0;
        for (const o of G.obstacles) {
            const k = obstacleShape(o);
            const rel = o.z - G.dist;
            if (!o.passed && rel + o.len < -CONFIG.bodyHalfLen) {
                o.passed = true;
                if (o.late && !o.hit && !safe) {
                    addHeat(CONFIG.lateHeat);
                    G.lateDodges++;
                    progress(0);
                    if (has('guard')) G.shield = true;
                    popup(AC.i18n.t('nmLate', G.heat.toFixed(1)), '#7be3ff');
                    sfx('near');
                }
            }
            if (o.hit || o.passed) continue;
            // Things you jump over get a shorter hitbox, so a slightly early or late jump still clears.
            const trim = k.need === 'jump' ? 0.3 : (k.trim ?? 0);
            if (rel + trim > CONFIG.bodyHalfLen || rel + o.len - trim < -CONFIG.bodyHalfLen) continue;
            const ow = (k.w / 2) / CONFIG.laneX;
            if (Math.abs(G.px - lanePos(o)) >= half + ow) continue;
            const base = o.base || 0;
            if (base && feet < base - 0.3) continue;   // a sign up on a roof is above you on the ground
            if (o.kind === 'roof') {
                if (feet >= roofLip()) continue;   // on top (or landing on it)
                // Crossing the side of the body and meeting its front face
                // are different impacts, even on a queued two-lane swipe.
                if (view3d && Math.abs(beforeX - o.lane) >= half + ow) {
                    bounceOffRoof(o, beforeX);
                    return;
                }
            } else if (k.h != null && feet >= base + (k.need === 'around' ? overStreetJump(k.h) : k.h) || k.bottom != null && head <= k.bottom + base) {
                if (o.festival && !o.cleared && !safe) { o.cleared = true; progress(2); }
                continue;
            }
            // A long wall is one decision. Don't catch the cat halfway through
            // the same row when protection expires. A new head is always live.
            const tail = o.row && G.exitWall?.lane === o.lane && o.z <= G.exitWall.end + 0.5;
            if (safe || tail) {
                if ((G.dashExit || tail) && (o.kind === 'cart' || o.kind === 'queue')) {
                    G.exitWall = { lane: o.lane, end: o.z + o.len };
                }
                if (o.kind === 'roof') { G.y = CONFIG.roofH; G.vy = 0; }
                else { o.hit = true; o.knockDir = G.px >= lanePos(o) ? -1 : 1; sfx('knock'); G.shake = 5; }
                continue;
            }
            if (G.shield) {
                blockHit();
                if (o.kind !== 'roof') o.hit = true;
                else G.y = CONFIG.roofH;
                return;
            }
            if (view3d && o.kind === 'roof') { caught('roof'); return; }
            const lp = lanePos(o);
            const movingIn = Math.abs(G.px - G.lane) > 0.05 && Math.abs(lp - G.lane) < 0.5 && Math.abs(G.px - lp) > 0.25;
            // Already alongside it (its front is behind yours) while changing lanes: a side clip.
            const alongside = Math.abs(G.px - G.lane) > 0.05 && rel < -0.2;
            if (movingIn || alongside) {
                // Clipped the side while changing lanes: bounce back to the side the body
                // is still on. After two quick swipes fromLane is already the lane being hit.
                // If that side runs into a wall before the protection ends, fromLane may not.
                const side = clamp(Math.round(lp) + Math.sign(G.px - lp), -1, 1);
                G.lane = !view3d || (walled(side) && !walled(G.fromLane)) ? G.fromLane : side;
                stumble(null);
                return;
            }
            if (CONFIG.headOn && Math.abs(G.px - lp) > 0.6 * (half + ow)) {
                // Almost out of its lane already: only its corner.
                if (!isBlock(o.kind)) { stumble(o); return; }
                stumble(null);
                return;
            }
            // Head-on into something solid ends the run; small things only trip you.
            if (isBlock(o.kind)) { o.hit = true; caught(o.kind === 'shifter' ? 'cart' : o.kind); return; }
            if (o.kind === 'roof') {
                // Original 2D recovery after a missed gap.
                stumble(null);
                G.y = CONFIG.roofH; G.vy = 2;
                return;
            }
            if (CONFIG.headOn && !(k.h != null && feet >= k.h - 0.3)) { o.hit = true; caught(o.kind); return; }
            stumble(o);
            return;
        }
        for (const s of G.snacks) {
            if (s.got) continue;
            const rel = s.z - G.dist;
            const scoop = has('scoop') && G.slideT >= 0 && s.y <= 0.9;
            const magnet = s.pull || (G.dash > 0 || scoop) && s.kind !== 'boba' && rel < (G.dash > 0 ? 7 : 2) && rel > -0.5 && Math.abs(G.px - s.lane) < CONFIG.magnetLanes;
            if (view3d && magnet && rel > 0.4) {   // on its way: eaten when it reaches the cat, not from afar
                s.pull ||= rel;
                continue;
            }
            if (!magnet) {
                // Allow small timing slips only while crossing the centre
                // of a diagonal. Staying in either lane cannot take that point.
                const crossing = s.crossing && Math.abs(G.px - s.lane) < .16;
                if (Math.abs(rel) > (crossing ? s.crossing : 0.6)) continue;
                if (Math.abs(G.px - s.lane) > 0.45) continue;
                if (s.y < feet - 0.3 || s.y > head + 0.3) continue;
            }
            s.got = true;
            if (s.kind === 'boba') { startDash(); continue; }
            G.snacksEaten++;
            if (s.gold) {
                G.vouchers += goldValue();
                if (has('rush') && !G.dash && ++G.charge >= 5) { G.charge = 0; startDash(2); }
            }
            if (s.roof && !magnet && (s.gold || options.rare) && groundAt(G.px) >= CONFIG.roofH) progress(1);
            G.combo = G.t - G.lastSnackT <= CONFIG.comboWindow ? G.combo + 1 : 0;
            G.lastSnackT = G.t;
            const pts = s.gold ? CONFIG.goldPoints : CONFIG.snackPoints;
            G.points += pts * G.heat;
            if (G.combo > 0 && (G.combo + 1) % 5 === 0) {
                addHeat(CONFIG.comboHeat);
                popup(AC.i18n.t('nmCombo', G.combo + 1, G.heat.toFixed(1)), '#ffd36b');
            } else popup('+' + Math.round(pts * G.heat), s.gold ? '#ffd36b' : '#ffe9a8');
            sfx('snack', G.combo);
        }
    }

    function stumble(o) {
        if (G.graceT > 0) return;
        if (o) { o.hit = true; o.knockDir = G.px >= lanePos(o) ? -1 : 1; }
        G.stumbles++;
        if (G.chase > 0) { caught('caught'); return; }
        G.chase = CONFIG.chaseSec;
        G.slowT = CONFIG.stumbleSlowSec;
        G.graceT = CONFIG.stumbleGraceSec;
        G.heat = 1;
        G.shake = 10;
        G.flash = 0.5;
        G.slideT = -1;
        sfx('stumble');
        setTimeout(() => sfx('shout'), 220);
        popup(AC.i18n.t('nmChased'), '#ff8a6a', true);
        if (navigator.vibrate) try { navigator.vibrate(40); } catch (e) { /* ignore */ }
    }

    function caught(reason) {
        G.caught = CONFIG.crashSec;
        G.deathReason = reason;
        G.shake = 18;
        G.flash = 1;
        sfx('caught');
        popup(AC.i18n.t(reason === 'caught' ? 'nmCaught' : 'nmCrash'), '#ff6a5a', true);
        if (navigator.vibrate) try { navigator.vibrate(80); } catch (e) { /* ignore */ }
    }

    function startDash(duration = CONFIG.dashSec) {
        G.dash = G.dashDuration = duration;
        G.dashExit = false;
        G.chase = 0;
        sfx('dash');
        popup(duration === CONFIG.dashSec ? t('nmDash') : t('nmSkill', 'rush'), '#ffd36b', true);
    }
    function endDash() {
        G.dash = 0;
        G.graceT = CONFIG.dashGraceSec;
        // Leave the road visible. collide() knocks obstacles away only on contact.
        G.dashExit = true;
    }

    function setText(node, value) {
        if (node.textContent !== value) node.textContent = value;
    }
    function updateHud(force = false) {
        if (!force && tick % 6) return;
        if (course?.lab?.short && G.trial) {
            const count = G.trial.total ? '小吃 ' + G.snacksEaten + '/' + G.trial.total + ' · ' : '';
            setText(dom.route, count + '失誤 ' + G.stumbles);
            return;
        }
        setText(dom.score, AC.format.score(score()));
        setText(dom.snacks, '×' + G.heat.toFixed(1));
        dom.snacks.style.color = G.heat >= 3 ? '#ff8a3d' : G.heat >= 2 ? '#ffd36b' : '';
        const zone = district();
        setText(dom.route, t('nmZone', zone) + ' · ' + t('nmTask', zone) + ' ' + G.progress + '/' + goals[zone]);
        setText(dom.vouchers, t('nmVoucher', G.vouchers));
        setText(dom.build, G.build.map(key => t('nmSkill', key) +
            (key === 'rush' ? ' ' + G.charge + '/5' : key === 'guard' && G.shield ? ' ✓' : '')).join(' · '));
    }

    // =================================================================
    // Render
    // =================================================================

    // The old 2D page paints its own street and characters (scene-2d.js, loaded there only).
    const flat2d = view3d ? null : window.createMarketScene({ G, CONFIG, KINDS, ctx, W, H, hash: marketHash, lanePos, groundAt });
    let painted = -1;
    let tick = 0;
    const mobile = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    function paintFrame(alpha) {
        // Keep input, jump arcs and collisions at 60 Hz, even on a 30 fps display budget.
        if (shell.state === 'playing' && painted >= 0 && tick - painted < (mobile && !view3d ? 2 : 1)) {
            if (view3d) window.NightFrameLog?.skip(alpha);
            return;
        }
        render();
    }
    let overlayDrawn = true;
    function render() {
        painted = tick;
        const zone = district();
        const idle = shell.state === 'idle';
        const over = shell.state === 'over';
        if (view3d) {
            // This top 2D layer is often empty. Clearing it anyway makes the browser
            // re-composite a full-screen layer every frame, so only touch it when needed.
            // Usually the 3D canvas draws the speed lines itself (render/one-layer.js). ?flat=0 keeps them here.
            const streaks = !window.NightMarketView?.oneLayer;
            const busy = G.flash > 0 || (!idle && !over && hud.busy(streaks));
            if (busy || overlayDrawn) ctx.clearRect(0, 0, W, overlayH);
            overlayDrawn = busy;
            if (window.NightMarketView) window.NightMarketView.draw(shell.state);
            if (busy && !idle && !over) {
                if (streaks) hud.lines();
                hud.popups();
                hud.meters();
            }
            hud.flash();
            window.NightFrameLog?.end();
            return;
        }
        flat2d.draw(zone, idle, over, () => { hud.popups(); hud.lines(); });
        if (!idle && !over) hud.meters();
        hud.flash();
    }

    function updateStreet(dt) {
        flat2d?.extendStreet();
        const { rests } = G.street;
        while (rests.length && rests[0][1] < G.dist) rests.shift();
        const quiet = (rests.length && rests[0][0] <= G.dist) || (!course && phaseAt(G.t).calm);
        G.street.detail = clamp(G.street.detail + (quiet ? 1 : -1) * dt * 2.5, 0, 1);
    }

    // =================================================================
    // Overlay + lifecycle
    // =================================================================

    const heldSkills = () => G.build.map(key => '<strong>' + t('nmSkill', key) + '</strong> · ' + t('nmEffect', key)).join('<br>');
    function overlayContent(state, result) {
        const overlay = document.getElementById('overlay');
        overlay.dataset.view = G.choices ? 'choice' : state;
        if (state === 'paused' && G.choices) {
            showChoices();
            const swap = G.build.length === 2 ? t('nmSwap', G.build[0]) : t('nmPick', G.build.length);
            const held = G.build.length ? '<span class="held">' + t('nmHeld') + '<br>' + heldSkills() + '</span><br>' : '<br>';
            return { badge: null, title: t('nmNext') + ' · ' + t('nmZone', district()),
                message: routeHint() + held + swap,
                hint: G.choices.includes('exit') ? t('nmContinue', goldValue()) : '' };
        }
        if (state === 'paused') {
            return { message: routeHint() + (G.build.length ? '<br>' + heldSkills() : '') };
        }
        if (state === 'idle') {
            return { badge: 'fast-forward', title: AC.i18n.t('nmReady'), message: AC.i18n.t('nmIntro'),
                button: AC.i18n.t('play'), hint: AC.i18n.t('nmStartHintHtml') };
        }
        if (state === 'over') {
            if (course?.lab?.short) return course.lab.result(G,result.win);
            const m = (result && result.meta) || {};
            const title = AC.i18n.t({ home: 'nmEscaped', caught: 'nmWhyCaught', cart: 'nmWhyCart', queue: 'nmWhyQueue', roof: 'nmWhyTruck',
                rider: 'nmWhyRider', scooter: 'nmWhyScooter', sign: 'nmWhySign', bar: 'nmWhyBar' }[m.reason] || 'gameOver');
            let msg = AC.i18n.t('nmOverMsgHtml', AC.format.score(result ? result.score : 0), AC.format.score(m.m || 0),
                m.snacks || 0, m.lates || 0, (m.heat || 1).toFixed(1));
            msg += '<br>' + t('nmBank', m.bonus, m.vouchers);
            if (result && result.isNewBest) msg += ` <strong>${AC.i18n.t('newBest')}</strong>`;
            return { badge: result.win ? 'trophy' : 'skull', title, message: msg, button: AC.i18n.t('nmAgain'), hint: AC.i18n.t('nmOverHintHtml') };
        }
        return {};
    }

    // The 3D view loads after this script and is withdrawn while the GPU context is lost.
    // Without it a run would go on unseen, so every way to start or continue asks first.
    const drawable = () => !view3d || !!window.NightMarketView;

    function resetRun() {
        painted = -1;
        const seed = window.NightRoutes?.() ?? routeSeed ?? seedCounter++;   // the blind test draws its own roads
        if (recordInput) G.routeSeed = seed;
        G.rng = makeRand(seed);
        course?.reset(seed);
        const initialSpeed = speedAt(0);
        Object.assign(G, {
            street: { rng: makeRand(seed ^ 0x5f173), rows: [], next: 24, detail: 1,
                rests: [[0, CONFIG.warmupSec * initialSpeed]] },
            zone: 0, zoneStart: 0, gate: null, progress: 0, build: [], choices: null,
            vouchers: 0, shield: false, doubleUsed: false, charge: 0, dashDuration: CONFIG.dashSec,
            t: 0, dist: 0, speed: initialSpeed,
            lane: 0, px: 0, fromLane: 0, y: 0, vy: 0, slideT: -1, buffered: null,
            obstacles: [], snacks: [], popups: [],
            nextRowZ: CONFIG.warmupSec * initialSpeed,
            rowsLeft: G.rng.int(CONFIG.groupMin, CONFIG.groupMax), firstOfGroup: true,
            roofLane: null, roofEnd: -1, launchY: 0,
            nextDashT: G.rng.int(CONFIG.dashEvery[0] - 10, CONFIG.dashEvery[1] - 10),
            snacksEaten: 0, points: 0, combo: 0, lastSnackT: -9,
            heat: 1, maxHeat: 1, lastHeatT: 0, lateDodges: 0, deathReason: null, camLift: 0, stairs: 0, onStairs: 0, bank: 0,
            chase: 0, slowT: 0, graceT: 0, stumbles: 0, dash: 0, dashExit: false, exitWall: null,
            caught: 0, shake: 0, flash: 0, runPhase: 0, introChase: 0, startLeap: false,
        });
        if(course?.lab?.short){
            course.lab.start(G,seed,speedAt);
            updateHud(true);
            return;
        }
        // 3D: every run opens on the escape. The cat leaps and the stall owner chases close
        // behind for a moment, then falls back. Visual only: no chase rules or penalty.
        if (view3d) { G.introChase = INTRO_CHASE; G.startLeap = true; }
        flat2d?.extendStreet();
        // A welcome line of snacks during the warm-up.
        addSnackLine(0, ...(course?.style.firstSnacks ?? [12, 6]), 3);
        fillCourse();
        window.NightTape?.start(seed);
        updateHud(true);
    }

    function init() {
        fitCanvas();
        const resize = () => { fitCanvas(); render(); };
        if (view3d && window.ResizeObserver) {
            const observer = new ResizeObserver(resize);
            observer.observe(canvas);
            observer.observe(document.querySelector('.control-row'));
        } else window.addEventListener('resize', resize);

        shell = AC.shell.create({
            gameId: GAME_ID,
            analytics: true,
            // Which best score a run counts for. 'default' held the 2D game's, another road and other rules.
            mode: () => globalThis.NightPlayer ? 'run' : options.scoreMode ?? 'default',
            step: 1 / 60,
            stepLead: ['grace', 'steady'].includes(viewParams?.get('cadence')) ? 0.001 : 0,
            steadyStep: viewParams?.get('cadence') === 'steady',
            // A swipe on the running pad must not hit the document-wide
            // double-tap shim or dispatch a synthetic click at its endpoint.
            touchGuardRoots: view3d ? document.querySelectorAll('.game-topbar, .control-row, #overlay, #frame-log') : undefined,
            preventKeys: ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'],
            update,
            render: paintFrame,
            reset: resetRun,
            onPause: restAudio,
            onGameOver: () => { render(); restAudio(); },
            // Only a diagnostic 3D page supplies lifecycle hooks for timing.
            ...window.NightFrameLog?.hooks,
            overlayContent,
            // At a skill stop only choose() goes on, not a swipe or a key meant for an ordinary pause.
            canRun: () => drawable() && !(G.choices && shell.state === 'paused'),
            canPause: () => !G.choices || shell.state === 'playing',
            canRestart: () => !G.choices,
            // Practice repeats one encounter and a trial changes the road: never a score.
            canRecord: () => globalThis.NightPlayer ? NightPlayer.records : !options.practice && !course?.lab,
        });

        AC.i18n.subscribe(() => updateHud(true));
        dom.pad.addEventListener('pointerdown', onPointerDown, { passive: true });
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);
        window.addEventListener('keydown', onKey);

        for (const sheet of document.querySelectorAll('img[id^="stalls-"]')) {
            sheet.addEventListener('load', () => { if (!shell.isPlaying()) render(); });
        }
        resetRun();
        render();
    }

    // Let the last sound finish, then stop the audio engine until the next tap or effect.
    function restAudio() { setTimeout(() => { if (shell.state !== 'playing') AC.audio.rest?.(); }, 1500); }

    // The running game, for everything outside it. render/ and ui/ read the world here and never
    // change it; they call only shell and render(). Course code gets what it needs through chunk().
    // The automated checks also drive act() and update(). The name is older than its readers.
    window.NightMarketDebug = { G, CONFIG, KINDS, foodKinds: [...SNACKS, 'boba'], obstacleShape, act, update, render, resetRun, lanePos, groundAt, get shell() { return shell; } };

    AC.whenParsed(init);
})();
