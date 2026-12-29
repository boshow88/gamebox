# Sumbreak tuning log

How the difficulty and generator settings were chosen, oldest first. This is history:
[README.md](README.md) says how it works now, and where the two differ the README and the
code are right. Look here before changing a weight, a cap or a budget, or trying a new tile.
Search for the setting's name instead of reading from the top.

Tried and dropped, so not worth trying again without a new reason:

- walls inside the board, and ×2 as a bonus cell under a tile;
- 3×3 or 3×4 boards for Medium and Hard, 5×5 for Hard, and 4×5 for Medium (slow);
- boards taller than wide (they do not fit on a phone with the hint);
- +7 and ×8 tiles, odd parts 9 to 15 on full builds, and no limit on `ADD_REACH`;
- placing adders as soon as they fit; building the second wildcard onto the piece the first
  one split off;
- an offline bank of 4×4 boards, and tiers judged by a player who merges at random.

## Calibration

The earlier tiers (`maxLevel` plus a casual player who merges at random among moves
that do not look lost) modelled a random player; a real one merges small tiles first
and undoes, so Hard felt easy, and the largest tier lived in an offline 4×4 bank.
Calibration (`tools/sumbreak/calibrate.js`, 40 random boards per kind) found:

- Small boards cannot be hard. Among reason-solvable boards, the waste p90 is 0 on
  3×3 and 44 on 3×4, against 80 for Medium and Hard. 2 of 40 3×4 boards reach Medium
  and none Hard. 3×3 and 3×4 / 4×3 suit Easy, and 4×4 suits Medium and Hard.
- ×2 tiles make boards harder to reason through. Reasoning alone solves 88% of 3×3
  boards, 55% of 3×4, 48% of 4×4, 38% of 4×4 with one ×2 and 5% with two. Two on 4×4
  cost about five times as much to judge. Walls made boards easier.
- Two ×2 tiles on 4×4, judged as the generator does, qualify for Hard on 0.94% of
  attempts (one ×2 or none: about 1.6%), at a median of 6 s a puzzle, with first-try
  chances of 4–19%. For Medium they qualify on 0.47%, at a median of 7 s and up to
  28 s, and 200 attempts would often run out. So Hard draws two ×2 tiles at weight 3
  against 1 each for none and one, which serves two in about half its puzzles, and
  Medium keeps at most one.
- Harder Hard: among boards that pass the old Hard test, the median first-try chance
  is about 26% on 4×5 (four times the cost of 4×4) and about 17% on 5×5 (about 20 s
  a puzzle). Two ×2 tiles on 4×4 give about 19% at about 5 s, and a ×4 tile behaves
  like a ×2. Selecting 4×4 boards at ≤ 20% keeps about 1.6% of attempts and costs
  about 2 s a puzzle, so Hard selects instead of growing the board. Allowing one
  step that needs search would keep about 9%, but its hint could not explain itself.
- ×4 tiles add variety, not difficulty. With `FACTORS` at ×2 2 : ×4 1, the generator
  matched the ×2-only one run under the same load: about the same time per puzzle and
  the same first-try chances (Medium median 38% against 37% over 100 seeds, Hard 12%
  against 13% over 30). A ×4 board qualifies for Medium a little less often, so
  Medium serves multipliers in 42 of 100 puzzles instead of 54.
- +2 and +3 tiles keep the tiers' measures, since the same judge applies, but qualify
  less often: on 4×4 a one-adder build fails about one time in five (an adder needs a
  4 or 8 beside an empty cell at the right moment) and a built one qualifies for
  Medium about half as often as a multiplier board (400 attempts each: +2 1.0%, +3
  1.5%, ×2 3.0%, none 2.3%). Failed builds are cheap and adder boards are quicker to
  judge, so an adder hit costs about as much as one without wildcards, less than a
  multiplier hit. Lowering the final exponent for adders made builds fail more, not
  less. Two wildcards with an adder qualify for Hard on about 0.3–0.5% of attempts
  (two ×2: 1.25%), so Hard serves adders mostly next to a ×2. Medium draws one
  wildcard at weight 2 against none at 1, which serves adders in 16 of 100 Medium
  puzzles (12 at weight 1) at the same speed.
