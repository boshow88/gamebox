# GameBox

**Play now: [gamebox-play.pages.dev](https://gamebox-play.pages.dev/)**

A single static site that hosts every game from the old **Arcade Games** and
**Puzzle Games** collections, browsable by **tags**. Pure static HTML/CSS/JS —
no build step, works offline, deployable on GitHub Pages.

"Arcade" and "Puzzle" are **no longer folders or separate sites** — they are
just a **theme**, chosen per page with `<body data-theme="arcade">` or
`<body data-theme="puzzle">`. Related modules can use game-specific directories
within the shared repository.

## Layout

```
index.html            Unified launcher (tag-driven game picker)
favicon.svg           GameBox mark
firestore.rules       Firestore security rules (profiles, records, admin and feedback)
database.rules.json   RTDB room rules (setup: docs/ROOMS.md#deployment-and-firebase-configuration)
css/
  common.css          Shared base + BOTH themes, scoped under [data-theme="…"]
  launcher.css        Launcher-only hub theme
  arcade.css          Arcade game-page chrome (HUD, canvas stage, overlay)
  puzzle.css          Puzzle game-page chrome (board, cells, hints, keypad)
js/
  launcher.js         Game manifest (GAMES) + tag taxonomy (TAGS) + render + filter
  arcade.js           Arcade engine (window.ArcadeCommon: loop, input, audio, scores, shell)
  puzzle.js           Puzzle engine (window.PuzzleCommon: timer, generate, undo, share, shell)
  firebase-config.js  Public Firebase web config (online PvP)
  net/net.js          Firebase room layer (window.ArcadeNet)
  net/rooms.mjs       Configurable shared matchmaking and room sessions
  net/room-lobby.mjs  Shared room lobby view (styled by css/room-lobby.css)
  net/rtdb-rooms.mjs  Realtime Database room transport
  net/rtdb-values.mjs Lossless RTDB value encoding
  cloud-sync.js       Cross-device high-score sync (window.CloudSync)
  notifications.js   Shared unread-source aggregation and UI indicators
  announcements.js   Public announcement board and admin publishing UI
  birthday.js         Birthday-only homepage entry (see docs/DEV.md#birthday-personalization)
  birthday-cake.js    Reusable directional candle interaction
  birthday-settings.js Optional manual birthday account settings
  games/*.js          Single-file game entries
  games/<game>/       Larger games' modules, entry game.js (Darts, Impressions, Night Market Dash, Sleigh Express, Sumbreak, Trash Toss, Unshackle)
  generators/*.js     Puzzle generators & solvers
games/*.html          One page per game (each sets <body data-theme="…">)
tools/*.html          Puzzle dev tools (generators/solvers test harnesses)
tools/*.js            Shared and room Node.js/browser checks (no packages required)
tools/<game>/         Game-owned checks, diagnostic pages, helpers and fixtures
docs/
  rules.md            Full player-facing rules for every game (merged)
  CONVENTION.md       Organization, module boundaries & refactoring method
  DEV.md              Architecture, shared conventions & implementation
  DEBUG.md            Test commands, fixtures & debugging/reset procedures
  ROOMS.md            Shared online rooms, policies & Firebase deployment
  impressions/        Impressions implementation, tests/tools & analytics operations
  night-market/       Night Market Dash layout, addresses, scores & iPhone output
  sleigh/             Sleigh Express design, simulation, bots & checks
  trash-toss/         Trash Toss feel, performance and room-fix references
  unshackle/          Isolated 3D engine, generation & compatibility
```

## Documentation

Start with [CONVENTION.md](docs/CONVENTION.md) for organization and refactoring,
[DEV.md](docs/DEV.md) for implementation and engine/UI conventions,
[DEBUG.md](docs/DEBUG.md) for checks, or [rules.md](docs/rules.md) for game rules.
The [room reference](docs/ROOMS.md) owns online-room APIs and Firebase setup;
[Unshackle](docs/unshackle/README.md) owns the isolated 3D engine. Feature changes update
these references rather than creating a document per feature.

## Themes

Both palettes live in `css/common.css`, scoped so they never clobber each
other. A game page loads `css/common.css` + its chrome file
(`css/arcade.css` or `css/puzzle.css`) and declares one attribute:

```html
<body data-theme="arcade">   <!-- dark neon -->
<body data-theme="puzzle">   <!-- light -->
```

The language choice (EN/中) is stored under the shared key `gamebox:lang`, so
it carries across the launcher and every game.

## Tags

The launcher classifies games with a 7-tag taxonomy (a game can have several):

| Tag | When to check it |
| --- | --- |
| `puzzle` 益智 | Core fun is solving / thinking the next step (speed-independent). |
| `action` 動作 | Needs hand-eye coordination, dodging, or timing — real-time input. |
| `casual` 休閒 | Very simple rules + no failure pressure + light + one-hand play. |
| `progression` 成長 | Has an earn/collect ➡ buy/upgrade/unlock loop (high scores don't count). |
| `timeattack` 計時 | A **countdown** timer that affects win/score (a count-up stopwatch doesn't count). |
| `single` 單人 | Playable solo. |
| `multi` 多人 | Supports 2+ players, same-screen or online. |

A tag with **zero** games is auto-hidden from the filter bar (so `casual` and
`progression` stay defined for future games without showing an empty category).

## Adding a game

1. Drop the game page at `games/<id>.html` with `<body data-theme="arcade">`
   or `"puzzle"`, a Back link to `../index.html`, and `<link>`/`<script>`
   paths pointing at `../css/…` and `../js/…`. Put its module at
   `js/games/<id>.js` (and any generator at `js/generators/<id>.js`).
2. Append one entry to `GAMES` in `js/launcher.js` (`id`, `href`, `icon`,
   `color`, `tags`).
3. Add that game's `*_name` / `*_tagline` / `*_body` strings (EN + 中) to
   `STRINGS` in `js/launcher.js`.

Adding a game is an **append**, so two people adding different games rarely
conflict on shared files.

## Run locally

```powershell
python -m http.server 8000   # then open http://localhost:8000
```

## Deploy

Live at **<https://gamebox-play.pages.dev/>** (Cloudflare Pages project `gamebox-play`).
Every push to `main` deploys automatically; there is no build step and the output
directory is the repo root. All paths are relative.

The old GitHub Pages site (<https://boshow88.github.io/gamebox/>, Settings → Pages →
`main` branch, `/` root) still deploys from the same branch. Firebase authorized
domains must list both hosts, or Google sign-in fails there.

The announcement board, account feedback inbox and admin replies use Firestore. Before deploying these
feature, publish `firestore.rules` and create the indexes in `firestore.indexes.json`;
a Pages deployment does not publish either. See
[feedback deployment](docs/DEV.md#publish-feedback-rules-and-indexes) and
[checks](docs/DEBUG.md#feedback-checks), plus the
[announcement reference](docs/DEV.md#announcements). Players read only their own submissions;
admins reply or mark handled while original submission text remains unchanged.

## License

Copyright © 2026 GameBox contributors. All rights reserved. The code is public to read, not open source:
see [LICENSE](LICENSE).
