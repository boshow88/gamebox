# Debug & dev affordances

A running list of the non-shipping dev surface in the project.

The per-game debug / demo **URL flags** (`?hashi_debug`, `?sudoku_demo`,
`?patches_demo`, `?patches_debug`, `?queens_debug`, `?zip_debug`, and the arcade
`?debug=1` overlay / cheat console) have all been removed — no `[DEBUG-HOOK]`
URL flags remain in the code. The `*Internals` generator exports below are kept
because the `tools/` self-test pages depend on them.

## Dev tools (`tools/`)

Standalone pages, not linked from anywhere in the app (no nav points at them),
loaded manually by opening the file. Safe to ship, but they are dev surface:

| Tool | Purpose |
| --- | --- |
| `tools/queens-solver-trace.html` | Step through the Queens generator/solver and inspect each deduction + score. |
| `tools/sudoku-solver-trace.html` | Step through the Sudoku solver technique-by-technique on a generated/seeded puzzle. |
| `tools/tango-solver-trace.html` | Step through the Tango solver's deductions one at a time. |
| `tools/patches-solver-trace.html` | Step through the Patches solver (single / core) on a generated puzzle; `?tech=core\|tier3\|commit` auto-jumps to that hint. |
| `tools/patches-gentest.html` | Self-test: drives the real `generate()` a few seeds per size/tier — checks solvability + soundness, that medium lands in its hardness window, that median hardness climbs (easy ≤ medium ≤ hard), and reports tiling-density stats. |
| `tools/patches-hintfix.html` | Self-test: hint soundness + full solve walkthrough, plus the no-leak and forced-cell-merge regressions. |
| `tools/zip-gentest.html` | Self-test: drives the real `generate()` across sizes/tiers — checks each solution is valid + unique (cross-validated against an independent cell-based counter on small N) and that base checkpoint density is monotonic; reports checkpoint/wall counts + timing. |
| `tools/nonogram-gentest.html` | Self-test: drives the real `generate()` across sizes/difficulties — checks each board is line-solvable and **unique** (cross-validated against an independent DFS solution counter), that the clues match the solution, that the difficulty score climbs (easy ≤ medium ≤ hard), and that tier-3 (enumeration) reliance is non-decreasing; reports the per-difficulty technique profile (n1/n2/n3), median depth, score + timing. |
| `tools/nonogram-hintview.html` | Visual check for Nonogram hints: renders generated boards with the first `nextStep` hint drawn (row/column clue ranges + fills/blanks) using the real board geometry so the hint overlay can be eyeballed. |
| `tools/guards-gentest.html` | Self-test for Guards (Akari / Light Up): drives the real `generate()` across sizes/difficulties — checks each shipped solution is valid, is **unique** (independent backtracking counter) and solvable at its difficulty's depth (Easy/Medium by pure propagation, Hard by one assume→contradiction step), that Hard genuinely needs that step, and that the shown-clue count is monotonic (Easy ≥ Medium ≥ Hard); also sweeps larger sizes for timing + never-blank. |
| `tools/hashi-gentest.html` | Self-test for Hashi (Bridges): drives the real `generate()` across sizes/difficulties — checks each shipped solution is valid, is **unique** (solver counter cross-validated against an independent brute-force counter on small boards), is solvable within its difficulty's reasoning budget and **hint-drivable** (the `nextStep`/`nextStepDeep` engine solves it from empty), that island numbers are within capacity, and that difficulty tier is monotonic; reports island counts + timing. |
| `tools/hashi-view.html` | Visual check for Hashi rendering: draws a generated board solved (single/double bridges), won (green), with a hint band + ghost, and a conflict (crossing bridges + over-filled island) — reuses the real CSS classes to eyeball the board vocabulary. |
| `tools/hashi-hintview.html` | Visual check for Hashi hints: finds a board state that surfaces a grounded deduce hint (e.g. "one short of full") and a Hard assume→contradiction walk-through, then renders each with its anchor rings, ghosts and numbered chain so the hint vocabulary can be eyeballed. |

## Arcade panel checks

```
node tools/overlay-fit-browser-check.js
```

