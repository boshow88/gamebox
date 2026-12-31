# Trash Toss

Page: `games/trash-toss.html`. What players are told is in [RULES.md](RULES.md),
checks are in [TESTING.md](TESTING.md). Trash Toss is marked WIP in the launcher and grey
(`#92969e`), matching its page accent. It uses the arcade shell, no packages and no assets.

Why a number is what it is, what was tried and dropped, and what is still to do:
[HISTORY.md](HISTORY.md).

## Files

| File in `js/games/trash-toss/` | Role |
| --- | --- |
| `rules.js` | DOM-free, browser and Node: scenes, objects, seeded rounds, fixed-step flight, collisions, the garbage truck, the CPU's choice, match settlement |
| `cpu.js` | Runs the CPU search in a Worker. If Workers cannot load, it yields between batches of at most eight candidates or about 4 ms. A turn change cancels the search |
| `view.js` | Canvas 2D drawing, camera, overview. Reads the rules' coordinates; never decides a collision or a score |
| `street.js` | Drawing for the garbage-truck map only |
| `fx.js` | Sounds, sparks, confetti, reactions. Presentation only |
| `game.js` | Settings, shell lifecycle, keyboard and pointer input, turns, HUD |
| `room.js`, `online.js` | Room policy and replay without DOM; lobby, sign-in and polling |
| `qa.js` | The physics lab |

`css/trash-toss.css` owns the control panel and the side-by-side layout for phones held
sideways.

## Flight

Every object flies the same arc in calm air for the same angle and power (`FLIGHT`: shared
speed and drag, `launchScale` 1 on every map). Objects differ only in how hard the wind pushes
them (`WIND_CLASSES`: light 1, normal .5, heavy .15) and in radius, which decides whether they
fit an opening. Rain is scenery. `grams` in `ITEMS` is neither simulated nor shown: a weight
beside the wind class could contradict it (a 6 g screw is heavy, a 110 g frisbee is light).
The earlier per-object physics is kept at git tag `trash-toss-realistic-physics`.

- Angles are 15–80°. A tap on an angle button or arrow key is exactly 1°; after 0.3 s held it
  repeats at 12° per second (`ANGLE_REPEAT_DELAY`, `ANGLE_REPEAT_SPEED`).
- Power runs 0–100–0, 1.3 s per sweep, and is read at the instant of release rather than at
  the last 60 Hz step.
- The shell steps at 1/60 s, with at least four physics substeps. Very fast trash gets more
  (`MAX_TRAVEL`), so it can never cross a thin bin wall.
- `playLimit`: a flight is gone only past the field or the 960-unit desktop view, whichever is
  wider. A flight lasts at most five seconds, six on the construction site.
- `drift` gives the HUD its 0–3 arrows: |wind| × class factor, steps at 2 / 6 / 13, about
  15 / 40 / 90 px of landing shift.

## Baskets, bodies and penalties

A basket needs a descending approach from above the rim, with the whole collision circle
inside the walls and its top below the rim. A shallow bounce in the opening does not count; a
rim graze can still score on a later step if it slides in. Each bin tracks its own approach, so
a rebound from one rim into another bin scores the second. The first entry locks the result: a
full bin that bounces the trash out neither takes the points back nor pays twice.

Raised bins have `y`, a real bottom and walls, with open space underneath. Bins have an
eight-unit internal floor. Trash rests in bins, on the floor or on earlier trash and blocks
later throws; the latest 40 pieces stay. All trash collides as circles; this is not a general
rigid-body solver. Supported slow motion ends a throw after 0.12 s, with a short grace for tiny
rim bounces; the top of an arc never triggers it.

Touching a person, animal or carried object costs five points once per throw and the flight
goes on. `penalty` and `basketPoints` drive the two separate messages; `points` holds the net
result, so the pending match never applies the deduction twice.

## Scenes

`SCENES` in `rules.js` owns width, camera widths, release height, thrower, climate, bins,
people and the ten objects of each map; no object appears on two maps.