- Final tiles of 3×2^k on adder boards. Without adders an odd part only scales every
  number. With one, the number an adder meets (w − k) is usually the only one outside
  the final tile's odd family (6 from 8 and +2 among powers of two), which gives the
  adder merge away; and for 3 or 5 an adder can only meet 3, 6, 12 or 5, 10, so builds
  rarely placed it. Placing an adder as soon as a number can take it and splitting
  off-family numbers `OFF_FAMILY` (8) times as often fixes most of it. Over 600 4×4
  builds per mix, one adder (+2, +3) gave 14 Medium and 7 Hard boards before, 18 and
  15 with odd part 1 and 8 and 3 with odd part 3; two wildcards with an adder (×2 +2,
  ×2 +3, ×4 +3, +2 +3, +3 +3) gave 9 and 8 before, 9 and 10, and 5 and 3. Odd part 5
  never got past 3 qualifiers in 400 builds. `ODD_PARTS` drew 3 at weight 3 against
  1 at weight 1, so about half of adder puzzles ended on 3×2^k, while adder attempts qualified about 3/4
  (Medium) and 2/3 (Hard) as often as before.
- Wider reach, more odd parts, no common factors. Played, the adders still felt
  limited: in 41% (Easy), 40% (Medium) and 33% (Hard) of adder puzzles every number
  and adder shared a factor (multiples of 3 with +3, even numbers with +2), so the
  board played like one with +1, and the last tiles took only 6 to 8 values per tier.
  The tight `ADD_REACH` (3) caused both: 3, 5 or 7 families left an adder little to
  meet. Over 300 4×4 builds per odd part and mix (+2, +3, ×2 +3, +2 +3), dropping
  boards with a common factor, Medium and Hard qualifiers for odd parts 1/3/5/7 were
  17/2/2/2 at reach 3, 31/10/12/6 at 7, 25/17/14/13 at 15 and 29/15/9/13 with no
  limit, which put numbers such as 445 and 317 next to the adder. Odd parts 9 to 15
  gave 0–3 per 300 builds and numbers in the hundreds. At reach 15, placing adders as
  soon as they fit gave 69 qualifiers against 58 for the multipliers' rule (within
  noise), but always made the adder's sum the largest allowed (32 or 48) and built
  about a fifth fewer Easy 3×3 boards, so adders now follow the multipliers' rule.
  Over 1500 Easy, 2000 Medium and 3000 Hard attempts the version before served 53, 4
  and 3 adder boards without a common factor, this one 68, 8 and 11. A number outside
  the main odd family still touches an adder at the start in 89% (Easy) to 100%
  (Medium, Hard) of adder puzzles, and is the only one in 52–63%.
- Odd-part reasoning. Odd parts decide what a lone adder does: with two odd parts, the
  smaller family merges into one tile and takes the adder. `odd-parts` and `adder-sum`
  teach the path and hints this; at levels 3 and 4 they sit above what `visiblyLost`
  uses, so waste and first-try chances are unchanged. Over 300 4×4 builds per odd part
  and mix, one adder (+2, +3, ×2 +3) qualified on 39 of 3000 attempts and none had an
  adder trap (an adder merge that no contradiction flags right after it, yet loses,
  checked along a solution); two adders (+2 +3, +3 +3, +2 +2) qualified on 23 of 3300,
  7 with a trap, such as two +3s that both touch the 1 where only one also reaches
  the 5. The rules barely raise how many boards pass the human path (two adders: 3% of
  those within waste; +2 alone: 11%), which mostly stops in the 4×4 opening, where
  losing equal merges go unrefuted. From the same seed, 2000 Medium attempts gave the
  same 49 puzzles and 3000 Hard attempts 31 instead of 28 (the 3 extra with two adders)
  at the same cost per attempt; 4 of 60 Hard seeds changed puzzle, none of 60 Easy.
