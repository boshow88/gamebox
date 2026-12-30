# Darts

Page: `games/darts.html`. Rules for players are in [RULES.md](RULES.md), checks in
[TESTING.md](TESTING.md), the shared room service in [ROOMS.md](../ROOMS.md).

The relative mouse/touch flick, release smoothing and camera are in `js/games/darts/game.js`,
the dart's flight in `js/games/darts/physics.js` (no DOM; the checks use the same file) and who
sits where in a room in `js/games/darts/seats.js`. `js/games/darts/rules.js` owns canonical dartboard results,
mode rules and immutable turn/leg/match transitions. `js/games/darts/room.js` supplies the
game policy for the existing `ArcadeNet.rooms` service and RTDB adapter.
`js/games/darts/hud.js` maps shared state into player/turn/mode presentation data and renders
the components; responsive composition lives in `css/darts.css`.
`js/games/darts/history.js` owns the accessible, scrollable player/all-player history dialog.
`js/games/darts/lobby.js` presents the unified local/online room, participant editing,
contextual configuration and per-controller Ready/Start actions.

## Room, participant and match lifetimes

The page immediately creates a local room with one human slot. Adding local
players, configuring rules and completing a local match do not initialize
`ArcadeNet`; networking is imported only when Invite/Join is requested. Promoting
the room preserves its local slots and names. Online connections continue to use
the existing tab identity, RTDB room service, session/presence handling and host
transfer. This is game policy on shared infrastructure, not a second transport.