| Scene | Field | Thrower | Bins (points, front to back) |
| --- | ---: | --- | --- |
| `living` | 720 | child | 10, 25 |
| `office` | 1080 | employee | 10, 15, 25 |
| `park` | 1080 | grandma | 10, 15, 25 |
| `construction` | 1440 | foreman | 10, 15, 20, 25, 40 |
| `arena` | 1320 | street skater | twelve on several levels, 10–70 |
| `truck` | 1440 | a runner | one moving hopper, 10 / 15 / 30 |

- Points follow measured release precision (`tools/trash-toss/balance-check.js`, results in
  [balance-results.json](balance-results.json)): a bin that needs a more precise release never
  pays less, and the cheapest bin of every map is 10, so a basket after a −5 still gains.
- `actors` have absolute `minX`/`maxX`, `speed`, and `follow`/`offsetX` for carried things,
  whose collision boxes follow the carrier's facing. Overview distances equal x minus 96.
- The mother walks empty-handed, without laundry or an apron, to avoid a domestic stereotype.
  She and the parrot stay off the thrower's side of the room.
- The object order is a seeded shuffle of all ten. Weather follows a fixed cycle from calm to
  storm and back outdoors; indoors there is only a fan or A/C airflow. Both players of a round
  get the same object and weather.
- **Rare events** (`EVENTS`): a hurricane or a tornado in about 8% of rounds each, from their
  own seeded stream so ordinary rounds keep their weather, never in round 1 and never on the
  truck map. The 800-strength tailwind is set so most objects keep at least one bin in reach.
- `worldTime` belongs to the session and never resets on a throw, a round or a handover, so
  people and birds do not jump back. Birds cross for 8 s of every 24.

### The cleaner

Three resting pieces that reach 72% of a bin's height, or ten resting pieces, call a cleaner
after a one-second warning. They walk in at 220 px/s, empty only that bin and carry the bag
away; the next can come three seconds later (`CLEANER_SETTINGS`). Points already earned stay.
The cleaner collides and costs five points like anyone else, also in the CPU's simulation.

### The garbage truck

On `truck` ("Wait for me!／等等我啦！") everything is measured from the runner, who stays at the
launch point while the road slides back; a throw therefore flies exactly as on other maps.

- `TRUCK` and `CYCLE` hold the timetable: stop, pull away, cruise, brake, with a different
  stopping distance each time. The truck's place is a pure function of its state and the time
  (`truckAt`), so physics, CPU, drawing and online replay always agree.
- The hopper is the only bin. Anywhere in the opening is in: 10, 15 from power 70, and 30 for a
  flat smash (45° or less) at power 90 or more. A truck driving away rolls with the blow and
  needs up to 7 more power. The 30 knocks the truck down the road.
- Pickups come the other way in the far lane (`ROAD`) with boxes or melons (10) or fireworks
  (20). A hit bursts the load; knocking the truck into one pays double.
- No passers-by, no cleaner, no rare events and mild wind, so reading the truck stays the
  point. Nothing stays on the field: litter leaves with the road.
- The help text's tip (15°, start charging at the brake lights, let go at about 96) is tested by
  `truck-check.js`; change the two together.

## Matches

- Each player has 12 s to release, charging included. Free play and the Easy CPU have no limit.
  A handover on one device pauses only the turn clock.
- Five rounds, then up to three tied extra rounds, then a draw. The same player
  starts every round, in every mode.
- A match opens with a camera sweep over every bin (`view.sweep`); the clock and the CPU wait
  until it ends or a key or tap skips it.
- The CPU searches 277 angle and power pairs with the real physics on the current field, then
  adds one seeded hand error; it never corrects a throw afterwards. Easy aims at the first bin,
  the others usually at the highest score, and a clean basket beats one that touches someone.
  `hardSpread` widens the Hard CPU's error in the arena and on the construction site. The truck
  map has its own planner (`truckPlanSteps`).
- Every visit opens on Vs CPU, Easy. Only the scene is remembered (saved preferences before
  version 4 are ignored), and a first visit starts in the office.
- Only CPU matches save a best, from the five regulation rounds, under
  `cpu-<scene>-<easy|normal|hard>` (`canRecord()`); the launcher lists only those keys. The
  change to unified flight cleared the older bests once, in `js/cloud-sync.js`.

## Drawing

- A picture depends on the model and the camera alone, never on the picture before it: every frame
  starts blank and leaves no canvas setting behind (`render`).
