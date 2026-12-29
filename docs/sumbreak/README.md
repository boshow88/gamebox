# Sumbreak

Single-player puzzle on the shared `PuzzleCommon` shell; no Firebase or network use
(solves are logged locally like the other puzzles). Rules for players live in [rules.md](../rules.md#sumbreak); checks in
[TESTING.md](TESTING.md); how the numbers were chosen in [TUNING.md](TUNING.md).

The player-facing name is **Sumbreak** in both languages, after LinkedIn's puzzle with
the same rules. The canonical page is `games/sumbreak.html`; scripts, tools, CSS classes
and i18n keys use `sumbreak` names and `Sumbreak*` browser globals. It was first called
Fuse: `games/fuse.html` is a redirect preserving the query string and fragment, and the
persistent identifiers keep that name — the launcher and shell game ID `fuse` (so earlier
solve logs still count and the launcher's `fuse_*` strings still apply) and puzzle ids
`fuse-<tier>-<seed>`.

| File | Global | Role |
| --- | --- | --- |
| `js/games/sumbreak/rules.js` | `SumbreakRules` | Tile types (numbers, ×2, ×4 and +1 to +5), board model, the one merge definition, status, solvability conditions |
| `js/games/sumbreak/solver.js` | `SumbreakSolver` | Exact search: outcomes per merge, solutions, counts, state budget |
| `js/games/sumbreak/reasoning.js` | `SumbreakReasoning` | Human techniques, hint steps, the trial-and-error difficulty measure |
| `js/generators/sumbreak.js` | `PuzzleGenerators.sumbreak`, `sumbreakInternals` | Shapes per tier, reverse construction, tier and fairness checks, curated fallbacks |
| `js/games/sumbreak/worker.js` | — | Web Worker that runs the generator off the main thread |
| `js/games/sumbreak/game.js` | — | SVG view, input, hints, solution overlay, puzzle prefetch; owns the en/zh copy |

All modules except `game.js` and `worker.js` are DOM-free UMD files, so the Node checks
and the worker load the same code as the page.

## Tile model and extension points

A cell is `EMPTY` (`null`, permanently vacated), a non-tile occupant such as `BLOCK`, or
a tile object `{ type, … }`. `TILE_TYPES` gives each type a token (canonical keys,
serialization), a parser and a `tile` flag. `MERGES` maps `source>destination` type
pairs to the tile left at the destination, or `null`. `canMerge` / `applyMerge` /
`legalMoves` are the only merge entry points; play, search, hints and generation all
go through them. `createRules({ tileTypes, merges, adjacency, conditions })` builds a
variant: `adjacency: 'king'` enables diagonal merges.

Multiplier tiles (`mul(2)`, `{ type: 'mul', factor: 2 }`, text `x2` or `×2`; likewise
`mul(4)`) are a tile type like numbers: `num>mul` leaves the multiplied number in the
multiplier's cell, `mul>num` multiplies the number in place, and `mul>mul` is not a
merge. Adder tiles (`add(3)`, `{ type: 'add', amount: 3 }`, text `+3`) work the same way
but add: `num>add` and `add>num` leave the number plus the amount. Two wildcards (any
multiplier or adder) never merge. A wildcard counts toward the tile count, so it must be
used before the puzzle is won. The rules accept any power-of-two factor, any positive
amount and any positive number; puzzles use ×2, ×4 and +1 to +5, so numbers such as 3, 5
and 6 appear once an adder is on the board.

Invariants that only hold for numbers and wildcards (numbers only grow, a number
merges only with an equal number or a wildcard) are marked `numeric` and switch off when
another tile type is on the board; the test-only `star` type in the checks exercises
that. `partners(board, i)` is the shared notion of who a number could ever merge with:
neighbours holding a number no larger, or a wildcard. Only a wildcard's cell can take a
new value (a number cell only grows or empties), so `stuck` and `rivals` stay sound by
counting wildcard neighbours as partners. `odd-group` and `subtotal` skip groups a
wildcard touches (it can change one of them), and `half` is off while any wildcard is on
the board, since the total is no longer fixed. `subtotal` only checks a below-v group
when every number in it is v halved some number of times, since only those double up to
exactly v (3 doubles past 8). It tries v over doublings of the smallest number of each odd
part (1, 3, 5, …), so on boards of powers of two it is the old check. Connectivity
(`split`) holds for every type. The rules check confirms every contradiction against
brute force, thousands of claims on boards with ×2, ×4, +1 to +5 and numbers other than
powers of two included. The solver never assumes a sum or power-of-two invariant: it
only calls the rules. The generator's `REVERSE_OPS` list `{ prior, move }` pairs where
`applyMerge(prior, move)` reproduces the board, and `reverseBuild` re-checks every
step, so new tile types extend generation by adding an op. Blocked cells are supported
by the model, renderer and checks but no puzzle uses them yet. LinkedIn uses ×4 too
(its daily of 21 Dec 2026 had two ×2 and two ×4). LinkedIn's +N tiles are in: +2 and
+3 as on LinkedIn, and +1, +4 and +5 of this version's own; minus tiles are not.

×2 cells (a bonus under the tile, so 4 + 4 there made 16) were the first version of ×2
and were replaced by ×2 tiles. Walls (blocked cells inside the board) were tried as a
variant and dropped: they made puzzles easier, not harder.

## Exact solver

`analyze(board)` returns `won`, `dead-end`, `solvable`, `unsolvable` (legal merges
exist, all lose), `unknown` (state budget exhausted, default 300,000 states per call)
or `invalid`, with a `win`/`lose`/`unknown` outcome for every directed merge and one
solution. Results are memoized by canonical board key and pruned with the
contradictions below. `stats().exhausted` counts calls that ran out of budget.
`limit(total)` also caps every later call at `total` states explored in all
(`stats().explored`), until `limit(Infinity)`; `firstTryWin` uses it so its budget holds
inside each call. `learn(board, moves)` records a known winning line (replayed first, ignored if it does
not win), so the generator and the page start from the construction's solution
instead of searching for one; it never changes an exact answer.

`countSequences` counts every winning order. `countPlans` counts distinct solutions:
two merges commute when either order is legal and ends in the same position (always
when they touch disjoint cells, and for two ×2 tiles doubling the same number), and
the final merge's direction is always free, so a plan is a set of merges counted once
with sleep sets.
The game never claims a unique solution.

## Contradictions

`rules.js` `CONDITIONS`, each sound under the rules. They prune search and word hints.

| Id | Proof idea |
| --- | --- |
| `stuck` | A number whose neighbours are empty or larger numbers (no wildcard) never merges: numbers never shrink |
| `rivals` | Two equal numbers whose only possible partner is the same tile |
| `odd-group` | The smallest numbers only pair with each other or a wildcard, so each connected group no wildcard touches needs an even count |
| `split` | Empty cells are permanent, so separated groups never meet |
| `subtotal` | Numbers below v only merge with equal numbers until they reach v, so each connected below-v group of v-halvings that no wildcard touches sums to a multiple of v |
| `half` | A tile worth half the total merges last, so the rest must stay connected without it (no wildcard on the board) |
| `odd-parts` | Equal merges and multipliers keep a number's odd part (3 in 12) and an adder merge changes it for one tile, so every odd part on the board but one needs an adder of its own |
| `adder-sum` | With one adder, no multiplier and two odd parts, one part's numbers merge into a tile worth their total (only equal merges come first) and the adder must turn it into the other part |
| `budget` | Equal merges keep the total, an adder adds its amount and a multiplier adds (factor − 1) times the number it meets, so the last tile is the total plus those gains. With exactly one adder per odd part but one, no merge makes a new odd part, so the last tile and every number a multiplier meets are an odd part on the board times a power of two, the latter no smaller than the smallest number |

## Human reasoning and hints

Levels: 1 `final`, `lone`, `only-pair`; 2 `forced-pair`, `forced-wild` and the pairing contradictions;
3 `forced-reach`, `split`, `odd-parts`; 4 `subtotal`, `half`, `adder-sum`, `budget`; 5 `lookahead` (assume a merge, follow up to 3 forced
merges, hit a contradiction) and `trial` (a merge after which every merge is forced
through to one tile); 6 exhaustive search. A step is a forced merge (pair plus
direction argument), an elimination (all other merges refuted, so exactly one
wins), a free choice (refuted merges are traps, the rest verified by search) or a
trial (one merge shown to work; others may too). `span` counts the
merges a player must picture in one step. A number whose only partner is a wildcard is
forced to it (`forced-wild`) only when no other number can turn the wildcard's cell into
the same value first: in `8 x2 4` the 8's only partner is the ×2, yet the 4 must use it
first and leave an 8 beside the 8 (likewise `6 +2 4`), so the 4 is forced and the 8 is
not. `forced-reach` also drops smaller neighbours that can never grow into the number
(`canReach`: in place a number only doubles or meets a wildcard touching it now, each
once). Until a forced pair merges nothing else touches either cell, so merging it now
loses nothing. Lookahead follows the basic pairs and elimination first and these two only
when those leave the chain open, so they extend chains without changing any the basic
ones decide. Contradiction checks and forced follow-ups are cached per position in the reasoning
context, which `humanPath` shares across its steps; with ×2 tiles adding up to eight
legal merges each, this halved the cost of judging a 4×4 board.

`nextStep` checks candidates against exact outcomes, so a hint never recommends a
losing merge. It validates them easiest first and only classifies the merges a
candidate depends on (its move, or every alternative of a step labelled as verified
by search), and looks for trials only when no easier step holds. This picks the same
step as classifying every merge up front (the reasoning check compares the two on
every reachable state) without proving each losing merge loses, which on 4×4 was
most of the cost. With no technique left it returns a `search` step listing every
winning merge (unless `searchMoves` is false), and keeps any proved pair. Only Hard
puzzles meet such steps on their solution path; Easy and Medium ones meet them only once
a player has left it. Hint works like the other puzzles: one press
shows the step (pair ring, merge arrow, at most one refuted merge in red, and the
explanation in `#hint-banner`), the next press or any move hides it. The wording
never mentions search: a `search` step says only that no simple deduction applies,
and a free choice or free direction just says the merges work. On a lost position the
banner turns red, gives the contradiction and the number of merges to undo back to
the latest solvable position.

Both tiles of a ringed pair look alike, so the text names each by where it sits
relative to the other ("the top 1", "the bottom 1"). A refutation names its tiles too.
The tile the refuted merge would make is "the new" one. Any other tile it names is
still on the board, gets a dashed red ring (`sumbreak-ref-ring`) and is called "the 2
ringed in red". On a lost position the error rings already mark the reason's tiles.
Lookahead reasons describe a later position, so their tiles stay unnamed.

## Difficulty

Two measures, both of a player who never makes a merge whose result is `visiblyLost`
(no legal merge, or a level ≤ 2 contradiction):

- `Reasoning.trialMerges`: a depth-first player who tries merges smallest first
  (`mergeSize`: the source number, or for a wildcard merge the number it changes; board
  order among equals), undoes when stuck and remembers positions that failed. `waste`
  is the merges made beyond the minimum (tiles − 1), i.e. the merges made and undone.
  It is deterministic and can be capped.
- `Reasoning.firstTryWin`: the chance that a player who never undoes wins. It makes
  the first forced pair a glance shows (`forcedPairs(R, board, true)`: a `lone` pair in
  its only direction, else a `forced-pair` in either direction not visibly lost; never
  `forced-wild` or `forced-reach`) and otherwise picks uniformly
  among the merges not visibly lost. Exact and memoized per position; the solver
  only prunes lost positions, so the value does not depend on its budget.

`DIFFICULTY` in the generator:

| | Easy | Medium | Hard |
| --- | --- | --- | --- |
| `waste` | 3–40 | ≥ 80 | ≥ 80 |
| `firstTry` (%) | ≥ 25 | ≤ 20 | ≤ 5 |
| `search` steps | no | no | yes |

Waste tells Easy from the rest, but a player who makes the obvious merges skips most
of a smallest-first player's trial and error, so waste alone stops telling hard 4×4
boards apart; the first-try chance tells Medium from Hard. (An early Hard tested waste
≥ 80 only and had a median first-try chance of about 28%.) Easy and Medium puzzles must
also be fair: `humanPath(..., { stopAtSearch: true })` must reach one tile with no step
needing search, so every hint explains itself. Hard drops that: its path may take steps
no technique explains, whose hints show a winning merge and say only that no simple
deduction applies, as long as no position on the path needs more than `HINT_BUDGET`
solver states.

Measured with today's settings over 300 seeds per tier; none falls back to `CURATED`:

| | Easy | Medium | Hard |
| --- | --- | --- | --- |
| Puzzles with wildcards | 45% (two 4%, an adder 17%) | 83% (two 32%, three 36%) | 97%; five or more in over half |
| Milestone boards | none | 36% | 73% |
| `waste` (p10/p50/p90) | 3/6/27 | from 80 | from 80 |
| `firstTry` % (p10/p50/p90) | 29/50/73 | 3/9/17 | 0/0.5/3.9 |

Three findings to keep in mind when changing these numbers: small boards cannot be hard
(3×3 and 3×4 suit Easy only), ×4 and more adder amounts add variety rather than difficulty,
and walls made puzzles easier. Every setting was chosen by measurement: read
[TUNING.md](TUNING.md) before changing a weight, a cap or a budget. It also lists what was
tried and dropped.

## Generation

Each attempt draws a shape from `SHAPES[tier]` (`[rows, cols, weight]`: Easy 3×3 ×2,
3×4 ×2; Medium 4×4; Hard 4×4 ×3, 4×5 ×2; never taller than wide), a number of wildcard tiles from `WILD_COUNTS[tier][cells]`
(`[count, weight]`: Easy 3×3 none or one, 3×4 none ×2, one, two; Medium none ×11, one ×3,
two ×3, `[2, 2, 'twin']` and `[3, 8, 'milestone']`; Hard every count from none to eight,
full and `milestone`, weighted against how often each qualifies, with full 4×5 builds
only up to five), on Hard a flavor from `FLAVORS` (mixed, multipliers alone or
adders alone, 9 : 2 : 2), and a tile for each from `WILDCARDS` (×2 at
weight 10, ×4 at 5, +1 to +5 at 3 each, in every tier, so adders and multipliers are drawn
equally often) of the flavor's kind (a `twin` entry draws one adder and places it twice), a final exponent from `EXPONENTS[cells]` (plus `lift`:
one per ×2 and two per ×4, which keeps the other values in range and the construction
from running out of tiles to split; adders add nothing) and a construction style.
`reverseBuild` then splits tiles backwards from one tile: `split-number` turns 2v into
v + v, `split-x2` / `split-x4` turn f·v into v and a ×f, and `split-plus1` to
`split-plus5` turn w into w − k and a +k, each either way round (undoing `num>mul` or
`mul>num`, `num>add` or `add>num`). An adder only splits w when k < w ≤ (`ADD_REACH` + 1)·k
(`ADD_REACH` = 15), so the number it meets is at most fifteen times what it adds (+3 meets
1 to 45, +5 meets 1 to 75) and its sum at most sixteen times. Each step adds the next wildcard
with probability (wildcards left) / (steps left); when no tile can take it yet the
step splits a number instead. A build that cannot place every wildcard is dropped, so
the board gets exactly the ones drawn, and so is an adder board whose numbers and
adders share a factor (`commonFactor` above 1), since it plays like a smaller one. On
4×4 about two adder builds in five are dropped (one in ten for +3 with odd part 1, about
half for +2, which often leaves every number even; one in twelve without adders), which
costs little, since only built boards are judged. With an adder the final tile is odd ×
2^e, the odd part drawn from `ODD_PARTS` (1, 3, 5 or 7 at weights 1, 1, 2 and 2,
skipping one that shares a factor with every adder, such as 3 beside +3 alone) and e
lowered by ⌊log2 odd⌋, and splitting a number
outside that odd family is `OFF_FAMILY` (8) times as likely, so the adder's partner
does not stay the one number that gives its merge away. `normalize` then divides every number by the
smallest: merges only compare numbers with each other or multiply them, so this keeps
every merge, contradiction, waste count and hint (`generator-check.js` compares scaled
copies), and every board starts from 1. Dividing would change what an adder adds, so
boards with an adder are served as built.

### Milestone builds

A `milestone` entry builds with `milestoneBuild` instead, after LinkedIn's daily boards,
where each number reads as a snowball caught at some size. Its wildcards, adder reach and
odd parts come from `MILESTONE_DRAWS[tier]`: on Medium three adders (+1 to +5 each, from
`ADDERS`) within `ADD_REACH` and odd parts from `ODD_PARTS`; on Hard any wildcards from
`WILDCARDS`, adders meeting numbers up to 25 times what they add, and odd parts 1–25. The
final tile is the smallest odd × 2^e of at least `MILESTONE.final` (48), or twice that,
and only active tiles split: halving one keeps a half as a milestone, never split again,
with chance `MILESTONE.keep` (0.7), else both halves roll on; a wildcard steps an active
number up, and the number it splits off halves before it takes another wildcard, so
there are no 17, 19, 21 ladders. When no active tile can split, the milestones may split
again. The build stops with 2–4 cells empty (`MILESTONE.holes`: 12–14 tiles on 4×4, 16–18
on 4×5), and is dropped when it gets stuck with more empty, leaves a wildcard unplaced, gives an adder
board a common factor or leaves a whole row or column empty (that board plays like a
3×4). Boards without adders are normalized. Builds whose last tile exceeds `MAX_TILE`
(9999) are dropped before judging. Milestone boards go through the same `judge`.

### Judging a board

`judge`
runs the capped `trialMerges` first. On Easy and Medium the human path follows for
boards in range, then `firstTryWin`, both on a solver seeded with the construction's
solution (`learn`) and limited to `SEARCH_BUDGET` (5000) states per call. Running
`firstTryWin` before the path cost more than the path itself. A board that runs out is
rejected: `calibrate.js --cost` showed reason-solvable 4×4 boards peak below about 2700
states (1712 at most for 24 boards with and without ×2), while boards that need search
often run far past it. This also bounds a hint's cost in the game. On Hard nearly every
path completes, so `firstTryWin` runs first, stopping past `FIRST_TRY_BUDGET` (10000
states, held inside each solver call by `limit`), then the path with search allowed, on a solver limited to `HINT_BUDGET` (50000)
states per call; a board that runs out is rejected. On the paths of 160 Hard puzzles a
hint from scratch explores at most about 14k states, well inside the page solver's
300000, and the slowest on each path takes a median of 0.21 s in Node (p90 1.1 s, worst
2.4 s, four runs side by side). On 4×5 boards the page's solver, which learns the stored
solution, took at most 2.0 s.

### Attempts, seeds and time

Attempts are counted, never timed (`ATTEMPTS`: 150 / 800 / 2000), so `(difficulty,
seed)` always gives the same puzzle in Node and the browser. The PRNG is the
generator's own mulberry32, seeded with `seed ^ 0x9e3779b9`; repeated boards within a
seed are skipped by key. The async wrapper yields about every 40 ms for the progress
bar. When no attempt fits the tier, `CURATED[tier][seed % n]` is used;
`generator-check.js` re-verifies every curated board. Easy's and Medium's lists include
boards with ×2 tiles and one with an adder, and Medium's one with two ×2; Hard's covers
none to seven wildcards, ×4, adders and empty cells, all on 4×4. With +1 to +5 about 10%
of Easy attempts qualify, 3% of Medium's and 1% of Hard's (mean attempts 10, 35 and 86;
at most 55, 221 and 483 of 300 seeds), so 150, 800 and 2000 attempts run out about once
in a million puzzles or less. With four runs side by side a Medium puzzle takes a median
of 0.53 s (p90 1.8 s, worst 4.8 s of 300 seeds) and a Hard one 0.72 s (p90 3.5 s, p99
7.2 s, worst 11 s of 300; 0.44 s, 1.6 s, 3.5 s and 4.6 s on 4×4 alone); an Easy one
alone takes 18 ms (worst 0.18 s). About 80–85% of a Medium puzzle's time is the
human path on boards that stop at a step needing search, three quarters of that in the
solver; `findContradiction` takes about a third of all time and rarely sees a position
twice, so caching it would not help. A Hard attempt with a multiplier costs about twice one without. Puzzle ids are `fuse-<tier>-<seed base 36>`.

## View

The page uses the shared puzzle layout: Difficulty in the toolbar (it picks the board
shape, so there is no `size-seg`; the shell still gets an inert `size` config); Undo,
Reset, Hint and Reveal in the action row; the timer, a
warning pill and **You Win!** in the status row; the hint banner and How to play
below the board. There is no feedback line or win panel; selection and merge
messages go to the screen-reader live region `#sumbreak-live`. Reveal draws the remaining
solution from the current position (`solver.solve`, cached per position). Each merge is a
numbered marker in the gap between its two tiles. The merge to make now, step 1, also gets
pulsing rings on its two tiles, like the hint's, and its marker is in the reveal green. The
later markers are a lighter green and stay opaque so they read on dark tiles. Because the
overlay follows the position, the rings are always on the next merge. When that position can no longer be solved, the warning pill reads "No
solution from here", only while Reveal is on, so a lost position is not given away
unasked. The pill uses its own id (`sumbreak-dead-pill`), so the shell's conflict counter
leaves it alone.

On phones the top bar has to stay on one line: at the desktop sizes, a long name such as
"Sumbreak" or "Nonogram" made it wider than a 320 px screen. The page then grew past the
screen and taps landed on the wrong tile. `css/puzzle.css` therefore shrinks the title, icon
and gaps below 400 px and again below 340 px, on every puzzle page.

Rectangular boards set `--sumbreak-aspect` (viewBox width / height) on the SVG, which keeps
their proportions inside the same 420 px square as a square board. A ×2 or ×4 tile is
drawn like any tile, violet with a white "×2" or "×4" (text boards say `x2`, `x4`), and
the live region reads it as "×2" or "×4". An adder is orange (`#c2410c`) with "+1" to
"+5". One help line (`sumbreakHelpWildHtml`) explains them all, and the help and hints
draw them inline as small chips (`.sumbreak-chip`, violet; `.sumbreak-chip.add`,
orange). Selecting a wildcard highlights every touching
number; one with no number beside it shakes and says so. Links
carry only difficulty and seed; an old link's `size` is ignored and removed from the
address. The page's solver learns the puzzle's construction solution, so the first
Reveal and hints start from a known line.

Puzzles are generated in a Web Worker, one per puzzle, as in Unshackle's and Trash
Toss's workers. `worker.js` loads the same rules, solver, reasoning and generator
scripts with `importScripts`, so a `(difficulty, seed)` pair gives the same puzzle as
on the main thread and in Node. When a puzzle loads, the page starts the next one for
the same difficulty with a random seed. Picking a difficulty button starts one for
that difficulty, before New Game applies it. New Game takes the prepared job and
shows its progress on the bar if it is still running. A seed from a link is always
made fresh. Without `Worker`, or after any worker fails, the page generates on the
main thread and yields for the progress bar.

History snapshots hold the trail of boards. Reset is pushed as an undoable step
unless the puzzle is won. Undo out of a win calls `shell.clearWin()`. Wins are logged
through `shell.markSolved()` under the difficulty actually played: the applied value
is briefly re-selected, as in Unshackle. A capture listener on New
Game catches generation failures without changing the shared shell. Tiles use an
outer `translate` group and an inner animated group, because `transform-box` is
unreliable on nested SVG. A drag that does not merge restores the selection from
before the drag. A drag picks its target by direction, not by the cell under the
finger, which overshoots and drifts on phones: once it is a third of a cell from the
tile's centre, the target is the neighbour it can merge into whose direction is
nearest the drag's, within 60°, however far past it the finger goes, and the lifted
tile slides toward that target, at most onto it. Released back within a third of a
cell, or pointing at no partner, the drag leaves the board and selection as they were
before it (a press that moves less than `DRAG_PX` is a tap).
