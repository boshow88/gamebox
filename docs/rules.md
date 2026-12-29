# GameBox - Game Rules

Full player-facing rules for every game, arcade first then puzzles.

---

# Arcade Games

A central reference for the games in this arcade collection. Each game
page already shows a short *How to play* footer; this document is the
long form.

Every game here fits the same "arcade" mould:

- Needs real-time input / reaction.
- Has countdown, speed, or rhythm pressure.
- Chases score, time, or combo.
- Simple rules, understood within seconds of starting.
- Suited to short, repeated play.
- Instant retry after a failed run.

## Shared conventions

All games share the same chrome and lifecycle:

- **Start**: from the overlay button, or press `Space` / `Enter`.
- **Pause / Resume**: `P` or `Esc` (also the Pause button). Switching
  browser tabs auto-pauses.
- **Restart**: `R` or the Restart button. Some games (e.g. Colour
  Ladder) return to the ready screen first; others go straight into a new
  run. Ten seconds into a run it asks first; so do a puzzle's Reset and New
  Game once the board has been worked on.
- **Sound**: `M` toggles mute (also the speaker button). The choice is
  remembered across games.
- **HUD**: a row of stat pills plus any per-game gauges. Each game owns
  its own HUD and scoring. **Best** is the local high score, stored in
  the browser via `localStorage`.
- **Language**: EN / 中 toggle in the top-right of every page.

---

<a id="impressions"></a>

## Impressions

Practice Color, Quantity or Pitch locally, or play an online match with 2–8
participants, including at least one human. One human can play against CPUs.
Category frequencies Off/Low/Medium/High use weights 0/1/2/4; all-Off cannot
start. A weighted bag limits long repeats but does not promise exact totals.

### Color memory

Memorize one color, then reconstruct it with HSL or RGB wheels. Both edit the
same RGB8 answer; switching controls alone does not change the preview/score.
Each question starts from the same target-independent initial color. Scoring
uses Oklab similarity with Color V4; closer answers score higher. Target numeric
values and other players' answers are hidden in the interface while answering.

### Quantity memory

Reconstruct one count or separate counts for up to three groups: circle, square,
triangle. Each group has its own control. Impressions and reconstruction use the
same deterministic ordered position pool; equal counts reproduce the same dots,
and changing a count adds/removes one dot without moving the rest. Shapes have
equal filled areas; the current palette is blue, orange and green respectively.

Grouped scoring uses equal-weight RMS of each group's relative count error,
not error in the summed total. There are four shared stages, starting at zero:

| Stage | Single target / answer range | Two groups, each | Three groups, each |
|---|---|---|---|
| 0 | 20–80 / 0–100 | 10–35 / 0–45 | 10–25 / 0–35 |
| 1 | 30–110 / 0–140 | 15–45 / 0–60 | 12–35 / 0–45 |
| 2 | 40–150 / 0–190 | 20–60 / 0–80 | 15–45 / 0–60 |
| 3 | 50–190 / 0–230 | 25–75 / 0–100 | 18–55 / 0–70 |

These are envelopes; seeded challenge conditions select a subrange within them.
Stage advances only when every human required at round start submits every count
exactly, manually and before cutoff. Auto/missing/invalid submissions or departures
prevent advancement; CPUs do not qualify it. Wrong answers do not lower stage.
Group count is a separate random draw, not a stage increase. New matches reset it.

### Pitch memory

Listen to a 3/4-tone melody with one fixed reference, then tune the other notes
using their independent wheels. Adjustable notes start at 440 Hz. Coarse/Fine,
individual previews and sequence playback help adjustment; the full original
is replayable only after results. Scoring uses RMS cents error across adjustable
notes, excluding references. No microphone is needed.

When Pitch is enabled, each human uses **Play test sound → I can hear it**.
Guests then Ready; hosts do not need a separate Ready action. CPUs and Pitch-Off
rooms are exempt. Usable audio confirmation survives normal lobby changes and
rematches; mute, explicit reset or failed recovery require another confirmation.

### Online matches and results

The host chooses categories, capacity, HP, round cap and timing; guests Ready,
then the host explicitly Starts. The room need not be full. Lobby changes clear
Ready. Defaults are 500 HP, 12 rounds, 3s preparation and **15s results**; base
Color impressions/answer windows are 4s/25s. Actual memory windows vary by category,
variant and seeded challenge, and are the same for every participant. Challenge
conditions are not score-driven adaptation. Frozen older matches keep their rules.

Each participant can lock one final answer. Auto-submit begins 350ms before
cutoff to allow network transit; unaccepted drafts count as missing, scored zero.
When all eligible answers arrive, current matches may settle early. Disconnect,
dialogs and review do not pause timers or grant more exposure/answer time.

All tied round leaders take zero damage. Others lose
`(highestScore − ownScore) × multiplier` HP, clamped at zero. Default multipliers
are 1 in rounds 1–2, 1.3 in 3–4, 1.7 in 5–6, 2.2 in 7–8 and 3 from round 9.
Eliminated players can watch. Results reveal scores, score gaps/damage and HP;
small screens may require scrolling inside the panel.

Last eligible survivor wins; at the cap, highest remaining HP wins, with exact
ties sharing victory. Victory is separate from placement: v14 ranks survivors
first, then later eliminations and closer survival margins. A first placement
does not invent a winner in a no-winner match. Non-winners see neutral completion
text and their placement. CPU owners leaving withdraw their human and CPUs.

The Room button stays in the game card's sticky upper-right header. Host
**Prepare next match** returns everyone to the same lobby; guests Ready again,
then host Starts. Roster/settings/usable audio remain. Previous match results
are viewable in lobby until the next Start replaces them, without changing Ready.
Same-tab refresh can resume an existing seat while membership remains. Sound
may need confirmation again, and the shared timers keep running.

Online play uses Firebase over HTTP(S); offline practice does not require it.
For balancing, the browser may save completed questions, answers and results
without account IDs/names as unverified, best-effort internal analytics. It does
not guarantee delivery. [Implementation/scoring](impressions/README.md) and
[analytics/privacy](impressions/ANALYTICS.md) describe the maintained details.

---

## Colour Ladder

A real-time **ghost leg** (amidakuji). Colour-coded balls fall down a
ladder of vertical lanes; you **move** a fixed set of horizontal **rungs**
to steer each ball into the basket of its own colour.

### The board

- **Lanes**: vertical lines the balls fall down.
- **Rung zone**: on each lane the brighter segment (with a cap at the top and
  bottom) marks where rungs live; a rung can sit between any two neighbouring
  lanes, at any height within that band.
- **Baskets**: one per lane at the bottom, each a **distinct** colour in a
  **fixed order** every run (lanes = colours). Every ball's colour matches one.

### Rungs

- A **rung** is a bar joining two neighbouring lanes; a ball that meets it
  **steps across** to the next lane. You have a fixed set you **move** (never add
  or remove), so you redirect the falls by repositioning them.
- On **Easy / Normal** the rungs are **plain** (colour-agnostic) — they step
  *every* ball. On **Hard** the rungs are **colour-coded** and a rung lets its
  **own colour pass straight through** (a "safe gate"), so you juggle the whole
  set's side-effects.
- After you move a rung it briefly **recharges** (the end-rings sweep back to
  full) before it can move again — so you can't just shuffle one rung for
  everything. The lock shortens as the **wave rate** climbs, keeping pace late.
- A few **fixed obstacle rungs** (thin, muted grey cross-bars) are scattered
  near the top each run. They **block every colour**, can't be moved, and you
  route around them.
- **Pick up / drop**: press and hold a rung (mouse or touch), drag it, and
  release to drop it. You can place it at **any height** — not just on a node.
  While you hold it the rung stays where it was (still steering balls) and a
  translucent **ghost** shows where it will land.
- **Auto-dodge**: if the ghost gets too close to another rung that shares a
  lane, it slides to the nearest free height to make room, so rungs never
  conflict. Only if a column is completely full does the ghost turn red (and
  the rung snaps back on release).

### Goal & scoring

- Steer each falling ball into the basket matching **its colour**. Each correct
  delivery scores **one point** (so the score is simply the number of balls
  delivered), capped at 999999.
- A **wrong basket** costs one **life** (shown as **pips**, not a number); the
  run ends when lives reach zero and the score goes to the per-difficulty
  **Best**.
- A **heal ball** (marked `+`, and faster than normal) is a bonus that arrives
  **on its own timing** — about one every dozen waves, a bit more often as it
  gets busier — and never replaces a normal ball. Land it in its matching
  colour to **regain a life** (max 5); misplacing or ignoring one costs nothing.

### Difficulty

Pick **Easy / Normal / Hard** on the game page (each keeps its own Best).
Each difficulty has one **fixed layout** (lanes = colours, so every basket is
a distinct colour). **Every ball falls at the same constant speed** — the same
across all three difficulties — so difficulty comes from the layout, how often
balls spawn, and the wave makeup:

- **Easy**: 3×3. Every wave is a single ball.
- **Normal**: 4×4. A wave is **occasionally two** balls; same spawn-rate curve
  as Easy.
- **Hard**: 5×5. Two-ball waves come **more often**, and the overall spawn rate
  is a little higher.

A wave is never more than **two** balls. In a two-ball wave each ball picks a
lane independently (always different colours), so they sometimes land **stacked
in one lane** — peel one off with its colour's rung — and sometimes on two. The spawn rate
**rises over time** on an unbounded, ever-gentler curve — it never plateaus but
keeps slowing, so the late game stays fair; the rhythm itself stays even. Each run opens with a short
**3‑2‑1 countdown** over the frozen board, and a ball or two is seeded at the
top of the ladder, so the first moments aren't a scramble.

Because each rung deflects every colour but its own, every rung on the board
acts on the balls at once — you juggle the whole set, dropping a ball's
own-colour rung in its path when you need it to pass straight through.

### Tuning

All balance values live in `CONFIG` + `DIFFICULTIES` at the top of
`js/games/colour-ladder.js`.

---

## Bullet Storm

An omnidirectional **bullet-dodge survival**. Dots stream in from every edge
of the field; you fly a single dot and avoid them. You have a few **lives**;
your **score is simply how long you last**.

### Bullets

- Dots spawn just outside a **random edge** and cross the field. Their spawn
  point runs a little **past the corners**, so shots can enter diagonally and
  bullet density stays **even across the whole board** (no calm corners to camp).
- Most are **straight** shots (soft round dots) fired inward at a random angle,
  **at a mix of speeds** (some fast, some slow).
- Some are **homing**, shown in **red** — they **track you**, turning at a capped
  rate (a sharp juke makes them overshoot). The red stays solid while tracking,
  then **fades to white near the end**; once white they **commit to a straight
  line** and are just a plain bullet. They appear on **Hard** only, phasing in
  over time toward a fixed share of the bullets.
- **Lasers** (Easy & Normal) flash a thin **warning line**, then fire a lethal
  **beam** across the field for a moment — reposition before it fires. They grow
  more frequent over time, toward a fixed share of the bullets, and several can
  be on screen at once.
- Every hitbox is a **circle you can see**: a bullet's hitbox is its visible
  circle, and your dot's is its **solid disk** (the glow is cosmetic). Collision
  uses **swept** (continuous) tests, so even fast shots — or fast dodges — can't
  tunnel through in a single frame.
- Bullets are **type-driven** (`kind`), and lasers are a separate telegraphed
  beam, so new behaviours can be added for late game without touching the rest.

### Controls

- **Mouse (desktop)**: the dot **follows the cursor** — it *is* your pointer (the
  OS cursor is hidden over the board). Nothing to press, so you can never "whiff".
- **Touch (mobile)**: **relative drag** — press on the board **or the margin
  around it** and the dot moves with your finger's **motion**, not to it. Lift and
  press again to **re-anchor**. Starting in that margin means your hand never hides
  the board, and a tap just outside it never whiffs. (Only this play zone ignores
  scroll gestures; the rest of the page scrolls normally.)
- There is **no speed cap** — the dot moves 1:1 with your input, so dodging is
  pure skill. The swept collision test keeps this fair: a fast dodge still
  collides if its path crosses a bullet, so you can't phase through them.

### Lives

- You start with **three lives** (every difficulty). A hit **costs one life** and
  grants a brief **invulnerability** (the dot flashes) so a single dense cluster
  can't drain several at once. At **zero lives** the run ends.

### Difficulty

