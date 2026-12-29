# Sumbreak: rules

[Developer notes](README.md)

**Goal.** Merge touching tiles until a single tile remains.

The name and rules follow LinkedIn's Sumbreak, in both languages. This version has
LinkedIn's ×2, ×4, +2 and +3 wildcards and adds +1, +4 and +5; it has no minus tiles.

### Board

- The difficulty picks the grid: **Easy** is 3×3 or 3×4; **Medium** is 4×4; **Hard**
  is 4×4 or 4×5, about half each. Rectangular boards are always wider than tall (3 rows
  of 4, 4 rows of 5), on phones and computers alike. Apart from a few empty
  cells on some Medium and Hard puzzles
  (below), every cell starts with a number tile or a **wildcard tile**: a violet
  **multiplier** (×2 or ×4) or an orange **adder** (+1 to +5). Without an
  adder every number is a power of two (1, 2, 4, …) and the smallest is 1: halving
  every number would give the same puzzle, so those boards never start higher. With
  an adder, numbers such as 3, 5, 7, 13 or 37 appear, and the last tile is an odd
  number times a power of two (80, 112, 128, 320, 448, 640, 896, …), the odd number
  1, 3, 5 or 7 except on some Hard puzzles. An adder only ever meets a number at most
  fifteen times what it adds, so +3 makes at most 48 and +5 at most 80 (on some Hard
  puzzles, 25 times).
  The last tile never has more than four digits. The numbers and adders never all
  share a factor: 3, 6, 12 with +3 would play just like 1, 2, 4 with +1.
- About two in five Easy puzzles, five in six Medium puzzles and nearly every Hard
  puzzle have wildcard tiles. Adders appear in about one Easy puzzle in six, two
  thirds of Medium puzzles and over half of Hard puzzles, each of +1 to +5 about
  as often; the rest of the wildcards are multipliers, ×2 about twice as often as ×4.
  3×3 boards have at most one wildcard, 3×4 boards rarely two, and Medium
  boards up to three; about a third of Medium puzzles have two, and about one in nine
  the same adder twice (two +2, say). Hard has no set limit: anything from none
  to eight wildcards, five or more in over half its puzzles. A Hard board with three
  or more wildcards mixes multipliers and adders about two times in five, and
  otherwise has multipliers alone or adders alone, like LinkedIn's daily boards.
- About a third of Medium puzzles and three quarters of Hard puzzles are built the way
  LinkedIn's read: each number is a running total caught at some size, wildcards step
  totals up (three adders on Medium, any wildcards on Hard), and 2–4 cells start
  empty, never a whole row or column. On Medium they are the hardest.
- Cells emptied by a merge stay empty for the rest of the puzzle. Nothing slides
  or falls into them.

### Rules

1. Pick a tile (the **source**) and an orthogonally adjacent tile with the **same
   number** (the **destination**). Diagonal tiles do not touch.
2. The source leaves its cell, which becomes permanently empty, and the destination
   **doubles**. Direction matters: the doubled tile stays where the destination was.
3. A **×2 tile** merges with any touching number, equal or not, and doubles it, in
   either direction: drag 8 onto ×2 and the 16 is left in the ×2's cell; drag ×2
   onto 8 and that 8 becomes 16 where it is. A **×4 tile** works the same way and
   quadruples the number. A **+1** to **+5 tile** works the same way but adds its
   number: drag 5 onto +3, or +3 onto 5, to make 8. Two wildcard tiles never merge with
   each other.
4. Every merge removes exactly one tile, and a wildcard counts as a tile: the
   puzzle is only solved once every wildcard has been used. Merging two numbers
   never changes the board total; a ×2 merge adds the number it doubles, a ×4
   merge adds three times the number, and a +3 merge adds 3.
5. If two or more tiles remain and nothing can merge (no equal numbers touch and no
   wildcard touches a number), the puzzle is at a **dead end**. A position can also be
   lost while merges are still possible; the hint says so and explains why when a
   rule shows it.

Every puzzle is built backwards from a single tile and verified by exact search,
so it always has a solution, and often several.

### Controls

- **Tap** a tile to select it: its valid destinations get a dashed outline and the
  other tiles dim. Tap a highlighted neighbour to merge, or the tile again to
  cancel. A tile with nothing to merge with cannot be selected and gives a short
  shake.
- **Drag** a tile onto a neighbour to merge. Dropping anywhere else cancels.
- **Keyboard**: arrows move the cursor, `Enter`/`Space` selects and merges, `Esc`
  cancels, `Ctrl`/`⌘`+`Z` undoes.
- **Undo** steps back one merge (up to 64), including out of a win. **Reset**
  returns to the opening position and can itself be undone.
- **Hint (💡)**: highlights one merge you can work out, draws it as an arrow and
  explains why it is right, sometimes pointing at a failing merge in red. It names
  the two highlighted tiles by where they sit ("the top 1"), and rings in red any
  other tile it mentions. Press again to hide it. When it draws several arrows, any of them works. When no simple
  deduction covers the position, the hint just shows a winning merge. On a lost
  position the hint says so, explains why, and tells you how many merges to undo.
- **Reveal**: toggles a full solution from the current position as numbered green
  markers. Green rings mark step 1, the merge to make now, and the later steps are lighter. If the position can no longer be solved, the status row says so instead.
- **Share** copies a link with the puzzle's difficulty and seed.
- The status row shows the timer, a warning when no merge is left, and **You Win!**
  when solved.

### Difficulty

Difficulty is measured, not labelled, with two model players. Neither makes a merge
whose result is visibly lost (no merge left, or a tile that can no longer find a
partner).

- **Trial and error:** this player tries the smallest tiles first (a wildcard merge
  counts as the number it changes) and undoes when stuck. We count the merges made and then
  undone.
- **First try:** this player makes the plainly forced merges (a tile with only one
  possible partner), guesses among the other merges and never undoes. We take the
  chance that it still wins.

| | Easy | Medium | Hard |
| --- | --- | --- | --- |
| Merges undone by trial and error | 3–40 | 80 or more | 80 or more |
| Chance to win on the first try | 25% or more | 20% or less | 5% or less |
| Steps no deduction explains | none | none | allowed |

Easy takes a little trial and error, and a first try usually wins about half the time.
Medium and Hard both defeat a smallest-first habit, and the forced merges and a careful
guess are not enough either: on Medium about one first try in fourteen wins, on Hard
typically fewer than one in a hundred. The gaps between the ranges keep the tiers
clearly apart. Easy and Medium puzzles can always be solved by reasoning alone: each
step has a deduction the hint can explain, so they never rely on exhaustive search.
Hard drops that promise: nearly every Hard puzzle has steps (typically three) that no
simple deduction explains, where the hint just shows a merge that still wins.

Puzzles are generated on demand, so every seed gives a new puzzle. A Medium or Hard
puzzle can take a few seconds to find, so the next puzzle of the same difficulty is
prepared in the background while you play, and from the moment you pick a difficulty.
New Game then usually starts at once.

### Win

A single tile remains.
