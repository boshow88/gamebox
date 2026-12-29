# Sumbreak: rules

[Developer notes](README.md)

Merge tiles until only one remains. Tiles must share an edge. Each merge
leaves the result in the **destination** cell and empties the starting
cell for good. Nothing slides or falls into the gap.

## Merges

- Two equal numbers make one tile worth twice as much.
- A **×2** or **×4** wildcard doubles or quadruples any neighbouring number.
  A **+1** through **+5** wildcard adds the amount shown.
- Wildcards work in either direction. Move 5 onto +3 to leave 8 in the
  wildcard's cell, or move +3 onto 5 to leave 8 in the number's cell.
  You must use every wildcard. Two wildcards cannot merge.

## Controls

Tap a tile, then a highlighted neighbour. Tap the first tile again to cancel.
A tile with no partner shakes. You can also drag toward a valid neighbour
and release, even if you overshoot. Drag back to the starting cell to cancel.
On the keyboard, move with the arrows, select or merge with `Enter` or
`Space`, and cancel with `Esc`.

A position can be lost even when legal moves remain. **Hint** explains a
merge when possible. Follow any solid arrow. A red dashed arrow shows a
mistake. If the position is lost, Hint tells you how many merges to undo
or suggests starting over. Undo keeps up to 64 actions.

**Reveal** numbers the remaining merges from your current position and
rings the next pair in green, or warns when no solution remains.

## Difficulty

| Level | Rows × columns | Wildcards |
| --- | --- | --- |
| Easy | 3×3 or 3×4 | Up to 1 on 3×3 or 2 on 3×4 |
| Medium | 4×4 | Up to 3 |
| Hard | 4×4 or 4×5 | Up to 8 |

Medium and Hard boards can start with empty cells. Easy and Medium have a
solution you can work out step by step. On Hard, Hint may show a winning
merge without a simple explanation.
