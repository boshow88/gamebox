# Developer notes

How this collection is put together, the conventions to follow, and how
to add another game. For per-game *rules* see [`rules.md`](rules.md).

> **Scope.** Shared development conventions, launcher/account features and game
> implementation notes. The **Arcade engine** is `js/arcade.js`
> (`window.ArcadeCommon`); the **Puzzle engine** is `js/puzzle.js`
> (`window.PuzzleCommon`). Shared base + both themes live in `css/common.css`
> (scoped under `[data-theme]`); arcade page chrome is `css/arcade.css`.
> See [repository conventions](CONVENTION.md) for organization/refactoring,
> [Shared conventions](#shared-conventions) for engine/UI behavior, and
> [`DEBUG.md`](DEBUG.md) for dev tools / logging.

## Documentation ownership

The [ownership map](CONVENTION.md#documentation-ownership) identifies the maintained
home for each topic. The [refactoring method](CONVENTION.md#focused-refactoring-workflow)
also applies to JavaScript and tools. This file owns engine/UI conventions and
implementation details; update the existing owner instead of adding phase reports.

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
css/common.css               Theme tokens (both themes, scoped under [data-theme]) + toast
css/launcher.css             Launcher-only hub styles
css/arcade.css               Arcade game-page chrome: topbar, HUD pills, stamina bar,
                             controls, canvas stage, start/pause/over overlay
js/shell-core.js             GameBoxCore — plumbing both shells share: storage, i18n,
                             icons, audio synth, toast, rng, whenParsed
js/arcade.js                 ArcadeCommon — all shared arcade plumbing (see below)
js/launcher.js               Game manifest (GAMES) + tags + render/filter + account UI
js/net/net.js                Firebase room layer (window.ArcadeNet)
js/net/rooms.mjs             Shared configurable matchmaking and room sessions
js/net/rtdb-rooms.mjs        RTDB transport (deployment: docs/ROOMS.md)
js/net/rtdb-values.mjs       Lossless RTDB encoding for logical JSON values
js/net/room-lobby.mjs        Shared room lobby DOM and action layout
css/room-lobby.css           Shared responsive lobby styling
js/cloud-sync.js             Cross-device high-score sync (window.CloudSync)
js/birthday.js               Birthday eligibility, homepage entry and first-entry routing
js/birthday-cake.js          Local directional wind/candle interaction
js/birthday-settings.js      Optional manual birthday account settings
css/birthday-settings.css    Account settings modal styling
js/games/birthday.js         Bilingual birthday-only ceremony and replayable candle game
css/birthday.css             Birthday ceremony and homepage entry visuals
js/recap.js                  Year recap: open dates, one year's numbers, year-end snapshot, launcher banner
js/games/recap/              Recap page: story.js (all wording, pure), card.js (share picture), game.js;
                             overlay.js floats it over the home page or the admin panel (css/recap-overlay.css)
css/recap.css, css/recap-entry.css  Recap page and its launcher banner
css/seasonal.css             Holiday chrome for every page (light string, hats); loaded by shell-core
js/christmas.js              Launcher-only Christmas banner and falling snow
css/christmas.css            Launcher-only Christmas theme and banner
js/games/sleigh/             Sleigh Express simulation, bosses, models, WebGL view and entry
                             (docs/sleigh/)
js/games/night-market/       Night Market Dash: course (the road), street, render (WebGL), ui, assets,
                             hud and entry (docs/night-market/); css/night-market.css
js/games/colour-ladder.js    Small game entry with logic + Canvas 2D rendering
js/games/unshackle/         Larger subsystem split into engine, view and game
js/games/sumbreak/           Sumbreak rules, exact solver, human reasoning and view
                             (generator: js/generators/sumbreak.js)
docs/rules.md                Player-facing rules
docs/DEV.md                  This file
```

## `ArcadeCommon` surface (`js/arcade.js`)

| Namespace | What |
| --- | --- |
| `storage` | `readJSON` / `writeJSON` / `storageKey` — namespaced `localStorage` (prefix `arcadeGames`). |
| `prefs` | `get(game)` / `set(game, patch)` — per-game preferences. |
| `scores` | `best(game, mode)` / `submit(game, mode, score, meta)` / `resetIfStale(game, epoch)` — per-(game, mode) high scores + a recent-runs ring buffer. |
| `rng` | `make(seed)` (mulberry32) + `int` / `float` / `one` / `shuffle`. |
| `math` | `clamp`. |
| `format` | `score(n)` (thousands). |
| `icon(name)` / `icons.render(root)` | Inline Lucide-subset icons; fills every `[data-icon]` placeholder. |
| `i18n` | EN/中 strings, `t(key, ...args)`, `setLocale`, `subscribe`, `translateNode`, and the mutable `STRINGS` table. |
| `toast` | One shared bottom-centre notice: `toast.show(text, ms)`. |
| `input.keyboard(opts)` | Window-level key state + edge (`onPress`) callbacks. |
| `loop.create(opts)` | Fixed-timestep rAF loop (accumulator). |
| `audio` | WebAudio blip synth. `play(name)`; `unlock()`; `isMuted` / `toggleMuted`. |
| `shell.create(opts)` | Lifecycle + overlay + loop glue (below). |

### The shell

`shell.create(opts)` owns the state machine
`idle → playing → paused → over`, the fixed-timestep loop, the
start/pause/over overlay, and the Pause / Restart / Sound buttons and
their keyboard shortcuts. The game supplies `update(dt)` / `render()` /
`reset()` and calls `shell.gameOver({ score, win, meta })` when the run
ends. It intentionally knows nothing about the game's own HUD.

Config keys: `gameId`, `mode()` (leaderboard bucket), `scoreEpoch` (one-time
score reset — see below), `step`, `preventKeys`, `update`, `render`, `reset`,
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
launcher's records list it too, so give it a label in `REC_SCHEMA` in
`js/launcher.js`, and a `value(number, key)` formatter if the bare number would mean
nothing to a player. Sleigh Express keeps `reach1` to `reach4` (one per night) this way
to decide where a night may start, and its achievements as `ach_<id>` (1 once earned);
the launcher lists only the achievements earned (it keeps no score, `canRecord` false,
and the launcher hides its old bests and its starting-point records). Renaming or reshaping such a record later takes a CloudSync record
migration (`MIGRATIONS` in `js/cloud-sync.js`, as Sleigh Express's `cleared` →
`reached` → `reach1`), timestamped before its deploy so stores already marked as migrated
still run it.
Restart asks before it throws a run away; see
[Asking before progress is lost](#asking-before-progress-is-lost).

**Resetting everyone's high scores once**: set `scoreEpoch` to an integer in
`shell.create` (we just use the date, e.g. `20261009`). Each save is stamped
with the epoch it was written under; bump `scoreEpoch` whenever a mechanics
change invalidates old scores, and every returning player's next load wipes
that game's bests exactly once, then stores the new epoch. Leave it unset to
never auto-reset. (Manual one-off: `ArcadeCommon.scores.resetIfStale(game, epoch)`.)
A signed-in player's cloud bests (CloudSync) are the source of truth and re-seed
after a local wipe, so bumping the epoch only resets device-local / guest scores —
clear `profiles` too if you really mean to reset accounts.

DOM ids the shell looks for (all optional): `#overlay`,
`#overlay-badge`, `#overlay-title`, `#overlay-message`, `#overlay-btn`,
`#overlay-hint`, `#pause-btn`, `#restart-btn`, `#sound-btn`, `#best`.

Global shortcuts: `Space`/`Enter` start from idle/over, `P`/`Esc` pause,
`R` restart (to the ready screen if `restartToReady`), `M` mute.
Switching tabs mid-run auto-pauses.

### Online rooms

Beam and Rune Stones use `ArcadeNet.rooms.create(options)` for configurable
membership, seats, readiness, starts and room subscriptions. `rooms.lobby()` renders
their common lobby layout using game-supplied text, badges and actions.
Both use guest readiness, host-controlled starts and same-room rematches; their
different departure policies live in each game's configuration. See
[`ROOMS.md`](ROOMS.md) for the API, policy comparison, RTDB deployment and
Firestore room retirement. Test commands live in [DEBUG.md](DEBUG.md#room-checks).
Rooms use RTDB exclusively.
Authentication, account records, admin settings and feedback remain unchanged.

### i18n conventions

- `data-i18n="key"` sets `textContent`; keys ending in **`Html`** set
  `innerHTML` (may contain markup / `[data-icon]`).
- `data-i18n-title` / `data-i18n-aria-label` handle those attributes.
- A game registers its strings by mutating
  `ArcadeCommon.i18n.STRINGS.en` / `.zh` at load time (top of the game
  file, synchronously) — before the DOM-ready translate pass.
- Dynamic text subscribes with `ArcadeCommon.i18n.subscribe(cb)`.

## Shared conventions

Both engines share these conventions; cross-cutting fixes must be kept in sync
in `js/puzzle.js` and `js/arcade.js`.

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
    Trash Toss's *New game*, the Restart in Sleigh Express's pause menu.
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

Both shells therefore run a small JS guard that cancels the quick second
`touchend` (killing the zoom and its synthesised click) and re-dispatches a real
`click` so buttons/cells still fire:

- `js/puzzle.js` — scoped to `#board` (SVG or canvas).
- `js/arcade.js` — at the document level (covers the canvas stage, HUD and overlay
  buttons).

Unshackle also guards its numeric piece controls and serving plate locally in
`js/games/unshackle/game.js`, with explicit `touch-action: manipulation` on the
tray and buttons. Each area has independent tap state. The delegated guards
survive new puzzles and replaced plate contents, ignore drags and multi-touch,
and use `button.click()` so disabled pieces cannot be activated. Empty plate
places also suppress double-tap zoom without dispatching a click to the board.

**If you add a new shell or a standalone interactive page, add the same guard.**
Keep the two copies in sync.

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

- **DOM icon registries** (`js/launcher.js`, `js/puzzle.js`, `js/arcade.js` → their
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

### Accounts & cloud sync

Sign-in is **Google-only**, via `ArcadeNet` (`js/net/net.js`), surfaced globally on
the launcher. One shared engine — `js/cloud-sync.js` (`window.CloudSync`) — does
everything; it loads on the launcher and every arcade game (right after `net/net.js`).

- **Cloud is the source of truth for an account; the live keys are a working copy.**
  Only the **guest** identity is cached locally (a single "guest drawer"). On sign-in
  CloudSync stashes the guest's live records, **clears the live keys** (so guest
  scores can't bleed into the account), then pulls the account from the cloud; on
  sign-out it brings the guest drawer back. Accounts are never mirrored to a local
  drawer. Signing in on the launcher syncs **all** games at once.
- **Descriptors** (in `cloud-sync.js`) define each record family: how to read/write
  its slice of the game's own localStorage, how to merge two record objects (per
  field **max** for scores, **min** for ranks/rounds), and how it maps to the profile
  doc. Everything nests under `games.<id>`: generic high scores
  (`games.<game>.bests[<mode>]`), Beam ranks (`games.beam.ranks[<notch>]`), Rune
  Stones Sandbag (`games.rune-stones.sandbag[<level>]`).
- Sync only **monotonic bests** (a max or a min). Cumulative counts (plays, wins)
  stay device-local — they don't merge cleanly.
- **Guest → account** is a per-game **claim** (move, not copy), offered only at the
  moment of signing in and only for games the account doesn't have yet but the device
  does. Accepting merges just those games in, pushes, and drops them from the guest
  drawer; games the account already has are left in the drawer untouched. Because
  "already has the game" is the gate, a game is claimable into a given account **at
  most once**. Declining or ignoring the prompt just waits until the next sign-in.
- Games stay out of it — they just `CloudSync.onApplied(repaint)` and call
  `CloudSync.sync()` after writing a new best. Everything is guarded, so **guests and
  offline play are unaffected**.
- A game that syncs must load `firebase-config.js` + `net/net.js` + `cloud-sync.js`,
  and `firestore.rules` must allow `profiles/{uid}` for its owner.
- **Sign-in needs an authorized https domain.** Google OAuth uses a **popup on every
  platform** — a full-page redirect would need the app and Firebase's `authDomain` to
  share an origin, which GitHub Pages can't do, so browsers' cross-site storage
  partitioning silently drops the redirected session. It only works on a domain in
  Firebase's *Authorized domains* over https — i.e. `localhost` or the deployed site.
  A phone hitting a LAN-IP `http` dev server **can't** sign in (the popup flashes and
  vanishes); test sign-in on the deployed site or an https tunnel.

### Git & local dev

- Shell commands here are PowerShell: chain with `;`, not `&&`.
- Work ships to the protected `main`. If the remote has moved, `git pull --rebase`
  before pushing.

## Launcher menu (drawer)

The ☰ menu is the left `#drawer` in `index.html`, driven by `openDrawer` /
`closeDrawer` in `js/launcher.js`. On touch devices a right swipe anywhere on the
page pulls it out and a left swipe on the drawer or scrim pushes it back; it tracks
the finger and settles by distance (35% of its width) or flick speed. Swipes that
start on form fields, open modals (`.wip-gate`), horizontally scrollable strips or
anything marked `data-no-swipe` are ignored, so add that attribute to any future
sideways-scrolling or draggable widget on the launcher. The closed drawer is
`inert` and `aria-hidden`. While open, Tab stays inside it and closing returns
focus to its opener. Every launcher dialog is built on
`openDialog(card, opts)`, and behaves the same way: focus moves in, Tab stays
inside, Esc and a backdrop click close only the topmost, and focus goes back to the
opener. `openModal(title, { tall })` (records, members, the feedback inbox, announcements,
birthday settings) adds a titled card with a close button; `confirmCard(...)` builds
the message + two-button card used by the WIP gate, feedback composer and claim
prompt. Build new dialogs on these rather than by hand. On touch devices the page behind an open drawer or dialog doesn't scroll.
Menu entries open their dialog on top of the drawer, which stays open behind it.
Closing the dialog lands back in the menu with focus on the entry, so you can open
another; Back closes the dialog first, then the menu. The `MENU` table in
`js/launcher.js` lists launcher-owned labels and actions alongside the admin
entries, which appear after account verification. Feedback and announcements
own their entries' labels and actions.

Back (Android button, browser ←) closes the topmost overlay instead of leaving the
page. While the drawer or any dialog is open, one `{ gameboxOverlay: true }` history
entry sits on top; closing from the UI pops it again. New launcher dialogs get this
for free through `openDialog`. The drawer, the only overlay not built on it, calls
`overlayOpened(close)` when shown and `overlayClosed(close)` when closed. Code
that navigates away from an open overlay uses `leaveTo(href)` (which replaces the
overlay entry). Same-origin `<a>` links
inside an overlay are routed through `leaveTo` automatically. All of this is off
when the launcher runs inside an iframe, because frames share one history.

Dialogs fade in, and the card rises slightly as it appears. Closing goes through
`dismissOverlay(ov)`, which removes the real overlay at once, so `isConnected`
checks and stacking see the dialog close immediately. The inert exit copy stays
inside `<body>` to inherit its typography and preserves live select values and
scroll positions. It is `aria-hidden` and has no ids, `data-*` attributes, or
`.wip-gate` class. Menu and dialog buttons shrink slightly while
pressed (`scale`), and their hover styles apply only on devices that hover, so they
don't stick after a tap. The card takes initial focus for titled dialogs and the
feedback composer. Confirm prompts can place focus on a button through `openDialog`.

List dialogs pass `tall` to keep the card height stable while loading, filtering
or refreshing. The feedback inbox keeps the previous page visible while loading,
dims it after 120 ms, and announces the loading state through a visually hidden
status. Its tab buttons stay mounted and update `aria-pressed`.

Moving between pages (homepage ⇄ a game, including Back) animates through
cross-document View Transitions in `css/page-transition.css`, which every page
links. The old page sinks and fades, and the new one rises in. It's pure CSS:
browsers without support just navigate as before, and it's off under
`prefers-reduced-motion`.

Startup doesn't wait on the network layer. `launcher.js` `boot()`, the shells'
i18n bootstrap (`js/shell-core.js`) and every game's own boot run when
`readyState` turns `interactive`, not at `DOMContentLoaded`. Games boot through
`AC.whenParsed(init)` / `PC.whenParsed(init)`. By then every classic `<script>` at the end
of `<body>` has run and registered its strings, but `DOMContentLoaded` would also
wait for the `js/net/net.js` module and its imports. Pages that load `net.js`
`modulepreload` it and its three static imports, so they download together instead
of one after another. Auth and Firestore still announce themselves via the
`arcade-auth-ready` and `arcade-net-ready` events, so early code must listen for
those rather than expect `window.ArcadeNet` to be set.

Pages are built before they're shown. Each page's head has
`<link rel="expect" href="#document-parsed" blocking="render">`; the id is
deliberately absent. Chromium holds the first paint until the document is fully
parsed: by then the end-of-`<body>` scripts have translated the page, rendered the
icons, injected the sound toggle and drawn the game. So a slow first load shows the
previous page (then the transition) instead of half-built HTML that jumps. Other
browsers ignore the hint. For them, `css/page-transition.css` reserves a
zero-specificity 1em box for each not-yet-rendered `[data-icon]`, and the
`i18n-pending` guard hides untranslated text.

On a fresh visit (not when returning from a game, which the page transition
already covers), an inline script in `index.html` adds `<html class="intro">`. While that class is
present, the header, search bar, tags and game cards rise in one after another,
using only opacity and translate, so layout and measured sizes don't change.
`boot()` removes the class after 1.5s, so later re-renders (search, tag or language
changes) don't replay it. The birthday entry and the feedback notice ease in whenever
they're unhidden. All of this is off under `prefers-reduced-motion`.

The launcher rebuilds the tag chips when their localized labels change. Tag and
language changes update the DOM synchronously, and `animateHome` animates the
resulting card movements with the Web Animations API when motion is enabled.
Game pages update language immediately. Their Menu, sound and language
controls share a 32px height, with the border and background defined in
`css/common.css`. Narrow layouts can tighten horizontal padding.

## Shared unread indicators

`js/notifications.js` owns an in-memory unread tree and DOM bindings;
`css/notifications.css` renders shared corner dots without changing button padding
or dimensions. The launcher creates one hub and passes it to feature controllers.
It binds the menu button once to the aggregate `menu` node. Features never toggle
that button directly. The menu dot is 12px; other corner dots are 9px, with a dark
outline. Labels include unread counts for assistive technology.

The hub has no Firebase dependency and does not decide when content is read.
Each feature owns its persistence, permissions and read policy, and publishes a
count. A parent's count is the sum of its children; its dot stays lit while any
descendant is unread. Multiple controls may bind to one source without counting
those items again. Each logical unread item should be published by one source.

```js
// A feature controller uses the hub passed by the launcher:
const announcements = notifications.source('announcements', 'menu');
const unbind = notifications.bind(announcementButton, 'announcements', state =>
    'Announcements' + (state.unread ? ' · ' + notifications.describe(state) : ''));
announcements.publish(3); // lights both this entry and the shared menu
announcements.publish(0); // unread feedback can still keep the menu lit
// On teardown: announcements.dispose(); unbind();
```

`source(id, parent)` returns a publisher with `publish(count, { atLeast }?)` and
`dispose()`. Lower-bound counts propagate (20+ replies plus one announcement
becomes 21+ notifications). Source replacement invalidates the older publisher;
cycle/reparenting attempts are rejected. `bind(element, id, label)` should run
after attaching the element; it returns an unsubscribe function. Disconnected
elements are pruned on refresh. `refresh()` also updates localized labels.

The launcher calls `setScope(uidOrNull)` before notifying feature controllers of
an account change. This clears counts and invalidates old publishers. Controllers
must acquire a new publisher for the new scope, so old asynchronous callbacks
cannot relight or clear another account's notifications. Both the feedback and
announcement controllers use this hub; their persistence policies remain separate.

## Account startup and permissions

`js/net/net.js` starts Firebase App/Auth and Firestore downloads concurrently.
It publishes `window.ArcadeAuth` and `arcade-auth-ready` as soon as Auth initializes;
identity restoration and the launcher account UI do not wait for Firestore or
rooms. `ArcadeAuth.authState()` returns `loading`, `ready` or `error`; `currentUser()`
returns a user or null for compatibility, so callers needing a confirmed identity
must use `onAuth(callback)`. Its return value unsubscribes. Initialization failure
still publishes an `ok:false` facade; later Auth errors emit `arcade-auth-error`.

Auth uses `getAuth(app)` with the SDK's default IndexedDB/localStorage/sessionStorage
fallbacks and popup resolver. Its early popup communication setup on Safari/iOS
must be preserved, including for Home Screen Web Apps. Google uses popup sign-in
on all platforms. Existing persistence keys are retained. Guest fallback waits
for initial Auth restoration and reuses an existing session, so an early online/feedback action cannot replace Google
with an anonymous account. The display-only `gamebox:account-name` hint is retained. See
[Firebase's dependency initialization reference](https://firebase.google.com/docs/auth/web/custom-dependencies).
The 2026-11-17 iPhone A/B test found that the deferred resolver initialization
introduced in `6897781` left Home Screen login pending, while default initialization
completed Google sign-in. Keep the independent Auth facade, concurrent Firestore
download, lazy room loading and permission guards; only the Auth dependency
initialization needed to return to SDK defaults. This restores platform preparation
and may add Auth startup work; the fake-SDK delay checks are not a measurement of
real iPhone latency. The temporary A/B module, panel and switching logic were
removed after diagnosis. The obsolete `gamebox:auth-ab-test:v1` key is deleted on
startup without clearing authentication or game data.

The homepage sign-in button starts the SDK call directly from the user's click.
Busy state survives redraws. Popup errors show translated feedback. After 60
seconds in the foreground without a result, it offers manual retry and reload;
going to the background clears this timer, and returning starts a fresh minute,
so Google account selection/MFA does not consume the foreground wait. This is a
UI recovery timer, not an SDK cancellation or a change to authentication state.
Late real Auth updates still succeed, and obsolete popup promises cannot clear
a newer attempt. Real account state, never a timer, decides whether to show sign-out.

The launcher's head preloads the App/Auth modules; keep their pinned version in
sync with `SDK` in `net.js`.

Firestore services publish `ArcadeNet` and `arcade-net-ready` separately. Existing
profile/feedback/announcement consumers use this event. A Firestore download
failure does not replace an already available `ArcadeAuth`. Room code and the
RTDB SDK load only after `await ArcadeNet.rooms.ready()`; see [ROOMS.md](ROOMS.md).

Role checks (`isAdmin`, `isVip`) and `registerMember` share one server-verified read
of the account's own `members/{uid}` entry per Auth lifetime. Successful results are
reused; transient errors discard the failed promise and remain retryable. A server
`permission-denied` result (an unverified email) grants no role.
`isAdmin({refresh:true})` starts a fresh read for an explicit retry. Auth
transitions invalidate cached reads and stale results.
No browser storage hint grants administrative access; Firestore Rules enforce
actual database authorization.

The launcher maintains permission state separately from account rendering, so
language and score redraws neither query membership nor hide verified controls.
An unknown identity displays a restoration status. The header may show the last
confirmed avatar from local storage while Auth restores the session. An early WIP
click opens a cancellable access check, keeps its destination, and continues once an
administrator or VIP is confirmed. Network errors offer retry. After 12 seconds the pending action stops automatic
navigation and requires retry; account changes cancel an existing action.

## Announcements

`js/net/announcements.mjs` exposes the public board and admin publishing API through
`ArcadeNet.announcements`. `js/announcements.js` owns the bilingual board/editor;
`css/announcements.css` uses the shared modal shell. The drawer has a public
Announcements entry and an admin-only Manage announcements entry.

Admin editors provide Traditional Chinese and English title/body fields, an
important badge and an optional game selector. At least one complete language
pair is required; missing translations fall back to the other language. Titles
are bounded to 120 characters and each body to 6000. Content uses plain text;
game links resolve only against the local game manifest. Announcement text cannot
supply HTML or arbitrary link targets. Important is a visible label, not a forced
popup or a separate notification channel.

Each `announcements/{id}` stores `title` and `body` language maps, optional `game`,
`important`, `published`, a monotonically increasing `revision`, immutable
`createdBy`/`createdAt`, `updatedBy`/`updatedAt`, and nullable `publishedAt`.
Only verified-email admins may write. Everyone may read published posts, including
signed-out visitors; draft reads and the unfiltered admin list are admin-only.
Lists are bounded to 20 per page (server rules cap at 50).

Save draft does not notify players. Publishing or editing a published post
atomically updates both the post and `announcement_meta/index`, whose public
`versions` map contains only active post IDs and revisions. Rules require the
published document's revision to match that index in the same commit. Withdrawing
to draft removes its index entry in that transaction; draft-only edits never
write the public index. Published posts must be withdrawn before deletion.
Editors compare their captured revision, rejecting stale saves. First publication
and republication receive a server `publishedAt`; edits while published retain
their order but notify readers again. The index caps active posts at 1000.

The homepage watches only this one small index document. It reads full post
documents on explicit board opening/pagination. Background tabs unsubscribe;
foreground return reconnects. The index drives the `announcements` notification
source under `menu` independently of feedback. Expanding a post acknowledges that
specific revision; opening the list alone does not. Live index changes update dots,
while the open list uses its Refresh button to fetch updated article content.

The public toolbar also offers Mark all as read. It captures the currently known
unread ID/revision pairs, including posts beyond the loaded page. For an account,
`CloudSync.saveAllAnnouncementReads` reads the version index and own profile in one
transaction and merges matching markers in at most one profile write. A new post
or revision published after the click is excluded; stale markers cannot overwrite
newer ones. It does not fetch each article or modify feedback notifications.
Visitors persist the captured markers in their browser without a Firebase write.

Signed-in read markers live in `profiles/{uid}.announcementReads` as ID/revision
pairs, reusing the normal CloudSync profile read. `CloudSync.saveAnnouncementRead`
uses a transaction to verify the latest public revision and merge a marker without
overwriting scores, birthday or other markers. Older-view acknowledgements cannot
clear a newly published revision. Metadata cache updates guard account changes
and late reads. Read markers are loaded from the cloud at normal profile sync;
another device's acknowledgement is reflected on its next profile sync/reload,
rather than adding another permanent profile listener.

Visitors keep read markers under `gamebox:announcements:guest-reads` in this
browser's localStorage, with no profile reads/writes. Storage events update other
guest tabs; unavailable storage falls back to memory for the current visit.
Clearing browser storage resets those markers. Guest markers do not migrate into
a Google account; the signed-in account uses its own cloud markers.

Before deploying the feature, publish the full updated `firestore.rules`, and add
the collection-scope `announcements` composite index: `published` Ascending,
`publishedAt` Descending. It is included in `firestore.indexes.json`; preserve the
existing feedback indexes. The CLI command in
[feedback deployment](#publish-feedback-rules-and-indexes) publishes both sets.
There is no data migration or RTDB change. The admin UI creates documents when
used; implementation does not seed or publish real announcements automatically.
Checks and the two-role acceptance flow are in [DEBUG.md](DEBUG.md#announcement-checks).

## Feedback ownership, replies and notifications

`js/net/feedback.mjs` owns the Firestore operations, injected with the Firebase SDK
and current user. `ArcadeNet.feedbackBox` exposes `send`, `listMine`, `listAdmin`,
`listUnread`, `watchUnread`, `listAdminUnread`, `watchAdminUnread`, `markAdminRead`,
`reply`, `markRead`, `setResolved` and `remove`.
`ArcadeNet.feedback(data)` remains the submission entry point. `js/feedback.js`
owns the account/admin inbox UI and notification lifetime; `css/feedback.css`
extends the launcher's modal styling. Messages are rendered with `textContent`.

Each `feedback/{id}` document keeps the immutable original submission (`uid`,
`text`, `at`, account metadata and optional `kind`/`game`), plus:

| Field | Meaning |
| --- | --- |
| `resolved` | Admin-only handled flag; missing is treated as false |
| `reply` | Latest admin response: `{ text, by: adminUid, at: serverTimestamp }` |
| `replyVersion` | Integer revision, starting at zero; each admin response increments it |
| `unread` | Set true by a reply, cleared only by its submitting account after viewing |
| `adminUnread` | New submission awaiting any admin's first view; independent of handled status and player reply unread state |

This is a submission with one replaceable admin response, not a chat archive.
The admin editor says that only the latest response is retained. Updating it
notifies the player again without changing handled status. Legacy submissions
with a valid original UID remain visible; their first response initializes the
new fields. Anonymous submissions remain accepted but have no account history,
reply notifications or automatic transfer to a Google account.

Security is enforced by `firestore.rules`, not visibility of admin buttons.
Create rules pin UID/email/anonymous status to the authenticated identity, bound
text to 2000 characters, require a server timestamp and reject unapproved fields,
pre-filled replies and notification/status forgery. A signed-in account may read
only its own submissions and change only `unread` from true to false. Admins may
read all, mark handled, replace the reply or delete; they cannot rewrite original
submissions. Administrators are verified-email accounts whose `members/{uid}` role is `admin`.
Lists require a limit no greater than 100. Owner queries include the exact UID;
Firestore rules are not result filters.

Admin cards separate author/date, status/category/game badges and submission text.
Each card has one native `details` reply editor, collapsed by default, with a
replied/no-reply indicator. Expanding and folding preserves an unsent draft.
Saving folds the editor and returns focus to its summary; the latest response
remains available when reopened. Player reply expansion and read acknowledgement
keep their existing behavior.

An admin response uses a transaction with the editor's captured `replyVersion`.
Another admin's newer response rejects a stale save. Read acknowledgement also
uses a transaction and captured version; viewing an old response cannot mark a
newer one read. Opening the inbox alone does not acknowledge anything: the player
must expand the response. Signing out or changing account closes feedback views,
clears notifications and discards delayed old-account results.

Only the homepage watches unread items (`uid == currentUid`, `unread == true`,
limit 20). The badge displays `20+` when that bounded page is full. Feedback
publishes its count to the shared hub's `feedback` child of `menu`, driving dots
on the menu button, My feedback entry, Unread replies
tab and individual unread reply summaries. Opening a menu or list does not clear
these indicators; successful read acknowledgement clears the corresponding reply,
and the listener clears feedback's outer dots only when no unread replies remain.
Other sources can still keep the menu lit. The indicators reuse the same
subscription and add no queries or writes. Listener failures retain the last
known indicators alongside the error message; account changes clear them immediately.
Background pages unsubscribe; foreground return reconnects. There is no polling, email,
browser push or OS permission request. Notifications persist in Firestore until
read and appear on later homepage visits. History loads 20 items per explicit
page; admin history loads 50. Unread refresh loads the next current unread batch.
Other game pages initialize the service but do not subscribe to feedback.

### Admin submission notifications

After the launcher's existing verified-admin check succeeds, `setAdmin(true, uid)`
enables a separate `feedback-admin` source under `menu`. It drives the Feedback
inbox entry and New submissions tab, without affecting announcement management or
the admin roster. Ordinary accounts never start the admin listener. Account changes
and stale admin-check/listener callbacks cannot restore another account's source.

New submissions, including anonymous ones, set `adminUnread: true` in their original
create operation. Only an admin can clear it; clients cannot submit it as false,
and nobody can reset it to true after acknowledgement. Admins **share** this queue:
viewing a submission once clears its notification for every admin. This is an
inbox triage marker, not a personal per-admin reading history. `resolved` remains
an independent workflow decision; replies do not implicitly change either flag.

The homepage watches `adminUnread == true`, limited to 20 documents; a full batch
reports `20+`. New submissions uses the same bounded filter, with cursor pagination
in Firestore's default document order. All feedback retains chronological history
and 50-item pages. Both the listener and filtered list use the standard single-field
index; no additional composite index is required. An item leaving a full listener
batch must not be assumed read: it may have been displaced by another pending item.

Opening the menu or loading the list does not bulk-acknowledge posts. The submission
text must intersect the modal's scroll viewport for 500ms, or the admin must focus
or interact with that card. Offscreen posts retain their markers. Without
IntersectionObserver, card interaction still acknowledges the post. Closing the
modal, backgrounding, or changing identity cancels pending view timers. An
acknowledgement performs one idempotent field update, without a preliminary
document read. Duplicate concurrent views are harmless. Failed writes retain the
marker; listener failures retain known outer indicators and offer Refresh in the
inbox. Background pages unsubscribe and reconnect on return, with no polling.

Publish the updated rules **before** serving the new sender. Legacy documents and
already-open older senders may lack `adminUnread`; they remain in history but are
not backfilled as new notifications. No migration or bulk write is needed.

### Publish feedback rules and indexes

A Pages deployment does not publish Firestore configuration. Before publishing
the website, publish the complete `firestore.rules` and the indexes in
`firestore.indexes.json`. Existing data does not need a migration. RTDB rules do
not change. With an authenticated Firebase CLI:

```powershell
firebase deploy --only "firestore:rules,firestore:indexes" --project games-7e19b
```

Alternatively, publish `firestore.rules` in **Firestore Database > Rules**, then
create these **collection-scope** composite indexes on collection `feedback` in
**Firestore Database > Indexes**:

- `uid` Ascending, `at` Descending (account history).
- `uid` Ascending, `unread` Ascending (notification query).

Wait until the indexes are enabled before the two-account acceptance check in
[DEBUG.md](DEBUG.md#feedback-checks). The standard Firebase client API key is not
a secret or an admin credential. These controls isolate access; they do not add
server-side spam throttling or prevent a legitimate account from creating many
submissions. That pre-existing abuse/billing concern would need a separate policy.

## Birthday personalization

The launcher menu's **Personalization** dialog lets a signed-in account manually
set an optional month/day or delete the date. Saving a birthday is sufficient;
there is no separate enable checkbox. Google is used for normal sign-in only;
no birthday scope, People API or extra OAuth setup
is involved. The dialog does not announce or link to the candle ceremony.

Profile metadata lives alongside scores in `profiles/{uid}`:

| Field | Value |
| --- | --- |
| `birthday` | `{ month: 11, day: 3 }`, or null when deleted |

Administrators can't read the date. The launcher copies only whether one is set, as
`members/{uid}.birthday` (true or false), which the admin panel shows.

Only `birthday` is read or written by this feature. The earlier experimental
`birthdayEnabled` and `birthdayUpdatedAt` fields are unused and are not cleaned
up automatically; they may be removed manually from the test profile.

Only a map containing integer `month` and `day` fields is accepted. Strings and
maps containing a year are unsupported; no automatic data migration is performed.
Saves replace the whole birthday field. February 29 matches only an actual leap
day; invalid month/day pairs do not qualify. Dates and midnight use the device's
local calendar. Existing owner-only Firestore profile rules suffice.

`CloudSync.onProfile` reuses the normal profile read. Opening settings adds no
read or write; explicit save/delete uses one targeted metadata write and notifies
subscribers without rereading. Late reads cannot overwrite acknowledged settings,
and account transitions discard old read/save results from the new account UI.

The homepage entry and `games/birthday.html` are available only on a signed-in
account's birthday. There is no anytime/practice route or query flag
that bypasses this eligibility check. The first eligible homepage visit that day
automatically opens the ceremony after any settings/claim dialog closes. Later
visits remain on the homepage with a repeat-entry banner. Midnight or sign-out
removes the active ceremony and cancels pending completion UI.

Daily markers are local to the browser origin, account and local calendar date:

- `gamebox:birthday:entered:<uid>:YYYY-MM-DD`: written before automatic navigation
  or on manual/direct entry, preventing repeated automatic redirects that day.
- `gamebox:birthday:completed:<uid>:YYYY-MM-DD`: written when all candles are out;
  changes the banner/notice to acknowledge completed proceedings and allow repeats.

Both markers are written to localStorage and sessionStorage, and either copy
counts. Changing the birthday does not clear them; a new local day uses new keys.
Old keys are currently retained but ignored. These flags never write to Firebase.
For manual verification and first-entry resets, see [DEBUG.md](DEBUG.md#birthday-checks).
The ceremony keeps its bilingual formal register, pointer/keyboard controls,
mobile scroll cue and brief finished-cake pause; detailed mechanics live in
`js/birthday-cake.js` and its checks rather than a duplicate feature manual.

## Tabs left open

A tab can stay open for weeks, and a tab Chrome unloaded to save memory, or restored
after a restart, runs the files it kept without asking the site. So `keepCurrent` in
`js/shell-core.js` (the launcher and every game page) compares the page's own
`document.lastModified` with the `Last-Modified` the site answers now: GitHub Pages
stamps every file with the deploy time (its servers differ by seconds, so under a minute
counts as the same deploy), and there is no version number to raise. It asks
when a page opens, when someone comes back to it and every 30 minutes, at most once per
ten minutes for the whole browser.

An old page renews its scripts and styles and reloads: at once if nobody has used it
since it opened (or since coming back after ten minutes or more), otherwise after two
minutes without input. It waits while a round is on (`GameBoxAnalytics.playing()`,
paused rounds included), in an online room (`GameBoxInRoom`, set by `js/net/rooms.mjs`),
over a dialog in use, in full screen and while typed text is unsent, and it reloads once
per version at most. Only the published site does this.
`tools/update-browser-check.js` covers the rules and opens every page; `--engine webkit`
or `--engine firefox` runs it there (Playwright).

Temporary, delete after 2027-03-31: tabs opened before this existed have no such check.
The one file of ours they still ask the site for is `js/net/analytics-auth.mjs`, when a
member starts a round; on those pages it loads `js/net/renew-old-tabs.mjs`, which renews
the browser's kept files, so the tab is new the next time it loads.

## Seasonal decoration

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
for testing only (see [DEBUG.md](DEBUG.md#seasonal-checks)).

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

## Year recap

`games/recap.html` tells a signed-in member's year in a few slides and ends with a
picture to share. Administrators decide in the admin panel (年度回顧) whether members can
open it and on which Taipei days; the setting is `recaps/2026` (`on`, `from`, `to`), and
without one the recap stays closed. The launcher shows its banner while it is open and
remembers the last setting so the banner needs no wait. localStorage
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

### Next year’s recap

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

## Sleigh Express

See [sleigh/README.md](sleigh/README.md): its files, how the simulation, bosses and view fit
together, and its checks.

## Adding a new game

The launcher's **Release date** sort uses the first successful GitHub Pages
deployment that lists the game on the homepage, including WIP cards. After
that deployment, record its success timestamp and deployment ID in
`js/game-release-dates.js`. If the game is renamed, move the entry to its new
URL and keep the original timestamp.

The launcher's **Update date** sort uses committed changes to each game's own
page, scripts, generator and stylesheet. After committing a game update, run
`node tools/update-game-dates.cjs` and include the refreshed
`js/game-update-dates.js` so the static site can show the new date.

1. **Launcher entry**: append one object to `GAMES` in `js/launcher.js`
   (`id`, `href`, `icon`, `color`, `tags`). The launcher is data-driven, so the
   card is rendered from this — no HTML to copy.
2. **Accent colour**: set `body { --game-color: #…; }` in the game page's inline
   `<style>` (the launcher card uses the `color` field from its `GAMES` entry).
3. **Game page** `games/<id>.html`: copy `colour-ladder.html` — topbar,
   the HUD pills **your** game needs, a `.stage-wrap` with the
   `<canvas id="stage">` + overlay, controls, and the *How to play*
   footer. Load `../js/shell-core.js`, `../js/arcade.js`, then `../js/games/<id>.js` (add
   `../js/firebase-config.js` + `../js/net/net.js` + `../js/cloud-sync.js` before
   the game script only if it syncs scores or goes online).
   The shared `<head>` blocks come from one place: run
   `node tools/ci/pages-check.mjs --fix` and it adds or rewrites them on every page
   (CI runs it without `--fix` and fails on any drift). They are the
   `css/page-transition.css` link (page-to-page animation), the inline script that
   hides English placeholders while Chinese is pending (`i18n-pending`), the
   `rel="expect"` render hint, `modulepreload` hints for `net.js` and its imports
   (read from `net.js` itself), and `shell-core.js` right before the shell. Boot the
   game with `AC.whenParsed(init)` / `PC.whenParsed(init)` rather than
   `DOMContentLoaded`; the check flags `DOMContentLoaded` listeners in `js/`.
   If the page generates a puzzle on load, never block the main thread for long:
   pass the generator an `onProgress` that awaits `PC.progress.waitNextPaint()`
   (see `generatePuzzle` in `js/games/queens.js`), or run it in a Worker like
   Sumbreak. Inside the generator, yield at the top of the attempt loop, before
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
5. **Launcher strings** (`<id>_name` / `_tagline` / `_body`, EN + 中) go in
   `STRINGS` in `js/launcher.js`; per-game gameplay strings stay in the game file.
6. Add a rules section to `docs/rules.md`.
7. Register the game's checks in `tools/ci/checks.mjs` so CI runs them.
8. **Plays and statistics**: load `../js/site-analytics.js` with
   `data-analytics-page="<id>"` in the page's `<head>`, and list the game in `GAMES` in
   `js/site-stats-model.js` (with its launcher icon in `ICONS`), in `statsPages()` in
   `firestore.rules` and in the `plays` rule of `database.rules.json`, all in the same
   order (ids with `_` for `-`). `tools/analytics/check.cjs` and
   `tools/analytics/plays-check.cjs` fail if any is missed. Both rule files only take
   effect once published in the Firebase Console
   ([analytics](analytics/PLAN.md)); until then the game's counts are refused.
9. **Optional**: a game that belongs to a holiday can wear it out of season
   (`data-default-season`, see [Seasonal decoration](#seasonal-decoration)).

## Continuous integration

`.github/workflows/checks.yml` runs on every push (docs-only pushes skip it). It
never delays the site: Pages deploys from `main` by itself, alongside it, and a
newer push cancels the older run on the same branch.

**While working, run only what your change touches:**

```text
node tools/ci/run.mjs --changed
```

It finds the checks that have to do with the changed files (`tools/ci/related.mjs`; nothing is
listed by hand), runs the closest ones first and stops at about five minutes, saying what it
left out. GitHub runs all of them on every push in about five minutes, on 11 machines; on one
computer the same takes most of an hour, so do not run whole groups locally for one game's
change. Only a change to the checks' own shared tools is worth that.

All checks are listed once, in `tools/ci/checks.mjs`, with a group (`node`,
`browser`, or a Firebase emulator) and a measured duration. `tools/ci/run.mjs`
splits each group across parallel machines, longest checks first onto the
least-loaded machine, so they finish together. On each machine it then runs
several checks at once (every core for `node`, two headless Chromes for
`browser`), buffering each check's log so the output stays readable. Every job
starts at the same time: 3 node machines, 5 browser machines (with a CJK font,
since layout checks measure Chinese text), and one machine per Firebase emulator
setup. The run's summary page lists each check
with its time.

```text
node tools/ci/run.mjs --list                                  # groups and sizes
node tools/ci/run.mjs --group node                            # one group, locally
node tools/ci/run.mjs --group browser --jobs 3                # downloads its own Chrome the first time
node tools/ci/run.mjs --group node --shard 2/3                # what CI machine 2 runs
node tools/ci/run.mjs --only darts,rooms                      # checks with these words in their name
node tools/ci/run.mjs --only darts,rooms --slow               # the same on slowed pages
node tools/ci/report.mjs                                      # newest run on main: new or already broken?
```

Before browser checks `run.mjs` opens Chrome and draws a little WebGL. If that fails it says
so in one line and runs nothing: it is the browser, not a game.

A new check goes into `checks.mjs` with its rough duration.

**Red means: failed twice on the same code and the same Chrome.** No browser check is
certain to pass every time. With 60 of them, a one in 200 chance of a hiccup in each would
turn every fourth push red. So:

- **One Chrome.** Checks run on the version in `tools/ci/chrome-version.txt`, not on
  whichever Chrome a machine has that day. Players' Chrome updates by itself, so upgrade
  about once a month: `node tools/ci/get-chrome.mjs --latest`, run the browser checks, commit
  the file. `--chrome <path>` tries another one.
- **A second try.** A check that fails runs once more after the others. Failing again is red;
  passing is *unstable*: not red, but written on the run's page with its error, since it may
  also be a game that really fails now and then.
- **Off the list, for a while.** `report.mjs` counts. A check that was unstable or failed in 3
  of the last 30 runs should go into `UNSTABLE` in `checks.mjs`, with a reason and an end date
  at most 21 days away. It still runs and shows, but does not block. A person decides that, and
  from the end date it counts again by itself.

CI runs Node 24, the version the Impressions
fixtures were recorded with (Node 22's math differs in the last bit of some
floats), and installs a CJK font for the browser checks. `EXCLUDED` lists what deliberately stays out of CI (live
site and real Firebase, benchmarks, tools that need a hand-started browser).

When something is red, read the last job, "new or already broken?" (`report.mjs`), first. It says for each
failed check whether this push broke it, since which commit it has been red, or that it comes
and goes. A check that was red before is fixed before anything else is pushed.

### Checks that can be trusted

Between 9 and 29 December 2026, 67 of 119 runs on `main` were red. 59 were
the same check, which nobody looked at for four days, and almost all the others were the way
checks were written, not a game that was broken. These rules stop those mistakes; each has something that enforces it.

| Rule | Why | Enforced by |
| --- | --- | --- |
| Only `tools/helpers/chrome.js` starts Chrome (`openChrome`, `startChrome`, `dumpPage`). A flag every check needs goes there. | 16 files each started their own; Chrome began to need a flag for WebGL and the one without it failed 59 runs. | `tools/ci/check-rules.mjs` |
| Wait with `until()` of `tools/helpers/page-actions.js` (`page.until`, or `${IN_PAGE_UNTIL}` in a page's own script). | "Timed out" did not say what the page was doing. The shared wait does, and waits longer on slowed pages. | `tools/ci/check-rules.mjs` |
| Wait for what should happen, never for a time. | 100 ms is enough on one machine and too short on the next. | `tools/ci/check-rules.mjs`: `fixed-waits.json` holds how many each older file has. The number may only fall; after removing some run it with `--lower`. If time itself is tested, end the line with `// on purpose: why`. |
| Before pressing, wait until the page can take the press: `page.press`, `page.tap`, or a wait on that page's own control. The server being ready is not enough. | A busy page drops the press and no later wait brings it back (Darts, 3 runs). | A check whose own file a push changes runs a second time on slowed pages. Locally: `--slow`. |
| Checks run on one fixed Chrome. | A new Chrome turned every run red for four days. | `run.mjs` uses `chrome-version.txt` |
| Speed is written down with `measured()`, never judged. | A shared machine decides it, not the game. | Review |
| Code that needs the arcade shell without a page uses `tools/helpers/shell-stub.js`. | Hand-made copies missed methods the shell had gained (4 runs). | `tools/ci/check-rules.mjs` compares it with `js/arcade.js` |

The slowed run cannot prove a check is reliable, only catch the ones that need a fast page.
Checks not driven by our Chrome starter (Playwright's Firefox and WebKit) are not slowed.

`AGENTS.md` (read by Codex, Cursor and others; `CLAUDE.md` points Claude Code to it) holds only what
nothing enforces. When a rule there can be enforced, move it to `check-rules.mjs` and delete it there.

### WIP gating (the `wip` flag)

A game with `wip: true` stays listed in the launcher. Administrators and VIPs can
open it from the launcher. Other visitors see the WIP dialog. Removing the flag
releases a game to everyone. Direct game files remain publicly served by GitHub Pages.
Every `games/` page on the launcher, WIP or not, must already have its play counter
and statistics entries (step 8 of [Adding a new game](#adding-a-new-game)); CI checks it.

### Members and roles

Each signed-in Google account has one entry, `members/{uid} = { email, name, role }`,
with `role` one of `member`, `vip` or `admin`. The homepage creates the entry as
`member` on sign-in and keeps the email and name current; it never writes the role.
Administrators see every entry and change other accounts' roles in the admin panel
(管理後台, `docs/analytics/preview.html#members`), where a dialog confirms each change.
They cannot change their own role, and an email that has never signed in cannot be given a
role in advance. Rules derive administrator access
(`isOwner()`) from the same entry. Game records and personalization stay in each
player's private `profiles/{uid}`, which administrators cannot read. The first
administrator's role is set by hand in the Firebase console.

Roles used to live in `config/admins` (by email), `vipMembers/{email}` and
`registeredMembers/{uid}`. `tools/members/migrate.cjs` moves them once, with
ADC/IAM like the analytics export; nobody else needs to sign in. It finds each
email's uid in `registeredMembers`, then in Firebase Auth, and only creates missing
entries, so it is safe to run again. Emails that never signed in are listed and
skipped. Run it from the repository root, in this order:

```powershell
npm ci --prefix tools/impressions/analytics
gcloud auth application-default login
gcloud auth application-default set-quota-project games-7e19b   # Auth lookups need a quota project
node tools/members/migrate.cjs --project games-7e19b              # review the plan
node tools/members/migrate.cjs --project games-7e19b --confirm
firebase deploy --only firestore:rules --project games-7e19b
git push origin main                                              # publish the site
node tools/members/migrate.cjs --project games-7e19b --cleanup    # review, then add --confirm
```

The script bypasses Rules, so the entries exist before the new rules go live. Deploy
the rules and the site close together: until both are live, an already-open page
with the other version sees no roles. That fails closed and ends at the next reload.
Cleanup deletes the retired documents and refuses to run while any entry is still
missing.

Canvas convention: render at a fixed logical resolution (Colour Ladder
uses 600×760 portrait, capped/centred via a `.stage-wrap { max-width }`
on its page) and scale the backing store by `devicePixelRatio` in a
`fitCanvas()`.

## Trash Toss implementation

`games/trash-toss.html` uses the existing arcade shell, bilingual chrome, sound,
preferences and generic CloudSync best-score descriptor. No packages or assets
are required. `css/trash-toss.css` owns the responsive control panel.
The launcher marks the game WIP and uses gray (`#92969e`), matching its page accent.
Only CPU matches save personal highs, with stable `cpu-<scene>-<difficulty>` keys.
The controller uses `canRecord()` and hides the Best HUD outside CPU mode.
The launcher displays only current CPU keys. There is no Trash Toss-specific
record migration, version compatibility, data deletion or repeated cleanup in CloudSync.
Existing development/test records are managed manually outside the game.
Launcher sorting keeps coloured cards in hue order and groups neutral colours
(HSV saturation below 12%) at the end, so gray cards do not interrupt the spectrum.

- `js/games/trash-toss/rules.js`: DOM-free browser/CommonJS module owning world
  geometry, seeded round conditions, object properties, fixed-step flight,
  collisions, synthetic CPU controls and immutable match settlement.
- `js/games/trash-toss/cpu.js`: lazy classic Worker entry and planning client.
  It runs the same deterministic CPU search off the main thread. If workers
  cannot load, the search generator yields between batches of at most eight
  candidates / approximately 4 ms. Turn changes cancel obsolete searches.
- `js/games/trash-toss/view.js`: Canvas 2D artwork. It consumes the rules' world
  coordinates and obstacle bounds; it never decides collisions or scores.
- `js/games/trash-toss/game.js`: staged configuration, shell lifecycle, keyboard/
  captured pointer input (including continuous ±32°/s angle-button holds), turn presentation, practice feedback and HUD.
- `js/games/trash-toss/qa.js`: optional numeric lab, controlled wind comparisons,
  no-wind reference trace, live diagnostics and a ten-experiment table.

Angles are 15–80 degrees. Charge uses a triangle wave, 0–100–0, with 1.3 seconds
per sweep. The shared 1/60-second update uses four 1/240-second physics substeps.
Rendering is independently capped at 60 FPS, including high-refresh displays.
The former 30 FPS option is removed; saving local preferences drops its obsolete
`motion` field. Physics and charge still update at 60 Hz; canvas rendering,
HUD refresh and simulation clocks are separate. Frame deadlines are accumulated
to avoid losing an entire frame to small RAF timing jitter.
Moving bodies and the camera target interpolate between captured physics ticks
using the shell's accumulator fraction. Actors and camera easing share that
presentation time. This adds up to one tick of visual delay without modifying
collision/scoring state. Online rendering samples the shared clock with the same
one-tick delay; turn changes and long catch-up gaps snap to current state. Missed
paint deadlines retain the 60 Hz schedule rather than resetting its phase.
The deadline admits up to a quarter interval of RAF timing jitter (about 4.2 ms),
so early 60 Hz callbacks are not mistaken for high-refresh intermediate frames.
Canvas backing dimensions follow its displayed CSS width at up to 2x density,
rather than logical map width times device density. This also bounds long-map QA
backing pixels on phones. The fully painted stage uses an opaque context. Static
scene art, bin artwork, fixed player poses, the overview ruler and resting trash
use bounded offscreen image caches. Scene/resolution changes clear the caches;
resting-item pose changes invalidate that item's weakly held cache. Bin and debris
objects use WeakMap keys so old rounds cannot accumulate retained sprites. Compact sprite
bounds avoid copying large transparent areas. Counts and moving actors remain
dynamic; main and overview views share each frame's obstacle geometry. Objects
outside the camera are skipped by the artwork renderer, never by physics or the
overview. The capped renderer avoids model/bin-content work on
skipped frames and suppresses painting while the room dialog covers the field or
the document is hidden. HUD updates are capped at 30 Hz, unchanged text is not
rewritten, and a state comparison skips unchanged attributes and controls too.
Angle/charge changes update only their controls, with a transform for the power
bar rather than changing its width. Element references and next-round scenarios
are cached.
Input events still update controls immediately and manual camera pans force a
paint. No shared arcade-loop or physics tuning is changed.

The initial 2026-11-16 optimization's 375x812, DPR=3 headless Chromium check measured a displayed 335px office field
at 670x566 backing pixels versus 1440x1216 previously (about 78% fewer backing
pixels), with approximately 30 paints/s. Warm 120-frame main-canvas fill/stroke/
text/blit calls fell from 19,440 to 12,360 for the sampled scene. These measure
render workload in a desktop browser with mobile dimensions, not iPhone power
consumption, Safari performance or temperature. Physical-device thermal checks
remain necessary.
See [the subsequent 2026-11-17 measurements](trash-toss/PERFORMANCE.md) for current
results, historical 30/60 FPS comparisons, image equivalence checks and reproducible tools.

Gravity and launch speeds are increased together for roughly 1.6x faster flight
without simply flattening the arc; result presentation lasts 0.45 seconds.
Fifty item profiles define base grams, drag, wind response, speed and radius;
each scene selects a disjoint shuffled pool of ten.
Each seeded round supplies visible weight variation (about ±15%); launch speed
also responds to that weight. Normal play always rotates trash; item selection
exists only in the QA lab. The shuffled sequence visits all ten types before
repeating. Outdoor weather follows calm/breeze/strong wind/drizzle/rain/storm/
rain/drizzle, avoiding dry-to-heavy-rain jumps. Rain particles and tint approach
the new intensity at 0.65 units/second; actual drag is fixed immediately for both
players in that round. Rain increases physical drag as well as drawing rain.

Aperture scoring tracks a descending approach from above each rim, then requires
the whole circular collision envelope to fit horizontally and its top to pass
below the rim after collision resolution. A shallow inside-rim bounce is not a
basket. A rim graze can still score on a later step when it slides inside;
leaving the bin or bouncing above the rim clears that pending approach. Each bin
tracks its own approach, so rebounding from one rim into another bin scores the
destination. Side/rim and retained-trash collisions
rebound. Actor contact also rebounds and records one five-point penalty per
throw without ending flight; a later basket adds its labeled points. First entry
locks the result: a full-bin bounce-out neither revokes nor duplicates points.
The body then continues falling without further scoring and settles on
the floor or earlier trash. The shared field retains the latest 40 bodies,
including scored trash inside bins; settled bodies remain fixed colliders.
Once per throw, first actor contact displays a separate -5 event and updates the
live HUD deduction; a later basket displays its full positive points. `result.points`
retains the net amount for immutable settlement, while `basketPoints` and
`penalty` drive the separate feedback. The pending match never applies the live
deduction a second time.
Rotating artwork uses circular envelopes; this is not a general rigid-body solver.
Bins have an eight-unit internal floor. Contained artwork clips at the inner
sides and base, preventing rotated sprites from protruding under the frame.
Supported slow motion ends a throw after 0.12 seconds, with a short contact grace
to tolerate tiny rim bounces. An unsupported apex never triggers that shortcut.
Bins use translucent surfaces with visible contents and current item counts.
Actors render wholly in front of both bin surfaces, never between them. The NPC
path is weighted away from the bins and has a slower 0.28-radian/second cycle.
Short moving wind streaks vary direction, speed and density with the signed wind
parameter. Weight is an in-field HUD; office wind is labeled as A/C airflow.
The weather HUD also shows a muted reference to the active player's previous
released throw, including signed wind and outdoor weather. The material HUD also shows the
previous object and grams in muted small text. Each player owns
their reference; it stays unchanged during the next flight, and a timeout does
not replace it. QA snapshots the reference before each numeric throw. New game
and Clear tests remove the corresponding references.

`SCENES` owns map width, desktop/phone camera width, release height, thrower,
indoor/outdoor climate, launch scale, bins and exclusive item pools. Every page
opens on Vs CPU, easy; only the scene is restored (office on a first visit; scenes saved before prefs
version 4 are ignored). This replaces the earlier rule of always opening on the street arena. `view.sweep(scene)` runs the
opening camera sweep (game.js `intro` holds the turn clock and defers `planCpu()` until it ends; any
keydown/pointerdown calls `view.skipSweep()`); `timed()` exempts free play and the Easy CPU from the
12-second limit; `SCENES[*].hardSpread` widens the Hard CPU's aim error per scene; `R.drift(scene)` feeds
the HUD drift arrows. The living room is 600px wide and always fully visible.
Office/park/arena are 960px, viewed through 840px desktop / 720px phone windows.
Construction is 2400px, with 960px desktop / 720px phone windows. Desktop fields
are capped at their logical width. Narrow portraits are at most 620px wide.

Living-room kids render at 0.72 scale and release at height 76; the employee,
grandma, street skater and foreman release at 102. Living-room launch speed is scaled by 0.72;
construction uses 1.72, with the same multiplier on both velocity components.
The room has a crawling baby, walking mother with laundry and a pet parrot. Baby and parrot facing comes from the analytic horizontal
velocity, including reversals; grandma uses profile glasses.
Indoor scenes use fan/A/C wind and never random rain. All outdoor scenes share
the gradual weather cycle. Construction has five wider metal barrels:
x=880/1220/1600/1970/2240, widths 190/160/135/110/90 (points since rebalanced to 10/15/20/25/40;
see `tools/trash-toss/balance-check.js` and `docs/trash-toss/balance-results.json`).
All ten tools can reach all five targets at +15% weight in strong headwind/rain.
Office/park have three bins at x=480/660/840, scoring 10/15/25.
Street arena has eight front bins (points since rebalanced, see above), with base heights
0/100/0/220/105/0/270/145. Optional `bin.y` is the physical base; bin height remains
the container's own height. Side walls, solid bottom, entry plane, internal floor,
contents, cleaning and clipping all include that base. Throws can pass underneath
raised bins; hitting their underside does not teleport trash inside. Decorative
wall brackets do not add invisible collision boxes. Cleaners use an extended
collection pole for elevated bins. The exclusive street objects are a losing lottery
receipt, drained bubble tea, stepped-on snapback, unspooled mixtape, empty spray can,
a mic that lost the battle, scratched vinyl, half a skateboard, a dead boombox and a
sole-flapping sneaker.
CPU target selection supports any number of bins; easy favors the widest and
stronger CPUs usually aim at the highest score. Flight bounds remain five seconds
normally and six on construction.

Draggable maps append a compact 68-unit overview beneath the 540-unit field.
It has markers, numeric distance ticks and a viewport rectangle, without a heading
or legend sentence. Field drags move the scene under the hand. Overview drags move
the viewport in the same direction as the hand, preserving the grab offset;
tapping outside the viewport selects that location. Manual inspection persists
until the next release, which resets to the thrower before horizontal/vertical
tracking. `touch-action: pan-y` preserves vertical page scrolling. World and
overview transforms remain isolated; simulation is independent of the camera.
Green marks launch, orange current flight, blue the cleaner and gray actors/debris.
Distance ticks use game px from launch, at 200px normally / 400px on construction.
The room has no overview or horizontal panning. Portrait starts scroll the field
into view; QA retains a full-field canvas and diagnostics band. Its object options
are built from the applied scene’s pool and retain custom weight during language
changes. Scene changes reset incompatible object choices and weight limits.

Session-owned cleaning state survives turns and handoffs. At least three resting
pieces must reach 72% of a bin's height, or ten resting pieces must accumulate.
After a one-second warning, a cleaner walks from the nearest field edge at
220px/s, works for 1.3 seconds, removes only that bin's contents, then carries a
bag back offscreen. Accepted scores remain intact. A three-second cooldown avoids
back-to-back dispatch; other full bins can dispatch afterward. The cleaner uses
the same physical obstacle collision/penalty as other actors, including CPU
simulations. QA disables dispatch and all actors. New game resets cleaning state.

`worldTime` belongs to the session and advances through flights, results and
device handoff. Turn time resets independently. Actor phase depends on the session
seed, never the round, so birds and people do not jump back. People walk near the
bins to intersect descending arcs; the boss carries files and rainy park rounds
add an umbrella. Both competitive players receive identical item weights and
weather within a round, but the shared field and actor clock continue evolving.
The shared field is not an identical-board duplicate challenge. The renderer
shows two avatars in matches; the HUD distinguishes first/second throw within
the round. Every round has the fixed order AB / AB, including extra rounds.
Birds cross for eight seconds in each 24-second cycle, alternating low, medium
and high passes; the remaining interval is clear of birds.

Each player has 12 seconds to release; local handoff pauses only the turn clock.
Five rounds have at most three tied extra rounds, then a draw. CPU plans use the
current world clock and debris snapshot through a coarse search plus local
refinement (277 candidates instead of 858), then apply
seeded angle/power error once. There is no post-launch correction. Pausing, blur
and pointer cancellation discard a charge. Settings apply on New game/Start/restart.

Only CPU bests count the local human's five regulation rounds and use
`cpu-<office|living|park|construction|arena>-<easy|normal|hard>` buckets.
Older CPU buckets consolidate by maximum score; other Trash Toss modes do not
save records. Generic bests are personal records, not a public leaderboard.
Online matches use the existing shared RTDB service and lobby:
`js/games/trash-toss/room.js` owns DOM-free room policy, accepted turn inputs and replay;
`js/games/trash-toss/online.js` owns lazy room setup, auth, lobby presentation and polling.
Network inputs reserve a shared launch about 400 ms in the future so peers have
time to receive the event before flight begins. During both `sending` and `launch`
presentation phases controls are locked and the object stays at the hand while
the world clock continues. A transaction acknowledgment does not unlock input:
the controller waits for the authoritative room sequence, preventing a duplicate
release before the delayed subscription arrives. The first launched frame forces
a paint; normal rendering then follows the 60 FPS cap. Offline release and physics
constants are unchanged. Window pointerup is captured; touchend provides an
idempotent fallback. Capture loss alone does not cancel charging; pointercancel
and blur still cancel and explain the interrupted gesture.
Online replay skips stable-world ticks until the next exact cleaning event when
there is no flying ball or moving debris. Every collision step remains intact;
shared launch ticks and cleanup timing match the pre-optimization policy. Quiet
world proofs use WeakMap storage and are invalidated by scene/body/state changes.
Presence-only room snapshots update the lobby without invoking the game's settings
and HUD callbacks. The 250 ms deadline checks and 3-second heartbeat interval are
unchanged. A hidden/covered online field suspends only its local replay; room
presence/deadlines stay active, and closing the room dialog projects the current
authoritative state before drawing.
After results, the host's Play again action prepares the same room and immediately
opens scene selection; the guest readies and the host starts. Player-facing text
uses Room. Transient submit/watch/poll failures remain inline, connection recovery
does not reset a match, and a removed room explicitly offers create/join recovery.
The existing 15-second presence grace remains; result reasons distinguish leaving
from presence expiry. See [the room fixes](trash-toss/ROOM-FIXES.md) for regression
coverage and the unchanged scene-dependent range calculation.
See [ROOMS.md](ROOMS.md#trash-toss-rooms) for protocol and deployment requirements. Checks live in [DEBUG.md](DEBUG.md#trash-toss-checks).

Physics QA uses `qa:true`, removes actors/old debris and never submits scores.
Bin collisions are on by default. The HUD shows only the current test's points,
and the result text distinguishes a basket, a miss and scoring disabled by free
flight; none of these test points accumulate or enter saved records.
The explicit Free flight checkbox sets
`freeFlight:true` to measure unobstructed ground range beyond the canvas, with
a 20-second safety bound. `traceFlight` accepts the selected collision mode;
actual and no-wind reference traces therefore stop on the same collision rules.
Previous actual flight is stored independently of the reference and wind sweep.
Green is current, orange dashed is previous, blue dotted is no-wind reference.
All 19 diagnostics have compact in-field outputs with full-label tooltips; the
full panel and history are collapsed below. A form-associated in-field button
repeats the numeric throw without scrolling. On narrow screens a collapsible
118px band keeps the numbers above the canvas rather than covering trajectories.
`acceleration` supplies the actual force terms to simulation and diagnostics.
Inputs set exact angle, power,
signed wind, item, weight, rain and the free-flight choice.
Weight is restricted to 0.25–4x its item base.
QA weight inputs use a 0.01g step: quarter-weight minima such as 11.25g and
13.75g remain aligned with the default carton/peel weights of 45g and 55g.
Measurements use logical px, seconds and game parameters, not real metres or m/s.
The no-wind trace preserves all other inputs. A sweep records winds -60/-30/0/+30/+60 without altering the
currently selected inputs or competitive state.

## Impressions

[Impressions](../games/impressions.html) has local Color/Quantity/Pitch practice and online
matches with human/CPU participants. It uses the shared room service and RTDB;
analytics is a separate best-effort Firestore observer.

- [Current implementation](impressions/README.md): module ownership, scoring,
  challenge/stages, audio/results, ranking, rematches and frozen protocols.
- [Tests and tools](impressions/TESTING.md): core/browser checks, calibration,
  human playtesting and isolated real-Firebase room verification.
- [Analytics operations](impressions/ANALYTICS.md): capture/schema, privacy, export,
  retention, emulator tests and the separate Firestore deployment boundary.

Keep player-facing controls in [rules.md](rules.md#impressions), shared transport and
deployment policy in [ROOMS.md](ROOMS.md#impressions-room-and-match-protocol).
Pure reducers own gameplay; views, recorders and export tools do not settle it.
Update these maintained references instead of appending development-phase reports.

## Colour Ladder internals

- **Tuning lives up top** in `CONFIG` (shared: `ballSpeed`, wave gap, …) +
  `DIFFICULTIES` (per preset: the fixed layout `lanes`=`colors`, `lives`,
  `twoBall` chance, and the `freq` wave-rate curve). Change balance there.
- **Difficulty** is a preset (`easy` / `normal` / `hard`), chosen with
  the on-page selector and stored in prefs; high scores are kept
  per-difficulty (`shell.mode` returns `G.difficulty`). Each preset has one
  **fixed layout** where `lanes === colors`, so every basket is a distinct
  colour.
- **Ladder model.** `G.rungs` is a fixed list of `{ gap, y, color }` (gap = the
  left lane of the pair; `y` = a free, continuous height; `color` = the one
  colour it does NOT affect). A ball tracks its logical `lane` and each frame
  crosses any adjacent rung whose colour differs from it (in height order) —
  a ball slips straight through rungs of its own colour — easing its `x`
  toward the lane centre (`CONFIG.xEase`) for a diagonal slide.
  Lanes draw a faint full-height rail plus a brighter capped segment marking
  the rung band (`RUNG_TOP`–`RUNG_BOTTOM`).
- **Colour-gate rungs.** `initRungs` seeds **one rung per colour**
  (`COLOR_SETS[G.colors]`) spread out by `placeRungSpread` (a best-candidate
  pick that keeps rungs apart via soft repulsion); it also scatters
  `DIFFICULTIES.*.fixedRungs` **immovable obstacle rungs** (`fixed: true`,
  upper-biased ~26%) that deflect **every** colour
  (crossing skips the colour test for them) and can't be grabbed (`rungIndexAt`
  ignores them). A gate rung deflects
  every colour EXCEPT its own (a ball passes straight through its own colour's
  rungs), so every rung interacts with almost every ball — managing those side
  effects is the puzzle, and an own-colour rung is a "safe gate". Drawn as a
  neutral bar with coloured end-rings (`drawRung`). Rungs move, never add/remove.
  Pointer input grabs the rung under the cursor (`rungIndexAt`); while held it
  is placed freely — the gap snaps to the nearest pair (`nearestGap`) and the
  height follows the cursor. `resolveDropY` dodges conflicts: rungs that share a
  lane (same or adjacent gap) must stay `CONFIG.rungMinSep` apart, so the ghost
  slides to the nearest free height (or turns red / snaps back if the column is
  full). The held rung keeps steering at its old spot until release
  (`drawDragGhost`).
- **Baskets** (`makeBaskets`) lay the fixed colour set in a **fixed order** (no
  shuffle, from `COLOR_SETS`), one per lane. A ball's colour (chosen uniformly,
  differing within a wave) is both its destination (the same-colour basket) and
  the rung colour that can move it.
- **Steady wave spawning.** `waveRate()` = `freq.base + freq.k·ln(1 + t/freq.tau)`
  — unbounded but decelerating. A single accumulator (`G.spawnAcc`) fires a wave when
  it crosses 1 and `CONFIG.waveMinGap` has passed; the rhythm stays even (no
  jitter). `spawnWave` drops one ball, or two (on distinct free lanes) with
  `DIFFICULTIES.*.twoBall` probability — never more than two.
- **Fall speed** is `ballSpeed()` = `CONFIG.speed.base + k·ln(1 + t/tau)`
  (shared across difficulties), computed once per frame and applied to every
  ball — the whole field accelerates together as it rises.
- **Rung cooldown.** Moving a rung sets `rg.readyAt = elapsed +
  cooldownDuration()`, where `cooldownDuration()` = `CONFIG.rungCooldown ×
  speed(0)/speed(t)` (≈ `rungCooldown` s early, shorter as `ballSpeed` rises, so
  moves-per-ball-drop stays roughly constant). While cooling, `rungIndexAt`
  skips it (can't grab) and its end-rings draw as a sweeping recharge arc.
- **Opening countdown.** `onStart` sets `G.countdown` (`CONFIG.countdownSec`);
  while it ticks down `update` freezes the scene (no spawning or falling) and
  `drawCountdown` paints a 3‑2‑1 overlay, so play doesn't start the instant you
  press Start. The difficulty clock (`G.elapsed`) only begins afterwards.
- **No overlap at spawn.** `laneBlockedAtTop` keeps a lane clear until its top
  ball descends past `CONFIG.laneClearY`; within a two-ball wave `createBall`'s
  `used` set forces two different colours. In a two-ball wave each ball picks a
  free lane independently, so the pair may coincide (stacked — peel apart with a
  colour rung) or not; stacked/converged balls are spread side by side for
  readability (`drawBalls`).
- **Difficulty over time** is only the wave rate rising, `base + k·ln(1 + t/tau)`:
  unbounded (never plateaus) but ever gentler, so late game stays fair and good
  players last long. `tau` drifts the gentle opening. Easy/Normal share a curve;
  Hard's is a touch lower (its extra colours already carry the load).
- **Delivery** compares the ball's colour to its final lane's basket. Correct →
  score (plus +1 life if it's a heal ball, capped at `G.maxLives`); wrong → a
  life lost, **except heal balls, which are harmless when misplaced**. Zero
  lives ends the run. (No combo system.)
- **Heal balls** (`b.heal`) come from a separate accumulator (`spawnHeal`) at
  `waveRate / CONFIG.healEveryWaves` — EXTRA balls on their own timeline, not
  part of a wave, so ~1 per `healEveryWaves` waves (scales with the rate). They
  fall `CONFIG.healSpeedMul×` the normal speed and draw with a trail + white `+`.
- **Lives HUD** renders as pips via `renderLives` (easier to read at a glance).

## Darts implementation

The existing relative mouse/touch flick, release smoothing, ballistics and camera
remain in `js/games/darts/game.js`. `js/games/darts/rules.js` owns canonical dartboard results,
mode rules and immutable turn/leg/match transitions. `js/games/darts/room.js` supplies the
game policy for the existing `ArcadeNet.rooms` service and RTDB adapter.
`js/games/darts/hud.js` maps shared state into player/turn/mode presentation data and renders
the components; responsive composition lives in `css/darts.css`.
`js/games/darts/history.js` owns the accessible, scrollable player/all-player history dialog.
`js/games/darts/lobby.js` presents the unified local/online room, participant editing,
contextual configuration and per-controller Ready/Start actions.

### Room, participant and match lifetimes

The page immediately creates a local room with one human slot. Adding local
players, configuring rules and completing a local match do not initialize
`ArcadeNet`; networking is imported only when Invite/Join is requested. Promoting
the room preserves its local slots and names. Online connections continue to use
the existing tab identity, RTDB room service, session/presence handling and host
transfer. This is game policy on shared infrastructure, not a second transport.

Room `players` identify connected controllers. Separately, `participants` and
`seatOrder` describe 1–4 seats, each with a name, `controllerId` and `type:'human'`.
One controller can own several slots; the separation leaves room for a future CPU
without adding CPU behavior or controls now. The first local slot uses a known
signed-in account's display name when available; guests and additional local
slots use numbered names. The shared auth layer keeps a small `gamebox:account-name`
display hint and clears it on sign-out/anonymous auth, so local-only Darts can
reuse the name without loading Firebase. This hint grants no account or room
permissions. An untouched default can update in the lobby; manual names and an
active match's roster are preserved. Device ownership is shown separately.
Lobby edits validate capacity and
ownership and clear Ready state. Readiness is per controller, covering all its
slots. A host-start convention allows the host to acknowledge settings by Start
after each guest controller readies up.

Room `options` configure the next match. At Start, `Rules.create` captures the
normalized options and participant order, and `game.owners` captures controller
ownership. Active input and submitted actions derive the active slot and verify
its owner rather than accepting a supplied participant ID. Existing match-ID,
turn, status and sequence guards serialize scoring actions. A match can pass
through playing/between-Legs/results without destroying the room; Back to Lobby
keeps the last game, history, settings, names and slots until a new match replaces
them. The host can stop Practice, which has no formal winner. Other active
competitive matches retain locked configuration and membership.

Start also fixes `game.execution` for the match. An invitation room containing
only host-owned participants uses `local`: the host applies the same Rules,
history, timer and pause policies as an offline match. Per-dart scoring, local
timeouts and next-Leg transitions make no room writes. The room code and
membership remain reserved through ordinary heartbeats, and new participants
cannot join during play. Returning to the lobby uploads the accepted finished
snapshot through `syncLocal`, preserving the complete history in one guarded
update. Match completion alone does not publish that live local state.

Matches with another controller start as `shared` and keep the existing guarded
throw protocol. Execution does not switch after a disconnect: a shared match
finishes under its original ownership/departure rules. The next Start evaluates
the current participants again, so the same invitation can host a local match
and later a shared one without recreating the room.

The existing reconnect grace period retains every slot owned by a temporarily
disconnected controller. Intentional departure/eviction withdraws those slots
atomically through `Rules.withdrawMany`, preventing a departing controller's
second seat from becoming a transient winner. Frozen match players/owners and
roster names remain available for history; remaining live room seats determine
the next match. No new active participants join an in-progress match.

### Explicit game configuration

`Rules.options` validates `mode`, `startingScore`, `startingPlayer`, `settlement`,
`legsToWin`, `turnMs`, `roundLimit`, `inRule`, `outRule`, `bullMode` and
`cricketVariant`. Legacy `bestOf` input remains compatible;
the UI uses first-to-1/2/3 Leg wins instead of promising a fixed Leg count.
`Rules.eligibility` permits Practice/Count-Up with 1–4 slots and X01/Cricket with
2–4. Practice defaults to unlimited rounds and Timer Off; competitive modes
default to 60 seconds. Timers can also be Off/30/60/90 seconds. X01/Cricket offer
10/15/20/30/unlimited rounds; Count-Up offers 5/8/10/15/20/30 (default 8).

The lobby shows only relevant rules: X01 starting score, In/Out and Bull settings, Cricket
Standard/Cut-Throat, and Count-Up rounds/Bull settings. Automatic Cricket resolves
to Standard for two and Cut-Throat for three/four when the match is created;
explicit choices survive population changes. Mode changes select appropriate
round/timer defaults, while explicit values in the same update take precedence.
Rules are copied into the match and are not read from mutable lobby options.
Explanations describe only the selected mode, participant count and actual rule
combination. A one-player Cricket lobby explains the two-player minimum instead
of recommending a one-player variant.

The lobby dialog uses a fixed header, independently scrollable `#lobby-content`
and a non-scrolling footer. Start/Ready and its associated eligibility reason
remain visible with four players and expanded rules. Practice uses Start Practice;
other games use Start Game. Ready guests see a disabled Waiting for Host action
and a separate Cancel ready button, both using the existing controller callbacks.
The compact rule summary follows the selected options; Rules explained expands
the same contextual explanation inside the content region. Visual viewport
resize/scroll events fit the dialog above a mobile keyboard and scroll only the
content to keep a focused name field visible.

`scoreAt`/`normalize` preserve physical Bull region and multiplier. Only
`scoreResult` applies 25/50 or 50/50 numeric Bull scoring for X01/Count-Up; a
50-point Outer Bull remains ineligible for Double In/Out. Master accepts Doubles,
Triples and either Bull; Double accepts Doubles/Inner Bull. `entered` and
`turnStartEntered` accompany the existing starting-score snapshot, so Bust restores
both score and entry state for the complete turn. Open Out permits one remaining;
Master/Double Out bust there or on an illegal checkout.

Cut-Throat keeps the thrower's score unchanged and applies excess-mark penalties
to every active opponent with that target open. `turnPenalties`, `lastDart.penalties`
and history recipient maps make the difference explicit. Victory detection checks
all contenders: penalties may make an already-closed non-throwing player lowest.
Standard awards excess points once to the thrower and compares all contenders.

Finite limits use each participant's completed-turn count, not the global turn
revision. Everyone receives the configured opportunities before score settlement,
unless normal checkout/closure wins immediately. Settlement uses lowest remainder
for X01, highest Standard/Count-Up total and lowest Cut-Throat total. Tied leaders
enter `phase:'cork'`: one dart each, unchanged scores, physical distance from the
Bull passed as the optional fifth `throwDart` argument. Distances within 0.001 mm
repeat only among those still tied. A Cork timeout forfeits the opportunity.
Normal scoring and Cork history/feedback carry distinct phase data.

The canonical countdown mode is `x01`, with `startingScore` restricted to
301/501/701/901/1101/1501. Legacy `mode:'501'` normalizes to X01 with 501 points;
older live snapshots without caps remain unlimited. `configureOptions` is shared
by local and connected lobbies. `roundLimitExplicit` distinguishes a manually
selected cap from an automatic score-based default; changing X01 starting score
updates only automatic caps. Mode changes reset mode-specific round/timer defaults.
All normalized settings, including `startingPlayer` and `settlement`, freeze at
Match start and configuration changes reset device Ready states.

`phase:'cork'` shares physical-distance comparison across `corkPurpose` values
`opening`, `tie` and `limit`. Opening Cork selects `firstStarter`/`legStarter`
once, retaining seat order and later-Leg rotation. Direct X01 limit Cork admits
all contenders, while a numeric settlement tie admits only tied leaders. Cork
does not increment normal stats/turn counts or change scores/marks; accepted
history, last-dart and last-turn data carry the context. `legCorkPurpose` preserves
the completed context for result presentation. Timeout and controller withdrawal
continue through the same shared Cork resolution code.

### Local and online CPU players

CPU V1 uses normal participant slots (`type:'cpu'`, `difficulty`) and requires at
least one human. X01, Standard/Cut-Throat Cricket and Count-Up support 1–3 CPUs;
Practice cannot start with CPU slots and does not silently remove them. The
current local roster is cloned into `game.participants` at Start, alongside a
local `cpuSeed`, so difficulty stays fixed across Legs and ordinary history keeps
the same participant IDs. CPU owns no human input; its offline owner tag remains
`local-cpu` for compatibility. In a coded room, every CPU has the same real
connection `controllerId` and captured `game.owners` entry as that device's human
slots. Creating a code imports existing CPUs without changing their type;
joining follows the existing single-human join policy, then that device can add
CPUs. Every connected device retains an owned human. Only the owner can rename,
remove or change its CPU's sixteen-level difficulty in the lobby. These transactions
increment the room revision and clear all device Ready states; CPUs add no Ready
identity. Match start clones every participant's type/name/difficulty/owner into
`game.participants`, and local result uploads also validate that locked snapshot.
The existing rules engine remains independent of participant skill/type.

`js/games/darts/cpu-difficulty.js` owns the shared 0–15 scale (Easy/Normal/Hard/Insane,
I–IV within each tier), strict validation and translated labels. New CPU slots
default to 6 (Normal III). Legacy `easy`/`normal`/`hard`/`insane` values resolve to
1/6/11/14 (Easy II / Normal III / Hard IV / Insane III). Existing snapshots can
retain their strings; imports and edits write numeric levels, and locked Match
participants are never rewritten. Level zero is valid and must not use a truthy
fallback. Lobby and HUD use the same labels, with no ASCII space before Roman
numerals in Chinese.

The original profiles are interpolation references, rather than fixed interior
difficulty levels. Public level `n` maps to reference strength
`15 * (n / 15)^1.8`, controlled by `CURVE_POWER`. This concentrates more choices
toward the easier end. Easy I keeps its initial profile; the remaining reference
profiles have larger ordinary velocity/timing/shape errors, including Insane IV.
Every interior level, including the four legacy aliases, uses the easier curve.
Positive error parameters interpolate geometrically at that
reference strength. `ORDINARY_ERROR_SCALE` (0.80) then reduces ordinary velocity,
timing and shape errors by up to 20%, ramping from no change at Easy I to the full
adjustment at reference strength 1. Lapse probabilities and tactical selection
are unchanged by this strength increase. Tactics blend the neighboring reference
policies at the same strength, avoiding a sudden policy change at a tier label.
The thinking interval and physical pipeline remain common to every level.
Seeded six-thousand-dart probes verify increasing ordinary scoring and Cork
precision across all sixteen levels, with golden results for the weakest baseline.

Rare lapse probabilities remain difficulty-dependent, but their velocity spread
is `min(650, ordinaryVelocitySpread * LAPSE_SPREAD_MULTIPLIER)`, with multiplier
2.5. Insane IV now uses ordinary spread 36 and lapse spread 90, keeping high-level
mistakes more local while its regular execution targets roughly 100 ordinary PPR.
The probability is not a forced
miss: synthetic samples still pass through unchanged human physics. No impact
is clamped to the board; edge doubles can still miss naturally. A seeded
30,000-attempt probe per target measures 0 observed board misses at T20/Bull and
32.97% at D16 for Insane IV, with lapse position-error p95 around 50–53 mm. These
are sampled results, not a guarantee that an inner target can never miss.

`js/games/darts/cpu-strategy.js` chooses physical target centres. X01 uses bounded legal
checkout lookahead, actual In/Out/Bull qualification and safe setup targets;
Cricket weighs closure and attacks differently for Standard and Cut-Throat.
At low strengths the policy chooses broad single beds, then blends toward Bull
and eventually T20 as strength increases. The stronger reference policies prefer
Bull under 50/50 scoring after measured expected-score comparison. Cork always
aims at physical centre and checks current eligibility.

`js/games/darts/cpu-gesture.js` calibrates a 17-sample accelerating gesture through the
actual `analyseGesture`, `computeThrow` and `computeImpact` callbacks. A small
two-variable numerical solve needs about 5–8 evaluations for a new target; cached
targets need no new search. This solves the intended input before execution
errors. Seeded velocity, timing and acceleration-shape errors, including rare
large lapses, modify only samples. `submitGesture` is shared by human and CPU;
flight, impact and scoring use unchanged existing code. No actual hit is adjusted
or retried. An invalid upward gesture has the same no-dart behavior as human
input, then the scheduler can attempt another gesture later.

CPU scheduling is polled in the game update with a 900 ms recognition interval
after the previous result presentation ends. A pending key contains match, Leg,
phase, turn, accepted sequence and player. Pauses/dialogs, deadlines, new states,
results and resets cancel pending work; there is no detached asynchronous throw.
When the document is hidden and animation frames stop, the existing one-second
maintenance interval also advances accepted flights and owned CPU turns. It uses
the same update path and guards, without throwing for humans or bypassing pause.
This depends on the browser continuing timers; an OS-suspended page cannot run.
Timers are neither paused nor reset for CPU. Human pointer input is blocked on
CPU turns. Handoff never asks a CPU to confirm; remembered confirmed human
ownership preserves H1 → CPU → H2 handoff and skips H1 → CPU → H1. Existing
direct human-to-human and remote-human behavior stays intact.

The online scheduler checks that the current connection owns the active CPU,
remains a room member and is connected, and respects `readyAt` as well as the
unchanged turn deadline. It submits the same physical flight through
`online.submit`, using captured Match/Leg/phase/active/turn/sequence/deadline
fields, as well as the current room attachment and authenticated connection.
A pending position is retained until acknowledgement or a newer committed
snapshot resolves it. An old promise cannot clear a subsequent submission or
display a stale error. Only one concurrent transaction can advance an expected
sequence. Transaction retries recheck the wall clock, membership, ownership and
locked participant; no queued pre-deadline dart can score after the deadline.

Host-only coded CPU matches retain the existing local execution/reservation path;
shared matches run each CPU only on its owner. Presence loss stops new CPU work.
After the ordinary grace/reaping policy, every departed device's human/CPU slot
is withdrawn without transferring its CPUs; another host can continue with its
own slots. A same-page connection may recover before eviction, but a page refresh
creates a new random connection identity and cannot reclaim the old slots. RTDB
rules still provide the existing authenticated room boundary, not server-side
physics or anti-cheat validation; all game-policy validation runs in clients.

`lastCpuThrow` holds local diagnostic samples,
analysis, launch, impact, physical result and target error for test injection;
these diagnostics are not written into ordinary throw history or a new overlay.

Seed version 1 calibration (`node tools/darts/cpu-calibrate.js`) uses 6,000 accepted
ordinary darts per tier, 25/50 Bull, Open In and 1,000 remaining without checkout
pressure. PPR is total physical points / accepted darts × 3; real misses count,
and invalid gestures are reported separately. This benchmark is distinct from
complete-game net PPR with Bust and checkout effects.

| Difficulty | Ordinary PPR | Physical miss | Cork mean distance | Standard Cricket target MPR |
| --- | ---: | ---: | ---: | ---: |
| Easy II | 19.37 | 48.92% | 119.85 mm | 0.62 |
| Normal III | 31.91 | 17.28% | 61.96 mm | 1.08 |
| Hard IV | 50.67 | 0.12% | 24.47 mm | 2.38 |
| Insane III | 83.50 | 0.02% | 13.78 mm | 3.45 |

The default calibration retains the original four string seeds for historical
comparison. `node tools/darts/cpu-calibrate.js --all-levels` reports all sixteen
numeric levels with their own seeds. Ordinary PPR is approximately:

| Tier | I | II | III | IV |
| --- | ---: | ---: | ---: | ---: |
| Easy | 19.43 | 19.97 | 21.24 | 22.61 |
| Normal | 25.35 | 28.31 | 30.82 | 34.16 |
| Hard | 37.50 | 41.97 | 44.79 | 49.82 |
| Insane | 59.08 | 69.36 | 82.63 | 97.62 |

Numeric and legacy probes use different random seeds, so their sample averages
differ at the same difficulty. The lowest neighboring levels have overlapping
confidence intervals, so a small reversal of independent sample means (such as
Easy II/III) is not evidence that their skill order reversed. The report checks
for reversals beyond those intervals; ordered profiles and common-seed physical
progression are tested separately. The all-level four-player Cut-Throat matchup
keeps one of each legacy position, rather than sixteen seats.

For 301 Open In/Double Out simulations, net game PPR is respectively
12.16/18.97/43.92/69.73. A separate 1,000-dart D16 probe converts a 32-point
checkout on 1.2/4.0/15.8/26.4% of darts. The script also reports turn distributions,
Busts, closing efficiency, penalties, Cork medians/near-Bull frequency and small
matchup samples. Stronger tiers generally perform better; lower tiers can still
win some seeded games. Easy did not close all Cricket targets in the
sampled 30-round games, which therefore use normal cap settlement. These are
Gamebox tuning measurements, not real-world player classifications or guaranteed
scores. Physical phone pacing/performance still benefits from manual playtesting.

### Gameplay viewport

The same fixed viewport holds essential gameplay information in every mode.
Above 760px, players occupy the left column, the board the centre and the mode
panel the right. At narrower widths, a compact 2x2 player summary sits above the
board and the mode panel sits below it. The mobile viewport is portrait (3:5),
desktop is landscape (3:2). The page header stays visible and the game fits in the
remaining screen height from the initial ready screen onward. Start/Restart do
not hide page sections, change viewport geometry or force a scroll. The native
lobby dialog contains slots, invitations, contextual rules/help and detailed
post-leg statistics. The single Room toolbar action remains available during play,
with Invite/Join inside that dialog and
match settings locked. No mobile/desktop scoring branches are needed.

Panel bounds stay constant across Practice, X01, Cricket and Count-Up. Primary
scores appear only in the player summary. The mode panel shows three individual
turn darts and subtotal, Cricket's seven-row mark matrix, or practice release
feedback. Numbered/coloured seats link four-player marks to the player summary
without long names in table headers. Current player, dart, mode, leg/round and
optional timer remain visible. Completed turns retain their three results under
an explicit "Last turn" label until the next player throws. Cork replaces mode
details with one dart and its distance. Practice player cards show per-slot darts,
and its feedback preserves the established free-throw interaction.

After the first-player presentation finishes, player cards and Cricket columns
follow the Leg's cyclic throwing order, starting with `legStarter`. Cork comparison
rows use the same display order. Original seat numbers, colors and identities stay
attached to each player. The display stays fixed within a Leg, including departures
and tie-breaks, and rotates only for the next Leg's starter. Opening Cork and random
draws keep the original seat order until their presentation ends. This is a HUD-only
rotation; accepted participant order, owners, scoring and history are unchanged.

Cricket's 1/2/3 marks use the shared inline Lucide `slash`/`x`/`circle-x` SVGs
through the injected `ArcadeCommon.icon` helper. Their diagonal strokes stay at
45 degrees and inherit the cell's color, independent of system font glyphs.
The slash renders at 80% scale to balance its longer diagonal against the other marks.
Empty marks keep the dot, withdrawn seats keep the dash, and existing accessible
cell labels describe the mark count while the SVG is decorative/non-focusable.

`cricketBoardFocus()` supplies presentation-only target emphasis in ordinary
Cricket. The renderer keeps all active target fills in their standard colors,
including dark 20/18 beds, with no extra outlines. Static soft halos accent active
target labels and Bull, with extra halo on 20/18's scoring rings and labels.
The blur follows canvas backing scale and disappears on global closure. It uses
brighter, slightly larger bold labels and draws unrelated beds at 35% opacity.
Targets closed by every non-withdrawn player fade to 22% with subdued labels;
closing only the current player's marks does not fade a still-useful scoring or
penalty target. Lobby previews use the selected mode without stale match marks.
Cork and other modes retain the ordinary board palette. This reads accepted
`viewMatch` state and does not change scores, geometry, gestures or physics.

Pointer-downs in `#throw-surface` or `#mode-panel` can begin a throw, allowing a
mobile flick to start below the board. Buttons, links, inputs, player cards and
result overlays keep normal interaction. History/lobby dialogs block throwing
behind them; history scrolling uses native vertical touch scrolling. Movements
and releases can continue across the window. Secondary pointers are ignored and
resize cancels a gesture. The
renderer is cropped around the existing board centre, without changing gesture
maths or ballistics. Desktop and mobile use the same canvas scale, with the board
centre at 44% and 46.5% of their board regions respectively. Backing resolution
follows its display size. The adjustable `pitchOffsetDeg` rigidly rotates the
gesture-derived launch velocity in Y/Z, preserving speed, release point and
camera. `handYOffset` sets the release height relative to the Bull in millimetres.
Detailed Count-Up statistics are expandable
after a Leg inside the lobby.

`js/games/darts/throw-guide.js` is a presentation-only first-use guide. It outlines only
the existing board surface and mode panel, with touch/mouse instructions and
below/right wording matching the layout. It waits for `canThrow` on a local
human turn, yields to notices, handoff, dialogs and active gestures, and uses a
compact single-line hint when the board region is short. It changes no grid or
board dimensions. An accepted pointer gesture or manual dismissal saves
`arcadeGames:darts:throw-guide:v1` through the shared storage helpers. Invalid or
cancelled gestures, CPU submissions and rejected online throws do not complete
it. Existing Throwing controls in the Room dialog can request the hint again;
that request waits for the next eligible human turn if necessary.

The contact dot and short trail read at most ten existing `gesture.samples`,
converting them back to CSS coordinates without adding or changing samples.
They are pointer-transparent, disappear on release/cancellation/input loss, and
never show aim or predicted flight. Reduced motion retains only the contact dot.
Only the real pointer path supplies the completion callback to `submitGesture`;
CPU scheduling, synthetic input, scoring and networking are unchanged.

Timed local matches, including host-only invitation rooms, use the same wall-clock
deadline policy and cannot pause; Timer-Off local matches can pause. Local expiry
waits while an accepted dart is
flying so its score cannot be applied to a newly advanced slot. Online clients
present the accepted throw before showing its updated score/history; presentation
does not apply a second physical pitch transformation.

`js/games/darts/opening.js` presents the already selected random starter once, at the start
of a competitive Match with two or more players. Local Start and the shared room's
atomic start patch record the chosen slot and timestamp, then delay `readyAt` and
`turnStartedAt` by 1900 ms. Player cards cycle for 1000 ms and the accepted starter
is named for 900 ms; reduced motion shows that starter immediately. Feedback blocks
human and CPU input during the presentation, and the ordinary turn receives its
full timer afterward. Shared clients derive the display from the accepted timestamp,
so repeated/delayed snapshots do not restart it. Practice, solo Count-Up, opening
Cork and later-Leg rotation retain their existing behavior.

`js/games/darts/feedback.js` coordinates local presentation only. A transition between two
different slots owned by this device requires Ready to Throw; no handoff appears
for solo play, consecutive darts or a remote-to-local transition. A pending
handoff cancels gestures and blocks board/mode-panel input until confirmation,
then requires a fresh press. A confirmation retains its displayed turn key so a
timeout cannot redirect a stale click to a later player. Enabled timers continue.

Accepted landed events, identified by match ID and accepted throw sequence,
drive Bust rollback explanations and actual Cut-Throat recipient badges. The
presentation coordinator deduplicates events across snapshot refreshes. Results
take priority over handoff, then Bust, turn notice and ordinary hit feedback.
Bust briefly explains the accepted restored score before showing any pending
handoff; input is blocked throughout. Timings are centralized in
`DartsFeedback.TIMING`. Returning to the lobby clears transient presentation.
HUD result explanations use `legEndReason`/`endReason`, mode and accepted winner
score/distance, distinguishing Leg wins from final Match wins and Cork distance
from the original mode's points. This layer does not alter scoring or deadlines.

A landed accepted winning event, or the last dart completing a Cork round, sets
`resultPending` for `TIMING.finalHit` (1000 ms), retaining its actual last-dart
result for the hit toast. Cork captures a compact completed comparison (at most
two history rows per player), so choosing the opening starter or clearing tied
distances cannot hide that last throw. The authoritative result/next phase is
already accepted; only presentation waits. Still-playing opening/rethrow outcomes
block the next local gesture during the hold, without resetting turn timers.
Afterward, opening Cork identifies the starter in the handoff or a nonblocking
notice; a tie reveals the eligible rethrow and handoff, while a Leg win uses the
existing result overlay. A newer accepted sequence cancels an obsolete hold.
Repeated snapshots do not extend the interval. HUD result
visibility updates outside its content cache so expiry reveals the result even
without a new accepted state. New match/Leg/lobby transitions clear pending
presentation; timeout/forfeit endings have no artificial winning-hit delay.

A normal third dart that switches players or enters Cork also uses this 1000 ms
hold (`finalHit.turnEnd`). The accepted scoring/turn transition happens normally,
but the hit toast retains the actual result before any turn notice or same-device
handoff can cover it. Human input and CPU scheduling wait; afterward, a queued
turn notice receives its full normal duration. The next accepted hit clears that
notice so it cannot obscure the first dart of the new turn. Bust explanations and
existing winning/Cork holds retain their own behavior. Repeated snapshots do not
restart the hold, and newer accepted sequences/reset cancel it. This adds no room
writes or deadline changes; solo turns without a player change keep their pacing.

During active Cork, the top meta prioritizes a short purpose label instead of
ordinary X01 rules. The existing mode region shows a compact Cork comparison
panel: current eligible players, physical hits and millimetre distances, with
previous-round distances retained for excluded players and those awaiting a
rethrow. Names/seat colours identify the field; excluded players never appear
as waiting. This is derived from accepted phase/history data, not another score
store. No scoring or physical comparison code changes for presentation.

Cork phase notices use match/Leg/purpose/round/eligible-field identity, so repeated
snapshots cannot replay or extend them. Opening, tied-result and direct-limit
purposes have distinct copy. A rethrow gets a new notice. Pending handoff takes
priority; the Cork notice waits until confirmation and remains nonblocking.
Resolved phases, results, lobby and new matches discard queued notices. Existing
timers and Bust/final-hit timing continue independently.

The meta button contains one full text strip. `ResizeObserver` measures actual
overflow and only animates the hidden distance, with 1.8-second endpoint pauses
and roughly 20 pixels/second movement. Content/width changes reset the animation;
clock and ordinary snapshot refreshes do not. Reduced motion cancels it. The full
text is always available through the button's accessible label/title and a small
tap/keyboard popup, dismissed by Escape or an outside click. Only this rules/phase
strip moves; active-player information, timer, controls and viewport geometry stay
stationary.

### Throw history

Click a player card for that player's records, or History for the entire roster.
The dialog filters by player and shows newest turns first: leg, per-player round,
three individual hits, effective turn points, resulting score, and bust/checkout/
timeout/departure/in-progress status. Cut-Throat lists actual penalty recipients;
Cork lists one dart, tie-break round and distance. Reading history does not pause
a timed turn; a visible note explains this while its timer is running.

Rules maintain `game.history` and `game.historyDropped` in each accepted state
transition. Shared execution commits these with scoring in the same guarded
transaction; a host-only invitation match keeps them locally until returning to
the lobby. Each turn is appended once and updated as its darts land;
rejected or duplicate submissions cannot create extra records. History survives
Leg changes and brief reconnects. Returning to the lobby preserves the finished
game; a new match clears history. Departed players keep names through the match
roster. Solo Practice stores one record per accepted throw with `leg:0`;
multiplayer Practice stores three-dart turns while rotating seat order without
a winner or round limit. Both local and remote Practice use the same rules data.
There is no profile or permanent archive.

To bound RTDB room payloads, retain the latest 500 turns per match, or 500 throws
in solo Practice. A visible notice appears if older records were trimmed. An open
history dialog refreshes without resetting its filter, focus or the visible row
when new records arrive. Native modal focus trapping, Escape/Close and restored
player-card focus support touch and keyboard use. Game shortcuts do not propagate
out of these dialogs.

Modes and scoring live in [rules.md](rules.md#darts); network guards and departure
policy live in [ROOMS.md](ROOMS.md#darts-room-and-match-protocol). Run the checks listed in
[DEBUG.md](DEBUG.md#darts-checks).

## Sumbreak implementation

Single-player puzzle on the shared `PuzzleCommon` shell; no Firebase or network use
(solves are logged locally like the other puzzles). Rules for players live in [rules.md](rules.md#sumbreak); checks in
[DEBUG.md](DEBUG.md#sumbreak-checks).

The player-facing name is **Sumbreak** in both languages, after LinkedIn's puzzle with
the same rules. The canonical page is `games/sumbreak.html`; scripts, tools, CSS classes
and i18n keys use `sumbreak` names and `Sumbreak*` browser globals. It was first called
Fuse: `games/fuse.html` is a redirect preserving the query string and fragment, and the
persistent identifiers keep that name — the launcher and shell game ID `fuse` (so earlier
solve logs still count and the launcher's `fuse_*` strings still apply) and puzzle ids
`fuse-<tier>-<seed>`.

| File | Global | Role |
| --- | --- | --- |
| `js/games/sumbreak/rules.js` | `SumbreakRules` | Tile types (numbers, ×2, ×4 and +1 to +5), board model, the one merge definition, status, solvability conditions |
| `js/games/sumbreak/solver.js` | `SumbreakSolver` | Exact search: outcomes per merge, solutions, counts, state budget |
| `js/games/sumbreak/reasoning.js` | `SumbreakReasoning` | Human techniques, hint steps, the trial-and-error difficulty measure |
| `js/generators/sumbreak.js` | `PuzzleGenerators.sumbreak`, `sumbreakInternals` | Shapes per tier, reverse construction, tier and fairness checks, curated fallbacks |
| `js/games/sumbreak/worker.js` | — | Web Worker that runs the generator off the main thread |
| `js/games/sumbreak/game.js` | — | SVG view, input, hints, solution overlay, puzzle prefetch; owns the en/zh copy |

All modules except `game.js` and `worker.js` are DOM-free UMD files, so the Node checks
and the worker load the same code as the page.

### Tile model and extension points

A cell is `EMPTY` (`null`, permanently vacated), a non-tile occupant such as `BLOCK`, or
a tile object `{ type, … }`. `TILE_TYPES` gives each type a token (canonical keys,
serialization), a parser and a `tile` flag. `MERGES` maps `source>destination` type
pairs to the tile left at the destination, or `null`. `canMerge` / `applyMerge` /
`legalMoves` are the only merge entry points; play, search, hints and generation all
go through them. `createRules({ tileTypes, merges, adjacency, conditions })` builds a
variant: `adjacency: 'king'` enables diagonal merges.

Multiplier tiles (`mul(2)`, `{ type: 'mul', factor: 2 }`, text `x2` or `×2`; likewise
`mul(4)`) are a tile type like numbers: `num>mul` leaves the multiplied number in the
multiplier's cell, `mul>num` multiplies the number in place, and `mul>mul` is not a
merge. Adder tiles (`add(3)`, `{ type: 'add', amount: 3 }`, text `+3`) work the same way
but add: `num>add` and `add>num` leave the number plus the amount. Two wildcards (any
multiplier or adder) never merge. A wildcard counts toward the tile count, so it must be
used before the puzzle is won. The rules accept any power-of-two factor, any positive
amount and any positive number; puzzles use ×2, ×4 and +1 to +5, so numbers such as 3, 5
and 6 appear once an adder is on the board.

Invariants that only hold for numbers and wildcards (numbers only grow, a number
merges only with an equal number or a wildcard) are marked `numeric` and switch off when
another tile type is on the board; the test-only `star` type in the checks exercises
that. `partners(board, i)` is the shared notion of who a number could ever merge with:
neighbours holding a number no larger, or a wildcard. Only a wildcard's cell can take a
new value (a number cell only grows or empties), so `stuck` and `rivals` stay sound by
counting wildcard neighbours as partners. `odd-group` and `subtotal` skip groups a
wildcard touches (it can change one of them), and `half` is off while any wildcard is on
the board, since the total is no longer fixed. `subtotal` only checks a below-v group
when every number in it is v halved some number of times, since only those double up to
exactly v (3 doubles past 8). It tries v over doublings of the smallest number of each odd
part (1, 3, 5, …), so on boards of powers of two it is the old check. Connectivity
(`split`) holds for every type. The rules check confirms every contradiction against
brute force, thousands of claims on boards with ×2, ×4, +1 to +5 and numbers other than
powers of two included. The solver never assumes a sum or power-of-two invariant: it
only calls the rules. The generator's `REVERSE_OPS` list `{ prior, move }` pairs where
`applyMerge(prior, move)` reproduces the board, and `reverseBuild` re-checks every
step, so new tile types extend generation by adding an op. Blocked cells are supported
by the model, renderer and checks but no puzzle uses them yet. LinkedIn uses ×4 too
(its daily of 21 Dec 2026 had two ×2 and two ×4). LinkedIn's +N tiles are in: +2 and
+3 as on LinkedIn, and +1, +4 and +5 of this version's own; minus tiles are not.

×2 cells (a bonus under the tile, so 4 + 4 there made 16) were the first version of ×2
and were replaced by ×2 tiles. Walls (blocked cells inside the board) were tried as a
variant and dropped: they made puzzles easier, not harder.

### Exact solver

`analyze(board)` returns `won`, `dead-end`, `solvable`, `unsolvable` (legal merges
exist, all lose), `unknown` (state budget exhausted, default 300,000 states per call)
or `invalid`, with a `win`/`lose`/`unknown` outcome for every directed merge and one
solution. Results are memoized by canonical board key and pruned with the
contradictions below. `stats().exhausted` counts calls that ran out of budget.
`limit(total)` also caps every later call at `total` states explored in all
(`stats().explored`), until `limit(Infinity)`; `firstTryWin` uses it so its budget holds
inside each call. `learn(board, moves)` records a known winning line (replayed first, ignored if it does
not win), so the generator and the page start from the construction's solution
instead of searching for one; it never changes an exact answer.

`countSequences` counts every winning order. `countPlans` counts distinct solutions:
two merges commute when either order is legal and ends in the same position (always
when they touch disjoint cells, and for two ×2 tiles doubling the same number), and
the final merge's direction is always free, so a plan is a set of merges counted once
with sleep sets.
The game never claims a unique solution.

### Contradictions

`rules.js` `CONDITIONS`, each sound under the rules. They prune search and word hints.

| Id | Proof idea |
| --- | --- |
| `stuck` | A number whose neighbours are empty or larger numbers (no wildcard) never merges: numbers never shrink |
| `rivals` | Two equal numbers whose only possible partner is the same tile |
| `odd-group` | The smallest numbers only pair with each other or a wildcard, so each connected group no wildcard touches needs an even count |
| `split` | Empty cells are permanent, so separated groups never meet |
| `subtotal` | Numbers below v only merge with equal numbers until they reach v, so each connected below-v group of v-halvings that no wildcard touches sums to a multiple of v |
| `half` | A tile worth half the total merges last, so the rest must stay connected without it (no wildcard on the board) |
| `odd-parts` | Equal merges and multipliers keep a number's odd part (3 in 12) and an adder merge changes it for one tile, so every odd part on the board but one needs an adder of its own |
| `adder-sum` | With one adder, no multiplier and two odd parts, one part's numbers merge into a tile worth their total (only equal merges come first) and the adder must turn it into the other part |
| `budget` | Equal merges keep the total, an adder adds its amount and a multiplier adds (factor − 1) times the number it meets, so the last tile is the total plus those gains. With exactly one adder per odd part but one, no merge makes a new odd part, so the last tile and every number a multiplier meets are an odd part on the board times a power of two, the latter no smaller than the smallest number |

### Human reasoning and hints

Levels: 1 `final`, `lone`, `only-pair`; 2 `forced-pair`, `forced-wild` and the pairing contradictions;
3 `forced-reach`, `split`, `odd-parts`; 4 `subtotal`, `half`, `adder-sum`, `budget`; 5 `lookahead` (assume a merge, follow up to 3 forced
merges, hit a contradiction) and `trial` (a merge after which every merge is forced
through to one tile); 6 exhaustive search. A step is a forced merge (pair plus
direction argument), an elimination (all other merges refuted, so exactly one
wins), a free choice (refuted merges are traps, the rest verified by search) or a
trial (one merge shown to work; others may too). `span` counts the
merges a player must picture in one step. A number whose only partner is a wildcard is
forced to it (`forced-wild`) only when no other number can turn the wildcard's cell into
the same value first: in `8 x2 4` the 8's only partner is the ×2, yet the 4 must use it
first and leave an 8 beside the 8 (likewise `6 +2 4`), so the 4 is forced and the 8 is
not. `forced-reach` also drops smaller neighbours that can never grow into the number
(`canReach`: in place a number only doubles or meets a wildcard touching it now, each
once). Until a forced pair merges nothing else touches either cell, so merging it now
loses nothing. Lookahead follows the basic pairs and elimination first and these two only
when those leave the chain open, so they extend chains without changing any the basic
ones decide. Contradiction checks and forced follow-ups are cached per position in the reasoning
context, which `humanPath` shares across its steps; with ×2 tiles adding up to eight
legal merges each, this halved the cost of judging a 4×4 board.

`nextStep` checks candidates against exact outcomes, so a hint never recommends a
losing merge. It validates them easiest first and only classifies the merges a
candidate depends on (its move, or every alternative of a step labelled as verified
by search), and looks for trials only when no easier step holds. This picks the same
step as classifying every merge up front (the reasoning check compares the two on
every reachable state) without proving each losing merge loses, which on 4×4 was
most of the cost. With no technique left it returns a `search` step listing every
winning merge (unless `searchMoves` is false), and keeps any proved pair. Only Hard
puzzles meet such steps on their solution path; Easy and Medium ones meet them only once
a player has left it. Hint works like the other puzzles: one press
shows the step (pair ring, merge arrow, at most one refuted merge in red, and the
explanation in `#hint-banner`), the next press or any move hides it. The wording
never mentions search: a `search` step says only that no simple deduction applies,
and a free choice or free direction just says the merges work. On a lost position the
banner turns red, gives the contradiction and the number of merges to undo back to
the latest solvable position.

Both tiles of a ringed pair look alike, so the text names each by where it sits
relative to the other ("the top 1", "the bottom 1"). A refutation names its tiles too.
The tile the refuted merge would make is "the new" one. Any other tile it names is
still on the board, gets a dashed red ring (`sumbreak-ref-ring`) and is called "the 2
ringed in red". On a lost position the error rings already mark the reason's tiles.
Lookahead reasons describe a later position, so their tiles stay unnamed.

### Difficulty

Two measures, both of a player who never makes a merge whose result is `visiblyLost`
(no legal merge, or a level ≤ 2 contradiction):

- `Reasoning.trialMerges`: a depth-first player who tries merges smallest first
  (`mergeSize`: the source number, or for a wildcard merge the number it changes; board
  order among equals), undoes when stuck and remembers positions that failed. `waste`
  is the merges made beyond the minimum (tiles − 1), i.e. the merges made and undone.
  It is deterministic and can be capped.
- `Reasoning.firstTryWin`: the chance that a player who never undoes wins. It makes
  the first forced pair a glance shows (`forcedPairs(R, board, true)`: a `lone` pair in
  its only direction, else a `forced-pair` in either direction not visibly lost; never
  `forced-wild` or `forced-reach`) and otherwise picks uniformly
  among the merges not visibly lost. Exact and memoized per position; the solver
  only prunes lost positions, so the value does not depend on its budget.

`DIFFICULTY` in the generator:

| | Easy | Medium | Hard |
| --- | --- | --- | --- |
| `waste` | 3–40 | ≥ 80 | ≥ 80 |
| `firstTry` (%) | ≥ 25 | ≤ 20 | ≤ 5 |
| `search` steps | no | no | yes |

Waste tells Easy from the rest, but a player who makes the obvious merges skips most
of a smallest-first player's trial and error, so waste alone stops telling hard 4×4
boards apart; the first-try chance tells Medium from Hard. (An early Hard tested waste
≥ 80 only and had a median first-try chance of about 28%.) Easy and Medium puzzles must
also be fair: `humanPath(..., { stopAtSearch: true })` must reach one tile with no step
needing search, so every hint explains itself. Hard drops that: its path may take steps
no technique explains, whose hints show a winning merge and say only that no simple
deduction applies, as long as no position on the path needs more than `HINT_BUDGET`
solver states.

The earlier tiers (`maxLevel` plus a casual player who merges at random among moves
that do not look lost) modelled a random player; a real one merges small tiles first
and undoes, so Hard felt easy, and the largest tier lived in an offline 4×4 bank.
Calibration (`tools/sumbreak/calibrate.js`, 40 random boards per kind) found:

- Small boards cannot be hard. Among reason-solvable boards, the waste p90 is 0 on
  3×3 and 44 on 3×4, against 80 for Medium and Hard. 2 of 40 3×4 boards reach Medium
  and none Hard. 3×3 and 3×4 / 4×3 suit Easy, and 4×4 suits Medium and Hard.
- ×2 tiles make boards harder to reason through. Reasoning alone solves 88% of 3×3
  boards, 55% of 3×4, 48% of 4×4, 38% of 4×4 with one ×2 and 5% with two. Two on 4×4
  cost about five times as much to judge. Walls made boards easier.
- Two ×2 tiles on 4×4, judged as the generator does, qualify for Hard on 0.94% of
  attempts (one ×2 or none: about 1.6%), at a median of 6 s a puzzle, with first-try
  chances of 4–19%. For Medium they qualify on 0.47%, at a median of 7 s and up to
  28 s, and 200 attempts would often run out. So Hard draws two ×2 tiles at weight 3
  against 1 each for none and one, which serves two in about half its puzzles, and
  Medium keeps at most one.
- Harder Hard: among boards that pass the old Hard test, the median first-try chance
  is about 26% on 4×5 (four times the cost of 4×4) and about 17% on 5×5 (about 20 s
  a puzzle). Two ×2 tiles on 4×4 give about 19% at about 5 s, and a ×4 tile behaves
  like a ×2. Selecting 4×4 boards at ≤ 20% keeps about 1.6% of attempts and costs
  about 2 s a puzzle, so Hard selects instead of growing the board. Allowing one
  step that needs search would keep about 9%, but its hint could not explain itself.
- ×4 tiles add variety, not difficulty. With `FACTORS` at ×2 2 : ×4 1, the generator
  matched the ×2-only one run under the same load: about the same time per puzzle and
  the same first-try chances (Medium median 38% against 37% over 100 seeds, Hard 12%
  against 13% over 30). A ×4 board qualifies for Medium a little less often, so
  Medium serves multipliers in 42 of 100 puzzles instead of 54.
- +2 and +3 tiles keep the tiers' measures, since the same judge applies, but qualify
  less often: on 4×4 a one-adder build fails about one time in five (an adder needs a
  4 or 8 beside an empty cell at the right moment) and a built one qualifies for
  Medium about half as often as a multiplier board (400 attempts each: +2 1.0%, +3
  1.5%, ×2 3.0%, none 2.3%). Failed builds are cheap and adder boards are quicker to
  judge, so an adder hit costs about as much as one without wildcards, less than a
  multiplier hit. Lowering the final exponent for adders made builds fail more, not
  less. Two wildcards with an adder qualify for Hard on about 0.3–0.5% of attempts
  (two ×2: 1.25%), so Hard serves adders mostly next to a ×2. Medium draws one
  wildcard at weight 2 against none at 1, which serves adders in 16 of 100 Medium
  puzzles (12 at weight 1) at the same speed.
- Final tiles of 3×2^k on adder boards. Without adders an odd part only scales every
  number. With one, the number an adder meets (w − k) is usually the only one outside
  the final tile's odd family (6 from 8 and +2 among powers of two), which gives the
  adder merge away; and for 3 or 5 an adder can only meet 3, 6, 12 or 5, 10, so builds
  rarely placed it. Placing an adder as soon as a number can take it and splitting
  off-family numbers `OFF_FAMILY` (8) times as often fixes most of it. Over 600 4×4
  builds per mix, one adder (+2, +3) gave 14 Medium and 7 Hard boards before, 18 and
  15 with odd part 1 and 8 and 3 with odd part 3; two wildcards with an adder (×2 +2,
  ×2 +3, ×4 +3, +2 +3, +3 +3) gave 9 and 8 before, 9 and 10, and 5 and 3. Odd part 5
  never got past 3 qualifiers in 400 builds. `ODD_PARTS` drew 3 at weight 3 against
  1 at weight 1, so about half of adder puzzles ended on 3×2^k, while adder attempts qualified about 3/4
  (Medium) and 2/3 (Hard) as often as before.
- Wider reach, more odd parts, no common factors. Played, the adders still felt
  limited: in 41% (Easy), 40% (Medium) and 33% (Hard) of adder puzzles every number
  and adder shared a factor (multiples of 3 with +3, even numbers with +2), so the
  board played like one with +1, and the last tiles took only 6 to 8 values per tier.
  The tight `ADD_REACH` (3) caused both: 3, 5 or 7 families left an adder little to
  meet. Over 300 4×4 builds per odd part and mix (+2, +3, ×2 +3, +2 +3), dropping
  boards with a common factor, Medium and Hard qualifiers for odd parts 1/3/5/7 were
  17/2/2/2 at reach 3, 31/10/12/6 at 7, 25/17/14/13 at 15 and 29/15/9/13 with no
  limit, which put numbers such as 445 and 317 next to the adder. Odd parts 9 to 15
  gave 0–3 per 300 builds and numbers in the hundreds. At reach 15, placing adders as
  soon as they fit gave 69 qualifiers against 58 for the multipliers' rule (within
  noise), but always made the adder's sum the largest allowed (32 or 48) and built
  about a fifth fewer Easy 3×3 boards, so adders now follow the multipliers' rule.
  Over 1500 Easy, 2000 Medium and 3000 Hard attempts the version before served 53, 4
  and 3 adder boards without a common factor, this one 68, 8 and 11. A number outside
  the main odd family still touches an adder at the start in 89% (Easy) to 100%
  (Medium, Hard) of adder puzzles, and is the only one in 52–63%.
- Odd-part reasoning. Odd parts decide what a lone adder does: with two odd parts, the
  smaller family merges into one tile and takes the adder. `odd-parts` and `adder-sum`
  teach the path and hints this; at levels 3 and 4 they sit above what `visiblyLost`
  uses, so waste and first-try chances are unchanged. Over 300 4×4 builds per odd part
  and mix, one adder (+2, +3, ×2 +3) qualified on 39 of 3000 attempts and none had an
  adder trap (an adder merge that no contradiction flags right after it, yet loses,
  checked along a solution); two adders (+2 +3, +3 +3, +2 +2) qualified on 23 of 3300,
  7 with a trap, such as two +3s that both touch the 1 where only one also reaches
  the 5. The rules barely raise how many boards pass the human path (two adders: 3% of
  those within waste; +2 alone: 11%), which mostly stops in the 4×4 opening, where
  losing equal merges go unrefuted. From the same seed, 2000 Medium attempts gave the
  same 49 puzzles and 3000 Hard attempts 31 instead of 28 (the 3 extra with two adders)
  at the same cost per attempt; 4 of 60 Hard seeds changed puzzle, none of 60 Easy.
- Two equal adders on Hard. Traps come almost only from two equal adders: over every
  run below, 12 of 33 served +2 +2 puzzles and 20 of 47 +3 +3 had one, and none of 35
  +2 +3 (different amounts let odd parts settle which adder does what). Over Hard seeds
  1–120, adding to Hard's `WILD_COUNTS` a bucket of two adders (any, weight 1 or 2) or of
  two equal adders (weight 1 or 2) served 12 (as before), 23, 33, 11 and 36 two-adder
  puzzles, 1, 3, 13, 2 and 13 with a trap, with first-try chances of 6/13/19% to
  8/13/18% and no fallback to `CURATED`. Two equal adders at weight 2 cut puzzles with a
  multiplier from 62 to 45 and raised the median attempts from 68 to 94, with the worst
  seed about as slow (20 s with six runs side by side), so Hard draws them at weight 2.
- Total budget. Boards mixing an adder and a multiplier mostly stopped in the human path:
  nothing told a player that, say, ×2 must meet the number that fills the gap to the
  next power of two. `budget` teaches that at level 4, so again waste and first-try
  chances per board are unchanged. Over 4000 Hard attempts per mix, ×2 +2, ×2 +3, ×4 +2
  and ×4 +3 served 29, 31, 40 and 17 puzzles instead of 15, 20, 25 and 11; over 12000
  Hard attempts 121 instead of 105 (two multipliers 21 instead of 10, a multiplier and
  an adder 14 instead of 9, every earlier puzzle kept), and 8000 Medium attempts gave
  the same 312 puzzles. 8 of 60 Hard seeds changed puzzle (3 to a multiplier and an
  adder, 5 to two multipliers), none of 60 Easy or Medium, and Hard's mean attempts
  went from 130 to 120. Two further ideas were measured and left out: building the
  second wildcard onto the piece the first one split off (add, then multiply) served
  356 mixed puzzles on the same attempts, all with the two wildcards interacting, but
  with larger numbers (more than 512 in 11% instead of 7%); and requiring a choice of
  which tile a wildcard takes that only a level-3 or deeper rule refutes kept 78% of
  today's yield at about 30–50 ms per board, while most traps that no rule refutes are
  about which way an equal pair merges rather than which tile.
- Wildcard partners. LinkedIn's daily `. 1 3 ./1 1 +2 5/1 +2 6 +2/. 50 +2 24` stopped
  the human path at its second merge: once the top 1 has merged, the 3 touches only the
  +2 and empty cells, and none of the 2, 5 and 6 beside the +2 can ever be a 1, so 3 + 2
  must happen now, which no rule said. `forced-wild` (level 2) and `forced-reach` (level 3) say it, and with them
  reasoning alone solves that board; looking further ahead did not. Exhaustive search
  confirmed all 674 claimed pairs in a prototype run. On the old weights they took Hard's
  mean attempts per seed from 108 to 19, since wildcard boards now pass the human path
  far more often (per 4×4 Hard attempt: none about 1.3%, one wildcard 3%, two 5.5–6%),
  and that crowded out boards without wildcards: 4 of 120 Hard seeds instead of 27, 17 of
  60 Medium instead of 27. Hard now draws none at weight 8 against 3 (one), 3 (two) and 2
  (two equal adders), and Medium none at 2 against one at 3. Over 240 seeds of each, Hard
  serves 23% without wildcards (23% before, over 120), 20% with one, 35% with two and
  23% with two equal adders (22%), and Medium 48% without (45%), 33% with a multiplier
  (33%) and 19% with an adder (22%). Hard's first-try chance is 3/10/17% (5/13/17%) and
  its mean attempts 34; over seeds 1–30, four runs side by side, the median Hard puzzle
  takes 0.8 s instead of 2.8 s (worst 4.5 s instead of 7.7 s) and Medium 0.65 s instead
  of 0.86 s. Every Hard seed changes puzzle, 38 of 60 Medium and 6 of 60 Easy. The human
  paths of 169 of 240 Hard and 93 of 240 Medium puzzles take one of the two steps
  (forced-wild 202 times and forced-reach 68 on Hard). Lookahead first tried every
  forced pair in board order, which changed chains the basic pairs decided and cost a
  curated Hard puzzle its level-5 refutation, hence the basic-first order.
- Milestone builds. LinkedIn's boards read as snowballs: each number is a running total
  caught at some size, and adders step one up a notch. Splitting only active tiles
  (`milestoneBuild`) and stopping before the board is full built such boards; on a
  prototype engine, leaving cells empty raised four +2s from 3 to 22 Hard puzzles per 1000
  attempts and banning adder ladders to 38. Judged by the shipped engine over 3000
  attempts per mix, +2 +2 +2 and +2 +3 +3 gave 43 and 46 Hard puzzles per 1000 within
  `ADD_REACH` 15 and 41 and 52 with reach 25, so they keep the usual reach; 7% more had an
  empty row or column and are dropped. An attempt takes about 11 ms. In Hard, at weights
  none 11, one 3, two 3, two equal adders 2 and milestone 8, 480 seeds served 36%
  milestone puzzles, 18% without wildcards, 13% with one, 21% with two and 11% with two
  equal adders. The first-try chance is 1.6/6.6/15.2% on milestone puzzles and
  3.5/10.3/17.3% on the rest (3.0/8.5/16.9% overall); milestone boards have 12, 13 and 14
  tiles in 56, 71 and 47 puzzles, and their largest number has a median of 28 and a p90
  of 40. Mean attempts stay at 32; over seeds 1–30, four runs side by side, the median
  Hard puzzle takes 0.73 s instead of 0.76 s and the worst 2.3 s instead of 3.8 s. Every
  Hard seed changes puzzle; Easy and Medium are unchanged.
- Tiers reshuffled. Hard's limits (reasoning alone, at most three wildcards, three adders
  on milestone boards) came from fairness and speed rather than from what makes a puzzle
  hard, so that Hard became Medium unchanged (seeds 1–120 give the same puzzles, metrics
  and attempts) and the former Medium (first-try 25–70%) was dropped. The new Hard keeps
  only speed as a limit. `WILD_COUNTS.hard` draws zero to eight wildcards of any kind
  (neither build places nine on 4×4). Its milestone builds take multipliers too, with
  adders reaching 25 times what they add and odd parts 1–25 (`MILESTONE_DRAWS`). Its path
  may take search steps, and its first-try cap is 5%. Once search is allowed nearly every
  4×4 board with waste ≥ 80 has a complete path, so the first-try chance does the
  selecting and runs first. At ≤ 5% a full build qualifies on 2% (eight wildcards) to 26%
  (three) of attempts, and a milestone build on 0.1% (eight) to 7.7% (four), at 0.07–1.2 s
  a puzzle; the weights are set against those rates. Full boards with many multipliers
  reached a last tile of 458752, so `MAX_TILE` (9999) drops builds whose last tile has
  more than four digits. On some boards (all one number, or many multipliers)
  `firstTryWin` explored up to 100k states and took 7–22 s, which over 300 seeds put the
  p99 at 10.3 s and the worst at 27 s. Candidates take 400/3800/11000 states
  (p50/p90/p99), so `FIRST_TRY_BUDGET` (10000; past it `firstTryWin` returns NaN and the
  board is rejected) loses 3.4% of the boards that would qualify (20000: 1.7%). With it
  the p99 is 5.3 s and the worst 6.1 s, four runs side by side. Easy moved from waste 0–2
  to 3–40 with first-try ≥ 25%, which 9.7% of attempts meet, so the three tiers no
  longer overlap.
- +1 to +5. Adding one more wildcard to the four (+1, +4, +5, +7 or ×8; 300 Easy, 100
  Medium and 100 Hard seeds each, four runs side by side) left every tier's first-try
  chances and Easy's speed as they were and no seed fell back to `CURATED`, so like ×4
  they add variety, not difficulty. +1 and +5 cost Medium nothing (median 0.6–0.7 s
  against 0.6 s); +4 took 1.0 s and +7 1.5 s (worst 14 s). ×8 put last tiles up to 8192
  on Hard and needed 28% more attempts there. All of +1 to +5 at weight 3 each, like +2
  and +3, made adders 2.5 times as likely as multipliers, and Medium served ×2 in 8% of
  puzzles instead of 19%; with ×2 at 10 and ×4 at 5 multipliers keep their share (Medium
  21% and 11%, Hard 76% and 36%) and each adder appears in 21–27% of Medium puzzles
  (+2 and +3 were in about half each). Side by side with the four (150 Medium and 150
  Hard seeds), Medium took a median of 1.1 s against 0.9 s (worst 7.9 s against 5.8 s)
  and Hard 0.75 s against 0.68 s (worst 6.3 s against 5.2 s). Every tier's puzzle per
  seed changes.
- 4×5 on Hard. With only 4×5 drawn (40 seeds each, four runs side by side),
  candidates are harder than on 4×4: the first-try chance of boards reaching it has a
  median of 14% on Medium (22% on 4×4) and 4% on Hard (11%), and served puzzles stay in
  range (Medium 8%, Hard 1%). Medium took 2.6 s a puzzle (p90 7.1 s, worst 11 s) against
  0.5 s, so it stays 4×4. Hard took 1.0 s (worst 8.6 s) against 0.4 s and needs fewer
  attempts (63 against 127), so Hard draws 4×4 at weight 3 and 4×5 at 2 (at first 4×5
  and 5×4 at 1 each, measured below), milestone builds leave 2–4 cells empty on either
  (`MILESTONE.holes`), and
  `WILD_COUNTS.hard[20]` is weighted from rates measured there. Full 4×5 builds with six
  to eight wildcards took 65% of judging time for 9% of puzzles (16 s per puzzle with
  eight), mostly in `firstTryWin`, where one solver call could run to 50k states (14 s)
  before the budget was checked; full builds there stop at five, milestone builds carry
  six to eight at twice the weight, and `Solver.limit` makes the budget hold inside a
  call. A fresh hint at the start of a 4×5 board can explore 14k states and take 3–7 s
  in Node; the page's solver learns the stored solution, and with it the slowest hint on
  25 such puzzles took 2.0 s (p90 0.57 s), with the same steps. Hard seeds change; Easy
  and Medium give the same puzzles (seeds 1–40 compared).
- Boards never taller than wide. A 4×5 board on a phone is about 140 px shorter than a
  5×4 one, so the difficulty buttons, the board and the hint fit on screen together, and
  its cells stay over 44 px at 320 px; on a computer the board fits the same 420 px
  square at the same cell size and leaves the page shorter. So Hard draws 4×5 at the
  weight 4×5 and 5×4 had together, Easy 3×4 at the weight 3×4 and 4×3 had, and the curated
  4×3 Easy board is turned to 3×4 (orthogonal merges make it the same puzzle). Side by
  side over Hard seeds 1–150 the two took the same time (mean 0.87 s against 0.86 s,
  worst 4.1 s against 3.7 s), and Easy keeps its measures (first-try 28/47/73% over 300
  seeds). Easy seeds whose attempts drew 4×3 change (51 of the first 100); Medium's do
  not.
- Wildcard flavors. LinkedIn's daily of 21 Dec 2026 (`x2 128 1 x4/16 32 4 4/2 2 8 4/x4 2 2
  x2`) passes Hard's judge: first-try 0.34%, one search step, one plan, 4 of its 26 first
  merges winning. Hard could build it, but drawing each wildcard independently made full
  4×4 boards of four multipliers alone rare (none in 300 puzzles). With every wildcard of
  a board drawn from one flavor (150 Hard seeds each, three runs side by side), multipliers
  alone gave first-try 0.1/0.7/3.9%, 17% with at most one search step, 19% one plan and
  medians of 2.5 s a puzzle and 1.0 s for the first hint at p90; adders alone 0/0.1/2.0%,
  10%, 40%, 1.7 s and 2.1 s; mixed draws 0/0.5/3.4%, 19%, 28%, 1.6 s and 1.6 s. Pure
  flavors qualify on 2.7% of attempts against 1.2%, so `FLAVORS.hard` weighs mixed,
  multipliers and adders 9 : 2 : 2. On Easy and Medium flavors changed nothing measurable
  (boards there mix 1% and 12% of the time), so they keep independent draws and their
  seeds. Hard seeds change.

With 30 seeds per tier, generated waste (p10–p90) runs 0 (Easy), 90–1459 (Medium) and
126–1562 (Hard). The first-try chance
(p10/p50/p90) is 43/71/100% on Easy, 25/38/52% on Medium and 5/13/20% on Hard, measured
before ×4; with it, Medium is unchanged over 100 seeds and Hard is 6/12/17%.
Multipliers appear in 48 of 100 Easy puzzles, 42 of 100 Medium and 23 of 30 Hard, two
of them in 16 Hard puzzles; 37 of those 131 multiplier tiles are ×4. With +2 and +3,
wildcards appear in 44 of 100 Easy puzzles (22 with an adder), 50 of 100 Medium (16)
and 19 of 30 Hard (5: three alongside a ×2, one with +2 and +3, one alone). Medium's
first-try chance is 25/42/66% and Hard's 7/13/18%. Over 120 Hard seeds, 41 puzzles
have two wildcards and 2 fall back to `CURATED`. With odd parts on adder boards, over
200 Easy, 300 Medium and 120 Hard seeds, adders appear in 37, 52 and 27 puzzles, and
27, 29 and 13 of those end on 3×2^k (24 to 1536). Medium's first-try chance is
25/37/50% and Hard's 5/13/18%, the same for adder puzzles, and 9 Hard seeds fall back
to `CURATED` (a run that only scaled boards, with identical verdicts, gave 8, so
mostly chance). With `ADD_REACH` 15, odd parts up to 7 and no common factors, adders
appear in 27, 50 and 27 puzzles of the same seeds, none with a common factor (15, 21
and 9 before), and their last tiles take 11, 10 and 11 values (8, 6 and 8 before),
with odd parts 1/3/5/7 in 9/1/6/11, 14/5/15/16 and 9/1/9/8 puzzles. Medium's
first-try chance is 25/37/58% (adder puzzles 25/28/50%) and Hard's 6/13/19%; with
300 and 800 attempts no seed falls back to `CURATED`. With two equal adders drawn on
their own, 88 of 120 Hard puzzles have wildcards, 58 two of them, 54 an adder and 36 two
adders (33 equal), and Hard's first-try chance is 8/13/18%. With `budget`, 93 have
wildcards, 66 two of them (19 a multiplier and an adder, 18 two multipliers), 55 an
adder and 29 two adders (26 equal), first-try 5/13/17%, and none falls back to `CURATED`.
With `forced-wild`, `forced-reach` and the new weights, 186 of 240 Hard puzzles have
wildcards, 139 two of them (46 a multiplier and an adder, 25 two multipliers), 138 an
adder and 68 two adders (54 equal), first-try 3/10/17%; 125 of 240 Medium puzzles have a
wildcard (46 an adder); none falls back to `CURATED`. With milestone builds, 393 of 480
Hard puzzles have wildcards: 174 are milestone boards (three adders, 12–14 tiles), 156
have two wildcards (65 a multiplier and an adder, 24 two multipliers, 67 two adders, 54
of them equal), and 348 have an adder; first-try 3/8.5/17%, none falls back to `CURATED`.
With the tiers reshuffled, over 300 Easy, 100 Medium and 300 Hard seeds, none falls back
to `CURATED`. Easy has wildcards in 39% of puzzles (two in 3%), waste 3/6/29 and
first-try 28/47/73%. Medium (the former Hard) has first-try 3/7/17% and 35% milestone
boards. Hard has none to eight wildcards (3, 10, 9, 15, 13, 18, 14, 10 and 7%), 58%
milestone boards, 68% mixing multipliers and adders (19% multipliers only, 9% adders
only), 0, 1, 2, 3 and more search steps in 7, 15, 21, 20 and 37%, first-try 0/0.6/3.7%,
a largest starting number of 32/448/2048 (p50/p90/max) and a last tile of 144/1792/8192.
With +1 to +5, over 300 seeds per tier, none falls back to `CURATED`. Easy has
wildcards in 45% of puzzles (two in 4%, an adder in 17%), waste 3/6/27 and first-try
29/50/73%. Medium has wildcards in 83% (two in 32%, three in 36%), 36% milestone boards,
10% with two equal adders on their own, each of +1 to +5 in 19–30% of puzzles, ×2 in 19%
and ×4 in 12%, and first-try 3/9/17%. Hard has none to eight wildcards (2, 7, 12, 17,
15, 16, 13, 13 and 6%), 54% milestone boards, 64% mixing multipliers and adders (20%
multipliers only, 13% adders only), each adder in 30–40% of puzzles, 0, 1, 2, 3 and
more search steps in 4, 13, 26, 20 and 37%, first-try 0/0.6/4.2%, a largest starting
number of 36/384/4096 and a last tile of 160/1792/8192.
With 4×5 and 5×4 on Hard (at 1 each), over 300 seeds none falls back to `CURATED`; 54% of
Hard puzzles are 4×5 or 5×4, none to eight wildcards end 1, 12, 13, 10, 12, 17, 15, 15 and 5%,
63% are milestone boards (72% of the 4×5 and 5×4 ones), 64% mix multipliers and adders,
first-try is 0/0.6/3.7% (4×4 0/0.9/3.8%, 4×5 and 5×4 0/0.4/3.6%), and the largest
starting number is 32/448/3072 and the last tile 152/1792/8192.
With flavors on Hard, over 300 seeds none falls back to `CURATED`; boards with three or
more wildcards mix 41% of the time and hold multipliers alone 32% and adders alone 27%;
none to eight wildcards end 3, 8, 11, 9, 12, 19, 17, 11 and 10%, 73% are milestone boards,
first-try is 0/0.5/3.9%, 21% take at most one search step, 26% have one plan (multipliers
alone 10%, adders alone 42%, mixed 36%), 13 are full 4×4 boards of three or more
multipliers alone, and a puzzle takes a median of 0.95 s (p90 3.9 s, worst 8.6 s, four
runs side by side) over 63 attempts on average.

### Generation

Each attempt draws a shape from `SHAPES[tier]` (`[rows, cols, weight]`: Easy 3×3 ×2,
3×4 ×2; Medium 4×4; Hard 4×4 ×3, 4×5 ×2; never taller than wide), a number of wildcard tiles from `WILD_COUNTS[tier][cells]`
(`[count, weight]`: Easy 3×3 none or one, 3×4 none ×2, one, two; Medium none ×11, one ×3,
two ×3, `[2, 2, 'twin']` and `[3, 8, 'milestone']`; Hard every count from none to eight,
full and `milestone`, weighted against how often each qualifies, with full 4×5 and 5×4
builds only up to five), on Hard a flavor from `FLAVORS` (mixed, multipliers alone or
adders alone, 9 : 2 : 2), and a tile for each from `WILDCARDS` (×2 at
weight 10, ×4 at 5, +1 to +5 at 3 each, in every tier, so adders and multipliers are drawn
equally often) of the flavor's kind (a `twin` entry draws one adder and places it twice), a final exponent from `EXPONENTS[cells]` (plus `lift`:
one per ×2 and two per ×4, which keeps the other values in range and the construction
from running out of tiles to split; adders add nothing) and a construction style.
`reverseBuild` then splits tiles backwards from one tile: `split-number` turns 2v into
v + v, `split-x2` / `split-x4` turn f·v into v and a ×f, and `split-plus1` to
`split-plus5` turn w into w − k and a +k, each either way round (undoing `num>mul` or
`mul>num`, `num>add` or `add>num`). An adder only splits w when k < w ≤ (`ADD_REACH` + 1)·k
(`ADD_REACH` = 15), so the number it meets is at most fifteen times what it adds (+3 meets
1 to 45, +5 meets 1 to 75) and its sum at most sixteen times. Each step adds the next wildcard
with probability (wildcards left) / (steps left); when no tile can take it yet the
step splits a number instead. A build that cannot place every wildcard is dropped, so
the board gets exactly the ones drawn, and so is an adder board whose numbers and
adders share a factor (`commonFactor` above 1), since it plays like a smaller one. On
4×4 about two adder builds in five are dropped (one in ten for +3 with odd part 1, about
half for +2, which often leaves every number even; one in twelve without adders), which
costs little, since only built boards are judged. With an adder the final tile is odd ×
2^e, the odd part drawn from `ODD_PARTS` (1, 3, 5 or 7 at weights 1, 1, 2 and 2,
skipping one that shares a factor with every adder, such as 3 beside +3 alone) and e
lowered by ⌊log2 odd⌋, and splitting a number
outside that odd family is `OFF_FAMILY` (8) times as likely, so the adder's partner
does not stay the one number that gives its merge away. `normalize` then divides every number by the
smallest: merges only compare numbers with each other or multiply them, so this keeps
every merge, contradiction, waste count and hint (`generator-check.js` compares scaled
copies), and every board starts from 1. Dividing would change what an adder adds, so
boards with an adder are served as built.

A `milestone` entry builds with `milestoneBuild` instead, after LinkedIn's daily boards,
where each number reads as a snowball caught at some size. Its wildcards, adder reach and
odd parts come from `MILESTONE_DRAWS[tier]`: on Medium three adders (+1 to +5 each, from
`ADDERS`) within `ADD_REACH` and odd parts from `ODD_PARTS`; on Hard any wildcards from
`WILDCARDS`, adders meeting numbers up to 25 times what they add, and odd parts 1–25. The
final tile is the smallest odd × 2^e of at least `MILESTONE.final` (48), or twice that,
and only active tiles split: halving one keeps a half as a milestone, never split again,
with chance `MILESTONE.keep` (0.7), else both halves roll on; a wildcard steps an active
number up, and the number it splits off halves before it takes another wildcard, so
there are no 17, 19, 21 ladders. When no active tile can split, the milestones may split
again. The build stops with 2–4 cells empty (`MILESTONE.holes`: 12–14 tiles on 4×4, 16–18
on 4×5), and is dropped when it gets stuck with more empty, leaves a wildcard unplaced, gives an adder
board a common factor or leaves a whole row or column empty (that board plays like a
3×4). Boards without adders are normalized. Builds whose last tile exceeds `MAX_TILE`
(9999) are dropped before judging. Milestone boards go through the same `judge`. `judge`
runs the capped `trialMerges` first. On Easy and Medium the human path follows for
boards in range, then `firstTryWin`, both on a solver seeded with the construction's
solution (`learn`) and limited to `SEARCH_BUDGET` (5000) states per call. Running
`firstTryWin` before the path cost more than the path itself. A board that runs out is
rejected: `calibrate.js --cost` showed reason-solvable 4×4 boards peak below about 2700
states (1712 at most for 24 boards with and without ×2), while boards that need search
often run far past it. This also bounds a hint's cost in the game. On Hard nearly every
path completes, so `firstTryWin` runs first, stopping past `FIRST_TRY_BUDGET` (10000
states, held inside each solver call by `limit`), then the path with search allowed, on a solver limited to `HINT_BUDGET` (50000)
states per call; a board that runs out is rejected. On the paths of 160 Hard puzzles a
hint from scratch explores at most about 14k states, well inside the page solver's
300000, and the slowest on each path takes a median of 0.21 s in Node (p90 1.1 s, worst
2.4 s, four runs side by side). With only +2 and +3 the same seeds took 0.10 s, 0.6 s
and 2.1 s for as many states: more adder amounts cost the techniques, not the search.
With 4×5 and 5×4 the slowest takes 0.27 s (p90 1.4 s, worst 6.6 s at the start of a 4×5
board, still about 14k states); the page's solver, which learns the stored solution,
took at most 2.0 s on 25 of the 4×5 and 5×4 puzzles and 0.8 s on 35 of the 4×4 ones.

Attempts are counted, never timed (`ATTEMPTS`: 150 / 800 / 2000), so `(difficulty,
seed)` always gives the same puzzle in Node and the browser. The PRNG is the
generator's own mulberry32, seeded with `seed ^ 0x9e3779b9`; repeated boards within a
seed are skipped by key. The async wrapper yields about every 40 ms for the progress
bar. When no attempt fits the tier, `CURATED[tier][seed % n]` is used;
`generator-check.js` re-verifies every curated board. Easy's and Medium's lists include
boards with ×2 tiles and one with an adder, and Medium's one with two ×2; Hard's covers
none to seven wildcards, ×4, adders and empty cells, all on 4×4. With +1 to +5 about 10%
of Easy attempts qualify, 3% of Medium's and 1% of Hard's (mean attempts 10, 35 and 86;
at most 55, 221 and 483 of 300 seeds), so 150, 800 and 2000 attempts run out about once
in a million puzzles or less. With four runs side by side a Medium puzzle takes a median
of 0.53 s (p90 1.8 s, worst 4.8 s of 300 seeds) and a Hard one 0.72 s (p90 3.5 s, p99
7.2 s, worst 11 s of 300; 0.44 s, 1.6 s, 3.5 s and 4.6 s on 4×4 alone); an Easy one
alone takes 18 ms (worst 0.18 s). With the four
wildcards and the tiers just reshuffled, three or four runs side by side took 25 ms
(Easy, worst 0.24 s), 0.97 s (Medium, p90 2.9 s, worst 4.7 s of 100) and 0.70 s (Hard,
p90 2.5 s, p99 5.3 s, worst 6.1 s of 300). Before that, about 2.5–3% of 4×4 attempts qualified for
Medium and 1% for Hard (2000 and 3000 attempts: 2.5% and 0.9%), so 300 and 800 attempts
ran out about once in a thousand puzzles or less; at 400, Hard ran out on 9 of 120 seeds. In Node a puzzle then took a median of 6 ms (Easy), 0.4 s (Medium)
and 1.8 s (Hard); the p90 is 1.8 s and 4 s and the worst of 30 seeds 2.3 s and 11 s,
measured before ×4 (run side by side under the same load, ×4 did not slow it down).
With +2 and +3 the medians are 6 ms, 0.5 s and 2.4 s, the p90 1.7 s and 5.9 s, and the
worst 4.2 s (of 100 Medium seeds, one of which fell back to a curated board) and 6.8 s
(of 30 Hard). With odd parts on adder boards (seven runs side by side, so slower) the
medians are 5 ms, 0.6 s and 2.8 s, the p90 2.0 s and 7.5 s, and the worst 5.7 s (of
300 Medium) and 13.4 s (of 120 Hard). With `ADD_REACH` 15 and 800 Hard attempts (seven
runs side by side again) the medians are 5 ms, 0.7 s and 2.4 s, the p90 2.4 s and 10 s,
and the worst 11 s and 34 s (681 attempts); one at a time, the worst of the check's 8
Hard seeds takes 10.5 s. About 80–85% of a Medium puzzle's time is the
human path on boards that stop at a step needing search, three quarters of that in the
solver; `findContradiction` takes about a third of all time and rarely sees a position
twice, so caching it would not help. A Hard attempt with a multiplier costs about twice one without. Puzzle ids are `fuse-<tier>-<seed base 36>`.

### View

The page uses the shared puzzle layout: Difficulty in the toolbar (it picks the board
shape, so there is no `size-seg`; the shell still gets an inert `size` config); Undo,
Reset, Hint and Reveal in the action row; the timer, a
warning pill and **You Win!** in the status row; the hint banner and How to play
below the board. There is no feedback line or win panel; selection and merge
messages go to the screen-reader live region `#sumbreak-live`. Reveal draws the remaining
solution from the current position (`solver.solve`, cached per position). Each merge is a
numbered marker in the gap between its two tiles. The merge to make now, step 1, also gets
pulsing rings on its two tiles, like the hint's, and its marker is in the reveal green. The
later markers are a lighter green and stay opaque so they read on dark tiles. Because the
overlay follows the position, the rings are always on the next merge. When that position can no longer be solved, the warning pill reads "No
solution from here", only while Reveal is on, so a lost position is not given away
unasked. The pill uses its own id (`sumbreak-dead-pill`), so the shell's conflict counter
leaves it alone.

On phones the top bar has to stay on one line: at the desktop sizes, a long name such as
"Sumbreak" or "Nonogram" made it wider than a 320 px screen. The page then grew past the
screen and taps landed on the wrong tile. `css/puzzle.css` therefore shrinks the title, icon
and gaps below 400 px and again below 340 px, on every puzzle page.

Rectangular boards set `--sumbreak-aspect` (viewBox width / height) on the SVG, which keeps
their proportions inside the same 420 px square as a square board. A ×2 or ×4 tile is
drawn like any tile, violet with a white "×2" or "×4" (text boards say `x2`, `x4`), and
the live region reads it as "×2" or "×4". An adder is orange (`#c2410c`) with "+1" to
"+5". One help line (`sumbreakHelpWildHtml`) explains them all, and the help and hints
draw them inline as small chips (`.sumbreak-chip`, violet; `.sumbreak-chip.add`,
orange). Selecting a wildcard highlights every touching
number; one with no number beside it shakes and says so. Links
carry only difficulty and seed; an old link's `size` is ignored and removed from the
address. The page's solver learns the puzzle's construction solution, so the first
Reveal and hints start from a known line.

Puzzles are generated in a Web Worker, one per puzzle, as in Unshackle's and Trash
Toss's workers. `worker.js` loads the same rules, solver, reasoning and generator
scripts with `importScripts`, so a `(difficulty, seed)` pair gives the same puzzle as
on the main thread and in Node. When a puzzle loads, the page starts the next one for
the same difficulty with a random seed. Picking a difficulty button starts one for
that difficulty, before New Game applies it. New Game takes the prepared job and
shows its progress on the bar if it is still running. A seed from a link is always
made fresh. Without `Worker`, or after any worker fails, the page generates on the
main thread and yields for the progress bar.

History snapshots hold the trail of boards. Reset is pushed as an undoable step
unless the puzzle is won. Undo out of a win calls `shell.clearWin()`. Wins are logged
through `shell.markSolved()` under the difficulty actually played: the applied value
is briefly re-selected, as in Unshackle. A capture listener on New
Game catches generation failures without changing the shared shell. Tiles use an
outer `translate` group and an inner animated group, because `transform-box` is
unreliable on nested SVG. A drag that does not merge restores the selection from
before the drag. A drag picks its target by direction, not by the cell under the
finger, which overshoots and drifts on phones: once it is a third of a cell from the
tile's centre, the target is the neighbour it can merge into whose direction is
nearest the drag's, within 60°, however far past it the finger goes, and the lifted
tile slides toward that target, at most onto it. Released back within a third of a
cell, or pointing at no partner, the drag leaves the board and selection as they were
before it (a press that moves less than `DRAG_PX` is a tap).

## Logging

No debug URL flags or cheat console remain. The only arcade logging left is
defensive `console.warn` in `js/shell-core.js` (storage read/write + i18n
subscriber failures) plus `[duel]` / `[lobby]` network warnings in the online games. The full
inventory (both engines + dev tools) lives in [`DEBUG.md`](DEBUG.md).

## Run locally & deploy

```powershell
python -m http.server 8000   # then open http://localhost:8000
```

GitHub Pages: Settings → Pages → Source `main` / root. All paths are
relative, so pushes to `main` redeploy automatically. No build step.