Pick **Easy / Normal / Hard** on the game page (each keeps its own Best). Both
the **spawn rate** and **bullet speed** rise over time on a **softplus** curve
(`a + ln(B + e^(c·t))`): flat-ish early, then roughly linear with slope `c`, so a
run keeps escalating without end. Difficulty changes that rate/speed curve, its
special attack (Easy & Normal get telegraphed **lasers**, Hard gets **homing**
shots), and bullet size — Hard's bullets are smaller,
and on every difficulty sizes **skew small** so big ones are rare. Each run opens
with a short **3‑2‑1 countdown** so the first moment isn't a scramble.

### Tuning

All balance values live in `CONFIG` + `DIFFICULTIES` at the top of
`js/games/bullet-storm.js`.

---

## Rune Stones

An orb-spinning game with two modes that share one core — **drag a rune, line up
3+ of a colour, chain combos**. **Sandbag** is a solo damage run: no cards, no
defence, just score. **Versus** is a two-phase, HP-to-zero clash against a
**real-spinning computer** (Easy / Normal / Hard) or **online** against another
person by room code. Each mode keeps its own **bests, per difficulty**; online
matches are honor-system and record nothing.

### Board & spinning

- A **6×5** board in Versus (**6×6** in Sandbag), 6 elements (**fire · water ·
  wood · light · dark · heart**). Drag one rune; it swaps along its path
  (diagonals allowed). The **spin timer starts on the first swap** and resolves
  on release or timeout.
- On resolve, every horizontal/vertical run of **3+** of a colour clears; groups
  cascade as runes fall and new ones drop in. The pre-fall groups are the **first
  wave**.
- **Enhanced runes**: when a colour clears **5+** in a wave, the **next batch of
  dropped runes** includes one **enhanced** rune of that colour (bright rim).
  Cleared later it counts **×1.5** and satisfies "enhanced" shields.
- **Heart** groups **heal** you instead of dealing damage.

### Sandbag (solo)

A no-frills damage run: **no cards, no defence, no HP bar of your own** — just
spin and hit. The board is **6×6** with a fixed **6-second** spin window (neither
scales with difficulty). You get **30 spins**; chase the highest **total** and
**single-spin** damage. Between rounds you **draft** power-ups (see below).

- **Three enemies** stand as targets, each a single element. Every colour you
  clear strikes the matching enemy through an **elemental multiplier** — **×1.5**
  where strong, **×0.5** where weak, ×1 otherwise. Clearing **5+** of a colour in
  a wave makes that element **hit all three** at once.
- **Spirit** replaces **Heart** as a plain attack rune — there is no healing
  here.
- Enemy HP scales in **three 10-round stages** — **200–1600** (rounds 1-10),
  **400–3200** (11-20), **800–6400** (21-30). Each spawn rolls a random tier within
  the current stage, and tougher tiers look a little bigger. Drop one to **0** and a
  fresh enemy takes its place.
- **Difficulty only widens the element pool**: Easy uses 5 elements, Normal adds
  **Spirit**, Hard adds **Spirit + Steel** — more attributes on the board, more
  restraints in play. **Hover / long-press** an enemy to read your multipliers
  against it.
- **Best** = your highest total damage and best single spin, kept **per
  difficulty**.

### Sandbag draft

**Three picks at the start, then 1 of 3 every 5 rounds** (after rounds 5 / 10 / 15 /
20 / 25). Most cards **stack** (more attack / element damage, longer spins, bigger
combos, harder first-wave / cascade hits, an extra attack target). A few are
limited: **per element** (an element's attacks reach one more enemy, up to twice —
two makes it hit all three) or **one-time** build-definers (every colour AoEs at
**4**; **flood** the board with one element; an element that clears at **2**; or
**keep rearranging** runes until the timer runs out). Rarer cards appear less often, and one-time cards are flagged in the draft;
card **frames are colour-coded** by how rare they are. Some cards target a
**specific** element, others let you **choose** one. A **Powers** button (top-left)
opens a list of everything you currently own. All values live in `DRAFT` /
`DRAFT_CARDS` at the top of `js/games/rune-stones.js`.

The remaining sections describe **Versus**.

### A round — two phases

1. **Defense** — play **shield cards** (they cost **energy**). Each shield is a
   condition the **rival's spin must satisfy to damage you**; raise as many as you
   can afford, then press **To attack →**. (Your shields stay hidden until the
   rival reaches its own attack.)
2. **Attack** — play **attack cards** (fresh energy) to reshape your board or
   break the rival's shields, then **drag a rune to spin**. You must satisfy
   **every** shield the rival raised, or your hit is **blocked** (0 damage).
   Heart healing is never blocked.

Both sides act each round; the exchange resolves together — **damage first, then
healing**, capped at max HP.

### Hand, energy & clocks

- You hold a **mixed hand** (defense + attack cards), opening with four. **Energy**
  refills at the start of each phase. A card is only playable in its own phase.
- **Draw** pulls one more card from the current phase's pool for **1 energy** (hand
  capped at 10). Unplayed cards carry over.
- Each phase has a decision clock — **Defense 30s, Attack 40s**. If the attack
  clock runs out before you spin, it **opens the spin window**: you can still spin
  within the spin time (doing nothing scores 0 for that strike).

### Shields (what a spin must satisfy)

| Shield | Requirement |
| --- | --- |
| **Need colour** | Clear the named colour |
| **Ban colour** | Do **not** clear it — clearing it blocks the hit |
| **Need enhanced** | Clear an enhanced rune (optionally of a named colour) |
| **Combo ≥ N** | Reach N+ combos |
| **First wave ≤ N** | Keep the first wave to N combos or fewer |

In the HUD, redundant shields **collapse** (e.g. **≥8** absorbs **≥6**; **need X
enhanced** absorbs **need X** and **need enhanced**), and stacked **time-shorten**
shows as **×N**. Tap any shield / played-card chip to read its full effect.

### Time & break

- **Shorten** (defense) trims the **rival's** spin time; **Extend** (attack)
  lengthens **your own**. Both **stack** and cancel each other out.
- **Break** (attack) removes one of the rival's **shields** — or one stack of its
  **time-shorten** on you.

### Cards

Cards are drawn **weighted** within their phase's pool (higher weight = more
common). Element families have one card per element.

#### Defense pool (34 cards)

| Card | Effect | Cost | Weight | Count |
| --- | --- | ---: | ---: | ---: |
| Need colour | Must clear that colour | 2 | 2 | 6 |
| Ban colour | Clearing it blocks the attack | 2 | 2 | 6 |
| Need colour enhanced | Must clear that colour's enhanced rune | 6 | 1 | 6 |
| Need random / chosen | A random / chosen colour you must clear | 2 / 4 | 4 | 1 + 1 |
| Ban random / chosen | A random / chosen colour you must not clear | 2 / 4 | 4 | 1 + 1 |
| Need enhanced (any) | Clear any enhanced rune | 4 | 6 | 1 |
| Need enhanced random / chosen | A random / chosen colour's enhanced | 6 / 8 | 2 | 1 + 1 |
| Combo ≥ 5 / 6 / 7 / 8 | Reach that many combos | 2 / 3 / 5 / 7 | 6 / 8 / 8 / 4 | 1 each |
| First wave ≤ 4 / 3 / 2 / 1 | Keep the first wave within N | 2 / 4 / 6 / 8 | 6 / 8 / 8 / 4 | 1 each |
| Shorten | Cut the rival's spin time (stacks) | 3 | 15 | 1 |

#### Attack pool (54 cards)

| Card | Effect | Cost | Weight | Count |
| --- | --- | ---: | ---: | ---: |
| Transmute A → B | Turn every A rune into B (all ordered colour pairs) | 3 | 1 | 30 |
| Transmute from colour | Turn every rune of this element into a picked colour | 5 | 2 | 6 |
| Transmute to colour | Turn a picked colour into this element | 5 | 2 | 6 |
| Transmute any → any | One chosen colour into another | 7 | 4 | 1 |
| Enchant colour | Enhance 3 runes of that colour | 5 | 3 | 6 |
| Enchant random | Enhance 3 random runes | 6 | 6 | 1 |
| Enchant chosen | Enhance 3 runes of a chosen colour | 7 | 4 | 1 |
| Extend | Lengthen your own spin time (stacks) | 4 | 15 | 1 |
| Break random | Remove a random rival shield / time-shorten | 5 | 10 | 1 |
| Break chosen | Remove a chosen rival shield / time-shorten | 8 | 5 | 1 |

### Versus the computer

