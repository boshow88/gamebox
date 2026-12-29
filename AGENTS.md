# For AI agents working on GameBox

Only what nothing else enforces. How things are built is in `docs/DEV.md` and `docs/CONVENTION.md`.

## Testing

- **After a change, run `node tools/ci/run.mjs --changed`.** It picks the checks that have to do
  with your changes, committed or not, and takes seconds to about five minutes. Do not run
  whole groups (`--group browser`, `--group node`) on someone's computer for one game's change:
  that takes most of an hour, and GitHub runs everything on every push in about five minutes.
- **Something is red? First find out whose fault it is.** Read the run's last job, "new or
  already broken?" (or `node tools/ci/report.mjs`). Red means it failed twice.
  - It passed before this push and this push touches it: treat it as a real bug.
  - It was red before, or comes and goes: do not hunt for it in the game you are changing. Say
    so, and repair the check or its cause on its own.
- **Never make a check pass** by running it again until it does, by a longer timeout, or by
  asserting less. Fix the cause. If the same thing can go wrong elsewhere, add a rule to
  `tools/ci/check-rules.mjs`, so that it cannot happen twice.

`docs/DEV.md`, "Continuous integration", has the details and how to write a check.