Loads every game page with the arcade overlay (`#overlay-btn`) in English and Chinese
at 844×390, 667×375, 390×844, 360×640 and 1280×600 and checks that the start panel
lies wholly inside its stage and that its button is what a tap at its centre reaches.
Games that open on a lobby have the panel shown by hand behind it (fit only, since
the lobby sits on top). Darts is skipped on landscape phones: its board is laid out
for portrait phones only. A failure names what covers the button, or the card's size
against the stage with any compaction and zoom the shell applied.

## Restart question checks

```
node tools/restart-browser-check.js [game ...] [--part 1/3] [--shots folder]
```

Plays every game on a phone-sized page with real taps and keys and checks when Restart,
Reset and New Game ask, what the answers do and how the question looks in both languages
(the rules: DEV.md, "Asking before progress is lost"). Name games to run only those;
`--part` runs one share, so three can run side by side as CI does; `--shots` keeps a
picture of each question. A page with one of those buttons that is not listed in the file
fails it.

## Shared shell and launcher checks

```text
node tools/cloud-sync-check.js
node tools/arcade-loop-check.js
node tools/launcher-state-browser-check.js /usr/bin/google-chrome
```

The CloudSync check runs the real module against in-memory storage and profiles: an
account changing while its profile is still loading (one tab or two), sign-out restoring
only the guest's records, storage with too little room, record migrations reaching the
guest's drawer, and storage the browser refuses altogether. The loop check drives
`requestAnimationFrame` by hand and expects one frame chain however a game stops and
restarts. The launcher check opens the real homepage offline in Chrome: storage blocked,
the sound switch shared with the games, returning with Back after changing settings in a
game, and the offer to claim guest records at each sign-in.

## Checks of one game

