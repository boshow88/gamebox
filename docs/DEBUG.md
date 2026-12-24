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

## Impressions checks

The [maintained test reference](impressions/TESTING.md) lists core and browser modes,
calibration pages, human playtest collection and real-Firebase room checks.
For a quick core pass:

```text
node tools/impressions/color-check.js
node tools/impressions/room-check.js
node tools/impressions/analytics-check.js
```

[Analytics operations](impressions/ANALYTICS.md#tests-and-deployment) owns the demo
Firestore Emulator/export checks. Browser fixtures, emulator results, real
Firebase verification and physical-device testing are separate evidence.
Use localhost for live room testing; a website push is not required. The live
smoke harness disables automatic analytics. Do not write synthetic analytics
to production or deploy its Rules without explicit approval.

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

For Darts-specific commands and coverage, see [Darts checks](#darts-checks).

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

## Trash Toss checks

The Physics QA mode (exact angle/power/wind test throws) is listed in the mode menu
only on `localhost`, `127.0.0.1` or a `file://` page; elsewhere the option is removed
and a saved QA preference falls back to practice. Its **Event** field forces a hurricane
(2000 tailwind, scene rain rules) or a drifting tornado for the next test throws.

```text
node tools/trash-toss/rules-check.js
node tools/trash-toss/balance-check.js --output=docs/trash-toss/balance-results.json  # ~3 min, all cores
node tools/trash-toss/cpu-check.js
node tools/trash-toss/session-check.js
node tools/trash-toss/view-check.js
node tools/trash-toss/room-check.js
node tools/trash-toss/records-browser-check.js /usr/bin/google-chrome
node tools/trash-toss/render-browser-check.js /usr/bin/google-chrome
node tools/trash-toss/performance-check.js --output=/tmp/trash-performance.json
node tools/trash-toss/performance-check.js --motion --throttle=1 --output=/tmp/trash-motion.json
node tools/trash-toss/performance-check.js --desktop --cpu --throttle=1 --dpr=1 --output=/tmp/trash-desktop-cpu.json
node tools/trash-toss/network-performance-check.js
node tools/trash-toss/performance-check.js --online --throttle=1 --output=/tmp/trash-online.json
```

For measured hotspots, comparisons with the former 60 FPS and 30 FPS versions,
and limits of desktop measurements, see [Trash Toss performance](trash-toss/PERFORMANCE.md).
The real-canvas check compares cached artwork with direct vector rendering and
loads the actual CPU worker URL, checking its result and main-thread responsiveness.
The CPU check also covers cancellation, failed worker creation and cooperative
fallback against the canonical strategy. The view check compares camera motion
under jittered RAF times to a continuously sampled reference without changing physics.
The controller check also replays early/late 60 Hz callbacks through a real
accumulator, checks the paint rate and captured body positions, and retains the
120 Hz paint-cap regression.
The motion benchmark records displayed object/camera coordinates and repeated
camera frames separately from average draw FPS; headless results are not a real-device guarantee.
The record browser check verifies bilingual CPU-only lists and actual shell score saving.
Opening the launcher/game must leave existing record data unchanged; there is no
Trash Toss migration or cleanup on load/login. Other games still record normally,
and non-CPU Trash Toss modes finish without writing scores or triggering high-score sync.
It also checks capture-loss/touchend release and removal of the former FPS setting.
The two-page online fixture adds 200 ms snapshot delay, ack-before-snapshot input
locking, continuous held-object rendering, temporary disconnect/submit retry,
one-click rematch scene selection and explicit removed-room recovery; see
[the room and input fixes](trash-toss/ROOM-FIXES.md).

The dependency-free check executes the actual rules: reproducible flight and CPU
intent, fixed substeps, descending whole-object aperture crossings, rim/side
rebounds (including retained trash), obstacle penalties, physical rain/wind,
cycling charge, fifty weighted items in five disjoint pools, unchanging actor phase across rounds,
immutable score transitions, fixed AB order and bounded tied matches.
QA traces are checked against the actual simulator, including absent actors,
unclipped optional free-flight range, wind displacement, shared acceleration,
bin counts and the normal bucket-collision option. A real bird ricochet followed
by a basket verifies additive scoring. Rim-rest timing, internal bin support,
fixed results after entry and occasional high/low bird passes have regressions.
All items graze both inner rims of the three medium bins before falling inside; each
must score even when it initially overlaps the rim. A large-rim rebound into
the small bin must score 25, while an object starting below the opening cannot
score without first approaching from above.
Cleaning regressions cover settled-only dispatch, warning/walk/collect/exit,
physical cleaner contact followed by a basket, clearing only the targeted bin,
and preserving already earned scores. Construction checks cover worker geometry,
map bounds, its item cycle, and the first three targets being directly reachable without a rim rebound
for all ten tools at fixed native weight with -68 headwind and heavy rain. The screwdriver
also reaches all five in those conditions. Field checks
preserve short/medium/long sizes at 720/1080/1440; the expanded arena has its own 1320-unit field.
Moved targets are checked with each native item in adverse weather. The reachability helper
uses integer angles and actual 60 Hz charge values, verifies full-scene collisions, and rejects rim rebounds.
It simulates each candidate once without a free-flight aperture prefilter; that
prefilter could reject a legal later entry as the center moved across the opening.
The park leaf/storm case preserves this regression. Arena receipt/bottle-cap checks
require clean entry into all four rear targets through the complete twelve-bin scene.
All scenes use the same launch
multiplier; fixed weights are checked across modes, seeds and rounds. Captured weather
values verify that removing random weights preserves the seeded wind/rain sequence.
The session check runs the actual controller in a minimal DOM/shell fixture,
advancing fixed ticks to verify the world clock survives turns and rounds,
debris remains, handoff freezes only turn time, avatar counts follow the mode,
charging/pause/cancellation are safe and only New game resets the world.
It also loads the actual QA module, submits numeric shots, checks separate
previous/reference traces, both collision modes, 19 in-field metric outputs,
repeated tests and five wind-sweep experiments. QA test points reset per throw,
baskets report their real judgement, and free-flight results explain that bin
scoring is disabled; test points never submit a record.
Previous-wind checks cover per-player references across AB handoffs and weather
changes, no reference on the first throw, stable references during a new flight,
and clearing on New game / Clear tests.
The controller also runs a collection through completion and checks separate
live -5 and subsequent +10 feedback with one final immutable settlement.
The view check drives the real renderer with real low/normal/high-angle flights
for all items, checking camera bounds, object visibility, manual inspection,
release reset, high construction arcs, balanced canvas transforms, immutable
game models and restoration of the desktop canvas.

The room check runs two clients of the actual shared room service and RTDB
adapter against the native JSON-tree fixture. It verifies ready/start ownership,
same-account tab seats, host-only lobby scene changes, cleared readiness after
map changes, rejected live-match changes, same-code rematches, duplicate-release guards, frame-by-frame replay versus
background catch-up, future launch scheduling, an exact initial launch point
after a 250 ms simulated delivery delay, persistent debris, AB turns, timeout races, forfeits,
rematch isolation and heartbeat-based release. This fixture does not evaluate
Firebase security rules or verify production access.

For real page/lobby/controller integration, run a static server on 8000 and a
headless Chrome with `--remote-debugging-port=9377`, then:

```text
node tools/trash-toss/online-browser-check.js 9377 http://127.0.0.1:8000
# Optional guest-lobby screenshot at /tmp/trash-toss-lobby-preview.png:
node tools/trash-toss/online-browser-check.js 9377 http://127.0.0.1:8000 --lobby-preview
```

This opens and closes its own test target containing two real game pages. It
injects only an in-memory room store into the actual shared room service, checks
create/join/ready/start, in-room host scene selection and guest synchronization,
same-code post-match map selection, scene and score synchronization, active-seat controls,
charged release with 200 ms delayed snapshot delivery, first visible opponent
flight age, dominant Ready/Start versus Leave geometry, forfeit results and return to lobby. It never signs into or
writes to production Firebase. For a live two-device check, first publish
`database.rules.json` as documented in [ROOMS.md](ROOMS.md#trash-toss-rooms).

Browser checks: open `games/trash-toss.html` through a local static server. Check
both languages and 375px/960px widths. Start Practice with Space (that first press
must not charge), adjust angle with arrows, hold/release Space or the throw button,
and check last-throw feedback. Hold through 0–100–0–100; power must reverse at
each endpoint (1.3 seconds per sweep) without firing until released.
Pause while charging, release and resume: no throw may escape. Cancel a touch or
switch tabs with the same expectation. Stage scene/mode changes; the current
scene must stay intact until New game. Verify local handoff freezes the turn
clock until Ready while actors and loose trash continue moving. Check that a
bird never returns to its starting position on release or next throw, including
round changes. Mixed practice must change trash, display grams and show next
trash. Both competitors in a round must share identical weather/weight readouts.
Rain must be visible and affect flight, with an umbrella on the walker. Verify
two player avatars in matches, retained trash collisions, and that New game
clears the field. CPU turns reject human input, and a complete match returns
translated results and stores only the first human's five regulation rounds in
a `-v5` record bucket. Earlier rules' records remain separate. Practice has no
record submission. On a phone, verify release outside the button still throws
and a page-scroll/pointer cancellation discards the charge without firing.
At 320x568 / 375x812 portrait, start normal play and verify the enlarged field,
overview and throw button remain visible together. Drag the field or overview before
release, then throw: the camera returns to the thrower and follows the object;
the overview keeps the targets visible. Confirm next-turn camera movement never
resets actors or debris. Check both languages, QA with diagnostics open/closed,
and desktop/landscape resize restoration. There must be no focus-mode button or
rotation prompt; previous wind and scoring still behave the same.
Check that vertical touch movement still scrolls the page, while horizontal drag
holds the inspected camera position; releasing a throw always resets it. On the
construction map test near/far barrels, all ten scene-specific native QA weights and high arcs.
Fill a bin with settled trash: check the warning, cleaner collision (-5), collection,
bag on departure, removed contents, and unchanged accepted scores. A subsequent
basket must display +10/+25 independently of the earlier collision deduction.

Check an NPC overlapping a bin: its complete silhouette must render in front
of both surfaces. Place several trash objects inside a bin and confirm they
remain visible through the translucent front and update the item count. Check
the in-field weight card, A/C label in the office and directional wind streaks.
Observe drizzle before heavy rain and gradual particle/tint transitions.
For QA select Office, Physics QA, New game and Start. Enable Free flight, then set paper/8g/45 degrees/65 power/
+30 wind/no rain. The automatic no-wind comparison should show about +80.90px
drift; retired laptop/1400g with the other inputs unchanged shows about +0.53px. Inputs are
game parameters, not real wind-speed units. Wind comparison must retain the
selected controls and add five table rows. At 375px width only the results
table may scroll horizontally; the page must not overflow. Verify no score
record is submitted from QA, including after ten repeated numeric shots. With
Free flight off, a numeric throw must collide/score at a bin rather than pass
through it. Check orange previous actual trajectory stays after changing inputs
or running a wind sweep; blue reference and green current remain distinct.
In-field metrics and repeat button must work without scrolling below the field.
Select each QA trash type and check native `checkValidity()` before firing. In
particular, carton 45g (minimum 11.25g) and peel 55g (minimum 13.75g) must not
report `stepMismatch`; the 0.01g step accepts their integer defaults and quarter
weight boundaries. Check the symmetric apple-core sprite, gray launcher card
and WIP badge before publication.

Four-scene checks also assert ten-item cycles without cross-scene duplication,
indoor dry weather, child release height, physical baby/mother/rat blockers and
monotonic barrel width/score ordering. View checks cover the fixed living room,
small medium-map pan ranges, five-target construction, opposite drag direction
for field/overview, overview tap selection and preserving the grab offset.
Browser checks: reload after choosing a different map and confirm the street arena is the
default; verify the four throwers, ten scene-specific QA options, all forty native
weight defaults, and no overview heading text. Drag the preview right while the
world is moving: the camera must go right; dragging the field right goes left.
Both return to the thrower on release. On a phone the whole living room must fit
without dragging, including both bins, mother, crawling baby and wall rat.

Performance checks: the session fixture drives a 120 Hz mobile render schedule
while retaining 60 Hz simulation; paints must stay at 60 FPS and charge must still
reach 100 after 1.3 seconds. The view fixture verifies backing pixels fit CSS size
at up to 2x density, scenery layers are reused between frames, and resize/scene
changes rebuild the cached layer. Verify on an actual iPhone Safari: sustained
play, temperature, charge smoothness, rain, retained trash, camera drags and QA.
Headless mobile dimensions cannot establish real phone thermal behavior.

Trash Toss additions: check arena heights and under-bin passes, including large
objects at narrow openings. The original eight arena bins are checked for unchanged geometry;
four new rear bins are reachable with receipt and bottle cap using actual charge frames and no rim rebound.
The high rear tier is a faster-item challenge; choose earlier/lower targets for slower items or adverse weather.
Inspect the 70-point label inside its barrel so the weather/material cards do not cover it. A partial rim dip
must not score, but a whole-object entry followed by a later full-bin rebound
keeps its points. Hold/release/cancel ± on touch and mouse; repeating must stop on
release, blur or charge. Previous weight must belong to the active player's last
released throw. Verify baby reversals, parrot wing/facing animation, profile
glasses and raised-bin contents/cleaning.

## Darts checks

```text
node tools/darts/rules-check.js
node tools/darts/room-check.js
node tools/darts/feedback-check.js
node tools/darts/opening-check.js
node tools/darts/hud-check.js
node tools/darts/cpu-physics-check.js
node tools/darts/cpu-strategy-check.js
node tools/darts/cpu-difficulty-check.js
node tools/darts/cpu-calibrate.js
node tools/darts/cpu-calibrate.js --all-levels
node tools/rooms-browser-check.js --darts
node tools/rooms-browser-check.js --darts-cpu
node tools/rooms-browser-check.js --darts-opening
node tools/rooms-browser-check.js --darts --invalid-rtdb
```

The Darts module checks and CPU calibration run without packages or network. The rules check covers
Open/Master/Double In and Out, whole-turn score/entry rollback, physical Bull
identity under 25/50 and 50/50 scoring, Standard/Cut-Throat recipients and wins
(including a non-throwing winner), per-participant round limits, score settlement
and Cork distances/repeated ties. It also covers unlimited single/multiple-player
Practice, first-to-1/2/3 Leg progression, history retention and atomic controller
departures. The real gesture/ballistics functions still run against their golden
velocities and deterministic pitch-rotation checks.

X01 expansion checks preserve the old 501 scenarios and cover all six starting
scores across every In/Out combination, automatic defaults versus explicit caps,
all expanded round choices and equal opportunities. Opening Cork is exercised
with 2/3/4 players, tied retries, timeouts, controller departures, unchanged normal
statistics and later-Leg rotation. Direct X01 limit Cork includes all contenders
regardless of prior scores; numeric ties retain the existing tied-leader Cork.

The Cork coverage audit found existing exact-distance/tolerance rethrows and a
four-controller opening tie. Additional deterministic cases now cover all three
purposes with 2/3/4 players: a tolerance tie, a second exact tie and a decisive
third round. Only tied players rethrow and normal scoring data stays unchanged.
Room cases exercise each purpose with four remote controllers, excluded-owner
rejection, stale-round guards and concurrent duplicates accepted only once.

The feedback check covers same-device ownership transitions, fresh confirmation,
stale confirmations after timeouts, snapshot/event deduplication, actual accepted
penalty recipients, Bust-to-handoff sequencing and result priority. The HUD check
uses accepted rule transitions for the Leg/Match victory-reason matrix, every
mode's cap, tied-score Cricket closures and Cork distance, plus restored Bust
scores/history and penalty effects that expire without discarding accepted data.
Final-impact checks hold the accepted finished state while showing its last hit,
expire without replay, reject scoring/timeout after completion and clear on reset.
Completed Cork-round checks cover opening starter, Leg winner and tied rethrow
outcomes. The last thrower's distance and the full completed field stay visible
before the next phase/handoff, including when an earlier thrower wins. Tests also
cover a last-thrower opening winner without handoff, unchanged timer deadlines,
duplicate snapshots, newer timeouts and cancellation on reset. Browser checks
verify actual gesture blocking and synchronized remote opening/rethrow displays.

`node tools/rooms-browser-check.js --darts-turn-hit` checks third-dart hit text at
320/390/1200px, delayed local handoff, human-to-CPU and physical CPU-to-human turns,
two-device result agreement, ordinary-to-Cork transition, snapshot deduplication
and unchanged accepted scoring/timer state. It verifies that the result outlives
the dart sprite and that a new accepted hit clears the preceding turn notice.
These cases also run in `--darts`. Add `--darts-mobile` or `--darts-desktop` for
ignored `.cache/darts-turn-hit-mobile.png` or desktop previews. Pure feedback
checks cover local/remote/CPU input gating, interval boundaries and stale states.

The room check uses the actual room core, Darts policy and RTDB adapter against
the native-tree fixture. It exercises separate controllers and player slots,
one- and multiple-slot ownership, same-device and mixed-device matches, capacity,
configuration/Ready races, locked match snapshots, rejected impersonation and
duplicate throws, timers including Off, full Count-Up, Cut-Throat penalties,
same-code mode switching, retained results/history and reconnect/eviction with
host transfer. Host-only invitation scenarios keep four slots and two Legs local
across 120 throws without changing the stored scoring sequence, skip the network
turn watchdog, and upload finished history once on Return to Lobby. They reject
altered ownership/rules and duplicate boundary writes, retain the invitation,
and select shared execution after another device joins the next match. Default
numbered names remain distinct after seat removal. The check also covers older
room values starting a normalized match.

The browser check also exercises Google account display-name defaults without
starting local matchmaking, account changes deferred until the lobby, preserved
custom names on invitation creation, and sign-out clearing the name hint.

The browser check loads real pages, physics, canvas, the unified lobby and modules
with only Firebase SDK imports redirected to local fakes. Its V2 scenarios live
in `tools/darts/helpers/browser-v2.js`, injected by the local server; game test
hooks are never shipped in the production page. Scenarios cover immediate
offline Practice/Count-Up without loading networking, mode minimums, promotion
preserving local slots, two players per device, four remote controllers,
Ready invalidation, ownership, match locking, results and another mode in the
same room. The lobby uses one Room toolbar entry, with invitations inside it,
and explains the currently selected rules and valid player count. History
scenarios exercise player/all filtering, independent scrolling,
live-update anchor preservation, modal input blocking and focus restoration.
Invalid-backend checks leave local Practice and account profiles working.

Gameplay UX cases cover four-slot handoffs at small mobile sizes, blocked bottom
panel gestures, confirmation without throwing, stale releases/clicks across
timeouts, and continued countdowns. Mixed-device turns require confirmation only
between two slots on that device. Accepted impacts show actual Cut-Throat changes
for 3/2/1/0 opponents without heartbeat replay; Bust restores the accepted score
and retains history. Result reasons are checked in EN/ZH. Room-loss fallback keeps
a pending local handoff, while a timeout superseding a flight suppresses its stale
scoring effects.

Expansion browser cases check actual X01 variant labels, all caps, explicit cap
preservation, independent Cork controls, frozen settings and Ready resets. Local
opening Cork covers 2/3/4 slots; mixed-device Cork uses actual accepted flights.
Decisive X01/Cricket/Count-Up/Cork impacts show their hit for one second before
the result appears, on both clients when shared. Expanded advanced settings keep
Start/Ready reachable on small mobile viewports.

Cork clarity checks verify context-specific entry/rethrow notices, handoff-first
queuing, current eligibility and retained comparison distances on mobile/desktop.
Status checks measure real overflow, inspect the paused-endpoint animation,
confirm no animation for fitting text and test resize/language/state resets.
Reduced-motion checks disable movement while preserving the accessible full-text
popup. Fixed region bounds, timer/control separation and page horizontal overflow
are checked at 320x568, 390x844 and desktop sizes in EN/ZH.

CPU feasibility loads the actual private human physics through a test-only VM
helper. It proves all 20 sectors/single-double-triple rings, both Bulls and an
intentional miss, deterministic samples/impacts, logical-coordinate viewport
normalization and cache reuse. Seeded gesture execution produces measured PPR,
miss/target distributions, turn variance, D16 checkout and Cork distance metrics.
The strategy check covers all six X01 starts and In/Out/Bull rules, legal
multi-dart routes, distinct Cricket attacks/closures and eligible-only Cork. The
calibration script reports ordinary versus full-game PPR, Cricket MPR/closing
efficiency/penalties and matchup samples; see DEV's local CPU section for its
definition and known Easy Cricket limitation.

The difficulty check verifies all sixteen levels, invalid inputs, the original
Easy I profile and golden results, top-level scoring near 100 PPR, ordered intermediate
strengths, legacy/numeric seeded target and gesture agreement, and increasing
common-seed real-physics scoring/Cork precision. A 30,000-attempt probe per target
checks softer high-level lapse position errors, rare inner-target board misses
and natural edge-double misses without impact correction. The calibration report
uses confidence intervals to avoid treating close, independently seeded sample
means as a skill-order regression.
Calibration defaults to the original four seeds; `--all-levels` reports the full
numeric scale. Browser lobby checks select every level at 320/390/1200px, verify
EN/ZH labels and focus/Ready behavior, render legacy values without mutating them,
and promote a level-zero CPU into a coded room. Room checks exercise all sixteen
owner-only edits, invalid-level rejection and legacy snapshots at Match start.

`--darts-cpu` runs the focused real-browser subset (also included in `--darts`).
It completes five-round Count-Up for all four human/CPU compositions through real
synthetic gestures and replays each sample to verify its physical impact. It
checks no Firebase requirement, visible difficulty, locked roster, human input
blocking, human handoff across CPUs, pacing, unchanged deadlines, pause/modal/
timeout/reset/replacement cancellation, both Cricket variants and every Cork
purpose including ties and final-impact holds. No test hook ships in the game.
Optional `--darts-cpu --darts-mobile`, `--darts-cpu --darts-desktop` and
`--darts-cpu --darts-lobby --darts-mobile` write ignored CPU screenshots in `.cache`.

`node tools/darts/online-cpu-check.js` exercises device-owned CPU lobby edits,
revision/Ready invalidation, locked participants, the real gesture/physics
pipeline, all X01 starting scores and In/Out combinations, both Cricket variants,
all Cork contexts with physical ties, competing controller attempts, queued
deadline expiry, stale requests and host departure on the existing RTDB fixture.

`node tools/darts/online-cpu-browser-check.js` uses separate Chrome browser
contexts (isolated storage) at mobile/desktop sizes. A local HTTP CAS fixture
replaces only the Firebase SDK and shares room state between contexts, with
delayed/repeated snapshots, delayed acknowledgements and connection controls.
It checks owner-only CPU scheduling and accepted physical-impact agreement,
cross-device Ready reset, coded local execution, complete mixed Count-Up,
Cricket/opening Cork, H1/CPU/H2 handoff, delayed/lost acknowledgements, queued CPU
deadline expiry, same-page recovery before reaping, pending disconnect and host
migration. Game hooks/clocks and the
HTTP backend are test-only. Neither suite evaluates deployed security rules,
contacts live RTDB or automates a physical phone.

`node tools/rooms-browser-check.js --darts-guide` checks first-use guidance and
the existing pointer path at 320x568, 390x844 and 1200x800 in EN/ZH. It verifies
touch/mouse wording, real region highlights, unchanged board/HUD bounds, an
unobscured board number ring, no page overflow, board/nested-panel starts,
interactive controls, invalid/cancelled gestures, pause, reduced motion,
accepted-human-only completion, replay from help and persistence across pages,
Legs and Matches. CPU-first and mixed-device turns check ownership and handoff.
The same actual samples are replayed through physics to compare human impacts.
These cases also run in `--darts`. Add `--darts-mobile` or `--darts-desktop` to
write ignored `.cache/darts-guide-mobile.png` or `darts-guide-desktop.png` previews.

`node tools/darts/opening-check.js` covers the random starter's accepted selection,
timestamp-derived draw/reveal, full first-turn deadline, reduced motion, lifecycle
cleanup and Practice/solo/Cork exclusions. `--darts-opening` exercises the real
browser UI at 320/390/1200px, early-input rejection, two-device agreement,
owner-only CPU start, cancellation and later-Leg behavior. It also advances local
and shared CPU turns through hidden-page maintenance without animation updates,
including Timer Off and paused local play. These checks also run in `--darts`.
Add `--darts-mobile` or `--darts-desktop` for ignored opening screenshots in `.cache`.

`node tools/rooms-browser-check.js --darts-cricket-focus` samples actual canvas
pixels for both Cricket variants at 320/390/1200px. It checks target contrast,
own-only versus global closure, Bull closure, withdrawn-player exclusion, unchanged
accepted state/board bounds, and ordinary colors in Cork/X01. These cases also run
in `--darts`. Add `--darts-mobile` or `--darts-desktop` for ignored Cricket focus
previews in `.cache`.

Lobby checks keep the header/footer visible at every content scroll position
with four players and expanded rules at 320x568, 390x844 and 1200x420. They verify
mode-aware Start/Starting/Ready/waiting labels, minimum-player reasons, per-device
readiness counts and cancellation, and matching compact/detailed rule summaries.
A simulated visual viewport resize/offset checks name editing with a keyboard-sized
visible area; this does not automate a physical mobile keyboard.

Layout checks compare board/player/mode bounds before and after Start and across
modes at 320/390/768/1200px. They cover four-player Cricket, visible dart counters,
player HUD drags that must not throw, and board/bottom-panel gestures that must.
Optional screenshot checks write ignored artifacts to `.cache/darts-mobile.png`
and `.cache/darts-desktop.png`:

```text
node tools/rooms-browser-check.js --darts-mobile
node tools/rooms-browser-check.js --darts-desktop
```

Saving a screenshot needs Chrome's virtual time, which fast-forwards the page's
timers but not real async work, so those runs can time out at random. Add
`--no-screenshot` to run the same layout checks in real time without the image
(CI does).

These checks never access production Firebase; published-rule
authorization still needs the Firebase evaluator or a deployed two-tab check.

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
node tools/sleigh-check.js [--table | --bosses | --escape]
```

The season check covers the Dec 24-25 window, the preview flag and that every game
page and the launcher load the shared shell. The sleigh check covers the rules
(stages and bosses in order, straight-line obstacles and the wisps that steer only
until close, steering, rings now and then for chimneys coming into range in view and
shootable from anywhere, presents stopped by towers and the burning beam but not by
other attacks, longer reloads after misses, scoring by district, smoke up
the whole band, hearts and death, the teddy's block wall with its three separate
openings and its aimed blocks, the nutcracker's gaps varying across the band yet
within reach of each other at uneven intervals, soldiers too close to slip between, the black sleigh
over the city with no birds or aircraft and its warned streams of presents, the
dragon's beam swinging after the sleigh,
weak points, a beaten boss's attacks vanishing, rings timed the same at every stage
speed, the debug start and invincibility), that the band rises with the rooftops, no
height above them is much safer (threat measured with the sleigh parked) and there is
always a way out at human speed, that every boss can be beaten and the ice dragon
presses hardest, and balance on six seeds: an expert bot clears the night on most, a
casual one usually falls, sitting still never survives, and holding the button while
dodging well delivers well under half of what timing does. It takes about half a
minute. `--table` prints each seed's results, boss pressure, the room to
escape and the threat-by-height profile for tuning; `--bosses` (with what did the
hitting), `--stages` (the same for each district's flight), `--escape` and
`--balance` (whole nights) and `--columns` (threat at the band's sides against its
middle) print only those.

To try a later stage or boss in the browser, open `games/sleigh.html` from a local
server (or as a file): the debug box in the control row picks where the night starts
and can make the sleigh invincible. Such runs are never recorded.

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

## Sumbreak checks

```text
node tools/sumbreak/rules-check.js
node tools/sumbreak/solver-check.js
node tools/sumbreak/reasoning-check.js
node tools/sumbreak/generator-check.js
node tools/sumbreak/browser-check.js [/path/to/chrome] [--shots]
```

The rules check covers merges, direction, permanent empties, blocked versus empty
cells, diagonal adjacency, status and a test-only tile type. It covers ×2 tiles too:
text form (`x2` and `×2`), both merge directions with equal and unequal numbers, ×2
onto ×2 refused, a leftover ×2 blocking the win, `partners`, which contradictions a
touching ×2 switches off, the same for ×4 (which quadruples), random play with ×2 and
×4 tiles (each merge multiplies the number involved by 2 or the multiplier), and
errors for bad multipliers. Adders get the same coverage: `+3` parsing and interning,
both merge directions, no merge with another wildcard, which contradictions a touching
adder switches off, `subtotal` on groups of 3s and 6s (and not on a group holding a
number that doubles past v), and random play where each adder merge adds its amount.
`odd-parts` and `adder-sum` get crafted boards both ways (three odd parts with one
adder, a multiplier joining none, either odd part being the one the adder takes), and
so does `budget` (a ×2 or ×4 that cannot fill the gap to a power of two, a ×2 beside an
adder, a multiplier that can, and boards without exactly one adder per odd part but one).
It also compares every contradiction claim with brute force on random small boards,
including a few thousand with ×2, ×4, +1 to +5 or numbers other than powers of two,
and every condition must make more than 20 of those claims (`budget` more than 20 with
a multiplier and more than 20 with an adder). The solver check
compares solvability, per-merge outcomes, sequence and plan counts and random-play
odds with an independent brute force on over 1,500 boards, about 400 with ×2 or ×4
tiles and about 350 with +1 to +5 tiles, including two multipliers on one number in
either order (one plan). It also covers the
state budget and its exhausted count, `limit` (a cap on states in all that holds across
calls and lifts again), memo reuse, `learn` (a learned line answers
without search, a non-winning line is ignored) and unsolvable versus dead-end. The
reasoning check walks every reachable state of generated boards (a third with wildcard
tiles, adders included, one 3×4), after crafted cases such as `8 x2 4` (the 4 is forced
to the ×2, the 8 is not), `forced-wild`, `forced-reach` and LinkedIn's daily
`. 1 3 ./1 1 +2 5/1 +2 6 +2/. 50 +2 24`, which reasoning alone must solve. Each
candidate step must win, each refuted merge must lose, each claimed forced pair must
win in some direction,
`explainDead` must never fire on a solvable board, and search steps must be labelled
and list every winning merge. On 2500 random 3×3 to 4×4 boards with one to four
wildcards, after up to five random merges, every forced pair must win in some direction
(drawn from `WILDCARDS`) by exact search, with more than 30 of each of `forced-wild` and `forced-reach`. `nextStep` must pick exactly the easiest valid
candidate, which checks the lazy validation against the definition. It also compares
`trialMerges` and `firstTryWin` with independent reimplementations, `firstTryWin` on 40
small boards and crafted cases, and checks that a 20-state solver gives the same
first-try chance and that a state budget gives either that chance or NaN (a budget of 5
gives up on some boards). The generator check covers
reverse construction on every shape with zero to two wildcard tiles and odd parts 1, 3
and 5 (exactly the wildcards asked for, with an adder the final tile keeps the odd part, each wildcard
op adds only its own tile, a ×4 needs a number of at least 4, a +3 only splits numbers
from 4 to 48, adder builds never have a factor shared by every number and adder, odd
part 3 with only a +3 builds nothing, and a count means that many ×2 tiles), milestone
builds over 300 draws of three adders and 1200 of Hard's (one to eight of any wildcard,
adders reaching 25, odd parts up to 25; more than 100 built, some with multipliers and
some mixing them with adders) and 1000 of Hard's on 4×5: at most 4 cells empty
and no more tiles than asked, no empty row or column,
exactly the wildcards asked for, no common factor, a solution down to the final tile
(over a power of two on boards without adders) in which an adder meets numbers only
within its reach and a number fresh from a wildcard merge meets an equal number before
another wildcard; normalization (scaled copies of a
board have the same merges, contradictions, solvability, waste and reasoning path, every
served board without an adder is made of powers of two starting from 1, and boards with
one are left as built, and no served or curated board with an adder has a common factor),
final tiles (a power of two without an adder, with one an odd part the build draws, and
at most `MAX_TILE`), determinism, ids, solution replay,
and the
shapes (never taller than wide) and wildcards each tier may use over seeds 1–8 (Medium: 4×4 with and without
wildcards, at most three, some with two, some with two equal adders and some milestone
boards; Hard: 4×4 and 4×5, at most eight, some with five or more, some milestone
boards and some with three or more multipliers alone and adders alone; ×2, ×4 and +1
to +5 must all be served). LinkedIn's daily of 21 Dec 2026
(`x2 128 1 x4/16 32 4 4/2 2 8 4/x4 2 2 x2`) must pass every check of a Hard puzzle and
Hard's judge, and not Medium's.
Only a tier with milestone builds may serve a board that starts with empty cells, and
only with 2–4 of them, as many wildcards as one of its milestone entries draws, of the
kinds its `MILESTONE_DRAWS` allow, and no empty row or column; served milestone
boards get the same build checks as above.
It recomputes each generated and curated puzzle's waste, first-try chance and
fairness without the generator's shortcuts (Easy and Medium: reasoning alone; Hard:
reasoning and search, with no position on the path past `HINT_BUDGET`), and checks the
recorded first-try value and Hard's search-step count. Easy's waste must stay below
Medium's, every Easy first-try chance above Medium's median and that median above every
Hard one, and Hard must serve some search steps. Each tier must mix its shapes and serve
wildcard tiles. The worst puzzle must generate in under 15 s (Easy) and 25 s (Medium and
Hard). It also covers the one-attempt fallback, unknown options and the async wrapper.

The browser check serves the repo locally, stubs `js/net/net.js` (Firebase is never
loaded) and drives headless Chrome over its debugging protocol. It first compares
the toolbar, action row, status row and the blocks under the board with Tango's. It
then covers mouse tap-tap and drag (drags that overshoot their target, drift sideways
or stop short of it still merge into it; a drag away from every partner merges
nothing; one brought back to its own cell leaves the selection as it was, with no
target highlighted), keyboard, Ctrl+Z, reset, the toggling hint (pair
tiles named by position, red rings exactly when the text mentions them), the
lost-position hint, the dead-end warning, the solution overlay, win, undo out of a
win, New Game, and Hard serving one of its shapes. For the overlay it checks that every merge is
numbered from 1, that step 1 is ringed, drawn stronger and matches the puzzle's solution,
that after a merge the rings move to a winning merge and the numbering restarts, that
the last two tiles are ringed, that no arrow is drawn, and the "No solution from here"
warning.
The main flow uses a 3×4 board of numbers only and checks its proportions. On
a Medium board with a ×4 tile it checks the violet multiplier tiles, the keyboard read-out
of the ×4, a number dragged onto the ×4 (quadrupled in the ×4's cell), a multiplier
selected (every touching number highlighted) and merged onto a number (multiplied in
place), load, hint and reveal timings, and that replaying the solution, which uses
every multiplier, wins. On an Easy board with an adder it checks the orange adder tile,
a number merged onto it and the adder merged onto a number (the sum in the destination
cell either way), the hint's orange chips, the overlay, and a win. On a Hard milestone
board it checks that the cells empty from the start are drawn like emptied ones, that
the hint works there, and that the solution wins. On a Hard board whose first hint is a
search step it checks that the hint still shows a merge, says that no simple deduction
applies (or that the highlighted pair must merge) and answers in time. It counts
worker requests to check prefetching. Loading a puzzle starts one more worker for
the next puzzle. New Game takes that puzzle and starts only the one after it.
Picking Hard starts a Hard puzzle before New Game is pressed. With the worker script
blocked, the page falls back to the main thread and serves the same board as Node.
It also checks that an old link's `size` is ignored and
dropped, that the old address `games/fuse.html` forwards with its query and fragment
to the same puzzle, both languages, reduced motion and the default medium start. One help
line must explain ×2, ×4 and +1 to +5 together. Every one of them in the help and in a hint
must be drawn as a small tile (adders in orange), and the Chinese help and hint
must have no ASCII spaces next to Chinese text. Touch is
tested at 375 and 320 px on a 4×4 and a rectangular board, with no horizontal
overflow: the page must not widen past the screen and the top bar must fit inside it.
Hard's first 4×5 puzzle must fit at both widths too, with cells at least 44 px. A touch
drag that runs past its target and askew must still merge into it.
The other puzzle pages share that top bar, so each is also loaded at 320 px and must fit.
Finally it checks the launcher card (marked playable, and a click opens the game with
no WIP gate) and smoke-loads the other puzzle pages. Every UI merge is mirrored by the Node engine and the rendered board
compared, which also proves the browser and Node generate the same puzzle for a
seed. `--shots` saves screenshots of key states to the temp folder.

`node tools/sumbreak/calibrate.js [samples=60] [seeds per tier=20] [--skip-shapes] [--skip-generate] [--cost] [--combos]`
is a tuning report, not a pass/fail check. It has four sections:

- **shapes**: per shape and ×2 count, how many random boards reasoning alone solves,
  their waste spread, the first-try chance of those within a tier's waste range, and
  each tier's hit rate among them (so Hard's leaves out boards that need search).
- **generate**: the real generator per tier, with time, attempts, curated fallbacks,
  shapes served, waste, first-try chance, and boards to use as `CURATED`.
- **`--cost`**: the most solver states one step of the reasoning path needs on medium
  candidates (one hint's cost), used to set `SEARCH_BUDGET`.
- **`--combos`**: Medium yield and time per hit for each exponent, style and ×2 count.

It replaces the earlier `bank.js` (the 4×4 bank is gone) and `profile.js`.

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

## Tangle interaction experiment

Local WIP entry: `games/tangle.html`. On `experiment/tangle-smart-grip`, run:

```sh
node tools/tangle/contact-check.cjs
node tools/tangle/sliding-check.cjs
node tools/tangle/benchmark.cjs
node tools/tangle/compare.cjs
node tools/tangle/regression.cjs
node tools/tangle/browser-check.cjs
```

Comparison and regression print JSON. The browser runner uses an isolated local
Chrome profile and saves results/screenshots under ignored `.cache/`. See
[Tangle investigation and limitations](tangle/README.md) for the preserved baseline,
metric definitions, platform assumptions and the contact-aware sliding results.
