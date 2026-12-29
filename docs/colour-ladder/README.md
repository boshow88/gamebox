# Colour Ladder

Page: `games/colour-ladder.html`. Rules for players are in [RULES.md](RULES.md).

- **Tuning** lives in `js/games/colour-ladder.js`. `CONFIG` sets shared values such
  as the minimum wave gap. Each entry in `DIFFICULTIES` sets the layout, lives,
  rung types, two-ball chance, wave rate and fall speed.
- **Difficulty** is a preset (`easy` / `normal` / `hard`), chosen with
  the on-page selector and stored in prefs; high scores are kept
  per-difficulty (`shell.mode` returns `G.difficulty`). Each preset has one
  **fixed layout** where `lanes === colors`, so every basket is a distinct
  colour.
- **Ladder model.** Each rung in `G.rungs` spans a pair of lanes (`gap` is the
  left lane) at a continuous height `y` between `RUNG_TOP` and `RUNG_BOTTOM`.
  Balls cross rungs in height order. The logical lane changes immediately
  and the drawn position eases towards its centre (`CONFIG.xEase`).
- **Rungs.** `initRungs` uses `placeRungSpread` to distribute as many movable
  rungs as there are lanes, plus fixed obstacles biased towards the top. Fixed rungs
  and the plain movable rungs on Easy and Normal deflect every ball. Hard has
  one movable rung per colour. It lets that colour through and deflects the
  others, so it can split a stacked pair without moving both balls.
  Pointer input grabs the rung under the cursor (`rungIndexAt`); while held it
  is placed freely — the gap snaps to the nearest pair (`nearestGap`) and the
  height follows the cursor. `resolveDropY` dodges conflicts: rungs that share a
  lane (same or adjacent gap) must stay `CONFIG.rungMinSep` apart, so the ghost
  slides to the nearest free height (or turns red / snaps back if the column is
  full). The held rung keeps steering at its old spot until release
  (`drawDragGhost`).
- **Baskets.** `makeBaskets` uses the fixed order from `COLOR_SETS`.
- **Difficulty over time.** `waveRate()` and `ballSpeed()` each use
  `base + k·ln(1 + t/tau)` with the preset's own `freq` and `speed` values.
  Both rise more slowly as the run goes on. The simpler layouts compensate
  with faster balls and more frequent waves. `G.spawnAcc` triggers a wave
  once it reaches 1 and `CONFIG.waveMinGap` has elapsed.
- **Rung cooldown.** `cooldownDuration()` scales `CONFIG.rungCooldown` by
  `freq.base / waveRate()` to keep roughly the same number of moves per wave.
  While a rung recharges, `rungIndexAt` skips it and the end-rings show progress.
- **Opening countdown.** `onStart` sets `G.countdown` (`CONFIG.countdownSec`);
  while it ticks down `update` freezes the scene (no spawning or falling) and
  `drawCountdown` paints a 3‑2‑1 overlay, so play doesn't start the instant you
  press Start. The difficulty clock (`G.elapsed`) only begins afterwards.
- **Wave placement.** `laneBlockedAtTop` excludes lanes occupied near the top
  before a wave begins. On Hard, `spawnWave` can send two balls down the
  same free lane. `createBall` gives them different colours so they can always
  be separated. `drawBalls` spreads stacked balls side by side for readability.
- **Delivery** compares the ball's colour to its final lane's basket. Correct →
  score (plus +1 life if it's a heal ball, capped at `G.maxLives`); wrong → a
  life lost, **except heal balls, which are harmless when misplaced**. Zero
  lives ends the run. (No combo system.)
- **Heal balls** (`b.heal`) come from a separate accumulator (`spawnHeal`) at
  `waveRate / CONFIG.healEveryWaves` — EXTRA balls on their own timeline, not
  part of a wave, so ~1 per `healEveryWaves` waves (scales with the rate). They
  fall `CONFIG.healSpeedMul×` the normal speed and draw with a trail + white `+`.
- **Lives HUD** renders as pips via `renderLives` (easier to read at a glance).
