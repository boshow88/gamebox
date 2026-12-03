# Tangle interaction experiment

WIP, local only. Entry: `games/tangle.html`. Branch: `experiment/tangle-smart-grip`.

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

## Validation and observed limits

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
intervals after 10 warm-up intervals: median about 6.9?7.0 ms, p95 about 7.0 ms in all
three modes; smoothed simulation time about 0.32/0.49/0.32 ms for Legacy/Reshape/Move.
This is a short desktop measurement, not hardware-mobile FPS or an isolated GPU
benchmark. Real phones, prolonged thermal performance and subjective feel are untested.

## Phase 2 decision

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
