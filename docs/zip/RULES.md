# Zip: rules

Draw one path from 1 to the highest number, visiting the numbers in order
and every open cell exactly once. Move horizontally or vertically without
crossing walls. Boards range from 5×5 to 12×12. Easy adds extra walls to
guide you. Medium adds fewer. Hard keeps only the walls needed for a
unique solution. Checkpoint counts can overlap across difficulties.

Drag from 1 to begin. Release to keep the path. Resume at its tip or
press an earlier cell to cut off everything after it. During a drag you
can backtrack one cell at a time. Undo reverses a whole drag.

- A blocked step or a move into an adjacent part of your path other than
  the previous cell flashes red. A jump to a distant cell has no effect.
- A wrong turn through the numbers turns the path red from the first
  out-of-order checkpoint. The tip turns red if you reach the last
  number too soon. Continuing past it leaves a red tail.
- Hint highlights the stretch to retrace or shows the next steps if
  you're on track. Press it again to dismiss.
