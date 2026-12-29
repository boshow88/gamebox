# Zip: rules

**Goal.** Draw a single continuous path that visits every open cell
exactly once, passing through the numbered checkpoints **in
numerical order**.

### Board

- N×N grid, with N from **5×5** to **12×12**.
- **Holes** (grey cells): unreachable. The path may never enter
  them. (The current generator produces hole-free boards, so in
  practice every cell is open.)
- **Walls** (thick black segments on cell borders): the path may
  never cross one.
- **Checkpoints** (numbered circles): K cells are labelled
  `1, 2, …, K`. They sit on open cells.

### Rules

1. The path is a sequence of orthogonally-adjacent (4-neighbour)
   cells; diagonals are not allowed.
2. The path **covers every open cell exactly once** (i.e. a
   Hamiltonian path over the set of open cells).
3. The path **starts at the cell labelled 1**.
4. The path **ends at the highest-numbered checkpoint** (`K`).
5. The path visits the checkpoints in order: `1 → 2 → 3 → … → K`.
   Non-checkpoint cells may appear between checkpoints in any
   arrangement, as long as the numbered ones still appear in order.
6. The path may not pass through a hole or cross a wall.

### Controls

- **Press and drag** with the mouse (or finger) to draw.
  - From an empty state, the drag must start on cell `1`.
  - Otherwise, the drag must start on a cell that is already on
    the path. Doing so **truncates** the path back to that cell
    (anything drawn after it is dropped).
- While dragging the head, moving onto an adjacent open cell
  **extends** the path. Moving onto the cell immediately *before*
  the head **retracts** by one step. Moving onto any other cell on
  the existing path during a drag does nothing — that protects you
  from accidentally lopping off long sections.
- Releasing keeps the current state. To rewind further or to start
  over, release and press again on the cell you want to continue
  from.
- Trying to cross a wall, enter a hole, or reach a non-adjacent
  cell briefly flashes the offending cell red.
- **Reveal (?)** draws the canonical solution path as a faint green
  line under your own.
- **Hint (💡)** either spotlights the stretch of your path that has
  left the unique solution — dimming every other cell so you can see
  how far to retrace — or, if you're still on track, draws a green
  connector to the next step(s). Press again to dismiss.
- **Undo (↶ / Ctrl+Z)** steps back one drag gesture at a time (up to
  20). Reset is undoable too, until you win.

### Mistake feedback

You're allowed to visit a checkpoint with the wrong number, but the
path from that checkpoint onward is highlighted red (cell tint plus
red path stroke that picks up where the blue gradient left off).
The win check requires the order to be correct, so you'll need to
retract back past the offending checkpoint to clear the red.

The path **head** also turns red when you run *past* the final
checkpoint, or park on it before every cell is covered — both are
dead ends you must back out of.

### Win

The path covers every open cell, visits the checkpoints in order,
and ends at checkpoint `K`.
