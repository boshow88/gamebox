# Guards: rules

Place guards so every floor cell is watched and no two guards see each other.
A guard watches its own cell and looks along its row and column until a pillar
or the board edge blocks the view. A numbered pillar (0–4) needs exactly that
many guards directly above, below, left or right of it. Unnumbered pillars
only block sight.

- Tap a floor cell or drag to paint the first cell's resulting state.
  **Cycle** (`1`) goes from empty to guard to ✗ and back to empty. **Guard**
  (`2`/`B`) and **Mark** (`3`/`X`) toggle their own symbols. **Erase** (`4`/`E`)
  clears cells. A ✗ is a reminder to leave a cell free.
- **Hint** flags guards in each other's sight or too many guards by a pillar,
  then checks for misplaced guards or marks. Otherwise it suggests a guard
  or ✗ and can show how a different choice leads to a contradiction.
  Resolved conflicts clear immediately. New ones appear after you pause.

Choose a square grid with 6, 8, 10, 12, 16, 20 or 25 cells per side.
**Easy** usually shows more numbers than **Medium**. Both allow direct
deductions. **Hard** gives fewer clues and may require ruling out a choice
by contradiction. On 25×25, direct deductions still suffice.
