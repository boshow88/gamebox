# GameBox

## Docs

- One game: `docs/<game>/README.md`. Before changing a number or retrying an idea, also `TUNING.md` or `HISTORY.md` there.
- All games, adding a game: `docs/DEV.md`. Online rooms: `docs/ROOMS.md`. Player rules: `docs/rules.md`.
- Homepage, accounts, feedback: `docs/site/`. Checks: `docs/CI.md`.
- Files are long: `grep -n "^##" <file>`, then read only the section you need.
- When writing, correct the outdated sentence; don't append. Details of one game or website feature stay in its own file. Fold a finished plan into README or HISTORY and delete it.

## Checks

- After a change: `node tools/ci/run.mjs --changed`. Never whole groups; GitHub runs those.
- Red on GitHub: `node tools/ci/report.mjs` tells whether this push broke it. If not, don't touch the game; fix the check separately.
- Never pass a check by rerunning, a longer timeout or a weaker assertion. Fix the cause.
- Before writing or fixing a check: "Checks that can be trusted" in `docs/CI.md`.