- `aim.js` draws ten dots from the hand, ten of power each, with the angle or the power at the end.
- Canvas rendering is capped at 60 FPS on faster screens and the HUD at 30 Hz; the charge bar
  follows every 60 Hz step. Frame deadlines are accumulated and admit a quarter interval of
  jitter, so early callbacks do not drop frames.
- People, trash and camera are drawn between captured physics steps, one step behind. Drawing
  never changes collisions or scores.
- The canvas follows its displayed CSS size at up to 2x density. Scenery, bins, fixed poses, the
  ruler and resting trash are cached offscreen; the caches are dropped when the scene or size
  changes, and those of bins and trash are weakly held.
- Painting stops while the room dialog covers the field or the page is hidden.
- The page is the site's usual one. `arrange()` in `game.js` sets `data-layout` (`wide` for a mouse,
  `stack` for an upright phone, `side` for one held sideways, `qa`) and gives the picture the height
  left in the window, so the round, the score, the aim and the power are seen without scrolling.
  Below about 360 px of height the page scrolls.
- The picture shows 720 units of the map at least and all of it at most, above a 68-unit overview;
  wider windows show more. With a mouse the field is for aiming and only the overview moves the
  view. On a phone, dragging the field moves the scene under the hand;
  dragging the overview moves the window with the hand. The next release returns to the thrower.
  `touch-action: pan-y` keeps the page scrolling.
- Every figure uses one skeleton with fixed bone lengths and two-bone IK (`skeleton()`): poses
  place only hands and feet, so limbs never stretch. `THROW_STYLES` acts out the wind class: a
  flick for light, an ordinary throw for normal, a two-handed heave for heavy.
- People are drawn wholly in front of bins. Bin fronts are see-through, and contained artwork is
  clipped to the inside. Bin dressing changes no opening or wall.
- `fx.js` celebrates by the bin's rank in its scene (the result is held 1.25, 0.9 or 0.65 s), and
  landings sound by wind class. Reduced motion drops shake, wobble and flash. Online play keeps
  the room's own result time.

## Physics lab

The Physics QA mode is offered only on `localhost`, `127.0.0.1` or a `file://` page. It throws
with exact angle, power and signed wind, any of the scene's ten objects, and an optional forced
hurricane or tornado. People and old trash are absent and nothing is ever recorded. Bin
collisions are on unless **Free flight** is ticked, which measures the unobstructed range with
a 20-second bound. `traceFlight` and `acceleration` are the simulator's own, so the diagnostics
cannot drift from the game. Units are game pixels and seconds, not metres.

## Rooms

Trash Toss uses the [shared room service](../ROOMS.md): Google/anonymous auth, four-code
entry, one tab identity per connection, captured session listeners, presence
counters, host-controlled start and preparation of the next match. Its own collection
is `trash_toss_rooms`, capacity is two humans, spectators are disabled. Abandoned rooms
are cleared on creating or joining one and every 30 s by a room's host. The guest
must ready up before the host starts. The room lobby has a host-controlled map
selector; the initial map may come from the offline selection but is editable
after room creation. Preparing the next match retains both players and the room
code, so another map does not require a new room. Scene changes clear readiness
and use a guarded room revision; guests must ready again. Mid-match map changes
are rejected. The UI keeps offline settings
locked while a room is attached. Results retain membership; the host presses Play
again to prepare the same room and open scene selection directly. The guest
readies again and the next start gets a fresh `matchId` and field. Player-facing
Trash Toss text uses Room rather than Lobby.

`js/games/trash-toss/room.js` is DOM-free; `js/games/trash-toss/online.js` uses the shared lobby,
adds its scene selector, and rebuilds visible lobby UI only when displayed
configuration/readiness/availability changes. Hidden lobby heartbeat snapshots
do not rebuild DOM. Trash Toss scopes its room styles with `tt-room-lobby`:
Ready/Start is a full-width primary action at least 56px high and first in DOM
and visual order; copy and leave are secondary, with at least 44px touch targets.
A disabled host action explicitly says it is waiting for opponent readiness.
The room `game` contains the accepted `match`, `seats`, `names`, `last[2]`,
`originAt`, `turnStartedAt`, `world`, `active`, `round`, `status` and `seq`.
`world` has an integer 60 Hz tick, debris and cleaning state, plus the truck on its map. Statuses are `aim`,
`flight`, `over`. Authenticated membership and exact `matchId/round/status/seq`
transaction guards reject another seat, duplicate release, old match or old turn.
Only finite angles 15–80 and power 0–100 are accepted before the 12 s deadline.
The game remains a client-authoritative casual room, with the same trust limits
as existing games; this is not server-side anti-cheat.

