# Sleigh Express

A 3D first-person flight over Christmas districts, each ending in a boss, over four
nights: three of five districts that each end on a great boss in an arena of its own,
then a final night of fights only.

```text
games/sleigh.html            Page: canvases, overlay, full-screen pause menu, How to play
js/games/sleigh/world.js     Simulation: stages, nights, health, rings, obstacles, scoring (no DOM)
js/games/sleigh/bosses.js    The bosses: weak points and attacks (no DOM)
js/games/sleigh/nights.js    How far a player has come: open nights, starting points, achievements (no DOM)
js/games/sleigh/models.js    Low-poly models (houses, birds, aircraft, people, bosses)
js/games/sleigh/gl.js        WebGL renderer (fog, see-through effects, boss debris)
js/games/sleigh/sound.js     Sound effects and the sleigh bells
js/games/sleigh/game.js      Page entry: input, HUD, sky and arcade-shell wiring
tools/sleigh/rules-check.js  Rules, bosses, survival and balance with bots (Node)
```

## How it works

### The view, lessons, camera and controls

`games/sleigh.html` uses the arcade shell. It is 3D and first person. The sleigh hits
as almost a point (`HALF_W`, `HALF_H`) and the camera sits right there, so whatever
crosses the middle of the view hits and nothing else does; everything that can hurt
has a real size of its own. Anything that will hit within `THREAT_AHEAD` seconds if the sleigh holds
course gets red corners (birds, aircraft, boss attacks, towers, roofs), so
the hitbox never has to be guessed; model sizes match their collision shapes, and
where they differ the collision is the smaller. Walls meant to be flown around
rather than through (soldiers shoulder to shoulder, the teddy's block wall) leave
slits narrower than even that point. The reindeer is drawn lower in this view
(`DEER_DROP`) so its antlers peek in at the bottom, dimmed and a little see-through
(`DEER_DIM`, `DEER_ALPHA` in `gl.js`, drawn last with its depth first so only its
nearest surface shows; its nose's glow dims too): players took it for what gets hit, so a coral diamond the
size of the hit box marks the sleigh's place at the middle of the view
(`drawSelf`). The diamond answers what happens to the sleigh, so players learn that
it alone is what gets hit: red and beating while something is about to hit (whatever
has red corners), a red burst when something does, a white glint when something just
misses. Players also took the rings for things to click on, so every night, until
`TAUGHT` presents have been thrown well, each ring says under it that a click (or
tap) anywhere throws: a returning player who has forgotten is reminded too, and a
sure hand has it gone in seconds. Beyond that, the first time each thing comes up the
night stops on it like a slide (`lesson` in `game.js`): the whole picture holds still,
the view dims but for what it is about (ringed in gold), and an arrow points there
from a card of a few words; a click, tap or throw key goes on, and that press throws
nothing (one in a slide's first `LESSON_READ` is ignored, so a throw already on its way
does not skip it). The lessons, in the order they can come: steering (a stick swinging
round the middle; a finger on touch) and the diamond being the sleigh, after
`LESSON_MOVE` of flight; red corners, on the first thing `LESSON_THREAT` from hitting;
throwing (anywhere throws, then white, green, gold and rainbow, then too early) on the
first ring of any kind well in view with time left to try it (a chimney's, a heart's or
a boss's: a night started at a boss meets a boss's first), so no other lesson leans on
it having come first; the presents bar just after the first delivery; the heart and the
boss on their first rings after that (the boss then its bar); health just after the
first knock. Steering comes first and lessons come at least `LESSON_GAP` of flight
apart. Each is its own flag, kept on the device (`learn` in the game's prefs, the ones
still to show) and cleared once its last slide is done, so one cut short by leaving the
night still comes next time. Everyone starts with them all, returning players
included; a Tutorial tick on the start and results screens (ticked while any are left)
sets them all again, or clears them. The slide's words also go to a hidden live region
for screen readers. At a
district's end and when the night is over the camera swings out to show Santa, from
the first of a few viewpoints with a clear line to him, with a little fill light on
the sleigh, then returns (the results wait for it). Every night opens out there too:
the start screen shows Santa, and from take-off the camera drifts in on him for
`OPEN_HOLD`, then swings into his seat. The opening is a pure animation (`opening` in
`game.js`): the simulation does not step and the sleigh cannot be steered, so
nobody can sneak it somewhere unseen; it flies only once the view is in his seat
(the picture's own clock, `clock()`, keeps the bob and the stars going meanwhile). A
click, tap or throw key skips to the swing. The sleigh flies forward on its own; the player
steers it like a stick (`input.steer`): it flies toward the pointer, faster the
further from the middle past a small dead zone (`DEAD` in `game.js`), at full speed from
`FULL` out (sooner for the mouse than for a finger's drag), and keys or a touch drag do
the same. Full speed is `DRIFT` across and 0.85 of it up and down, reached quickly
(`ACCEL`); the checks' bots fly by `input.aim` at the speed they were measured at
(`AIM_DRIFT`), a little slower, so their measures stay comparable. The mouse counts
anywhere on the page, measured against the stage (past its edge is full
deflection), and while flying a click anywhere but on a control throws, so a hand
that strays off the stage in a tight spot keeps steering and throwing. A frosty glow on the
side of the view and a small map in the lower right show the edges of the flying box.
On touch screens the first finger down steers and a quick tap with it throws as it
lifts; any other finger throws the moment it touches, anywhere, so a second thumb
times throws exactly while the first steers. The HUD shrinks on narrow stages, and
popups are kept inside the view. A knock flashes red, shakes the view and jolts the
health bar, which keeps the lost piece pale for a moment before it drains; health won
back glows pink and the heart beside the bar swells. A present landing on a
boss makes it flash white, recoil and shudder (`BOSS_HIT`), harder for a harder hit,
and its bar keeps the lost piece pale for a moment before it drains. Phones play full screen: from a run's start the stage covers the page in the
phone's own orientation (the browser's bars hidden where it allows), with a pause
button in the top right and the district under the presents bar. The pause menu
offers restart, sound and leaving full screen; Back leaves it too, pausing, and
resuming or flying again returns to it. Every screen sees as much as the computer's
stage does (`AREA` in `js/games/sleigh/gl.js`), shaped to its own: a wide phone sees
more across and less up and down, a tall one the other way round (up to `MAX_FOV`).
The night has no clock on screen: the sky tells the time, darkest at dusk and
brightening toward dawn.

### Districts, the presents bar, health and hearts

Each of the first three nights is five stages (countryside, forest village, town,
city, downtown at dawn), each a district flown until its presents are delivered,
followed by a boss that stays until beaten; after the fifth's comes the night's great
boss in its own arena (the nights, their routes and arenas are described below). Each delivery fills the district's bar (`run.fill`) by its grade
(`FILL`: green 1, gold 1.5, rainbow 2) toward its `quota` (20 for every district on the
first night, 25 on the second and 30 on the third, set per night and district in
`NIGHTS`; `quotaOf`), so the truer the throws the
sooner the sleigh is through: about 45 s a district for a sure hand, a minute for a
casual one; one that never delivers never gets on. The bar shows top right, a gift
and a gold bar mirroring health. The sleigh has a health bar (`HP`): each knock takes
`DAMAGE` by what did it, bigger things more and a typical one a little under a third of
the bar, the same for every boss (later ones are harder to dodge, not harder hitting).
Health comes back only from hearts: one after each district is delivered and after each
beaten boss but the night's last (ten a night of districts), floating big ahead of the sleigh with a ring
of its own (`rest`, `run.mend`, `mendLock`). A district delivered is shown as a boss
beaten is: the camera swings out to Santa, nothing can hurt the sleigh for `SHOWN`,
and the sky ahead is cleared all the way out (`clearAhead` to `AHEAD`), so nothing left
over from a district already done can knock it. The heart is summoned only once the view
is back (`at`, after `shownUntil`): it rushes in from `MEND_FAR` beyond its place over
`MEND_ARRIVE` with a fading trail, sparkles and a chime as it arrives (`heartIn`), and
its ring lights `MEND_LIGHT` later. What it heals goes by the ring's grade
(`MEND`: 20, 30, 45). A heart waits as long as it is left alone, but gets one throw:
one too early, too late (just after its ring ran out) or stopped sends it flying away
(`gone`, for `MEND_GONE`) with nothing given back, and the way on opens all the same.
The night's first heart (`retry`, the first `rest` of the run) forgives a miss: its ring
starts over. Left alone
it keeps pace and relights. Meanwhile the sky is calm (nothing new flying, no rings),
the ground ahead open (but a district whose boss fights over it, as the city under the
black sleigh, carries on), and the way on waits until the heart is taken (`onward`):
once a district's fights are done straight into the next district, otherwise to the
next fight, `MEND_AFTER` (2.5 s) later and, over open ground, not before the sleigh is
over it with no house left in the way (`openFrom`), since the district's last houses
run on for a few seconds after the bar fills; a fight in an arena comes through a
whiteout instead (below). Starting at a boss skips the district and its heart. There
is no score: the page keeps each night's starting points and the achievements, so
most players fall somewhere in the night and only a sharp pilot sees the dawn.

### The flying band and what flies in it

The flying band (`band()`) rises with each district's rooftops (`lift` per stage),
so taller buildings do not squeeze the room to fly; in the city and downtown it is as
if the ground fell away, under blocks tall enough to read as high-rises. Nothing makes one height a
haven: flying things spread evenly over the whole band and a little past its edges
(each by its own reach, `airX` / `airY`, and boss volleys likewise, with more pieces
to match), giant pines, spires and towers reach its top. Parked without
dodging, the sleigh is hit about as often at any height above the roofs (the floor,
skimming them, is the worst) and at the band's sides as in its middle, leaving out
what is aimed at it; the check prints both profiles, and `--stages` how often a sleigh
that never moves is hit. Full-height
blockers are few; birds and aircraft carry most of the dodging (a share of them,
the district's `aimed`, come straight at where the sleigh is as they appear, so flying
on without dodging never lasts; flocks fly at the sleigh rather than hang still; murmurations, great clouds of starlings, have to be
flown around and skeins, long lines of geese, over or under), and the village, with
nothing tall to weave around, has the most birds. From the forest on, people on house
roofs, at high-rise windows and on their roofs, up decorated giant pines, and partway
up spires, towers and masts (the district's `throwers` chance) each throw once as the
sleigh comes within `THROW_AT`: `THROW_BALLS` small snowballs tossed straight up,
scattered up to `THROW_SPREAD` either side of the thrower and up the band, paying no
mind to the sleigh, so they reach a little past the band's edges too. Each rises for
`THROW_RISE`, hangs almost still for `THROW_HANG`, then falls, all where it was tossed
along the route, so it is usually hanging in the band when the sleigh gets there,
and the red corners mark it. Thrown snowballs wear a faint warm halo and the falling
snow is small and faint, so the two never get mixed up. The throwers rock their arm
back with a snowball ready, throw, then wave for as long as they are in sight: one
on a roof hops as it waves; one at a window or up a post (`cling`) holds on like a
workman, one hand reaching across to its hold (`hold`), leaning out a little and
waving with the other.

### Throwing and rings

Aiming is automatic and needs no steering, so the pointer is only for dodging: a
present flies straight to the ring's target unless something hard is in the way
(`blockedAt`): a building other than the target's own, a tower, spire, mast or giant
pine, or the dragon's burning beam (no other boss attack). The ring turns grey while
the way is blocked, and a present thrown then stops there and counts as a miss.
A chimney in view picks up a ring only as
it comes into range far ahead (`LEAD`, 1.55 s before its perfect moment, at any
speed), one at a time and only `RING_GAP` after the last, so rings come now and then
and firing never conjures a new target; only the district's own houses get one, not those
of the district before, still coming by for some seconds after a boss that fought over
them, so a new bar never starts filling before its district is reached; one out of view is marked by an arrow at the
edge. Green delivers, gold (`PERFECT_T`) is worth half again, on a chimney and on a
boss alike, and rainbow (`RAINBOW_T`, about four times tighter, at the very moment) is
worth double; each hit says which ("Hit", "Perfect", "Bullseye"); in the rainbow
instant the ring turns into a whole colour wheel,
and a rainbow hit bursts one outward from the target. A present lands right on target on gold or rainbow, a touch
off on green, and well off when early, or late (`LATE`, just after the ring ran out),
which are misses. A miss leaves the ring running but reloads for
`MISS_COOLDOWN` per miss in a row (up to `MISS_MAX`), shown as a red arc; a hit
reloads quickly and resets that, and a throw with no ring at all costs nothing (a
stray tap). Holding the button down throws early at every ring as it appears and so
delivers next to nothing. During a boss the ring is on its lit weak point.

### How things move, and the bosses' attacks

Everything that moves comes straight down the route (birds, planes, boss attacks)
or hangs still; nothing slides sideways or up and down, because judging a sideways
mover's depth is unreliable. The exceptions: the ice dragon's twisters (across only)
and its lunge drift a little after the sleigh, and its wisps steer after it, all only
until close, then go straight on; its beam swings after the sleigh, slower than the
sleigh can fly; tossed snowballs rise, hang and fall in place, on a path fixed as
they leave the hand. Pillars and boss
volleys always leave a way through, and smoking chimneys get no ring; their smoke,
right up the band, costs no health but clouds the view (grey puffs over the world,
under the marks) while the sleigh is in it and for `SMOKE_HAZE` after. A beaten boss takes everything it threw down with it, nothing can hurt the
sleigh for `SHOWN` seconds while the camera looks back at Santa, and the stretch it
flies meanwhile and a little beyond is cleared of towers, masts, smoke and throwers
(`clearAhead`), so nothing lies in wait when the view comes back. Each boss has its own
attacks: the snowman heaves six snowballs of all sizes at a time (one at the sleigh
once it is hurt); the nutcracker sends rows of soldiers shoulder to shoulder, taller
than the band, at uneven intervals, each with two openings `OPENING` across anywhere
along it (at least one soldier between them, all `SOLDIER_STEP` apart: the second
opening shifts up to half a step to fit them), each row's first gap no further from
the last row's first (while that row is still coming) than `SIDESTEP` covers in the
time between them, and its second near the last row's second when it can be; the
wind-up teddy
never repeats a trick twice in a row: aimed blocks (its eyes glow and red brackets
close in on the flight mark, then block after block flies at where the sleigh is as
each is thrown, slower than its other throws, `AIMED_CLOSING`; toy blocks still, but
red with a candy-striped face and a big gold star on each, turned face-on, so they
stand apart from the plain-coloured blocks), a scatter of blocks, block columns, and
two rails of blocks right across the band, each on its own, now and then the rails
right behind the columns (`stacks`, `RAILS_AFTER`). Columns and rails stand on a grid of whole blocks
whose outermost columns and rows sit astride the band's edges, half in and half out,
so one at an edge never looks like it leaves room beyond it; columns are whole blocks
tall and rails whole blocks long. A wall of separate blocks with three 2×2 openings
that never touch and never sit at the band's edge is kept for a stronger teddy (only
a bear given `walls` throws it; the first night's does not); since it hides much of the
view and pins the way through, it comes alone: it waits until what came before will be
past the sleigh `WALL_CALM` before it gets there, and nothing more is thrown until it
has; the black sleigh, drawn and hitting
at `RIVAL_SCALE`, races over the city, its towers and smoke still standing
(`field: 'city'`), throws coal in small handfuls several times a second (closing at
`COAL_CLOSING`, slower than other volleys since it flies closer, at `RIVAL_DIST`), releases crows, and every few seconds lines up with a
warning and either fires a stream of presents, each at where the sleigh is as
it leaves, or, less often, charges back along the route at `CHARGE_SPEED`, quick
but warned; none of the city's own birds or aircraft come meanwhile (nor during any
fight). After downtown's flight the mech snowman (`mechSnowman`) fights over open
ground: a snowman still (white balls, top hat, scarf, carrot, smile) but built like a
model kit, its balls cut in a few flat facets that catch the light with light showing
through their seams (the snowman's own balls are finely rounded, for contrast); what is
machine goes with what it does: a jet where its drift would be, lens eyes, lamps for
buttons, a power core where belly meets chest and arms ending in cannons. It hovers `MECH_HOVER` under the band so its
body stands across the band at downtown's height, swaying side to side. It takes turns
(calm spells between) between a grid barrage, machined snowballs (`ironball`, white and
faceted like it, light showing through seams round and over them) on every other point
of a checkerboard drawn afresh for each barrage (`gridWave`: true squares of any size
from `GRID_CELL[0]` to `GRID_CELL[1]` across, shifted anywhere, spread a square past the
band on every side so it covers the band whole), the balls `GRID_FILL` of a square's side, closing at
`GRID_CLOSING`; two waves, three once hurt, each on the points the last left empty and
`GRID_CLEAR` clear of it as they reach the sleigh (the gap allowing for how thick they
are), so the way through is to step across to a neighbouring point as each comes, and
no spot is safe barrage after barrage; and a sweep, a line of them `SWEEP_STEP` apart
(`SWEEP_R`, too close to slip between): a column up the whole band sliding across,
either way, at `SWEEP_SPEED` (`glide`) as it closes in at `SWEEP_CLOSING`, to end up
where it was aimed (`end`), anywhere across the band (once hurt, another from the other
side `SWEEP_AGAIN` after it, never at the same moment). The ice dragon at dawn, the hardest, has two bars of health (`first`, then
`hp`; the boss bar shows the one to come as a thin cyan line). On both it throws wing
slashes, one at a time rather than in volleys (`SLASH_EVERY`, more often on the
first): each a glowing blade of ice (`SLASH_W` either side of its line) flashed from a
wing that flies down the route at a steady pace in sight all the way, closing at
`SLASH_CLOSING`, along a line not aimed at the sleigh but anywhere up to `SLASH_NEAR`
from where it was as it left, evenly (so only now and then right through it), never
along the way it was flying, and so long (`SLASH_LEN` either way) that its ends are
never in view. Its cut
lingers `SLASH_LINGER` where the blade passed (a `trail` behind it), so crossing the
line just after it goes by hurts too; the view shows the lingering cut as a thin bright
line across it, drawn like the other marks. On the
first bar slashes never share the way with twisters: they come only in the calm spells
(`CALM`) after the last twister has passed or the lunge is back, and a twister waits
for the last blade. On the first bar it takes turns (never two lunges
running) between ice twisters (`TWISTER_HALF` across, from the ground to far above the
band, `TWISTER_TOP`, so their tops stay out of view; a couple in a row, each set down
near where the sleigh is and coming straight on)
and a lunge (a warning with its
wings folded, then a rush at `LUNGE_SPEED`, faster than the black sleigh's charge,
steering after the sleigh at up to `LUNGE_TURN` until `LUNGE_COMMIT` away), with a
thin stream of icicles (`ICICLE_FIRST` a second) between and through them; a little
harder than the black sleigh. When that bar runs out, what it threw goes down, it
rests `BAR_REST` and glows brighter, and its second bar fills: no blaze of light as the
phoenix's, but it rears up for `RAGE` (gl.js), leaning back with its wings spread, and
roars, a deep swell and a roar that rises (a knock's sound falls) with ice ringing after,
and its eyes burn red from then on. Neither great boss's change of bar shakes the view,
tints it or thuds, so it is never taken for a knock. On the second it spits a
steady stream of glowing
icicles (`ICICLE_RATE` a second; `ICICLE_HALF` round, drawn as faceted spikes of glowing
ice with crystals splaying from their backs, `icicle` in `models.js`), sends wisps one at a time (`WISP_EVERY` apart), and
every `BEAM_EVERY` takes aim for `BEAM_AIM` (cyan brackets; frost gathers in its
mouth and rings run down the line, quicker and tighter as it nears) and breathes a
turning cyan beam of ice for a few seconds that swings after the sleigh, while `SHAFTS` thinner lilac
shafts burn where they were fixed at the warning (lilac brackets) and never move.
The first night's bosses rise gently rather than steeply, and it ends gentler: the
snowman throws fewer snowballs (of a wider range of sizes), from further off, a little
less often; the nutcracker's rows leave two wide openings, a little more often; the
teddy throws fewer, smaller, slower aimed blocks, picks that trick less often and
throws no wall; the black sleigh's handfuls of coal are small and its presents slower;
the dragon's first bar has a thin stream of icicles, rare slashes, longer calm spells,
twisters that come straight on (often one at a time, `TWISTER_PAIR`) and a slightly
slower lunge that turns after the sleigh more slowly, and its second thinner icicles,
rarer wisps, beams and slashes, three fixed shafts (a little thicker) and a beam a
little thicker that swings after the sleigh more slowly. Its districts' flying things
come `FLIGHT[1]` times further apart than listed, and the later districts further
still (`EASE1`), with as many fewer snowball throwers. The dragon still presses hardest of the
night's bosses.
No birds or aircraft come during the other bosses' fights.

### The nights and their routes

There are four nights (`NIGHTS` in `world.js`, `create(seed, night, { preview })`,
`run.night`). Each lists its fights in order (`route`; the run's `run.route`, with
`run.fight` the one under way or to come): the boss (`boss`, a kind in `bosses.js`)
under its own name (`name`, shown on its bar and banner), the district it comes after
(`stage`), whether it fights over that district (`over`: its houses and towers go on,
but none of its birds) or over open ground, an arena of its own (`arena`), its health
(`hp`, `first` for a first bar), and whether it is still being built (`wip`). The first
three nights fly the five districts and end on a great boss after the fifth district's
boss; the last (`final`) has no districts, only its fights, each in its arena:

| Night | Mood | Fights (`over`: in the district; else open ground) | Great boss and arena |
|---|---|---|---|
| 1 | clear, dusk to dawn | snowman, nutcracker regiment, wind-up teddy, black sleigh (over the city), mech snowman | ice dragon, frozen lake |
| 2 | aurora | bird squad (over the countryside), Yule Cat (over the forest village), gingerbread man, mech soldier squad, mech bird squad | Frost Phoenix, ice crystal canyon |
| 3 | blizzard | treant, Krampus, raging Yule Cat (over the town), mech teddy, mech sleigh (over downtown) | Ice Fae, ice palace |
| final | aurora, North Pole | Santa No. 2, then (summoned) the first three nights' great bosses made stronger, under names of their own (Hoarfrost Dragon, Crystal Phoenix, Blizzard Fae), then Mad Santa No. 2 | all at the North Pole |

A boss still being built has another standing in for it under its name ("(in the
works)" beside it), and only a `preview` run meets it (administrators and VIPs:
`insider` on the page); anyone else's route skips it (`routeOf`). The first and second
nights are all built; of the third Krampus and the raging Yule Cat are so far, and the final night is
all stand-ins. The ice palace (`palaceTile` in `models.js`, tiles fixed to the ground
like the canyon's): a floor of polished ice in pale checks with a deep blue runner edged
in silver down the middle, colonnades of tall six-sided ice columns on plinths under
crystal capitals from `PALACE_IN` out, joined by arches, a wall of ice behind with tall
glowing windows, braziers of blue fire along the runner, crystal statues now and then and
chandeliers of hanging crystals high over the hall; its spires of ice rise pale on the
horizon, tips glowing (`drawSpires` in `game.js`). The North Pole (`northPoleTile`):
packed snow with a road of glazed ice down the middle, lined `POLE_LAMP` out with
candy-cane lamp posts whose lanterns light the snow warm, then from `POLE_IN` out Santa's
village, elves' cottages in red, green and cream under heavy snow with lit windows,
wreaths and chimneys, now and then a toy workshop (a long hall under a sawtooth roof,
striped smokestacks, a gold gear over its doors), giant decorated trees, heaps of
presents and candy-cane fences, low snowy hills behind, and on some stretches a great
candy-cane arch hung with lights over the road, well above the band; on the horizon,
Santa's castle with its windows lit and the striped Pole itself, a golden ball glowing on
top (`drawPole`). Neither has anything loose on it (`arenaChunk`). Each night's table (`NIGHTS`) is the
one place for its numbers: each district's presents bar and speed (`districts`: `quota`,
`speed`) and each fight's health and speed (`hp`, and `first` for a boss with two bars;
`speed`). The sleigh eases toward the district's speed while it is delivered and the
fight's once it starts (`speedOf`), and holds its speed while a heart waits. Districts
fly a step quicker on each later night; each fight has its own speed, chosen for what
it throws: only what stands on the ground (houses, pillars, the mech soldiers' towers)
comes on at the sleigh's speed, so a fight among such things is flown slower, while
everything a boss throws closes at its own speed whatever the sleigh's (there the speed
moves only the scenery). Presents bars and speeds:

| Night | Districts (quota; speeds) | Fights' speeds, in order |
|---|---|---|
| 1 | 20; 18, 20, 22.5, 24.5, 27 | 16, 18, 19, 26, 21, dragon 18 |
| 2 | 25; 19, 21, 23.5, 25.5, 28 | 17, 16, 20, 16, 22, phoenix 20 |
| 3 | 30; 20, 22, 24.5, 26.5, 29 | 18, 18, 18, 20, 26, ice fae 20 |
| final | none | 24, 20, 22, 22, 26 |

### Boss distance, size and health

Each boss keeps its distance ahead (`dist`), and is drawn and hits at its own scale
(`scale`; a few have their own constant): the snowman and the mech snowman 65 (1.1 and
1.18), the nutcracker regiment 58 (1.25), the black sleigh 52, the ice dragon 60 (1.2,
its mouth, wings and lunge reach scaled with it), the bird squad 51 swaying 3 either way
(`SQUAD_SWAY`), the gingerbread man 48 (1.35), the Frost Phoenix 57, Krampus 53 (1.25),
the mech soldier squad 58 and the Yule Cat 46. Health:

| Night | Fights' health, in order |
|---|---|
| 1 | 16, 24, 28, 22, 28, dragon 22 / 22 |
| 2 | 28, 30, 26, 28, 32, phoenix 24 / 24 |
| 3 | 31, 34, 34, 36, 32, ice fae 20 / 20 |
| final | 30, 32 / 32, 32 / 32, 26 / 26, 60 |

### Scenery and each night's look

Open ground keeps its district's look at a distance (`placeScenery`): its houses, the
town's churches and the city's towers, or the forest's pines, set back `SCENERY`
either side, no smoke and no one on them, so a fight downtown at dawn is over a wide
empty plaza with downtown's blocks along both sides. A great boss's arena
(`ARENAS`, each with its band height `lift`) is reached through a whiteout: as its
fight's heart is taken (`onward`, `enterArena`, an `arena` event) the screen whitens
for `ARENA_SWAP`, at its height the world ahead is swapped for the arena's
(`swapArena`: the band at the arena's height, the sleigh kept at its place in it) and
the arena's name comes up as it clears, the boss `ARENA_AFTER` later. A start at a
fight in an arena starts there. The frozen lake (`lakeTile` in `models.js`, tiles fixed
to the ground so it slides by) is ice in patches of a few close blues (warmer where the dawn falls on it) with the
dawn's reflection scattered over it in glints and patches of all lengths, warmest and
thickest in one broad stretch (never a line, which looked like a road), drifts of
snow, cracks that wander and branch, bubbles frozen in it, and at either side a low,
lumpy bank of snow with dry reeds at its foot; beyond, a thick pine wood of all sizes,
a few tall ones standing out (`arenaChunk`). The ice crystal canyon (`canyonTile`, in
three variants taken in turn) is a floor of packed snow with a frozen stream glinting
down its middle, walled in from `CANYON_IN` out on both sides by cliffs of tall
hexagonal ice columns with pointed tips (a few glowing cyan), in rows rising behind one
another; a frozen waterfall or two spills down each face (bulging sheets of pale ice,
icicles along the lip, a heap of ice at the foot) and clusters of glowing crystals stand
at the cliffs' feet. Nothing grows in it (`arenaChunk` places nothing); the cliffs are
only drawn, well outside the band.

Each night's look (`MOODS` in `game.js`): the first is clear, darkest at dusk and
brightening toward dawn; the second and the final under the aurora (curtains of green,
cyan and violet waving across the upper sky, fading toward dawn), which suits the
second's gentler bosses and the phoenix's frost-fire; the third a blizzard (a grey sky,
the stars and moon hidden, snow driven in streaks along the wind, closer fog), for its
fiercer ones and the Ice Fae. Later nights' districts are thicker with flying things: they come
`FLIGHT[night]` times as far apart as listed (1.12, 0.9, 0.8; snowball throwers as
many times rarer), with a share `AIMED[night]` more of them aimed at the sleigh.

### How the second night is balanced

The second night is measured against two fair players together, a calm one and a
hurried one (`calm` and `hurried` in the check): both quick to react and steady of hand,
so an attack that is rare but hard to dodge counts for as much as it should, rather than
one that is easy but comes often. Even so the bots read some attacks far better than a
person does and some far worse, so the numbers were set from how hard each boss felt in
play (a climb from the bird squad, the playful Yule Cat, the gingerbread man and the
mech soldier squad to the mech bird squad and the phoenix), not from one curve in hits
a minute: about 1.9 (bird squad), 1.05 (Yule Cat), 2.6 (gingerbread man), 6.2 (mech
soldier squad), 9.9 (mech bird squad), and 1.9 and 2.2 on the phoenix's two bars (120
seeds). The bird squads, the mech soldier squad and the gingerbread man were made
harder and the phoenix and the Yule Cat gentler on request, from play, so the order of
these numbers no longer follows how hard each felt: the bots find the many small threats of the bird squads
and the mech soldiers much harder, and the phoenix's sweeping moves much easier, than a
person does. These numbers are only reported (`--night2` prints the whole route against
both, stand-ins included): thirty seeds of a gentle boss come to a few dozen hits, so any
small change swings them by a fifth or more, and the feel in play decides. What the
check holds every second-night boss to (`STRONG` in the check), once built or made
stronger for it, is that a sleigh that never moves, parked at any of five spots over the
band (`STILL_SPOTS`, ten seeds each), is hit at least `STILL_FLOOR` (10) times a minute
over them all and `SPOT_FLOOR` (8) at each one, so standing still is never the answer and
no one corner is a haven (all of them sit between about 11 and 25). The first night's
balance is still judged with the casual and sloppy dodgers.

### The Frost Phoenix

The Frost Phoenix (`icebird`) hovers high and sways, drawn and hitting at
`BIRD_SCALE`: wings spread wide facing forward, crystal spikes along their leading edges
and a tall one at each wrist, long sharp primaries; a hooked gold beak, stern brows over
glowing eyes and a crown of ice spikes behind a crest of three long plumes; and a fan
of tail plumes rising behind it like a halo (so they show from in front), its feathers
running from ice white to cyan and violet frost-fire at the tips. It has two bars;
when the first runs out it is reborn without a word: it swells and blazes with light
for `REBIRTH` (gl.js) as a ring of light spreads out from it, in a shower of violet and
white, and from then on it wears more: a floating crown of crystals, a gem on its
breast, an outer fan of nine longer gold- and violet-eyed plumes (`iceBirdReborn`) and
frost-fire licking on past its wingtips (`birdWingFlare`), glowing brighter. Nothing it
throws is aimed and it never charges: each move covers the whole band and leaves a way
through that has to be read. In turn, never the same twice running (weighted by
`BIRD_MOVES`) and with calm spells between (`BIRD_CALM`, per bar), each reaching the
sleigh only once the last has gone by:
a frost-fire pinwheel, `PIN_LAYERS` layers `PIN_EVERY` apart, each of `PIN_SPOKES`
spokes (more once reborn; `spoke`, `line` hazards `PIN_W` either side, from where it is
out past the band, evenly round, closing at `PIN_CLOSING`), each layer turned `PIN_TURN`
on from the last, one way or the other, so where they pass the sleigh the spokes sweep
round and the way through is to keep in a gap as it turns (drawn see-through, an icy
cyan beam in a violet glow, clear as it comes near and faint further off, so the layers
behind show the way it will turn without crowding the view); a crystal curtain,
`CURTAIN_WAVES` walls (`curtain`, boxes taller than the band from `-CURTAIN_SPAN` to
`CURTAIN_SPAN` but for one opening inside the band, the first within `CURTAIN_NEAR`
across of the sleigh) `CURTAIN_EVERY` apart, each opening as wide as its place in the
curtain has it (`curtainWidth`: `CURTAIN_GAP[0]` at the way in, easing to `CURTAIN_GAP[1]`
at the wall about `CURTAIN_NARROW` of the way along, then slowly out to `CURTAIN_GAP[2]`
at the last), the openings following
a gentle curve (`curtainPath`: a stretch of a sine wave `CURTAIN_BEND` high, its slope
never more than `CURTAIN_DRIFT` a second, turning back at most once, kept inside the
band), so the way through sweeps across and has to be followed (drawn as sparse falling
crystals on a frosted see-through sheet, with a glowing post at each side of the
opening); once reborn, frost comets (`COMET_VOLLEYS` volleys: it rears back, glowing
brighter for `COMET_WARN`, with no marks on the screen, having picked `COMETS` spots
anywhere in the band without regard to the sleigh and `COMET_APART` apart, then crystals
of `COMET_R` (`comet`, each
trailing a long violet tail behind its cyan one, three bright shards circling it) fly at
them, closing at `COMET_CLOSING`, `COMET_AGAIN` between volleys); or `FANS` sweeps of `FAN_FEATHERS` big ice feathers (`FEATHER_R`, drawn face
on and pointing the way they fly, with a soft glow about as big as what hits) landing
`FAN_GAP` apart along lines right across the band (flat, standing or slanted, never the
same way twice running) through anywhere in it, not at the sleigh, closing slowly
(`FAN_CLOSING`). Throughout, glowing icicles (`crystal`, `CRYSTAL_R`; drawn as shards of
frost-fire, `phoenixShard`: slender six-sided crystals pointed at both ends, barbs swept
back from the tail like a feather's, pointing the way they drift, so they read apart from
the dragon's; each with a fine streak of light tapering back behind it) drift in from any
side (`RAIN_DRIFT` across over their way) to cross the band anywhere (`RAIN_RATE`, per
bar, thicker once reborn, when they wear a faint violet halo): each picks its spot evenly over the band and a margin round it, so
every spot is as likely as any other (checked: each half, side to side and top to
bottom, gets about half). Feathers and icicles are `glide` hazards, flying a straight
slant. On the first night it crosses the far sky partway through the countryside
(`CAMEO` in `game.js`), a glimpse of what is to come.

### The bird squad

The bird squad (`birds`), first on the second night, fights over the countryside (none
of the district's birds about): its leader, a great golden eagle found nowhere else
(`eagle` in `models.js`: plump and friendly, in the other birds' simple shapes, with round
amber eyes, a red scarf and a crown of holly; stern in metal, under heavy brows), with a pair
of every one of the districts' birds about it, one either side (`SQUAD`: owls on top,
`OWL_AT`, then sparrows, starlings, crows and geese), in formation and each bobbing and
flapping on its own (the eagle as a big bird flies, `wingbeat` in `gl.js`: its wing is in two
parts, `eagleWing`, hinged at the shoulder and the wrist; the downstroke quick, the wing
stretched, its tip bent up and the body lifted; the upstroke slower, folded at the wrist, the
tip trailing and the body sinking; now harder, now easier, but never still, as it keeps its
distance and a glide looked like a frozen picture; its tips stay clear of the
birds beside it), the whole squad swaying
nearer and further (`SQUAD_SWAY`); its weak points are the eagle's crown and breast and
the two sparrows (`SQUAD_WEAK`). Each of its moves is one kind of bird's, played as that
bird would. In turn, never the same twice running (weighted by `SQUAD_MOVES`,
`SQUAD_COUNT` of each, the more once hurt, one at a time `SQUAD_AGAIN` apart: two at the
very same moment could leave no way out), its moves following one another by when they
reach the sleigh rather than when they are let go (`squad`, shared with the mech bird
squad): each is planned as soon as the one before has begun and set off so that its first
gets here `SQUAD_GAP` after the last of the one before will have gone by (`squadFirst`,
`squadLast`, `squadSpan`; a slow one is let go while the one before is still being sent),
held back if what is already flying would still be passing (`squadClear`), and kept to
its own cadence however the frames fall, so no two moves ever arrive together, none
needs another to bridge it, and there is no lull (what each lets go carries its move's
number, `run`, for the check):
- murmurations of starlings, a run of small clouds of `CLOUD_BIRDS` each (`squadbird`
  drawn as `starling`: glossy blue-black, white-speckled, a yellow beak; each a `weave`
  fluttering `CLOUD_SWAY` about its own place in an ellipse `CLOUD_RX` by `CLOUD_RY`,
  spread `CLOUD_DEPTH` deep), each from the other side from the last, each drifting
  across the band at `CLOUD_DRIFT` (the middle of each bird's weave a `drift`) as it
  closes, arriving anywhere in the band, so the way out is away from where each is
  heading; every `SPARROW_EVERY`-th of the run is instead a little flock of sparrows as
  the districts' are (`sparrows`: `SPARROW_FLOCK` of them, `SPARROW_R` round, packed
  within `SPARROW_SPREAD` of their middle, all at one pace) flying in from `SQUAD_FAR`,
  from anywhere across, straight at where the sleigh is as they set off, arriving in
  `SPARROW_TIME`: dodge the darting flocks while keeping clear of the drifting clouds;
- V formations of geese (`squadbird`), `V_BIRDS` each, the point anywhere in the band or
  up to `V_MARGIN` outside it, every spot as likely as any other and none chasing the
  sleigh (so every place is as dangerous as any other), the arms spreading back any of
  the four ways, about `V_SPACING` apart, each bird keeping its place only loosely as live
  birds do (`V_LOOSE` across its arm, along it and in depth; the districts' own Vs and
  skeins of geese straggle the same way, `loose` in `world.js`), arriving one after
  another, so the way out is past the point rather than across an arm;
- a mob of crows (`mob`), as crows go for an intruder: `MOB_R` round, they set off one
  after another and steer after the sleigh (`homing`, up to `MOB_LAT`, turning at
  `MOB_TURN`) until `MOB_COMMIT` short of it, then fly straight, closing at `MOB_CLOSING`;
  each leads it a little and aims a little off (`MOB_LEAD`, `MOB_OFF`), so they come from
  every side and neither keeping still nor flying steadily is an escape; they caw harshly
  as they go, and the mob comes most often, though gentler than its owls;
- or owls swooping without a sound (`owl`, `swoop`), the squad's hardest move: one after
  another, the squad's two by turns (`owlPlace`; either one first), each lights up in its
  place for `OWL_WARN`, its eyes blazing (a soft hoot the only sound; another takes its place
  `OWL_BACK` after it goes), then, a hunter, dives straight at where the sleigh will be up to `OWL_LEAD`
  on at the pace it is going (kept in the band; `swoop.lead`, `swoop.aim`), within
  `OWL_OFF` of it, `OWL_R` round, closing at `OWL_CLOSING`; it makes no whoosh as it
  passes (`silent`).
Clouds, flocks and Vs fly in from `SQUAD_FAR` ahead, out of the haze like any bird rather
than appearing close by, a cloud taking `CLOUD_TIME` to get here and a V `V_TIME`.

### The Yule Cat

The Yule Cat comes in two tempers (`CATS` in `bosses.js`): playful on the second night
(`yuleCat`, over the forest village, in a little Santa hat, `catHat`) and raging on the
third (`rageCat`, over the town). Either is a black cat (`yuleCat` in `models.js`, drawn
at `CAT_SCALE`, about 12 tall), glowing yellow eyes with slit pupils, pink ears and
nose, white whiskers, a red collar with a gold bell, its tail curling up one side. The
houses are built right across the route, so it bounds from roof to roof: a hop
`CAT_HOP` long, its temper's `jump` high and `hopX` across, up to `CAT_HOP_Z` nearer or
further (it crouches and squashes to spring and on landing, stretches out in the air
leaning the way it leaps, its tail swishing, as much as its temper's `lively` has it:
the playful one only a little), its footing following the roofs under it
(`roofs`: the world looks up the height of the buildings under and just behind it each
step, `ground`, which it settles toward at `CAT_SETTLE`). Each landing is a `stomp` (a
puff of snow, a thud and its bell, a little shake) and knocks the little pines near it
over, toppling away from it. Landing by one of the district's giant pines (`topple`:
within `TOPPLE_X` across and `TOPPLE_Z` along, at most one every `TOPPLE_AGAIN`), it
shoves it over (`fallentree`, a `line` hazard with a `fall`: the pine itself, gone from
the district's pillars, turns about its foot on the ground toward the middle of the route
by how near it is, from upright to lying `TOPPLE_LIE` up from flat, down `TREE_DONE` short
of the sleigh, its whole height long and `TREE_W` thick, drawn as the pine it was, lights,
star and all), the way past above it or beyond its tip; no tree is made for it. Its weak
points are its brow, its bell and its front paws. In
turn, never the same twice running (weighted by its temper's `moves`), with calm spells
between (`calm`), it swipes its claws (`claw`, its temper's `lines` parallel
scratches `gap` apart at any slant, the middle one within `CLAW_NEAR` of the sleigh,
closing at `CLAW_CLOSING`; `swipes` of them `CLAW_AGAIN` apart at well different
slants, more once hurt) and does what its temper does. The playful one
mostly plays with yarn: yarn balls (`yarn`, two or three, three or four once hurt, its `yarnR` round, `YARN_GAP`
apart in depth) batted from its paws, each out over a spot within `YARN_SPREAD` across
of the sleigh and flung up to top out anywhere from `YARN_TOP` under the top of the band
to `YARN_OVER` over it (so the top of the band is no haven),
`bounce`-ing off its floor under `gravity` (`YARN_G`) as a ball does, as high every
time, only ever straight up and down (so where it will be is easy to read), never
higher than the band (`bounceAt` gives where it will be, for the check and the threat
marks), trailing a dotted strand of its own colour behind it (`path`), closing at
`YARN_CLOSING`; and webs of it woven every which way (`yarnWeb`, more often than the
balls: five or six `strand`s, six or seven once hurt, lines `STRAND_W` either side striped in the
yarn's colours, each a line picked evenly among all those crossing the band, `webLine`:
its slant and its distance from the band's middle along its normal each even, picked
again if it misses the band, so every spot of the band is as likely to be crossed as any
other; and picked again (`webLines`) while it runs within `WEB_NEAR` of another for more
than `WEB_BESIDE`, so no two lie side by side with a gap too narrow to fly, though they
still cross (always picking the furthest of several lines instead would leave some spots
nearly twice as safe as others); drawn across the band and `WEB_OVER` on past its edges, so the web closes round
the whole band; closing at `WEB_CLOSING`, the way through a gap between them). Everything
it throws comes on at its `pace` (three quarters of the usual speed), and its calm
spells are longer; its swipes, the rarest of its moves, are always a single claw, drawn as soft pink scratches
with a pale pink glow, and it never pounces. The raging one never bats yarn. Its claws are
`fierce`: at full speed, three to a swipe and closer set, and drawn as jagged blades
(`rip`, teeth along both edges) glowing a flickering red, so they read as the quicker
ones. It pounces now and then (a
`charge`: it crouches for `POUNCE_WARN`, a "look out" above it and no marks where it
will land, then lunges back along the route at `POUNCE_SPEED` in an arc `POUNCE_ARC`
high, stopping `GRAB_DIST` in front of that spot, and there it reaches a long foreleg
right out to it and swipes its claws down through it, grabbing for `GRAB_TIME`,
`GRAB_HALF` either way of it, before it backs off home at `BACK_SPEED`); it bristles
(`bristle`: for `BRISTLE_WARN` it stops, puffs itself up shivering with a long hiss, its
fur standing out round it in needles, then shoots them in rings, `BRISTLE_RINGS` of them,
three once hurt, `BRISTLE_AGAIN` apart, each `NEEDLES` `needle`s, `NEEDLE_R` round,
evenly round from the middle of its body, the ring turned anyhow, spreading as they come
at `NEEDLE_CLOSING` so each arrives on a circle round the cat through where the sleigh was
as it fired, give or take `BRISTLE_OFF` (`BRISTLE_MIN` round at the least, so right in
front of the middle of the cat they close up on you): be inside or outside each ring as it comes, or
slip between two needles; drawn as dark spikes of fur with glowing pink points); it strikes the
town's spires at the sleigh (`smashSpire`: one within `SPIRE_REACH` across, between
`SPIRE_NEAR` and its own distance ahead, snaps off near its foot as the cat swats out a
paw at it, and comes in `SPIRE_CHUNKS` blocks, `spireblock`, `SPIRE_R` round, still
roughly stacked `SPIRE_GAP` apart in a column about where the sleigh was, closing at
`SPIRE_CLOSING`, so the way past is to one side; with no spire near it swipes instead);
its claws come most. It is the playful one's model, without the hat but tangled in a
string of Christmas lights (`catLights`: a loop round its neck, two swags across its chest
and an end dangling down its side, bulbs in four colours, every other one lit by turns so
they chase).

### The mech soldier squad

The mech soldier squad (`mechSoldiers`), fourth on the second night, on open ground
with the city at a distance: the nutcracker captain built anew (`mechSoldiersBoss` in
`models.js`), his look kept but for what drives the attacks: chrome bands round his
legs, a popgun with a red sight in his right hand and a gold conductor's baton in his
left. He and two of his men (`MS_FLANK` either side, popguns in hand) fly toy biplanes
(`toyPlane`, red for him and blue for them, propellers turning) `MS_FLY` above the floor
of the band, all drawn at `MS_SCALE`, so they stay in sight however high the ground.
Its weak points are the captain's face and his popgun's sight, and his two men's
chests. Their soldiers come on from far off (set down `TOWER_FAR` ahead, anywhere across,
`TOWER_X`, one every `TOWER_EVERY` or so, give or take two fifths, each kind as often as
`TOWER_KINDS` weighs it), each riding a carrier: a tracked chassis (`cartBase`: a steel
hull, a tread over three road wheels down each side, hazard stripes and headlamps at its
front, exhaust stacks at its back) facing the way it drives, and a chrome piston of three
sleeves (`piston`) up to the soldier's feet; the soldier itself stretched to stand from
`SOLDIER_FOOT` of the way up to the floor of the band (`FOOT_MIN` at the least, so the
piston still shows) to `SOLDIER_TOP` above the band (`soldiertower`, a box from the ground up,
`SOLDIER_HALF` either side, `CHARGER_HALF` for a charger), so every soldier fills the
band's height and they all fire from the same height:
- a gunner (red, the most, about seven for every five musicians; `soldierGunner`) or a musician (blue;
  `soldierMusician`) comes on at `SOLDIER_CLOSING` of the sleigh's speed (its carrier
  drives on the way the sleigh flies) and acts as it passes the squad, having warned
  `GUN_WARN` before; what it sends stands still where it was let go, so it comes on at the
  sleigh's own speed and draws away from the soldier: the gunner swings open the two doors
  of a hatch in its chest (`hatchDoor`) on a chrome barrel (`soldierBarrel`), fires
  `NUTS` walnuts (`walnut`, `NUT_R`), one at a spot near the sleigh (`GUN_AIMED` of the
  time right at it, within `GUN_TRUE`, else anywhere within `GUN_SPREAD`) and the rest
  scattered within `GUN_SCATTER` of it, `GUN_APART` apart at the least, then draws the
  barrel in and shuts the hatch; the musician drops
  its jaw (`soldierJaw`) and puts out a trumpet (`soldierHorn`: a silver mouthpiece, a
  lead pipe and tuning slide, three valve casings with pearl buttons, a bell flaring to a
  rolled rim), blows `WAVES` rings of sound at once (one, two once hurt; `wave`, a `ring`
  hazard that hurts along its rim, `w` either side of its radius `r`, which widens at
  `grow`), round where the bell is and never following, sized `WAVE_RATIO` to one another
  (the outer half as wide again as the inner, the inner from `WAVE_R0` at `WAVE_GROW`, all
  widening together, big enough from the start, `WAVE_W` either side, that there is room
  between them all the way), drawn as smooth golden see-through rings as thick as what
  hurts (short pieces laid end to end round the rim, more the wider it is), then
  takes the trumpet back and shuts its jaw: be inside, outside or between them;
- a charger (green, a spiked silver helmet and a bayonet; `soldierCharger`) rides at the
  sleigh all the way from far off (a `charger`: a `level` homing box steering across only,
  at most `CHARGE_LAT`, turning at `CHARGE_TURN`, until `CHARGE_COMMIT` short), `RUN_SPEED`
  faster than the ground goes by, its carrier facing it, then straight on, away behind.
Every `WALL_EVERY` or so (the first at `WALL_FIRST`) the squad calls a wall (`callWall`,
`moveWall`): no new soldiers come meanwhile; every soldier still `WALL_NEAR` or more ahead
lifts off on its carrier's jets (`jetFlame`, `flying`) and flies back over `WALL_GATHER`
to a place in a row right across the route in front of the squad, `WALL_STEP` apart out
from the edges of one gap `WALL_GAP` across inside the band (narrower once hurt), within
`WALL_REACH` across of where the sleigh is, so it is in sight and within reach, stowing
what it held; places left over are filled by soldiers flying in fast from far off
(`fill`), the nearest soldiers take the places and any left over fly off to the side
(`leaving`: outward from `WALL_LEAVE`, faster by `LEAVE_ACCEL` every second, without
stopping, until well outside what the view can see at their distance, and gone); as the
wall is called the squad sounds its charge (the `charge` event: a toy bugle's charge over
a snare roll, and "look out, charge!" across the screen, as for the dragon's lunge, each
boss with its own sound for it); once the row is formed and `WALL_HOLD` on, the whole row charges at the sleigh at
`WALL_CLOSING`, jets blazing and leaning in (`charging`), and new soldiers come on again:
the flight to the row is the time to read where the gap is, and the charge is the time to
get there.
Between, with calm spells (`MS_CALM`, none during a wall), the three take turns,
`BURST_EVERY` apart, to raise their popguns and fire golden walnuts (`goldnut`, `GOLD_R`),
each rocking back with a flash at the muzzle: `BURST` at once in a short row
`BURST_SPREAD` apart at any slant, the middle one at where the sleigh is as each fires, too
close to slip between, closing at `GOLD_CLOSING`: move off the row. No laser sights and no
marks: the cue is the gunner's open hatch, the musician's trumpet and the squad's raised
popguns.
The mech bird squad (`mechBirds`), fifth on the second night, on open ground with
downtown at a distance: the bird squad cast in metal (`mechBirds` in `models.js`: each
bird its own shape, its colours a tint over polished steel lit bright on top and dark
beneath like chrome, cyan glowing eyes, a glowing core in its breast, a little jet at
its tail and wings of overlapping steel feathers edged with light), flying as the squad
does (its weak points too), each of its moves, like the bird squad's, one kind of
bird's, with a machine's turn to it. In turn, never the same twice running (weighted by
`MB_MOVES`), following one another by when they arrive as the bird squad's do, `MB_GAP`
between (its lanes, slow to arrive, let go while the move before is still coming, so the
way through them is the only thing to find as they come and the next move follows them
straight in):
- lanes of tin sparrows (`flock` with `tin`: little sparrows, their red a tint over steel,
  steel wings, beak and tail, eyes glowing cyan) stacked `LANES` high and touching so they
  fill the band, each with `LANE_HOLES` openings `LANE_HOLE` across and at least
  `LANE_APART` apart, sliding across at `LANE_SLIDE` (each lane the other way from the
  one under it) as they come in from `LANE_FAR` off at `LANE_CLOSING`, the openings ending
  up anywhere in the band, so the way through is into an opening at your height or up or
  down to another's: a choice, but none of them easy (two waves once hurt, `LANE_AGAIN`
  apart, narrower and quicker);
- murmurations of tin starlings or V formations of tin geese as the bird squad's
  (`mechstarling`, `mechgoose`), `MB_COUNT` of them `MB_AGAIN` apart, its clouds a rigid
  lattice of birds `MECH_GRID` apart about the middle of the cloud (fifteen, the same
  either way of it) that keep their places without a flutter, machine-like;
- pincers of tin crows (`crows`, `mechcrow`): `CROW_PAIRS` pairs, more once hurt,
  `CROW_EVERY` apart, the two of a pair `CROW_PAIR` apart, one from either side of the
  sleigh (`CROW_WIDE` across from it, `CROW_FAR` ahead; set off with a clanking caw and a
  spray of cyan sparks), `CROW_R` round, each steering after it at up to `CROW_LAT` until
  `CROW_COMMIT` short of it and then flying straight, closing at `CROW_CLOSING`; clever
  birds, each leads the sleigh (`lead`, up to `CROW_LEAD` seconds of where it is heading)
  and aims a little off (`off`, up to `CROW_OFF`), so the pair closes in from both sides
  on where it is going: up, down or a sudden stop gets out of the pincer;
- or the two tin owls' searchlight dives (`owl`, `spot`, `aimSpot`): a pale beam from each
  one's eyes to a disc of light `SPOT_R` round (its reach and the sleigh's), one making for
  the sleigh and one for where it will be `SPOT_LEAD` on (`SPOT_LEADS`; one trailing light
  never caught a sleigh that just kept flying, however quick the dive; `SPOT_APART` across from
  one another at the least, so the owls come side by side), at `SPOT_SPEED`,
  slower than it can fly, for `SPOT_TRACK` (the first pair starting within `SPOT_NEAR` of
  it), then both stop, red and pulsing, for `SPOT_LOCK` (a double beep), and both owls leave
  their places and dive at once with a falling screech, each straight at the light on its own
  side (`spotOf`), so that their ways never cross, `MECH_OWL_R` round, closing at
  `DIVE_CLOSING`, back `DIVE_BACK` after: `DIVES` such pairs one after another, each light
  setting off from where it last stopped; stopping is no way out and nor is flying straight
  on, so turn aside as they go red. The discs are drawn on the HUD `SPOT_AHEAD` along the
  sleigh's line in `game.js`, where a disc and its distance from the sleigh both shrink alike,
  so whether the sleigh is in the light still reads true.