| Game | Commands and what they cover |
| --- | --- |
| Darts | [darts/TESTING.md](darts/TESTING.md) |
| Impressions | [impressions/TESTING.md](impressions/TESTING.md) |
| Night Market Dash | [night-market/README.md](night-market/README.md#checks) |
| Sleigh Express | [sleigh/README.md](sleigh/README.md#checks) |
| Sumbreak | [sumbreak/TESTING.md](sumbreak/TESTING.md) |
| Tangle | [tangle/README.md](tangle/README.md#checks) |
| Trash Toss | [trash-toss/TESTING.md](trash-toss/TESTING.md) |
| Unshackle | [unshackle/README.md](unshackle/README.md#checks) |

`node tools/ci/run.mjs --changed` picks the ones your changes need. This file keeps the checks of
the shared parts.

## Room checks

```text
node tools/rooms-check.js
node tools/room-traffic-check.js
node tools/room-cleanup-check.js
node tools/room-entry-check.js
node tools/beam-room-check.js
node tools/rune-room-check.js
node tools/rtdb-room-check.js
# Optional: real Chrome pages with a local fake Firebase SDK
node tools/rooms-browser-check.js
node tools/rooms-browser-check.js --invalid-rtdb
```

For Darts-specific commands and coverage, see [Darts checks](darts/TESTING.md).

The core check uses the actual RTDB adapter and a serialized native-tree fixture
for contention, capacity, policies, authority, subscription lifetime and cleanup.
Game checks execute both games' actual handlers with DOM/drawing stubbed, covering
independent tabs, spectators, host-controlled starts, readiness resets, departures,
host migration, rematches, result closing, vanished rooms and single settlement.
The core check also covers opt-in all-ready starts. Controlled clocks cover presence,
recovery before eviction and native disconnect/reconnect.

Cleanup checks use the actual adapter with simulated clocks: ±6-minute/±24-hour
offsets, pending/invalid calibration, clock jumps/disconnects during a pass, new
heartbeats between scanning and deletion, collection isolation and unchanged
60-second/20-room budgets. Entry checks execute Darts' actual async initialization
with delayed Auth and hanging/throwing/rejected cleanup; Impressions's
`tools/impressions/online-browser-check.js --recovery` also checks recovery-before-cleanup
and nonblocking failure behavior.

Run the actual database/rule/transaction checks against a loopback demo emulator:

```text
firebase emulators:exec --project demo-gamebox --only database "node tools/room-cleanup-emulator-check.mjs"
firebase emulators:exec --project demo-gamebox --only database "node tools/impressions/rtdb-rules-check.mjs"
```

These scripts reuse the existing rules-test packages under `.cache/feedback-tests`
and reject a missing/non-loopback emulator host. Emulator checks include real
serverTimestamp heartbeats, stale deletion proposals interrupted by another
client, pending calibration, skewed client clocks and batch/cooldown limits.
Do not validate expired-room scans against production player collections.

The optional browser check loads the real pages and modules. Beam's native
`#beam-lobby` dialog covers create/join, tab identities, Ready, Start and Leave;
Rune Stones' shared lobby also covers results, rematches, rejoining, input
preservation and 320px/768px layout. Firestore stubs reject room access;
profile reads/writes still work even with invalid RTDB settings. All SDK calls
are redirected locally; these checks never access production Firebase. Pass a
Chrome executable as the first argument if the Windows default path is unavailable.
Rules JSON is checked locally, but server-side authorization still requires the
Firebase rule evaluator or a live-project check after publishing rules.

## Announcement checks

```text
node tools/announcements-browser-check.js
node tools/notifications-check.js
```

The browser fixture uses actual launcher/controller DOM with local fake accounts.
It covers draft creation, publishing, editing, withdrawal, locale fallback,
plain-text rendering, safe manifest-only game links, pagination, profile/guest
read markers, account transitions, version notifications, shared feedback dots
and 320/390/768px layouts. No real announcements are published.

Using the test dependencies and Java/PATH setup from [Feedback checks](#feedback-checks):

```text
node .cache/feedback-tests/node_modules/firebase-tools/lib/bin/firebase.js emulators:exec --config firebase.json --only firestore --project demo-gamebox "node tools/announcements-rules-check.mjs"
```

The real-rule fixture verifies public/draft isolation, verified-admin publishing,
atomic post/index updates, stale editors and readers, concurrent account read
markers, preservation of existing profile fields, withdrawal and draft deletion.
Bulk-read tests cover unloaded pages, guest persistence, new/updated posts arriving
during acknowledgement, feedback-dot independence and late account results.

For a local acceptance check after publishing the updated rules/index, use
Manage announcements to save a draft: it must remain invisible to visitors.
Publish it and confirm the Announcements/menu dots appear for a reader. Opening
the board alone must not mark it read; expanding the post must do so. Updating
published content should notify again; withdrawal must remove the public item.
Verify a visitor's read marker survives a reload in that browser, and a Google
account's marker survives a sign-out/sign-in. Another device loads those markers
at normal profile sync, not through an additional permanent listener.

## Member and role checks

Using the test dependencies and Java/PATH setup from [Feedback checks](#feedback-checks):

```text
node .cache/feedback-tests/node_modules/firebase-tools/lib/bin/firebase.js emulators:exec --config firebase.json --only firestore --project demo-gamebox "node tools/member-rules-check.mjs"
npm ci --prefix tools/impressions/analytics
node .cache/feedback-tests/node_modules/firebase-tools/lib/bin/firebase.js emulators:exec --config firebase.json --only firestore,auth --project demo-gamebox "node tools/members/migrate-check.cjs"
```

The rules check covers self-registration as `member`, own-entry reads, admin-only
role changes that never touch an administrator's own entry, immediate access after
promotion and demotion, private profiles and the closed retired documents. The
migration check runs `tools/members/migrate.cjs` against the demo emulators in a
separate `demo-members` project: dry run, uid lookup through `registeredMembers` and
Auth, administrators over VIPs, skipped emails, repeat runs that keep roles changed
since, and cleanup that is refused before migration.

## Feedback checks

```text
node tools/feedback-browser-check.js
node tools/notifications-check.js
node tools/rooms-browser-check.js --account
node tools/rooms-browser-check.js --account --invalid-rtdb
```

The feedback browser check uses real launcher DOM with local fake data: owner
history, pagination, latest admin response/update, handled status, deletion,
unread notifications, explicit read acknowledgement, safe plain-text rendering,
the nested menu/inbox/tab/reply dots (including multiple unread items and listener errors),
independent announcement/feedback sources and unchanged button sizes,
account changes, translation and 320/390/768px layout. The account checks load the
actual networking modules with only the Firebase SDK replaced. They cover
profile access, feedback listener integration, sign-out and RTDB configuration.

Admin coverage includes the separate new-submission branch, its 20+ lower bound,
New submissions tab, viewport dwell versus offscreen cards, shared acknowledgement
between two admins, handled-status independence, listener/write failure recovery,
background unsubscribe/reconnect, modal-close cancellation and stale results after
an admin switches to an ordinary account. Legacy notes do not produce new dots;
clearing the admin queue leaves personal reply and announcement dots intact.

`notifications-check.js` tests the pure unread tree: ancestor aggregation,
independent sources, lower-bound counts, publisher replacement, cycle rejection,
and late publishers after account changes. It uses no Firebase or browser.

Actual authorization uses the **Firestore emulator**, not that UI fixture.
Install test dependencies in the ignored cache (no runtime/build dependencies):

```text
npm install --prefix .cache/feedback-tests --no-save --no-package-lock firebase-tools @firebase/rules-unit-testing firebase
node .cache/feedback-tests/node_modules/firebase-tools/lib/bin/firebase.js emulators:exec --config firebase.json --only firestore --project demo-gamebox "node tools/feedback-rules-check.mjs"
```

Node 22+ and Java 21+ must be on PATH. The test refuses to run without
`FIRESTORE_EMULATOR_HOST`, uses only `demo-gamebox`, and tests the actual rules:
cross-account queries/reads, forged identity, unauthorized status/reply/delete,
oversized and pre-filled payloads, stale response/read guards, legacy records,
admin-only new-submission acknowledgements, idempotent concurrent reads, bounded
queue refill/cursor pagination, profile isolation and retired Firestore room paths. Permission-denied probes are
expected; only an unexpected success/failure fails the check.

After publishing the rules and indexes as described in
[DEV.md](DEV.md#publish-feedback-rules-and-indexes), submit as account A, reply as
an admin in another browser, and confirm A receives a homepage notification.
Open My feedback and expand the response: only then should it be marked read.
Update the response to receive another notification. Account B must never see
A's submission or response; signing out must remove private views immediately.
Confirm anonymous submission still works without promising later account access.
For the admin queue, send a new note from the refreshed website and confirm the
Feedback inbox/menu dots appear for an admin. Open the inbox and leave a lower
card offscreen: only text viewed for half a second should be acknowledged. Another
admin's view clears that same shared marker. The handled checkbox must remain
unchanged, and older notes missing `adminUnread` must remain visible in All feedback.

The shared room browser fixture uses Beam's current native lobby instead of the
retired `#lobby` selectors, including the invalid-RTDB path. Normal runs use the
shared Chrome/CDP result helper with real frame time; screenshot previews retain
virtual time. The full Darts suite has a 90-second overall budget and waits for
committed roster/revision snapshots and Ready acknowledgements before starting;
it must not click Ready against a stale lobby version. `--account` separately checks shared
account initialization and profile/feedback isolation, including with invalid
RTDB configuration. All these modes replace SDK calls locally.

## Birthday checks

Run from the repository root:

```text
node tools/birthday-check.js
node tools/birthday-browser-check.js
node tools/birthday-browser-check.js --reduced-motion
node tools/birthday-settings-browser-check.js
```

The Node check covers dates, directional wind/recovery, profile caching and
account-switch safety. The Chrome checks use actual pages with fake accounts,
profile writes and a fixed local clock. They verify birthday entry, candle
controls, completion/repeat behavior, midnight expiry, manual settings and the
absence of an anytime entry or birthday-eligibility bypass. They use no real
Firebase data. Browser checks require Chrome and Node 22+.

For a real local test, serve the site with `python -m http.server 8000`, sign in
normally, and open **Menu > Personalization**. Save today's month/day. The entry
updates immediately behind settings; automatic entry waits until the dialog closes.
A different date, deleted/missing date or signed-out account must hide the entry
and prevent direct ceremony access.
Changing settings does not require Google birthday permissions or Console changes.

To repeat a complete first-entry test on the same day, remove the current
account/date's `entered` and `completed` keys from **both** localStorage and
sessionStorage, then reload the homepage. The key formats and data flow are in
[DEV.md](DEV.md#birthday-personalization). Removing only `entered` restores the
automatic redirect while preserving completed-proceedings wording. Normal use
does not reset markers when the birthday field changes. Localhost and the deployed
site, different browsers and different devices have independent marker storage.

## Seasonal checks

```text
node tools/season-check.js
```

The season check covers the Christmas window (04:00 Dec 23 to 04:00 Dec 26), the
next re-check time, a page's default season, the preview flag and that every game
page and the launcher load the shared shell.

To preview the decoration on another date, run this in the browser console on any
GameBox page, then reload; remove the key to return to the real date:

```js
localStorage.setItem('gamebox:season-preview', 'christmas')
localStorage.removeItem('gamebox:season-preview')
```

## Account startup checks

Run `node tools/auth-startup-audit.js` for isolated SDK dependency/permission
checks and `node tools/auth-startup-browser-audit.js /path/to/chrome` for the real
launcher with delayed account/admin fixtures. Run
`node tools/auth-login-browser-check.js /path/to/chrome` for homepage sign-in
recovery checks. These checks do not use real accounts or access Firebase.

The SDK checks hold Firestore or RTDB for 800 ms and require Auth delivery before
release. The homepage must not import RTDB or room implementation modules. Checks
also verify Impressions's restored session, custom clock, native-disconnect policy and
shared cleanup-clock wiring after lazy loading, while other games retain their
page identities. These fixtures supply the current Auth API, including
`authStateReady()`; delayed restoration must not become an anonymous sign-in.
Checks also require SDK default Auth initialization, cleanup of obsolete diagnostic
settings without clearing scores, one shared `members/{uid}` read for both role
checks and member registration (which creates the entry as `member` and never
writes a role), server verification, transient failures/retries, permission denial,
stale A→B→A responses, unsubscribe, and failure isolation between Auth, Firestore
and RTDB.

The browser checks restore identity after 2200 ms, publish Firestore services
at 2800 ms and hold membership for another 1500 ms. Identity must appear before
Firestore, unknown identity must never offer sign-in, and pending WIP clicks must
wait. They verify cancellation, automatic continuation after approval, stable
admin menus on locale changes, one lookup per identity, explicit retry, account
changes and logout. Members groups entries by role, grants and removes VIP by row,
rejects an email that has never signed in and grants a role by email. Timing
fixtures are deliberate delays, not production latency measurements.

The login browser check covers blocked/cancelled/thrown popup errors, state across
locale redraws, foreground-only wait/retry/reload, obsolete promise results, late
Auth success and 320px layout. It preserves direct click activation for the SDK.
The 2026-11-17 real iPhone test completed login with SDK defaults; the old deferred
initialization remained pending in the Home Screen Web App. For future Auth
changes, also manually sign out/in, cancel, return from Google and fully close
and reopen the app on real iOS Safari and its Home Screen Web App. A local Chrome
fixture cannot prove those platform behaviors or real session persistence.

`node tools/rooms-browser-check.js /path/to/chrome` tests Beam and Rune Stones
with the real network module and a local fake Firebase SDK. Add `--darts` for
Darts, `--account` for profile/feedback integration, or `--invalid-rtdb` for failure
isolation. Non-screenshot checks use Chrome's debugging protocol with real frame
time; virtual-time DOM dumps can stall on asynchronous imports.

For an affected real account, inspect the SDK requests, `arcade-auth-ready`, the
first `ArcadeAuth.onAuth` callback, `arcade-net-ready`, and `members/{uid}` read in
that account's browser. A signed-out timing sample cannot establish its token
restoration or server-read latency. Do not share account tokens in diagnostics.

## Ungated console logging

Not behind any flag — plain defensive/dev `console.warn` / `console.log` that
fires in normal runs. Nothing here changes behaviour, but strip/quiet it if you
want a silent console. Find them with `rg "console\.(log|warn)"`. Current spots:

- `js/generators/tango.js` — row-rejection budget exhausted; "returning unverified".
- `js/games/queens.js` — a solver-state warning.
- `js/games/rune-stones.js` / `js/games/beam.js` — `[duel]` / `[lobby]` network errors.
- `js/net/net.js` — `[ArcadeNet]` disabled on boot (missing/invalid config) and stale-room cleanup failures.
- `js/puzzle.js` / `js/arcade.js` — `[common]` storage read/write + `[i18n]` subscriber failures (plus, in the arcade shell, an `[input]` press-handler guard).

## Cleanup checklist

When preparing a release build:

1. `rg "console\.(log|warn)"` and quiet anything you don't want shipping.
2. Decide whether to ship or drop the `tools/` pages.
3. Update this file.
