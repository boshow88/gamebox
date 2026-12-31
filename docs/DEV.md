# Developer notes

What every game shares: the engines, the conventions, and how to add a game. One game's details
are in [its own document](#games), and the website's own features in
[theirs](#the-website-around-the-games). Which document owns what:
[CONVENTION.md](CONVENTION.md#documentation-ownership).

The **Arcade engine** is `js/arcade.js` (`window.ArcadeCommon`), the **Puzzle engine**
`js/puzzle.js` (`window.PuzzleCommon`). Shared base and both themes live in `css/common.css`
(scoped under `[data-theme]`); arcade page chrome is `css/arcade.css`.

## Philosophy

- **No build step.** Plain HTML/CSS/JS. It runs from `file://`,
  `python -m http.server`, or GitHub Pages with no tooling.
- **Framework-free.** Everything shared lives on one global,
  `window.ArcadeCommon` (`js/arcade.js`), created by an IIFE.
- **Offline-capable.** No CDNs. Icons are an inlined subset of Lucide;
  sound is synthesised with WebAudio (no asset files).
- **Relative paths everywhere**, so the site can live at any base URL.
- **Each game owns its own HUD + scoring.** The shared chrome only
  provides the lifecycle, overlay, loop and a generic high-score store —
  it never hard-codes a game's stats. A game defines whatever HUD pills
  it wants in its own page and updates them itself.

## File layout

```
index.html                   Unified launcher (tag-driven game picker)
favicon.svg                  GameBox mark
share.png                    Picture under a shared link (docs/site/launcher.md)
css/common.css               Theme tokens (both themes, scoped under [data-theme]) + toast
css/launcher.css             The homepage, and what the admin panel and birthday page share with it
css/arcade.css               Arcade game-page chrome: topbar, HUD pills, stamina bar,
                             controls, canvas stage, start/pause/over overlay
js/shell-core.js             GameBoxCore — plumbing both shells share: storage, i18n,
                             icons, audio synth, toast, rng, whenParsed, the top bar's buttons
js/announcement-bell.js      The bell there and on the homepage (docs/site/announcements.md)
js/site-footer.js            The line at the foot of every game page: feedback box, language (docs/site/launcher.md)
js/arcade.js                 ArcadeCommon — all shared arcade plumbing (see below)
js/game-catalog.js           The games: names, icons, colours, kinds, dates; every list of games reads it
js/launcher.js               The homepage: cards, filter and sort, records, account UI
js/overlays.js               The homepage's dialogs, and Back closing them (docs/site/launcher.md)
js/net/net.js                Firebase room layer (window.ArcadeNet)
js/net/rooms.mjs             Shared configurable matchmaking and room sessions
js/net/rtdb-rooms.mjs        RTDB transport (deployment: docs/ROOMS.md)
js/net/rtdb-values.mjs       Lossless RTDB encoding for logical JSON values
js/net/room-lobby.mjs        Shared room lobby DOM and action layout
css/room-lobby.css           Shared responsive lobby styling
js/cloud-sync.js             Cross-device high-score sync (window.CloudSync)
js/games/sleigh/             Sleigh Express simulation, bosses, models, WebGL view and entry
                             (docs/sleigh/)
js/games/night-market/       Night Market Dash: course (the road), street, render (WebGL), ui, assets,
                             hud and entry (docs/night-market/); css/night-market.css
js/games/beam/               Beam's boards and light (puzzle), rounds and scoring (rules); no DOM. The page
                             entry is js/games/beam.js, its room beam-lobby.js
js/games/rune-stones/        Rune Stones' board, damage and cards (rules) and computer player (ai); no DOM.
                             The page entry is js/games/rune-stones.js
js/games/prime-zuma/track.js Prime Zuma's paths; levels in prime-zuma-levels.js, the rest in prime-zuma.js
js/games/colour-ladder.js    Small game entry with logic + Canvas 2D rendering
js/games/unshackle/          Larger subsystem split into engine, view and game (docs/unshackle/)
js/games/sumbreak/           Sumbreak rules, exact solver, human reasoning and view
                             (generator: js/generators/sumbreak.js; docs/sumbreak/)
docs/<game>/RULES.md         Player rules and controls (see Games below)
docs/<game>/README.md        Optional developer notes
docs/site/                   The website's own features: homepage, accounts, feedback, recap
docs/CI.md                   Automatic checks
docs/DEV.md                  This file
```

## `ArcadeCommon` surface (`js/arcade.js`)

| Namespace | What |
| --- | --- |
| `storage` | `readJSON` / `writeJSON` / `storageKey` — namespaced `localStorage` (prefix `arcadeGames`). |
| `prefs` | `get(game)` / `set(game, patch)` — per-game preferences. |
| `scores` | `best(game, mode)` / `submit(game, mode, score, meta)` / `raise(game, key, value)` — per-(game, mode) high scores + a recent-runs ring buffer. |
| `rng` | `make(seed)` (mulberry32) + `int` / `float` / `one` / `shuffle`. |
| `math` | `clamp`. |
| `format` | `score(n)` (thousands). |
| `icon(name)` / `icons.render(root)` | Inline Lucide-subset icons; fills every `[data-icon]` placeholder. |
| `i18n` | EN/中 strings (one language for the whole site, switched at the foot of any page), `t(key, ...args)`, `setLocale`, `subscribe`, `translateNode`, and the mutable `STRINGS` table. |
| `toast` | One shared bottom-centre notice: `toast.show(text, ms)`. |
| `input.keyboard(opts)` | Window-level key state + edge (`onPress`) callbacks. |
| `loop.create(opts)` | Fixed-timestep rAF loop (accumulator). |
| `audio` | WebAudio blip synth. `play(name)`; `unlock()`; `isMuted` / `toggleMuted`. |
| `online.service()` | Resolves with `window.ArcadeNet` once it and its rooms are loaded; every online action awaits it. |
| `stage.create(canvas, W, H)` | A 2D canvas drawn in `W`×`H` units: `ctx`, `fit()` (sharpness, after a resize), `point(event)`, `roundRect`, `font()`. |
| `choice.create(opts)` | A row of buttons picking the difficulty or mode of the next run, remembered in prefs: `value`, `sync()`. |
| `shell.create(opts)` | Lifecycle + overlay + loop glue (below). |

### The shell

`shell.create(opts)` owns the state machine
`idle → playing → paused → over`, the fixed-timestep loop, the
start/pause/over overlay, and the Pause / Restart / Sound buttons and
their keyboard shortcuts. The game supplies `update(dt)` / `render()` /
`reset()` and calls `shell.gameOver({ score, win, meta })` when the run
ends. It intentionally knows nothing about the game's own HUD.

Config keys: `gameId`, `mode()` (leaderboard bucket), `step`, `preventKeys`, `update`, `render`, `reset`,
`onStart` / `onPause` / `onResume` / `onGameOver`, `restartToReady`
(Restart → ready screen, then `onIdle`), and `overlayContent(state, result)` returning
`{ badge, title, message, button, hint }`.
The shell fits the panel to the stage it covers (`fitOverlay`). The stage clips the
panel, and a landscape phone makes a wide but short stage that width-based media
queries never see, which is how a panel's button kept ending up out of reach below
the stage. When the card would overflow, the shell adds `overlay-compact` (no badge
or hint, tighter type), then zooms the card down until it fits, and refits whenever
the stage resizes. So size panel contents for the stage, not the viewport width;
`tools/overlay-fit-browser-check.js` loads every page with `#overlay-btn` on phones
held both ways and a short laptop window and fails if a panel overflows its stage or
its button cannot be tapped.
Optional `canRecord()` returns false to finish a run without saving its score or
triggering high-score cloud sync. Games that omit it retain normal score recording.
A game can also keep a progress record beside its bests, such as the furthest stage
cleared: `AC.scores.raise(gameId, key, value)` raises `best[key]` if `value` is
higher, logs no run, and returns whether it rose; call `CloudSync.sync()` when it
does. It syncs and merges across devices like any best (the higher wins), and the
launcher's records list it too, so give it a place in `REC_SCHEMA` in
`js/launcher.js` (a table of places or sizes by difficulty, or a plain list), and a `value(number, key)` formatter if the bare number would mean
nothing to a player. Renaming or reshaping such a record later takes a CloudSync record
migration (`MIGRATIONS` in `js/cloud-sync.js`), timestamped before its deploy so stores
already marked as migrated still run it. Sleigh Express keeps its starting points this way
([records](sleigh/README.md#records-starting-points-and-achievements)); achievements have [their own list](#achievements).
Restart asks before it throws a run away; see
[Asking before progress is lost](#asking-before-progress-is-lost).

**Clearing or changing everyone's scores once**, after a change of rules: add a record migration
to `MIGRATIONS` in `js/cloud-sync.js`. It runs once on every device and once on every account's
cloud copy; clearing only what is on the device would bring an account's old scores back.

DOM ids the shell looks for (all optional): `#overlay`,
`#overlay-badge`, `#overlay-title`, `#overlay-message`, `#overlay-btn`,
`#overlay-hint`, `#pause-btn`, `#restart-btn`, `#sound-btn`, `#best`.

Global shortcuts: `Space`/`Enter` start from idle/over, `P`/`Esc` pause,
`R` restart (to the ready screen if `restartToReady`), `M` mute.
Switching tabs mid-run auto-pauses.

### Online rooms

Beam, Rune Stones, Darts, Impressions and Trash Toss use `ArcadeNet.rooms.create(options)` for
membership, seats, readiness, starts and room subscriptions. `rooms.lobby()` renders the shared
lobby for Rune Stones and Trash Toss; the others have their own. When a player may start, leave or
play again is each game's policy, in its own configuration. See
[ROOMS.md](ROOMS.md) for the API, trust limits and publishing the rules.

### i18n conventions

- `data-i18n="key"` sets `textContent`; keys ending in **`Html`** set
  `innerHTML` (may contain markup / `[data-icon]`).
- `data-i18n-title` / `data-i18n-aria-label` handle those attributes.
- A game registers its strings by mutating
  `ArcadeCommon.i18n.STRINGS.en` / `.zh` at load time (top of the game
  file, synchronously) — before the DOM-ready translate pass.
- Dynamic text subscribes with `ArcadeCommon.i18n.subscribe(cb)`: a player can change the language
  in the middle of a game. `tools/site-footer-check.js` finds words left behind on a page just opened.

## Shared conventions

Both engines share these conventions. What both need belongs in `js/shell-core.js`.

**A new puzzle** gives `PC.shell.create` its `gameId`, sizes and `onPuzzle(puzzle)`. The shell
then reads a shared link, picks the seed, calls `PuzzleGenerators[gameId]`, moves the progress
bar, clears undo, calls `onPuzzle`, and writes the address. `PC.history.create({ snapshot,
restore, locked, buttons: true })` owns the undo button and Ctrl/⌘+Z. Sumbreak and Unshackle
choose their own boards and give `onNewGame` instead. Three more are there for the games that fit
them: `PC.hint.create` (the hint button, its text and marks), `PC.conflicts.create` (broken rules
in red, new ones after a pause) and `PC.paint.create` (cells filled or ruled out by tap and drag,
with four tools). Queens, Tango, Sudoku and Patches keep hints and conflicts of their own: theirs
work by cell or step in ways these do not.

Language and mute settings carry across games. In the standard puzzles, **New Game**
clears undo history. **Reset** restarts the same puzzle and timer and counts as one
undoable move until the puzzle is solved. **Undo** (Ctrl/⌘+Z) keeps 20 moves by default.
**Reveal** toggles a solution overlay. Using it still lets you log a solve but rules
out a best time for that attempt. Red conflict marks can appear after a short delay
to avoid flicker while cycling a cell. Solving stops the timer and shows the win
badge. Each game highlights its own solution.

### Work only when something changes

A page that nobody touches must come to rest; otherwise phones get hot. Let the change start
the work, do not look for changes at every screen refresh:

- **Clock**: sleep until the shown second turns (`createTimer` in `js/puzzle.js`).
- **Picture**: whatever changes it asks for one frame; keep asking only while something moves
  (`wake`/`resting` in Tangle, `invalidate` in Unshackle). `loop` of the arcade shell stops by
  itself when paused or over.
- **Score, lives, labels**: compare, and write only a new value.
- **Slow phone**: never answer slowness with more work, and never keep the processor busy to
  let time pass.

`tools/quiet-check.js` opens every page in `games/` (new ones without being listed) and names
the lines that keep working. It has no list of exceptions: fix the page, not the limits.

### Windows

Every window fades in and out; none appears or goes hard. Use a modal `<dialog>`: the fade comes
from `css/page-transition.css`, which every page loads, and needs nothing of its own (nothing for
reduced motion either). A window with a different motion sets its own `transition`.

- A script that removes the element after `close()` waits for the fade:
  `Promise.allSettled(dialog.getAnimations().map(a => a.finished)).then(() => dialog.remove())`.
  Until then a closed one is still in the page: look for `dialog[open]`, not `dialog`.
- Safari and Firefox lack `overlay` in CSS, so there `js/window-fade.js` keeps a closing window until
  it has faded. A style of its own for a closed window is for `:is(:not([open]), .window-leaving)`.
  Delete the file once both have it.
- On a touch screen the page behind a modal `<dialog>` does not scroll, also from the same stylesheet.
  `overscroll-behavior: contain` alone does not do that: it says nothing for a window's head, or for
  a list too short to scroll.
- On the homepage build it with `openDialog` ([launcher](site/launcher.md)), which fades by itself.

`tools/windows-check.js` opens and closes every window, and swipes over it as on a phone. A file that opens one fails it until it
is listed there.

### Asking before progress is lost

Restart, Reset and New Game ask first, but only when there is something to lose. The
question itself is `GameBoxCore.ask` in `js/shell-core.js` (style: `.ask` in
`css/common.css`). Only the two shells call it. A game never builds its own; at most it
answers one of the shell's options.

- **Arcade** (`shell.requestRestart`, behind the button and `R`): asks once the run has
  been played for `ASK_AFTER` (10) seconds, so a false start restarts at once, and never
  from the ready or result screen. The run pauses and carries on after *Keep playing*;
  a run that was already paused stays paused.
  - `hasProgress(enough)` replaces the ten-second rule. Darts counts throws, not time;
    Trash Toss leaves out its physics test mode.
  - `restartLoses` names another string for the second line (Sleigh Express: places
    reached stay open).
  - A run that cannot pause (`canPause` false: a Beam solo match, a timed darts turn) is
    held by stopping its loop. `onHeld(ms)` then says how long, so the game can move its
    own clock on.
  - `canRestart` false still turns Restart off altogether, before any question: online
    matches, and Night Market Dash at a skill stop.
  - Any other control that throws the run away calls `shell.requestRestart(action)`:
    the Restart in Sleigh Express's pause menu.
- **Puzzles** (`askFirst` in `js/puzzle.js`): New Game and Reset ask when the board differs
  from how the puzzle began and isn't solved. The board is what the game's `PC.history`
  snapshots; if that holds more than work (Sudoku's selected cell), pass `board()` too. The
  clock runs on. A game that wraps `shell.start()` passes its wrapper as `newGame`.

While the question is up the page's own keys sleep; Tab, Enter, Space, Esc and Back are the
browser's own, on a modal `<dialog>`. The safe answer has the focus. The losing button
wakes late (a second in a live run, as Prime Zuma first did it), because the question lands
where the player was tapping, and in a live run a tap beside the card does nothing. What is
behind is blurred, so the wait is no free look at the board. Tangle does not ask: it is a
toy with nothing to lose.

`tools/restart-browser-check.js` plays every game through this with real taps and keys. A
new page with a Restart, Reset or New Game button fails it until it is listed there.

### iOS double-tap-to-zoom

iOS Safari does **not** reliably honour CSS `touch-action` for double-tap-to-zoom
— it ignores it outright on `<svg>` and `<canvas>`. So `touch-action: manipulation`
on `body` (set per theme in `css/common.css`) is not enough on its own.

`GameBoxCore.guardDoubleTap(root)` (`js/shell-core.js`) therefore cancels the quick second
`touchend` (killing the zoom and its synthesised click) and re-dispatches a real `click`
so buttons and cells still fire. The puzzle shell puts it on `#board`, the arcade shell on
the document or on `touchGuardRoots`.

Unshackle, Tangle and Impressions guard some controls themselves, with a shorter reach and
`button.click()` ([Unshackle](unshackle/README.md#double-tap-guard)); the birthday page, which
does not load `shell-core.js`, has a copy. **A new standalone interactive page needs a guard too.**

### Staged settings & live preview

Difficulty / size pickers **stage** a change rather than apply it at once — the
running game isn't regenerated until the player commits (puzzle: *New Game*;
arcade: *Start*). While a change is staged, show a live **"current → pending"**
readout so the player sees what's running versus what they've picked, and that it
hasn't taken effect yet:

- Update on the control's `input` event (live while dragging), not `change`.
- When staged equals applied (nothing pending), show the plain value.
- When they differ, render `current → pending` — e.g. `9×9 → 11×11` or
  `Normal II → Hard I` — with a `pending` class; style the current value muted,
  the arrow fainter, and the pending value in the game colour.
- Make the readout granular enough that **every** step previews a change (a
  Roman-numeral sub-step within a tier, say, so same-tier moves still read as a change).

Reference: `js/puzzle.js` → `syncSizeButtons` (`.size-readout`). (Beam's old
difficulty bar used this pattern; its difficulty now lives in the Room's Solo tab
as a plain slider that applies on Start, so it is no longer a deferred-apply control.)

### Consistent buttons and selects

Reuse the existing styles for controls with the same role. Within a group,
match control height, padding, corner radius, icon size and alignment. Keep
hover, pressed, keyboard focus and disabled states consistent. Check the group
at both phone and desktop widths when changing its layout.

- On game pages, use the shell's `.btn` class and its existing variants,
  including `.btn-primary` for the main action and `.btn-icon` for icon-only
  buttons.
- On the launcher, reuse the existing menu buttons and dialog builders. Use
  `confirmCard(...)` for two-action prompts so their buttons share the same styles.
- On the launcher, use `.gb-select` for native dropdowns. The catalog filters,
  sort menu, feedback and birthday settings share a chevron inset 12px from
  the right edge. Set the fill with `background-color` and reserve at least
  34px of right padding for the chevron. Give every dropdown an accessible label.

### Icons

- **DOM icon registries** (`js/game-catalog.js`, `js/puzzle.js`, `js/arcade.js` → their
  `ICONS` objects) are keyed by the Lucide icon name and hold the icon's inner SVG
  verbatim where possible.
- **Canvas icons** (e.g. Rune Stones' runes/UI in `js/games/rune-stones.js`) store
  the Lucide path fed to `Path2D`. Every entry records its source in a comment:
  - `// lucide: <kebab-name>` — the Lucide icon verbatim (re-fetch/verify at
    `lucide.dev/icons/<name>`).
  - `// lucide: <name> (modified)` — that icon, hand-edited.
  - `// custom` — hand-drawn, no Lucide equivalent.
  Keep the annotation accurate whenever an icon changes — it's the only way to tell
  later what a path actually is.

### Language & copy

- **Player-facing text** lives in the i18n tables (English + Traditional Chinese).
- **Code comments and docs are English.** Chinese appears *only* in player-facing
  content — never in comments, identifiers, or internal docs.

#### House style for copy

- Calm, rational, concise, tidy. When in doubt, say less.
- Don't narrate self-evident UI (e.g. "filter by tag", "tap to play"). Prefer a
  confident identity line over an instruction.
- Keep each game's in-game copy in the same voice as its siblings.
- No emoji unless explicitly requested.
- **Chinese copy uses full-width punctuation** (，。；：！？「」（）、…, and —— for a
  dash), never half-width commas/periods. Write it as idiomatic Chinese — don't just
  transliterate the English line word-for-word.
- **Chinese copy does not inherit English word spacing.** Do not insert ASCII
  spaces between Chinese characters, between Chinese and numbers/Latin text, or
  around Chinese punctuation. Apply this to translated strings, placeholders,
  dynamically joined sentences, labels, summaries, help and accessibility text.
- Use locale-specific templates or translation functions for dynamic text. Do not
  hard-code English spaces around translated labels or join Chinese sentences
  with `join(' ')`. Review the rendered Chinese as well as the translation table.
- Preserve meaningful spaces within English terms (such as `Open In`), display
  names, room codes and user-entered text. Keep intentional visual separators
  such as ` · ` and conventional numeric/unit spacing; never globally strip spaces
  from rendered content or user data.
- Prefer plain language over notation in player copy: say "the prime you fire", not a
  symbol like "p". Math notation is for comments and docs, not the player.

### Records that follow an account

Signed-in players' bests sync through `js/cloud-sync.js` ([how](site/accounts.md#accounts--cloud-sync)).

- Games stay out of it: they call `CloudSync.onApplied(repaint)` and, after writing a new best,
  `CloudSync.sync()`. Guests and offline play are unaffected.
- Sync only **monotonic bests** (a max or a min). Cumulative counts (plays, wins) stay on the device.
- A game that syncs loads `firebase-config.js` + `net/net.js` + `cloud-sync.js`.

### Achievements

`js/achievements.js` holds every game's achievements in one list, with their names and
conditions in both languages. Records & achievements shows them on the homepage under its second tab, which carries the count and the badge last earned on this device, the admin panel shows all of them in
full (`docs/analytics/preview.html#achievements`), and a
game that has some gets a trophy first among its top bar's buttons, so the bell and the sound switch stay where they are in
every game. Each achievement has a badge drawn for it; one not earned yet shows drained of
colour. To add some to a game:

- Add its rows to `GAMES` there: its name, then in a few words how to earn it, which shows when the badge is pointed at, and under it up close (a click or tap lifts the badge to the middle of the screen). As many as the game has real feats, each one thing done, such as a boss beaten. No totals like
  "play 100 times": two devices' counts don't add up. `soon` shows one
  players cannot reach yet as an outline without its name, not counted. List them in the order a
  player meets them; each game has one row, eight in view on a
  computer and the rest behind an arrow.
- Load `css/achievements.css` and `js/achievements.js` on its page before the game's script, call
  `GameBoxAchievements.earn(game, id)` when it happens and `mount(game, () => shell.pause())` once,
  and add `won(game, ids)` to the results' message so the badges just earned show there.
- Draw `js/games/<game>/badges/<id>.svg` (120×120), from something seen in the game: its look
  should tell what was done. Sleigh Express gives bosses a shield with their face and whole nights
  a round medal of that night, from bronze up; Prime Zuma's worlds take the shape of a board with the
  largest prime met there. Check it at 88 pixels, drained of
  colour, and as an outline.
- If a feat needs several steps, keep each step beside the bests too (`AC.scores.raise`, as Prime Zuma's
  `clear_<level>`), show the player which are done, and leave those keys out of Records & achievements (`scoreGroups` in
  `js/launcher.js`). Check them again in `CloudSync.onApplied`: the last step may come from another device.
- They are stored as `ach_<id>` among the game's bests, so they sync like any best. Beam and Rune
  Stones keep their records elsewhere (`EXCLUDE` in `js/cloud-sync.js`), so theirs would not sync yet.

### Git & local dev

- Work ships to the protected `main`. If the remote has moved, `git pull --rebase`
  before pushing.

## iPhone Safari's edges

Measured on iOS 26 with the year recap (December 2026), next to WebKit's source
(`LocalFrameView::fixedContainerEdges`, `WKColorExtensionView`). The page also shows behind the
clock and behind the floating address bar, and Safari treats those two strips differently:

- A `position: fixed` box is cut off at the address bar. Safari fills the strip behind the bar
  itself: from a box that fills the screen it takes the colour once and keeps it; from a thin one
  along the bottom edge it follows changes, but in a 0.1s fade of its own, up to a frame off.
- Part of the page itself (`position: absolute` or in the flow) is drawn behind the bar like
  everything else. So a full-screen view that changes colour is part of the page, runs on about
  200px below the screen, and has one element painting the colour.
- What was scrolled past shows behind the clock. A view opened over a scrolled page covers that
  too (the recap: a box shadow 200px upwards).
- The dark fade behind the address bar is Safari's own. It goes away only where Safari fills the
  strip itself.
- Sound needs a tap, not a swipe, and a tap counts only for the page it was made on.

No desktop browser draws these strips, WebKit in Playwright included. Checks can hold the page to
the rules above; whether it looks right takes an iPhone, best with a screen recording gone through
frame by frame.

## Games

Each game has player rules. Larger games also have notes on implementation and testing.

| Game | Rules | Developer notes |
| --- | --- | --- |
| Beam | [Rules](beam/RULES.md) |  |
| Bullet Storm | [Rules](bullet-storm/RULES.md) |  |
| Colour Ladder | [Rules](colour-ladder/RULES.md) | [README](colour-ladder/README.md) |
| Darts | [Rules](darts/RULES.md) | [README](darts/README.md), [checks](darts/TESTING.md) |
| Guards | [Rules](guards/RULES.md) |  |
| Hashi | [Rules](hashi/RULES.md) |  |
| Impressions | [Rules](impressions/RULES.md) | [README](impressions/README.md), [checks](impressions/TESTING.md), [analytics](impressions/ANALYTICS.md) |
| Night Market Dash | [Rules](night-market/RULES.md) | [README](night-market/README.md) |
| Nonogram | [Rules](nonogram/RULES.md) |  |
| Patches | [Rules](patches/RULES.md) |  |
| Prime Zuma | [Rules](prime-zuma/RULES.md) |  |
| Queens | [Rules](queens/RULES.md) |  |
| Rune Stones | [Rules](rune-stones/RULES.md) |  |
| Sleigh Express | [Rules](sleigh/RULES.md) | [README](sleigh/README.md) |
| Sudoku | [Rules](sudoku/RULES.md) |  |
| Sumbreak | [Rules](sumbreak/RULES.md) | [README](sumbreak/README.md), [checks](sumbreak/TESTING.md), [tuning log](sumbreak/TUNING.md) |
| Tangle | [Rules](tangle/RULES.md) | [README](tangle/README.md), [research log](tangle/HISTORY.md) |
| Tango | [Rules](tango/RULES.md) |  |
| Trash Toss | [Rules](trash-toss/RULES.md) | [README](trash-toss/README.md), [checks](trash-toss/TESTING.md), [reasons](trash-toss/HISTORY.md) |
| Unshackle | [Rules](unshackle/RULES.md) | [README](unshackle/README.md) |
| Zip | [Rules](zip/RULES.md) |  |

When a game outgrows its comments, link its `docs/<game>/README.md` here. Keep current
behaviour in the README and measurements and abandoned attempts in `TUNING.md` or `HISTORY.md`.

## The website around the games

None of this is needed to change a game.

| Topic | Document |
| --- | --- |
| Homepage menu, dialogs, unread dots | [launcher](site/launcher.md) |
| Page transitions, startup order, renewing old tabs | [page loading](site/page-loading.md) |
| Sign-in, roles, cloud sync | [accounts](site/accounts.md) |
| Announcements | [announcements](site/announcements.md), [how to write one](announcement-style.md) |
| Player feedback and replies | [feedback](site/feedback.md) |
| Birthday ceremony | [birthday](site/birthday.md) |
| Holiday decoration | [seasonal](site/seasonal.md) |
| Year recap | [recap](site/recap.md) |
| Admin panel, statistics, popularity | [analytics](analytics/PLAN.md) |
| Online rooms | [ROOMS.md](ROOMS.md) |
| Automatic checks and GitHub runs | [CI.md](CI.md) |
| How the code was put in order on 2026-12-31, what was left alone and why (in Chinese) | [report](site/architecture-review.html) |

## Adding a new game

The launcher's **Release date** sort uses the first successful GitHub Pages
deployment that lists the game on the homepage, including WIP cards. After
that deployment, record its success timestamp and deployment ID as the game's
`released` in `js/game-catalog.js`. Renaming a game keeps it.

The launcher's **Update date** sort uses committed changes to each game's own
page, scripts, generator and stylesheet. After committing a game update, run
`node tools/update-game-dates.cjs` and include the refreshed
`js/game-update-dates.js` so the static site can show the new date.

1. **Game list**: add an object to `GAMES` in `js/game-catalog.js` and its icon there (the
   fields are explained at the top of the file; `tags` has its main kind first, one of `logic`,
   `action`, `casual`; a second one only if it is as much that; `multi` if it can be played
   together), and its key in both rules files, in the same order. Give it a `_tagline` (one short line that makes one
   curious, not how to play) and a `_body` (two sentences: what one does in it) in `STRINGS`
   of `js/launcher.js`, EN + 中. Add its drawing
   and its clip ([Drawings and clips](site/launcher.md#drawings-and-clips)).
2. **Accent colour**: set `body { --game-color: #…; }` in the game page's inline
   `<style>` (the launcher card uses the `color` of the game list).
3. **Game page** `games/<id>.html`: copy `colour-ladder.html` — topbar,
   the HUD pills **your** game needs, a `.stage-wrap` with the
   `<canvas id="stage">` + overlay, controls, and the *How to play*
   footer. Load `../js/shell-core.js`, `../js/announcement-bell.js`, `../js/site-footer.js`, `../js/arcade.js`, then `../js/games/<id>.js` (add
   `../js/firebase-config.js` + `../js/net/net.js` + `../js/cloud-sync.js` before
   the game script only if it syncs scores or goes online).
   The shared `<head>` blocks come from one place: run
   `node tools/ci/pages-check.mjs --fix` and it adds or rewrites them on every page
   (CI runs it without `--fix` and fails on any drift). They are the
   `css/page-transition.css` link (page-to-page animation), the inline script that
   hides English placeholders while Chinese is pending (`i18n-pending`), the
   `rel="expect"` render hint, `modulepreload` hints for `net.js` and its imports
   (read from `net.js` itself), `css/announcement-bell.css` and `css/site-footer.css` after `css/common.css`, and `shell-core.js`,
   `announcement-bell.js` and `site-footer.js` right before the shell. Boot the
   game with `AC.whenParsed(init)` / `PC.whenParsed(init)` rather than
   `DOMContentLoaded`; the check flags `DOMContentLoaded` listeners in `js/`.
   If the page generates a puzzle on load, never block the main thread for long:
   give the generator an `onProgress` to await (the puzzle shell passes
   `PC.progress.follow` by itself), or run it in a Worker like Sumbreak. Inside the generator, yield at the top of the attempt loop, before
   any `continue`, so rejected tries still yield. A blocked first paint freezes the
   page, leaves the progress bar static, and makes the browser skip the page
   transition (it gives up after ~4s). Only skip this for generators that are
   reliably fast (Nonogram, Zip).
4. **Game module** `js/games/<id>.js`: an IIFE that
   - registers its strings on `AC.i18n.STRINGS`,
   - grabs the canvas + its own HUD nodes,
   - builds state,
   - calls `AC.shell.create({ gameId, update, render, reset, … })`,
   - wires its own input and updates its own HUD,
   - calls `shell.gameOver({ score, win })` when the run ends.
   Canvas convention: render at a fixed logical resolution (Colour Ladder
   uses 600×760 portrait, capped/centred via a `.stage-wrap { max-width }`
   on its page) through `AC.stage.create(canvas, W, H)`, which matches the
   screen's sharpness.
5. Per-game gameplay strings stay in the game file.
6. Write `docs/<game>/RULES.md` for players, using the HTML filename without `.html` for
   `<game>`. Add a row under [Games](#games) linking the rules and any developer README.
7. Register the game's checks in `tools/ci/checks.mjs` so CI runs them.
8. **Plays and statistics**: load `../js/site-analytics.js` with
   `data-analytics-page="<id>"` in the page's `<head>`, start a run with it as play begins (both
   shells do; it is also what puts the game under Continue on the homepage), and list the game in
   `js/game-catalog.js`, in `statsPages()` in
   `firestore.rules` and in the `plays` rule of `database.rules.json`, all in the same
   order (ids with `_` for `-`). `tools/analytics/check.cjs` and
   `tools/analytics/plays-check.cjs` fail if any is missed. Both rule files only take
   effect once published in the Firebase Console
   ([analytics](analytics/PLAN.md)); until then the game's counts are refused.
9. **Optional**: a game that belongs to a holiday can wear it out of season
   (`data-default-season`, see [Seasonal decoration](site/seasonal.md)).

### WIP gating (the `wip` flag)

A game with `wip: true` stays listed in the launcher, always last under the "In progress"
heading, whatever the sort or filter, with a small barrier on its icon. Administrators and VIPs can
open it from the launcher. Other visitors see the WIP dialog. Removing the flag
releases a game to everyone. Direct game files remain publicly served by GitHub Pages.
Every `games/` page on the launcher, WIP or not, must already have its play counter
and statistics entries (step 8 of [Adding a new game](#adding-a-new-game)); CI checks it.

## Logging

No debug URL flags or cheat console remain. The only arcade logging left is
defensive `console.warn` in `js/shell-core.js` (storage read/write + i18n
subscriber failures) plus `[duel]` / `[lobby]` network warnings in the online games.
Tool pages for the puzzle generators are in [DEBUG.md](DEBUG.md).

## Run locally & deploy

```powershell
python -m http.server 8000   # then open http://localhost:8000
```

A push to `main` deploys both sites by itself ([README](../README.md#deploy)). No build step;
all paths are relative.