On input release, the transaction takes a fresh shared clock reading and schedules
physical launch 400 ms ahead (quantized to the 60 Hz clock). This lead starts at
the current transaction calculation, rather than the original click timestamp,
so transaction retries do not consume the entire delivery allowance. It advances
the world/cleaning to that launch tick, runs the actual physics, and publishes the
accepted input, future launch time, outcome and resulting world. Projection keeps
actors and debris moving during the lead while the object remains in the hand;
launch occurs when the shared clock reaches `shot.at`. The object also stays
visible while the transaction is pending. A success acknowledgment does not unlock
another throw before the authoritative room sequence arrives. The controller invalidates
its paint budget on the first launched frame. This avoids skipping early flight
when event delivery fits within the lead. A reconnect or event delayed beyond the
lead still catches up to the common timeline rather than replaying an obsolete
turn or changing the score/deadline. This is a bounded synchronization allowance,
not an arbitrary-latency guarantee.
The thrower's transaction simulates the accepted input from that same initial world
at fixed 1/60 s steps with 1/240 s physics substeps, and stores the outcome: result,
resulting world and the flight path (one rounded point per tick, plus the first-contact
tick). Every device plays that path back rather than re-simulating the flight, so a
browser whose floating point differs still shows the accepted flight; at impact the
field becomes the stored outcome world. Outcomes written without a path (older
clients) fall back to local replay. Actors and resting debris between throws are
still stepped locally. Cached projection catches a hidden tab up using the same steps.

**Trust boundary (decided 2026-12-07):** the outcome is computed in the thrower's
browser and written as-is; RTDB Rules check membership, not physics. A modified
client could write any result. Trash Toss has no public leaderboard or rewards, so
this is accepted for now. Before adding either, re-run `rules.js` on the server (or a
trusted peer) to verify `outcome` against `shot`, and reject mismatches.
The outcome boundary plus the result pause (0.45 s, longer for some results on the truck map:
`resultHold`) advances to the next turn once;
any connected participant can commit that guarded boundary or a timeout. The
world and moving actors continue through aims/throws/results, without resetting
on A/B handoff. Both players share the round item and weather. Last released
references belong to each seat. Online matches save no best.

The shared network layer exposes `rooms.now()` using RTDB's
`.info/serverTimeOffset`; online release, deadline and replay use that clock.
Presence remains based on locally observed changing counters rather than remote
wall-clock timestamps. Polling every 250 ms performs only due boundary writes;
heartbeats keep the shared 3 s write throttle. After 15 s without a changed
counter, a live member transactionally rechecks/releases the missing peer. A
mid-match departure forfeits to the remaining seat, recording `left` for intentional
departure or `disconnected` for presence expiry; host migration follows the
shared service. Session detach invalidates old callbacks and page exit closes
owned listeners. Online play cannot be paused/restarted via the offline shell.
Transient watch/poll/throw errors show an inline message and permit reconnect or
retry, without opening the create/join panel. A deleted room and permission errors
open recovery with specific messages.

Replay skips ticks of an unchanging field up to the next exact cleaning event when nothing
is flying or moving; every collision step stays. Heartbeat snapshots update only the lobby. A
hidden or covered field suspends its local replay while presence and deadlines keep running,
and catches up from the room state before it is drawn again. Window `pointerup` is captured,
with `touchend` as a fallback; losing capture alone does not cancel a charge, `pointercancel`
and blur do, with a message.

**Deployment:** `trash_toss_rooms` is in the collection allowlist of `database.rules.json`,
which has to be published in the Firebase Console (see
[ROOMS.md](../ROOMS.md#deployment)). The UI reports a permission
denial. Local fixtures do not prove deployed authorization.
