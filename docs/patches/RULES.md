# Patches: rules

Tile the grid (5×5 to 12×12) without gaps or overlaps. Each rectangle must
cover at least two cells and contain exactly one clue. Match its shape
(square, wider than tall, taller than wide, or any shape for dashed outlines).
A number gives the exact area in cells.

- Drag from a clue or an empty cell. The preview grows until another clue
  or rectangle blocks it. Release to place a patch if it contains a clue
  and spans at least two cells. The badge shows its current area.
- Drag from inside a patch to expand it. To shrink it, tap to remove it
  and draw it again.
- Red warnings flag excess area or a shape that the board edge or another
  clue makes impossible. **Hint** checks these first, then highlights patches
  extending outside their solution, then suggests a rectangle or cells to add.

On **Easy**, look for a clue with only one possible rectangle or a cell only
one clue can reach. On **Medium** and **Hard**, also look for cells shared by
every possible rectangle for a clue. Hard often makes you revisit clues.