Pick **Easy / Normal / Hard** on the game page (kept per browser). The computer has
**its own board and really spins** — a beam-search solver searches drag paths and
keeps the best spin that still meets your shields. It also **reads your board** to
raise shields (e.g. demands a colour you're short on) and **plays attack cards from
its own hand** to meet yours or boost its spin. Difficulty scales its search and
skill; your **Shorten** cramps its spin.

### Online PvP

Press **Online**, sign in with **Google** or as a **guest**, then **create a room**
(share the 4-letter code) or **join** one. Both players press **Ready**; the host
starts once both are ready. Rounds play the same two phases: shields reveal at the
attack phase, and each player's cards and board changes show **live** as they act.
Leaving frees your seat — the room **persists** for the other player and can be
rejoined by code. Honor-system MVP (anti-cheat would need server validation); state
syncs through Firestore (see `firestore.rules`).

### Win / lose

Reduce the rival to **0 HP** to win. At the round cap, higher HP wins (equal = a
draw). Online, an opponent who leaves or times out forfeits. The end screen states
the reason.

### Tuning

All at the top of `js/games/rune-stones.js`: `DUEL` (HP, round cap, energy, hand size,
`phaseTimeDef` / `phaseTimeAtk`, resolve pause), `BALANCE` (spin time, base damage,
heart heal, combo step, enhanced ×), `AI_LEVELS` (per-difficulty spin search `beamW` /
`beamD`, card-judging `evalW` / `evalD`, and `skill`), and the `CARDS` pool built in `buildCards()`
(each card's `cost` / `weight` / `cat`). Damage/shield math lives in
`computeSpinResult()` / `simResolve()` / `shieldUnmet()`.


---

## Beam

**Goal.** The mirrors flash up for a moment, then vanish. A laser fires in — tap
the edge cell where it **exits** before the clock runs out. It's a impressions-and-
geometry race: read the layout fast and outlast your rivals.

### A round

Each round runs in four short beats:

1. **Get ready** — a brief countdown (3s on the opening round, 2s after).
2. **Memorise** — the mirrors appear; the time given scales with how many there
   are and how far the beam bounces.
3. **Where does it exit?** — the mirrors vanish, the laser fires from one edge,
   and you have a few seconds to tap the edge cell it leaves from.
4. **Replay** — the beam is traced in full, revealing who hit and who missed.

### Mirrors & the beam

- Two mirror orientations — `/` and `\` — each deflect the beam 90°.
- The beam enters from one edge, bounces off every mirror it meets, and leaves
  from exactly one edge cell. That exit is the answer.
- Grids start small (2×2) and grow with difficulty; more mirrors and longer bounce
  paths make a layout harder to hold in memory.

### Lives & winning

- Everyone starts with **3 lives** by default (the **Room** lets you set **3–8**). In a round where **some hit and some
  miss**, only those who **missed lose a life** (a round everyone gets right — or
  everyone gets wrong — costs nothing).
- Reach **0 lives** and you're out, watching the rest play on. **Last one standing
  wins.**
- A long match **gradually speeds up** (memorise time shrinks fastest) so it always
  resolves; if it still drags on, a **sudden-death** rule makes even a tie cost a
  life.

### Modes & difficulty

Settings live in a **Room** panel that opens on load, with two tabs:

- **Solo** — you versus **3 CPU rivals**. A difficulty slider (**16 steps** across
  **Easy / Normal / Hard / Insane**) sets how strong they are. Best = your best
  finishing place, kept per difficulty.
- **Online** — **2–8 players** by room code; mix real players with **CPUs** (each
  CPU keeps its own strength, set by whoever added it). You can also **Start** a
  local match with your CPUs **without creating a room** — a room is only for
  inviting others. The host picks everyone's starting **lives (3–8)**, starts once
  all are ready, and can remove a player.
- Puzzle difficulty is **adaptive**, scaled to the live field: too many players
  missing a round eases the next grid, too few toughens it.

### Tuning

All at the top of `js/games/beam.js`: `DIFF` (the 16 solo-bot `{mean,std}` strength
notches), `paramsForLevel` (grid size + mirror density per level), the round
timings (`ANSWER_SEC`, `countSec`, memorise scaling), and the late-match speed-up
(`ACCEL_START`, `MEMO_DECAY`, `ANSWER_DECAY`, `SUDDEN_DEATH_ROUND`).

---

## Trash Toss

**Goal.** Toss objects into bins in an office, living room, park, construction
site or street arena. Each scene has ten exclusive objects and its own thrower. Every page opens on a
match against the easy CPU (a clear, winnable goal); only the scene is remembered, and a first visit
starts in the office, the simplest scene. Scenes saved before preference version 4 (the old forced-arena
rule) are not kept. Practice is listed last in the mode menu.
Set an angle (15–80 degrees) with the slider, buttons (hold to repeat) or arrow keys, then hold
Space or the throw button. The angle stays adjustable while charging (arrow keys, slider, or the
angle buttons with a second finger). Release to launch. Power cycles 0–100–0 continuously,
with 1.3 seconds per sweep. Power is read at the instant of release, not snapped
to the last 60 Hz display step. The same angle, power, release time and scene
conditions produce the same flight. Very fast trash (hurricane tailwinds) is stepped more finely
so it can never pass through a thin bin wall; ordinary throws keep the same four substeps. A short aim line shows direction, not the
predicted landing point. Previous angle and power remain visible.

- Enter a bin **from above**, with the whole object fitting through the opening:
  Office/park bins score **10/15/25**; living-room bins score **10/25**. Construction barrels score **10/15/20/25/40**;
  the street arena's twelve bins score 10–70. Points follow measured release precision
  (`tools/trash-toss/balance-check.js`): a bin that needs a more precise release never pays less,
  and the cheapest bin in every scene is 10, so a basket after a −5 contact still gains points. The entire collision circle must descend below the rim; merely dipping into
  the opening and bouncing out is not a basket. Rims and sides bounce. Missing scores zero.
- Hit the boss/files in the office, or the walker, cart, umbrella or bird in the park: **−5**
  once per throw, and the garbage continues flying. A later large/small basket
  adds the full labeled points. The deduction and basket are shown as separate events.
  Mom, the crawling baby, pet parrot, construction workers, carried objects and cleaners use the same
  once-per-throw deduction. Scores may go below zero. Obstacles follow predictable
  paths on the same plane as the trash; wait for a gap or lob over them.
- Weather and wind are shown inside the field and fixed within a round. Outdoor
  rounds pass through drizzle and rain before heavy wind/rain, then ease back.
  Rain visuals fade gradually; the displayed round conditions govern physics
  for both players. Rain is scenery only (it never changes a flight), but the park walker
  opens an umbrella in rain, which is an extra blocker. Office wind is gentler and labeled
  A/C airflow; the living room uses a fan. Wind streaks show direction/strength, and a pennant
  (outdoors) or paper streamers (indoors) beside the thrower hang in calm air and lift and flutter
  faster as the wind strengthens. Ordinary rounds are named by wind alone (calm, breeze, strong wind),
  never by rain. The current object card shows two lines: its name, then its **wind class** as an icon
  (feather = light, drifting ball = medium, kettlebell = heavy) and one word, followed by three **drift arrows**
  pointing downwind: how many are lit (0–3) says how far this wind will carry this object (`R.drift`: |wind| ×
  class factor, steps at 2 / 6 / 13 ≈ 15 / 40 / 90 px of landing shift), so the wind number never has to be
  converted by hand. The “Next” line names the next
  object and its class. No grams are shown anywhere: flight depends only on the wind class, and a weight
  beside it could contradict it (a 6 g screw is heavy, a 110 g frisbee is light).
- **Rare events** (each about 8% of rounds, every scene, drawn from their own seeded stream so
  both throws of a round share them and ordinary rounds keep their weather; never in round 1, so no
  mode opens on a hurricane or tornado):
  - **Hurricane** (indoors: *A/C meltdown* in the office, *Runaway fan* in the living room): a
    800-strength tailwind toward the bins, with heavy rain outdoors. Normal throws are blown off
    the field; a light object needs a gentle tap to ride the wind into a bin, while heavy objects
    take the push at their wind class and still need a real throw.
    `balance-check` requires most objects in every scene to keep at least one bin within reach.
    The CPU also tries low power in a hurricane.
  - **Tornado** (indoors: *indoor whirlwind*): a funnel drifting slowly across the middle of the
    field. Trash that enters is lifted to the top and flung on a seeded, repeatable path; it then
    flies normally and may still land in a bin and score. Falling back into the funnel catches it
    again. The minimap marks the funnel.
  Either event is announced at the start of each throw by a banner over the field (with a
  one-line hint) that pulses twice and fades after about three seconds, so it never covers the
  bins or the flight; the alert-tinted weather card keeps naming the event for the rest of the turn.
  Physics QA has no events unless its **Event** field forces a hurricane or tornado for testing.
- Objects rotate in a seeded ten-item order. Each scene has its own item pool; the next object remains visible.
- **Unified flight.** In calm air every object flies the identical arc for the same angle and power
  (shared launch speed and drag, `FLIGHT` in `rules.js`); the `grams` kept in `ITEMS` are neither simulated nor shown.
  Objects differ only in their **wind class** (`WIND_CLASSES`): *light* objects take the full wind
  push, *normal* ones half, *heavy* ones .15. Size (radius) still decides whether the whole object
  fits through an opening. So a player learns one angle/power feel and only judges, per throw,
  how hard the wind pushes this object. Low, flat throws spend less time in the air and drift less
  than high lobs. `tools/trash-toss/wind-shift-check.js` measures, per scene, bin and class, how
  much power the strongest ordinary wind shifts a basket, and checks heavy < normal < light.
  The thrower acts the weight out instead (`THROW_STYLES` in `view.js`): light objects are flicked
  with the hand alone (the body, head, legs and other arm stay completely still); medium objects get the ordinary throw; heavy objects are held from below in both hands,
  and the thrower squats, leans back, trembles, grits their teeth and sweats as the charge builds, then
  lunges and shoves forward, blowing out on release. Every figure uses one skeleton with fixed bone
  lengths and two-bone IK (`skeleton()` in `view.js`; checked by `tools/trash-toss/rig-check.js`): poses
  only place hands and feet, so arms and legs never stretch, and elbows and knees bend the anatomical way.
  In rain the park walker holds the umbrella up with the far hand.
- **Feedback** (`js/games/trash-toss/fx.js`, presentational only, checked by `tools/trash-toss/fx-check.js`):
  baskets celebrate by the bin's rank in its scene (top bin: arpeggio, big red pop, 40 confetti, flash, shake,
  result held 1.25 s; upper half: chime, 18 confetti, 0.9 s; the rest: pling, 8 confetti, 0.65 s), and the bin
  wobbles. Rim contacts spark and clang (metal) or tock; a rim-out or edge miss shows “So close!”. Landings
  follow the wind class: light puffs, medium tocks, heavy thuds with dust and a small shake. Reduced motion
  drops shake, wobble and flash. Online play keeps the room's 0.45 s result hold.
  Hits: whoever is struck reacts for 1.4 s (a carried prop counts as its carrier): grown-ups are knocked back,
  still holding what they carry, wince and see stars (the boss and mom glare, with an anger mark); the baby
  cries; birds tumble once and shed feathers. Each has its own voice.
- Bins are dressed per scene (drawing only; openings and walls follow `rules.js`, fronts stay see-through):
  office wire-mesh basket, blue paper-recycling bin and stainless pedal bin with its lid up; living-room wicker
  basket and bear-faced kids' bin; park slatted bins; spray-tagged street cans in the arena; ribbed oil drums
  (hazard band on the big one) on the construction site.
- Birds (park pigeon, living-room parrot) share one side-view drawing with a real flap cycle: a quick
  downstroke, a slower folded upstroke, the wing foreshortened mid-stroke and the body lifting on each beat. The held object moves with the body (the arm never
  stretches), the near hand is drawn in front of it, and it leaves the hand on release. With reduced motion only the poses remain.
  The original per-object physics (weight, drag, speed and wind response per object) is kept at git
  tag `trash-toss-realistic-physics`.
  The living room's closer targets need less power; release heights and wind still affect flight.

| Scene | Distance / thrower | Exclusive objects |
| --- | --- | --- |
| Living room | Short, fully visible 720-unit room / child | Cookie box, comic, stinky sock, remote, foot-trap brick, rubber duck, pacifier, dinosaur plush, slipper, toy robot |
| Office | Medium, small camera range / employee | Memo, coffee cup, laptop, mouse, rejected folder, boss curse doll, keyboard, badge, stapler, overtime alarm |
| Park | Medium, small camera range / grandma | Soda can, bottle, banana peel, apple core, giant leaf, frisbee, shuttlecock, pet bag, pigeon snack bag, garden gnome |
| Street arena | Multi-level, twelve bins across a 1320-unit field / street skater | Losing lottery receipt, drained bubble tea, stepped-on snapback, unspooled mixtape, empty spray can, mic that lost the battle, scratched vinyl, half a skateboard, dead boombox, sole-flapping sneaker |
| Construction | Long, 1440-unit field / foreman | Screwdriver, screw, wrench, empty lunchbox, site notice, bolt, offcut, tape roll, hard hat, red brick |

- A flight counts as gone only past the field or the 960-unit desktop view, whichever is wider (`playLimit`
  in `rules.js`). The living room's field is 720 units, but its TV console, lamp and bookcase fill the rest of
  the view, so trash thrown past the bins flies on in front of them and lands there instead of vanishing.
- Living-room blockers are a crawling baby, a walking mother (empty-handed, arms swinging; no laundry basket
  or apron, to avoid a domestic stereotype) and a flying pet parrot. All moving people and birds face their travel direction;
  carried objects and carts follow the carrier's facing, including their collision boxes.
  Cleaners face the bin while working and turn for their return trip. Both indoor scenes stay dry.
  Mother patrols x=420–880 (turning at the 10-point bin and in front of the TV console, beyond the bins), baby x=130–650 and parrot x=330–690 (mother and parrot kept off the thrower's launch lane); the basket follows mother.
  Baby movement and crawl animation run at about 55% of their previous speed, with the same patrol range.
  The room has a window/seating area at the front, gallery wall and side table in the middle,
  and TV console, reading lamp and bookcase toward the back of the desktop viewport.
  Each scene defines its editable actors beside its bins in `SCENES.<scene>.actors`:
  `minX`/`maxX` are absolute patrol endpoints, `speed` controls the patrol rate,
  and `follow`/`offsetX` attach carried objects. Minimap distances equal absolute x minus 96.
  Shared cleaner speed and timing live in `CLEANER_SETTINGS`; cleaner routes still follow full bins.
- Bins spread toward the back of each field: living room x=400/580, office x=520/760/1000,
  park x=520/720/920, construction x=520/730/940/1150/1360.
  Park openings remain reachable for each native object in adverse weather.
  Park bins use green frames, wooden slats and a litter-disposal badge.
- Construction has five metal barrels with decreasing widths and increasing points.
  Centers are 210 units apart; the 40-point barrel ends 20 units before the map boundary.
  All native objects can reach the first three barrels in adverse weather; the last two are
  distance challenges whose reach depends on the object and weather.
  Office and park fields are 1080 units wide. Normal play uses the construction viewport
  for every scene: 960 units on desktop, 720 in portrait, with a fixed overview band.
  Camera width changes no physics coordinates or distances. The 720-unit living room
  remains fully visible; its background extends into the wider desktop viewport.
  Outdoor wind/rain applies with the same strength as before.
- Street arena has twelve metal bins. Front to back: large 10, front shelf 15, front floor 15,
  front high 25, middle shelf 20, middle floor 30, middle high 40, small 55, then four rear targets:
  ground x=1005 (40 points), middle x=1090 (45 points), high x=1055, 80 wide (55 points),
  and far middle x=1220 (70 points). The high opening sits above the original highest target.
  The 45-point opening is at height 205, near the small 55-point opening at 215;
  the 70-point bin starts at height 205 with its opening at 273. The narrower high bin
  leaves the arc to the 70-point bin open, so it is a direct skill shot for the receipt
  and bottle cap (about 40–55 ms of release window in calm air) rather than a rim gamble.
  Faster objects such as the receipt and bottle cap can reach all four new targets in calm weather;
  slower objects have the earlier/lower targets to choose from. Wind and rain still affect reach.
  Size and height both matter. Raised bins have real bottoms; underneath them remains open space.
- Bin openings have a rear rim behind the trash and a near lip in front; no solid cap
  covers the opening. Park slats use 40% opacity so stored trash stays visible.
  A muted trash icon and small number replace item-count text below occupied bins;
  empty bins show no count marker.
- Dragging the field moves the scene under the hand. Dragging the overview moves
  the preview window in the same direction as the hand; tapping selects that
  location. The overview preserves the grab offset and has no heading sentence.
  Each throw snaps back to the thrower before following. The room needs no panning.
  Markers and numeric ticks remain, using game px from launch at 200px normally /
  400px on construction. Vertical swipes still scroll the page.
- Thrown trash settles and stays on the shared field, blocking later throws.
  Scored trash falls inside its bin. The latest 40 pieces remain; New game clears
  them. Translucent bins show their contents and current item count. All trash
  collision shapes are simplified circles.
  First entry earns the points even if a full bin later bounces the trash out;
  it can never score again. Trash rests on the bin's internal base.
- Three or more settled pieces reaching 72% of bin height, or ten settled pieces,
  call a cleaner after a short warning. The cleaner walks in, empties that bin
  and carries the trash away. Other bins and ground trash remain, accepted points
  stay earned, and hitting the cleaner costs five like other actor collisions.
- **Practice:** unlimited throws, no clock. Trash rotates automatically. Weather also changes, and the
  previous flight stays visible for reference. No best is saved.
- In every mode, each player's own previous flight is drawn dashed on their turn (a timeout keeps
  the last real flight).
- **Vs CPU:** five rounds against an Easy, Normal or Hard CPU. Each player gets
  one throw per round and 12 seconds to release, including charging time
  (no limit against the Easy CPU, so a first game can take its time).
  Timeout scores zero. Each match opens with a camera sweep across the field to every bin and back
  (about 2–3 s, skipped by any key or tap; scenes that fit the view skip it); the turn clock and the CPU
  wait for it. In the arena and on the construction site the Hard CPU's aim error is widened
  (`hardSpread` 2 and 2.2) so its many high-value bins don't put it out of reach (about 36 and 23 points a
  throw, against 32 and 18 for Normal). Both receive identical trash weights and weather in a
  round. The background clock and shared debris
  keep evolving, including during handoff; obstacles never reset on a throw.
  CPUs choose a target and execute imperfect angle/power
  controls through the same physics as humans; a clean basket is preferred over
  one that touches a person or carried object.
  The first thrower alternates: odd rounds (including extras) are A then B, even
  rounds B then A, so neither seat always sees the other's shot first. Each player gets one throw.
  When the same player throws twice in a row across a round boundary, no handoff is shown.
  The HUD labels first and second throw. Birds make occasional low/high passes
  with quiet intervals, rather than occupying the throwing lane continuously.
- **Two players:** the same rules on one device. Confirm Ready after handing
  over; the next turn's clock does not run while waiting for confirmation.
- **Online duel:** pick Online duel (the Online room button appears only then, or while a room is
  open) and open Online room, sign in with Google or as a guest, create
  a four-character code and invite one friend. The guest readies up; the host
  starts. The host chooses the map inside the room lobby; changing maps clears
  readiness. After a match, return to the same lobby to choose another map and
  ready again, retaining the room code and players. Both see the same persistent field and accepted flight. There is no
  device handoff or shared pause; deadlines continue while the lobby is open or
  a tab is hidden. Leaving or exceeding the 15-second presence grace forfeits
  the match. Results return to the same room; host resets, guest readies again.
- Higher total wins after both players finish five rounds. Ties add complete
  paired rounds, up to three; equal totals after round eight are a draw.
  Only Vs CPU saves the human's five-round regulation best (excluding extra rounds),
  one high score per scene and CPU difficulty. Practice, same-device games and online duels
  do not save personal records. The record list shows only CPU highs, without rule-version labels.
- Changes are staged until New game or a new start. Offline P pauses, R returns to
  ready, M mutes. Pausing or cancelling a pointer discards a held charge.
- **Physics QA:** start the mode, enter exact angle/power/wind/weight/rain and
  choose one of the applied scene’s ten objects and press Test throw, or repeat from the in-field button. No manual charging,
  moving obstacles, old trash or saved scores. Bin collisions are enabled unless
  Free flight is checked. Green is current flight, orange dashed is the previous
  actual flight, blue dotted is the same inputs without wind. Diagnostics
  include launch/live velocity, acceleration, drag, apex, ground range, time and
  wind-induced drift, shown compactly inside the field. Full diagnostics and
  history can be expanded below. Compare wind runs five controlled cases and
  preserves the previous actual trajectory. All coordinates
  are game px, not metres; the wind number is not a real m/s measurement.

---

## Darts

Gesture-based darts with one persistent lobby for Practice, Count-Up, 501 and
Cricket. Each room holds 1–4 player slots. One device can control several local
players; invited friends can control the other slots on their own devices.
Solo play starts in a local room and does not require an account, room code or
network connection. Darts is available as Playable in the game menu.

### Throwing

- **Press, flick toward the board, release.** Hold the left mouse button (or a
  finger), move, and let go to throw. Start on the board or mode panel; buttons,
  player cards and dialogs keep their normal interaction. The press point is the
  virtual hand, so only your *motion* matters (the same flick throws the same
  whether you start top-left or bottom-right). This matters most on
  touch, where your hand never has to cover the board.
- There is **no power meter, no angle meter, no crosshair, and no random spread.**
  The throw is built entirely from your gesture.
- On the first eligible human turn, a brief hint outlines the board and mode
  panel. Throw normally or dismiss it; completion is remembered on this device.
  Room > Throwing controls can show it again. A faint contact dot and short trail
  confirm the gesture is being tracked; they do not predict the landing point.
  Reduced motion keeps the dot without the trail.

### What the gesture does

- You throw from **below the bull**, so a gentle flick **up** aims at the centre.
- The **release** is what counts — the throw's direction is read from the last
  ~100 ms of your flick (smoothed, not a single jerky sample):
  - Pull **sideways** at the last moment and the dart drifts that way.
  - Flick a touch **harder** and it flies **flatter and higher**; softer and it
    drops. Pace changes the throw only modestly — it's a groove to settle into,
    not a meter to max out.
- It's **deterministic**: the same gesture always lands in the same place. You miss
  because of *how you threw*, not because the game rolled a dice.

### Scoring

A standard board has singles, the **triple** (inner) and **double** (outer) rings,
the **outer bull** and the **inner bull/bullseye**. X01 and Count-Up can use
**25/50** Bull scoring (the default) or **50/50**. These change the numerical
points; an Outer Bull remains an Outer Bull, including when it scores 50.
The player panel contains primary scores; the mode panel contains turn results,
Cricket marks and the active rule summary. Practice player cards show darts thrown.

### Modes and outcomes

- **Practice: 1–4 players.** One player has unlimited free throws, with one history
  record per dart. With several players, each receives three darts before control
  passes in seat order. There is no round limit or winner. The host can end practice
  and return everyone to the same lobby. D toggles gesture/trajectory diagnostics.
- **Count-Up: 1–4 players.** Add all points, without Bust or checkout rules. Choose
  5/8/10/15/20/30 rounds (default 8). Each player can throw up to three darts per
  round, so the default allows 24 darts and 30 rounds allows 90. The highest total wins
  after every remaining player receives all permitted turns. Results include the
  average per three actual darts, best round, Bulls and Triple 20s.
- **X01: 2–4 players.** Choose 301/501/701/901/1101/1501 (default 501) and reach
  exactly zero. All variants use the same rules. Choose Open, Master or
  Double Out; Open In is the default, with Master/Double In under advanced settings.
  Default rules preserve Open In / Double Out and 25/50 Bull scoring.
- **Cricket: 2–4 players.** Close 20–15 and Bull with three marks each. Singles,
  doubles and triples give one/two/three marks; Outer and Inner Bull give one/two.
  Extra marks on the dart completing closure count immediately. A player must
  close all targets and meet the selected scoring condition to win. Departed
  players do not block scoring or victory.

### X01 entry, checkout and Bust

**Open In/Out** accepts any scoring hit. **Master In/Out** accepts a Double,
Triple, Outer Bull or Inner Bull. **Double In/Out** accepts a Double or Inner
Bull. In/Out eligibility follows the physical hit category: a 50-point Outer
Bull under 50/50 scoring still cannot qualify for Double In or Double Out.

Before Master/Double In has opened, non-qualifying throws consume darts but do
not subtract points. The opening hit itself counts; the player stays open on
later turns. A Bust ends the turn and restores both the score and entry state
to the beginning of that turn, while preserving its recorded throws.

Every Out rule busts below zero. Master/Double Out also bust at one remaining,
or at zero reached without a legal checkout. Open Out permits a remainder of
one and allows S1 to finish it. For example, S20 finishes from 20 under Open Out,
T20 finishes from 60 under Master Out, and D10 finishes from 20 under Double Out.

### Cricket scoring variants

**Standard** awards extra-mark points to the thrower while at least one active
opponent has that target open. The thrower receives the points once, regardless
of how many opponents have it open. Closing every target with at least as many
points as every remaining opponent wins.

**Cut-Throat** adds those points as penalties to each active opponent who still
has the target open. The thrower and already-closed opponents receive none.
Closing every target with no more points than any remaining opponent wins.
Penalty updates can also make an already-closed non-throwing player the winner;
all remaining players are checked. If several become eligible together at the
same lowest score, Cork settles that tie.

For example, two marks followed by T20 closes 20 and leaves two extra marks:
Standard awards the thrower 40 if an opponent is open; Cut-Throat adds 40 to
each applicable opponent. History and feedback list the actual penalty recipients.
Bull marks always retain their ordinary Cricket values.

Cricket emphasizes the 15–20 labels and keeps those beds and Bull in full color.
Unrelated numbers are muted. A target fades further only when every remaining
player has closed it; your own closed target stays prominent while an opponent
can still receive points or penalties. This is a visual aid; dartboard geometry
and scoring are unchanged.

The lobby's Automatic choice selects Standard for two players and Cut-Throat
for three/four at match start. Explicit Standard/Cut-Throat choices are preserved
when players join or leave; active-match rules remain fixed.

### Rounds, tied scores and Legs

X01 and Cricket allow 10/15/20/30/unlimited rounds. Cricket defaults to 15;
X01 defaults to 15 for 301, 20 for 501/701, and 30 for 901/1101/1501. These are
Gamebox casual defaults. A starting-score change follows that suggestion until
the host explicitly chooses a cap; manual choices, including Unlimited, survive
later score changes within X01. Count-Up allows 5/8/10/15/20/30 (default 8).
A round gives every active participant a turn of up to
three darts. The limit is applied per player; settlement waits until every
remaining player has received the same allowed number of turns. An ordinary
checkout or Cricket victory can end a Leg immediately.

At the limit, X01 defaults to the lowest remaining score, Standard Cricket and Count-Up
use the highest total, and Cut-Throat uses the lowest total. Tied leaders enter
**Cork**: each throws one dart, closest to the physical Bull centre wins. Points
remain unchanged during Cork. Distances are compared in millimetres; distances
within 0.001 mm repeat among those still tied. A timed-out Cork opportunity is
forfeited. Other players do not enter the tie-break. Alternatively, finite X01
can use **Cork at limit**, involving every remaining player regardless of their
remaining scores. Unlimited X01 never invokes this settlement; hiding its setting
preserves the host's selection for a later finite cap.

Competitive matches use **first to 1/2/3 Leg wins**, including solo Count-Up.
The wording does not assume a fixed maximum number of Legs: four players can
need five decisive Legs before anyone reaches two wins. The opening starter is
**Random** by default, or **Cork** for competitive matches with two or more players.
Random briefly cycles through the player cards, then announces who starts.
Throwing and the first-turn countdown begin after that presentation. Reduced
motion shows the selected starter directly. This runs once per Match.
Opening Cork runs once per Match, selects only the first starter and keeps seat
order unchanged. Only the closest tied players repeat. Cork does not consume normal
rounds, scores, marks or scoring-dart statistics; its history records its purpose
and physical distance separately. Solo Count-Up and Practice skip opening Cork.
Subsequent Legs rotate predictably through remaining players, starting from the
opening winner when Cork was used. First-player selection and X01 limit settlement
are independent settings. Any participating controller can
continue from the persistent between-Leg result screen.

### CPU opponents

In a competitive lobby, choose **Add CPU** to fill a normal player slot.
Each CPU has a name and one of **16 difficulty levels**: Easy, Normal, Hard and
Insane each have I–IV. New CPUs default to **Normal III**. The scale places more
levels toward the easier end. Higher levels improve precision and tactics, while
rare lapses scale with each CPU's usual error instead of producing the same broad
scatter at every difficulty. Easy I retains its initial baseline; Insane IV is
calibrated around 100 points per three ordinary darts with 25/50 Bull scoring.
Old four-tier room values
still map to **Easy II / Normal III / Hard IV / Insane III**, using their current
retuned strengths. At least one human
must remain, and the total stays at four. CPU supports X01, both Cricket variants,
Count-Up and all Cork contexts. Practice requires human players only; switching
to Practice retains CPU slots but blocks Start until they are removed or the
mode changes. In a coded room, each device can add and manage its own CPU slots
while retaining an owned human. Other devices can see their names and difficulty
but cannot edit them. Changes clear device Ready states; CPUs do not ready up
separately. Names, difficulty and ownership lock at Match start.

CPU plans a target, generates an imperfect throwing gesture and uses the same
physics as human throws. It receives no preset score or corrected landing point.
It takes ordinary paced turns, obeys Bust/checkout/timers and records normal
history. Difficulty changes both aim consistency and tactics, not timer speed.
Human gestures are ignored during CPU turns. CPU never requires device handoff;
different local humans still confirm their exchange when CPU turns intervene.
Each device executes only its own CPUs. If it leaves or loses its room seats,
its CPUs leave with its humans; another device does not take them over.

### Rooms and history

Enter Darts to see one local player in the lobby. Add/edit/remove local slots,
choose the mode and relevant rules, and start. Invite or join by the existing
room-code mechanism when another device is needed. A device can control multiple
slots, including combinations such as two local players plus two on another
device. Throwing input is accepted only for a slot controlled by the current
device. Separate tabs remain independent controllers, even on the same account.

The host chooses the next configuration. Guests confirm Ready once per device
for all their slots, then the host starts. Rule or participant changes clear
Ready confirmations. Match rules and participants are captured at Start and
cannot be edited during play. The room code, connections, names and surviving
slots remain after results and Back to Lobby, so the next match may use a
different mode without recreating the room. Finished results/history remain
available until a new match starts.

The turn timer supports Off/30/60/90 seconds, defaulting to Off for Practice
and 60 seconds for competitive modes. Timeout forfeits unused darts and retains
valid points already scored. Timed games continue while a dialog is open.
Intentional controller departure withdraws all its slots together; a brief
disconnect keeps them during the existing reconnect grace period. Remaining
competitive players continue with at least two slots; the last wins by forfeit.
Practice can continue with one remaining player. New active players join in
the lobby, rather than being inserted into a match already underway.

When a turn passes between different players sharing this device, pass the device
and choose **Ready to Throw**. Throws stay blocked until confirmation and require
a new press afterward. Passing to another device needs no confirmation. Enabled
turn timers continue during handoff. A Bust (**爆分**) briefly shows the restored
score before the handoff; Cut-Throat briefly highlights only opponents receiving
accepted penalty points. The result screen explains the accepted victory reason,
including round-limit results and closest-to-Bull tiebreaks.

A decisive dart completes scoring immediately. Its accepted hit remains visible
for about one second after impact before the Leg/Match result overlay appears.
No additional throw or timeout can alter the completed result during this display.
Leaving the match, starting another Leg or returning to the lobby clears the
pending announcement. The same presentation applies to decisive Cork throws.

Click a player card for that player's throw history or History for everyone.
History includes turn results, busts, checkouts, timeouts and departures, and
retains the latest 500 turns per match (500 individual throws in solo Practice).
Multi-player Practice records three-dart turns. Cork records each one-dart
opportunity and its distance. History spans Legs, retains departed player names,
and records effective Bust totals and Cut-Throat recipients. Viewing history or
the lobby does not pause a running timer; a genuinely new match starts fresh history.

### Debug / practice view

- Press **`D`** (or the Debug button) to see *why* a dart went where it did: your
  recorded gesture and its smoothed path, the final release window and release
  vector, and the flight from the **top** (left/right) and the **side** (drop),
  with the impact point and the derived numbers (duration, release speed, tempo,
  launch velocity). It turns "the game says I missed" into "I missed right because
  my release pulled right."

### Controls

- **Throw**: hold + flick + release on the board or mode panel.
- **`D`** debug view in Practice · **`R`** return a local match to the lobby ·
  **`M`** mute. Local games with Timer Off support **`P`** / `Esc` pause;
  online or timed matches keep their shared/wall-clock turn timer running.

### Tuning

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

---

<a id="sleigh-express"></a>

## Night Market Dash

A three-lane endless run through a night market, with the stall owner behind you.

- **Moves:** swipe (or arrow keys / WASD) sideways to change lanes, up to jump, down to slide. One swipe is one move.
- **Crashing:** running straight into something ends the run. Clipping it from the side is a stumble: the owner catches
  up, and a second stumble while he is close ends the run.
- **Canopies and trucks:** ramps lead up to a second level with its own snacks.
- **Score:** metres and snacks, times a multiplier that late dodges and snack streaks raise and a stumble resets.
  Vouchers from goals and gold snacks are added at the end. Bubble tea gives a dash.
- **Goals and skills:** each district sets a goal. Between districts you choose a skill and may carry two.

The plain address is the only one that keeps a best score ([details](night-market/README.md)).

## Sleigh Express

A first-person **3D night flight**. Santa's sleigh flies on by itself through five
districts (countryside, forest village, town, city, downtown at dawn); you **dodge
everything in the sky**, **deliver each district's presents down its chimneys** on
time, and beat the boss at the end of each district. Survive to dawn.

Each night opens with a look at Santa's sleigh and reindeer before the view swings
into his seat; the sleigh sets off only then (it cannot be steered before), and a
click, tap or Space skips the look.

**Tutorial**: the first time each thing comes up (steering and the diamond, red
corners, a chimney's ring, the presents bar, a heart, a boss, a knock), the night
stops on it while an arrow and a few words explain it; a click, tap or Space goes on
and throws nothing. Each is shown once; tick **Tutorial** on the start or results
screen to see them all again (untick it to skip them).

### Controls

- **Mouse**: the sleigh flies **toward the pointer**, faster the further from the
  middle; keep it in the middle to hold course. **Click** to throw a present. While
  flying the mouse counts **anywhere on the page** (past the stage's edge is full
  turn), and a click anywhere but on a button throws.
- What can hit you is the **middle of the view**, marked with a small **coral
  diamond**; the reindeer below it is only scenery. The diamond turns red while
  something is about to hit, bursts when something does and glints when something
  just misses.
- You never aim at a ring: a click or tap **anywhere** throws. Each night's rings say
  so underneath until you have thrown three presents well.
- **Touch**: **drag anywhere** to steer (relative, so your finger never hides the
  view); a **quick tap** throws, and a **second finger** throws at once while the
  first steers. Phones play **full screen**, with a pause button in the corner.
- **Keyboard**: `WASD` or arrows to steer; `Space`, `Enter` or `X` to throw.
- The small frame in the **lower right** shows where you are in the flying box, and
  a frosty glow marks an edge you are close to.

### Presents & rings

- Aiming is **automatic**: now and then a **ring closes in** on a chimney ahead (or,
  during a boss, on its glowing weak point). Throw while it is **green** to
  deliver, on **gold** for a perfect, or in the instant it turns into a **colour
  wheel** for a bullseye. Each delivery fills the district's **presents bar** (top
  right): green 1, gold 1.5, rainbow 2 toward its total (20 a district on the first
  night, 25 on the second, 30 on the third). On a boss, gold counts half again and
  rainbow double.
- Throwing **too early** (or just too late) is a miss and the next present takes
  longer; a hit reloads quickly. A throw with no ring costs nothing, but holding the
  button down misses nearly every ring.
- A **grey ring** means a building, tower, spire, mast or giant pine (or the
  dragon's burning beam) is in the way, and a present thrown then is stopped.
- Smoking chimneys get no ring. Their smoke does no harm, but flying through it
  **clouds your view** for a moment.

### Health

- A **health bar** of 100. Anything you hit costs health by what it is — small things
  (a tossed snowball, a sparrow) about 20, birds and icicles in the
  middle, big things (balloons, soldiers, towers, aircraft) up to about 40 — so a
  typical knock takes a little under a third. Later bosses hit no harder; they
  are only harder to dodge.
- A knock gives a moment of safety. At zero the night is over.
- Health comes back only from **hearts**: one after each district's presents are all
  delivered and after each boss but the last. Once the view is back from Santa it rushes
  in from far ahead and flies along in front of you, big, with a ring of its own: throw at it like a present, and it heals by the ring (green 20,
  gold 30, rainbow 45). The heart waits for you as long as you like, with the sky calm,
  but you get **one throw**: too early or too late and it flies off without healing, and
  you fly on all the same. Each night's **first** heart forgives a miss: its ring just
  starts again. You fly on (to the boss, or after a boss to the next district) once the
  heart is taken or gone.
- Anything about to hit you gets **red corners**; things flying head-on are flagged
  early with a warning triangle.

### The districts

- Birds and flocks, geese in long lines, starling clouds, balloons and later planes,
  jets and blimps fill the sky; some come straight at where you are, so flying on
  without dodging never lasts. Nowhere is safe for long: not high, not low, not at
  the edges.
- From the forest on, **people on roofs, at windows and up pines, spires, towers and
  masts** toss a few small snowballs **straight up**; they hang in the air where they
  were thrown for a few seconds, paying no mind to you.
- A district lasts until its **presents bar is full**: the truer your throws, the
  sooner you are through (about 45 seconds to a minute); without deliveries it never ends.
  Once it is full the camera swings out to Santa, as after a boss: nothing can hurt you
  meanwhile, and whatever was still flying ahead is gone when the view comes back.

### Bosses

Each boss stays until beaten; shoot its lit weak point the same way as a chimney.
Beaten, it takes everything it threw down with it, and the stretch ahead is
cleared while the camera looks back at Santa.

- **Giant Snowman**: heaves snowballs of all sizes, always leaving a spot to dodge to.
- **Nutcracker Regiment**: rows of soldiers shoulder to shoulder, each with two
  openings to fly through.
- **Wind-up Teddy**: aimed blocks (red-and-white toy blocks with a gold star on each
  face), scattered blocks, block towers, and two rails of blocks right across the sky
  (now and then the rails right behind the towers).
- **The Black Sleigh**: races over the city throwing coal and crows, fires streams of
  presents at you, and now and then charges back at you after a warning.
- **Mech Snowman** (after downtown): a snowman built like a model kit, its white balls
  faceted with light showing through the seams, hovering on a jet and firing from cannon
  arms. It takes turns between a **grid barrage**, machined snowballs on every other point of a
  checkerboard across the sky, of a new size and place each time, then on the points the
  first wave left empty (step across to a neighbouring gap as each wave comes), and a **sweep**: a line of them, a column from top to
  bottom sliding sideways as it comes (be away from where it will end up); hurt, it fires
  three waves, and a second column follows the first just after, from the other side.
- **Ice Dragon** (two bars of health): on the first, ice twisters set down where you
  are, fast warned lunges that swerve after you until close, thin icicles, and long
  blades of ice flying around where you were (not always right through it) —
  never while twisters are on their way. A blade's cut lingers for a moment as a bright
  line where it passed; crossing it then still hurts. On the second, a stream of icicles,
  wisps that home in, blades now and then, and a tracking ice beam with fixed lilac
  shafts. When its first bar runs out it rears up, wings spread, and roars, and its eyes
  burn red from then on (nothing about it means you were hit). Its icicles are big
  faceted spikes of glowing ice. It is the night's hardest fight,
  the night's great boss: you are taken through a whiteout to its own arena, a
  **frozen lake** at dawn.

Bosses you fight away from their district still fly over its look: a fight after
downtown is over a wide empty plaza with downtown's blocks along both sides. The
**Black Sleigh** fights over the city itself.

### Achievements

There is no score. **Achievements** (shown beside the presents and the district, and
listed under How to play) are earned for defeating the **Ice Dragon**, the **Frost
Phoenix**, the **Ice Queen** and **Mad Santa No. 2**, and for **completing** each
night: from its start to dawn in a single run, without starting from a later point.
The results say where the night ended and anything done for the first time: a boss
beaten, a new starting point, an achievement, a night opened. They sync across devices
when you are signed in, and **My records** lists the achievements earned.

### Starting later

Any district or boss you have reached becomes a starting point: the start, results and
pause screens let you step through them in the order you meet them (‹ / ›, or ← / →
on a keyboard) and start there with full health; a boss start goes straight into its
fight. The first few seconds of a district started this way have no pines or towers in
the way. From the pause screen the choice applies when you restart.

### Later nights

*Still being built: all four nights are shown, but for now only administrators and VIPs
can fly the later ones (to everyone else they are locked and marked as under
construction), and some bosses are stand-ins marked "in the works".*

All four nights are shown beside the starting point; a locked one is dimmed with a lock,
and picking it says what opens it. Beating a night's great boss opens the next night
(while paused, the choice applies when you restart); completing the first three opens
the **final night**. Each night keeps its own starting points.

- **Night two**, under the **aurora**: the five districts again, thicker with flying
  things, each with its own boss — a bird squad (over the countryside), the Yule Cat
  (over the forest village), the gingerbread man, a mech soldier squad and a mech bird
  squad — and last the **Frost Phoenix** in an ice crystal canyon. Its bosses mostly
  take longer to beat.
- **Night three**, in a **blizzard** (driven snow, closer fog): thicker still, with a
  treant, Krampus, the raging Yule Cat (over the town), a mech teddy and a mech sleigh
  (over downtown), and last the **Ice Queen** in her ice palace.
- **The final night** has no districts: at the North Pole, **Santa No. 2**, then the
  dragon, phoenix and ice queen he calls up, made stronger, and last **Mad Santa No. 2**,
  with a heart between fights.

No birds or aircraft come during a boss fight, even one over a district's houses.

Over the countryside the **bird squad** comes first: its leader, a great Christmas robin
crowned with holly, escorted by ordinary birds (two sparrows, two geese and an owl); its
weak points are the robin's crown and breast and the two sparrows. It sends
**murmurations**, a run of small
clouds of starlings one after another from either side, each drifting across the sky as
it comes, in quick succession from alternate sides (watch where each is heading and get
out of its way); **V formations**, one after another in quick succession, pointing at
spots anywhere in the sky rather than at you, so nowhere is safer than anywhere else, arms
spreading back, the birds keeping their places loosely as real birds do (move past a
point, not across an arm); and,
most often, **mobs**: birds that set off one after another and chase you, steering
after you until close, then flying straight (keep moving and change direction). Its
clouds and Vs fly in from far off, so you can see them coming.

Over the forest village the playful **Yule Cat**, in a little Santa hat, hops from roof
to roof with small, easy jumps, knocking little pines over as it lands; landing beside
one of the village's **giant pines**, it shoves it over to fall across your way (go
above it or past its tip). Its weak points are its brow, the bell on its collar and its
front paws. Mostly it plays with yarn: smallish **yarn balls** that bounce high,
straight up and down, trailing their yarn (be out of their column, or under them when
they're high), and **webs of yarn**, four to six strands pulled right across the sky at
different slants, woven every which way and reaching past the edges of the sky, every
spot as likely to be crossed as any other (slip through a gap between them). Now and then it **swipes
its claws**: a single scratch at a slant, then more at other slants (once it is hurt,
sometimes two scratches side by side). It never pounces.

Then, over the snow outside the town, a little winged **gingerbread man** in a Santa hat
hops about, his sweets each coming on their own, so they keep crossing one another:
small swarms of little gingerbread men, let go a few at a time over a few seconds,
fluttering as they come; **syrup** from the bottle in his right hand and **cream**
from the piping bag in his left, each squeezed out on its own in a smooth ribbon that
sweeps across the sky from one end to the other along a wavy line through near you, too
tight to slip through (get off its line, or cross where it has already passed; hurt, a
second ribbon crosses the first); and small **candy canes**, one after another at
uneven moments and often, each flying in to spin like a propeller about a spot anywhere
in the sky, every spot as likely as any other, either
way (watch which way each cane will lie and keep off its line — the curled crook hits
too).

On the third night, outside the forest village, the horned **Krampus** stomps from side
to side, hung with chains and cowbells; his weak points are his face and his three
cowbells. He lets his **chains** swing down from above the sky like pendulums (watch the
swing and be on the other side when it comes; hurt, two at once swinging opposite ways),
hurls his **cowbells** one after another at where you are or a little ahead of where
you're going (keep moving, and change direction), and **lashes his birch switch**: a fan
of long rods from a corner of the sky (slip between two where they spread widest).

Over the town comes the **raging Yule Cat**. Now and then it **pounces**: it crouches
while yellow corners close in on where you are, then lunges in, reaches a long paw right
out to that spot and swipes (be elsewhere), and backs off home. It bats **yarn balls**
too, shoves over giant pines it lands beside, **swipes its claws** (three scratches near
you at a slant, then more at other slants) and **strikes the town's spires at you**: it
swats a spire, which snaps off near its foot and comes at you in a column of stone
blocks about where you are (move to one side). Hurt, it sends more yarn and swipes once
more.

The **mech soldier squad** is the nutcracker captain and two of his men, rebuilt and
flying toy biplanes; its weak points are the captain's face, his popgun's red sight and
his men's chests. Its soldiers come on from far ahead, anywhere across: big nutcrackers
as tall as the whole sky you fly in, each riding a tracked carrier on a chrome piston
(fly round them). Red **gunners** and blue **musicians** come on slower than you fly,
their carriers driving the same way as you, and attack as they pass the squad, after a
clear warning, so you see each attack from well out; what they send hangs where it was
let go, coming at you no faster than the ground. Most are gunners: a hatch in the chest
opens on a barrel, which fires a row of three walnuts at a spot near you, sometimes right
at you (move clear of the row), then draws back in. Musicians drop their jaw and put out
a trumpet, blowing two or three **rings of sound** at once, one inside another (the
outer half as wide again as the inner), centred where the trumpet is and widening as they
come (be inside, outside or between them as they arrive). Green **chargers** ride at you
all the way from far off, faster than the ground, steering after you across the sky until
close (dodge late). Now and then the squad calls a **wall**: no more soldiers come; every
soldier still ahead flies back on jets to line up in a row right across the sky in front
of the squad, leaving one gap (more fly in from far off to fill the row, any extra fly
off to the side), then the whole row charges at you very fast (watch where the gap forms
and be there). In between, the three on the planes take turns raising their popguns to
fire **golden walnuts** in a short row through where you are (move off the row). Hurt,
the musicians blow three rings and the wall's gap is narrower.

The **mech bird squad** is the bird squad cast in gleaming metal — glowing cyan eyes and
cores, rockets on the geese's backs — with the same weak points. Its **lanes** of tin
birds come in from far off and fill the sky in three rows, each with two openings
sliding across (be in an
opening at your height when it arrives, or move to another one); like the bird squad it
sends **murmurations** — rigid lattices of metal birds — and **V formations**; and the geese fire
**bird-rockets**, each going off with a flash of flame at its goose, that steer after
you, aiming a little ahead and a little off, before flying straight in the last moment
(move off your line just before they arrive). One or two follow each wave of lanes once
it has gone by. Hurt, two waves of lanes come with narrower, quicker openings, and the
salvos grow.

Last on night two comes the **Frost Phoenix**, with two bars of health, in the **ice
crystal canyon** between towering cliffs of ice columns and frozen waterfalls.
Nothing it throws is aimed at you — each move covers the whole sky and leaves a way
through that you have to read: **frost-fire pinwheels**, spokes of cold flame out from
around it that turn as they come layer after layer (keep in a gap between two spokes and
turn with it); **crystal curtains**, walls of falling ice right across the sky with one
opening between two glowing posts that sweeps across from wall to wall along a gentle
curve, wide at the way in, then narrower, then slowly a little wider again (follow it);
and sweeps of big ice feathers in long lines right across the sky. Glowing icicles,
barbed shards of frost-fire, drift in from every side throughout, each trailing a streak
of light. When its first bar runs out it is reborn in a blaze of light, grander than
before (crowned, more plumes), its pinwheels with more spokes and its icicles thicker,
and it calls down **frost comets**: it rears back, glowing brighter, then crystals
trailing violet light strike spots all over the sky (watch them come and keep clear). Watch the
sky over the countryside on the first night.

### Tuning

Stages, hazards, health and the presents bar live at the top of `js/games/sleigh/world.js`;
each boss's attacks in `js/games/sleigh/bosses.js`. See
[sleigh/README.md](sleigh/README.md) for how they fit together and the balance checks.

---

# Puzzle Games

A central reference for the eight puzzles in this collection. Each game
page already shows a short *How to play* footer; this document is the
long form — the complete rule set and the controls that map to them.

This is intentionally rule-focused. Implementation notes (generators,
algorithms, file layout) live elsewhere.

## Shared conventions

All eight games share the same chrome and the same control vocabulary,
so the rule sections below only mention game-specific deviations.

- **Difficulty** (Easy / Medium / Hard): controls how heavily the
  generator constrains the puzzle. The rules themselves never change.
- **Board size**: ranges and increments differ per game (see each
  section). Changing size always starts a fresh puzzle.
- **New Game**: regenerates a puzzle at the current difficulty and
  size, clearing the timer.
- **Reset**: clears everything the player has placed / drawn, but
  keeps the same puzzle.
- **Undo** (all games): steps back through your recent moves — up to
  ~20, and a Reset counts as one step. `Ctrl`/`⌘`+`Z` also works.
  Cleared on New Game.
- **Reveal**: toggles a faint overlay of the intended solution.
  In the cell-toggle games (Queens, Tango, Sudoku) it shows a small
  hint glyph in the corner of each editable cell; in Zip it draws the
  canonical path under the player's line; in Patches it outlines the
  solution rectangles; in Nonogram it overlays the solved filled cells;
  in Guards it overlays the solution guards; in Hashi it draws the
  solution bridges.
- **Timer**: starts on New Game / size / difficulty change; stops on
  win.
- **Violation feedback** (Queens, Tango, Sudoku, Guards, Hashi): rule breaks
  are shown as red marks on the offending cells, held back briefly so
  rapidly cycling a cell doesn't strobe red. Queens/Tango/Sudoku keep
  unrelated conflicts visible and debounce only the ones your last move
  touched; Guards clears a conflict the instant you resolve it and
  reveals newly-created ones once you pause.
- **Win**: every game shows a "You Win!" badge in the status row and
  tints the placed symbols / path gold.

---

## Queens

**Goal.** Place exactly N queens on an N×N board so that every row,
every column, every coloured region, and every 8-cell neighbourhood
contains exactly one queen.

### Board

- N×N grid, with N from **5×5** to **12×12**.
- The board is partitioned into **N coloured regions** — irregular
  connected shapes that tile the whole board. Region colours are
  just labels; they have no other meaning.

### Rules

1. Each **row** contains exactly one queen.
2. Each **column** contains exactly one queen.
3. Each **coloured region** contains exactly one queen.
4. No two queens are **8-neighbours** (orthogonally OR diagonally
   adjacent). This is stricter than standard N-Queens, where queens
   attack along full diagonals — here only the immediately adjacent
   8 cells are forbidden, but queens on the same row/column still
   conflict (rules 1–2 cover that).

### Controls

- **Click a cell** to cycle through `empty → × → ♛ → empty`.
  - `×` is a personal "I think no queen goes here" marker. It is
    *not* a rule; the solver ignores it.
  - `♛` is an actual placement.
- **Drag** to bulk-toggle × marks:
  - Starting on an empty cell paints × onto every empty cell the
    pointer passes over (`♛` cells are left alone).
  - Starting on a × cell clears the × from every × the pointer
    passes over — including the starting cell. Releasing without
    ever leaving the starting cell falls back to a normal cycle,
    so a still tap on × still goes to `♛`.
- **Reveal (?)** draws a small grey queen in the top-left of every
  empty cell, showing the intended solution.

### Win

All N queens placed and no rule violated. There are no required
empty cells — finishing the board automatically satisfies all four
rules.

---

## Tango

**Goal.** Fill every cell of an N×N board with a sun (☀) or a moon
(☾) so that the row/column counts, the run-length, and the wall
constraints all hold.

### Board

- N×N grid, with N from **6×6**, **8×8**, **10×10** (N must be even
  so the half/half count works out).
- Some cells are **pre-filled** (slightly darker background) and
  cannot be changed.
- Some cell **boundaries** carry a wall glyph:
  - `=`  the two adjacent cells must contain the **same** symbol.
  - `×`  the two adjacent cells must contain **different** symbols.

### Rules

1. Each row contains exactly **N/2 suns and N/2 moons**.
2. Each column contains exactly **N/2 suns and N/2 moons**.
3. **No three identical symbols in a row** — neither three suns
   nor three moons may appear consecutively in any row or column.
4. Every `=` wall: the two cells it sits between must agree.
5. Every `×` wall: the two cells it sits between must differ.
6. Pre-filled cells cannot be modified.

### Controls

- **Click a cell** to cycle through `empty → ☀ → ☾ → empty`.
- **Reveal (?)** shows a small sun/moon hint in the top-left of
  every player-editable cell.

### Win

Every cell is filled and rules 1–5 all hold (rule 6 is enforced by
the input itself).

---

## Sudoku

**Goal.** Fill every cell of an N×N board with a digit from 1..N so
that each row, column, and box contains each digit exactly once.

### Board

- N×N grid, with N from **6×6**, **9×9**, or **12×12**.
- Boxes:
  - 6×6 → 2×3 boxes (2 rows × 3 cols of cells per box, giving
    3 boxes per row, 2 per column → six 2×3 boxes total).
  - 9×9 → 3×3 boxes (the classic Sudoku layout).
  - 12×12 → 3×4 boxes (3 rows × 4 cols per box). Digits run 1..12;
    10, 11, 12 are drawn hex-style as **A**, **B**, **C**.
- Some cells are **pre-filled** (locked, dark digits); the rest are
  empty.

### Rules

1. Each **row** contains every digit in 1..N exactly once.
2. Each **column** contains every digit in 1..N exactly once.
3. Each **box** contains every digit in 1..N exactly once.
4. Pre-filled digits cannot be modified.

### Controls

- **Select a cell** by clicking it. Same-row, same-column and
  same-box cells get a soft tint to help you spot conflicts; cells
  with the same digit as the selected one are tinted slightly more.
- **Arrow keys** move the selection.
- **Type a digit** (`1`–`9`, plus `A`–`C` for 10–12 on a 12×12) on
  the keyboard, or click a digit on the on-screen keypad, to fill
  the selected cell.
- **Backspace**, **Delete**, **0**, or **Erase** on the keypad
  clears a player-placed digit. Pre-filled digits are protected.
- **Notes mode** (`N` key, or the **Notes** button on the keypad):
  digits you enter go in as small **pencil marks** in a sub-grid
  arranged in the same shape as a box. Toggle the digit again to
  remove it from the notes. Entering a real digit while a cell has
  notes wipes the notes for that cell.
- **Reveal (?)** shows a small green digit in the top-left of every
  player-editable cell — the intended solution.

### Win

Every cell is filled and rules 1–3 all hold (rule 4 is enforced by
the input).

---

## Zip

**Goal.** Draw a single continuous path that visits every open cell
exactly once, passing through the numbered checkpoints **in
numerical order**.

### Board

- N×N grid, with N from **5×5** to **12×12**.
- **Holes** (grey cells): unreachable. The path may never enter
  them. (The current generator produces hole-free boards, so in
  practice every cell is open.)
- **Walls** (thick black segments on cell borders): the path may
  never cross one.
- **Checkpoints** (numbered circles): K cells are labelled
  `1, 2, …, K`. They sit on open cells.

### Rules

1. The path is a sequence of orthogonally-adjacent (4-neighbour)
   cells; diagonals are not allowed.
2. The path **covers every open cell exactly once** (i.e. a
   Hamiltonian path over the set of open cells).
3. The path **starts at the cell labelled 1**.
4. The path **ends at the highest-numbered checkpoint** (`K`).
5. The path visits the checkpoints in order: `1 → 2 → 3 → … → K`.
   Non-checkpoint cells may appear between checkpoints in any
   arrangement, as long as the numbered ones still appear in order.
6. The path may not pass through a hole or cross a wall.

### Controls

- **Press and drag** with the mouse (or finger) to draw.
  - From an empty state, the drag must start on cell `1`.
  - Otherwise, the drag must start on a cell that is already on
    the path. Doing so **truncates** the path back to that cell
    (anything drawn after it is dropped).
- While dragging the head, moving onto an adjacent open cell
  **extends** the path. Moving onto the cell immediately *before*
  the head **retracts** by one step. Moving onto any other cell on
  the existing path during a drag does nothing — that protects you
  from accidentally lopping off long sections.
- Releasing keeps the current state. To rewind further or to start
  over, release and press again on the cell you want to continue
  from.
- Trying to cross a wall, enter a hole, or reach a non-adjacent
  cell briefly flashes the offending cell red.
- **Reveal (?)** draws the canonical solution path as a faint green
  line under your own.
- **Hint (💡)** either spotlights the stretch of your path that has
  left the unique solution — dimming every other cell so you can see
  how far to retrace — or, if you're still on track, draws a green
  connector to the next step(s). Press again to dismiss.
- **Undo (↶ / Ctrl+Z)** steps back one drag gesture at a time (up to
  20). Reset is undoable too, until you win.

### Mistake feedback

You're allowed to visit a checkpoint with the wrong number, but the
path from that checkpoint onward is highlighted red (cell tint plus
red path stroke that picks up where the blue gradient left off).
The win check requires the order to be correct, so you'll need to
retract back past the offending checkpoint to clear the red.

The path **head** also turns red when you run *past* the final
checkpoint, or park on it before every cell is covered — both are
dead ends you must back out of.

### Win

The path covers every open cell, visits the checkpoints in order,
and ends at checkpoint `K`.

---

## Patches

**Goal.** Cover the whole N×N board with non-overlapping rectangles —
exactly one per clue — where each rectangle matches its clue's shape
(and size, if the clue gives one).

### Board

- N×N grid, with N from **5×5** to **12×12**.
- Most cells are blank. A few carry a **clue** glyph; each clue is the
  seed of exactly one rectangle. The glyph states the required shape:
  - **Square** — the rectangle must be a square (width = height).
  - **Wide** — wider than tall (width > height).
  - **Tall** — taller than wide (height > width).
  - **Any** (dashed composite glyph) — any rectangle shape.
- If the glyph also shows a **number**, the rectangle's **area** must
  equal it (e.g. `6` → 1×6, 2×3, 3×2 or 6×1, subject to the shape). No
  number means any size.
- Each clue (and its rectangle) has its own colour; blank cells are
  neutral until a rectangle is drawn over them.

### Rules

1. Every clue is covered by exactly **one** rectangle, and every
   rectangle contains exactly **one** clue (a one-to-one pairing).
2. Each rectangle satisfies its clue's **shape** (square / wide / tall
   / any).
3. If the clue carries a **number**, the rectangle's area equals it.
4. **No 1×1 rectangles** — every rectangle covers at least two cells.
5. Rectangles **never overlap**.
6. The rectangles **fill the whole board** — no cell left uncovered.

### Controls

- **Drag from a blank cell** to draw a rectangle. A grey preview grows
  toward the pointer (within one gesture it only ever grows). When it
  covers exactly one clue it tints to that clue's colour; the drag
  refuses to grow so that it would cover a **second** clue or **overlap
  an existing rectangle**.
- **Release**:
  - preview covering **no** clue → discarded (nothing placed);
  - preview covering **one** clue → placed.
  - Shortly after placing, a rectangle that already breaks its clue
    (too big for the stated size, or a shape it can no longer become)
    flashes **red** with a small bubble explaining why.
- **Drag from inside a placed rectangle** to resize it — grow-only;
  releasing replaces the old rectangle.
- **Click a placed rectangle** (a tap, no drag) to remove it.
- Each placed rectangle shows a small **size badge** (current W×H).
- **Hint**: highlights the next deduction (conflict-first, then the
  forced placement / cell). Press again to dismiss.
- **Reveal (?)**: shows the intended solution rectangles.

### Win

Every clue owns one valid rectangle and the rectangles tile the grid
with no gaps or overlaps.

---

## Nonogram

**Goal.** Fill cells on an N×N grid so that every row and column matches
its number clues, revealing a hidden picture.

### Board

- N×N grid, with N from **6×6** to **16×16**.
- Each **row** and **column** carries a clue: the ordered run-lengths of
  its filled cells. `3 1` means a run of 3 filled cells, then a gap of at
  least one empty cell, then a run of 1. A clue of `0` (shown faint) means
  the line has no filled cells.
- Every generated board is **line-solvable**, so it has a unique solution
  reachable by pure single-line logic — no guessing required.

### Rules

1. In each **row**, the filled cells form runs whose lengths match the
   row's clue, **in order**, each pair of runs separated by at least one
   empty cell.
2. The same holds for every **column**.
3. Exactly **one** arrangement satisfies all the clues.

### Controls

- **Four input modes** (icon buttons below the board): **Cycle**, **Fill**,
  **Mark** (`✗`), **Erase**. Keyboard: `1` cycle, `2`/`F` fill, `3`/`X`
  mark, `4`/`E` erase.
  - **Cycle** steps a cell `empty → fill → ✗ → empty`.
  - `✗` is a personal "this cell is empty" marker — it has no effect on the
    win check, it just helps you reason.
- **Tap** a cell to apply the active mode; **drag** to paint, with the first
  cell deciding whether you add or clear.
- **Hint (💡)**: if anything you've placed contradicts the solution, it
  rings those cells in red. Otherwise it spotlights the next row/column
  that single-line logic can advance, and shows per highlighted cell
  whether to **fill** (solid square) or **mark `✗`** (cross), with a
  banner summarising the counts. Press again to dismiss.
- **Reveal (?)**: overlays the solved picture.
- A row's or column's **clue lights up** (a soft purple band) the instant its
  filled runs match it exactly — a quick "this line's numbers are accounted
  for" cue. It clears again if you change the line so it no longer matches.
  (It reflects only the clue, not the hidden solution, so a coincidental match
  still lights up. Empty `0` lines are never marked.)
- **Undo (↶ / Ctrl+Z)**: steps back one brush action at a time (up to 20);
  Reset is undoable too, until you win.

### Difficulty

Every board is still solvable by pure logic, but the generator grades how
*hard the techniques* are, not just how deep the chain goes. Each single-line
deduction is classed by the simplest technique that finds it:

1. **Overlap** — cells forced by a run's length alone (the "obvious" fills a
   beginner sees at a glance).
2. **Squeeze** — cells forced only by using already-known cells to pin a run
   against an edge or a gap.
3. **Case analysis** — cells that need enumerating all of a line's
   arrangements (genuinely rare at these sizes).

Boards are scored on how much they lean on the harder techniques **and how
many back-and-forth row/column rounds the deduction takes**, then banded Easy /
Medium / Hard as the low / median / high scorers of a line-solvable pool — so
Easy boards are almost all overlap and fall in a wave or two, while Hard boards
mostly need squeezing and many rounds of cross-referencing. Hints follow the
same ladder, always offering the simplest next step first.

### Win

Every filled cell matches the solution — i.e. all row and column clues are
satisfied. `✗` marks are ignored by the win check.

---

## Guards

**Goal.** Post guards on the floor so that every floor cell is watched, no
two guards can see each other, and every numbered pillar has exactly as many
guards beside it as its number. (This is the Akari / "Light Up" puzzle,
reskinned — guards instead of bulbs, pillars instead of walls.)

### Board

- N×N grid; the size slider steps through a fixed set — **6, 8, 10, 12, 16,
  20, 25**.
- **Floor** cells are white and playable; **pillars** are the dark blocks.
- Some pillars carry a **number 0–4**: how many guards must stand on the (up
  to four) floor cells directly above, below, left and right of it.

### Rules

1. A guard **watches** its whole row and column outward in all four
   directions, until the line of sight meets a pillar or the board edge.
2. **Every floor cell must be watched** by at least one guard.
3. **No two guards may see each other** — a guard may not stand on a cell
   another guard already watches.
4. Each **numbered pillar** has exactly that many guards on its orthogonally
   adjacent floor cells. Unnumbered pillars constrain nothing.

Every board has a unique solution. Easy and Medium are solvable by pure
step-by-step logic; Hard also needs exactly one "assume a cell → hit a
contradiction → rule it out" step. Easy reveals the most clues, Hard the fewest.

### Controls

- **Four input modes** (icon buttons below the board): **Cycle**, **Guard**,
  **Mark** (`✗`), **Erase**. Keyboard: `1` cycle, `2`/`B` guard, `3`/`X`
  mark, `4`/`E` erase.
  - **Cycle** steps a cell `empty → guard → ✗ → empty`.
  - `✗` is a personal "no guard here" marker; it has no effect on the win
    check.
- **Tap** a cell to apply the active mode; **drag** to paint, with the first
  cell deciding what the drag lays down.
- **Hint (💡)**: if the board currently breaks a rule it flags that first;
  otherwise it surfaces the next forced guard / `✗`. On Hard, when nothing is
  directly forced, it walks through an "assume → contradiction" step: the
  assumed guard, the numbered cells it forces, and the pillar / dark cell where
  a rule breaks. Press again to dismiss.
- **Reveal (?)**: overlays the solution guards.
- **Undo (↶ / Ctrl+Z)**: steps back one action at a time (up to 20); Reset
  is undoable too, until you win.

### Win

Every floor cell is watched, no two guards see each other, and every numbered
pillar is exact.

---

## Hashi

**Goal.** Connect all the numbered **islands** with **bridges** so that each
island has exactly its number of bridges and every island ends up joined into
one connected network. (Also known as Hashiwokakero or Bridges.)

### Board

- N×N grid; the size slider steps through a fixed set — **7, 9, 11, 13, 15, 17,
  21 or 25** (default 11).
- **Islands** are the numbered circles; everything else is open water a bridge
  may span.

### Rules

1. A **bridge** runs horizontally or vertically between two islands that face
   each other along a row/column with a clear gap (no island in between).
2. A pair of islands may be joined by **0, 1 or 2 bridges**.
3. Bridges are straight and may **never cross** each other (a horizontal and a
   vertical bridge can't share a cell).
4. Each island's **total number of bridges equals its number**.
5. All islands must form a **single connected network** — you can travel from
   any island to any other over the bridges.

Every board has a unique solution. **Easy** solves by pure step-by-step logic.
**Medium** may also need a short "assume a connection → hit a contradiction → rule
it out" step. **Hard** needs a longer one — the contradiction only shows after
several more forced steps. It is always a single assumption at a time, never a
guess inside a guess.

### Controls

- Two input modes, chosen with the **Build / Mark** toggle below the board.
- **Build** — lay bridges: **drag** from one island toward an adjacent one, or
  **click the gap** between two islands. **Left** cycles the connection up
  (`0 → 1 → 2 → 0`), **right** cycles down. A faint preview (and, with a mouse, a
  hover preview) shows what the next click lays. A corridor an existing bridge
  would cross is inert — it can't be clicked or dragged onto.
- **Mark** — a personal memo (undoable, never changes the puzzle): click a
  corridor to lock its count as confirmed (it greys out; a confirmed-empty
  corridor shows a dotted ghost), or click a **full** island to mark it complete,
  which greys all of its connections at once. Editing a connection clears the
  completion flag on its islands.
- **Left (Σ)** toggle (on by default): each island shows how many bridges it
  still needs — a faint italic count, a faint `0` once met, or `−N` in red if it
  has too many — instead of its printed number.
- **Hint (💡)**: flags a broken rule first (a crossing, or an island with too
  many bridges); otherwise it names the simplest next move in plain technique
  terms (a single-direction island, a saturated island, "one short of full", …)
  and ghosts the bridge(s) to lay. When only harder reasoning applies, it walks
  through an "assume → contradiction" chain with numbered steps.
- **Reveal (?)**: overlays the solution bridges.
- **Undo (↶ / Ctrl+Z)**: steps back one action at a time (up to 20); Reset is
  undoable too, until you win.

### Win

Every island's number is satisfied, no bridges cross, and all islands are
connected.

---

## Unshackle

Remove every coloured piece. Each piece slides in one fixed direction, toward
its white end cap, and cannot pass through any remaining piece. There is no
countdown or penalty for trying a blocked piece.

- Drag the puzzle to rotate the view; pinch or use the wheel to zoom.
- Tap a piece or its numbered button to attempt a pull. A blocked piece nudges
  back, turns red, and highlights its blockers in amber.
- Hint highlights one piece with a clear exit path. Undo restores the last
  removed piece, including after a win. Reset restores the current puzzle.
- Difficulty and piece count (6, 12, 18, 24 or 30 in Classic; 12, 24, 36 or 48 in
  Triple match) are staged: choose them, then press New Game to generate a fresh
  puzzle. After solving, Next puzzle generates
  another at the selected settings. Reset keeps the same puzzle.
- Both horizontal and vertical rotation support unlimited full turns.
  Rotations follow the current screen axes, including after tilting or flipping.
- Share copies a link containing the running puzzle's size, difficulty and seed,
  so a friend can play the same puzzle. Staged changes do not change that link.
- Keyboard: arrows rotate while the board is focused, Home restores the view,
  +/− zoom, 1–9 attempt a piece, Ctrl/Cmd+Z undoes. The numbered buttons cover
  all pieces, including those above 9. Undo keeps up to 64 actions.

Puzzles are generated by assembling pieces in reverse removal order and validating
their actual geometric blockers. Easy uses shallow dependency chains; Medium and
Hard require deeper dependencies and fewer initial exits. All piece orientations
stay fixed; only the camera rotates. Clear every piece to finish a puzzle.

---

## Sumbreak

**Goal.** Merge touching tiles until a single tile remains.

The name and rules follow LinkedIn's Sumbreak, in both languages. This version has
LinkedIn's ×2, ×4, +2 and +3 wildcards and adds +1, +4 and +5; it has no minus tiles.

### Board

- The difficulty picks the grid: **Easy** is 3×3 or 3×4; **Medium** is 4×4; **Hard**
  is 4×4 or 4×5, about half each. Rectangular boards are always wider than tall (3 rows
  of 4, 4 rows of 5), on phones and computers alike. Apart from a few empty
  cells on some Medium and Hard puzzles
  (below), every cell starts with a number tile or a **wildcard tile**: a violet
  **multiplier** (×2 or ×4) or an orange **adder** (+1 to +5). Without an
  adder every number is a power of two (1, 2, 4, …) and the smallest is 1: halving
  every number would give the same puzzle, so those boards never start higher. With
  an adder, numbers such as 3, 5, 7, 13 or 37 appear, and the last tile is an odd
  number times a power of two (80, 112, 128, 320, 448, 640, 896, …), the odd number
  1, 3, 5 or 7 except on some Hard puzzles. An adder only ever meets a number at most
  fifteen times what it adds, so +3 makes at most 48 and +5 at most 80 (on some Hard
  puzzles, 25 times).
  The last tile never has more than four digits. The numbers and adders never all
  share a factor: 3, 6, 12 with +3 would play just like 1, 2, 4 with +1.
- About two in five Easy puzzles, five in six Medium puzzles and nearly every Hard
  puzzle have wildcard tiles. Adders appear in about one Easy puzzle in six, two
  thirds of Medium puzzles and over half of Hard puzzles, each of +1 to +5 about
  as often; the rest of the wildcards are multipliers, ×2 about twice as often as ×4.
  3×3 boards have at most one wildcard, 3×4 boards rarely two, and Medium
  boards up to three; about a third of Medium puzzles have two, and about one in nine
  the same adder twice (two +2, say). Hard has no set limit: anything from none
  to eight wildcards, five or more in over half its puzzles. A Hard board with three
  or more wildcards mixes multipliers and adders about two times in five, and
  otherwise has multipliers alone or adders alone, like LinkedIn's daily boards.
- About a third of Medium puzzles and three quarters of Hard puzzles are built the way
  LinkedIn's read: each number is a running total caught at some size, wildcards step
  totals up (three adders on Medium, any wildcards on Hard), and 2–4 cells start
  empty, never a whole row or column. On Medium they are the hardest.
- Cells emptied by a merge stay empty for the rest of the puzzle. Nothing slides
  or falls into them.

### Rules

1. Pick a tile (the **source**) and an orthogonally adjacent tile with the **same
   number** (the **destination**). Diagonal tiles do not touch.
2. The source leaves its cell, which becomes permanently empty, and the destination
   **doubles**. Direction matters: the doubled tile stays where the destination was.
3. A **×2 tile** merges with any touching number, equal or not, and doubles it, in
   either direction: drag 8 onto ×2 and the 16 is left in the ×2's cell; drag ×2
   onto 8 and that 8 becomes 16 where it is. A **×4 tile** works the same way and
   quadruples the number. A **+1** to **+5 tile** works the same way but adds its
   number: drag 5 onto +3, or +3 onto 5, to make 8. Two wildcard tiles never merge with
   each other.
4. Every merge removes exactly one tile, and a wildcard counts as a tile: the
   puzzle is only solved once every wildcard has been used. Merging two numbers
   never changes the board total; a ×2 merge adds the number it doubles, a ×4
   merge adds three times the number, and a +3 merge adds 3.
5. If two or more tiles remain and nothing can merge (no equal numbers touch and no
   wildcard touches a number), the puzzle is at a **dead end**. A position can also be
   lost while merges are still possible; the hint says so and explains why when a
   rule shows it.

Every puzzle is built backwards from a single tile and verified by exact search,
so it always has a solution, and often several.

### Controls

- **Tap** a tile to select it: its valid destinations get a dashed outline and the
  other tiles dim. Tap a highlighted neighbour to merge, or the tile again to
  cancel. A tile with nothing to merge with cannot be selected and gives a short
  shake.
- **Drag** a tile onto a neighbour to merge. Dropping anywhere else cancels.
- **Keyboard**: arrows move the cursor, `Enter`/`Space` selects and merges, `Esc`
  cancels, `Ctrl`/`⌘`+`Z` undoes.
- **Undo** steps back one merge (up to 64), including out of a win. **Reset**
  returns to the opening position and can itself be undone.
- **Hint (💡)**: highlights one merge you can work out, draws it as an arrow and
  explains why it is right, sometimes pointing at a failing merge in red. It names
  the two highlighted tiles by where they sit ("the top 1"), and rings in red any
  other tile it mentions. Press again to hide it. When it draws several arrows, any of them works. When no simple
  deduction covers the position, the hint just shows a winning merge. On a lost
  position the hint says so, explains why, and tells you how many merges to undo.
- **Reveal**: toggles a full solution from the current position as numbered green
  markers. Green rings mark step 1, the merge to make now, and the later steps are lighter. If the position can no longer be solved, the status row says so instead.
- **Share** copies a link with the puzzle's difficulty and seed.
- The status row shows the timer, a warning when no merge is left, and **You Win!**
  when solved.

### Difficulty

Difficulty is measured, not labelled, with two model players. Neither makes a merge
whose result is visibly lost (no merge left, or a tile that can no longer find a
partner).

- **Trial and error:** this player tries the smallest tiles first (a wildcard merge
  counts as the number it changes) and undoes when stuck. We count the merges made and then
  undone.
- **First try:** this player makes the plainly forced merges (a tile with only one
  possible partner), guesses among the other merges and never undoes. We take the
  chance that it still wins.

| | Easy | Medium | Hard |
| --- | --- | --- | --- |
| Merges undone by trial and error | 3–40 | 80 or more | 80 or more |
| Chance to win on the first try | 25% or more | 20% or less | 5% or less |
| Steps no deduction explains | none | none | allowed |

Easy takes a little trial and error, and a first try usually wins about half the time.
Medium and Hard both defeat a smallest-first habit, and the forced merges and a careful
guess are not enough either: on Medium about one first try in fourteen wins, on Hard
typically fewer than one in a hundred. The gaps between the ranges keep the tiers
clearly apart. Easy and Medium puzzles can always be solved by reasoning alone: each
step has a deduction the hint can explain, so they never rely on exhaustive search.
Hard drops that promise: nearly every Hard puzzle has steps (typically three) that no
simple deduction explains, where the hint just shows a merge that still wins.

Puzzles are generated on demand, so every seed gives a new puzzle. A Medium or Hard
puzzle can take a few seconds to find, so the next puzzle of the same difficulty is
prepared in the background while you play, and from the moment you pick a difficulty.
New Game then usually starts at once.

### Win

A single tile remains.