### The gingerbread man

The gingerbread man (`gingerbread`), third on the second night, over open snow with
the town at a distance, is drawn chibi, about 8.5 tall: a big round head on a small
body with stubby arms and legs, scalloped icing round his head, big glossy eyes with
sparkles, rosy cheeks, an icing smile, a bow tie, two round buttons and a little Santa
hat at a tilt, a squeeze bottle of syrup in his right hand and a piping bag of cream in
his left (`creamBag`). He hops and flutters about on little wings, and his sweets each
come on their own clock (`GINGER_EVERY`,
unhurt to nearly beaten, give or take a fifth, his canes far more often and far less
evenly, `CANE_EVERY`; first at `GINGER_FIRST`), so they keep crossing one another rather
than taking turns: `MINIS` little gingerbread men at a time, let go one after another over
about `MINI_TIME` (`release`; a flock may still be coming as the next sets out), spread
about one spot, where the sleigh was as the first left (`MINI_SPREAD`), each a `weave`
hazard swaying about its line in (`MINI_SWAY`) with a quicker flutter on top
(`MINI_JITTER`, a `jitter`), so they flit every which way, closing slowly enough to be
followed (`MINI_CLOSING`); a squeeze of syrup or of cream (`syrup` and `cream`, each on its
own clock, `pour`; a second crossing the first at a well different slant `SYRUP_CROSS`
later once he is hurt): he aims the bottle or the bag and squeezes it in pulses while a
ribbon pours out, amber or white, `SYRUP_DROPS` drops (`SYRUP_R`; each drawn round, the
ribbon joined between one and the next let go after it, `ribbonDrop` and `ribbonTube`, so
it pours smooth rather than beaded) let go
one after another over `SYRUP_TIME`, each closing at `SYRUP_CLOSING` to its place along a
line `SYRUP_LEN` long through a spot within `SYRUP_NEAR` of where the sleigh was, at any
slant, waving `SYRUP_WAVE` either side of it, too close together to slip between, so the
ribbon sweeps across from one end to the other as it comes: get off its line, or cross
it where it has already passed; and small candy canes one at a time, not at the sleigh:
each flies straight in to spin like a propeller about a spot anywhere in the band or up
to `CANE_MARGIN` outside it, every spot as likely as any other (`line` hazards `CANE_LEN` either side of their middle, `CANE_W` thick,
lying any way and turning at `CANE_SPIN` either way at random, `twirl`), so the player
watches which way each will lie when it gets there and gets off its line. A cane is
striped red and white with a thin green stripe now and then and a glossy streak, its
crook a round curl `CANE_HOOK` across at one end (`candyCane`), and the curl hits too
(`hook`: along a circle beyond the `len` end, to the left of the line; `hookAt`).

