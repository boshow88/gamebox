# Trash Toss checks

The Physics QA mode (exact angle/power/wind test throws) is listed in the mode menu
only on `localhost`, `127.0.0.1` or a `file://` page; elsewhere the option is removed
and a saved QA preference falls back to practice. Its **Event** field forces a hurricane
or a drifting tornado for the next test throws.

```text
node tools/trash-toss/rules-check.js
node tools/trash-toss/truck-check.js        # the garbage-truck map
node tools/trash-toss/actors-check.js       # facing, carried objects, cleaner trips
node tools/trash-toss/rig-check.js          # limbs keep their length, joints bend the right way
node tools/trash-toss/fx-check.js           # sounds and effects on real flights
node tools/trash-toss/wind-shift-check.js   # power needed per wind class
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

## What each check covers

Reference timings are in [HISTORY.md](HISTORY.md#drawing-and-speed); `--revision=<commit>` measures
an older version for comparison. Run benchmarks one at a time.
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
Opening the launcher or the game leaves CPU records unchanged. Other games still record normally,
and non-CPU Trash Toss modes finish without writing scores or triggering high-score sync.
It also checks capture-loss/touchend release and removal of the former FPS setting.
The two-page online fixture adds 200 ms snapshot delay, ack-before-snapshot input
locking, continuous held-object rendering, temporary disconnect/submit retry,
one-click rematch scene selection and explicit removed-room recovery.

### Rules and controller

The dependency-free check executes the actual rules: reproducible flight and CPU
intent, fixed substeps, descending whole-object aperture crossings, rim/side
rebounds (including retained trash), obstacle penalties, wind classes,
cycling charge, sixty objects in six disjoint pools, unchanging actor phase across rounds,
immutable score transitions, one fixed throwing order and bounded tied matches.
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
for all ten tools in the strongest headwind. Field checks
preserve short/medium/long sizes at 720/1080/1440; the expanded arena has its own 1320-unit field.
Moved targets are checked with each native item in adverse weather. The reachability helper
uses integer angles and actual 60 Hz charge values, verifies full-scene collisions, and rejects rim rebounds.
It simulates each candidate once without a free-flight aperture prefilter; that
prefilter could reject a legal later entry as the center moved across the opening.
The park leaf/storm case preserves this regression. Arena checks with the receipt and
the mic require clean entry into all four rear targets through the complete twelve-bin scene.
All scenes use the same launch
multiplier. Captured weather values keep the seeded wind/rain sequence.
The session check runs the actual controller in a minimal DOM/shell fixture,
advancing fixed ticks to verify the world clock survives turns and rounds,
debris remains, handoff freezes only turn time, avatar counts follow the mode,
charging/pause/cancellation are safe, a mouse press fixes the angle, right-click, Escape and sliding
off the button throw nothing, and only Restart resets the world.
It also loads the actual QA module, submits numeric shots, checks separate
previous/reference traces, both collision modes, 19 in-field metric outputs,
repeated tests and five wind-sweep experiments. QA test points reset per throw,
baskets report their real judgement, and free-flight results explain that bin
scoring is disabled; test points never submit a record.
Previous-wind checks cover per-player references across handoffs and weather
changes, no reference on the first throw, stable references during a new flight,
and clearing on Restart / Clear tests.
The controller also runs a collection through completion and checks separate
live -5 and subsequent +10 feedback with one final immutable settlement.
The view check drives the real renderer with real low/normal/high-angle flights
for all items, checking camera bounds, object visibility, manual inspection,
release reset, high construction arcs, balanced canvas transforms, immutable
game models and restoration of the desktop canvas.

### Rooms

The room check runs two clients of the actual shared room service and RTDB
adapter against the native JSON-tree fixture. It verifies ready/start ownership,
same-account tab seats, host-only lobby scene changes, cleared readiness after
map changes, rejected live-match changes, same-code rematches, duplicate-release guards, frame-by-frame replay versus
background catch-up, future launch scheduling, an exact initial launch point
after a 250 ms simulated delivery delay, persistent debris, alternating turns, a whole
match on the garbage-truck map, timeout races, forfeits,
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
`database.rules.json` as documented in [ROOMS.md](../ROOMS.md#deployment).

## By hand

Open `games/trash-toss.html` through a local static server, in both languages, at 375 px and
960 px wide.

- **Charge.** The first Space starts the game and must not charge. Hold through 0–100–0–100:
  the power turns at each end, 1.3 s per sweep, and nothing flies until release. Pause, cancel
  the touch or switch tabs while charging: no throw may escape. Right-click, Escape, or on a phone
  letting go off the button, takes the press back; the turn clock runs on.
- **Angle.** A tap is one degree; a hold repeats after 0.3 s and stops on release, blur or
  cancel. With a mouse the press fixes the angle; the arrow keys still change it.
- **Settings.** Scene, mode and CPU strength are on the start card, and the picture behind it follows.
- **Turns.** Handing over freezes the turn clock until Ready while people and loose trash keep
  moving; a bird never jumps back to its start on a throw or a new round. Both players of a round
  see the same object and weather. CPU turns ignore input.
- **Records.** Only a CPU match saves one, from the first five rounds, under
  `cpu-<scene>-<difficulty>`.
- **Page.** In every window the round, the score, the aim and the power show without scrolling.
- **Camera.** On portrait phones the field, overview and throw button fit together. Drag the field
  right: the view goes left; drag the overview right: it goes right. Both return to the thrower on
  release, vertical swipes still scroll the page, and the whole living room shows without dragging.
  Turning the phone sideways puts the controls beside the field.
- **Bins.** People pass wholly in front of a bin; trash inside stays visible and is counted. Fill
  one: warning, cleaner (−5 if hit), collection, bag on the way out, scores unchanged.
- **Weather.** Drizzle comes before heavy rain and fades in; rain changes the picture, not the
  flight; the park walker opens an umbrella. The object card shows the wind class and drift
  arrows, never grams.
- **Truck.** Throw into the opening from several angles, smash the truck away, burst a pickup and
  knock the truck into one. Try the tip in the help text.
- **Physics lab.** With Free flight on, the no-wind comparison appears; with it off, a throw hits
  the bin. The orange previous path stays after changing inputs, Compare wind adds five rows and
  keeps the inputs, no score is saved, and at 375 px only the results table scrolls sideways.
- **Phone.** Long play on a real iPhone: heat, smooth charging, rain, retained trash and camera
  drags. Headless mobile sizes cannot show heat.
