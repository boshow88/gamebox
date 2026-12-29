# Guards: rules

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