### Krampus

Krampus (`krampus`), second on the third night, on open ground with the forest village at a
distance: a hulking beast about 21 tall on goat's legs (`krampusBoss` in `models.js`),
shaggy dark fur in tufts, long curling horns, a red face with glowing yellow eyes, fangs
and a long lolling tongue, an iron chain slung across him hung with cowbells (a big one
on his chest, one at each shoulder), claws, a birch switch in one hand, a chain hanging
from the other and a wicker basket of switches on his back, stomping from side to side
(`KR_SWAY`). His weak points are his face and his three cowbells. In turn, never the same
twice running, with calm spells between (`KR_CALM`): his chains (`chain`, `line` hazards
with a `swing`: each hangs from `CHAIN_TOP` above the band anywhere across it, long
enough to sweep the whole band below, and swings `CHAIN_AMP` either way of straight down
at `CHAIN_FREQ` as a pendulum does, `swingAt`; drawn link by link with a cowbell at its
end), `CHAINS` one after another `CHAIN_EVERY` apart, closing at `CHAIN_CLOSING` (once
hurt each with another `CHAIN_APART` across, swinging the other way), so the way past is
to be on the other side as it comes; his cowbells (`bell`, `BELL_R`), `BELLS` of them
`BELL_EVERY` apart (more once hurt), each flung at where the sleigh is or a little (up to
`BELL_LEAD` seconds) along its way, closing at `BELL_CLOSING`, so the answer is to keep
moving and not steadily; or lashes of his birch switch (`birch`, `line` hazards `ROD_W`
either side drawn as pale birch rods with dark marks and twigs at their tips), `LASHES`
of them `LASH_EVERY` apart (more once hurt), each `RODS` rods fanned evenly over a
quarter turn from a corner just outside the band (never the same corner twice running)
and long enough to cross it, closing at `LASH_CLOSING`, so the way through is between
two where they spread widest. His chains rattle, his bells clang and his switch cracks.

