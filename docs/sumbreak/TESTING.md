# Sumbreak checks

```text
node tools/sumbreak/rules-check.js
node tools/sumbreak/solver-check.js
node tools/sumbreak/reasoning-check.js
node tools/sumbreak/generator-check.js
node tools/sumbreak/browser-check.js [/path/to/chrome] [--shots]
```

The rules check covers merges, direction, permanent empties, blocked versus empty
cells, diagonal adjacency, status and a test-only tile type. It covers ×2 tiles too:
text form (`x2` and `×2`), both merge directions with equal and unequal numbers, ×2
onto ×2 refused, a leftover ×2 blocking the win, `partners`, which contradictions a
touching ×2 switches off, the same for ×4 (which quadruples), random play with ×2 and
×4 tiles (each merge multiplies the number involved by 2 or the multiplier), and
errors for bad multipliers. Adders get the same coverage: `+3` parsing and interning,
both merge directions, no merge with another wildcard, which contradictions a touching
adder switches off, `subtotal` on groups of 3s and 6s (and not on a group holding a
number that doubles past v), and random play where each adder merge adds its amount.
`odd-parts` and `adder-sum` get crafted boards both ways (three odd parts with one
adder, a multiplier joining none, either odd part being the one the adder takes), and
so does `budget` (a ×2 or ×4 that cannot fill the gap to a power of two, a ×2 beside an
adder, a multiplier that can, and boards without exactly one adder per odd part but one).
It also compares every contradiction claim with brute force on random small boards,
including a few thousand with ×2, ×4, +1 to +5 or numbers other than powers of two,
and every condition must make more than 20 of those claims (`budget` more than 20 with
a multiplier and more than 20 with an adder). The solver check
compares solvability, per-merge outcomes, sequence and plan counts and random-play
odds with an independent brute force on over 1,500 boards, about 400 with ×2 or ×4
tiles and about 350 with +1 to +5 tiles, including two multipliers on one number in
either order (one plan). It also covers the
state budget and its exhausted count, `limit` (a cap on states in all that holds across
calls and lifts again), memo reuse, `learn` (a learned line answers
without search, a non-winning line is ignored) and unsolvable versus dead-end. The
reasoning check walks every reachable state of generated boards (a third with wildcard
tiles, adders included, one 3×4), after crafted cases such as `8 x2 4` (the 4 is forced
to the ×2, the 8 is not), `forced-wild`, `forced-reach` and LinkedIn's daily
`. 1 3 ./1 1 +2 5/1 +2 6 +2/. 50 +2 24`, which reasoning alone must solve. Each
candidate step must win, each refuted merge must lose, each claimed forced pair must
win in some direction,
`explainDead` must never fire on a solvable board, and search steps must be labelled
and list every winning merge. On 2500 random 3×3 to 4×4 boards with one to four
wildcards, after up to five random merges, every forced pair must win in some direction
(drawn from `WILDCARDS`) by exact search, with more than 30 of each of `forced-wild` and `forced-reach`. `nextStep` must pick exactly the easiest valid
candidate, which checks the lazy validation against the definition. It also compares
`trialMerges` and `firstTryWin` with independent reimplementations, `firstTryWin` on 40
small boards and crafted cases, and checks that a 20-state solver gives the same
first-try chance and that a state budget gives either that chance or NaN (a budget of 5
gives up on some boards). The generator check covers
reverse construction on every shape with zero to two wildcard tiles and odd parts 1, 3
and 5 (exactly the wildcards asked for, with an adder the final tile keeps the odd part, each wildcard
op adds only its own tile, a ×4 needs a number of at least 4, a +3 only splits numbers
from 4 to 48, adder builds never have a factor shared by every number and adder, odd
part 3 with only a +3 builds nothing, and a count means that many ×2 tiles), milestone
builds over 300 draws of three adders and 1200 of Hard's (one to eight of any wildcard,
adders reaching 25, odd parts up to 25; more than 100 built, some with multipliers and
some mixing them with adders) and 1000 of Hard's on 4×5: at most 4 cells empty
and no more tiles than asked, no empty row or column,
exactly the wildcards asked for, no common factor, a solution down to the final tile
(over a power of two on boards without adders) in which an adder meets numbers only
within its reach and a number fresh from a wildcard merge meets an equal number before
another wildcard; normalization (scaled copies of a
board have the same merges, contradictions, solvability, waste and reasoning path, every
served board without an adder is made of powers of two starting from 1, and boards with
one are left as built, and no served or curated board with an adder has a common factor),
final tiles (a power of two without an adder, with one an odd part the build draws, and
at most `MAX_TILE`), determinism, ids, solution replay,
and the
shapes (never taller than wide) and wildcards each tier may use over seeds 1–8 (Medium: 4×4 with and without
wildcards, at most three, some with two, some with two equal adders and some milestone
boards; Hard: 4×4 and 4×5, at most eight, some with five or more, some milestone
boards and some with three or more multipliers alone and adders alone; ×2, ×4 and +1
to +5 must all be served). LinkedIn's daily of 21 Dec 2026
(`x2 128 1 x4/16 32 4 4/2 2 8 4/x4 2 2 x2`) must pass every check of a Hard puzzle and
Hard's judge, and not Medium's.
Only a tier with milestone builds may serve a board that starts with empty cells, and
only with 2–4 of them, as many wildcards as one of its milestone entries draws, of the
kinds its `MILESTONE_DRAWS` allow, and no empty row or column; served milestone
boards get the same build checks as above.
It recomputes each generated and curated puzzle's waste, first-try chance and
fairness without the generator's shortcuts (Easy and Medium: reasoning alone; Hard:
reasoning and search, with no position on the path past `HINT_BUDGET`), and checks the
recorded first-try value and Hard's search-step count. Easy's waste must stay below
Medium's, every Easy first-try chance above Medium's median and that median above every
Hard one, and Hard must serve some search steps. Each tier must mix its shapes and serve
wildcard tiles. The worst puzzle must generate in under 15 s (Easy) and 25 s (Medium and
Hard). It also covers the one-attempt fallback, unknown options and the async wrapper.

