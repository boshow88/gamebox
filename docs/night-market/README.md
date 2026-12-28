# Night Market Dash (夜市逃亡)

A 3D endless runner: `games/night-market.html`. Rules for players are in [rules.md](../rules.md#night-market-dash).

| Part | Where |
|---|---|
| The run: input, physics, scoring, skills | `js/games/night-market/game.js`, `hud.js` |
| What an address turns on, and today's defaults | `course/address.js` |
| The road: sections, stalls, oncoming traffic | `course/` |
| Street and buildings, renderer, characters | `street/`, `render/`, `assets/` |
| Full screen, sound unlocking, iPhone output | `ui/`, `css/night-market.css` |
| Home screen icon | `home.json` |

The design notes, model sources and study pages (about 150 MB) stay on the development branch
`night-market-i1`, out of the site. There the code is under `prototypes/night-market/`, and some files carry the number of
the round that made them (`i59-bear.js` is `rider-bear.js` here).

## Things to know

- **Address.** The plain address is the game. `NightAddress.player` adds the defaults without rewriting the address
  bar, so a bookmark always opens the current version. Trial switches still work (`?view=old`), but a run under any of them
  is not a score. `?video=0`, `?boost=`, `?flat=0` and `?log=1` change only how it is shown and do count.
- **Scores.** Kept as `run`. `default` holds the retired 2D game's best: it stays stored and is not shown.
- **iPhone.** The street plays as a live video to avoid a WebKit bug. Read [iphone.md](engineering/iphone.md) before
  touching the main loop, the canvas size or `video-out.js`, and try the change on a real phone.
- **Loading.** No run starts before the street, the 3D cat and the stall owner are all there (`NightMarketView.ready`,
  `ui/loading.js`). A failed download is tried three times, then the card offers to load again. Never fall back to the flat
  characters: they are only for `?runner=old` and `?boss=2d`. `night/loading-browser.js` checks it.
- **Flat things on the road.** Build them in pieces of at most 2 m along the road (`night-block.js`, `ground`). A piece
  that passes the camera gets a slightly wrong depth, and if it reaches into the picture it covers or uncovers the lines for a
  frame. `street/edge-line-browser.js` checks the edge lines.
- **Shared code.** `js/arcade.js` has options only this game uses: `stepLead`, `steadyStep`, `onFrameStart`, `canRun`,
  `touchGuardRoots`. In `js/shell-core.js`, sound restarts after a call or a locked phone and late sounds are dropped; that is for
  every game.

## Checks

`node tools/night-market/check.js` runs all of them (`--quick`: a few seconds, no browser). CI runs the same list.