### Choosing a night

The page shows all four nights to choose from; one not open yet is locked (dimmed, with a
lock), and picking it says what opens it (`sleighNightLocked`), or, for a night not yet
released to everyone, only that it is under construction (`sleighNightWip`). Each keeps its own
record (`reach1` to `reach4`) and starting points. Chosen while paused, the night (like
the starting point) applies to the next restart: the run in progress keeps recording
to its own (`runNight`). Beating a night's great boss opens the next night; flying
through all of the first three opens the final one (`OPENED_BY`). A night with fights
still being built, or not yet released to everyone (past `RELEASED` in `nights.js`, now
1: the second night is all built but held back), is open only to administrators and
VIPs (`insider`, checked like the
WIP gate through `ArcadeNet.isAdmin` / `isVip`), who may fly every night and meet the
stand-ins; anyone else sees it only as locked and under construction (no unlock note on
the results, no glimpse of the bird).

### Sounds

Sounds are all synthesised from the shell's tones and noise. Each boss arrives with
its own call and each attack sounds like what it is (`BOSS_CALLS`, `THROWS`); a boss
hit rises in pitch as the boss weakens, a low drum keeps time through a fight and
quickens as the boss tires, and something flying past close by whooshes.

### Simulation, models and jumping to a stage

`js/games/sleigh/world.js` and `js/games/sleigh/bosses.js` are the whole simulation
with no DOM, so `tools/sleigh/rules-check.js` plays full nights. Its bots plan like a
player: one wave at a time, judging every obstacle by when the sleigh will reach it,
holding still when something is about to pass (but moving on while something aims
at them), shooting with some timing error, and with hands that wander slowly off
where they mean to be, as a person's do.
An expert must clear the night on most seeds and a casual one (late reactions, shaky
hands, looser timing) must usually fall. It also checks that there is always a way
out: for every moment of every stage and boss fight, some share of the band must
have a path that stays clear for the next three seconds at well under top speed.
A shot is judged against the lock from the previous step, the one on screen.

