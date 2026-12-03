# Tangle interaction experiment

Playable WIP. Entry: `games/tangle.html`, linked from the GameBox launcher.
Release default: Reshape + Sliding. Research history remains on
`experiment/tangle-smart-grip`; see Phase 1.6 below for the public release.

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