- Two equal adders on Hard. Traps come almost only from two equal adders: over every
  run below, 12 of 33 served +2 +2 puzzles and 20 of 47 +3 +3 had one, and none of 35
  +2 +3 (different amounts let odd parts settle which adder does what). Over Hard seeds
  1–120, adding to Hard's `WILD_COUNTS` a bucket of two adders (any, weight 1 or 2) or of
  two equal adders (weight 1 or 2) served 12 (as before), 23, 33, 11 and 36 two-adder
  puzzles, 1, 3, 13, 2 and 13 with a trap, with first-try chances of 6/13/19% to
  8/13/18% and no fallback to `CURATED`. Two equal adders at weight 2 cut puzzles with a
  multiplier from 62 to 45 and raised the median attempts from 68 to 94, with the worst
  seed about as slow (20 s with six runs side by side), so Hard draws them at weight 2.
- Total budget. Boards mixing an adder and a multiplier mostly stopped in the human path:
  nothing told a player that, say, ×2 must meet the number that fills the gap to the
  next power of two. `budget` teaches that at level 4, so again waste and first-try
  chances per board are unchanged. Over 4000 Hard attempts per mix, ×2 +2, ×2 +3, ×4 +2
  and ×4 +3 served 29, 31, 40 and 17 puzzles instead of 15, 20, 25 and 11; over 12000
  Hard attempts 121 instead of 105 (two multipliers 21 instead of 10, a multiplier and
  an adder 14 instead of 9, every earlier puzzle kept), and 8000 Medium attempts gave
  the same 312 puzzles. 8 of 60 Hard seeds changed puzzle (3 to a multiplier and an
  adder, 5 to two multipliers), none of 60 Easy or Medium, and Hard's mean attempts
  went from 130 to 120. Two further ideas were measured and left out: building the
  second wildcard onto the piece the first one split off (add, then multiply) served
  356 mixed puzzles on the same attempts, all with the two wildcards interacting, but
  with larger numbers (more than 512 in 11% instead of 7%); and requiring a choice of
  which tile a wildcard takes that only a level-3 or deeper rule refutes kept 78% of
  today's yield at about 30–50 ms per board, while most traps that no rule refutes are
  about which way an equal pair merges rather than which tile.
- Wildcard partners. LinkedIn's daily `. 1 3 ./1 1 +2 5/1 +2 6 +2/. 50 +2 24` stopped
  the human path at its second merge: once the top 1 has merged, the 3 touches only the
  +2 and empty cells, and none of the 2, 5 and 6 beside the +2 can ever be a 1, so 3 + 2
  must happen now, which no rule said. `forced-wild` (level 2) and `forced-reach` (level 3) say it, and with them
  reasoning alone solves that board; looking further ahead did not. Exhaustive search
  confirmed all 674 claimed pairs in a prototype run. On the old weights they took Hard's
  mean attempts per seed from 108 to 19, since wildcard boards now pass the human path
  far more often (per 4×4 Hard attempt: none about 1.3%, one wildcard 3%, two 5.5–6%),
  and that crowded out boards without wildcards: 4 of 120 Hard seeds instead of 27, 17 of
  60 Medium instead of 27. Hard now draws none at weight 8 against 3 (one), 3 (two) and 2
  (two equal adders), and Medium none at 2 against one at 3. Over 240 seeds of each, Hard
  serves 23% without wildcards (23% before, over 120), 20% with one, 35% with two and
  23% with two equal adders (22%), and Medium 48% without (45%), 33% with a multiplier
  (33%) and 19% with an adder (22%). Hard's first-try chance is 3/10/17% (5/13/17%) and
  its mean attempts 34; over seeds 1–30, four runs side by side, the median Hard puzzle
  takes 0.8 s instead of 2.8 s (worst 4.5 s instead of 7.7 s) and Medium 0.65 s instead
  of 0.86 s. Every Hard seed changes puzzle, 38 of 60 Medium and 6 of 60 Easy. The human
  paths of 169 of 240 Hard and 93 of 240 Medium puzzles take one of the two steps
  (forced-wild 202 times and forced-reach 68 on Hard). Lookahead first tried every
  forced pair in board order, which changed chains the basic pairs decided and cost a
  curated Hard puzzle its level-5 refutation, hence the basic-first order.
