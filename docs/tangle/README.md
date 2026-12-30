# Tangle

[Player rules](RULES.md)

Public casual 3D toy at `games/tangle.html`; guests can open it. Players drag pieces of a
twisting tube, pin others or use several fingers, and turn the view by dragging empty space.
There is no goal, score or end.

This file is how it works now. [HISTORY.md](HISTORY.md) is the research log it came from, phase
by phase, with the measurements and what was tried. Its phases describe their own time: where
the two differ, this file and the code are right.

## What the player gets

| Setting | Default | Choices |
| --- | --- | --- |
| Structure | Loop | Loop, Chain |
| Pieces | 18 | Loop 4, 8, 12, 16, 18, 20, 24, 32; Chain 2–128 |
| Starting shape | Freeform, seed 5 | Original and Coiled only at 18; Extended at every loop count; Freeform at all but 4 |
| Thickness | 1.6× | 0.5–2.5× in steps of 0.05 |
| Drag mode | Reshape + Slide (`sliding`) | `legacy`, `reshape`, `sliding`, `move` |
| Drag feel | Balanced (`comfort`: resistance .05, friction .15, locality .70) | Loose, Balanced and a firmer preset, or three sliders |
| Drag response | Enhanced (`adaptive`) | Standard (`baseline`) |
| Appearance | Classic, Harbor · Inlet | six families, 20 family and palette pairs |

- **Reset** returns to the saved pose of the current configuration; it never picks a new seed or
  changes the appearance. **Shuffle** makes a new Freeform, or switches between the two
  18-piece Extended shapes; the other shapes have no variation.
- A changed configuration is generated and validated completely before it replaces the old one.
  Cancelling or failing keeps the previous shape and grabs, and a stale result is discarded.
- Appearance and configuration are not remembered after a reload; the language is.

## Files

| File in `js/games/tangle/` | Role |
| --- | --- |
| `geometry.js` | Rigid quarter-circle pieces, kinematics, capsule collision tests |
| `simulation.js` | Drag solver, contacts, friction, closure, validation; the feel presets |
| `generator.js` | Starting shapes from a seed; `validate(record)` |
| `templates.js` | Validated joint angles, including the frozen startup shape |
| `appearance.js` | Families, palettes and how colours lie along the tube |
| `view.js` | WebGL mesh, camera and picking |
| `input.js` | Mouse, touch and keyboard |
| `game.js` | Page, settings and text |

## Physics contracts

- Pieces are rigid quarter circles joined end to end; a pose is the root frame plus one twist per
  joint. In a loop the last joint is implicit and closed numerically.
- Tube radius is `0.18R × percent / 100`. The collider is eight capsules per piece, slightly larger
  than the drawn tube, so it may refuse a pose that only nearly touches. Do not shrink it or relax
  a tolerance to make a shape fit.
- Every accepted step passes closure, movement limits, collision and a midpoint check, with up to
  eight smaller attempts. A step that fails is not taken.
- `sliding` removes only the inward part of a movement at a contact, so pieces slide along each
  other; friction acts within a 0.002R gap.
- Enhanced response adds at most two extra ordinary solver steps when the grabbed point is far
  behind the finger. It never enlarges a step.
- It is an overdamped approximation, not rigid-body dynamics: the resistance and friction
  controls are not measured material values, and the response still depends somewhat on which
  piece is the root.
- The simulator's own defaults stay `legacy` and `relaxed` for the reproducible tools; the page
  selects its settings explicitly.

## Generation contracts

- Records carry `generatorVersion`, seed, category, configuration and pose. A seed repeats
  within one version and environment; any change of algorithm must raise the version.
- The startup shape is a stored record, so opening the page never searches.
- Coiled has one template per thickness range and ignores the seed.
- Freeform has a bounded budget and may fail. It then says so; it never thins the tube or
  changes the count by itself.
- Counts not in the table are untested, not proven impossible.

## Drawing contracts

- Changing appearance changes uniforms only: pose, grabs and Reset state stay.
- Colours come from the position along the tube, so they do not swim when it bends or the view
  turns.
- Internal joint discs are not drawn. The small seams between pieces are real; no collider or
  bend is changed to hide them.
- Jelly draws two front layers and treats anything deeper as opaque. It is the expensive one
  on software rendering with long chains; Classic and Soft Matte are the light ones.
- Picking uses the same mesh as drawing.
- The page works only while something moves. Whatever changes the shape or the view (`act` in
  `simulation.js` and `view.js`) wakes it; once nothing has visibly moved for a tenth of a second
  (`resting`), no step is computed and nothing is drawn. A new way to change either must go
  through `act`, or the change will not show.

## Checks

```text
node tools/tangle/contact-check.cjs
node tools/tangle/sliding-check.cjs
node tools/tangle/feel-check.cjs
node tools/tangle/regression.cjs
node tools/tangle/generator-check.cjs
node tools/tangle/release-check.cjs
node tools/tangle/appearance-check.cjs
node tools/tangle/browser-check.cjs [/path/to/chrome] [--release | --appearance | --visual-review | --render-cost]
node tools/tangle/launcher-check.cjs
```

`benchmark.cjs` and `compare.cjs` measure and do not pass or fail; comparison and regression
print JSON. `coiled-check.cjs`, `constructive-check.cjs`, `thickness-check.cjs` and
`drag-check.cjs` compare with old commits that are not in this repository, so CI skips them.
The browser runner uses its own Chrome profile and leaves results and pictures in the ignored
`.cache/`. Touch is emulated; real phones and Safari have not been verified.
