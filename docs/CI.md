# Continuous integration and checks

`.github/workflows/checks.yml` runs on every push (docs-only pushes skip it). It
never delays the site: Pages deploys from `main` by itself, alongside it, and a
newer push cancels the older run on the same branch.

**While working, run only what your change touches:**

```text
node tools/ci/run.mjs --changed
```

It finds the checks that have to do with the changed files (`tools/ci/related.mjs`; nothing is
listed by hand), runs the closest ones first and stops at about five minutes, saying what it
left out. Running whole groups on one computer is only worth it after a change to the checks'
own shared tools.

All checks are listed once, in `tools/ci/checks.mjs`, with a group (`node`,
`browser`, or a Firebase emulator) and a measured duration. `tools/ci/run.mjs`
splits each group across parallel machines, longest checks first onto the
least-loaded machine, so they finish together. On each machine it then runs
several checks at once (every core for `node`, two headless Chromes for
`browser`), buffering each check's log so the output stays readable. Every job
starts at the same time: 3 node machines, 5 browser machines (with a CJK font,
since layout checks measure Chinese text), and one machine per Firebase emulator
setup. The run's summary page lists each check
with its time.

```text
node tools/ci/run.mjs --list                                  # groups and sizes
node tools/ci/run.mjs --group node                            # one group, locally
node tools/ci/run.mjs --group browser --jobs 3                # downloads its own Chrome the first time
node tools/ci/run.mjs --group node --shard 2/3                # what CI machine 2 runs
node tools/ci/run.mjs --only darts,rooms                      # checks with these words in their name
node tools/ci/run.mjs --only darts,rooms --slow               # the same on slowed pages
node tools/ci/report.mjs                                      # newest run on main: new or already broken?
```

**Code that only moved must leave every page exactly as it was.** `node tools/compare/versions.js
<folder with the version before>` plays both versions with the same clock, chance and input and
compares the pages, texts, saves, addresses, canvases, sounds and generated puzzles.

Before browser checks `run.mjs` opens Chrome and draws a little WebGL. If that fails it says
so in one line and runs nothing: it is the browser, not a game.

A new check goes into `checks.mjs` with its rough duration.

**Red means: failed twice on the same code and the same Chrome.** No browser check is
certain to pass every time. With 60 of them, a one in 200 chance of a hiccup in each would
turn every fourth push red. So:

- **One Chrome.** Checks run on the version in `tools/ci/chrome-version.txt`, not on
  whichever Chrome a machine has that day. Players' Chrome updates by itself, so upgrade
  about once a month: `node tools/ci/get-chrome.mjs --latest`, run the browser checks, commit
  the file. `--chrome <path>` tries another one.
- **A second try.** A check that fails runs once more after the others. Failing again is red;
  passing is *unstable*: not red, but written on the run's page with its error, since it may
  also be a game that really fails now and then.
- **Off the list, for a while.** `report.mjs` counts. A check that was unstable or failed in 3
  of the last 30 runs should go into `UNSTABLE` in `checks.mjs`, with a reason and an end date
  at most 21 days away. It still runs and shows, but does not block. A person decides that, and
  from the end date it counts again by itself.

CI runs Node 24, the version the Impressions
fixtures were recorded with (Node 22's math differs in the last bit of some
floats), and installs a CJK font for the browser checks, from a package kept between runs. `EXCLUDED` lists what deliberately stays out of CI (live
site and real Firebase, benchmarks, tools that need a hand-started browser).

When something is red, read the last job, "new or already broken?" (`report.mjs`), first. It says for each
failed check whether this push broke it, since which commit it has been red, or that it comes
and goes. A check that was red before is fixed before anything else is pushed.

## Checks that can be trusted

Between 9 and 29 December 2026, 67 of 119 runs on `main` were red. 59 were
the same check, which nobody looked at for four days, and almost all the others were the way
checks were written, not a game that was broken. These rules stop those mistakes; each has something that enforces it.
A new mistake that could happen in another check gets a rule in `check-rules.mjs` too.

