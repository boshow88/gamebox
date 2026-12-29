# For AI agents working on GameBox

Only what nothing else enforces.

## Looking things up

Changing one game? Its own document, if it has one, is `docs/<game>/README.md`: how it works
now. `TUNING.md` and `HISTORY.md` beside it say why; look there before changing a number or
trying something again, not otherwise. What every game shares is in `docs/DEV.md`, online rooms
in `docs/ROOMS.md`, the shared checks in `docs/DEBUG.md`, what players are told in `docs/rules.md`.
The website itself (homepage, accounts, feedback, recap) is in `docs/site/`; a game never needs it.

**Do not read these from start to end**; several are 15,000 tokens or more. List the headings,
then read the one section you need, if the code does not already answer it:

```text
grep -n "^##" docs/DEV.md
sed -n '180,220p' docs/DEV.md   # the lines of that section
```

**Writing something down?** One game's details go in its own folder and a website feature's in
`docs/site/`, never in the shared files.
Correct the sentence that is no longer true instead of adding a newer one below it.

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

Only when you write or repair a check: `docs/CI.md`, "Checks that can be trusted".
