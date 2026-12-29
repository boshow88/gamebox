# Nonogram: rules

Fill the grid (6×6 to 16×16) to match every row and column clue. Read rows
left to right and columns top to bottom. Each number gives the length of a
solid run. For example, `3 1` means three filled cells together, at least one
empty cell, then one filled cell. A `0` means the whole line stays empty.

- Tap a cell or drag to paint the first cell's resulting state across others.
  **Cycle** (`1`) goes from empty to filled to ✗ and back to empty. **Fill**
  (`2`/`F`) and **Mark** (`3`/`X`) toggle their own symbols. **Erase** (`4`/`E`)
  clears cells. Use ✗ to track empty cells. Only fills count toward a win.
- A highlighted clue means the runs match that line, even if their positions
  conflict with other lines. Zero clues never light up.
- **Hint** flags incorrect fills and marks first. Otherwise it shows the
  simplest available fills or marks in one line.

Each puzzle has one solution and needs no guessing. **Easy** favours obvious
overlaps between possible run positions. **Medium** and especially **Hard**
rely more on using known cells to narrow those positions and switching
between rows and columns.
