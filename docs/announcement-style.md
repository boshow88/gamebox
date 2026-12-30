# Announcement style

Reference for writing the announcements that get posted to the Firestore
`announcements` collection. This note is documentation only; it is not shipped
with the app.

## Structure

Each announcement is rendered in this order:

```
title            ← the first thing a reader sees
date  Important  ← the date is automatic; Important only when the flag is set
body             ← shown once the post is opened
Open game        ← from the selected related games; several are links by name
```

- **The body is plain text** (line breaks are preserved, no Markdown). Lay it out
  with line breaks, symbols (`・`, `—`) and heading characters like `【】`.
- Title and body support both Traditional Chinese and English; fill in at least one
  language. A missing language falls back to the other.
- **Related games can be multi-selected**; each one gets its own link at the bottom.
- **The publish time is customizable** (blank = time of publishing; can be
  back-dated to an earlier moment).

## What to announce

Focus on **new features** and **updates that affect play**. Skip pure internal
refactors, WIP games (in development, still behind the gate) and plain bug fixes.

- WIP check: games with `wip: true` in the registry in `js/launcher.js` are not
  open to players yet, so hold their announcements.

## Combined vs standalone

- **Trivial tweaks** → roll them into one "experience tweaks" post, one line each.
- **Larger updates** (new mode / feature / rule change) → give them their **own**
  post so they stand out and the unread dot stays meaningful.

Rule of thumb: if it fits in one sentence, fold it into a combined post; anything
that needs more than two or three sentences gets its own post.

## Mixing short and long items

When one post must hold both, use one block per game: short items as a single
line, longer ones under a small heading with sub-points.

```
・Prime Zuma: small change to the restart flow.

【Sumbreak】
Added a difficulty curve and a daily puzzle set.
・Puzzles now refresh daily.
・New timed "challenge" mode.
```

Put the larger items first and end with the one-line notes.

## Tone

Plain and factual; avoid a salesy feel. Keep titles neutral (e.g. `體驗調整`,
`小更新`). Use `《○○》正式上線` only for a new game launch. The Important flag (an icon at the
right of the title) is for a launch too, or for news no player should miss.

## Game names

**《》 is for the Chinese side only.** In **Chinese** titles or body text, always
wrap a game's name in the title marks 《》 — even when the game only has an English
name (e.g. Sumbreak, Tangle):

- `《飛鏢》`, `《枷鎖》`, `《質數祖瑪》`, `《Sumbreak》`, `《Tangle》`.
- Several at once: `《質數祖瑪》與《Sumbreak》`.

**Do not use 《》 on the English side** (they are Chinese punctuation). English
follows English convention: just write the name, e.g. `Sumbreak difficulty update`.

## Check routine

1. `git pull` for the latest.
2. Review the commits since the last announcement and pick out player-facing new
   features / experience updates.
3. Confirm the related games are not WIP.
4. Draft following this note and post to Firestore.
