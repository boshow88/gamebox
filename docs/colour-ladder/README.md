# Colour Ladder

Page: `games/colour-ladder.html`. Rules for players are in [rules.md](../rules.md#colour-ladder).

- **Tuning lives up top** in `js/games/colour-ladder.js`: `CONFIG` (shared: `ballSpeed`, wave gap, …) +
  `DIFFICULTIES` (per preset: the fixed layout `lanes`=`colors`, `lives`,
  `twoBall` chance, and the `freq` wave-rate curve). Change balance there.
- **Difficulty** is a preset (`easy` / `normal` / `hard`), chosen with
  the on-page selector and stored in prefs; high scores are kept
  per-difficulty (`shell.mode` returns `G.difficulty`). Each preset has one
  **fixed layout** where `lanes === colors`, so every basket is a distinct
  colour.
- **Ladder model.** `G.rungs` is a fixed list of `{ gap, y, color }` (gap = the
  left lane of the pair; `y` = a free, continuous height; `color` = the one
  colour it does NOT affect). A ball tracks its logical `lane` and each frame
  crosses any adjacent rung whose colour differs from it (in height order) —
  a ball slips straight through rungs of its own colour — easing its `x`
  toward the lane centre (`CONFIG.xEase`) for a diagonal slide.
  Lanes draw a faint full-height rail plus a brighter capped segment marking
  the rung band (`RUNG_TOP`–`RUNG_BOTTOM`).
- **Colour-gate rungs.** `initRungs` seeds **one rung per colour**
  (`COLOR_SETS[G.colors]`) spread out by `placeRungSpread` (a best-candidate
  pick that keeps rungs apart via soft repulsion); it also scatters
  `DIFFICULTIES.*.fixedRungs` **immovable obstacle rungs** (`fixed: true`,
  upper-biased ~26%) that deflect **every** colour
  (crossing skips the colour test for them) and can't be grabbed (`rungIndexAt`
  ignores them). A gate rung deflects
  every colour EXCEPT its own (a ball passes straight through its own colour's
  rungs), so every rung interacts with almost every ball — managing those side
  effects is the puzzle, and an own-colour rung is a "safe gate". Drawn as a
  neutral bar with coloured end-rings (`drawRung`). Rungs move, never add/remove.
  Pointer input grabs the rung under the cursor (`rungIndexAt`); while held it
  is placed freely — the gap snaps to the nearest pair (`nearestGap`) and the
  height follows the cursor. `resolveDropY` dodges conflicts: rungs that share a
  lane (same or adjacent gap) must stay `CONFIG.rungMinSep` apart, so the ghost
  slides to the nearest free height (or turns red / snaps back if the column is
  full). The held rung keeps steering at its old spot until release
  (`drawDragGhost`).
- **Baskets** (`makeBaskets`) lay the fixed colour set in a **fixed order** (no
  shuffle, from `COLOR_SETS`), one per lane. A ball's colour (chosen uniformly,
  differing within a wave) is both its destination (the same-colour basket) and
  the rung colour that can move it.
- **Steady wave spawning.** `waveRate()` = `freq.base + freq.k·ln(1 + t/freq.tau)`
  — unbounded but decelerating. A single accumulator (`G.spawnAcc`) fires a wave when
  it crosses 1 and `CONFIG.waveMinGap` has passed; the rhythm stays even (no
  jitter). `spawnWave` drops one ball, or two (on distinct free lanes) with
  `DIFFICULTIES.*.twoBall` probability — never more than two.
- **Fall speed** is `ballSpeed()` = `CONFIG.speed.base + k·ln(1 + t/tau)`
  (shared across difficulties), computed once per frame and applied to every
  ball — the whole field accelerates together as it rises.
- **Rung cooldown.** Moving a rung sets `rg.readyAt = elapsed +
  cooldownDuration()`, where `cooldownDuration()` = `CONFIG.rungCooldown ×
  speed(0)/speed(t)` (≈ `rungCooldown` s early, shorter as `ballSpeed` rises, so
  moves-per-ball-drop stays roughly constant). While cooling, `rungIndexAt`
  skips it (can't grab) and its end-rings draw as a sweeping recharge arc.
- **Opening countdown.** `onStart` sets `G.countdown` (`CONFIG.countdownSec`);
  while it ticks down `update` freezes the scene (no spawning or falling) and
  `drawCountdown` paints a 3‑2‑1 overlay, so play doesn't start the instant you
  press Start. The difficulty clock (`G.elapsed`) only begins afterwards.
- **No overlap at spawn.** `laneBlockedAtTop` keeps a lane clear until its top
  ball descends past `CONFIG.laneClearY`; within a two-ball wave `createBall`'s
  `used` set forces two different colours. In a two-ball wave each ball picks a
  free lane independently, so the pair may coincide (stacked — peel apart with a
  colour rung) or not; stacked/converged balls are spread side by side for
  readability (`drawBalls`).
- **Difficulty over time** is only the wave rate rising, `base + k·ln(1 + t/tau)`:
  unbounded (never plateaus) but ever gentler, so late game stays fair and good
  players last long. `tau` drifts the gentle opening. Easy/Normal share a curve;
  Hard's is a touch lower (its extra colours already carry the load).
- **Delivery** compares the ball's colour to its final lane's basket. Correct →
  score (plus +1 life if it's a heal ball, capped at `G.maxLives`); wrong → a
  life lost, **except heal balls, which are harmless when misplaced**. Zero
  lives ends the run. (No combo system.)
- **Heal balls** (`b.heal`) come from a separate accumulator (`spawnHeal`) at
  `waveRate / CONFIG.healEveryWaves` — EXTRA balls on their own timeline, not
  part of a wave, so ~1 per `healEveryWaves` waves (scales with the rate). They
  fall `CONFIG.healSpeedMul×` the normal speed and draw with a trail + white `+`.
- **Lives HUD** renders as pips via `renderLives` (easier to read at a glance).
