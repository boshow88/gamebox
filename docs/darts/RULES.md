# Darts: rules

[Developer notes](README.md)

Play locally without an account, share a device, or invite friends by room
code. A room holds up to four players, including CPUs.

## Throwing and scoring

Press on the board or mode panel with a finger or the left mouse button,
flick upward and release. Start anywhere in either area so your hand can
stay clear of the target. Your motion just before release determines the
throw, with no random spread. Steer sideways to aim left or right. A faster
upward flick usually lands higher. A tap, a very soft flick or a flat or
downward release costs no dart. Reopen the hint under **Throwing controls**.

Singles score the number shown. The thin inner ring triples it and the
outer ring doubles it. A miss scores zero. Outer and Inner Bull score 25
and 50 respectively. In X01 and Count-Up you can instead make both worth 50.

## Practice and Count-Up

- **Practice (1–4 humans).** Throw freely alone or take turns of three darts
  in seat order. There is no round limit or winner. Press `D` or **Debug**
  to inspect your gesture, release and flight path. The host can end practice.
- **Count-Up (1–4 players).** Add every hit over 5, 8, 10, 15, 20 or 30
  rounds (default 8). Highest total wins. Results show your average per
  three darts thrown, best round, Bulls and triple 20s.

## X01 (2–4 players)

Start at 301, 501 (default), 701, 901, 1101 or 1501. Subtract each scoring
hit to reach exactly zero. Choose **In** to start scoring and **Out** to
finish the leg. The defaults are Open In and Double Out.

| Rule | Qualifying hit |
| --- | --- |
| Open | Any scoring hit |
| Master | Double, triple or either Bull |
| Double | Double or Inner Bull, even when Outer Bull scores 50 |

Until you open, other throws cost darts but score nothing. The opening
hit counts and you stay open on later turns. Going below zero is a **bust**.
With Master or Double Out, leaving one point or reaching zero on the wrong
hit also busts. A bust ends your turn and restores both your score and
your opening status to what they were at the start of the turn.

## Cricket (2–4 players)

Close 15 through 20 and Bull by collecting three marks on each. Singles,
doubles and triples give one, two and three marks. Outer Bull gives one,
Inner Bull two. Extra marks count immediately while any opponent still
has that target open. Each is worth the target number, or 25 for Bull.
For example, hitting triple 20 when you already have two marks closes 20
and leaves two extra marks worth 40 points.

- **Standard.** Add those points to your score once. Close all targets
  and equal or beat the highest opposing score to win.
- **Cut-Throat.** Give those points to each opponent with the target open.
  Close all targets and have the lowest score (ties count) to win. A penalty
  can make someone else win. Simultaneous winners play Cork.

**By player count** selects Standard for two or Cut-Throat for three or
four at the start of the match. Players who leave no longer count.

## Legs, rounds and Cork

The first to win 1, 2 or 3 legs wins a competitive match. With two or more
players, choose Random (default) or Cork for the first starter. Later legs
rotate the starter in seat order. Each round gives every remaining player
one turn of up to three darts. A checkout or Cricket win ends the leg immediately.

X01 and Cricket allow 10, 15, 20 or 30 rounds or unlimited play. Cricket
defaults to 15. X01 defaults to 15 for 301, 20 for 501 or 701 and 30 for
higher starts. A manually chosen limit survives changes to the starting score.

At the limit, highest score wins in Count-Up and Standard Cricket, lowest
in X01 and Cut-Throat. Only tied leaders play **Cork**. X01 also offers
Cork for everyone at the limit regardless of score.

In Cork, throw one dart each. Closest to the centre of the Bull wins.
Only players within 0.001 mm of the best distance throw again if tied.
A timeout forfeits that attempt. Cork leaves scores, marks, rounds and
scoring statistics unchanged.

## Rooms, CPUs and timers

Each device needs a human player. In competitive modes, **Add CPU** fills
a seat. Easy, Normal, Hard and Insane each have levels I–IV (default
Normal III). Higher levels improve aim and tactics. Each device manages
its own CPUs. Remove all CPUs before starting Practice.

The host chooses the rules. Guests select **Ready** once per device.
Changes to rules or players clear readiness. Once the host starts, the
settings lock and new players must wait for the lobby. Leaving withdraws
all your seats, including CPUs. The last remaining player wins a competitive
match by forfeit. Practice can continue with one player.

When prompted, pass the device and select **Ready to Throw**. The turn
timer runs through handoffs, History and the lobby. Choose Off or 30, 60
or 90 seconds. Practice defaults to Off, competitive modes to 60 seconds.
On timeout, keep valid points and lose unused darts.

Matches started on one device count as local even with a room code. Use
`P` or `Esc` to pause an untimed local match. Press `R` to end a local
match and return to the lobby. Once there is a history entry, the game
asks first and holds the timer while you decide. Press `M` to mute.

Select a player card for individual history or **History** for everyone.
The latest 500 turns (500 darts in solo Practice) remain available across
legs and in the lobby until the next match starts.
