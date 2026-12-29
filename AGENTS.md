# For AI agents working on GameBox

Only what nothing else enforces.

## Looking things up

| To find | Look in |
| --- | --- |
| How one game works now | `docs/<game>/README.md`, if it has one; otherwise its code |
| Why a number is what it is, what was tried and dropped | `TUNING.md` or `HISTORY.md` beside it; only before changing that number or trying something again |
| What every game shares, how to add a game, a list of all documents | `docs/DEV.md` |
| Online rooms | `docs/ROOMS.md` |
| The website itself: homepage, accounts, feedback, recap | `docs/site/`; changing a game seldom needs it |
| What players are told | `docs/rules.md` |
| Running and writing checks | `docs/CI.md`; the shared checks one by one: `docs/DEBUG.md` |

**Read the section you need, not the whole file.** `docs/rules.md` is about 25,000 tokens, Sleigh's
README 17,000 and Tangle's history 29,000. List the headings, then read those lines:

```text
grep -n "^##" docs/sleigh/README.md
sed -n '413,466p' docs/sleigh/README.md   # one section
```

**Writing something down?** One game's details go in its own folder and a website feature's in
`docs/site/`, never in the shared files. Correct the sentence that is no longer true instead of
adding a newer one below it. A finished plan does not stay as a file: what is true now goes into the
README, the reasons worth keeping into `HISTORY.md`.

## Testing

- **After a change, run `node tools/ci/run.mjs --changed`.** It picks the checks that have to do
  with your changes, committed or not, and takes seconds to about five minutes. Do not run
  whole groups (`--group browser`, `--group node`) on someone's computer for one game's change:
  that takes most of an hour, and GitHub runs everything on every push, except one that only changes docs.
- **Something is red? First find out whose fault it is.** Read the run's last job, "new or
  already broken?" (or `node tools/ci/report.mjs`). Red means it failed twice.
  - It passed before this push and this push touches it: treat it as a real bug.
  - It was red before, or comes and goes: do not hunt for it in the game you are changing. Say
    so, and repair the check or its cause on its own.
- **Never make a check pass** by running it again until it does, by a longer timeout, or by
  asserting less. Fix the cause. If the same thing can go wrong elsewhere, add a rule to
  `tools/ci/check-rules.mjs`, so that it cannot happen twice.

Only when you write or repair a check: `docs/CI.md`, "Checks that can be trusted".