- Milestone builds. LinkedIn's boards read as snowballs: each number is a running total
  caught at some size, and adders step one up a notch. Splitting only active tiles
  (`milestoneBuild`) and stopping before the board is full built such boards; on a
  prototype engine, leaving cells empty raised four +2s from 3 to 22 Hard puzzles per 1000
  attempts and banning adder ladders to 38. Judged by the shipped engine over 3000
  attempts per mix, +2 +2 +2 and +2 +3 +3 gave 43 and 46 Hard puzzles per 1000 within
  `ADD_REACH` 15 and 41 and 52 with reach 25, so they keep the usual reach; 7% more had an
  empty row or column and are dropped. An attempt takes about 11 ms. In Hard, at weights
  none 11, one 3, two 3, two equal adders 2 and milestone 8, 480 seeds served 36%
  milestone puzzles, 18% without wildcards, 13% with one, 21% with two and 11% with two
  equal adders. The first-try chance is 1.6/6.6/15.2% on milestone puzzles and
  3.5/10.3/17.3% on the rest (3.0/8.5/16.9% overall); milestone boards have 12, 13 and 14
  tiles in 56, 71 and 47 puzzles, and their largest number has a median of 28 and a p90
  of 40. Mean attempts stay at 32; over seeds 1–30, four runs side by side, the median
  Hard puzzle takes 0.73 s instead of 0.76 s and the worst 2.3 s instead of 3.8 s. Every
  Hard seed changes puzzle; Easy and Medium are unchanged.
- Tiers reshuffled. Hard's limits (reasoning alone, at most three wildcards, three adders
  on milestone boards) came from fairness and speed rather than from what makes a puzzle
  hard, so that Hard became Medium unchanged (seeds 1–120 give the same puzzles, metrics
  and attempts) and the former Medium (first-try 25–70%) was dropped. The new Hard keeps
  only speed as a limit. `WILD_COUNTS.hard` draws zero to eight wildcards of any kind
  (neither build places nine on 4×4). Its milestone builds take multipliers too, with
  adders reaching 25 times what they add and odd parts 1–25 (`MILESTONE_DRAWS`). Its path
  may take search steps, and its first-try cap is 5%. Once search is allowed nearly every
  4×4 board with waste ≥ 80 has a complete path, so the first-try chance does the
  selecting and runs first. At ≤ 5% a full build qualifies on 2% (eight wildcards) to 26%
  (three) of attempts, and a milestone build on 0.1% (eight) to 7.7% (four), at 0.07–1.2 s
  a puzzle; the weights are set against those rates. Full boards with many multipliers
  reached a last tile of 458752, so `MAX_TILE` (9999) drops builds whose last tile has
  more than four digits. On some boards (all one number, or many multipliers)
  `firstTryWin` explored up to 100k states and took 7–22 s, which over 300 seeds put the
  p99 at 10.3 s and the worst at 27 s. Candidates take 400/3800/11000 states
  (p50/p90/p99), so `FIRST_TRY_BUDGET` (10000; past it `firstTryWin` returns NaN and the
  board is rejected) loses 3.4% of the boards that would qualify (20000: 1.7%). With it
  the p99 is 5.3 s and the worst 6.1 s, four runs side by side. Easy moved from waste 0–2
  to 3–40 with first-try ≥ 25%, which 9.7% of attempts meet, so the three tiers no
  longer overlap.
- +1 to +5. Adding one more wildcard to the four (+1, +4, +5, +7 or ×8; 300 Easy, 100
  Medium and 100 Hard seeds each, four runs side by side) left every tier's first-try
  chances and Easy's speed as they were and no seed fell back to `CURATED`, so like ×4
  they add variety, not difficulty. +1 and +5 cost Medium nothing (median 0.6–0.7 s
  against 0.6 s); +4 took 1.0 s and +7 1.5 s (worst 14 s). ×8 put last tiles up to 8192
  on Hard and needed 28% more attempts there. All of +1 to +5 at weight 3 each, like +2
  and +3, made adders 2.5 times as likely as multipliers, and Medium served ×2 in 8% of
  puzzles instead of 19%; with ×2 at 10 and ×4 at 5 multipliers keep their share (Medium
  21% and 11%, Hard 76% and 36%) and each adder appears in 21–27% of Medium puzzles
  (+2 and +3 were in about half each). Side by side with the four (150 Medium and 150
  Hard seeds), Medium took a median of 1.1 s against 0.9 s (worst 7.9 s against 5.8 s)
  and Hard 0.75 s against 0.68 s (worst 6.3 s against 5.2 s). Every tier's puzzle per
  seed changes.
