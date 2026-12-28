/*
 * The year recap's story: one member's numbers in, slides of text out. Pure (no DOM,
 * Firebase or clock), so every member's version can be checked and previewed.
 * It never mentions how many members there are, other members, or how the site is made.
 */
(function (root, factory) {
    var node = typeof module === 'object' && module.exports;
    var api = factory(node ? require('../../site-stats-model.js') : root.GameBoxStatsModel, node ? require('../../recap.js') : root.GameBoxRecap);
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.GameBoxRecapStory = api;
})(typeof self !== 'undefined' ? self : this, function (model, recap) {
    'use strict';
    var YEAR = recap.YEAR, EDITION = recap.EDITIONS[YEAR];       // wording for one year only lives in js/recap.js
    var OPENED = '2026-10-14';                                   // first day of the site, Taipei
    var PROFILE_IDS = { fuse: 'sumbreak', memory: 'impressions' };   // record ids that differ from the page id
    var OLD_IDS = { 'rune-clash': 'rune-stones', 'ladder-connect': 'colour-ladder' };   // before a rename: played, but scored differently
    var UNRELEASED = { 'trash-toss': 1, 'night-market': 1 };                 // still behind the "in development" notice: never recommended
    var ZH_NAMES = { 'rune-stones': '盧恩符石', 'colour-ladder': '彩球梯', 'bullet-storm': '彈幕風暴', 'trash-toss': '丟垃圾', 'night-market': '夜市逃亡', sleigh: '雪橇快遞',
        beam: '追光', 'prime-zuma': '質數祖瑪', darts: '飛鏢', impressions: '印象派', unshackle: '枷鎖' };
    // [title, line] for the game of the year.
    var TITLES = {
        zh: {
            queens: ['皇后座位協調員', '每一位都要有自己的位子，而且誰也不想挨著誰。'],
            'prime-zuma': ['質數狙擊手', '別人看到 57 覺得普通，你看到 57 會先停下來想一秒。'],
            sudoku: ['九宮格常駐居民', '1 到 9，你比自己的電話號碼還熟。'],
            darts: ['飛鏢店榮譽客人', '沒有離開座位，手臂卻莫名有點痠。'],
            beam: ['專業追光者', '光往哪裡跑，你就往哪裡跑。'],
            zip: ['一筆畫職人', '能一筆完成的事，你絕不提筆第二次。'],
            'rune-stones': ['石頭收藏家', '別人撿貝殼，你囤石頭。'],
            'bullet-storm': ['彈幕散步達人', '滿天都是子彈，你只當是下雨。'],
            'colour-ladder': ['彩球搬運工', '搬來搬去，搬了一整年。'],
            guards: ['大樓保全組長', '每個角落都有人顧，你才睡得著。'],
            hashi: ['造橋工程師', '哪裡有島，哪裡就有你蓋的橋。'],
            impressions: ['印象派記憶大師', '顏色記得很清楚，鑰匙放哪就不一定了。'],
            'night-market': ['夜市通緝犯', '小吃拿了就跑，老闆追了你一整年。'],
            nonogram: ['像素考古學家', '一格一格挖，最後挖出一張圖。'],
            patches: ['首席拼布師傅', '看到空格就想補起來，這是職業病。'],
            sleigh: ['聖誕節加班司機', '大家在拆禮物，你在送貨。'],
            sumbreak: ['湊數高手', '數字在你手上，總是剛剛好。'],
            tangle: ['解線服務中心主任', '耳機線看到你都會自己鬆開。'],
            tango: ['日月協調專員', '太陽和月亮吵架，都是你在喬。'],
            'trash-toss': ['年度清潔隊員', '地球有沒有變乾淨不知道，但你真的很認真在丟。'],
            unshackle: ['首席開鎖師傅', '沒有解不開的鎖，只有還沒轉對的角度。'],
        },
        en: {
            queens: ['Royal Seating Planner', 'Everyone gets a seat, and nobody sits next to anybody.'],
            'prime-zuma': ['Prime Number Sniper', 'Others see 57 and move on. You stop and think for a second.'],
            sudoku: ['Resident of the Nine Boxes', 'You know 1 to 9 better than your own phone number.'],
            darts: ['Honorary Pub Regular', 'You never left your chair, yet your arm is sore.'],
            beam: ['Professional Light Chaser', 'Wherever the light goes, you go.'],
            zip: ['One-Line Artisan', 'If it can be done in one stroke, you will not lift the pen twice.'],
            'rune-stones': ['Keeper of Rocks', 'Other people collect seashells. You hoard stones.'],
            'bullet-storm': ['Bullet Stroller', 'The sky is full of bullets. To you it is drizzle.'],
            'colour-ladder': ['Coloured Ball Mover', 'You moved them here, then there, all year long.'],
            guards: ['Head of Building Security', 'You only sleep once every corner is covered.'],
            hashi: ['Bridge Engineer', 'Where there is an island, there is a bridge of yours.'],
            impressions: ['Grand Master of Impressions', 'You remember colours perfectly. Your keys, less so.'],
            'night-market': ['Most Wanted at the Night Market', 'You took the snacks and ran. The stall owner is still behind you.'],
            nonogram: ['Pixel Archaeologist', 'You dig one square at a time until a picture turns up.'],
            patches: ['Chief Quilt Maker', 'You see a gap and must fill it. It is an occupational hazard.'],
            sleigh: ['Christmas Overtime Driver', 'Everyone was opening presents. You were delivering them.'],
            sumbreak: ['Master of Making It Add Up', 'In your hands the numbers always come out right.'],
            tangle: ['Director of Untangling', 'Earphone cables loosen when they see you coming.'],
            tango: ['Sun and Moon Mediator', 'When those two argue, you are the one who sorts it out.'],
            'trash-toss': ['Sanitation Worker of the Year', 'We can’t say the planet is cleaner, but you threw with conviction.'],
            unshackle: ['Head Locksmith', 'No lock is impossible. Some are just at the wrong angle.'],
        },
    };

    function gameById(id) { return model.GAMES.filter(function (g) { return g.id === id; })[0] || null; }
    function gameName(id, zh) { var g = gameById(id); return zh && ZH_NAMES[id] || (g ? g.name : id); }
    function sum(values) { return Object.keys(values || {}).reduce(function (n, k) { return n + values[k]; }, 0); }
    function hash(text) { var h = 7; for (var i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0; return h; }
    function dayNumber(day) { return Date.parse(day + 'T00:00:00Z') / 86400000; }

    // Everything the slides mention, worked out once.
    function facts(input) {
        var numbers = input.numbers || {}, stats = numbers.stats || {}, games = {}, records = {};
        Object.keys(numbers.games || {}).forEach(function (id) {
            if (OLD_IDS[id]) games[OLD_IDS[id]] = 1; else records[PROFILE_IDS[id] || id] = numbers.games[id];
        });
        // Night Market Dash: 'default' is the retired 2D game's best, which counts for nothing now.
        var market = records['night-market'], run = market && market.bests && market.bests.run;
        if (market) { if (run) records['night-market'] = { bests: { run: run } }; else delete records['night-market']; }
        var played = model.GAMES.filter(function (g) { return stats[g.key] && stats[g.key].s; })
            .map(function (g) { return { id: g.id, plays: stats[g.key].s, seconds: stats[g.key].t }; })
            .sort(function (a, b) { return b.plays - a.plays || b.seconds - a.seconds; });
        played.forEach(function (g) { games[g.id] = 1; });
        Object.keys(records).forEach(function (id) { if (gameById(id)) games[id] = 1; });
        var out = {
            name: input.name || '', top: played[0] || null, kinds: Object.keys(games).length, days: numbers.days || 0,
            plays: played.reduce(function (n, g) { return n + g.plays; }, 0),
            minutes: Math.round(model.GAMES.reduce(function (n, g) { return n + (stats[g.key] ? stats[g.key].t : 0); }, 0) / 60),
            joined: null, solves: 0, fastest: null, score: null, first: false, birthday: !!input.birthday,
        };
        if (input.joined) {
            var day = model.taipeiDay(input.joined);
            out.joined = { month: +day.slice(5, 7), day: +day.slice(8, 10), nth: dayNumber(day) - dayNumber(OPENED) + 1, year: +day.slice(0, 4) };
        }
        Object.keys(records).forEach(function (id) {
            var r = records[id];
            if (!gameById(id)) return;                            // unfinished games never show up here
            out.solves += sum(r.solves);
            Object.keys(r.fastest || {}).forEach(function (k) { if (!out.fastest || r.fastest[k] < out.fastest.ms) out.fastest = { id: id, ms: r.fastest[k] }; });
            // Sleigh Express keeps progress marks rather than scores.
            if (id !== 'sleigh') Object.keys(r.bests || {}).forEach(function (k) { if (!out.score || r.bests[k] > out.score.value) out.score = { id: id, value: r.bests[k] }; });
            if (id === 'beam') out.first = Object.keys(r.ranks || {}).some(function (k) { return r.ranks[k] === 1; });
        });
        // A game never opened, the same one every time this member looks.
        var fresh = model.GAMES.filter(function (g) { return !games[g.id] && !UNRELEASED[g.id]; });
        out.untried = fresh.length ? fresh[hash(input.uid || out.name) % fresh.length].id : null;
        return out;
    }

    function duration(minutes, zh) {
        var h = Math.floor(minutes / 60), m = minutes % 60;
        if (zh) return (h ? h + ' 小時' : '') + (h && m ? ' ' : '') + (m || !h ? m + ' 分鐘' : '');
        return (h ? h + ' hr' : '') + (h && m ? ' ' : '') + (m || !h ? m + ' min' : '');
    }
    function timeLine(minutes, zh) {
        if (minutes < 3) return zh ? '連一碗泡麵都還沒泡好，你就走了。' : 'You left before a cup of noodles would have been ready.';
        var bowls = Math.floor(minutes / 3);
        if (minutes < 180) return zh ? '夠你泡好 ' + bowls + ' 碗泡麵，而且一碗都沒有泡爛。' : 'Long enough to make ' + bowls + (bowls > 1 ? ' cups' : ' cup') + ' of noodles, one after another.';
        var films = Math.floor(minutes / 120);
        return zh ? '夠你看完 ' + films + ' 部電影，但你選擇了我們。謝謝，也有點擔心你。' : 'You could have watched ' + films + (films > 1 ? ' films' : ' film') + '. You chose us. Thank you, and are you all right?';
    }
    // What kind of player: [name, line]. The first that fits.
    function type(f, zh) {
        var top = gameName(f.top.id, zh), others = model.GAMES.length - 1, rest = f.plays - f.top.plays;
        if (!rest && f.plays >= 3 && f.kinds > 1) return zh ? ['死忠粉', f.plays + ' 局全部都是' + top + '。別的遊戲你也玩過，但心已經不在那裡了。']
            : ['Loyal to a fault', 'All ' + f.plays + ' rounds were ' + top + '. You tried other games once. Your heart had moved on.'];
        if (!rest && f.plays >= 3) return zh ? ['死忠粉', f.plays + ' 局全部都是' + top + '。其他 ' + others + ' 款遊戲都看在眼裡。']
            : ['Loyal to a fault', 'All ' + f.plays + ' rounds were ' + top + '. The other ' + others + ' games noticed.'];
        if (f.plays >= 8 && rest <= f.plays * 0.1) return zh ? ['專情型', f.plays + ' 局裡有 ' + f.top.plays + ' 局是' + top + '。剩下的 ' + rest + ' 局，建議不要讓' + top + '知道。']
            : ['Devoted, mostly', f.top.plays + ' of your ' + f.plays + ' rounds were ' + top + '. Best not to tell ' + top + ' about the other ' + rest + '.'];
        if (f.kinds >= 8) return zh ? ['試吃大隊長', '你玩過 ' + f.kinds + ' 款遊戲，像在逛大賣場的試吃攤，每一攤都停。']
            : ['Captain of Free Samples', 'You tried ' + f.kinds + ' games, like someone who stops at every sample stand in the shop.'];
        if (f.days && f.plays / f.days >= 6) return zh ? ['一次玩夠型', '只來了 ' + f.days + ' 天，卻玩了 ' + f.plays + ' 局。平常不來，一來就不走。']
            : ['All or nothing', f.days + (f.days > 1 ? ' days' : ' day') + ', ' + f.plays + ' rounds. You rarely come, and then you never leave.'];
        if (f.plays && f.minutes / f.plays >= 5) return zh ? ['慢工出細活型', '平均一局玩 ' + Math.round(f.minutes / f.plays) + ' 分鐘。急什麼呢，又沒有人在催。']
            : ['Slow and thorough', 'About ' + Math.round(f.minutes / f.plays) + ' minutes a round. What is the hurry?'];
        return zh ? ['剛剛好型', '玩得不多不少，睡得應該也不錯。我們很羨慕。'] : ['Just the right amount', 'Not too much, not too little. You probably sleep well. We envy you.'];
    }
    function recordRows(f, zh) {
        var rows = [];
        if (f.solves) rows.push({ value: f.solves.toLocaleString('en-US'), label: zh ? '題益智遊戲被你解開' : (f.solves > 1 ? 'puzzles solved' : 'puzzle solved') });
        if (f.fastest) rows.push({ value: (f.fastest.ms / 1000 < 60 ? (f.fastest.ms / 1000).toFixed(1) + (zh ? ' 秒' : ' s') : duration(Math.round(f.fastest.ms / 60000), zh)),
            label: zh ? '解完一題 ' + gameName(f.fastest.id, zh) + '，你的最快紀錄' : 'your fastest solve, in ' + gameName(f.fastest.id) });
        if (f.score) rows.push({ value: f.score.value.toLocaleString('en-US'), label: zh ? '分，你在' + gameName(f.score.id, zh) + '的最高分' : 'your best score, in ' + gameName(f.score.id) });
        if (f.first) rows.push({ value: zh ? '第 1 名' : '1st', label: zh ? '你在追光真的拿過，不是我們亂講' : 'place in Beam. This one really happened' });
        return rows.slice(0, 4);
    }

    // Chinese text with a space where it meets a Latin word or a digit.
    function spaced(text) { return text.replace(/([\u4e00-\u9fff])([A-Za-z0-9])/g, '$1 $2').replace(/([A-Za-z0-9])([\u4e00-\u9fff])/g, '$1 $2'); }
    function tidy(value) {
        if (typeof value === 'string') return spaced(value);
        if (Array.isArray(value)) return value.map(tidy);
        if (!value || typeof value !== 'object') return value;
        return Object.keys(value).reduce(function (out, k) { out[k] = k === 'name' ? value[k] : tidy(value[k]); return out; }, {});
    }

    // -> { facts, slides: [{ id, kicker, title, big?, lines, rows?, tasks?, note?, game? }], card }
    function tell(input, locale) {
        var zh = locale === 'zh', f = facts(input), slides = [], j = f.joined;
        var hello = f.name ? (zh ? f.name + '，' : f.name + ', ') : '';
        var own = EDITION[zh ? 'zh' : 'en'], joined = j && j.year === YEAR && EDITION.joined ? EDITION.joined(j, zh) : null;
        slides.push({ id: 'intro', kicker: 'GameBox', big: String(YEAR), title: zh ? hello + '這是你的年度回顧' : hello + 'this is your year in review',
            lines: [own.intro].concat(joined || []) });
        if (f.top) {
            var g = f.top, title = TITLES[zh ? 'zh' : 'en'][g.id];
            slides.push({ id: 'game', game: g.id, kicker: zh ? '你的年度遊戲' : 'Your game of the year', big: gameName(g.id, zh),
                title: (zh ? '特此授予「' + title[0] + '」頭銜' : 'You are hereby named ' + title[0]), lines: [title[1], zh ? '你一共玩了 ' + g.plays + ' 局。' : 'You played ' + g.plays + (g.plays > 1 ? ' rounds.' : ' round.')] });
            slides.push({ id: 'time', kicker: zh ? '你花在這裡的時間' : 'Time you spent here', big: duration(f.minutes, zh), title: timeLine(f.minutes, zh), lines: [],
                note: own.counted });
            var kind = type(f, zh);
            slides.push({ id: 'type', kicker: zh ? '經過毫不嚴謹的分析，你是' : 'After careless analysis, you are', big: kind[0], title: kind[1], lines: [],
                rows: [{ value: String(f.plays), label: zh ? '局' : (f.plays > 1 ? 'rounds' : 'round') }, { value: String(f.kinds), label: zh ? '款遊戲' : (f.kinds > 1 ? 'games' : 'game') }].concat(
                    f.days ? { value: String(f.days), label: zh ? '天有來玩' : (f.days > 1 ? 'days here' : 'day here') } : []) });
        } else if (f.kinds) {
            // Records but no counted play time: played before counting began, or only a little.
            slides.push({ id: 'mystery', kicker: zh ? '年度特別獎' : 'Special award', big: zh ? '神祕高手' : 'Mystery expert',
                title: f.solves ? (zh ? '你解開了 ' + f.solves + ' 題，總共花了 0 分鐘。' : 'You solved ' + f.solves + (f.solves > 1 ? ' puzzles' : ' puzzle') + ' in 0 minutes of play.')
                    : (zh ? '你玩過 ' + f.kinds + ' 款遊戲，總共花了 0 分鐘。' : 'You played ' + f.kinds + (f.kinds > 1 ? ' games' : ' game') + ' in 0 minutes.'),
                lines: [].concat(own.uncounted || []) });
        } else {
            slides.push({ id: 'mystery', kicker: zh ? '年度特別獎' : 'Special award', big: zh ? '最神祕會員' : 'Most mysterious member', title: zh ? '你來過，但沒有人知道你做了什麼。' : 'You were here. Nobody knows what you did.',
                lines: [zh ? '這份回顧裡只有你的名字，其他一片空白。低調成這樣，可以考慮去當忍者。' : 'This recap holds your name and nothing else. With a profile this low, consider becoming a ninja.'] });
        }
        var rows = recordRows(f, zh);
        if (rows.length) slides.push({ id: 'records', kicker: zh ? '值得拿出來講的事' : 'Worth bragging about', title: zh ? '你的年度最佳紀錄' : 'Your best of the year', lines: [], rows: rows });
        var tasks = [];
        if (f.untried) tasks.push({ text: zh ? '玩一次' + gameName(f.untried, zh) + '，它等你很久了' : 'Play ' + gameName(f.untried) + ' once. It has been waiting', game: f.untried });
        if (f.score) tasks.push({ text: zh ? '打破自己的' + gameName(f.score.id, zh) + '最高分' : 'Beat your own best score in ' + gameName(f.score.id), game: f.score.id });
        else if (f.top) tasks.push({ text: zh ? '再玩一局' + gameName(f.top.id, zh) + '，然後說「最後一局」' : 'Play one more round of ' + gameName(f.top.id) + ' and call it the last one', game: f.top.id });
        if (!f.birthday) tasks.push({ text: zh ? '告訴我們你的生日。當天會有一場過度隆重的典禮' : 'Tell us your birthday. An unreasonably formal ceremony awaits', action: 'birthday', button: zh ? '去設定' : 'Set it' });
        tasks.push({ text: zh ? '把 GameBox 推薦給一個朋友，要晚睡一起晚睡' : 'Tell one friend about GameBox, so you can both stay up too late', action: 'invite', button: zh ? '分享網站' : 'Share the site' });
        tasks.push({ text: zh ? '早點睡（這項我們不檢查）' : 'Go to bed earlier (we will not check)' });
        slides.push({ id: 'next', kicker: zh ? '新年快樂' : 'Happy New Year', title: zh ? '你的 ' + (YEAR + 1) + ' 待辦事項' : 'Your to-do list for ' + (YEAR + 1), lines: [], tasks: tasks });
        var award = f.top ? TITLES[zh ? 'zh' : 'en'][f.top.id][0] : slides[1].big;
        var card = { name: f.name, award: award, game: f.top ? f.top.id : null, gameLabel: f.top ? gameName(f.top.id, zh) : '',
            heading: YEAR + (zh ? ' 年度回顧' : ' Recap'), type: f.top ? type(f, zh)[0] : (zh ? '來無影，去無蹤' : 'Left no trace'),
            stats: f.top ? [{ value: String(f.plays), label: zh ? '局' : 'rounds' }, { value: duration(f.minutes, zh), label: zh ? '遊玩時間' : 'played' }]
                .concat(f.solves ? { value: String(f.solves), label: zh ? '題解開' : 'solved' } : { value: String(f.kinds), label: zh ? '款遊戲' : 'games' }) : [].concat(f.solves ? { value: String(f.solves), label: zh ? '題解開' : 'solved' } : [], f.kinds ? { value: String(f.kinds), label: zh ? '款遊戲' : 'games' } : []),
            text: zh ? 'GameBox 說我是「' + award + '」。我沒有要炫耀，只是剛好傳給你。換你了：' : 'GameBox says I’m “' + award + '”. I’m not bragging, I just happened to send you this. Your turn:',
            invite: zh ? '來玩 GameBox，打開網頁就能玩。上班偷玩被抓到不要怪我：' : 'Come and play GameBox, right in your browser. If your boss catches you, don’t blame me:',
            call: zh ? '打開網頁就能玩' : 'Play right in your browser' };
        slides.push({ id: 'share', kicker: zh ? '拿去跟朋友炫耀' : 'Go on, show it off', title: '', lines: [], note: zh ? '也歡迎把整個網站推薦給朋友，一起浪費時間。' : 'Feel free to recommend the whole site too. Time is best wasted together.',
            fine: zh ? '這份回顧是用你自己的紀錄自動產生的，沒有工作人員偷看，因為我們根本沒有工作人員。笑話是 AI 事先寫的，它自己覺得很好笑。'
                : 'This recap made itself from your own records. No staff peeked, because we have no staff. An AI wrote the jokes in advance and finds them hilarious.' });
        return { facts: f, slides: zh ? tidy(slides) : slides, card: zh ? tidy(card) : card };
    }
    return { tell: tell, facts: facts, gameName: gameName, ZH_NAMES: ZH_NAMES, TITLES: TITLES, OPENED: OPENED };
});
