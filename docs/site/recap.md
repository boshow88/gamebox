# Year recap

```text
js/recap.js                  Year recap: open dates, one year's numbers, year-end snapshot, launcher banner and menu entry
js/games/recap/              Recap page: story.js (all wording, pure), card.js (share picture), game.js;
                             overlay.js floats it over the home page or the admin panel (css/recap-overlay.css)
css/recap.css, css/recap-entry.css  Recap page and its launcher banner
```

`games/recap.html` tells a signed-in member's year in a few slides and ends with a
picture to share. Administrators decide in the admin panel (年度回顧) whether members can
open it and on which Taipei days; the setting is `recaps/2026` (`on`, `from`,
`banner`, `to`), and without one the recap stays closed. The launcher shows its banner through
`banner` (15 January unless set otherwise), then an entry in the menu through `to`; a setting
without `banner` keeps the banner to the end. The launcher remembers the last setting, so neither needs a wait.
The banner's year rolls up to its digits once, when the page opens (not under a mouse: the banner
is in the way to the games); it stands still with reduced motion. localStorage
`gamebox:season-preview` = `recap` opens it at any time, for testing only. Administrators can
open their own at any time from the panel (先看我的回顧, `games/recap.html?own`); for anyone else
that address behaves like the plain one.

It reads what the site already keeps: the member's own `memberStats/{uid}` (plays, time
and days since 9 December 2026) and `profiles/{uid}` (records). It never mentions other
members, how many there are, or how the site is made. Unfinished games stay out: only games in
`js/site-stats-model.js` appear, and those in `UNRELEASED` (`story.js`) are never recommended.

`js/games/recap/music.js` is the background tune: synthesised, written a second ahead while it
plays. It follows `gamebox:muted` like every game. The shared picture has no sound.

The banner and 先看我的回顧 open the recap over the page they are on (`overlay.js`): the whole
screen on a phone, a card on a computer; closing it, or Back, leaves that page as it was. It is
`games/recap.html` in a frame. Phones allow no sound before a tap and forget that tap when the
page changes, so staying put is what lets the music start with the first slide. On its own
address (a new tab, a reload) the music waits for the first tap.

Until the account has answered, the page shows only its colour (a ring turns when that takes a
moment): neither "looking back at your year" nor "sign in" may flash by and turn out wrong. Over
the home page a member's device starts with "looking back" at once (`firstGate` in `game.js`).

The to-do slide and the last slide also invite friends to the site. Everything shared (picture,
message, link) carries the public address, `SITE` in `game.js`, wherever the page runs.

`memberStats` keeps running totals, plus the same counters per Taipei month under `m`.
2026 is the totals less every 2027 month; a later year is the sum of its own months.
Each month also keeps raw material for later recaps: `r` (own records beaten; a first result is
not one), `x` (the longest round, in seconds) per game, and `h` (rounds begun per Taipei hour,
over all games). They are totals: no round is logged on its own. They go out in the write the
totals already take, so they add none. Weekdays and streaks come from `d`. A game that keeps its
own bests calls `GameBoxAnalytics.beat()` when one is beaten (the shells do it themselves).

While the year runs the recap is worked out live and nothing is kept. The first visit after New
Year, open or not, saves the numbers, records and joining date to `recaps/{year}/members/{uid}`
(`final: true`; the rules refuse any later change), and the recap uses that copy from then on.
Every year is kept this way, also before its recap is written, so the next one has a starting
point. Only the member can read the copy: administrators can't, in the panel or through the
rules (the project owner still can in the Firebase console). Publish `firestore.rules` before
the site.

The admin panel shows no member's recap. `js/games/recap/samples.js` gives it recaps made
from the statistics of all members (highest, lowest, middle and most common figures, never one
member's row; with few members the extremes can still be guessed at, which is accepted),
recaps of made-up members, and every sentence a recap can say. Records are private, so the
statistical samples only count puzzles solved. `tools/recap/check.js` fails when a sentence in
the source is missing from that list. `viewer.js` draws the slides. Serve the repository root and
open `docs/analytics/preview.html?sample#recap` to see it without an account.

The jokes were written with AI beforehand; the browser only picks from them. The last slide
says so. Don't claim there that no data is collected: the panel's Members section lists
each member's rounds and time.

Checks: `tools/recap/check.js`, `tools/recap/browser-check.js`, `tools/analytics/rules-check.mjs`.
`browser-check.js --phone` takes pictures of the floating recap for the two strips described in
“iPhone Safari's edges”; `--phone --engine webkit` does so in Safari's engine (Playwright).

## Next year’s recap

From 1 November the panel shows this list and marks the 年度回顧 tab until a new edition exists.
The 2026 recap can't be set to open after 30 June 2027 (`SPAN` in `js/recap.js`).

1. Add the year to `EDITIONS` in `js/recap.js`: banner, opening, joining sentence, any note about
   counting, and `joinDays` for the samples. `YEAR` follows by itself, and every sentence
   that is true of one year only belongs there.
2. Count records and puzzles solved in that year only. `profiles/{uid}` keeps all-time figures;
   subtract the member's final copy of the year before (`recaps/{year-1}/members/{uid}`). A member
   without one has no starting point: leave those figures out or say they are all-time.
3. Write new jokes and titles in `story.js`. The monthly data can carry them: favourite game
   each month, hours played (`h`), longest round (`x`), own records beaten (`r`).
4. Give every new game a title in both languages (`TITLES`; the check fails without one), and look
   again at `UNRELEASED`.
5. Go through the samples and every sentence in the panel, then set the dates there. Last, change
   the year in `tools/recap/check.js`.