- 4×5 on Hard. With only 4×5 drawn (40 seeds each, four runs side by side),
  candidates are harder than on 4×4: the first-try chance of boards reaching it has a
  median of 14% on Medium (22% on 4×4) and 4% on Hard (11%), and served puzzles stay in
  range (Medium 8%, Hard 1%). Medium took 2.6 s a puzzle (p90 7.1 s, worst 11 s) against
  0.5 s, so it stays 4×4. Hard took 1.0 s (worst 8.6 s) against 0.4 s and needs fewer
  attempts (63 against 127), so Hard draws 4×4 at weight 3 and 4×5 at 2 (at first 4×5
  and 5×4 at 1 each, measured below), milestone builds leave 2–4 cells empty on either
  (`MILESTONE.holes`), and
  `WILD_COUNTS.hard[20]` is weighted from rates measured there. Full 4×5 builds with six
  to eight wildcards took 65% of judging time for 9% of puzzles (16 s per puzzle with
  eight), mostly in `firstTryWin`, where one solver call could run to 50k states (14 s)
  before the budget was checked; full builds there stop at five, milestone builds carry
  six to eight at twice the weight, and `Solver.limit` makes the budget hold inside a
  call. A fresh hint at the start of a 4×5 board can explore 14k states and take 3–7 s
  in Node; the page's solver learns the stored solution, and with it the slowest hint on
  25 such puzzles took 2.0 s (p90 0.57 s), with the same steps. Hard seeds change; Easy
  and Medium give the same puzzles (seeds 1–40 compared).
- Boards never taller than wide. A 4×5 board on a phone is about 140 px shorter than a
  5×4 one, so the difficulty buttons, the board and the hint fit on screen together, and
  its cells stay over 44 px at 320 px; on a computer the board fits the same 420 px
  square at the same cell size and leaves the page shorter. So Hard draws 4×5 at the
  weight 4×5 and 5×4 had together, Easy 3×4 at the weight 3×4 and 4×3 had, and the curated
  4×3 Easy board is turned to 3×4 (orthogonal merges make it the same puzzle). Side by
  side over Hard seeds 1–150 the two took the same time (mean 0.87 s against 0.86 s,
  worst 4.1 s against 3.7 s), and Easy keeps its measures (first-try 28/47/73% over 300
  seeds). Easy seeds whose attempts drew 4×3 change (51 of the first 100); Medium's do
  not.
