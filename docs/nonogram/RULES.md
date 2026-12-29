# Nonogram: rules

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