`js/games/sleigh/models.js` builds the low-poly models (packed snow, the snowman's
balls and snowballs and his coal, from `snow`: gently lumpy, facets in a few close
whites; the ice dragon's body, neck, tail and jaws lofted through cross-sections with
`loft`, its horns, legs and wing bones from `limb`, its crystals from `shard`; the
heart one plump piece, its outline drawn in ring by ring towards the middle and out of
the plane front and back, so it keeps its shape as it turns; the districts' light plane
lofted too, a high-winged four-seater whose raked windshield wraps round into the cabin's
side windows, its propeller, `planeProp`, drawn turning) and `js/games/sleigh/gl.js`
draws them with hand-written WebGL like Tangle and Unshackle: one buffer per
building, pillar and block column, per-fragment fog that fades into the sky, and a
beaten boss bursting into blocks of its colours. See-through
things that can stand against the empty sky (smoke, the beam, wisp trails) blend
into the canvas alpha too, so they show as themselves over the sky canvas. Three stacked canvases make up the stage: `#sky` (2D sky, stars, moon, hills),
`#stage` (WebGL, transparent where empty) and `#hud` (2D health bar, presents bar, boss bar,
flight mark, lock ring, edge glow and map, warnings, popups). Model sizes match the
collision shapes in the simulation. The player's rules are in the page's How to play.

