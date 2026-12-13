# Tangle

Public casual 3D toy at `games/tangle.html`. Guests can open it from the launcher.
Drag a piece, pin another or use multiple fingers. Drag empty space to orbit.
Reset, shuffle and adjust the shape, thickness and appearance at any time.
Expand Controls for keyboard and touch details. The launcher and game header
use the same Tangle line icon as the dashboard.

The public version keeps the 18-piece closed Freeform seed 5 at 1.6x, Balanced
(Comfort), Reshape + Slide, Enhanced drag and Classic / Harbor Inlet.
Virtual Hand remains on its experiment branch. Run `node tools/tangle/launcher-check.cjs`
to check guest entry and the remaining locked cards. The following sections
describe historical releases and research baselines.

## Appearance polish and WIP release (Phase 3.5.1, 2026-12-09)

Default: **18 closed segments, Freeform seed 5, 1.6× thickness, Sliding, Comfort,
Enhanced drag, Classic / Harbor · Inlet**. Comfort remains the existing
resistance 0.05 / friction 0.15 / locality 0.70 algorithm; Enhanced is the existing
`adaptive` response, renamed in English. No physics algorithm, centerline, joint
axis, collision geometry or tolerance changes accompany this polish.

The startup Freeform is a frozen generator-v2 record in `templates.js`, independently
validated on load. It avoids a random search at startup. The same seed can be
regenerated offline; small cross-engine trigonometric differences are expected in
the iterative walk, while each saved pose resets exactly. Seed 5 was compared with
0/1/7/12: its three-dimensional, open lobes make targets legible, with 0.364R
minimum conservative collider clearance at 1.6×. Shuffle increments the seed;
generation failures/cancellation preserve the previous legal model and holds.

Thickness is displayed as **0.5–2.5×, step 0.05×**. Internal values remain
50–250 in steps of five, with tube radius `0.18R × percent/100`.
**Reset thickness / 恢復預設粗細** returns to 1.6× and generates a legal shape at
the current category/seed. The main Reset restores the current configuration's
saved pose without reseeding or changing appearance. The header now uses the
shared arcade `game-topbar`, `back-link`, `game-title`, language switch and theme
tokens; local 44px controls and full-width playground remain. WIP/Prototype and
the launcher's existing access gate are preserved.

Appearance still exposes only family and palette. `appearance.js` separately owns
shared palette definitions, anchor distribution and surface response. There are six
families and 20 family/palette choices (14 distinct palettes): Soft Matte, Classic,
Metallic, Jelly, Iridescent and **Gradient**. Rainbow is one Gradient palette.
Harbor · Inlet uses deep blue, muted teal, sea glass and ivory; Harbor · Sea mist
uses lighter blue/aqua/pearl; Harbor · Marina uses navy, steel blue and sand.
Inlet is the default for its balance of dark curves and light grab landmarks;
Sea mist is softer and Marina has a stronger nautical contrast. Pastel remains.

Classic uses discrete segment bands. Gradient, Matte and Jelly use segment-center
color anchors and smoothstep interpolation between adjacent centers. The first
and last anchors wrap on loops; chain endpoints clamp to their own color.
The same Harbor palette has exactly the same anchor sequence in all four families.
Coordinates come from the local arc angle, so camera motion and deformation do not
move the colors. Curated, moderately saturated colors use RGB interpolation here;
Oklab conversion was not necessary for these transitions and was not added to the
fragment workload. Changing material updates uniforms, not simulation/Reset/grabs.

Metallic's previous 14-sided tube and sharp procedural reflection band exposed
facets. Render/picking tessellation is now **32 arc intervals × 48 radial sides**
(previously 24×14). Side normals remain correct smooth analytic vertex normals,
renormalized after interpolation; they were not replaced with face normals or
smoothed across separate joints. A smooth Gaussian studio band replaces the
cusp-shaped band. Only exposed chain end caps render, with corrected end-cap
winding. Internal joint discs are omitted, avoiding coincident cap artifacts.
The picking code uses this same mesh. Real small polygonal joint seams remain;
no collider or bend geometry is changed to hide them.

Jelly now uses **two visible front-surface layers**: a packed nearest-depth target,
a peeled second surface, nearest-depth prefill and one alpha-blended front surface.
This is four geometry passes, one persistent framebuffer/texture/depth renderbuffer,
and the existing shader/buffer. Alpha is roughly 0.84–0.97 at 1.6–2.5×, depending on
rim angle and thickness. A rear object contributes a small amount of actual color;
layers beyond the second are treated as opaque. There is no refraction, physical
volume absorption, scene reflection, or full order-independent transparency.
MSAA canvas samples and single-sample offscreen samples initially produced patchy
peeling; matching single-sample targets removes this failure. Render scale is
clamped to 1.25–1.75 device pixels per CSS pixel for modest supersampling. Packed
depth writes disable dithering. Depth range follows the model's view extent.

Validation and reproducible tools:

- `node tools/tangle/appearance-check.cjs`: 7,200 color-anchor/boundary cases,
  analytic mesh-normal checks, frozen startup validation and 7,200 manipulated
  states across Freeform/Coiled/Extended/Chain at 160/250%, with 1/5/10 grabs,
  Comfort, Sliding and Enhanced. Every state uses canonical geometry validation;
  each configuration has exact Reset. Maximum measured closure was below 1e-8R,
  self-penetration zero. Node default Freeform median CPU per 1/60-second input
  frame: 0.84/1.03/1.27 ms for 1/5/10 grabs; Coiled 250%: 2.91/3.69/3.98 ms.
- `node tools/tangle/browser-check.cjs --release`: initial defaults, 1.6× shortcut,
  exact Reset, Shuffle, failed/canceled/stale configuration requests, native CDP
  5/10 touches on Freeform, and desktop/portrait/landscape/tablet EN/zh layouts.
- `node tools/tangle/browser-check.cjs --appearance [--hardware]`: all 20 choices,
  pose/holds/Reset preservation, 50–250%, open 128, camera changes, picking and
  stable live buffer/program/texture/framebuffer/renderbuffer counts.
- `node tools/tangle/browser-check.cjs --visual-review [--hardware]`: 50 actual
  WebGL PNGs in `.cache/tangle-experiment-polish-*.png`: identical-palette mapping
  and unlit views; old/new Metal, Matte, normal and silhouette at two angles and
  two thicknesses; old/new/opaque Jelly with overlap; original/three new Harbor
  candidates and five startup seeds. Frame: 800×580 CSS, fixed scale within a
  shape. Rendering-only separated-arc fixture verifies rear-color transmission:
  about 75,972 changed pixels, versus zero in the opaque control. 120 GPU color
  samples agree with center/interpolated color expectations within 0.0025 RGB.
- `node tools/tangle/browser-check.cjs --render-cost [--hardware]`: compares
  `69bce70` with current rendering at identical **800×600 actual pixels**, 5 warmup
  and 30 draw+readPixels samples. This includes readback/driver time, not isolated
  GPU time or FPS. Old context uses MSAA; current uses matched single sampling.
  RTX 3050 Ti / ANGLE D3D11: Freeform Classic/Metal about 0.7→0.7 ms, Jelly
  0.7→0.9 ms; chain128 Jelly 0.8→2.2 ms. SwiftShader: Freeform Classic 7.9→5.4 ms,
  Metal 7.8→5.4 ms, Jelly 7.7→18.7 ms; chain128 Jelly 22.6→90.4 ms. Dense/long
  Jelly is expensive on software renderers; Classic/Matte are lighter alternatives.
- `node tools/tangle/launcher-check.cjs`: original locked/unlocked WIP access,
  return navigation and nine other game-page smoke checks. Local analytics uses
  an empty test endpoint; no test events are sent to production services.

Release regression rerun: original mode/root/open-chain regression; contact
61 cases / 306 derivatives; Sliding 66,000 steps; drag 15,360 states with exact
historical and frame-rate checks; feel 156,000 checks; thickness 51,600 + 9,600
states / 528,768 seam samples; generator 224 cases; Coiled 21,600 states;
constructive 39,600; comparison 50,400; expansion 2,132 combinations / 63,960
states. All passed. The previous phase's exhaustive open-count matrix remains
5,207 combinations / 34,671 states; it was not repeated for this rendering-only
polish. Geometry and simulation sources are unchanged from `69bce70`.

Desktop Chrome was checked with SwiftShader and an actual RTX 3050 Ti. Mobile
viewports/touch are emulated; **no physical phone or Safari validation** is claimed.
No external assets or frameworks were added. Rendering must support fragment highp
and the standard RGBA/depth framebuffer. Appearance preferences still reset on
reload. Physics remains an overdamped approximation with low-friction Sliding,
distributed deformation and root dependence; Smart Grip remains unimplemented.
All existing category/count restrictions and bounded Freeform failure behavior
remain. Research branches and `tmp_backup/` are retained.

## Phase 3.5 implementation record (superseded defaults/appearance)

Branch `feature/tangle-appearance-thickness` starts at published `80fd9a8`.
That phase ended locally without merge, push or deployment. Thickness expanded to
50–250% in 5% increments, preserving tube radius `0.18R × percent/100`.
The requested default is circular Extended 18 at 160%, Sliding/Relaxed/Responsive.
This is a visual preference, not a measured commercial-product calibration.

Existing Extended templates at every supported count and the thick Coiled 12+6
template remain legal through 250%. Freeform above 175% starts from Extended,
then uses the existing bounded, collision-validated walk. Older seeds through
175% retain their starting strategy. The original 18-segment baseline still
intersects at 200% and is correctly rejected; that does not constrain all loops.
`expansion-check.cjs` passed 2,132 cases / 63,960 manipulated states over every
5% step, all published closed category/count combinations, seeds 0/1/5, and open
counts 2/18/64/128. Failed configuration generation now preserves existing grabs
until a successful commit. Contact tolerances and kinematics remain unchanged.
The follow-up `expansion-check.cjs --all-open` also passes every integer open-chain
count 2–128 at every 5% step: 5,207 combinations / 34,671 manipulated states. It
uses 30 ticks at 50/55/100/160/175/200/225/250% and one tick at each intermediate
step, plus exact Reset. This complements the longer representative-count runs;
finite tests do not prove every arbitrary Freeform seed will exhaust its budget
successfully. Generator failure still rolls back without changing topology or
quietly reducing the requested thickness.

Appearance uses one native WebGL program and existing geometry buffers. Six families
provide 13 named palettes: Soft Matte (Sea glass/Soft clay), Classic (Harbor/Pastel),
Metallic (Silver/Rose gold/Petrol blue), Jelly (Lagoon/Sherbet), Iridescent
(Pearl/Mint pearl), and Rainbow (Daylight/Twilight). Classic Harbor is the default:
coordinated teal, sand and coral in a designed sequence, without two-segment blocks.
Appearance and palette changes update uniforms only: pose, velocities, grabs, feel,
thickness and Reset state are untouched. Shape changes reuse the selected material.
Reload starts at Classic; no appearance persistence or color-randomization UI is added.

Metal uses procedural studio-like reflection bands, directional highlights and
edge response, not scene reflections or a calibrated PBR environment. Jelly is an
**opaque translucency approximation**, with wrapped lighting/tinted edges and normal
depth writes. It deliberately has no alpha blending, refraction or true transmission,
so overlapping segments have stable occlusion and unchanged picking. Iridescence
depends on view-normal angle. Rainbow uses local arc angle plus physical segment
index divided by count: adjacent endpoints share a phase, including the closed-loop
wrap. Count changes redistribute the gradient; camera changes and deformation do not.
Existing discrete mesh seams remain visible, particularly in glossy materials.

`browser-check.cjs --appearance` captures actual same-pose 160% WebGL screenshots,
plus 250% Coiled views. It verifies all 13 palette changes preserve pose and active
grabs, every family renders after topology/shape/thickness changes, Reset retains
appearance, responsive layouts fit, and GPU buffer/program counts remain constant.
The release workflow and launcher/WIP smoke suites pass on this branch. Mesh radius
checks include 50/55/100/160/175/200/225/250%; adjacent seam sampling now includes
50/55/225/250% without adding collision exemptions.

The final Chrome SwiftShader run at 1280×900 reported 13.8–13.9 ms median across
all six presets, with p95 20.7–34.6 ms. Earlier loaded runs reached 21–27.8 ms median
and 83.4 ms p95. Concurrent regression load and software rasterization make these diagnostic numbers,
not isolated GPU timings or mobile FPS guarantees. The existing device-pixel-ratio
cap remains; Soft Matte/Classic are the simpler visual options. Safari, hardware GPU
and real phones remain unverified. No external textures, CDN, shader framework or
physical-material changes are introduced. PNGs and reports stay in ignored `.cache/`.

`browser-check.cjs --render-cost` compares the published `80fd9a8` renderer with
all six materials on identical Extended 18/160% geometry, camera and 640×480 output.
After five warm-up frames it measures 30 draw + full-frame `readPixels` samples per
case, forcing completion instead of timing queued WebGL submissions. SwiftShader
median costs were: published 4.5 ms; Matte 5.1; Classic 4.7; Metallic 5.1; Jelly 5.1;
Iridescent 5.1; Rainbow 4.7. These include readback and driver costs, not isolated
shader GPU time or interactive FPS. The new default is approximately +0.2 ms in
this measurement; the more elaborate appearances approximately +0.6 ms.

