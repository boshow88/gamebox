# Trash Toss: why it is the way it is

Reasons behind the current numbers, and what was tried and dropped. How the game works now is in
[README.md](README.md). Condensed on 2026-12-29 from five finished plans and reports, which git
keeps in full: `git show 9a5a198:docs/trash-toss/<file>`, with `UNIFIED-FLIGHT-PLAN.md`,
`IMPROVEMENT-PLAN.md`, `FEEL.md`, `PERFORMANCE.md` and `ROOM-FIXES.md` (in Chinese).

## Tried and dropped

| What | Why it went |
| --- | --- |
| Five physical numbers per object (weight, drag, wind, speed, radius) | With a new object every throw and new wind every round, the last throw taught nothing: "always guessing". Every object now flies the same arc and only the wind class differs (2026-12-14). Kept at tag `trash-toss-realistic-physics` |
| A random weight each round, ±15% | The same paper ball landed at 789 to 916 units with one aim. |
| Rain that adds drag | Everything fell short alike and far bins went out of reach. Rain is scenery |
| Grams on the object card | They contradict the wind class: a 6 g screw is heavy, a 110 g frisbee light |
| Launch strength scaled per map (0.72 to 1.72) | One point of power moved the landing 2.5 times as far on the construction site as in the office |
| Fields wide enough for every full-power throw (1000 to 1750) | Much empty space to drag through, and far bins that a brick cannot reach |
| A landing hint while charging (practice, Easy CPU) | Built and removed the same day, 2026-12-07 |
| Slow motion on a near miss | Changing the physics step could make the CPU and online replay disagree with the result. If wanted, slow only the picture. "So close!" and a sound do the job now |
| A camera that zooms out to the whole field at the start | Too small to read; it sweeps across instead |
| A 30 FPS setting | The game always aims for 60 |
| A choice of map forced at every visit | The scene is remembered since 2026-12-15; the mode always opens on the Easy CPU, because practice has no end and only CPU matches keep a best |
| Bests for online, two players and practice | Only CPU matches save one (2026-11-21) |
| The mother's laundry basket and apron | A domestic stereotype. The basket also blocked a fifth of the throws |
| Caching each bin's contents while drawing | 3.9 µs a frame with 40 pieces: not worth the ways it could go stale |
| Comparing squares instead of `Math.hypot` in collisions | Changes the last bit of the result, and replay needs identical physics |
| Checking results on a server | No leaderboard or rewards, so nothing to win by cheating. Look again before adding either |

## Wind

- Outdoor `windScale` was 1 (arena .7). In a strong headwind light objects could not reach far bins
  and needed 20 to 35 more power: not a correction but another throw. At about a third of that, a
  light object needs up to 23 more or less in the strongest wind, a normal one 10, a heavy one 3.
- High lobs drift most; at 25–30° wind hardly matters. "Throw lower when it blows" is meant to be
  found.
- The hurricane was 2000. It blew heavy objects away too, and in the office, living room and park
  only four or five objects in ten had a bin left. At 800 it is ten in ten (living room eight).
- Classes follow the area an object shows to the wind against its weight, as a player would guess by
  looking. `wind-shift-check.js` measures them.

## Bins and points

- Shared speed was 1.1. The rear bins then took 85 to 99 power, and the 70-point one was out of reach
  against the wind. At 1.2 the scoring windows stayed within 10% of what they were.
- Points come from `balance-check.js`, not from how hard a bin looks: before 2026-12-07 a 40-point
  arena bin was harder than the 50-point one, and five pairs were the wrong way round.
- Every bin must give at least two objects a window of 3 power (about 40 ms) in calm air. Asking for
  one object was too lax: the 70-point bin passed with 1.25 to 2.25 while `deep-high` stood in the way
  of its arc. That is why `deep-high` is narrow and to the left, and `deep-mid` is raised.
- The arena keeps its twelve bins on purpose. Change points and shapes, not the number.
- The cheapest bin is 10 because a hit (−5) and then a 5-point bin looked like a miss.
- Power is read at the moment of release. Read per frame it moved in steps of 1.28, wider than the
  0.5 window the hardest bin had: a lottery.
- Until 2026-12-31 the first thrower alternated by round, because the second always sees the first one's
  throw in the same wind. Players only saw someone throw twice in a row and lost track of the turn, so
  the same player now starts every round, in every mode.
- The page of 2026-12-31 was tried as a game filling the whole window; it looked unlike every other game
  here and was dropped for the site's usual page with the picture fitted to the window. An arrow and a
  ring were tried beside the dots for aiming; the dots cover the least. The angle followed the mouse
  during the charge at first: in the office two degrees of shaking lose half of the good throws.

## People in the way

Share of throws that would score but hit something, from 1500 sampled per map, December 2026:

- Living room: throws that got in cleanly rose from 52% to 68% by keeping the parrot (x from 330) and
  the mother (420 to 880) off the thrower's side and taking the basket away. She turns at 880, past
  the 25-point bin, so that she does not linger in front of it.
- Office: the files are 48 high (were 66) and held forward, so the boss's face shows; 15% blocked
  instead of 22%.
- Park: the umbrella is 90 wide (was 118) and still blocks 23%, because the walker crosses every arc.
- Construction: the planks are 70 wide (were 94); 15% instead of 19%.
- The baby crawls at 55% of its first speed.

## The CPU

- A basket that touches someone scores lower in its search. Without that the Hard CPU hit someone in
  half its living-room throws.
- Hard aims worse on purpose in the arena and on the construction site (`hardSpread`). In the arena
  that took it from 47 to 36 points a throw, against 32 for Normal.

## Drawing and speed

- Reusing objects in the physics step halved the time of 600 throws (512 to 258 ms) with results
  identical to the bit. Any speed-up has to keep them identical.
- A steady 60 FPS can still stutter when a physics step repeats and the next jumps two. That is why
  positions are drawn between steps, and why a frame may come a quarter interval early: with half a
  millisecond allowed, a jittery 60 Hz screen got 51 FPS.
- Reference, desktop Chrome at 390×844 @2x with the CPU slowed four times (2026-12-15): 59.5 to
  60 FPS, 95% of frames within 17.7 ms. Heat on a real iPhone was never measured.
  `performance-check.js --revision=<commit>` compares with an older version.
- Poses were once written joint by joint, and fixing one bent another. Hence one skeleton with fixed
  bone lengths.
- The wall behind the living room is part of the 960-wide desktop view. Trash used to vanish there.

## Rooms and release

- The object stays in the hand while a throw is being sent. It used to disappear and come back.
- A successful write does not unlock the next throw; the next room state does, because the answer can
  arrive first.
- `lostpointercapture` no longer cancels a charge: it may come before a good release.
- Any network error used to open the room panel, which looked as if the match was lost. Now only a
  missing room or a refused permission does.
- Online flights are recorded and played back, because two browsers may differ in the last digit of
  `Math.sin` and show a miss that scored.

## Not done yet

- Make the angle matter more, for instance bins under a roof that only a flat throw can enter. Today
  most of the skill is in the timing.
- Recorded sounds for the big moments, and quiet background sound per map.
- `online-browser-check.js` still needs a Chrome started by hand, so CI does not run it.