The browser check serves the repo locally, stubs `js/net/net.js` (Firebase is never
loaded) and drives headless Chrome over its debugging protocol. It first compares
the toolbar, action row, status row and the blocks under the board with Tango's. It
then covers mouse tap-tap and drag (drags that overshoot their target, drift sideways
or stop short of it still merge into it; a drag away from every partner merges
nothing; one brought back to its own cell leaves the selection as it was, with no
target highlighted), keyboard, Ctrl+Z, reset, the toggling hint (pair
tiles named by position, red rings exactly when the text mentions them), the
lost-position hint, the dead-end warning, the solution overlay, win, undo out of a
win, New Game, and Hard serving one of its shapes. For the overlay it checks that every merge is
numbered from 1, that step 1 is ringed, drawn stronger and matches the puzzle's solution,
that after a merge the rings move to a winning merge and the numbering restarts, that
the last two tiles are ringed, that no arrow is drawn, and the "No solution from here"
warning.
The main flow uses a 3×4 board of numbers only and checks its proportions. On
a Medium board with a ×4 tile it checks the violet multiplier tiles, the keyboard read-out
of the ×4, a number dragged onto the ×4 (quadrupled in the ×4's cell), a multiplier
selected (every touching number highlighted) and merged onto a number (multiplied in
place), load, hint and reveal timings, and that replaying the solution, which uses
every multiplier, wins. On an Easy board with an adder it checks the orange adder tile,
a number merged onto it and the adder merged onto a number (the sum in the destination
cell either way), the hint's orange chips, the overlay, and a win. On a Hard milestone
board it checks that the cells empty from the start are drawn like emptied ones, that
the hint works there, and that the solution wins. On a Hard board whose first hint is a
search step it checks that the hint still shows a merge, says that no simple deduction
applies (or that the highlighted pair must merge) and answers in time. It counts
worker requests to check prefetching. Loading a puzzle starts one more worker for
the next puzzle. New Game takes that puzzle and starts only the one after it.
Picking Hard starts a Hard puzzle before New Game is pressed. With the worker script
blocked, the page falls back to the main thread and serves the same board as Node.
It also checks that an old link's `size` is ignored and
dropped, that the old address `games/fuse.html` forwards with its query and fragment
to the same puzzle, both languages, reduced motion and the default medium start. One help
line must explain ×2, ×4 and +1 to +5 together. Every one of them in the help and in a hint
must be drawn as a small tile (adders in orange), and the Chinese help and hint
must have no ASCII spaces next to Chinese text. Touch is
tested at 375 and 320 px on a 4×4 and a rectangular board, with no horizontal
overflow: the page must not widen past the screen and the top bar must fit inside it.
Hard's first 4×5 puzzle must fit at both widths too, with cells at least 44 px. A touch
drag that runs past its target and askew must still merge into it.
The other puzzle pages share that top bar, so each is also loaded at 320 px and must fit.
Finally it checks the launcher card (marked playable, and a click opens the game with
no WIP gate) and smoke-loads the other puzzle pages. Every UI merge is mirrored by the Node engine and the rendered board
compared, which also proves the browser and Node generate the same puzzle for a
seed. `--shots` saves screenshots of key states to the temp folder.

`node tools/sumbreak/calibrate.js [samples=60] [seeds per tier=20] [--skip-shapes] [--skip-generate] [--cost] [--combos]`
is a tuning report, not a pass/fail check. It has four sections:

- **shapes**: per shape and ×2 count, how many random boards reasoning alone solves,
  their waste spread, the first-try chance of those within a tier's waste range, and
  each tier's hit rate among them (so Hard's leaves out boards that need search).
- **generate**: the real generator per tier, with time, attempts, curated fallbacks,
  shapes served, waste, first-try chance, and boards to use as `CURATED`.
- **`--cost`**: the most solver states one step of the reasoning path needs on medium
  candidates (one hint's cost), used to set `SEARCH_BUDGET`.
- **`--combos`**: Medium yield and time per hit for each exponent, style and ×2 count.

It replaces the earlier `bank.js` (the 4×4 bank is gone) and `profile.js`.
