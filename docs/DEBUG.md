# Debugging tools

Automatic checks are in [CI.md](CI.md); what one check covers is in its own file, and a game's
checks are in its [document](DEV.md#games).

## Tool pages

Open from `tools/` in a browser. Nothing on the site links to them. They use the generators'
`*Internals` exports, so keep those.

| Page | Purpose |
| --- | --- |
| `queens-`, `sudoku-`, `tango-`, `patches-solver-trace.html` | Step through a solver one deduction at a time. Patches: `?tech=core\|tier3\|commit` jumps to that hint |
| `patches-`, `zip-`, `nonogram-`, `guards-`, `hashi-gentest.html` | Run the real generator over sizes and difficulties: valid, unique, difficulty rises, timing |
| `patches-hintfix.html` | Hints are sound, through a whole solve |
| `nonogram-`, `hashi-hintview.html`, `hashi-view.html` | Look at hints and board states |

Impressions and Tangle have their own pages under `tools/<game>/`.

## Firebase rules on this computer

The rules checks need Firebase's emulators (Java 21+, Node 22+). Once:

```text
npm install --prefix .cache/feedback-tests --no-save --no-package-lock firebase-tools @firebase/rules-unit-testing firebase
npm ci --prefix tools/impressions/analytics     # only for the analytics group
```

Then one group (`firestore`, `database` or `analytics`) at a time:

```text
node .cache/feedback-tests/node_modules/firebase-tools/lib/bin/firebase.js emulators:exec --config firebase.json --only firestore --project demo-gamebox "node tools/ci/run.mjs --group firestore --jobs 1"
```

`--only` is `firestore`, `database,auth` or `firestore,auth` for those three groups. "Permission
denied" lines in the output are expected.
