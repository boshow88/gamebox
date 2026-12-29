# Beam: rules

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