Room `players` identify connected controllers. Separately, `participants` and
`seatOrder` describe 1–4 seats, each with a name, `controllerId` and `type` (`'human'` or `'cpu'`).
One controller can own several slots, and CPU slots belong to the controller that added
them ([CPU players](#local-and-online-cpu-players)). The first local slot uses a known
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

## Explicit game configuration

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

## Local and online CPU players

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

## Gameplay viewport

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

## Throw history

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

## Throw tuning

Everything lives in `TUNING` at the top of `js/games/darts/game.js` — gesture sampling
and the release window, the gesture-to-world X / Y scales, the forward distance and
base speed, the compressed tempo range, gravity, the hand height, the board
geometry, and the perspective. The throw maths (`analyseGesture`, `computeThrow`,
`computeImpact`, `scoreAt`) are kept pure and separate from rendering so the feel
can be retuned — or the physics swapped out — without touching the draw code.
`handYOffset` sets the release height relative to the Bull in millimetres; negative
values place it below the Bull. Positive/negative `pitchOffsetDeg` values rotate the complete release velocity
up/down while preserving speed and gesture relationships, without moving the
camera or release point. The existing physics and desktop board crop are retained.

## Room and match protocol

V2 keeps the existing `/rooms/darts_rooms/R-XXXX` path and four-character public
codes. No additional Firebase rule change is needed if the current
`database.rules.json`, which already permits `darts_rooms`, has been published.
Firestore room access remains retired.

Darts opens a local lobby with one participant. Local Practice, Count-Up and
shared-device games use the same lobby without opening a network room. Invite or
Join loads the online service; creating an invitation promotes the current local
participants and configuration into a shared room. Solo Practice and Count-Up
require one participant; X01 and Cricket require two. Every mode allows at most
four participants.

Local and coded Darts rooms can include CPU slots in competitive modes. A CPU
uses its owning device's ordinary `controllerId`, never a new connection or
Ready identity. Each device must retain a human slot. Creating a code imports
the current human/CPU roster; joining uses the existing one-human join, after
which the guest can add its CPUs. CPU additions/removals, renames and difficulty
changes are owner-only lobby transactions that clear all Ready states and
increment the revision. Practice cannot start with CPUs. No bot host, ownership
transfer or new production synchronization transport is introduced.

CPU difficulty uses numeric levels 0–15, with Normal III (6) as default. The legacy
strings `easy`/`normal`/`hard`/`insane` remain valid aliases for levels 1/6/11/14.
Imports and edits normalize to numbers, including level zero; existing frozen
participant snapshots retain their exact values and ownership guards.

Match start captures CPU type/name/difficulty/owner in `game.participants` and
`game.owners`. Only the active CPU's owner runs the existing gesture generator
and submits a physical flight through the normal accepted-throw transaction.
Expected Match/Leg/phase/active/turn/sequence guards reject duplicates and stale
requests, including delayed acknowledgements; deadlines are checked again when
the transaction executes. CPU diagnostics remain local. The adapter exposes its
existing connection observation so disconnected owners stop scheduling. Native
presence and the normal grace/reaping policy remove all departed human/CPU slots
without transferring CPUs. A same-page reconnect can recover before reaping;
refresh creates a new random page identity and does not reclaim old slots.

This remains a browser-trust architecture: published RTDB rules permit the
existing authenticated room writes; they do not enforce game physics, difficulty
or anti-cheat validation on a server. Client transaction guards protect ordinary
application races, not malicious clients that bypass the room API.

The shared service's `players`, connection `slots`, `hostUid`, readiness and
presence still identify page connections. Darts stores participant slots
separately in `participants`, ordered by `seatOrder`. A participant has a display
name, controller connection ID and type. Each connection can add, rename or
remove its own local participants in the lobby, retaining at least one owned
participant; a remote join and local addition share the same four-slot capacity
check inside transactions. Names and participant IDs survive invitation creation
and successive matches. Known signed-in account display names are used as the
first local participant's default; guests and extra local participants use
numbered names. Manual edits remain authoritative. The auth layer's local
display-name hint allows this even before Darts loads online services; the hint
is not used for authentication or controller ownership. Actual names are separate
from the indication of which device controls the slot.

The room's `phase` is `lobby`, `playing` or `results`; the transport status is
`waiting`, `playing` or `results` respectively. Host-only lobby configuration can
change modes, in/out and Bull rules, Cricket variant, round limits, target leg
wins and turn timers. Configuration and membership changes increment the lobby
`revision` and clear device readiness. A controller confirms Ready once for all
its local participants, against the revision it saw. A stale confirmation after
a rules change is rejected. The host's Start action confirms its own readiness;
all other controllers must have confirmed the current configuration. The shared
service's optional `canStart(data, availableIds, uid)` policy hook rechecks mode,
participant capacity, controller availability and room phase inside the start
transaction.

Start captures the mode/rules, participant list, participant-to-controller
`game.owners` map and display-name `roster`. The active match owns this immutable
configuration; lobby edits cannot change a match in progress. For shared
execution, each accepted
throw derives the active participant from the current game and checks its frozen
owner against the calling connection. Changing a supplied participant ID cannot
select another controller's turn. The `updateMatch` transaction also checks match
ID, monotonically increasing turn `round`, revision `seq`, status, presentation
gate and enabled turn deadline, preventing stale/double submissions and competing
turn advances through this client protocol. The Firebase rules retain the
existing authenticated honor-system access policy; these transactions do not
introduce server-authoritative anti-cheat enforcement.

The same Start transaction fixes `game.execution`. When the host connection owns
every participant and no other connection is present, it selects `local`. The
host runs throws, history, timers and Leg changes through the offline rules path
without per-dart network updates. The code, captured membership and initial match
remain reserved by the normal room heartbeat; joins stay blocked until the lobby
returns. Timer-Off local matches can pause, while enabled local deadlines keep
the existing offline policy.

The live local scores, result and history stay on the host until Return to Lobby.
`syncLocal(state, true)` checks the stored match ID, host ownership, participant
order, frozen rule settings and sequence before publishing the finished snapshot
and reopening the same lobby in one transaction. The stored match is not updated
automatically merely because local play has ended. Configuration and readiness
then follow the normal lobby protocol. A later match with another device selects
`shared`; a shared match does not change execution mode when a peer leaves.

Between-leg state counts as a running match. New connections and participant
changes are allowed only in the lobby. On match completion, results remain in
the same room. Host Return to Lobby clears readiness while preserving
participants, names, room code, selected configuration and the finished match's
results/history. A new Start replaces only match-specific state with a new match
ID. The host can also end unlimited Practice and return to this lobby without
awarding a winner. Closing the room panel leaves membership intact; Leave is
explicit. No new invitation is needed to switch modes or play again.

X01 starting score, round cap/settlement and opening starter selection use the
same configuration/Ready transaction and freeze with the other Match options.
Legacy 501 configurations normalize to X01/501. Opening, tied-result and direct
limit Cork phases share the rules engine, physical impact distances and slot
ownership guards. They add no separate room or transport. A final throw commits
its completed result immediately; the one-second final-hit presentation is local
UI state and cannot admit another throw or timeout into a finished Leg.

Presence uses the existing 3-second piggybacked connection heartbeats,
15-second missing-peer grace period and host migration. Brief reconnects retain
all slots owned by the connection. Release or intentional departure withdraws
all those slots together from the captured match; departed names and seats remain
in the match HUD/history. Competitive matches continue with at least two
participants and award a forfeit to the final survivor; Practice continues with
one. A released page cannot act in a replacement match and can join again from
the lobby. Reloading still creates a new page identity, so the previous
connection's slots are released through normal presence handling.

Timers offer Off/30/60/90 seconds, defaulting to Off for Practice and 60 seconds
for competitive modes. Unused darts are forfeited on timeout; valid points
already scored remain. In shared execution, any seated controller's watchdog can advance an expired
turn once. The next participant's deadline starts after the previous flight and
result presentation, giving a full turn to aim. An Off timer never expires.
Opening lobby or history panels does not stop an enabled timer. Deadlines follow
the existing games' client wall-clock convention.

Accepted throws store one compact `lastThrow` event with flight, physical impact,
configured result and sequence in shared execution. Bull scoring preserves the physical inner/outer
category, and Cut-Throat Cricket records the applicable opponent penalties. All
clients animate the accepted flight and reveal committed scores/history at
impact. Presence snapshots do not replay throws; pointer samples and per-frame
movement are not networked. Round limits apply per participant, with equal turn
opportunities before settlement. Ties use one closest-to-Bull dart per tied
participant, repeating only among those still tied. History spans the match's
legs, is bounded to 500 turns and resets on the next match's Start.