- Wildcard flavors. LinkedIn's daily of 21 Dec 2026 (`x2 128 1 x4/16 32 4 4/2 2 8 4/x4 2 2
  x2`) passes Hard's judge: first-try 0.34%, one search step, one plan, 4 of its 26 first
  merges winning. Hard could build it, but drawing each wildcard independently made full
  4×4 boards of four multipliers alone rare (none in 300 puzzles). With every wildcard of
  a board drawn from one flavor (150 Hard seeds each, three runs side by side), multipliers
  alone gave first-try 0.1/0.7/3.9%, 17% with at most one search step, 19% one plan and
  medians of 2.5 s a puzzle and 1.0 s for the first hint at p90; adders alone 0/0.1/2.0%,
  10%, 40%, 1.7 s and 2.1 s; mixed draws 0/0.5/3.4%, 19%, 28%, 1.6 s and 1.6 s. Pure
  flavors qualify on 2.7% of attempts against 1.2%, so `FLAVORS.hard` weighs mixed,
  multipliers and adders 9 : 2 : 2. On Easy and Medium flavors changed nothing measurable
  (boards there mix 1% and 12% of the time), so they keep independent draws and their
  seeds. Hard seeds change.

## Served puzzles after each change

With 30 seeds per tier, generated waste (p10–p90) runs 0 (Easy), 90–1459 (Medium) and
126–1562 (Hard). The first-try chance
(p10/p50/p90) is 43/71/100% on Easy, 25/38/52% on Medium and 5/13/20% on Hard, measured
before ×4; with it, Medium is unchanged over 100 seeds and Hard is 6/12/17%.
Multipliers appear in 48 of 100 Easy puzzles, 42 of 100 Medium and 23 of 30 Hard, two
of them in 16 Hard puzzles; 37 of those 131 multiplier tiles are ×4. With +2 and +3,
wildcards appear in 44 of 100 Easy puzzles (22 with an adder), 50 of 100 Medium (16)
and 19 of 30 Hard (5: three alongside a ×2, one with +2 and +3, one alone). Medium's
first-try chance is 25/42/66% and Hard's 7/13/18%. Over 120 Hard seeds, 41 puzzles
have two wildcards and 2 fall back to `CURATED`. With odd parts on adder boards, over
200 Easy, 300 Medium and 120 Hard seeds, adders appear in 37, 52 and 27 puzzles, and
27, 29 and 13 of those end on 3×2^k (24 to 1536). Medium's first-try chance is
25/37/50% and Hard's 5/13/18%, the same for adder puzzles, and 9 Hard seeds fall back
to `CURATED` (a run that only scaled boards, with identical verdicts, gave 8, so
mostly chance). With `ADD_REACH` 15, odd parts up to 7 and no common factors, adders
appear in 27, 50 and 27 puzzles of the same seeds, none with a common factor (15, 21
and 9 before), and their last tiles take 11, 10 and 11 values (8, 6 and 8 before),
with odd parts 1/3/5/7 in 9/1/6/11, 14/5/15/16 and 9/1/9/8 puzzles. Medium's
first-try chance is 25/37/58% (adder puzzles 25/28/50%) and Hard's 6/13/19%; with
300 and 800 attempts no seed falls back to `CURATED`. With two equal adders drawn on
their own, 88 of 120 Hard puzzles have wildcards, 58 two of them, 54 an adder and 36 two
adders (33 equal), and Hard's first-try chance is 8/13/18%. With `budget`, 93 have
wildcards, 66 two of them (19 a multiplier and an adder, 18 two multipliers), 55 an
adder and 29 two adders (26 equal), first-try 5/13/17%, and none falls back to `CURATED`.
With `forced-wild`, `forced-reach` and the new weights, 186 of 240 Hard puzzles have
wildcards, 139 two of them (46 a multiplier and an adder, 25 two multipliers), 138 an
adder and 68 two adders (54 equal), first-try 3/10/17%; 125 of 240 Medium puzzles have a
wildcard (46 an adder); none falls back to `CURATED`. With milestone builds, 393 of 480
Hard puzzles have wildcards: 174 are milestone boards (three adders, 12–14 tiles), 156
have two wildcards (65 a multiplier and an adder, 24 two multipliers, 67 two adders, 54
of them equal), and 348 have an adder; first-try 3/8.5/17%, none falls back to `CURATED`.
With the tiers reshuffled, over 300 Easy, 100 Medium and 300 Hard seeds, none falls back
to `CURATED`. Easy has wildcards in 39% of puzzles (two in 3%), waste 3/6/29 and
first-try 28/47/73%. Medium (the former Hard) has first-try 3/7/17% and 35% milestone
boards. Hard has none to eight wildcards (3, 10, 9, 15, 13, 18, 14, 10 and 7%), 58%
milestone boards, 68% mixing multipliers and adders (19% multipliers only, 9% adders
only), 0, 1, 2, 3 and more search steps in 7, 15, 21, 20 and 37%, first-try 0/0.6/3.7%,
a largest starting number of 32/448/2048 (p50/p90/max) and a last tile of 144/1792/8192.
With +1 to +5, over 300 seeds per tier, none falls back to `CURATED`. Easy has
wildcards in 45% of puzzles (two in 4%, an adder in 17%), waste 3/6/27 and first-try
29/50/73%. Medium has wildcards in 83% (two in 32%, three in 36%), 36% milestone boards,
10% with two equal adders on their own, each of +1 to +5 in 19–30% of puzzles, ×2 in 19%
and ×4 in 12%, and first-try 3/9/17%. Hard has none to eight wildcards (2, 7, 12, 17,
15, 16, 13, 13 and 6%), 54% milestone boards, 64% mixing multipliers and adders (20%
multipliers only, 13% adders only), each adder in 30–40% of puzzles, 0, 1, 2, 3 and
more search steps in 4, 13, 26, 20 and 37%, first-try 0/0.6/4.2%, a largest starting
number of 36/384/4096 and a last tile of 160/1792/8192.
With 4×5 and 5×4 on Hard (at 1 each), over 300 seeds none falls back to `CURATED`; 54% of
Hard puzzles are 4×5 or 5×4, none to eight wildcards end 1, 12, 13, 10, 12, 17, 15, 15 and 5%,
63% are milestone boards (72% of the 4×5 and 5×4 ones), 64% mix multipliers and adders,
first-try is 0/0.6/3.7% (4×4 0/0.9/3.8%, 4×5 and 5×4 0/0.4/3.6%), and the largest
starting number is 32/448/3072 and the last tile 152/1792/8192.
With flavors on Hard, over 300 seeds none falls back to `CURATED`; boards with three or
more wildcards mix 41% of the time and hold multipliers alone 32% and adders alone 27%;
none to eight wildcards end 3, 8, 11, 9, 12, 19, 17, 11 and 10%, 73% are milestone boards,
first-try is 0/0.5/3.9%, 21% take at most one search step, 26% have one plan (multipliers
alone 10%, adders alone 42%, mixed 36%), 13 are full 4×4 boards of three or more
multipliers alone, and a puzzle takes a median of 0.95 s (p90 3.9 s, worst 8.6 s, four
runs side by side) over 63 attempts on average.

## Hint cost and generation time

The slowest hint on a Hard path, compared with the current figures in the README. With only +2 and +3 the same seeds took 0.10 s, 0.6 s
and 2.1 s for as many states: more adder amounts cost the techniques, not the search.
With 4×5 and 5×4 the slowest takes 0.27 s (p90 1.4 s, worst 6.6 s at the start of a 4×5
board, still about 14k states); the page's solver, which learns the stored solution,
took at most 2.0 s on 25 of the 4×5 and 5×4 puzzles and 0.8 s on 35 of the 4×4 ones.

Generation time per puzzle. With the four
wildcards and the tiers just reshuffled, three or four runs side by side took 25 ms
(Easy, worst 0.24 s), 0.97 s (Medium, p90 2.9 s, worst 4.7 s of 100) and 0.70 s (Hard,
p90 2.5 s, p99 5.3 s, worst 6.1 s of 300). Before that, about 2.5–3% of 4×4 attempts qualified for
Medium and 1% for Hard (2000 and 3000 attempts: 2.5% and 0.9%), so 300 and 800 attempts
ran out about once in a thousand puzzles or less; at 400, Hard ran out on 9 of 120 seeds. In Node a puzzle then took a median of 6 ms (Easy), 0.4 s (Medium)
and 1.8 s (Hard); the p90 is 1.8 s and 4 s and the worst of 30 seeds 2.3 s and 11 s,
measured before ×4 (run side by side under the same load, ×4 did not slow it down).
With +2 and +3 the medians are 6 ms, 0.5 s and 2.4 s, the p90 1.7 s and 5.9 s, and the
worst 4.2 s (of 100 Medium seeds, one of which fell back to a curated board) and 6.8 s
(of 30 Hard). With odd parts on adder boards (seven runs side by side, so slower) the
medians are 5 ms, 0.6 s and 2.8 s, the p90 2.0 s and 7.5 s, and the worst 5.7 s (of
300 Medium) and 13.4 s (of 120 Hard). With `ADD_REACH` 15 and 800 Hard attempts (seven
runs side by side again) the medians are 5 ms, 0.7 s and 2.4 s, the p90 2.4 s and 10 s,
and the worst 11 s and 34 s (681 attempts); one at a time, the worst of the check's 8
Hard seeds takes 10.5 s.
