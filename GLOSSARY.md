# GameBox

Words the code, the docs and the checks use for one thing each. What a word means inside one game is in that game's README.

## Language

### The site

**Game**:
One page in `games/` with its own id, listed once in the **Catalogue**.
_Avoid_: app, title

**Catalogue**:
The list of all **Games** (`js/game-catalog.js`): name, icon, colour, **Kinds**, whether it is **Unfinished**.
_Avoid_: registry, game list in the launcher

**Card id**:
The name an older **Game** is still filed under where its page has been renamed since. Only the **Catalogue** knows which.
_Avoid_: slug, legacy id

**Kind**:
What sort of game it is: logic, action or casual. "Multi" says with whom, not what.
_Avoid_: category, genre (a tag is how a kind is written in the code)

**Unfinished**:
A **Game** open only to administrators and VIPs, and to others after a question. It is never recommended.
_Avoid_: beta, hidden (`wip` in the code)

**Overlay**:
Anything lying over the homepage that Back closes: the menu, a dialog, the bell's list, the year recap.
_Avoid_: popup, modal (a modal is the overlay with a title bar)

### Playing

**Shell**:
What every game page of one family shares around the game itself. The arcade shell has runs, pause and best scores; the puzzle shell has boards, seeds, a clock and undo.
_Avoid_: engine (an engine is one game's physics), framework

**Run**:
One go at an arcade game, from start to its end.
_Avoid_: session, game

**Match**:
A contest between seats, people or computer players, made of **Rounds**.
_Avoid_: game, battle

**Round**:
One turn of everybody in a **Match**.
_Avoid_: turn (one seat's part of a round)

**Board**:
One puzzle in play. The same **Seed**, size and difficulty always give the same board.
_Avoid_: level, stage

**Seed**:
The number a **Board** or a **Match** is made from. What a seed gives must never change.
_Avoid_: code, id

**Conflict**:
Marks on a **Board** that break a rule as they stand.
_Avoid_: error, mistake (a mistake breaks no rule yet but is not the answer)

**Hint**:
The next step a player could have worked out, with its reason. It belongs to one **Board**.
_Avoid_: tip, solution

**Restart question**:
What asks before a **Run** or a **Board** with progress is thrown away. The game stands still behind it.
_Avoid_: confirm dialog

### Records

**Best**:
The highest score, or fastest time, under one key of one **Game**.
_Avoid_: high score list, leaderboard

**Record**:
Anything kept about how a player did: **Bests**, solves, ranks, **Achievements**.
_Avoid_: stats, history

**Achievement**:
A named thing a player has done once, kept as a **Best** of 1.
_Avoid_: badge (its picture), trophy

**Guest**:
A player who is not signed in. A guest's **Records** stay on the device.
_Avoid_: anonymous user

**Account**:
A signed-in player. The cloud copy of its **Records** is the true one, the device's a working copy.
_Avoid_: user, member (a member is an account the administrators can see)

**Claim**:
Moving a **Guest**'s **Records** of one **Game** into an **Account** that has none for it.
_Avoid_: import, merge

### Online

**Room**:
Where players meet before and between **Matches**, found by a code.
_Avoid_: lobby (the room's screen), table

**Seat**:
A place in a **Match**, held by a person or a computer player.
_Avoid_: slot, player

**Host**:
The connected player whose page moves a **Match** on. When it leaves, the next one takes over.
_Avoid_: owner, server
