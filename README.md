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
database.rules.json   RTDB room rules (setup: docs/ROOMS.md#deployment)
css/
  common.css          Shared base + BOTH themes, scoped under [data-theme="…"]
  launcher.css        Launcher-only hub theme
  arcade.css          Arcade game-page chrome (HUD, canvas stage, overlay)
  puzzle.css          Puzzle game-page chrome (board, cells, hints, keypad)
js/
  game-catalog.js     The games: names, icons, colours, kinds, dates
  launcher.js         The homepage: cards, kinds, filter and sort, records, account
  overlays.js         The homepage's dialogs, and Back closing them
  shell-core.js       What both engines share: storage, languages, icons, sound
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
  announcement-bell.js Announcements under the bell, on the homepage and in every game
  site-footer.js       The line at the foot of every game page: feedback box, language
  feedback.js         A player's own feedback and replies
  admin/              Announcements and the feedback inbox in the admin panel
  birthday.js         Birthday-only homepage entry (see docs/site/birthday.md)
  birthday-cake.js    Reusable directional candle interaction
  birthday-settings.js Optional manual birthday account settings
  games/*.js          Single-file game entries
  games/<game>/       Larger games' modules, entry game.js (docs/CONVENTION.md)
  generators/*.js     Puzzle generators & solvers
games/*.html          One page per game (each sets <body data-theme="…">)
tools/*.html          Puzzle dev tools (generators/solvers test harnesses)
tools/*.js            Shared and room Node.js/browser checks (no packages required)
tools/<game>/         Game-owned checks, diagnostic pages, helpers and fixtures
docs/
  CONVENTION.md       Organization, module boundaries & refactoring method
  DEV.md              What the games share: engines, conventions, adding a game
  CI.md               Automatic checks: running, writing and trusting them
  DEBUG.md            Tool pages & Firebase emulators
  ROOMS.md            Shared online rooms & publishing their rules
  announcement-style.md  How announcements to players are written
  site/               The website's own features: homepage, accounts, feedback, recap
  analytics/          Admin panel, site statistics & popularity counts
  adr/                Decisions that look odd without their reason
  <game>/RULES.md     Player rules and controls for each game
GLOSSARY.md           What the words mean that several games share
```

## Documentation

Start with [CONVENTION.md](docs/CONVENTION.md) for organization and refactoring,
[DEV.md](docs/DEV.md) for shared engine/UI conventions,
[CI.md](docs/CI.md) for checks, or the [game index](docs/DEV.md#games) for rules and game-specific notes.
The [room reference](docs/ROOMS.md) owns online-room APIs and Firebase setup.
Update the relevant reference when a feature changes.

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

## Kinds and adding a game

Which kinds there are and which one a game gets: [the games on the homepage](docs/site/launcher.md#the-games).
Every step of a new game: [Adding a new game](docs/DEV.md#adding-a-new-game).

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

Announcements, feedback and admin replies use Firestore. Before deploying a change to them, publish `firestore.rules` and create the indexes in `firestore.indexes.json`;
a Pages deployment does not publish either. See
[feedback deployment](docs/site/feedback.md#publish-feedback-rules-and-indexes) and
[rules checks](docs/DEBUG.md#firebase-rules-on-this-computer), plus the
[announcement reference](docs/site/announcements.md). Players read only their own submissions;
admins reply or mark handled while original submission text remains unchanged.

## License

Copyright © 2026 GameBox contributors. All rights reserved. The code is public to read, not open source:
see [LICENSE](LICENSE).