| Rule | Why | Enforced by |
| --- | --- | --- |
| Only `tools/helpers/chrome.js` starts Chrome (`openChrome`, `startChrome`, `dumpPage`). A flag every check needs goes there. | 16 files each started their own; Chrome began to need a flag for WebGL and the one without it failed 59 runs. | `tools/ci/check-rules.mjs` |
| Talk to Chrome through the page it gives, or `connect()` of the same file; serve the site with `tools/helpers/site-server.js`. | Thirteen files had their own connection and most waited for ever once Chrome was gone; 21 had their own server. | `tools/ci/check-rules.mjs` |
| Tell Chrome's path from a game's name with `isPath()` of `tools/helpers/chrome.js`. | Two checks looked for `/`. On Windows they took the path for a game: one waited 15 minutes for a Chrome that is not there, and a run without games named tested none and passed. | `tools/ci/check-rules.mjs` |
| Every check is listed in `tools/ci/checks.mjs`, or excluded there with a reason. | Four were written and never run by anything. | `tools/ci/check-rules.mjs` |
| Code that syncs records without a page uses `tools/helpers/cloud-sync-tab.js`. | Five checks each had their own idea of how the cloud merges. | Review |
| Wait with `until()` of `tools/helpers/page-actions.js` (`page.until`, or `${IN_PAGE_UNTIL}` in a page's own script). | "Timed out" did not say what the page was doing. The shared wait does, and waits longer on slowed pages. | `tools/ci/check-rules.mjs` |
| Wait for what should happen, never for a time. | 100 ms is enough on one machine and too short on the next. | `tools/ci/check-rules.mjs`: `fixed-waits.json` holds how many each older file has. The number may only fall; after removing some run it with `--lower`. If time itself is tested, end the line with `// on purpose: why`; 2 s at most. |
| The page notes what happened and when; the check reads it afterwards. Seconds of play are the game's own count, a flick's speed comes from `holdClock()`. A fade counts once its animation has played, not by `animationstart` (`tools/windows-check.js`). | Between two commands of a check a busy page lost seconds: a button had woken before it was looked at, 11 s of waiting were 6 s of play, a flick took 4 s, a whole fade passed between two frames and its event never came. | `tools/ci/check-rules.mjs` for long waits; the rest is review |
| Press with `page.tap`: it presses its own control or nothing. | Any click counted, also one on the button beside it after the page had scrolled. | `tools/ci/page-actions-browser-check.js` |
| Before pressing, wait until the page can take the press: `page.press`, `page.tap`, or a wait on that page's own control. The server being ready is not enough. | A busy page drops the press and no later wait brings it back (Darts, 3 runs). | A check whose own file a push changes runs a second time on slowed pages. Locally: `--slow`. |
| Checks run on one fixed Chrome, in English. | A new Chrome turned every run red for four days; on a Chinese computer the homepage opened in Chinese and its check failed. | `run.mjs` uses `chrome-version.txt`; `tools/helpers/chrome.js` sets the language |
| Speed is written down with `measured()`, never judged. | A shared machine decides it, not the game. | Review |
| `tools/quiet-check.js` always counts: every page at rest is quiet. Never in `UNSTABLE`, no exceptions, and it must find a page built to be wrong first. | Pages that drew the same picture 60 times a second passed every other check and heated phones. | `tools/ci/check-rules.mjs` |
| Code that needs the arcade shell without a page uses `tools/helpers/shell-stub.js`. | Hand-made copies missed methods the shell had gained (4 runs). | `tools/ci/check-rules.mjs` compares it with `js/arcade.js` |

The slowed run cannot prove a check is reliable, only catch the ones that need a fast page.
Checks not driven by our Chrome starter (Playwright's Firefox and WebKit) are not slowed.

`AGENTS.md` (read by Codex, Cursor and others; `CLAUDE.md` points Claude Code to it) holds only what
nothing enforces. When a rule there can be enforced, move it to `check-rules.mjs` and delete it there.