Regression: generator (224 cases), original Coiled, constructive candidates (39,600
states), geometry/contact (61 cases and 306 derivative checks), Sliding (66,000
steps), thickness (51,600 + 9,600 states and 528,768 seam samples), drag (15,360
states with exact historical/frame-rate checks), feel (156,000 checks), historical
root/open-chain regression, and release/launcher browser checks pass. Old invalid
range assertions now use 49/251%; rejection of the truly overlapping original
200% closed seed remains. No tolerance or collision exemption was loosened.

Phase 3.3 research history remains on `experiment/tangle-closed-generator`.
The Phase 3.5.1 section above owns the current player interface and defaults;
the following historical sections retain earlier settings and conclusions.

## Phase 3.4 player UX (2026-12-08)

Primary controls are Coiled/Extended/Freeform, count, thickness, Loop/Chain, Reset
and Shuffle. Changing configuration commits on `change`, after generation and
canonical validation, with a fresh Reset snapshot. Cancellation and failure restore
all visible committed settings; stale results are discarded. Reset never reseeds.
All 60–175% thickness steps generate compatible starting shapes, including the
previously awkward Coiled 100→150 transition. Open chains preserve 2–128 segments.
Loop counts are restricted before submission: Coiled 18; Extended
4/8/12/16/18/20/24/32; Freeform those counts except 4. Changing to Coiled selects 18.
Unsupported injected values are rejected without partially changing the model.

Coiled selects constructive14 at 60–100%, refined 13+5 at 105–150%, and the existing
12+6 at 155–175%. Seed does not randomize Coiled. Extended 18 alternates circular
and elongated variants through Shuffle; other Extended counts disable Shuffle.
Freeform retains bounded seeded generation, cancellation and validation. Original,
Surprise and research candidate names are absent from the main player path; research
fixtures and comparison tools remain available. Legacy/Reshape/Move, seed, physics
sliders and Standard/Responsive comparison remain in collapsed Advanced settings.

Default is 18-segment circular Extended, Loop, 100%, Sliding, Relaxed and Responsive.
The open silhouette exposes individual grab targets; compact Coiled is one selection
away. Relaxed retains the released feel, while Comfort stays available in Advanced.
Responsive preserves stronger manipulation with the existing bounded solver; Standard
is a manual fallback. No solver, collider, renderer, generator algorithm or tolerance
was changed by this UX phase. Preferences do not persist physical configurations;
reload uses the documented default, while shared language preferences still persist.

`release-check.cjs` validates 10,800 manipulated states across all nine 60–100%
constructive14 steps, Relaxed/Comfort and Standard/Responsive, with exact Reset.
`browser-check.cjs --release` checks atomic failure injection, cancellation, stale
results, all 24 thickness steps, transitions, five/ten native emulated touches,
English/Chinese and 320/390/768/844/1280 layouts. Retained heap after the combined
switching/input test increased about 0.54 MB after forced GC; GPU buffer/program
counts remained constant. This bounded test does not prove absence of every leak.
`launcher-check.cjs` passes the original WIP gate and nine-page Gamebox smoke checks.
Chrome emulation is not real-phone or Safari validation. Before/after solver wall
timings are noisy under concurrent regression workloads; the physics implementation
is byte-identical to `c7628a6`, and no precise speedup or mobile FPS is claimed.

Local release browser readiness was about 481 ms and the sampled Freeform 8
generation about 182 ms. Baseline/current Relaxed tick wall time was approximately
0.383/0.355 ms; Inspired measurements varied substantially (0.283 baseline versus
0.760–0.982 ms in subsequent runs). These runs overlapped other regression work and
are not a controlled performance claim. Solver code is identical; frame cost still
depends on shape, contacts and Responsive substeps. The research benchmark retains
the same-input Standard/Responsive comparison. No true-device performance guarantee
is made. Run `node tools/tangle/browser-check.cjs --release --live` to repeat player
flow checks against GitHub Pages; this only changes local browser state.

Release regression passed: generator (224 cases), Coiled (21,600 states), contact
(61 cases / 306 derivatives), Sliding (66,000 steps), comparison (50,400 checks),
historical/root/open-chain regression, thickness (51,600 + 9,600 states / 293,760
seam samples), feel (156,000 checks), constructive candidates (39,600 states), and
drag benchmark regression (15,360 states, exact Phase 3 and frame-rate baselines).
The release-specific all-thickness and browser checks above also pass. Raw output
is ignored in `.cache/release-*`; no temporary output or backup is included.

### Integration baseline and initial audit (historical)

Release branch `release/tangle-ux-consolidation` starts at freshly fetched
`origin/main` (`84fec24`), with only Tangle page/styles/modules/tools/documentation
integrated from `c7628a6`. Other games, shared documentation and the WIP gate retain
their latest main versions. Experiment history and `tmp_backup/` are preserved.
The existing generator suite (224 cases) and full Chrome browser suite pass on
this integration baseline, including five-touch input, layout and relative paths.
This is not yet the consolidated UX and has not been published.

Audit: canvas/Reset/pins/camera remain; category/count/thickness become the primary
controls. Closed counts must be constrained by category, while Chain keeps 2–128.
Candidate IDs and seeds belong in research/advanced tools. Solver, feel sliders
and drag-response comparisons remain outside the primary path. Shuffle must only
be enabled where actual diversity exists. Reset must never reseed.

Outstanding implementation: replace the current `sim.setThickness` UI workflow
with a complete generated/validated configuration transaction, including renderer,
picking, Reset snapshot and grab cleanup. Cancellation/failure must restore all
controls to the committed settings; stale asynchronous results must be discarded.
Evaluate constructive14 at every 60–100% UI step, use validated thicker templates,
compare default shapes and Comfort/Relaxed, simplify bilingual UI, and add repeated
transition/failure/5-and-10-pointer/resource tests. Full release regression,
performance comparison, WIP gate checks, safe main integration, push and actual
GitHub Pages revision verification remain required. No Phase 3.4 release gate has
yet been declared passed; Chrome emulation does not establish real-phone behavior.

## Recovery baseline

Commit `b630397` preserves the recovered HTML, five modules and reconstructed CSS.
The six recovered source files were compared byte-for-byte against `tmp_backup`.
A verified external backup exists at
`C:\Users\USER\gamebox-backups\tangle-baseline-20261203-111352`.
The shared `js/arcade.js` remains the current GameBox version. Neither the launcher
nor main is part of this experiment. `tmp_backup` remains untracked and untouched.

Original core-check, browser-check, benchmark and architecture documentation were
not recovered. In particular, the historic 14,971 checks are not a current result.
The recovery smoke check was rerun before the baseline commit: HTTP under a subpath,
direct file URLs, desktop drag/pins, five emulated touches at 390/320 portrait and
844 landscape, language switching and configuration rejection passed. Its scratch
runner/results remain in ignored `.cache/tangle-restore-*`.

## Investigation

The model uses rigid quarter-circle forward kinematics. Each stored joint angle
rotates the downstream chain around the shared endpoint tangent. The last closed
joint is implicit: endpoint and tangent closure are solved with a damped six-row
Jacobian, rank five in regular configurations. Only position targets enter the drag
objective; screen drag selects a camera-parallel plane, with wheel depth adjustment.

Legacy applies forces to global translation/rotation and upstream joint columns.
Body zero has no upstream joint column, so dragging it cannot articulate the chain.
The serial root and downstream inertia weighting therefore bias response by index.
Global movement satisfies the drag without changing closure or self-collision.
Null-space projection, damping and conservative collision backtracking further
reduce articulation, particularly at contact. Higher force alone does not solve this.

## Reproducible measurements

Run `node tools/tangle/compare.cjs` from the repository root. JSON is printed to
stdout. It runs on the baseline as well as later solver milestones. No dependencies.
Pairwise midpoint-distance RMS measures shape independently of all translations and
rotations. Joint-angle RMS alone is not treated as shape change. Translation means
centroid displacement, not root displacement. CPU timing includes diagnostics and
assertions; it is not browser frame time or real-device performance.

## Phase 1 implementation

Legacy remains the default and uses the baseline force, damping and integration
path. Reshape removes each internal Jacobian column's centroid velocity and its
least-squares infinitesimal rigid rotation, then normalizes by the resulting
shape-space inertia. The drag gradient now acts on all internal columns, including
when the selected point is on body zero. Global translation/rotation has weight
0.04; internal force gain remains 32, and angular speed bounds are unchanged.
After closure correction, the root compensates the resulting centroid/rotation
motion. Endpoint closure, capsule tests, midpoint collision sampling and eight
transactional backtracking attempts are still shared by all modes.

Move uses only the original global translation/rotation objectives; its joint angles
remain unchanged. Switching modes clears holds and velocity without modifying the
pose. Reset returns to the same validated initial shape in the selected mode.
Mouse/touch mapping, pins and independently tracked pointer IDs remain intact.
Contact markers can be hidden. Empty-space camera controls are unchanged.

## Phase 1 validation and observed limits (historical)

Commands, from the repo root:

- `node tools/tangle/compare.cjs`: 37,800 states across three modes, including
  single/root drags, opposing targets, depth twist, small repeated motions, five
  grabs, conflicting targets on the same point, collision-heavy inputs, 60 seconds
  of simulated manipulation and release/re-grab. Outputs JSON to stdout.
- `node tools/tangle/regression.cjs`: exact Legacy state equivalence to commit
  `b630397`, all 18 choices of root for the same physical grasp, and open chains
  of 2/18/36/64/128 segments in all modes. Requires Git and the baseline commit.
- `node tools/tangle/browser-check.cjs`: local headless Chrome/CDP (Windows Chrome
  path in the runner), static subpath and file URLs, desktop inputs, three viewport
  sizes in every mode, five touches, ten touches and mode changes while held,
  EN/zh, configuration validation and marker toggle. Saves screenshots/results to
  ignored `.cache/`. Uses an isolated profile, closes its browser/server afterward.

The comparison also fits the best rigid transform with a quaternion least-squares
fit. `globalRotation` is the fit angle in radians; `alignedRMS` is the residual
point displacement after removing rotation and translation. A known rigid rotation
and translation fixture validates the metrics independently of the simulator.

Representative results (bend radius R=1, 600 fixed steps, small repeated motion):

| Metric | Legacy | Reshape | Move |
|---|---:|---:|---:|
| Centroid displacement / R | 0.1881 | 0.0116 | 0.1951 |
| Pair-distance shape RMS / R | 0.0214 | 0.1912 | <1e-14 |
| Best-fit residual RMS / R | 0.0291 | 0.2398 | <1e-14 |
| Best-fit global rotation / rad | 0.0332 | 0.0065 | 0.0408 |
| Mean target error / R | 0.0936 | 0.1162 | 0.1179 |
| Node ms/step, including checks | 0.140 | 0.218 | 0.123 |

These measurements demonstrate more shape response, not better subjective feel.
With a larger 60-second drag, Reshape has 7.887 backtracks per step, almost the
maximum eight, versus Legacy's 0.076. Rejection instrumentation identifies final
capsule collision tests as the cause (56,786 rejected attempts), not closure failure
or the motion cap. Mean target error increases to 0.887R versus Legacy's 0.416R.
Reshape's measured cost rises to 0.571 ms/step versus Legacy's 0.148. This is a
contact-sticking limitation, not a reason to weaken collisions.

Root-reindexed Reshape results are valid but unequal: shape RMS 0.1404–0.2083R
for the same physical input. Removing the rigid component fixes the completely
unresponsive root grasp but does not remove the diagonal mobility/serial-coordinate
bias. No claim of root invariance is made.

The comparison's maximum joint position and axis errors were below 1e-8; capsule
penetration was zero. These are conservative sampled capsules, not exact continuous
collision detection. There is still no inertial rigid-body/contact dynamics solver.

Chrome software-WebGL, 390x844, DPR 1, five held emulated touches, 60 measured RAF
intervals after 10 warm-up intervals: median about 6.9-7.0 ms, p95 about 7.0 ms in all
three modes; smoothed simulation time about 0.32/0.49/0.32 ms for Legacy/Reshape/Move.
This is a short desktop measurement, not hardware-mobile FPS or an isolated GPU
benchmark. Real phones, prolonged thermal performance and subjective feel are untested.

## Phase 1 decision (historical)

Smart Grip is deliberately deferred under the specification's Phase 1 exit option.
The contact-heavy experiment reveals a limiting solver behavior: repeated collision
rejection leaves no useful sliding direction. Adding palm contacts or handoffs now
would obscure this limitation and could further overconstrain manipulation.
There is no virtual hand, automatic contact selection, squeeze gesture or handoff
implementation in this milestone. Smart Grip's usability and continuity remain
unanswered; Move is a separate intent control, not a substitute for Smart Grip.

Next: add distance/contact-normal diagnostics, test admissible tangential steps
against the same collision checks, and reduce sensitivity to root indexing. Then
prototype two soft contacts with gradual handoff while the user actively moves.
Only proceed to a rendered 3D hand after the contact prototype and real-device
playtests show a benefit. Keep this branch and all modes as WIP; no homepage entry,
merge, push or deployment is authorized.

## Phase 1.5: contact-aware sliding

Baseline: `8de68f2`. Before edits, all three existing Node/browser checks passed.
The existing modes remain unchanged; the experiment is a fourth selector option,
**Reshape + Sliding** (`sliding`). Legacy remains the default. Smart Grip remains
out of scope. The input architecture and collider are unchanged.

### Cause and geometry audit