`jumpTo` starts a run at any stage or boss: the page uses it for the starting points,
the checks also straight at the dragon's second bar. A later start builds its district
afresh with nothing tall (pines, spires, towers, masts) in the first `START_CLEAR`
seconds of the route, as after a beaten boss, so a pillar never stands right in front
of a player who has only just taken hold. The simulation also keeps `run.god` for the
checks (the page has none), which makes the sleigh invincible (hits still knock, but
cost no health).

### Records, starting points and achievements

The game is released. Its records (id `sleigh`) sync like any arcade game's;
test scores from before they synced, under `sleigh-dev`, stay on the device
(`EXCLUDE` in `js/cloud-sync.js`). It has kept no score since the presents bar came
in: the shell is told not to record one (`canRecord` false), and the best scores kept
from before (`default`, `night2`) stay stored but the launcher shows only its achievements.
The page loads Firebase, cloud sync and site
analytics like the other game pages and counts plays as `sleigh` (in
`js/game-catalog.js`, `statsPages()` in `firestore.rules` and the `plays` rule in
`database.rules.json`; see [analytics](../analytics/PLAN.md) for publishing those rules).
The player's rules are in [RULES.md](RULES.md).

A night can start at any point reached, in the order they are met: each district,
then the fights after it; the final night's are its fights (`POINTS` in
`js/games/sleigh/game.js`, over the night's whole route; a fight still being built is
skipped by all but a preview, `open()`). Reaching a point (taking off from the
countryside, a boss arriving, or a district starting after its predecessor's boss
falls) raises the night's record (`reach1` to `reach4`) to it, and beating its last
boss raises it one past its last point, dawn (`AC.scores.raise`, kept in `best` with
the other records, so it syncs across devices and merges by the higher). The results
name where the night ended and only what it did for the first time: a boss beaten, a
starting point unlocked (`firsts`), achievements earned and nights opened. The start,
results and pause screens offer every point reached so far as a stepper (‹ name ›, or
←/→ on a keyboard) over a row of dots, round for districts, diamonds for bosses and stars for the
great bosses (and the final night's last, `BEATS` in `nights.js`; gold once reached),
the reached ones brighter; the choice is remembered in the game's prefs (`start` to
`start4`). While paused it applies to the next restart, and the pause panel carries a
Restart button for it. A boss start jumps straight to its fight.

