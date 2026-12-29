# Seasonal decoration

```text
css/seasonal.css             Holiday chrome for every page (light string, hats); loaded by shell-core
js/christmas.js              Launcher-only Christmas banner and falling snow
css/christmas.css            Launcher-only Christmas theme and banner
```

`season()` in `js/shell-core.js` names the holiday on at a moment (device local
clock) from its `SEASONS` table, where each season runs every year from `from` up to
(not including) `to`, given as `[month, day, hour, minute]`; a window may cross the
new year. Today only Christmas, from 04:00 on December 23 to 04:00 on December 26.
Every game page and the launcher load `shell-core.js`, so one check decides for the
whole site. While a season is on it adds `season-<id>` to `<html>`, loads
`css/seasonal.css` and hangs a light string across the top of the page; otherwise
nothing is loaded. The page checks again just past the next start or end of any
season (`seasonDelay`, at least daily), on tab return and on `pageshow`.

A page may wear a season of its own whenever no holiday is on, by naming it on its
root element: `<html data-default-season="christmas">` (Sleigh Express does). A
holiday that is on always wins over the page's default. Give a game a default only
when the game itself belongs to that holiday; the launcher has none.

Game pages are decorated only in their chrome: the light string and a Santa hat on
the topbar game icon. Falling snow and colour changes stay off game pages, where
they would compete with the play area (falling dots read as bullets in Bullet
Storm, and white snow disappears on the light puzzle theme). A new game gets the
decoration through its `.game-topbar` with no extra work; `tools/season-check.js`
fails if a game page stops loading the shell or loses its topbar.

The launcher adds its own extras on top: `css/christmas.css` (accent and
background, snow on the card edges) and `js/christmas.js` (falling snow and the
`#christmas-entry` greeting banner). The whole banner is one link to Sleigh Express.
Christmas needs no account and never navigates automatically.

To add a holiday:

1. Add a row to `SEASONS`: its `id`, `from` and `to` (`[month, day, hour, minute]`,
   local time; `to` earlier in the year than `from` crosses the new year), and
   `lights: true` for the light string. If two windows overlap, the earlier row wins.
2. Add its chrome to `css/seasonal.css`, keyed on `.season-<id>` (game pages: chrome
   only, as above).
3. For launcher extras (a banner, falling snow), follow Christmas: a
   `css/<id>.css` and a `js/<id>.js` loaded by `index.html`, the script checking
   `GameBoxCore.season(now) === '<id>'` and re-checking after
   `GameBoxCore.seasonDelay(now)`, with an `#<id>-entry` section in `index.html`.
4. Add its boundaries (just before and at `from` and `to`) to `tools/season-check.js`.

Setting localStorage `gamebox:season-preview` to a season id shows it at any time,
for testing only (see [DEBUG.md](../DEBUG.md#seasonal-checks)).