Rejection scaled the entire joint vector, including valid tangential components.
The next tick repeated the same inward objective, effectively locking contact even
though no surface friction term exists. Damping, rotational resistance and physical
friction are distinct from this numerical failure.

The eight chord capsules inflate tube radius by the chord sagitta, 0.004815R each.
In a deliberately near-contact parallel-arc sweep (61 offsets from 0.355R through
0.385R), 20 offsets are rejected even though the exact swept-circle tubes do not
penetrate, and zero sampled penetrations are missed. Identical parallel arcs give
an extra blocked band of 0.009631R. A centerline Hausdorff bound gives a general
clearance overestimate of at most 0.019261R for the swept-sphere tube model.
These are not scene-wide false-positive/false-negative rates. Flat rendered end
caps and spherical collider ends are also different; immediate neighbors retain
exactly the baseline exemption. Non-adjacent and next-nearest segments are checked.
No collider shrinkage, exemption change or tolerance relaxation was made.

The isolated tests distinguish inward blocking from allowed tangent/separating
velocities, check two simultaneous normals, and validate 306 point Jacobian
components against finite differences. Normal witnesses use closest points on
capsule centerlines. Coincident centerlines have no reliable normal and are skipped
by contact generation; the unchanged penetration gate still rejects such a candidate.

### Solver

For each nearby capsule pair, compute gap and unit normal. Map relative point
velocity to the internal angle coordinates. Global rigid motion cancels from this
normal-distance derivative. Project each mobility-weighted contact direction into
the closure Jacobian null space. Up to 12 sequential half-space projection sweeps
remove approaching normal velocity while retaining tangent and separation motion.
All candidate poses still go through nonlinear closure correction, motion bounds,
full nonpenetration checks, midpoint sampling and the eight-attempt line search.

The proximity search band is 0.08R; it predicts potential contact rather than
inflating the collider. The desired remaining clearance is 0.00002R, a small positive
buffer for linearization error, not permitted penetration. Normal constraint:
`J_contact * velocity >= (buffer - gap) / step`. No friction or damping parameter
was added. Maximum 256 closest capsule rows are projected; omitted rows still
participate in the final collision gate. Normal constraints can be mutually
infeasible, and nonlinear corrections can invalidate a linear prediction: rejection
is retained as a safety fallback. This is not exact CCD or an exact constrained QP.

Diagnostics expose row count, truncated rows, correction count, sweep count,
pre-speed-limit normal residual, contact CPU time, accepted near-contact/sliding
steps and contact-relative travel. The on-screen Diagnostics panel shows principal
contact counters/time; the remaining values are available through
`TanglePrototype.diagnostics()`. No debug geometry is forced on the player.

### Reproduction

All commands are run from the repo root, no package installation:

```sh
node tools/tangle/contact-check.cjs
node tools/tangle/sliding-check.cjs
node tools/tangle/compare.cjs
node tools/tangle/regression.cjs
node tools/tangle/benchmark.cjs
node tools/tangle/browser-check.cjs
```

The new independent sliding check measures both modes with the same witness method:
freeze old material points, express relative displacement in the other segment's
frame, remove the normal component, and count travel only if that segment pair is
within 0.002R both before and after the step. It excludes whole-object motion.
Travel sums the largest contact-patch displacement per step, not finger displacement
or one continuous surface track. Stalling means no displacement above 0.000001R
while a near contact exists. It must not be interpreted as a user-study score.

### Results

Fixed 18-segment seed, 60 seconds / 7,200 steps, identical continuous input:

| Metric | Reshape rollback | Reshape + Sliding |
|---|---:|---:|
| Mean rollback attempts / step | 7.887 | 0.040 |
| Mean target error / R | 0.887 | 0.467 |
| Contact-relative tangent travel / R | 0.074 | 36.458 |
| Steps with measured sustained sliding | 54 | 4,718 |
| Longest near-contact stall / seconds | 42.233 | 0.0083 |
| Distinct near-contact segment pairs | 2 | 20 |
| Steps with multiple near-contact pairs | 6,597 | 1,786 |
| Node tick CPU ms, excluding diagnostics | 0.531 | 0.335 |

Ten scenarios per mode cover continuous, opposing, depth twist, dense contact,
changing depth across contacts, repeated contact/separation, five conflicting grabs,
rapid reversal, two-minute manipulation, and release/re-grab/reset (66,000 nominal
steps, plus release stability checks). The two-minute sliding case measured 64.64R
contact-relative travel across 31 segment pairs, with no stall beyond one step.
The opposing-grab case still stalled for 1.52 seconds versus 2.29 seconds originally;
not every contact has been unlocked. Rapid reversals slightly increased target
error (1.077R to 1.079R). Five contradictory targets on the same point largely
cancel, with no contact sliding claimed for that scenario.

Across this suite, maximum joint position error was 9.997e-9R and axis error
8.883e-9, rigidity remained within 1e-10, and capsule penetration was zero. Per-step
motion remained below 0.2 tube radii. At most 87 contact rows were encountered,
below the 256-row cap. The common comparison suite also passes all four modes
(50,400 states), including rigid-fit shape metrics. The regression verifies exact
Legacy equivalence to `b630397` and all three old modes to `8de68f2`. All 18 physical
root reindexings run in both Reshape variants; the shape-RMS range remains
0.140419-0.208275R, neither solved nor enlarged. Open chains 2/18/36/64/128 pass
in all modes. These results establish sampled validity, not a proof against every
continuous-time collision or every possible configuration.

Node v26.13.0 benchmark, 1,200 steps with 200 warm-up steps excluded:

| Configuration | Reshape CPU ms/step | Sliding CPU ms/step | Contact portion ms |
|---|---:|---:|---:|
| 18 closed, contact workload | 0.550 | 0.266 | 0.079 |
| 36 open, sparse | 0.369 | 0.472 | 0.068 |
| 64 open, sparse | 0.925 | 1.132 | 0.135 |

Contact solving adds work in free space, but avoids costly repeated rejection in
the stalled case. These averages do not establish a worst-case real-time guarantee.

Chrome software WebGL passed all four modes at 390x844, 320x640 and 844x390,
five and ten native CDP contacts, mode switching while held, EN/zh, direct file and
HTTP subpath loads. Sliding lifecycle tests cover native touch cancellation,
synthetic blur/Escape/persisted pagehide/pageshow and Reset. Touch cases run together
before switching back to desktop emulation: this Chrome build sometimes fails to
dispatch any touch events after toggling desktop then mobile emulation in one target.
That test-harness failure was diagnosed with an empty DOM event trace; the app was
not changed to mask it. No real phone or thermal endurance validation was performed.

The browser's separate 1,200-step contact workload measured 0.706 ms/step for
Reshape and 0.337 for Sliding. The separate rendered five-touch sample had median
RAF intervals about 6.9 ms and p95 about 7 ms; smoothed simulation CPU was about
0.45 vs 0.58 ms/step. Renderer timing is a short headless/desktop observation, not a
mobile FPS claim or a measurement of the long contact workload.

### Remaining work

There is reproducible evidence of legal low-friction sliding and reduced artificial
locking. Contact normals still switch across capsule seams; there is no persistent
manifold, exact CCD or physical friction model. Multiple opposing contacts can
still cause stalls; the root bias is unchanged. Before Smart Grip, playtest on real
phones and inspect the remaining opposing-grab stalls/residuals. A small soft-contact
handoff prototype is now better supported by evidence, but no hand implementation
or further scope is included here. Keep all work local on the experiment branch.

## Playable WIP release (Phase 1.6)

The GameBox launcher lists **Tangle**, with a WIP badge and the existing shared
WIP gate, including its backstage and admin access rules. No direct-entry exception
is granted to Tangle. Default page configuration:
18 segments, closed loop, Reshape + Sliding, diagnostics and advanced settings
collapsed. The simulator's internal default remains Legacy for reproducible tools;
the page explicitly selects Sliding. No physics files or input mapping changed.

Drag curves to play; multiple fingers hold independent points. Drag empty space to
orbit and pinch it to zoom. Desktop: Shift-click or Pin points holds a segment;
right-drag orbits, wheel zooms, and wheel while holding moves in depth. Release all
clears holds. Reset restores the current configuration. Advanced settings retain
Legacy, Reshape, Move, contact markers and open-chain counts from 2 to 128. Only
18 is supported for closed loops. Short mouse/touch hints adapt to pointer type.

Known limits: this is not full rigid-body dynamics; sliding is nearly frictionless,
shape response can spread across the entire chain, full joint resistance and surface
friction are absent, root dependence remains, and Smart Grip is not implemented.
The historical research sections above remain preserved; their no-publication rules
and default-mode statements describe those earlier milestones. Phase 1.6 explicitly
authorizes main integration and GitHub Pages publication after validation.

Run the six Tangle commands listed above. Release checks additionally cover default
Sliding, collapsed panels, tablet layout, standard WIP-gated launcher navigation, and existing
Sumbreak/browser smoke tests. No real-device mobile test was performed. Future
physics feel and Smart Grip research should use a new experiment branch; do not
change this release's successful interaction behavior during UI maintenance.

Run `node tools/tangle/launcher-check.cjs` for the release entry regression: a mocked
anonymous player sees the ordinary WIP gate; backstage access still asks for
confirmation; entering Tangle selects Sliding and the return link works. The test
reuses the existing Sumbreak browser harness and its nine-game smoke checks.

## Phase 1.7: custom tube thickness (local experiment)

Branch `experiment/tangle-physics-feel`, published comparison baseline `82b52b9`.
No publication or main integration is authorized for this experiment.

This milestone originally accepted 60-135% of the standard tube radius (0.18R).
The proposed 140% exceeded the then-imposed tube/radius <= 0.25 guard; 135% stayed
inside it. The thickness-extension investigation below supersedes that conservative
guard; it was not a proven geometric limit. Centerlines, joint endpoints, axes and topology are unchanged.
`setThickness` validates both the current pose and reset seed before changing config.
An invalid increase leaves pose, config and holds untouched. Successful changes
release holds and velocity; view geometry and picking are replaced in the existing
GPU buffer without resetting the camera. The standard button also respects current
collisions; Reset then retry if the current thin configuration cannot accept 100%.
Reset retains the chosen thickness; creating another chain retains it too.

`node tools/tangle/thickness-check.cjs` checks 5,040 dynamic states at 60/100/135%,
closed 18 and open 2/36/64/128, mesh radius and capsule sagitta, invalid changes,
contact-pose rejection, reset and exact 100% trajectories against published source
for all four modes. Each mesh is 50,400 bytes at every thickness. Browser checks
cycle 30 changes and verify unchanged pose/camera and stable live WebGL buffer and
program counts. This checks resource lifetime, not total process heap/driver memory.
The existing regression/comparison/browser checks remain required.

## Phase 2: physics feel (local experiment)

This experiment remains local on `experiment/tangle-physics-feel`; main and the
published WIP gate remain at `82b52b9`. Phase 1.7 is independently available in
`2b6abe4`. Phase 2 does not authorize push, merge or deployment.

The page still starts at 18 closed segments, 100% thickness, Sliding and **Relaxed**.
Advanced settings add three dimensionless 0-1 controls and presets:

| Preset | Joint resistance | Surface friction | Locality |
|---|---:|---:|---:|
| Relaxed | 0 | 0 | 0 |
| Realistic-inspired | 0.35 | 0.25 | 0.70 |

Changing feel releases holds without changing pose; Reset and new-chain creation
retain the chosen settings. Legacy and Move ignore these controls; resistance and
locality affect Reshape and Sliding, while friction requires Sliding. EN/zh labels
explain that these controls are coupled kinematic approximations. `snapshot()` keeps
its previous geometry/config contract; record `sim.feel` alongside it for experiments.

### Models and boundaries

For each stored joint, distance d is the shortest graph distance from either endpoint
segment to any grabbed segment (both directions around a closed loop). Its existing
mobility is multiplied by `max(0.15, 1 / (1 + locality * (d / 3)^2)) /
(1 + 2 * resistance)`. The same mobility participates in target response, closure
and contact projection. Remote joints remain movable. Resistance limits response
through weighted optimization; it is not a measured torque or material coefficient.
This graph weighting does not eliminate the serial-coordinate root or implicit
closing-joint bias. Zero controls bypass the weighting to retain the published path.

Surface friction acts only within a 0.002R surface gap, not throughout the 0.08R
predictive contact band. Two surface-witness tangent Jacobians define a regularized
2x2 solve in the closure nullspace. The correction is bounded by the friction control
times the accumulated normal velocity correction from contact projection. That normal
correction is a drag-pressure proxy, not a physical normal force. Normal projection
runs again after friction; nonlinear closure, bounded motion, collision and midpoint
validation still apply unchanged. The 256-row limit and bounded projection sweeps
remain. Friction does not implement rejection as resistance.

There is no persistent static-friction state, contact manifold, physical force
transmission or calibrated static/dynamic friction law. Contact switching and coupled
trajectories mean increasing a control need not monotonically reduce total sliding.
These controls are experimental, not evidence that the resulting feel is more realistic.

### Reproducible comparison and results

Run the commands in `docs/DEBUG.md`. `feel-check.cjs` compares Relaxed, each individual
control, and Inspired at 60/100/135% thickness with the same initial seed and target
paths: single grab, opposing grabs, twist, five grabs, dense contact and 60 simulated
seconds of motion. It records rigid-fit rotation/residual, pair-distance shape change,
translation, joint travel, target error, contact travel and accepted/stationary/rejected
steps, friction corrections, iterations and tick/contact CPU. Joint travel includes
the implicit closing joint; near means <=2 graph edges and remote means >=5.

