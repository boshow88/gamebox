/*
 * What the admin panel shows of the year recap instead of anyone's own: recaps made
 * from the members' statistics, recaps of made-up members, and every sentence there is.
 * Pure (no DOM, Firebase or clock).
 */
(function (root, factory) {
    var node = typeof module === 'object' && module.exports;
    var api = factory(node ? require('../../site-stats-model.js') : root.GameBoxStatsModel,
        node ? require('../../recap.js') : root.GameBoxRecap, node ? require('./story.js') : root.GameBoxRecapStory);
    if (node) module.exports = api;
    else root.GameBoxRecapSamples = api;
})(typeof self !== 'undefined' ? self : this, function (model, recap, story) {
    'use strict';
    var PUZZLES = { hashi: 1, nonogram: 1, patches: 1, queens: 1, sudoku: 1, sumbreak: 1, tango: 1, zip: 1, guards: 1, unshackle: 1 };
    var DAYS = recap.EDITIONS[recap.YEAR].joinDays;
    function game(id) { return model.GAMES.filter(function (g) { return g.id === id; })[0]; }
    function noon(day) { return Date.parse(day + 'T12:00:00+08:00'); }
    function person(id, zh, en, numbers, more) {
        return Object.assign({ id: id, zh: zh, en: en, joined: noon(DAYS[1]), birthday: true, numbers: { stats: numbers.stats || {}, days: numbers.days || 0, games: numbers.games || {} } }, more);
    }
    // plays: [[game id, rounds, minutes], ...]
    function stats(plays) {
        return plays.reduce(function (out, p) { out[game(p[0]).key] = { s: p[1], t: Math.round(p[2] * 60), e: p[1] }; return out; }, {});
    }

    // ---- From the members' statistics ----
    // Every figure is worked out over all members who played: nobody's own row is shown. With
    // few members the largest may still be guessed at, which is accepted (docs/site/recap.md).
    function ranked(values) { return values.slice().sort(function (a, b) { return a - b; }); }
    function median(values) { var v = ranked(values), half = v.length >> 1; return v.length % 2 ? v[half] : Math.round((v[half - 1] + v[half]) / 2); }
    function most(values) { return Math.max.apply(null, values); }
    function least(values) { return Math.min.apply(null, values); }

    // One recap out of totals: the first game gets most of the rounds, the others share the rest.
    function compose(totals, order) {
        var plays = Math.max(1, totals.plays), kinds = Math.max(1, Math.min(totals.kinds, plays, order.length)), left = plays - kinds;
        var rounds = order.slice(0, kinds).map(function (_, i) { return 1 + (kinds === 1 ? left : i ? Math.floor(left * 0.6 / (kinds - 1)) : 0); });
        rounds[0] += plays - rounds.reduce(function (n, r) { return n + r; }, 0);
        var puzzle = order.slice(0, kinds).filter(function (id) { return PUZZLES[id]; })[0], games = {};
        if (puzzle && totals.solves) games[puzzle] = { solves: { all: totals.solves } };
        return { days: Math.max(1, totals.days), games: games,
            stats: stats(order.slice(0, kinds).map(function (id, i) { return [id, rounds[i], totals.seconds / 60 * rounds[i] / plays]; })) };
    }
    // data: { uid: memberStats }. -> [] while nobody has played.
    function statistical(data) {
        var popular = {}, favourites = {}, members = [];
        Object.keys(data || {}).forEach(function (uid) {
            var year = recap.yearOf(data[uid], recap.YEAR), own = { plays: 0, seconds: 0, days: year.days, kinds: 0, solves: 0 }, top = null;
            model.GAMES.forEach(function (g) {
                var entry = year.stats[g.key];
                if (!entry || !entry.s) return;
                own.plays += entry.s; own.seconds += entry.t; own.kinds++;
                if (PUZZLES[g.id]) own.solves += entry.e;
                popular[g.id] = (popular[g.id] || 0) + entry.s;
                if (!top || entry.s > top.plays) top = { id: g.id, plays: entry.s };
            });
            if (!top) return;
            favourites[top.id] = (favourites[top.id] || 0) + 1;
            members.push(own);
        });
        if (!members.length) return [];
        function by(counts) { return Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || (popular[b] || 0) - (popular[a] || 0) || (a < b ? -1 : 1); }); }
        var order = by(popular), favourite = by(favourites)[0];
        function all(pick) { return Object.keys(members[0]).reduce(function (out, k) { out[k] = pick(members.map(function (m) { return m[k]; })); return out; }, {}); }
        var high = all(most), low = all(least), middle = all(median);
        var tenfold = { plays: high.plays * 10, seconds: high.seconds * 10, solves: high.solves * 10, days: Math.min(365, high.days * 10), kinds: high.kinds };
        // how: what the panel says under the name, [zh, en].
        function made(id, zh, en, how, totals, list) { return person(id, zh, en, compose(totals, list || order), { joined: null, how: how }); }
        return [
            made('most', '什麼都最多的人', 'The one with the most of everything',
                ['局數、時間、天數、玩過幾款、解了幾題，每一項都拿全部會員裡最大的數字。', 'Rounds, time, days, games and puzzles solved: each is the largest among all members.'], high),
            made('median', '最普通的人', 'The most ordinary one',
                ['每一項都把全部會員從小排到大，拿正中間的數字。', 'Each figure is the middle one when all members are put in order.'], middle),
            made('least', '什麼都最少的人', 'The one with the least of everything',
                ['每一項都拿有玩過的會員裡最小的數字。', 'Each figure is the smallest among members who played.'], low),
            made('longest', '玩最久的人', 'The one who stayed longest',
                ['時間拿最長的，其他都拿中間的。', 'The longest time; everything else is the middle figure.'], Object.assign({}, middle, { seconds: high.seconds })),
            made('rush', '很少來、一來就玩很多局的人', 'Rarely here, but plays a lot',
                ['局數拿最多的，天數拿最少的，其他都拿中間的。', 'The most rounds and the fewest days; everything else is the middle figure.'], Object.assign({}, middle, { plays: high.plays, days: low.days })),
            made('favourite', '只玩最多人愛的那款的人', 'The one who only plays the favourite',
                ['數字都拿中間的，但全部算在最多會員最常玩的那一款。', 'Middle figures, all in the game that most members play most.'], Object.assign({}, middle, { kinds: 1 }), [favourite]),
            made('tenfold', '玩到太誇張的人', 'The one who went too far',
                ['「什麼都最多的人」的局數、時間、天數和解題數再乘 10，先看以後有人玩很多時會怎樣。', 'The most of everything, with rounds, time, days and puzzles times ten, to see what heavy play will look like.'], tenfold),
        ];
    }

    // ---- Made up ----
    var FICTIONAL = [
        person('once', '只玩過一局', 'Played a single round', { stats: stats([['zip', 1, .4]]), days: 1, games: { zip: { solves: { a: 1 }, fastest: { a: 24000 } } } }, { joined: noon(DAYS[2]) }),
        person('loyal', '整年只玩一款', 'One game all year', { stats: stats([['queens', 11, 60]]), days: 4, games: { queens: { solves: { a: 11 }, fastest: { a: 95000 } } } }),
        person('faithful', '玩過別的，但只剩一款', 'Tried others, kept one', { stats: stats([['darts', 9, 50]]), days: 3, games: { hashi: { solves: { a: 2 } } } }),
        person('devoted', '幾乎只玩一款', 'Nearly always one game', { stats: stats([['sumbreak', 38, 45], ['tangle', 2, 4]]), days: 5, games: { fuse: { solves: { a: 30 }, fastest: { a: 10300 } } } }),
        person('taster', '每款都玩一下', 'A little of everything', { stats: stats(model.GAMES.map(function (g, i) { return [g.id, 2 + i % 3, 6]; })), days: 12, games: { 'prime-zuma': { bests: { a: 1591617 } }, beam: { ranks: { 5: 1 } } } }),
        person('binge', '只來一天，玩了一整天', 'One very long day', { stats: stats([['bullet-storm', 25, 70], ['zip', 10, 20], ['tango', 9, 25]]), days: 1, games: { 'bullet-storm': { bests: { normal: 74 } } } }),
        person('slow', '一局玩很久', 'Very long rounds', { stats: stats([['darts', 4, 50], ['sudoku', 2, 60]]), days: 4 }),
        person('calm', '玩得剛剛好', 'Just enough', { stats: stats([['impressions', 7, 15], ['hashi', 4, 12], ['tangle', 3, 6]]), days: 6 }),
        person('sleepless', '玩到忘記睡覺', 'Forgot to sleep', { stats: stats([['prime-zuma', 2600, 15000], ['sudoku', 900, 7000], ['darts', 500, 3000]]), days: 23, games: { 'prime-zuma': { bests: { a: 98765432 } }, sudoku: { solves: { a: 899 }, fastest: { a: 61000 } } } }),
        person('early', '開站前就加入、名字很長、沒設生日', 'Joined before opening, long name, no birthday', { stats: stats([['colour-ladder', 6, 14], ['guards', 5, 16]]), days: 4 }, { joined: noon(DAYS[0]), birthday: false,
            zhName: '一個名字取得非常非常非常長的會員', enName: 'Maximiliana Featherstonehaugh-Bartholomew' }),
        person('solver', '有解題紀錄，沒有局數', 'Puzzles solved, no rounds counted', { games: { nonogram: { solves: { a: 14 }, fastest: { a: 130000 } } } }),
        person('ghost', '有分數紀錄，沒有局數', 'A score, no rounds counted', { games: { beam: { ranks: { 5: 1 } } } }),
        person('nobody', '登入之後什麼都沒玩', 'Signed in and never played', {}, { birthday: false }),
    ];

    // What story.js tells for a sample.
    function input(sample, zh) {
        return { uid: 'sample-' + sample.id, name: zh ? sample.zhName || '範例會員' : sample.enName || 'Sam', joined: sample.joined, birthday: sample.birthday, numbers: sample.numbers };
    }

    // ---- Every sentence ----
    // Told to enough different members that each wording comes up; tools/recap/check.js makes
    // sure none in story.js or js/recap.js is missing. One example each, whatever its figures.
    function sentences(locale) {
        var zh = locale === 'zh', groups = {}, seen = {}, copy = recap.COPY[zh ? 'zh' : 'en'];
        var names = model.GAMES.map(function (g) { return story.gameName(g.id, zh); }).concat('範例會員', 'Sam').sort(function (a, b) { return b.length - a.length; });
        function add(id, text, award) {
            if (!text || text === 'GameBox') return;
            var shape = names.reduce(function (t, name) { return t.split(name).join('○'); }, String(text).replace(award || '\n', '◇')).replace(/\d[\d,.]*/g, '#').replace(/ /g, '');
            if (shape === '#' || shape === '○' || seen[id + shape]) return;
            seen[id + shape] = 1; (groups[id] = groups[id] || []).push(text);
        }
        [copy.title, copy.body, copy.cta, copy.guestTitle, copy.guest].forEach(function (text) { add('banner', text); });
        var people = FICTIONAL.concat(DAYS.map(function (day, i) { return person('joined' + i, '', '', {}, { joined: noon(day) }); }),
            [1, 2, 6, 100, 130, 300].map(function (minutes) { return person('time' + minutes, '', '', { stats: stats([['zip', 2, minutes]]), days: 2, games: { fuse: { solves: { a: 1 }, fastest: { a: 65000 } } } }); }),
            [person('first', '', '', { games: { nonogram: { solves: { a: 1 } } } })]);
        people.forEach(function (sample) {
            var told = story.tell(Object.assign(input(sample, zh), { name: zh ? '範例會員' : 'Sam' }), locale);
            told.slides.forEach(function (s) {
                // The game's own title and line are listed with every game's; the time is only a figure.
                [s.kicker, s.id === 'game' || s.id === 'time' ? null : s.big, s.title].concat(s.id === 'game' ? s.lines.slice(1) : s.lines, s.note, s.fine)
                    .forEach(function (text) { add(s.id, text, s.id === 'game' && told.card.award); });
                (s.rows || []).forEach(function (row) { add(s.id, row.value + ' ' + row.label); });
                (s.tasks || []).forEach(function (task) { add(s.id, task.text); add(s.id, task.button); });
            });
            [told.facts.top ? null : told.card.type, told.card.text, told.card.invite, told.card.call].concat(told.card.stats.map(function (row) { return row.value + ' ' + row.label; })).forEach(function (text) { add('share', text, told.card.award); });
        });
        var titles = model.GAMES.map(function (g) { return { game: story.gameName(g.id, zh), title: story.TITLES[zh ? 'zh' : 'en'][g.id][0], line: story.TITLES[zh ? 'zh' : 'en'][g.id][1] }; });
        return { titles: titles, groups: ['banner', 'intro', 'game', 'time', 'type', 'mystery', 'records', 'next', 'share'].map(function (id) { return { id: id, lines: groups[id] || [] }; }),
            count: titles.length * 2 + Object.keys(seen).length };
    }
    return { statistical: statistical, FICTIONAL: FICTIONAL, input: input, sentences: sentences };
});
