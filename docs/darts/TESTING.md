# Darts checks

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
