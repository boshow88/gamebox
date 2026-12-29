# Queens: rules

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
