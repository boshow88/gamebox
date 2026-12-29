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
home for each topic; games are listed under [Games](#games). The [refactoring method](CONVENTION.md#focused-refactoring-workflow)
also applies to JavaScript and tools. This file owns what the games share: engine and UI
conventions, the launcher, accounts and CI. Update the existing owner instead of adding
phase reports.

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
js/games/unshackle/          Larger subsystem split into engine, view and game (docs/unshackle/)
js/games/sumbreak/           Sumbreak rules, exact solver, human reasoning and view
                             (generator: js/generators/sumbreak.js; docs/sumbreak/)
docs/rules.md                Player-facing rules
docs/<game>/                 One folder per larger game (see Games below)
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

Unshackle guards its piece buttons and serving plate itself
([Unshackle](unshackle/README.md#double-tap-guard)).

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

## Games

Each game with a document of its own is described there: how it is built, its room protocol and
its checks. Read the one you are changing and leave the others.

| Game | Documents |
| --- | --- |
| Colour Ladder | [README](colour-ladder/README.md) |
| Darts | [README](darts/README.md), [checks](darts/TESTING.md) |
| Impressions | [README](impressions/README.md), [checks](impressions/TESTING.md), [analytics](impressions/ANALYTICS.md) |
| Night Market Dash | [README](night-market/README.md) |
| Sleigh Express | [README](sleigh/README.md) |
| Sumbreak | [README](sumbreak/README.md), [checks](sumbreak/TESTING.md), [tuning log](sumbreak/TUNING.md) |
| Tangle | [README](tangle/README.md), [research log](tangle/HISTORY.md) |
| Trash Toss | [README](trash-toss/README.md), [checks](trash-toss/TESTING.md) |
| Unshackle | [README](unshackle/README.md) |

The other games are one or two files each (`js/games/<game>.js`, and `js/generators/<game>.js`
for a puzzle) and are documented by their own comments. Players' rules for every game are in
[rules.md](rules.md).

When a game outgrows its comments, give it `docs/<game>/README.md` and a row here; never add its
details to this file. Keep the README to how the game works now, and put measurements and
abandoned attempts in a second file (`TUNING.md`, `HISTORY.md`).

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
   Canvas convention: render at a fixed logical resolution (Colour Ladder
   uses 600×760 portrait, capped/centred via a `.stage-wrap { max-width }`
   on its page) and scale the backing store by `devicePixelRatio` in a
   `fitCanvas()`.
5. **Launcher strings** (`<id>_name` / `_tagline` / `_body`, EN + 中) go in
   `STRINGS` in `js/launcher.js`; per-game gameplay strings stay in the game file.
6. Add a rules section to `docs/rules.md` (what players need) and, for a larger game, a
   `docs/<id>/README.md` listed under [Games](#games).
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
left out. Running whole groups on one computer is only worth it after a change to the checks'
own shared tools.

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
