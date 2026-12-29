# Tango: rules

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