The record is achievements ([shared by all games](../DEV.md#achievements): listed in
`js/achievements.js`, each `ach_<id>` 1 once earned, kept and synced like the others), named after the boss or the night ("Ice Dragon", "Night one"): defeating the
ice dragon, the Frost Phoenix, the Ice Fae and Mad Santa No. 2 (`BEATS` in `nights.js`, by name),
and completing each night (`ACH_NIGHT`): from its very start to dawn in one run
(`runFrom` 0), none of its fights a stand-in. A
stand-in beaten earns nothing. The trophy in the top bar opens the badges and
pauses the run, and the results show the badges just earned. Those of a night not yet released
are marked `soon`: an outline reading "Stay tuned", not counted until earned, so releasing a night
(`RELEASED` in `nights.js`) also takes `soon` off them (`tools/achievements-check.js`). The badges
(`js/games/sleigh/badges/`) of the Ice Fae and Mad Santa No. 2 were drawn before those bosses
were built: match them to the models then. The first night's record was `cleared` (districts cleared) for its
first day, then `reached` (ten points and dawn); CloudSync record migrations turned it
into `reach1` over the new route (the dragon and dawn one point on, with the mech
snowman before the dragon; dawn also earns `ach_dragon`) and dropped the old all-boss
second night's `reached2` (`tools/sleigh/records-check.js`).

## Checks

```text
node tools/sleigh/rules-check.js [--table | --bosses | --night2 | --stages | --escape | --balance | --falls | --columns]
node tools/sleigh/rules-check.js --bosses --seeds=30 "--only=rival,dragon 1"
node tools/sleigh/rules-check.js --falls --nights=48
node tools/sleigh/records-check.js
node tools/sleigh/models-check.js
```

`records-check.js` covers the first night's record's migrations from `cleared` and
`reached` to `reach1` (and the dragon's achievement), on the device and in the cloud.

The check covers the rules
(stages and bosses in order, straight-line obstacles and the wisps that steer only
until close, steering, rings now and then for chimneys coming into range in view and
shootable from anywhere, presents stopped by towers and the burning beam but not by
other attacks, longer reloads after misses, each district flown until its presents bar
fills by grade and never before, a heart after each district and boss but the last
(calm and no rings while it waits, open ground ahead with the district's houses set
back either side, but the city under the black sleigh, the boss no sooner than
`MEND_AFTER` after and not over a house, a beaten boss's heart waiting if left, none
at a boss start), the four nights (six fights a night and five on the last, their
moods, great bosses and arenas, who fights over their district, later nights' districts
thicker, the stand-ins met only on a preview) and whole nights flown through with
their bosses kept weak (fights in order, each over its district or open ground or in
its arena, the arena reached through its whiteout at its height, a heart after each
district and boss but the last, no ring on a house of the district before, dawn after the last), the ice dragon on its frozen
lake, smoke up
the whole band clouding the view without harm, health by what hit and death, snowballs tossed in place and hanging
when the sleigh arrives, the stretch after a beaten boss cleared, the block wall (for
a bear given walls; the first night's teddy throws none) with its three separate
openings and its grid running past the band, the teddy's aimed blocks, the
nutcracker's two openings a row, its gaps varying across the band yet
within reach of each other at uneven intervals, soldiers too close to slip between, the black sleigh
over the city with no birds or aircraft and its warned streams of presents, the
teddy's wall coming alone, the mech snowman hovering across the band with its
checkerboard waves each of its own size and place covering the band, spaced by their
thickness, and its sweeping lines (a column or a row, both once hurt) ending where aimed, the dragon's two bars, its slashes flying around where the sleigh was rather than at it, one at a time and too long to see the ends of, never sharing the way with its twisters, its twisters standing on the ground, its twisters and lunge
steering only a little and only until close, its beam swinging after the sleigh,
throwers clinging to pines, spires, towers and masts,
weak points, a beaten boss's attacks vanishing, rings timed the same at every stage
speed, `jumpTo` and invincibility), that the band rises with the rooftops, no
height above them is much safer (threat measured with the sleigh parked) and there is
always a way out at human speed, that every boss can be beaten and the ice dragon
presses hardest on its second bar (its first harder than the black sleigh but less
than its second, the casual and sloppy dodgers taken together), and balance on six seeds: an expert bot clears the night on most, a
casual one usually falls, sitting still never survives and gets nowhere near as far,
and holding the button while dodging well delivers well under half of what timing
does; and the second night's
bird squad (small clouds of starlings one after another from either side, never two at
once, broken by little flocks of sparrows straight at where the sleigh was, loose V
formations of geese one at a time with their points spread evenly over the band rather
than at the sleigh, mobs of crows steering after the sleigh, its two silent owls
taking turns to dive at where the sleigh is heading, its moves arriving one
after another with a breath between), playful Yule Cat (over the forest village, never
pouncing, its yarn bouncing straight up and down, its webs of five to seven strands right
across the band and on past it, no two side by side for long, every spot crossed about as often, its swipes always of one claw, rarer than yarn or webs and never fierce, a giant pine it lands by shoved
over about its foot toward the middle), gingerbread man (the little men coming a flock
at a time, let go over a few seconds about one spot, flitting about their lines; ribbons
of syrup from his right hand and cream from his left, drop after drop along a line through
near where the sleigh was, too close to slip between, two crossing once hurt; small canes
one at a time, unevenly, spinning about spots spread evenly over the band, either way; all on their own
clocks, crossing one another), mech soldier squad (soldiers coming on from far off on
their carriers, standing the band's height, the gunners the most, gunners and
musicians slower than the sleigh and acting as they pass the squad after their warning,
what they send standing where it was let go; a gunner's walnuts scattered about a spot near
the sleigh, often right at it; a musician's rings one inside another round its trumpet,
the outer half as wide again as the inner, widening together; a charger riding at the
sleigh across only, steering after it; its walls, no new soldiers but fill-ins and
nothing fired meanwhile, a row right across with one gap inside the band, the charge
sounded once formed, charging, those not needed flying off to the side without stopping
till out of sight;
golden walnuts in rows through where the sleigh was, the three taking turns) and mech
bird squad (lanes of tin sparrows; lattices of fifteen tin starlings about their middle
and Vs of tin geese; tin crows in pairs from either side of the sleigh, steering, then
straight; the tin owls' two searchlights making for the sleigh and for just ahead of it no faster than they
may, stopping, and both owls diving at once, each at the light on its own side; its moves arriving one after another, nothing between),
and its Frost
Phoenix (two bars, in its arena with nothing else flying, never charging and nothing
aimed: its pinwheels turning layer by layer, its curtains right across and above the
band with one opening inside it sweeping along a gentle curve, wide at the way in,
easing narrower and then slowly wider, its feather sweeps right across the band through
anywhere rather than at the sleigh, its icicles falling evenly, comets once reborn at
spots picked as it rears back, an expert beating it and so the night), its bosses made
for it leaving no spot safe to sit still in on every bar, the third night's Krampus (chains hanging from
above and swinging about straight down, cowbells at the sleigh, birch lashes fanned from
a corner) and raging Yule Cat (pouncing, never yarn, its fierce claws, rings of needles
spreading from its body through about where the sleigh was, a spire
it strikes breaking off into a column of blocks about where the sleigh was), and a heart after a beaten boss that
waits over open ground with its ring relit if left; the night's first forgives a throw too early, a later one flies
away from it with nothing given back, and the next fight comes all the same. Boss pressure is
compared over thirty seeds (fewer swing too much to tell close fights apart), so the
check takes three or four minutes. `--table` prints each seed's results, boss pressure, the room to
escape and the threat-by-height profile for tuning; `--bosses` (with what did the
hitting), `--stages` (the same for each district's flight), `--escape` and
`--balance` (whole nights) and `--columns` (threat at the band's sides against its
middle) print only those; `--falls` shows where the casual player's nights end, per
district, with the hits, health lost, hearts picked up and what did the hitting. Boss
pressure swings a fair bit between seeds: tune it with
more (`--seeds=N`), on just the fights in question (`--only=`, the dragon's bars as
`dragon 1` and `dragon 2`). Whole nights swing even more (any change reshuffles every
night that follows): compare them over `--nights=48` or so, and look at `--falls`
rather than at the average alone, since health won back in the early districts weighs
most.
