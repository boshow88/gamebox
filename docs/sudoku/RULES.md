# Sudoku: rules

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
