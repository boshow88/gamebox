# Rune Stones: rules

An orb-spinning game with two modes that share one core — **drag a rune, line up
3+ of a colour, chain combos**. **Sandbag** is a solo damage run: no cards, no
defence, just score. **Versus** is a two-phase, HP-to-zero clash against a
**real-spinning computer** (Easy / Normal / Hard) or **online** against another
person by room code. Each mode keeps its own **bests, per difficulty**; online
matches are honor-system and record nothing.

### Board & spinning

- A **6×5** board in Versus (**6×6** in Sandbag), 6 elements (**fire · water ·
  wood · light · dark · heart**). Drag one rune; it swaps along its path
  (diagonals allowed). The **spin timer starts on the first swap** and resolves
  on release or timeout.
- On resolve, every horizontal/vertical run of **3+** of a colour clears; groups
  cascade as runes fall and new ones drop in. The pre-fall groups are the **first
  wave**.
- **Enhanced runes**: when a colour clears **5+** in a wave, the **next batch of
  dropped runes** includes one **enhanced** rune of that colour (bright rim).
  Cleared later it counts **×1.5** and satisfies "enhanced" shields.
- **Heart** groups **heal** you instead of dealing damage.

### Sandbag (solo)

A no-frills damage run: **no cards, no defence, no HP bar of your own** — just
spin and hit. The board is **6×6** with a fixed **6-second** spin window (neither
scales with difficulty). You get **30 spins**; chase the highest **total** and
**single-spin** damage. Between rounds you **draft** power-ups (see below).

- **Three enemies** stand as targets, each a single element. Every colour you
  clear strikes the matching enemy through an **elemental multiplier** — **×1.5**
  where strong, **×0.5** where weak, ×1 otherwise. Clearing **5+** of a colour in
  a wave makes that element **hit all three** at once.
- **Spirit** replaces **Heart** as a plain attack rune — there is no healing
  here.
- Enemy HP scales in **three 10-round stages** — **200–1600** (rounds 1-10),
  **400–3200** (11-20), **800–6400** (21-30). Each spawn rolls a random tier within
  the current stage, and tougher tiers look a little bigger. Drop one to **0** and a
  fresh enemy takes its place.
- **Difficulty only widens the element pool**: Easy uses 5 elements, Normal adds
  **Spirit**, Hard adds **Spirit + Steel** — more attributes on the board, more
  restraints in play. **Hover / long-press** an enemy to read your multipliers
  against it.
- **Best** = your highest total damage and best single spin, kept **per
  difficulty**.

### Sandbag draft

**Three picks at the start, then 1 of 3 every 5 rounds** (after rounds 5 / 10 / 15 /
20 / 25). Most cards **stack** (more attack / element damage, longer spins, bigger
combos, harder first-wave / cascade hits, an extra attack target). A few are
limited: **per element** (an element's attacks reach one more enemy, up to twice —
two makes it hit all three) or **one-time** build-definers (every colour AoEs at
**4**; **flood** the board with one element; an element that clears at **2**; or
**keep rearranging** runes until the timer runs out). Rarer cards appear less often, and one-time cards are flagged in the draft;
card **frames are colour-coded** by how rare they are. Some cards target a
**specific** element, others let you **choose** one. A **Powers** button (top-left)
opens a list of everything you currently own. All values live in `DRAFT` /
`DRAFT_CARDS` at the top of `js/games/rune-stones.js`.

The remaining sections describe **Versus**.

### A round — two phases

1. **Defense** — play **shield cards** (they cost **energy**). Each shield is a
   condition the **rival's spin must satisfy to damage you**; raise as many as you
   can afford, then press **To attack →**. (Your shields stay hidden until the
   rival reaches its own attack.)
2. **Attack** — play **attack cards** (fresh energy) to reshape your board or
   break the rival's shields, then **drag a rune to spin**. You must satisfy
   **every** shield the rival raised, or your hit is **blocked** (0 damage).
   Heart healing is never blocked.

Both sides act each round; the exchange resolves together — **damage first, then
healing**, capped at max HP.

### Hand, energy & clocks

- You hold a **mixed hand** (defense + attack cards), opening with four. **Energy**
  refills at the start of each phase. A card is only playable in its own phase.
- **Draw** pulls one more card from the current phase's pool for **1 energy** (hand
  capped at 10). Unplayed cards carry over.
- Each phase has a decision clock — **Defense 30s, Attack 40s**. If the attack
  clock runs out before you spin, it **opens the spin window**: you can still spin
  within the spin time (doing nothing scores 0 for that strike).

### Shields (what a spin must satisfy)

| Shield | Requirement |
| --- | --- |
| **Need colour** | Clear the named colour |
| **Ban colour** | Do **not** clear it — clearing it blocks the hit |
| **Need enhanced** | Clear an enhanced rune (optionally of a named colour) |
| **Combo ≥ N** | Reach N+ combos |
| **First wave ≤ N** | Keep the first wave to N combos or fewer |