At 100% thickness, the 7,200-step long scenario produced:

| Metric | Relaxed | Realistic-inspired |
|---|---:|---:|
| Pair-distance shape RMS (R) | 1.3924 | 1.0077 |
| Rigid-fit residual RMS (R) | 1.9918 | 1.7757 |
| Global fitted rotation (rad) | 1.8398 | 0.6117 |
| Centroid translation (R) | 0.1530 | 0.1560 |
| Near / remote accumulated joint rotation (rad) | 104.14 / 93.39 | 82.68 / 43.34 |
| Remote share of all joint travel | 34.27% | 25.91% |
| Mean grab error (R) | 0.4672 | 0.6162 |
| Accumulated contact tangential travel (R) | 36.975 | 6.832 |
| Accepted contact steps / sliding steps | 4749 / 4749 | 2694 / 2694 |
| Rejected steps | 0 | 0 |
| Mean closure iterations | 1.131 | 1.006 |
| Tick CPU / contact portion (ms) | 0.339 / 0.127 | 0.281 / 0.088 |

Locality alone reduced remote share to 29.82%, with grab error 0.5188R. Resistance
alone had 36.17% remote share and 0.5668R grab error: resistance is not itself a
locality model. Friction alone yielded 31.839R contact travel and 0.4733R grab error;
other paths can increase travel after trajectory changes. Fewer moving contacts and
smaller motion partly explain Inspired's lower measured CPU; this is not a solver
speedup or proof against sticking. Stationary accepted-contact counts are diagnostic
threshold classifications, not physical static-friction measurements.

All 156,000 feel-check states passed the unchanged position/axis <1e-6,
penetration <=1e-9 and rigidity <1e-10 assertions, including 3,000 extreme-control
states on closed 18 and open 2/36/64/128 at thin/thick limits. Release settles to rest;
invalid controls preserve state. The long comparison's position/axis errors stayed
below 1e-8. Existing contact checks (306 Jacobian checks), 66,000 Sliding comparison
states, 50,400 four-mode comparison states and 5,040 thickness states passed.
The 100% Relaxed trajectories match published `82b52b9` exactly in all four modes;
the earlier Legacy/Reshape/Move reference comparisons also pass.

Root reindexing covers all 18 roots in both Reshape variants for each preset.
Sliding's shape-RMS coefficient of variation grows from **12.31% to 21.40%**
(ranges 0.14042-0.20827R versus 0.08144-0.14532R). Thus relative root dependence
is worse, despite the smaller absolute deformation. Do not promote Inspired to the
default on the basis of its locality metric. A different coordinate formulation is
future research, not implemented here.

Isolated Node v26.13.0 benchmark, 1,200 steps / first 200 excluded, tick CPU only:

| Configuration | Relaxed ms/step | Inspired ms/step |
|---|---:|---:|
| 18 closed, 60% | 0.275 | 0.269 |
| 18 closed, 100% | 0.296 | 0.265 |
| 18 closed, 135% | 0.249 | 0.265 |
| 36 open, 100% | 0.458 | 0.462 |
| 64 open, 100% | 1.228 | 1.161 |

Chrome's separate 1,200-step contact sample measured 0.360 / 0.269 ms per step.
Headless software-WebGL frame intervals were median 6.9 ms / p95 7 ms in the short
rendered sample; these are neither phone FPS nor worst-case latency guarantees.
Browser validation passed all modes at 390x844, 320x640, 844x390 and 768x1024,
five/ten native CDP touches, pointer cleanup, desktop controls, EN/zh, expanded-panel
overflow, subpath HTTP and file loading, thickness resource reuse and preset changes.
No JavaScript errors or missing resources were reported. No physical-phone,
thermal-endurance, total-heap/VRAM or human comparative-feel validation was performed.

Keep Relaxed as the baseline. Next, conduct real-device playtests and compare error
versus locality across roots before tuning Inspired. Persistent contacts and a proper
force/friction model need separate research. Smart Grip, virtual hands, new modes and
backend features remain unimplemented. Historical Phase 0/1/1.5/1.6 findings above
are retained; this local experiment does not change their published release status.

## Thickness extension: validated 60-175% range

The local experiment now accepts **60-175%**, in 5% UI steps, with one shared upper
limit for open and closed chains. Default remains 100%, Relaxed, Sliding. The user
preference **Comfort** is saved as resistance 0.05, friction 0.15, locality 0.70 in
Advanced Settings. It changes no solver formula and is not a new interaction mode.
No main integration, push or deployment is included.

### Why the old guard could be extended

Let R be the quarter-circle centerline radius and r the tube radius. Relative to a
shared connector plane, the axial coordinate of an incoming surface point is
`-(R + r*cos(phi))*sin(s)` and that of an outgoing point is
`+(R + r*cos(phi))*sin(t)`, where s/t measure arc angle away from the connector.
For r < R, the interiors lie strictly on opposite sides, regardless of joint twist.
Only the common end disk meets. Each individual quarter-tube is also regular for
r < R. Thus the old r <= 0.25R guard was sufficient but unnecessarily restrictive.
175% uses r = 0.315R. The proof assumes the existing aligned joint geometry;
closure/axis tolerances have not changed.

The capsule approximation has rounded endcaps which artificially overlap at a
connector. Immediate-neighbor exemptions therefore remain appropriate and unchanged;
no second-neighbor or other collision pair was removed. Non-neighbors still use
the full tube radius plus the existing eight-slice chord sagitta
`R*(1-cos(pi/32))`. Contacts and acceptance use this same conservative radius.
Rendering and picking share the generated mesh at r; no collider was shrunk and
no penetration tolerance was relaxed. There are no solver or feel-model changes.

### Candidate results and the stopping point

| Thickness | Tube radius / R | Existing 18-loop seed | Decision |
|---|---:|---|---|
| 100% | 0.180 | Legal | Baseline retained |
| 135% | 0.243 | Legal | Baseline retained |
| 150% | 0.270 | Legal | Supported and dynamically tested |
| 175% | 0.315 | Legal | Supported maximum |
| 190% | 0.342 | Legal but near seed contact | Static probe only; not exposed |
| 195% | 0.351 | Two colliding non-neighbor pairs | Rejected |
| 200% | 0.360 | Two colliding non-neighbor pairs | Rejected |

At 200%, capsule penetration in the seed is 0.033463R. Independently minimizing
distance between analytic arcs 5 and 17 (zero-based) gives an interior common-normal
witness at t = u = 0.684509 radians, distance 0.688044R, below the 0.72R tube
diameter. Therefore this is actual tube overlap, not just capsule conservatism.
The same pair has approximately 0.058044R analytic clearance at 175%, and the
minimum conservative seed gap is 0.056537R. The seed's conservative collision
boundary is about 190.7%; that is not a validated playable upper limit. We chose
175% as the highest requested candidate with clearance and dynamic evidence, not
as a mathematical maximum for every possible shape.

Open-chain seeds with 2/18/36/64/128 segments are legal at 200% in a diagnostic
probe, but no topology-specific 200% option is exposed. Replacing the closed seed,
changing collision geometry or tuning the solver to approach its boundary would
be separate work. Existing thin poses can already prevent increasing to 175%; the
operation is atomic and refuses them. Reset then increase, or choose a smaller value.

### Validation and measured tradeoffs

`thickness-check.cjs` now checks 293,760 analytic seam samples across 72 twists,
three bend radii and five candidate thicknesses, in addition to the halfspace
argument. It checks render radius, unchanged mesh size (50,400 bytes), collider
sagitta, contact gaps, seed obstruction, scale endpoints, Reset, invalid inputs
and atomic refusal. Dynamic validation includes 51,600 states across thicknesses,
Relaxed/Comfort/Inspired, 18 closed and 2/18/36/64/128 open, with one/five holds;
another 9,600 states cover all four modes at 150/175% with two holds.

In the Sliding comparison matrix, every scenario moved, no step was rejected,
no contact rows were truncated (peak 33), and position/axis error stayed below
1e-8. The tests retain penetration <=1e-9 and rigidity <1e-10. Ten attempted
increases in contact poses were correctly refused. All four modes at 100/135%,
with Relaxed/Inspired and the Comfort parameter combination, match `08f95af`
snapshots exactly over the fixed two-grab traces. Published 100% trajectories
still match `82b52b9`. Existing contact, comparison and regression suites pass.

The 1,200-step three-axis single-grab closed-loop comparison gives:

| Thickness | Relaxed mean target error (R) | Relaxed sliding steps | Relaxed backtracks | Comfort mean target error (R) |
|---|---:|---:|---:|---:|
| 100% | 0.5077 | 234 | 7 | 0.6489 |
| 135% | 0.5019 | 233 | 17 | 0.6162 |
| 150% | 0.5086 | 244 | 26 | 0.6143 |
| 175% | 0.5242 | 276 | 37 | 0.6228 |

Thicker tubes remain movable and slide, but have less free space and can require
more backtracking. These are sampled trajectories, not proof against all stalls or
continuous-time intersections. No friction/locality changes were made to conceal this.

`node tools/tangle/benchmark.cjs --thickness` measures the same 1,200-step targets
at every radius, excluding 200 warm-up steps and all rendering/diagnostics. Node
v26.13.0 on this desktop, mean CPU ms/step:

| Thickness | 18 closed Relaxed | 18 closed Comfort | 18 closed Inspired | 36 open Relaxed | 64 open Relaxed |
|---|---:|---:|---:|---:|---:|
| 100% | 0.304 | 0.281 | 0.275 | 0.481 | 1.191 |
| 135% | 0.276 | 0.287 | 0.274 | 0.489 | 1.313 |
| 150% | 0.287 | 0.295 | 0.273 | 0.507 | 1.320 |
| 175% | 0.292 | 0.309 | 0.288 | 0.497 | 1.200 |

Timing is workload/hardware dependent; different radii follow different trajectories.
The benchmark ran separately from Chrome and other tests. Chrome passed Comfort
selection, 30 radius changes including 150/175% with stable GPU object counts and
camera, 150/175% native touch grabbing, 5/10 touches, responsive layouts, the existing
four-mode/lifecycle tests, EN/zh and HTTP-subpath/file loading. It reported no JS
errors or missing resources. Real phones, thermal endurance and subjective Comfort
playtesting remain unverified. Next, playtest 175% on devices before researching a
different closed seed or larger radii; preserve the existing Relaxed reference.

## Phase 3: closed-loop generator prototype

Local branch `experiment/tangle-closed-generator`, based on the full thickness/feel
experiment at `d270ce5`, not main. No push, merge, deployment, Firebase, launcher or
WIP-gate changes. The original 18-loop remains the page default and reliable fallback;
Relaxed, all four interaction modes, Comfort and 60-175% thickness remain available.

### Using the prototype

Open `games/tangle.html`, expand Advanced settings, choose an initial-shape category,
count and seed, then **New tangle**. **Shuffle** increments the seed and generates in
the staged category; **Surprise me** chooses among supported categories for that count.
The current category/seed is shown separately from staged selections. **Reset** restores
the selected generated state exactly, not a fresh random shape or the original loop.
Open chains still support 2-128 segments and disable the closed-shape selectors.

Generation clears pointers and pauses the old simulation without replacing its pose.
Freeform yields to the browser after every four proposals. Cancel, Reset, input
changes, thickness changes, pagehide and context loss invalidate the outstanding job;
only the current job can apply its result. Failure keeps the old valid configuration.
Changing thickness validates both the current pose and its saved Reset state. It can
therefore be rejected even when only the saved state would collide. Thickness is
never silently reduced. Renderer buffer/program objects are reused during regeneration.

### Supported combinations (generator version 1)

| Category | Closed counts | Variants | Thickness |
|---|---|---|---|
| Original | 18 | Published seed | 60-175% |
| Coiled | 18 | Two validated templates | 60-175% |
| Extended | 4, 8, 12, 16, 18, 20, 24, 32 | Two at 18; one at other counts | 60-175% |
| Freeform | 8, 12, 16, 18, 20, 24, 32 | Seeded random walks | 60-175%, final validation required |
| Surprise me | Same as Extended | Available categories for the count | 60-175% |

Template validity at the maximum radius implies static collision validity at smaller
radii; tests additionally sample 60/100/135/150/175%. Freeform validates at the exact
requested thickness and can report budget exhaustion instead of returning a bad shape.
Other counts and Coiled at counts other than 18 are **not researched/supported**, not
proven impossible. Freeform at 4 is deliberately not offered: this prototype does not
establish useful diversity there. No assertion that only multiples of four close is
made (18 already disproves that restriction), nor that every count can close.

### Representation, validation and ownership

`generator.js` owns seeded selection/walks, records, reindexing and quality metrics;
`templates.js` contains validated joint-angle data. Records contain `generatorVersion`,
uint32 `seed`, resolved `category`, `config` (count, topology, radius, tube), rigid root
`state` (p/u/v plus count-1 joint angles), provenance `details`, and separate `quality`.
Elapsed time is kept outside records so repeat generation serializes identically.
`validate(record)` rejects unknown versions and independently forwards the complete
chain through the canonical geometry/collision implementation. `S.create(config,state)`
copies and validates a supplied state, saves it for Reset, and never repairs it on load.
Invalid frames, nonfinite values, wrong angle counts, closure/axis errors, nonrigid
frames or penetration are rejected. Existing tolerances are unchanged.

