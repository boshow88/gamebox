/* The year recap: which plays belong to 2026, the year-end snapshot, and that every
   kind of member gets a complete story in both languages. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const music = require('../../js/games/recap/music.js');
const R = require('../../js/recap.js'), S = require('../../js/games/recap/story.js'), P = require('../../js/games/recap/samples.js'), model = require('../../js/site-stats-model.js');
const root = path.join(__dirname, '../..');

// The totals include December 2026, before and after months were recorded, and 2027.
const data = { page: 'queens', last: 1, queens: { s: 10, t: 1000, e: 5 }, zip: { s: 2, t: 60 },
    d: { '2026-12-09': 1, '2026-12-31': 2, '2027-01-01': 3 },
    m: { '2026-12': { queens: { s: 3, t: 200 } }, '2027-01': { queens: { s: 4, t: 300, e: 2 }, zip: { s: 2, t: 60 } }, '2027-02': { queens: { s: 1 } }, '2028-01': { queens: { s: 1 } } } };
assert.deepEqual(R.yearOf(data, 2026), { stats: { queens: { s: 4, t: 700, e: 3 } }, days: 2 });
assert.deepEqual(R.yearOf(data, 2027), { stats: { queens: { s: 5, t: 300, e: 2 }, zip: { s: 2, t: 60, e: 0 } }, days: 1 });
assert.deepEqual(R.yearOf(null, 2026), { stats: {}, days: 0 });

// Taipei days, both included; closed without a setting.
const release = { on: true, from: '2026-12-29', to: '2027-01-31' }, taipei = text => Date.parse(text + '+08:00');
assert.deepEqual(['2026-12-28T23:59', '2026-12-29T00:00', '2027-01-31T23:59', '2027-02-01T00:00'].map(at => R.phase(release, taipei(at))), ['scheduled', 'open', 'open', 'over']);
// The banner gives way to the menu after its last day; an older setting without one keeps it to the end.
assert.deepEqual(['2026-12-28T23:59', '2026-12-29T00:00', '2027-01-15T23:59', '2027-01-16T00:00', '2027-01-31T23:59', '2027-02-01T00:00'].map(at => R.place({ ...release, banner: '2027-01-15' }, taipei(at))), ['', 'banner', 'banner', 'menu', 'menu', '']);
assert.deepEqual([R.place(release, taipei('2027-01-31T23:59')), R.place({ ...release, on: false, banner: '2027-01-15' }, taipei('2027-01-20T12:00'))], ['banner', '']);
for (const none of [null, undefined, {}, { ...release, on: false }, { on: true }]) assert.equal(R.phase(none, taipei('2027-01-05T12:00')), 'off');

(async () => {
    const saves = [], warnings = [], profile = { games: { fuse: { solves: { a: 3 }, fastest: { a: 9000 } } } };
    let kept = null;
    const store = { get: async () => kept, save: async (year, uid, copy) => { saves.push([year, uid, copy]); kept = copy; } };
    const options = { profile, user: { uid: 'u', joined: 5 }, readStats: async () => data, store };
    const settle = () => new Promise(resolve => setTimeout(resolve, 5));
    // Taipei turns the year at 16:00 UTC on 31 December.
    const eve = Date.UTC(2026, 11, 31, 15, 59), newYear = Date.UTC(2026, 11, 31, 16);
    await R.load({ ...options, now: eve }); await settle();
    assert.equal(saves.length, 0, 'Live while the year runs: nothing is kept yet');
    const first = await R.load({ ...options, now: newYear }); await settle();
    assert.deepEqual(saves[0], [2026, 'u', { ...first, joined: 5, final: true }]);
    const later = await R.load({ ...options, profile: { games: { fuse: { solves: { a: 99 } } } }, now: newYear + 1e9, readStats: () => { throw Error('read'); } });
    assert.deepEqual([later.stats, later.days, later.games], [first.stats, first.days, first.games], 'Later play changes nothing, and reads no totals');
    assert.equal(saves.length, 1);
    kept = null;
    const warn = console.warn; console.warn = (...line) => warnings.push(line);
    assert.deepEqual(await R.load({ ...options, now: newYear, store: { get: async () => null, save: () => { throw Error('offline'); } } }), first, 'An unsaved copy still shows');
    await settle(); console.warn = warn; assert.equal(warnings.length, 1);
    await assert.rejects(R.load({ ...options, now: newYear, readStats: async () => { throw Error('offline'); } }), 'A failed read is never saved as an empty year');
    await assert.rejects(R.load({ ...options, now: newYear, store: { ...store, get: async () => { throw Error('offline'); } } }), 'Never shows a changed year when the final copy can’t be read');
    assert.equal(saves.length, 1);
    // A later year is kept too, before anyone has written its recap.
    kept = null; await R.load({ ...options, year: 2027, now: Date.UTC(2028, 0, 3) }); await settle();
    assert.deepEqual([saves[1][0], saves[1][2].stats.queens, saves[1][2].final], [2027, { s: 5, t: 300, e: 2 }, true]);

    // Same names as the launcher; a title for every game.
    const launcher = fs.readFileSync(path.join(root, 'js/launcher.js'), 'utf8');
    const zhStart = launcher.lastIndexOf("sort_name: '");
    for (const game of model.GAMES) {
        const id = model.LAUNCHER_IDS[game.id] || game.id;
        const name = [...launcher.slice(zhStart).matchAll(/'?([\w-]+)_name'?: '([^']+)'/g)].find(m => m[1] === id);
        assert.equal(S.gameName(game.id, true), name[2], game.id);
        for (const locale of ['zh', 'en']) assert.equal(S.TITLES[locale][game.id].length, 2, game.id);
    }

    const one = (s, t, days = 1) => ({ data: { queens: { s, t }, d: Object.fromEntries(Array.from({ length: days }, (_, i) => ['2026-12-' + (10 + i), 1])) } });
    const every = { data: Object.fromEntries(model.GAMES.map((g, i) => [g.key, { s: i + 1, t: 500 }])) };
    const cases = { nobody: { data: null }, one: one(1, 20), loyal: one(11, 3600, 4), 'a lot': one(400, 90000, 20), every,
        devoted: { data: { sumbreak: { s: 18, t: 500 }, tangle: { s: 1, t: 30 }, d: { '2026-12-12': 1 } } },
        'records only': { data: null, games: { fuse: { solves: { x: 4 }, fastest: { x: 65000 } }, beam: { ranks: { 5: 1 } } } },
        unreleased: { data: null, games: { 'night-market': { bests: { default: 113709 } } } } };
    for (const [label, c] of Object.entries(cases)) for (const locale of ['zh', 'en']) for (const birthday of [true, false]) {
        const r = S.tell({ name: 'Ann1號', uid: 'u', joined: Date.UTC(2026, 9, 20), birthday, numbers: R.build({ games: c.games }, c.data) }, locale);
        const text = JSON.stringify([r.slides, r.card]);
        assert.doesNotMatch(text, /undefined|NaN|null,"(?!g)|night.?market|夜市|113,?709/i, label);
        assert.ok(r.card.award && r.card.type && r.card.name === 'Ann1號', label);
        assert.deepEqual([r.slides[0].id, r.slides.at(-1).id], ['intro', 'share']);
        assert.equal(text.includes('"action":"birthday"'), !birthday, label);
        if (r.slides.some(s => s.id === 'time')) assert.equal(text.match(/12 月 9 日|9 December/g).length, 1, 'The start of counting is explained once');
        // Nothing about other members or how the site is made.
        assert.doesNotMatch(text, /(位|名|個)會員|commit|改版|\bmembers\b/i, label);
    }
    const facts = (c, extra) => S.facts({ uid: 'u', numbers: R.build({ games: c.games }, c.data), ...extra });
    assert.equal(facts(every).untried, null);
    assert.equal(facts(cases['records only']).solves, 4);
    assert.equal(facts(cases.nobody, { joined: Date.UTC(2026, 9, 13, 16) }).joined.nth, 1, 'Joined on opening day, Taipei');
    const zhText = (c, extra) => JSON.stringify(S.tell({ uid: 'u', numbers: R.build({ games: c.games }, c.data), ...extra }, 'zh').slides);
    assert.match(zhText(cases.nobody, { joined: Date.UTC(2026, 9, 11, 4) }), /還早 3 天/, 'Accounts older than the site');
    assert.match(zhText(cases['records only']), /神祕高手.*解開了 4 題/); assert.doesNotMatch(zhText(cases['records only']), /只找到你的名字/);
    assert.match(zhText(cases.loyal), new RegExp('其他 ' + (model.GAMES.length - 1) + ' 款'));
    assert.match(zhText({ ...cases.loyal, games: { zip: { solves: { a: 1 } } } }), /別的遊戲你也玩過/, 'Records from before counting began are not denied');
    const old = facts({ data: null, games: { 'rune-clash': { bests: { clash: 5 } } } }); assert.deepEqual([old.kinds, old.score], [1, null]);
    for (let i = 0; i < 60; i++) assert.notEqual(S.facts({ uid: 'm' + i, numbers: R.build({}, null) }).untried, 'trash-toss', 'Unfinished games are not recommended');

    // The panel's samples: worked out over all members, never one member's own row.
    const member = (s, t, days, games) => ({ ...Object.fromEntries(games.map(key => [key, { s, t, e: s }])), d: Object.fromEntries(Array.from({ length: days }, (_, i) => ['2026-12-' + (10 + i), 1])) });
    const members = { a: member(40, 6000, 2, ['queens', 'zip']), b: member(3, 90, 5, ['darts']), c: member(7, 700, 9, ['queens', 'hashi', 'tango']), away: { d: {} } };
    const samples = P.statistical(members), sampleFacts = id => S.facts(P.input(samples.find(x => x.id === id), true));
    const pick = f => [f.plays, f.minutes, f.days, f.kinds];
    assert.deepEqual([pick(sampleFacts('most')), pick(sampleFacts('median')), pick(sampleFacts('least'))], [[80, 200, 9, 3], [21, 35, 5, 2], [3, 2, 2, 1]]);
    assert.deepEqual([sampleFacts('favourite').top.id, sampleFacts('favourite').kinds, sampleFacts('tenfold').plays], ['queens', 1, 800]);
    assert.doesNotMatch(JSON.stringify(samples), /"(a|b|c|away)"/);
    assert.deepEqual([P.statistical(null), P.statistical({ x: { d: {} } })], [[], []]);
    const kindsSeen = new Set();
    for (const locale of ['zh', 'en']) for (const sample of [...samples, ...P.FICTIONAL]) {
        const told = S.tell(P.input(sample, locale === 'zh'), locale);
        assert.doesNotMatch(JSON.stringify(told), /undefined|NaN/, sample.id); assert.ok(sample.zh && sample.en && (!samples.includes(sample) || sample.how.length === 2)); if (locale === 'zh') kindsSeen.add(told.card.type);
    }
    assert.ok(kindsSeen.size >= 7, 'Every kind of player has a sample: ' + [...kindsSeen]);

    // The list of sentences misses none of the wording in the source.
    const clean = text => text.replace(/\s/g, '');
    for (const [locale, piece] of [['zh', /[\u3400-\u9fff，。、？！「」]{4,}/g], ['en', /[A-Za-z’',. ]{14,}/g]]) {
        const list = P.sentences(locale), shown = clean(JSON.stringify(list));
        const source = ['js/games/recap/story.js', 'js/recap.js'].map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\/|\/\/ .*$/gm, '').replace(/console\.\w+\(.*$/gm, '');
        for (const [, text] of source.matchAll(/'((?:[^'\\]|\\.)*)'/g)) for (const [words] of text.matchAll(piece)) if (locale === 'zh' || / \w+ /.test(words)) assert.ok(shown.includes(clean(words)), locale + ' sentence not listed: ' + words);
        assert.ok(list.count > 80 && list.groups.every(g => g.lines.length));
    }

    // The tune: every bar is full, and every chord and note is one it can play.
    assert.equal(music.BARS.length, 16);
    music.BARS.forEach(([chords, line], i) => {
        const notes = line.split(' ').map(token => token.split('/'));
        assert.equal(notes.reduce((sum, [, length]) => sum + Number(length), 0), 16, 'bar ' + (i + 1));
        assert.ok(chords.split(' ').every(name => music.CHORDS[name]) && notes.every(([note]) => note === '-' || music.midi(note) >= 60), 'bar ' + (i + 1));
    });

    // A new year: the wording is only in EDITIONS, and the rest of the list must be done first.
    assert.equal(R.YEAR, 2026, 'A new edition: finish "Next year’s recap" in docs/site/recap.md, then change this line');
    for (const file of ['story.js', 'game.js', 'card.js', 'samples.js']) {
        const text = fs.readFileSync(path.join(root, 'js/games/recap', file), 'utf8').replace(/var OPENED = .*/, '');
        assert.doesNotMatch(text, /\b20[2-9]\d\b|\d+ 月 \d+ 日/, file + ' names a year or date: put it in EDITIONS (js/recap.js)');
    }
    for (const edition of Object.values(R.EDITIONS)) for (const locale of ['zh', 'en']) for (const key of ['banner', 'intro']) assert.ok(edition[locale][key]);
    assert.deepEqual([R.nextDue(taipei('2027-10-31T23:59')), R.nextDue(taipei('2027-11-01T00:00'))], [false, true]);
    console.log('year recap checks passed');
})().catch(error => { console.error(error); process.exit(1); });
