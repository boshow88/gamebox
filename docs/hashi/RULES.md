# Hashi: rules

**Goal.** Connect all the numbered **islands** with **bridges** so that each
island has exactly its number of bridges and every island ends up joined into
one connected network. (Also known as Hashiwokakero or Bridges.)

### Board

- N×N grid; the size slider steps through a fixed set — **7, 9, 11, 13, 15, 17,
  21 or 25** (default 11).
- **Islands** are the numbered circles; everything else is open water a bridge
  may span.

### Rules

1. A **bridge** runs horizontally or vertically between two islands that face
   each other along a row/column with a clear gap (no island in between).
2. A pair of islands may be joined by **0, 1 or 2 bridges**.
3. Bridges are straight and may **never cross** each other (a horizontal and a
   vertical bridge can't share a cell).
4. Each island's **total number of bridges equals its number**.
5. All islands must form a **single connected network** — you can travel from
   any island to any other over the bridges.

Every board has a unique solution. **Easy** solves by pure step-by-step logic.
**Medium** may also need a short "assume a connection → hit a contradiction → rule
it out" step. **Hard** needs a longer one — the contradiction only shows after
several more forced steps. It is always a single assumption at a time, never a
guess inside a guess.

### Controls

- Two input modes, chosen with the **Build / Mark** toggle below the board.
- **Build** — lay bridges: **drag** from one island toward an adjacent one, or
  **click the gap** between two islands. **Left** cycles the connection up
  (`0 → 1 → 2 → 0`), **right** cycles down. A faint preview (and, with a mouse, a
  hover preview) shows what the next click lays. A corridor an existing bridge
  would cross is inert — it can't be clicked or dragged onto.
- **Mark** — a personal memo (undoable, never changes the puzzle): click a
  corridor to lock its count as confirmed (it greys out; a confirmed-empty
  corridor shows a dotted ghost), or click a **full** island to mark it complete,
  which greys all of its connections at once. Editing a connection clears the
  completion flag on its islands.
- **Left (Σ)** toggle (on by default): each island shows how many bridges it
  still needs — a faint italic count, a faint `0` once met, or `−N` in red if it
  has too many — instead of its printed number.
- **Hint (💡)**: flags a broken rule first (a crossing, or an island with too
  many bridges); otherwise it names the simplest next move in plain technique
  terms (a single-direction island, a saturated island, "one short of full", …)
  and ghosts the bridge(s) to lay. When only harder reasoning applies, it walks
  through an "assume → contradiction" chain with numbered steps.
- **Reveal (?)**: overlays the solution bridges.
- **Undo (↶ / Ctrl+Z)**: steps back one action at a time (up to 20); Reset is
  undoable too, until you win.

### Win

Every island's number is satisfied, no bridges cross, and all islands are
connected.