`S.projectClosedState` exposes the existing closure correction on a detached copy,
with optional generation weights; it is not an interactive solver change. Projection
alone does not establish legality: callers must run final collision/geometry validation.
The old `S.create()` and 18-loop initialization path remain intact. Geometry configuration
validation now permits other counts, but creating one without a validated supplied
state still fails; the simulator does not invent an unverified fallback for those counts.

`reindex(record,root)` takes the existing physical transforms and reconstructs the
cyclic angle list, retaining global placement and segment identity up to cyclic order.
Generation always works from a canonical root, then can be reindexed; root is not a
random input. Relabeling thus does not cause a new random shape. The interactive
solver's known root bias remains; no claim of root-independent physics is made.
Quality eigenvalues and sorted distance comparisons ignore global pose. Version 1 seeds
are reproducible in the same implementation/environment; future algorithms must bump
the version. Stored states can be validated and initialized without rerunning a seed.

### Coiled research and visual review

Repeated equal joint twists form a discrete screw motion of rigid quarter-arcs,
not a continuously deformable helix. For twist a, the local screw axis is proportional
to `(1,1,cot(a/2))`, advance per segment is `2R/sqrt(2+cot(a/2)^2)`, and screw angle
theta satisfies `cos(theta)=(cos(a)-1)/2`. Pitch is `2*pi*advance/theta`. The individual
arcs remain exactly 90 degrees; small radial variation is expected.

The offline deterministic search uses seed 413, at most 2,400 starts, 10-13 proposed
coil segments and 40 closure-projection batches per start. Coil-joint mobility is
0.005 relative to the return joints during search, preserving near-constant twist.
Every selected result is independently checked at 175%. Runtime uses two saved
templates, not this search. Both have **12 coil segments and 6 return segments**:

| Metric | Coiled seed 0 | Coiled seed 1 |
|---|---:|---:|
| Approximate turns | 3.037 | 3.054 |
| Axial extent (R) | 3.443 | 3.905 |
| Pitch (R/turn) | 1.133 | 1.279 |
| Mean coil radius (R) | 0.971 | 0.961 |
| Radial coefficient of variation | 1.70% | 1.97% |
| Minimum conservative clearance at 175% (R) | 0.449 | 0.590 |

The coil-only metrics use the approximate screw axis and sampled analytic centerline;
whole-shape compactness/spread and principal axes are reported separately. Visual
Chrome previews show an ordered three-turn spring, but the return path makes a
noticeable external lobe. This is a valid Coiled candidate, not a claim to have exactly
reproduced the tightly packed retail shape. A three-segment return was not established.
Do not make it the default until the user judges it. Closer packing and shorter,
cleaner returns remain research opportunities rather than justification to relax geometry.

### Extended research

Alternating positive/negative joint angles, initially near `pi-9/count`, are projected
to closure offline with a bounded 35 batches. Four segments use the exact planar
circle. The selected near-round templates have principal-axis ratios near 1 and small
out-of-plane variance. Their small scallops/undulations preserve the fixed arc geometry.
For the 18-segment long variant, a separate legal simulation applies 2,400 detached
Reshape steps toward elongated midpoint targets; its final state is saved and validated.
No optimizer runs while loading an Extended shape.

At 18 segments, the near-round principal-axis ratio is 1.001, versus 2.645 for the
long loop. Smallest/largest covariance eigenvalue ratios are 0.0101 and 0.0061. Both
have minimum conservative clearance 0.7746R at 175%. Browser previews show a broad
near-round outline and a clearly different long 0-like outline. They are approximate
shapes, not exact planar circles/ellipses. Other supported counts currently have only
one Extended template, so Shuffle there changes the seed but not the geometry; the UI
states this limitation and offers Freeform for variation.

### Freeform distribution and budgets

The uint32 LCG is advanced four times before category selection to avoid correlated
first choices for consecutive seeds. At 18, walks start from Coiled or Extended;
other supported counts start from Extended. There are exactly 160 proposals. Each
perturbs three joint angles by up to 0.6 radians, uses one existing ten-iteration
closure-projection batch, and accepts only independently valid states. At least eight
proposals must be accepted; otherwise generation fails without altering the player.
The browser iterator yields every four proposals (40 yields); Node consumes the same
iterator synchronously. Cancellation does not change deterministic results of completed
jobs. Count is capped at 32 in the generator for predictable cost.

This is a biased, finite configuration-space walk, not uniform sampling or a guarantee
of an unlimited set of visually distinct shapes. Collision-free endpoints do not certify
a continuous collision-free path between proposals; these are initial-state proposals,
not simulated physical transitions. Multiple starting templates and nontrivial walks
reduce local repetition; knot type and global sampling coverage are not certified.

### Validation and performance

`generator-check.cjs` covers invalid records, version rejection, 18-root relabeling
of the original and each generated category, all declared template counts/thicknesses,
saved-state Reset, and 224 Freeform count/thickness/seed combinations. Each generated
record is repeated exactly, independently validated and loaded into an interacting
simulation. Three holds, Comfort/Sliding, and subsequent Reset are exercised. Eight
thin saved states correctly refuse an increase to 175%. Shape validity and appearance
checks are separate: coil turns/radial variation, Extended ratios, and pose-independent
sorted-distance diversity have their own assertions.

For eight 18-segment/175% Freeform seeds, minimum pairwise sorted-distance RMS was
0.1603R; across the full Freeform matrix the minimum distance from the starting template
was 0.2481R. This rules out mere global rotations/translations in these samples, not
all possible duplicate seeds. The 224-case generation sample averaged 15.6 ms and
peaked at 26.8 ms on Node v26.13.0 on this desktop. Fixed step budgets do not guarantee
those wall times on phones.

Separate `benchmark.cjs --generator`, seed 5, Comfort + Sliding, 1,200 ticks with
200 warm-up ticks excluded (render/input/diagnostics excluded):

| 18-segment category | Generate 100% / 175% (ms) | Tick 100% / 175% (ms) |
|---|---:|---:|
| Coiled | 0.82 / 1.24 | 0.288 / 0.387 |
| Extended (long) | 0.51 / 0.52 | 0.206 / 0.219 |
| Freeform | 15.20 / 15.53 | 0.213 / 0.257 |

At 32 segments, Extended tick cost was 0.427 / 0.418 ms. All benchmark final states
passed validation. Browser scheduling adds elapsed time beyond Node CPU measurements.
The final contact, Sliding (66,000 states), four-mode comparison (50,400 states),
root reindexing, thickness (61,200 dynamic states), and physics-feel (156,000 states)
regressions all passed; exact old 100/135% trajectories are retained. The existing
launcher/WIP-gate check and its nine-game smoke suite also passed.

Chrome validation includes generated-category screenshots, seed repeatability,
Shuffle/Reset, cancellation and failed generation preserving the current pose,
all supported counts, native five-touch Coiled input, and unchanged live buffer/program
counts across regeneration. It also retains original pointer lifecycle, five/ten touch,
EN/zh, portrait/landscape/tablet, thickness/feel, HTTP subpath and direct-file checks.
Generated shapes also cover 175% thickness, regeneration while held, and open/closed
switching. Extended initialization/Reset faces the outline with a camera-only fit;
the original fixed camera remains unchanged for the baseline. This avoids showing a
near-round shape edge-on without rotating or otherwise modifying its physical state.
Screenshots are under ignored `.cache/tangle-experiment-generator-*.png`; they can be
recreated with the browser check. Total heap/driver memory and real physical phones
have not been validated. Human comparative playtesting is still required.

Next priorities: judge the Coiled return lobe and spacing in 3D, playtest all categories
on real touch devices, then investigate tighter coil returns and broader seed diversity.
Unsupported counts need dedicated geometric research; search failure must never be
reported as impossibility. Smart Grip, virtual hands and physics redesign remain out
of scope. Keep this prototype local until visual/interaction quality is accepted.

## Phase 3.1: Coiled refinement

Baseline commit `18c7d33` remains the reproducible Phase 3 reference. Coiled now uses
one deterministic template per thickness interval, independent of seed. The UI disables
Coiled seed editing and Shuffle. Generator version is 2; version-1 stored records still
validate/import, and the original two coil templates remain as the unchanged starting
library for Freeform. Extended/Freeform state traces for the old reference seeds match
Phase 3 exactly. Replay version-1 generation itself from `18c7d33`.

| Thickness | Selected strategy | Coil / return segments |
|---|---|---|
| 60-100% | Compact template, search trial 1341 | 13 / 5 |
| 105-150% | Wider compact template, trial 1629 | 13 / 5 |
| 155-175% | Original Phase 3 template 0 fallback | 12 / 6 |

This selection happens only on generation. Changing thickness does not silently
replace a played or saved shape; an increase can be refused. To cross a template's
clearance limit, choose Original, set the desired thickness, then generate Coiled again.
Reset alone cannot make an incompatible saved seed accept a larger tube.

The deterministic refinement search uses 12,000 starts per thickness, seed
`31001 + percent`, 13/14/15 proposed coil segments and at most 50 projection batches
per start. Coil mobility is 0.001 relative to the return joints. Scoring combines
return count, radial overhang, pitch-minus-diameter and radial irregularity. Final
clearance must be at least 0.006R; this is a candidate margin, not a relaxed collision
tolerance. Full geometry/collision checks still use the existing tolerances.

At 100%, legal three- and four-segment returns were found, but the retained four-return
candidate had uneven coil spacing and a worse combined score than the five-return
candidate. At 150%, few four-return results were legal and none met the selection
criteria. At 175%, the 13-15-coil search found no legal candidate in its bounded range,
even after widening the twist range; this is not an impossibility result. The playable
original is retained at that thickness rather than replacing it with a poorer result.

Measurements use the same geometry and camera as Phase 3. Coil gap is the minimum
conservative surface clearance between non-neighbor coil segments, including sagitta;
pitch-minus-diameter is only an approximation. Return overhang is the maximum return
centerline radius minus the fitted coil radius (a least-squares circle perpendicular
to the estimated screw axis). Spread is the RMS midpoint radius about the centroid.

| Thickness / shape | Coil gap R | Pitch R | Return overhang R | Spread R |
|---|---:|---:|---:|---:|
| 100%, old 0 | 0.731 | 1.133 | 2.243 | 1.839 |
| 100%, old 1 | 0.867 | 1.279 | 1.941 | 1.916 |
| 100%, refined | 0.145 | 0.521 | 0.615 | 1.324 |
| 150%, old 0 | 0.551 | 1.133 | 2.243 | 1.839 |
| 150%, old 1 | 0.687 | 1.279 | 1.941 | 1.916 |
| 150%, refined | 0.344 | 0.912 | 0.640 | 1.479 |
| 175%, retained old 0 | 0.461 | 1.133 | 2.243 | 1.839 |

The return arc length drops from 9.425R to 7.854R (six to five rigid quarter-arcs).
Overall minimum clearance is only 0.00704R / 0.00652R in the compact 100/150% seeds:
their close return paths may impede motion sooner. Preview images show a tighter,
cleaner coil with the return alongside it, but do not establish exact fidelity to a
specific retail product. No camera trick or tube enlargement is used for the comparison.

`coiled-check.cjs` validates every UI thickness step, compares both old templates,
and runs 21,600 dynamic states over all four modes and three feel presets with five
conflicting grabs, then Reset. It also checks old Extended/Freeform seeds and imported
version-1 records. `generator-check.cjs` retains the full count/seed matrix. Browser
checks cover disabled Coiled Shuffle, rejected incompatible increases and legal 175%
fallback generation; desktop screenshots are reproducible in the existing harness.

### Future count research (not new runtime support)

The existing alternating-twist Extended construction produces statically legal seeds
at 175% for 6, 10, 14, 22 and 28 segments in a bounded probe. These are promising
low-risk next additions, but still need dynamic, diversity, browser and visual validation
before adding them to the catalogue. Freeform can likely build on those validated
Extended seeds; useful variety must be measured rather than assumed.

For 24/32 Coiled, more turns at a minimum collision-safe pitch also increase axial
height. Return length and clearance therefore require a separate constrained search;
simply repeating the 18-segment coil is not sufficient. Prioritize 24 with a parameterized
return corridor before 32, and test thickness-specific candidates. Odd counts and a
general arbitrary-count construction remain unresearched, not proven impossible.

## Phase 3.1: drag response experiment

Advanced settings now offers **Responsive** (page default) and **Standard**. Standard
uses the Phase 3 path; `TangleSimulation.create()` still defaults to that baseline so
research seeds, archived comparisons and other callers do not silently change. The
choice is separate from Relaxed/Comfort/Inspired: no feel coefficient is changed.
Switching response clears pointers/velocity and preserves pose; Reset and generation
retain the selected response. Main and the published WIP remain unchanged.

### Diagnosed limits and intervention

Pointer movement already updates the latest world-plane target directly. There is no
input-event easing or target-speed clamp; the +/-10,000R coordinate bound is unrelated
to normal dragging. Camera scale affects pixels-to-world distance, and held grabs keep
their original depth. The relevant artificial response limits are in the solver:

- Target force is proportional with gain 32, but saturates at error 1.5R.
- First-order following uses `1-exp(-24/120)` per fixed step.
- The whole velocity vector is scaled to translation <=3R/s, global rotation <=2rad/s,
  and each joint <=2rad/s; a saturated component slows the other components too.
- Accepted sampled motion stays below `tube*0.2` per solver step. Nonlinear closure,
  collision and midpoint failures cause up to eight backtracking attempts.

