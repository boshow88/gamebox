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