In the HUD, redundant shields **collapse** (e.g. **≥8** absorbs **≥6**; **need X
enhanced** absorbs **need X** and **need enhanced**), and stacked **time-shorten**
shows as **×N**. Tap any shield / played-card chip to read its full effect.

### Time & break

- **Shorten** (defense) trims the **rival's** spin time; **Extend** (attack)
  lengthens **your own**. Both **stack** and cancel each other out.
- **Break** (attack) removes one of the rival's **shields** — or one stack of its
  **time-shorten** on you.

### Cards

Cards are drawn **weighted** within their phase's pool (higher weight = more
common). Element families have one card per element.

#### Defense pool (34 cards)

| Card | Effect | Cost | Weight | Count |
| --- | --- | ---: | ---: | ---: |
| Need colour | Must clear that colour | 2 | 2 | 6 |
| Ban colour | Clearing it blocks the attack | 2 | 2 | 6 |
| Need colour enhanced | Must clear that colour's enhanced rune | 6 | 1 | 6 |
| Need random / chosen | A random / chosen colour you must clear | 2 / 4 | 4 | 1 + 1 |
| Ban random / chosen | A random / chosen colour you must not clear | 2 / 4 | 4 | 1 + 1 |
| Need enhanced (any) | Clear any enhanced rune | 4 | 6 | 1 |
| Need enhanced random / chosen | A random / chosen colour's enhanced | 6 / 8 | 2 | 1 + 1 |
| Combo ≥ 5 / 6 / 7 / 8 | Reach that many combos | 2 / 3 / 5 / 7 | 6 / 8 / 8 / 4 | 1 each |
| First wave ≤ 4 / 3 / 2 / 1 | Keep the first wave within N | 2 / 4 / 6 / 8 | 6 / 8 / 8 / 4 | 1 each |
| Shorten | Cut the rival's spin time (stacks) | 3 | 15 | 1 |

#### Attack pool (54 cards)

| Card | Effect | Cost | Weight | Count |
| --- | --- | ---: | ---: | ---: |
| Transmute A → B | Turn every A rune into B (all ordered colour pairs) | 3 | 1 | 30 |
| Transmute from colour | Turn every rune of this element into a picked colour | 5 | 2 | 6 |
| Transmute to colour | Turn a picked colour into this element | 5 | 2 | 6 |
| Transmute any → any | One chosen colour into another | 7 | 4 | 1 |
| Enchant colour | Enhance 3 runes of that colour | 5 | 3 | 6 |
| Enchant random | Enhance 3 random runes | 6 | 6 | 1 |
| Enchant chosen | Enhance 3 runes of a chosen colour | 7 | 4 | 1 |
| Extend | Lengthen your own spin time (stacks) | 4 | 15 | 1 |
| Break random | Remove a random rival shield / time-shorten | 5 | 10 | 1 |
| Break chosen | Remove a chosen rival shield / time-shorten | 8 | 5 | 1 |

### Versus the computer

Pick **Easy / Normal / Hard** on the game page (kept per browser). The computer has
**its own board and really spins** — a beam-search solver searches drag paths and
keeps the best spin that still meets your shields. It also **reads your board** to
raise shields (e.g. demands a colour you're short on) and **plays attack cards from
its own hand** to meet yours or boost its spin. Difficulty scales its search and
skill; your **Shorten** cramps its spin.

### Online PvP

Press **Online**, sign in with **Google** or as a **guest**, then **create a room**
(share the 4-letter code) or **join** one. Both players press **Ready**; the host
starts once both are ready. Rounds play the same two phases: shields reveal at the
attack phase, and each player's cards and board changes show **live** as they act.
Leaving frees your seat — the room **persists** for the other player and can be
rejoined by code. Honor-system MVP (anti-cheat would need server validation); state
syncs through Firestore (see `firestore.rules`).

### Win / lose

Reduce the rival to **0 HP** to win. At the round cap, higher HP wins (equal = a
draw). Online, an opponent who leaves or times out forfeits. The end screen states
the reason.

### Tuning

All at the top of `js/games/rune-stones.js`: `DUEL` (HP, round cap, energy, hand size,
`phaseTimeDef` / `phaseTimeAtk`, resolve pause), `BALANCE` (spin time, base damage,
heart heal, combo step, enhanced ×), `AI_LEVELS` (per-difficulty spin search `beamW` /
`beamD`, card-judging `evalW` / `evalD`, and `skill`), and the `CARDS` pool built in `buildCards()`
(each card's `cost` / `weight` / `cat`). Damage/shield math lives in
`computeSpinResult()` / `simResolve()` / `shieldUnmet()`.