These are distinct from true geometric obstruction and finite closure convergence.
New `forceLimited`, `speedLimited`, `extraSteps` and `clockTicks` counters separate the
artificial caps from existing closure/motion/collision rejection diagnostics. No gain,
velocity cap, weighting, contact/friction law, closure tolerance or collision tolerance
was changed.

Responsive gives larger errors more **bounded relaxation work** at the same target.
If the largest active-grab error is e/R, extra-step credit increases by
`2*clamp((e/R-0.5)/2.5,0,1)` per 1/120-second clock tick. Whole credits are consumed
with at most two extra original solver steps (three total); fractional credit carries
to the next tick. At <=0.5R the original single-step arithmetic is used exactly and
credit clears. Release-all, Reset, and response/mode changes clear credit too.

Each extra step includes the original full closure/contact projection, movement cap,
endpoint collision and midpoint collision checks. This is not one enlarged timestep
or unbounded position overwrite. It accelerates an overdamped kinematic response,
not physical time or a calibrated force model. Accepted movement can accumulate across
the safe intermediate configurations. Truly blocked shapes can remain blocked; extra
work can increase cost or change the path without making an infeasible target reachable.

The existing eight-clock-tick frame catch-up cap is retained: at most 24 solver steps
per `advance()` call in Responsive. Low frame rates below 15 Hz still drop elapsed
simulation time. This bounds work, not hardware wall time; large chains and dense
contacts need device playtesting. No mobile latency or thermal-performance claim is made.

### Paired validation results

The main drag matrix checked 144,000 clock states using identical seeds and input
targets, both responses, three presets and 100/150/175% thickness: small oscillation,
1R target, 5R target, rapid reversals, sustained strong motion and five conflicting
holds. It includes Original and compact Coiled, plus Extended/Freeform/open-chain
large drags in all four modes. Every checked state passed the existing rigidity,
closure, axis and penetration constraints. Maximum observed position/axis residuals
were below 1e-8; no closure trial failed. Collision/backtracking remains active.

Five-second Comfort + Sliding examples (R is bend radius; speed is actual grabbed
material-point path length per wall-clock simulation second, not requested velocity):

| Shape / thickness / input | Mean target error Standard -> Responsive | Accepted speed Standard -> Responsive (R/s) |
|---|---:|---:|
| Original 100%, small | 0.0468 -> 0.0468 | 0.1003 -> 0.1003 |
| Original 100%, medium | 0.1389 -> 0.1307 | 0.2059 -> 0.2059 |
| Original 100%, large | 2.8807 -> 2.0183 | 0.6071 -> 0.8163 |
| Coiled 100%, large | 2.8265 -> 1.6951 | 0.7618 -> 0.9166 |
| Coiled 150%, large | 2.4435 -> 1.4623 | 0.8241 -> 0.9291 |
| Original 100%, sustained strong | 4.0705 -> 2.7825 | 2.3841 -> 3.8409 |
| Original 100%, rapid reversal | 5.0180 -> 4.9466 | 2.1897 -> 5.3101 |
| Coiled 100%, five conflicts | 2.4749 -> 1.8937 | 0.4229 -> 0.8369 |

The near-identical medium final path length is expected when both catch the target;
early tracking error still improves. Large-drag internal deformation is also real:
rigid-fit residual rises from 2.084R to 2.297R for Coiled 100%, not merely a global
translation. Rapid reversals increase motion but their unreachable alternation still
leaves high target error. In one Original 150% Comfort sustained path, mean error
increased by 5.1% (3.5384R -> 3.7198R), so improvement is not universal.

Across the main matrix, Standard had 448 rejected solver steps and 6,367 collision
trial rejections; Responsive had 1,823 and 21,065. These totals include different
numbers of solver steps and different contact paths, not equal-cost rejection rates.
Extra effort does not authorize penetration or guarantee escape from contact locking.
The small-drag traces are exact, Standard matches Phase 3's four-mode large-target
traces, and 30/60/120/144-Hz delivery of the same fixed target produces identical
states after one second. Input paths sampled differently by a real device need not
be identical; the frame test isolates scheduler behavior.

The response benchmark also validates 60/175% at 2/128 open and 4/32 closed with
conflicting holds and release-to-rest. Desktop Chrome confirms a real large mouse
drag adds solver effort, response switching clears all pointers without changing pose,
and existing multi-touch/lifecycle/shape/seed/Reset behavior still works. Real-device
playtesting is pending. Prefer Standard on hardware where extra work harms frame time.

The isolated `drag-check.cjs --benchmark` run adds 15,360 validated states, including
small traces in all four modes and the size/thickness edge cases. It ran after the
other test/browser processes finished. Node v26.13.0, Comfort + Sliding, mean CPU per
1/120-second clock tick over 600 ticks (no warm-up discarded; input, validation,
hashing and rendering excluded):

| Shape / thickness / input | Standard ms | Responsive ms |
|---|---:|---:|
| Original 100%, large | 0.475 | 0.843 |
| Coiled 100%, large | 0.398 | 0.642 |
| Coiled 150%, large | 0.428 | 0.540 |
| Original 100%, five conflicts | 0.373 | 1.118 |
| Coiled 100%, five conflicts | 0.857 | 1.762 |
| Coiled 150%, five conflicts | 0.694 | 1.357 |

More solver steps are bounded to three times the baseline count; CPU ratios can exceed
three for a particular changed trajectory, so this is not a three-times wall-cost
guarantee. Chrome functional checks ran alongside long Node regression work; their
frame timings are deliberately not used as performance evidence. No real-phone tests
were performed. Final contact, Sliding, comparison, root, thickness, physics-feel and
generator regressions passed; the Standard path retains original reference trajectories.

## Phase 3.2: authentic Coiled geometry research

This remains an unpublished experiment on `experiment/tangle-closed-generator`.
The Phase 3 (`18c7d33`), Coiled refinement (`dc577e3`) and drag response (`b9f95c8`)
baselines remain intact. **No default shape is replaced.** The existing Coiled
strategy, Surprise choices and seeded Extended/Freeform records are byte-for-byte
unchanged for the regression matrix. Physics, input, tube geometry, colliders,
constraint tolerances, feel presets and drag response are unchanged.

Advanced settings → Coiled now offers two explicit research choices at compatible
thicknesses. Select a candidate and press **New tangle**. Reset restores that exact
candidate. Existing Coiled remains selected initially. Invalid choices are hidden
and independently rejected by the generator; a failed thickness change preserves
the current pose and saved Reset seed. These choices do not enter Surprise or the
Freeform starting library. There is deliberately no automatic “best” replacement.

### Product references and what they establish

Inspected on 2026-12-05:

