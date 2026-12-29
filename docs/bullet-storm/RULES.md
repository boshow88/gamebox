# Bullet Storm: rules

An omnidirectional **bullet-dodge survival**. Dots stream in from every edge
of the field; you fly a single dot and avoid them. You have a few **lives**;
your **score is simply how long you last**.

### Bullets

- Dots spawn just outside a **random edge** and cross the field. Their spawn
  point runs a little **past the corners**, so shots can enter diagonally and
  bullet density stays **even across the whole board** (no calm corners to camp).
- Most are **straight** shots (soft round dots) fired inward at a random angle,
  **at a mix of speeds** (some fast, some slow).
- Some are **homing**, shown in **red** — they **track you**, turning at a capped
  rate (a sharp juke makes them overshoot). The red stays solid while tracking,
  then **fades to white near the end**; once white they **commit to a straight
  line** and are just a plain bullet. They appear on **Hard** only, phasing in
  over time toward a fixed share of the bullets.
- **Lasers** (Easy & Normal) flash a thin **warning line**, then fire a lethal
  **beam** across the field for a moment — reposition before it fires. They grow
  more frequent over time, toward a fixed share of the bullets, and several can
  be on screen at once.
- Every hitbox is a **circle you can see**: a bullet's hitbox is its visible
  circle, and your dot's is its **solid disk** (the glow is cosmetic). Collision
  uses **swept** (continuous) tests, so even fast shots — or fast dodges — can't
  tunnel through in a single frame.
- Bullets are **type-driven** (`kind`), and lasers are a separate telegraphed
  beam, so new behaviours can be added for late game without touching the rest.

### Controls

- **Mouse (desktop)**: the dot **follows the cursor** — it *is* your pointer (the
  OS cursor is hidden over the board). Nothing to press, so you can never "whiff".
- **Touch (mobile)**: **relative drag** — press on the board **or the margin
  around it** and the dot moves with your finger's **motion**, not to it. Lift and
  press again to **re-anchor**. Starting in that margin means your hand never hides
  the board, and a tap just outside it never whiffs. (Only this play zone ignores
  scroll gestures; the rest of the page scrolls normally.)
- There is **no speed cap** — the dot moves 1:1 with your input, so dodging is
  pure skill. The swept collision test keeps this fair: a fast dodge still
  collides if its path crosses a bullet, so you can't phase through them.

### Lives

- You start with **three lives** (every difficulty). A hit **costs one life** and
  grants a brief **invulnerability** (the dot flashes) so a single dense cluster
  can't drain several at once. At **zero lives** the run ends.

### Difficulty

Pick **Easy / Normal / Hard** on the game page (each keeps its own Best). Both
the **spawn rate** and **bullet speed** rise over time on a **softplus** curve
(`a + ln(B + e^(c·t))`): flat-ish early, then roughly linear with slope `c`, so a
run keeps escalating without end. Difficulty changes that rate/speed curve, its
special attack (Easy & Normal get telegraphed **lasers**, Hard gets **homing**
shots), and bullet size — Hard's bullets are smaller,
and on every difficulty sizes **skew small** so big ones are rare. Each run opens
with a short **3‑2‑1 countdown** so the first moment isn't a scramble.

### Tuning

All balance values live in `CONFIG` + `DIFFICULTIES` at the top of
`js/games/bullet-storm.js`.