- [Official Tangle Jr. Classic](https://www.tanglecreations.com/products/classic-tangle-jr):
  the manufacturer specifies eighteen curved sections, nominal one-inch sections
  and coiled dimensions 1.5 × 2 × 1.5 inches. This is not a dimensioned centerline drawing.
- [Official pink/red photograph](https://www.tanglecreations.com/cdn/shop/files/2_35bc6c5d-3ff4-4436-89bb-7e4d82c7b130_1200x.png?v=1747974364),
  [orange/white/black photograph](https://www.tanglecreations.com/cdn/shop/files/6_b6e4657e-61bd-422e-b94e-3493dcd1c86a_1200x.png?v=1741819474)
  and [green textured photograph](https://www.tanglecreations.com/cdn/shop/files/5_f4d3fbd9-2b45-43cb-acb3-f3f121a0fb2a_1200x.png?v=1741819351):
  about four visible stacked rows, a roughly cylindrical main body, very small
  visible gaps and an external return close to the cylinder. The opaque branded
  area, rear surfaces and overlap conceal seams. It cannot reliably establish
  the complete coil/return count; the branded area is not counted as one segment.
- [Transparent promotional Jr. detail](https://www.qualitylogoproducts.com/tradeshow-promotions/tangle-r-junior-puzzle.htm)
  ([inspected image](https://www.qualitylogoproducts.com/tradeshow-promotions/tangle-r-junior-puzzle-hq-816016.jpg)):
  connectors and near-side seams are clearer, with tight stacked rows. The back
  return remains obscured; this is a different commercial variant, not calibrated
  evidence of the Classic's exact proportions. Resellers reusing official images
  are not counted as independent observations.
- [Zawitz's original patent, US4509929A](https://patents.google.com/patent/US4509929A/en)
  describes quarter-torus segments, tangent-axis rotation and end-face interfaces.
  Its illustrative embodiment gives bend radius 4.1 cm and tube radius 0.9 cm
  (r/R ≈ 0.220). This is **not a Tangle Jr. specification**. The simulator uses
  r/R = 0.180 at 100%, diameter/R = 0.360, with no modeled connector necks, seam
  spacing, flattened branding area or manufacturing compliance. The broad arc/joint
  construction agrees; exact retail proportions and connector offsets remain unverified.

The images do not justify changing the simulator's core proportions, nor do they
prove that its 100% tube is thicker than the product. Perspective, missing rear
seams and nominal product dimensions prevent reliable R, pitch, diameter/R or
total-turn measurements. A measured loose segment plus an unoccluded full rotation
of the coiled toy would resolve much more than another silhouette photograph.

### Search provenance and explicit partition

`coiled-check.cjs --recover` repeats all 12,000 Phase 3.1 100% starts with seed
31101. It recovers 13 legal three-return, 408 four-return and 749 five-return
states. All 421 three/four-return states are saved **before** the old clearance
and radial-CV filters. This recovers rather than assumes the previous candidates.

`--authentic-search` frees all 17 joint angles, including each coil joint, and
projects the entire closed loop through the unchanged canonical solver. It tries
10,240 proposals (6,414 legal) from all 13 recovered three-return states and three
four-return starts, with two pitch targets. `--polish` adds 14,400 proposals (3,747
legal) from six selected starts. Each accepted state must pass the original full
validation. There is no fixed-pitch requirement, collision shrink, omitted return
collision or tolerance change. The objective guides search, but raw component
metrics, intermediate accepted states and all recovered three-return states remain
available for inspection; the objective does not determine the final visual choice.

The retained three-return candidate comes from recovery trial 2207 and refinement
target 0.6R; the four-return candidate comes from trial 10177 and target 0.42R.
Refinement/polish PRNG seeds are 32018/32019. Final angles and provenance are in
`templates.js`; offline intermediate output belongs in ignored `.cache/`.

Partitions are fixed throughout search and are displayed with one-based labels:

- 15+3: segments **1–15** wind around the cylinder; **16–18** return to the start.
- 14+4: **1–14** wind around it; **15–18** return.
- Existing 13+5: **1–13** wind around it; **14–18** return.

The new 15-arc winding portion advances 0.202–0.269 revolutions per arc, totaling
3.724 revolutions; its first and fourteenth arcs have negative net axial rise.
The 14-arc portion similarly flares at both ends. These are **nonuniform winding
portions**, not fifteen/fourteen perfect constant-pitch helix arcs. The labels are
not shifted to hide a returning arc, and the axial reversals remain in the report.

### Separate geometric and visual measurements

`tools/tangle/coiled-analysis.js` fits a cylinder axis and transverse circle to
the designated winding portion. Phase 3.1 inferred the axis from mean joint twist;
that assumption mismeasures variable-twist candidates. The old measurement/tool
is retained for historical reproduction. The following table remeasures all three
states with the same fitted-axis method; do not mix its pitch/CV with the older table.

R is the unchanged bend radius; all figures below use 100% thickness. Pitch is
axial envelope height / total revolutions, not a claim of locally constant pitch.
The turn-gap range samples equal polar phases one revolution apart, interpolates
the centerline and subtracts the actual tube diameter. It is a visual spacing
measurement, **not the collision test**. Minimum conservative capsule clearance
is reported separately; that unchanged collision geometry controls acceptance.

| Metric | Existing 13+5 | Candidate 15+3 | Candidate 14+4 |
|---|---:|---:|---:|
| Winding revolutions | 3.259 | 3.724 | 3.520 |
| Mean fitted radius / R | 0.993 | 0.991 | 0.986 |
| Axial pitch / R | 0.535 | 0.659 | 0.573 |
| Equal-phase turn surface gap / R | 0.157–0.187 | 0.015–0.522 | 0.012–0.482 |
| Minimum winding capsule gap / R | 0.14469 | 0.000884 | 0.000368 |
| Minimum whole-loop capsule gap / R | 0.007039 | 0.0000684 | 0.0000485 |
| Radial coefficient of variation | 0.183% | 5.529% | 2.104% |
| Axial departure from fitted linear pitch, RMS / R | 0.00881 | 0.13446 | 0.10246 |
| Return centerline arc length / R | 7.854 | 4.712 | 6.283 |
| Return radial overhang beyond fitted mean radius / R | 0.623 | 0.642 | 0.646 |
| Width × height × depth / R | 2.705 × 3.325 × 3.062 | 2.624 × 3.235 × 2.996 | 2.712 × 3.038 × 3.000 |
| Height / width | 1.229 | 1.233 | 1.121 |
| Oriented enclosing box volume / R³ | 27.541 | 25.426 | 24.715 |

Visual inspection of the fixed-scale front, side, top and segment-label views:
15+3 removes the long five-arc upper detour, has more winding arcs and a 40% shorter
return. Its enclosing box is about 7.7% smaller, but return overhang does not improve.
The middle turns nearly touch while the top and bottom flare open. 14+4 has the
smallest box but an extra lower return loop and uneven gaps. **Neither convincingly
reproduces the product's uniformly snug stack.** Existing 13+5 is still recommended
for regular turn spacing; 15+3 is the most useful next playtest/research candidate,
not an automatic replacement. The bounded search stops here. Contact constraints
blocked many further compression proposals; this is a local search result, not a
proof of mathematical impossibility or a proven lower bound on achievable pitch.

[Open the actual 3D comparison](../../tools/tangle/coiled-preview.html). All model
panels use the same 300 × 300 viewport, 6.4R span and orthographic camera: 46.875 px/R.
The cylinder axis is upright, front faces the return, side is rotated 90 degrees,
and top looks down the axis. Camera centering changes, scale does not. Debug colors
alternate per segment; joint circles and labels include occluded segments and are
explicitly diagnostic overlays. The page also retains both original 12+6 templates.
It is offline-capable and creates one reusable WebGL renderer, not one per panel.

### Thickness and manipulation limits

| Exact candidate | 60% | 100% | 150% | 175% |
|---|---|---|---|---|
| Existing 100% 13+5 template | legal | legal | collision | collision |
| New 15+3 | legal | legal | collision | collision |
| New 14+4 | legal | legal | collision | collision |
| Existing automatic thickness strategy | legal | legal | legal, separate 13+5 | legal, retained 12+6 |

Every 5% UI step from 60 through 175 is checked. New candidates remain selectable
through 100%; the next step, 105%, is already illegal. Decreasing radius from a
validated static seed cannot introduce capsule overlap; dynamic thickness changes
still validate both current and saved states. No alternative collider radius is used.

The candidate matrix validates 86,400 states: three configurations × two thicknesses
× four modes × three feel presets × two drag responses × 600 ticks. Each five-second
trajectory includes a small drag, large drag, reversal and conflicting holds, with
one fixed hold. Reset is exact, selected feel/response survives, and incompatible
thickness changes are atomic. Maximum observed position error <1.0e-8R, axis error
<9.65e-9, rigidity error <4.45e-16 and capsule penetration <7.34e-10R (within the
unchanged 1e-9 numerical tolerance). The default Relaxed + Responsive + Sliding
must show internal deformation, not merely pass static validation.

Same input, 100%, Comfort + Responsive + Sliding (1/120-second clock ticks):

| Shape | Mean driven-grab error / R | Accepted driven-point speed / (R/s) | Peak internal RMS deformation / R | Accepted steps / rejected | Contact Sliding steps |
|---|---:|---:|---:|---:|---:|
| 13+5 | 1.358 | 0.821 | 0.658 | 1122 / 0 | 946 |
| 15+3 | 1.261 | 0.943 | 1.294 | 1067 / 0 | 1062 |
| 14+4 | 1.222 | 1.397 | 1.412 | 1025 / 0 | 1015 |

These show usable motion and contact sliding for this trajectory, not universal
reachability. The tight 14+4 configuration nearly locks in **Reshape** at 100% with
three conflicting holds: peak internal motion is only about 0.00055R, versus >1R
with Sliding. All six preset/response combinations exhibit this limitation. Release
a hold or use Sliding; neither solver rules nor collision checks were weakened to
make the test pass. The experiment UI states this limitation. CPU timing from the
functional matrix is not a controlled performance comparison.

Chrome/CDP confirms five simultaneous native touch contacts on each candidate,
actual motion, release, Reset, switching while held, 60↔100% changes, rejected 150%,
and hiding incompatible choices at 175%. Tight shapes obscure many arc midpoints;
the test orbits using the existing control and finds visible surface points across
each arc. Expanded settings fit 320×640, 390×844, 844×390 and 768×1024 viewports.
Existing desktop controls, four-mode input, response switching, language changes,
pointer lifecycle, file loading and `/gamebox/` paths remain covered. **No physical
phone or tablet was tested.**

### Reproduction and next research

```sh
node tools/tangle/coiled-check.cjs --recover
node tools/tangle/coiled-check.cjs --authentic-search
node tools/tangle/coiled-check.cjs --polish
node tools/tangle/coiled-check.cjs --candidates
node tools/tangle/browser-check.cjs --coiled-preview
node tools/tangle/browser-check.cjs
```

Search stages save all legal recovered starts and accepted refinement histories in
`.cache/`. `--coiled-preview --research` additionally renders all six polished
alternatives. `--reference` optionally adds the official pink/red photo if it was
saved locally as `.cache/tangle-reference-0.png`; third-party media is not committed
or fetched by the application. That photo comparison explicitly states that its
camera and physical scale are uncalibrated. Screenshots and full numeric reports
are reproducible ignored artifacts, not deployment assets.

Existing generator, Coiled, contact, Sliding, comparison, reindexed-root, thickness
and feel checks all passed again, including 224 generator cases and the existing
21,600-state Coiled matrix. `drag-check.cjs --benchmark` added 15,360 validated
states: original Standard trajectories and 30/60/120/144-Hz scheduler results remain
exact. Browser and preview checks reported no JavaScript errors, missing resources
or external requests. Geometry analysis also checks invariance
under rigid rotation/translation so camera choice cannot improve a candidate's score.
Next: user inspection and playtesting of 15+3, measured real-segment proportions and
hidden-seam reference views, then a contact-constrained search focused on end flaring
and uniform turn spacing. Consider connector geometry only after measurement and
in a separate experiment; changing the bend radius or friction is not an explanation
established by these tests.

## Phase 3.3: constructive Coiled generation

The research starts from `583619f`. It constructs an open chain using the existing
rigid quarter-arcs, then solves the missing return, rather than fitting arbitrary
segments to a continuous helix. `tools/tangle/constructive-search.cjs` is an offline
IK/research tool. It does not change the interactive joint solver, geometry,
colliders, feel, drag response, launcher or default initial configuration.

### Constructed target and the meaning of contact

Each of 13/14/15/16 segments is independently bracketed against the canonical
8-slice collider. Four joint patterns are compared: constant twist, alternating
±0.01, alternating ±0.03, and a four-step (+0.02, 0, −0.02, 0) perturbation.
Constant twist produces the lowest radial variation and monotonic axial progress.
Alternating patterns offer no useful clearance advantage; the four-step pattern
increases pitch and can introduce axial reversal.

For constant joint twist a, the existing segment transform is a screw motion.
Its axis in the first body's frame is proportional to `(1, 1, cot(a/2))`, its
rotation per segment is `theta = acos((cos(a)-1)/2)`, and its axial advance is
`h/R = 2/sqrt(2+cot(a/2)^2)`. These describe the rigid-body transform, not a
replacement smooth centerline: each body is still the exact planar 90° arc.
Every arc tangent projects positively onto this axis; there is no axial reversal.

All four constant-twist counts independently find the same first collider boundary,
`a = 0.0928812730037 rad`. The retained operating angle is `0.0928822730037 rad`
(about 5.322°): a reported one-microradian offset, adding only ~0.00000394R capsule
clearance, not a new physical spacing or acceptance requirement.

| Open segments | Turns | Pitch / R | Radial CV | Equal-phase surface gap / R |
|---|---:|---:|---:|---:|
| 16 | 4.00549 | 0.370488 | 0.00654% | 0.010436–0.010561 |
| 15 | 3.75515 | 0.370488 | 0.00654% | 0.010436–0.010561 |
| 14 | 3.50480 | 0.370479 | 0.00654% | 0.010435–0.010562 |
| 13 | 3.25446 | 0.370478 | 0.00654% | 0.010435–0.010562 |

The open coils look like a tight, regular stack and avoid the previously observed
end flaring. This is a good main-coil reference, not a complete reproduction of a
retail toy: it has no return and real connector dimensions remain unmeasured.

The equal-phase gap is not the closest 3D surface distance. A diagnostic refinement
using 128 chords and analytic sagitta bounds puts the minimum swept-centerline
surface gap at **0.009596–0.009671R**. Slightly below the 8-slice acceptance boundary,
the refined lower bound remains positive: this is conservative collider rejection,
not true tube intersection or an inadequate floating-point tolerance. The runtime
collider remains unchanged. Exact torus-interior witness tests separately identify
genuine overlap in rejected return configurations; refined diagnostics never
authorize a candidate rejected by the canonical collider.

Open targets are retained in `tools/tangle/fixtures/constructive.js`; no search
output or downloaded media is needed to view them.

### Return variables, frame constraints and analytic obstructions

With the helix fixed, an r-arc return has r+1 physical joint interfaces: the two
boundaries and r−1 internal joints. The closing joint's free twist can be derived
after endpoint and tangent alignment; it does not move the return endpoint.
Eliminating that twist leaves **r effective IK variables and five independent
closure constraints** (three position, two unit-axis orientation). Fixing a complete
three-axis frame without the closing twist would incorrectly remove a legitimate
degree of freedom. Diagnostics retain both frames and the recovered closing twist.

The six-component residual `[endPosition-startPosition, endAxis-startAxis]` has a
redundant orientation row. Measured return-only Jacobian ranks are 2/3/4/5 for
2/3/4/5 return arcs. Adding variables can restore rank five but does not establish
reachability or collision freedom. The damped solver also handles singular trials;
rank and solver termination are recorded separately from geometric acceptance.

Two short-return identities give more information than a failed numerical search.
Let a and b be entering/leaving unit tangent axes, and d the required displacement
in units R. Consecutive tangent vectors are perpendicular:

- Two arcs: `d = a + 2x + b`. Necessarily `|d-a|² = 5`; additionally
  `x=(d-a-b)/2` must be unit and perpendicular to both a and b. For the constructed
  16-arc helix, `|d-a|² = 3.409685`, so its endpoint is unreachable by two arcs,
  even before imposing the desired outgoing axis or checking collisions.
- Three arcs: `d-a-b = 2(x+y)` with `x·y=0`, so `|d-a-b|² = 8` is necessary.
  The constructed 15-arc target gives **2.204576**, excluding that fixed
  position/axis combination. This identity alone is not a sufficient condition.

Random-chain tests independently verify these identities against canonical
kinematics. They exclude these specific fixed targets, not every possible 16+2
or 15+3 configuration. In particular, the previous legal 15+3 still exists.

### Bounded IK and progressive relaxation

The offline IK uses the exact hinge Jacobian derived from canonical forward
kinematics, damped normal equations, accepted residual-decreasing steps, a 0.35-rad
per-iteration cap and explicit bounds on coil angles. There is no closure-versus-
appearance weighted acceptance score. Intermediate failed poses stay in research
diagnostics; only independently validated rigid, closed, nonpenetrating states
become candidates.

The main matrix uses 512 deterministic starts per allocation/setting and at most
100 IK iterations per start: **16,384 starts total**, 900 legal endpoints (including
repeated basins, not 900 distinct designs). The seed is `33000 + 100*coilCount +
settingIndex`. A mix of fresh return angles and prior nearby solutions is used.
The full-helix levels compare coil mobilities 0.003/0.03/0.3/1 against return mobility
1; lower levels use 0.03. These are offline search directions, not gameplay weights.

Settings distinguish joint count from angular excursion. Bounds are deviations
from the ideal twist, in radians. Angular-bound comparisons are separate searches,
not a claim that every table column is a nested feasible set.

| Setting | Movable coil joints | Bound | Valid 16+2 | Valid 15+3 | Valid 14+4 | Valid 13+5 |
|---|---|---:|---:|---:|---:|---:|
| L0 | none | 0 | 0 | 0 | 0 | 0 |
| L1 | first and last | 0.20 | 0 | 0 | 0 | 8 |
| L1-wide | first and last | 0.90 | 0 | 0 | 35 | 178 |
| L2a | first/last two | 0.30 | 0 | 0 | 0 | 75 |
| L2a-wide | first/last two | 0.90 | 0 | 0 | 13 | 158 |
| L2b | first/last three | 0.30 | 0 | 0 | 7 | 61 |
| L3 | all coil joints | 0.35 | 0 | 0 | 52 | 38 |
| L3-wide | all coil joints | 0.90 | 0 | 0 | 175 | 100 |

Every success count is out of 512. The wider comparison was added because the old
15+3 requires a maximum 0.82024-rad departure from the ideal, outside the first
0.35-rad bound. Even within the wide bounds the constructive search did not recover
it; this is direct evidence of search/basin limitations, not nonexistence.

Failure distinctions:

- Fixed 16+2: analytic endpoint obstruction. Relaxed trials sometimes close, but
  all those found collide; an interior-overlap witness confirms genuine geometry
  overlap in the least-penetrating representative, not just a conservative margin.
- Fixed 15+3: analytic position/axis mismatch. At wider relaxation, closure often
  converges but remains colliding; the closest examined failures also genuinely
  overlap. No new legal three-return candidate was produced.
- Fixed 14+4: nonzero position/axis residual remains; rank four is insufficient
  for a generic target, but the bounded numerical failure is not an impossibility
  proof. Two movable end joints with wider bounds produce valid closures.
- Fixed 13+5: 412/512 trials close geometrically but all collide. The best-clearance
  closed representative has ~0.10558R capsule penetration and an analytic interior
  overlap witness near segments 10 and 14. Small end adjustments steer the return
  clear while leaving the central joints fixed.

All attempts retain seed, iteration count, frames, position/axis residual, Jacobian
rank, collision depth, minimum clearance, stop reason and state. `numerical
nonconvergence` includes constrained stationary/bound-limited trials; it is not a
claim that floating-point precision caused the failure. Exhausting the iteration
budget is recorded separately. There was no evidence requiring relaxed tolerances.

### Shape preservation and single-joint follow-up

After hard validation, Stage D preserves winding direction, bounds any increase in
axial reversal, and reduces rigid-aligned RMS displacement from the ideal coil.
Four representative states each receive 1,024 proposals: **4,096 proposals, 132
accepted improvements**. A separate Pareto comparison retains ideal-shape deviation,
maximum turn gap, end flare, axial backtracking, radial variation, return protrusion
and return arc length. Closure error is never traded for appearance.

The promising 13+5 initially moved two end joints. A bounded locality check then
tests only one end joint, with 128 starts for each end of 13/14 arcs (512 additional
starts). Single-end 14+4 did not produce a legal state; single-end 13+5 did:
1/128 at the first joint and 34/128 at the last. The retained last-joint candidate
is seed **33527**, trial **36**. Only joint **12** changes, by **0.100726 rad
(5.77°)**; joints 1–11 remain exactly at the ideal twist. This is the smallest
tested relaxation found, not a proof that an unmodified helix has no other closure.

The retained 14+4 is from L1-wide and shape preservation. Only joints **1 and 13**
change, by up to **0.537061 rad (30.77°)**; all eleven central joints stay fixed.
The larger terminal changes account for its visible end flare.

Research commands, in order:

```sh
node tools/tangle/constructive-search.cjs --open
node tools/tangle/constructive-search.cjs --search
node tools/tangle/constructive-search.cjs --preserve
node tools/tangle/constructive-search.cjs --diagnose
node tools/tangle/constructive-search.cjs --locality
node tools/tangle/constructive-check.cjs
node tools/tangle/constructive-check.cjs --benchmark
node tools/tangle/browser-check.cjs --coiled-preview
```

The main search took about 11.3 seconds and preservation 3.2 seconds on this Windows
Node v26.13.0 environment; the single-end follow-up took about 0.31 seconds. These are
local observations, not runtime/device guarantees. Failed trials, accepted histories,
Pareto sets and detailed diagnostics remain reproducible ignored `.cache/` outputs.
The validated runtime templates and open targets are committed separately from
those outputs. Bounds, seeds, counts and iteration limits are in the research tool;
failure at a short return never causes an unlimited retry loop.

### Retained candidates and visual tradeoffs

All lengths below are in bend-radius units R; thickness is 100%. The coil consists
of segments 1 through the stated count, and the remaining segments form the return.
The split is fixed before solving; terminal coil segments are not reclassified.
Pitch is the measured mean over the whole coil, including altered ends. The central
pitch of both constructive candidates remains the ideal approximately 0.3705 R.
Turn-gap range compares equal angular phases one revolution apart; it is not the
minimum distance between arbitrary surface points. End flare is the maximum axial
deviation at the two ends from a pitch line fitted to the central coil, excluding
the first and last two segments. These separate metrics expose tradeoffs hidden by
a single shape score.

| Candidate | Turns | Mean pitch | Turn-gap range | Radial CV | End flare | Axial backtrack | Return overhang | Bounding volume R³ |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Phase 3.1 existing 13+5 | 3.259 | 0.535 | 0.157–0.187 | 0.183% | 0.021 | 0 | 0.623 | 27.541 |
| Phase 3.2 previous 15+3 | 3.724 | 0.659 | 0.015–0.522 | 5.529% | 0.406 | 0.524 | 0.642 | 25.426 |
| Constructive 13+5, one end joint | 3.253 | 0.401 | 0.010–0.092 | 0.051% | 0.100 | 0 | 0.650 | 25.422 |
| Constructive 14+4, two end joints | 3.452 | 0.675 | 0.010–0.523 | 0.676% | 0.526 | 0 | 0.791 | 22.432 |

The constructive 13+5 has the tightest, most radially regular central coil and
changes the ideal coil least (rigid-aligned RMS 0.0160 R). Its overall W × H × D is
2.655 × 3.066 × 3.123 R. Its five-segment return is still visibly long and loops
below the coil; this is not a complete reproduction of the retail storage shape.
The original 13+5 retains better whole-coil axial uniformity and less end flare.
Constructive 14+4 has the smallest box here, 2.364 × 3.018 × 3.144 R, but more flare
and outward return protrusion. Previous 15+3 keeps the shortest return: centerline
length 4.712 R versus 6.283 R for four segments and 7.854 R for five. No candidate
wins all of these metrics, and none replaces the default automatically.

Both new templates pass static validation at every UI thickness step from 60%
through 100%. At 105% and above they collide; 150% and 175% are explicitly rejected.
Their initial conservative capsule clearance is 0.000003939 R, with a refined
analytic centerline-sweep surface-gap interval of 0.009596–0.009671 R. Initialization,
JSON round-trip, eleven-decimal angle storage, and 256 independent ±1e-9 rad angle
perturbations per candidate pass the original tolerances. This does not promise
robustness to arbitrary angle edits or a different floating-point implementation.

The final single-end 13+5 and two-end 14+4 passed **39,600 dynamic states**: 60/100%
thickness; Legacy, Reshape, Move and Sliding; Relaxed, Comfort and Inspired;
Standard/Responsive drag; three conflicting grabs; reversals; strong dragging;
all 18 root reindexings; exact Reset; and atomic rejection of invalid thickness.
Maximum joint position and axis errors were 9.999e-9 R and 9.756e-9, rigidity error
4.441e-16, and capsule penetration 1.544e-10 R (below the unchanged 1e-9 R limit).
Static candidates have zero reported penetration. Reindexing preserves legality,
not identical motion: existing root dependence remains.

Dense contact is still difficult without Sliding. In the 300-tick, 100%, Comfort,
Responsive three-grab scenario, Reshape motion nearly locks: aligned deformation
0.00258 R for constructive 13+5 and 0.00000289 R for 14+4. Sliding produces 0.522 R
and 0.885 R respectively, with zero rejected steps in those two runs. These are
scenario-specific results, not a claim that every hold arrangement moves freely.
The runtime geometry, collision margins, solver, input, physics presets and drag
behavior are unchanged. Baseline/Coiled/Extended/Freeform/Surprise for three seeds
and four thicknesses, plus both previous research candidates at 60/100%, match
`583619f` exactly.

The comparison page includes the original two 12+6 templates, previous candidates,
both validated new candidates and all four ideal open targets. It uses 300 × 300 px
panels at 46.875 px/R for front, side, top and numbered debug views. Helix-only and
return-only views preserve each full model's camera frame and metrics. Teal marks
the coil, orange the return, and red debug rings mark altered coil joints. The
open targets are research previews and cannot be selected as closed playable loops.

### Trying the constructive candidates

Open `games/tangle.html`, expand Advanced settings, use Closed loop / 18 segments /
100% thickness, choose Coiled, then select **Constructive · 13 + 5** or
**Constructive · 14 + 4** and press New tangle. Chinese labels are 構造式候選 · 13＋5
and 構造式候選 · 14＋4. Previous 15+3 / 14+4 remain selectable; Existing Coiled
retains its original thickness-dependent strategy and stays the default. Candidate
selection does not generate a shape until New tangle is pressed. Invalid choices
are hidden/disabled using the existing geometric validator, and unsuccessful
thickness changes preserve the current and saved configuration.

Use Reshape + Sliding for the first trial. Standard and Responsive drag, all feel
presets, pins, multiple grabs, and Reset remain available. The comparison link
opens `tools/tangle/coiled-preview.html`; Full / Helix only / Return only makes the
fixed segment split visible. It works from local files and under `/gamebox/` without
a server-side service. No failed 16+2 or 15+3 search result is listed as playable.

Chrome integration passes for all four previous/constructive candidates: five
moving native CDP touches in both Standard and Responsive; generation clears holds;
exact Reset; 60↔100% transitions; atomic 150% rejection; invalid options hidden at
175%; EN/zh selected labels and current-shape status; and stable GPU resources.
Expanded settings fit 320×640, 390×844, 844×390 and 768×1024 layouts. Desktop mouse,
pins, wheel/camera controls, mode switches, pointer cancellation/blur/page lifecycle,
`/gamebox/` relative paths and direct `file://` loading pass. The comparison browser
check validates eleven rows, fixed metrics across part toggles, and thickness
rejections. Both browser suites report zero JavaScript errors, missing resources
and external network requests. These are headless Chrome/SwiftShader and emulated
touch checks, not real-phone, Safari or hardware-GPU validation.

### Regression verification

The following existing suites were rerun for the integration (Windows, Node
v26.13.0, 2026-12-06). Geometry, closure and collision thresholds are unchanged.

| Command under `tools/tangle/` | Result |
|---|---|
| `generator-check.cjs` | 224 generated cases; seeds, diversity, invalid-input rejection and supported counts pass |
| `coiled-check.cjs` | 21,600 states; unrelated Phase 3 seeds exact |
| `contact-check.cjs` | 61 contact cases, 306 derivative checks; no false negatives in the selected sweep |
| `sliding-check.cjs` | 66,000 steps across 20 scenarios |
| `compare.cjs` | 50,400 checks, 40 interaction comparisons |
| `regression.cjs` | Original Legacy and Phase 1 trajectories exact; 18 roots and 2/18/36/64/128 open-chain counts pass |
| `thickness-check.cjs` | 51,600 dynamic states + 9,600 mode states; 293,760 seam samples; published 100% and previous 100/135% exact |
| `feel-check.cjs` | 156,000 checks, 90 comparison scenarios plus boundary/lifecycle checks |
| `drag-check.cjs --benchmark` | 15,360 states; Phase 3 baseline exact; 30/60/120/144 Hz fixed-target states exact |
| `constructive-check.cjs` | 39,600 final-candidate dynamic states, numerical checks and previous-generator equality |
| `constructive-check.cjs --benchmark` | 14,400 states in three alternating-order rounds; all non-timing outputs repeat exactly |
| `browser-check.cjs` / `--coiled-preview` | Both pass, including the new candidate selection and views described above |

Full JSON outputs and PNG previews remain ignored under `.cache/`; canonical
research inputs, fixtures, tools and conclusions are tracked. The 3.3 diff does
not modify geometry, simulation, input, renderer or generator implementation;
runtime changes consist of two validated templates, selection labels and options.
The main branch, launcher/WIP gate, Firebase, other games and `tmp_backup/` are
untouched. Baseline `583619f` and earlier experiment history remain available.

### Same-input runtime cost and movement

The benchmark uses 100%, Comfort, Sliding, three grabs (one pinned), and the same
600-clock-tick small/large/reversal/conflicting-target sequence for each shape and
drag response. Tracked speed is the middle grab's accepted world-space path length
over five simulated seconds, including whole-object motion; deformation separately
reports the maximum sampled rigid-aligned midpoint RMS. Error is that grab's mean
distance from its target. Every state passes the canonical validator.

| Shape | Standard CPU ms/tick | Responsive CPU ms/tick | Responsive wall ms/tick (range) | Speed Standard→Responsive R/s | Responsive error / R | Responsive deformation / R |
|---|---:|---:|---|---|---:|---:|
| Existing 13+5 | 2.19 | 3.94 | 4.82 (1.65–5.03) | 0.510→0.821 | 1.358 | 0.658 |
| Previous 15+3 | 2.43 | 4.48 | 5.04 (4.25–5.12) | 0.558→0.943 | 1.261 | 1.294 |
| Constructive 13+5 | 3.33 | 5.42 | 6.11 (5.99–6.22) | 0.259→0.616 | 1.392 | 0.588 |
| Constructive 14+4 | 2.95 | 5.03 | 5.94 (5.92–6.24) | 0.955→1.420 | 1.329 | 1.100 |

Times are medians of three rounds, ordered forward/reverse/forward, with no discarded
warm-up round. Tick wall time excludes external validation/measurement. Process CPU
samples include VM work and timing overhead and can be quantized on Windows; they
are not a device-independent instruction count. The first exploratory one-round
run had a substantial mid-run timing increase (for example existing Responsive
1.62 ms versus constructive 13+5 5.60 ms). This triggered the alternating-order
measurement rather than interpreting that ratio as a geometry effect. Even the
three-round existing-shape range remains broad, so fine timing differences are
not established. Raw rounds remain in `constructive-benchmark.json`; the exploratory
run is retained as `constructive-benchmark-first.json` in ignored `.cache/`.

All eight scenarios have zero rejected final solver steps. Responsive accepts
1067–1122 bounded solver steps per 600 clock ticks; tight constructive coils use
1083/1113 Sliding steps versus 946 for the existing coil. Legal motion repeats
exactly across rounds. Constructive 13+5 is an appearance improvement with greater
contact cost and lower tracking speed in this workload. Constructive 14+4 moves
more here, but its end flare and root/hold dependence prevent a general usability
ranking. Existing Coiled remains the general-play fallback; new 13+5 is the first
candidate recommended for visual review, without an automatic default change.

Recommended follow-up is a contact-constrained continuation of the existing legal
15+3, using the three-arc position/axis identity as an explicit constraint while
tracking pitch, terminal flare and radial variation separately. Its presence inside
the tested wide bounds demonstrates that a different search basin matters. For a
fixed 13-arc target, enumerating more five-arc IK branches could separate collision
of the sampled branches from absence of a collision-free branch. A two-arc return
deserves a separate analytic reachability-locus study rather than more random
iterations. None of these follow-ups requires changing the interactive physics.
Calibrated real connector measurements and user trials of the optional candidates
are still needed before claiming retail-shape fidelity or changing any default.
