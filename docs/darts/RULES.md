# Darts: rules

[Developer notes](README.md)

Gesture-based darts with one persistent lobby for Practice, Count-Up, 501 and
Cricket. Each room holds 1–4 player slots. One device can control several local
players; invited friends can control the other slots on their own devices.
Solo play starts in a local room and does not require an account, room code or
network connection. Darts is available as Playable in the game menu.

### Throwing

- **Press, flick toward the board, release.** Hold the left mouse button (or a
  finger), move, and let go to throw. Start on the board or mode panel; buttons,
  player cards and dialogs keep their normal interaction. The press point is the
  virtual hand, so only your *motion* matters (the same flick throws the same
  whether you start top-left or bottom-right). This matters most on
  touch, where your hand never has to cover the board.
- There is **no power meter, no angle meter, no crosshair, and no random spread.**
  The throw is built entirely from your gesture.
- On the first eligible human turn, a brief hint outlines the board and mode
  panel. Throw normally or dismiss it; completion is remembered on this device.
  Room > Throwing controls can show it again. A faint contact dot and short trail
  confirm the gesture is being tracked; they do not predict the landing point.
  Reduced motion keeps the dot without the trail.

### What the gesture does

- You throw from **below the bull**, so a gentle flick **up** aims at the centre.
- The **release** is what counts — the throw's direction is read from the last
  ~100 ms of your flick (smoothed, not a single jerky sample):
  - Pull **sideways** at the last moment and the dart drifts that way.
  - Flick a touch **harder** and it flies **flatter and higher**; softer and it
    drops. Pace changes the throw only modestly — it's a groove to settle into,
    not a meter to max out.
- It's **deterministic**: the same gesture always lands in the same place. You miss
  because of *how you threw*, not because the game rolled a dice.

### Scoring

A standard board has singles, the **triple** (inner) and **double** (outer) rings,
the **outer bull** and the **inner bull/bullseye**. X01 and Count-Up can use
**25/50** Bull scoring (the default) or **50/50**. These change the numerical
points; an Outer Bull remains an Outer Bull, including when it scores 50.
The player panel contains primary scores; the mode panel contains turn results,
Cricket marks and the active rule summary. Practice player cards show darts thrown.

### Modes and outcomes

- **Practice: 1–4 players.** One player has unlimited free throws, with one history
  record per dart. With several players, each receives three darts before control
  passes in seat order. There is no round limit or winner. The host can end practice
  and return everyone to the same lobby. D toggles gesture/trajectory diagnostics.
- **Count-Up: 1–4 players.** Add all points, without Bust or checkout rules. Choose
  5/8/10/15/20/30 rounds (default 8). Each player can throw up to three darts per
  round, so the default allows 24 darts and 30 rounds allows 90. The highest total wins
  after every remaining player receives all permitted turns. Results include the
  average per three actual darts, best round, Bulls and Triple 20s.
- **X01: 2–4 players.** Choose 301/501/701/901/1101/1501 (default 501) and reach
  exactly zero. All variants use the same rules. Choose Open, Master or
  Double Out; Open In is the default, with Master/Double In under advanced settings.
  Default rules preserve Open In / Double Out and 25/50 Bull scoring.
- **Cricket: 2–4 players.** Close 20–15 and Bull with three marks each. Singles,
  doubles and triples give one/two/three marks; Outer and Inner Bull give one/two.
  Extra marks on the dart completing closure count immediately. A player must
  close all targets and meet the selected scoring condition to win. Departed
  players do not block scoring or victory.

### X01 entry, checkout and Bust

**Open In/Out** accepts any scoring hit. **Master In/Out** accepts a Double,
Triple, Outer Bull or Inner Bull. **Double In/Out** accepts a Double or Inner
Bull. In/Out eligibility follows the physical hit category: a 50-point Outer
Bull under 50/50 scoring still cannot qualify for Double In or Double Out.

Before Master/Double In has opened, non-qualifying throws consume darts but do
not subtract points. The opening hit itself counts; the player stays open on
later turns. A Bust ends the turn and restores both the score and entry state
to the beginning of that turn, while preserving its recorded throws.

Every Out rule busts below zero. Master/Double Out also bust at one remaining,
or at zero reached without a legal checkout. Open Out permits a remainder of
one and allows S1 to finish it. For example, S20 finishes from 20 under Open Out,
T20 finishes from 60 under Master Out, and D10 finishes from 20 under Double Out.

### Cricket scoring variants

**Standard** awards extra-mark points to the thrower while at least one active
opponent has that target open. The thrower receives the points once, regardless
of how many opponents have it open. Closing every target with at least as many
points as every remaining opponent wins.

**Cut-Throat** adds those points as penalties to each active opponent who still
has the target open. The thrower and already-closed opponents receive none.
Closing every target with no more points than any remaining opponent wins.
Penalty updates can also make an already-closed non-throwing player the winner;
all remaining players are checked. If several become eligible together at the
same lowest score, Cork settles that tie.

For example, two marks followed by T20 closes 20 and leaves two extra marks:
Standard awards the thrower 40 if an opponent is open; Cut-Throat adds 40 to
each applicable opponent. History and feedback list the actual penalty recipients.
Bull marks always retain their ordinary Cricket values.

Cricket emphasizes the 15–20 labels and keeps those beds and Bull in full color.
Unrelated numbers are muted. A target fades further only when every remaining
player has closed it; your own closed target stays prominent while an opponent
can still receive points or penalties. This is a visual aid; dartboard geometry
and scoring are unchanged.

The lobby's Automatic choice selects Standard for two players and Cut-Throat
for three/four at match start. Explicit Standard/Cut-Throat choices are preserved
when players join or leave; active-match rules remain fixed.

### Rounds, tied scores and Legs

X01 and Cricket allow 10/15/20/30/unlimited rounds. Cricket defaults to 15;
X01 defaults to 15 for 301, 20 for 501/701, and 30 for 901/1101/1501. These are
Gamebox casual defaults. A starting-score change follows that suggestion until
the host explicitly chooses a cap; manual choices, including Unlimited, survive
later score changes within X01. Count-Up allows 5/8/10/15/20/30 (default 8).
A round gives every active participant a turn of up to
three darts. The limit is applied per player; settlement waits until every
remaining player has received the same allowed number of turns. An ordinary
checkout or Cricket victory can end a Leg immediately.

At the limit, X01 defaults to the lowest remaining score, Standard Cricket and Count-Up
use the highest total, and Cut-Throat uses the lowest total. Tied leaders enter
**Cork**: each throws one dart, closest to the physical Bull centre wins. Points
remain unchanged during Cork. Distances are compared in millimetres; distances
within 0.001 mm repeat among those still tied. A timed-out Cork opportunity is
forfeited. Other players do not enter the tie-break. Alternatively, finite X01
can use **Cork at limit**, involving every remaining player regardless of their
remaining scores. Unlimited X01 never invokes this settlement; hiding its setting
preserves the host's selection for a later finite cap.

Competitive matches use **first to 1/2/3 Leg wins**, including solo Count-Up.
The wording does not assume a fixed maximum number of Legs: four players can
need five decisive Legs before anyone reaches two wins. The opening starter is
**Random** by default, or **Cork** for competitive matches with two or more players.
Random briefly cycles through the player cards, then announces who starts.
Throwing and the first-turn countdown begin after that presentation. Reduced
motion shows the selected starter directly. This runs once per Match.
Opening Cork runs once per Match, selects only the first starter and keeps seat
order unchanged. Only the closest tied players repeat. Cork does not consume normal
rounds, scores, marks or scoring-dart statistics; its history records its purpose
and physical distance separately. Solo Count-Up and Practice skip opening Cork.
Subsequent Legs rotate predictably through remaining players, starting from the
opening winner when Cork was used. First-player selection and X01 limit settlement
are independent settings. Any participating controller can
continue from the persistent between-Leg result screen.

### CPU opponents

In a competitive lobby, choose **Add CPU** to fill a normal player slot.
Each CPU has a name and one of **16 difficulty levels**: Easy, Normal, Hard and
Insane each have I–IV. New CPUs default to **Normal III**. The scale places more
levels toward the easier end. Higher levels improve precision and tactics, while
rare lapses scale with each CPU's usual error instead of producing the same broad
scatter at every difficulty. Easy I retains its initial baseline; Insane IV is
calibrated around 100 points per three ordinary darts with 25/50 Bull scoring.
Old four-tier room values
still map to **Easy II / Normal III / Hard IV / Insane III**, using their current
retuned strengths. At least one human
must remain, and the total stays at four. CPU supports X01, both Cricket variants,
Count-Up and all Cork contexts. Practice requires human players only; switching
to Practice retains CPU slots but blocks Start until they are removed or the
mode changes. In a coded room, each device can add and manage its own CPU slots
while retaining an owned human. Other devices can see their names and difficulty
but cannot edit them. Changes clear device Ready states; CPUs do not ready up
separately. Names, difficulty and ownership lock at Match start.

CPU plans a target, generates an imperfect throwing gesture and uses the same
physics as human throws. It receives no preset score or corrected landing point.
It takes ordinary paced turns, obeys Bust/checkout/timers and records normal
history. Difficulty changes both aim consistency and tactics, not timer speed.
Human gestures are ignored during CPU turns. CPU never requires device handoff;
different local humans still confirm their exchange when CPU turns intervene.
Each device executes only its own CPUs. If it leaves or loses its room seats,
its CPUs leave with its humans; another device does not take them over.

### Rooms and history

Enter Darts to see one local player in the lobby. Add/edit/remove local slots,
choose the mode and relevant rules, and start. Invite or join by the existing
room-code mechanism when another device is needed. A device can control multiple
slots, including combinations such as two local players plus two on another
device. Throwing input is accepted only for a slot controlled by the current
device. Separate tabs remain independent controllers, even on the same account.

The host chooses the next configuration. Guests confirm Ready once per device
for all their slots, then the host starts. Rule or participant changes clear
Ready confirmations. Match rules and participants are captured at Start and
cannot be edited during play. The room code, connections, names and surviving
slots remain after results and Back to Lobby, so the next match may use a
different mode without recreating the room. Finished results/history remain
available until a new match starts.

The turn timer supports Off/30/60/90 seconds, defaulting to Off for Practice
and 60 seconds for competitive modes. Timeout forfeits unused darts and retains
valid points already scored. Timed games continue while a dialog is open.
Intentional controller departure withdraws all its slots together; a brief
disconnect keeps them during the existing reconnect grace period. Remaining
competitive players continue with at least two slots; the last wins by forfeit.
Practice can continue with one remaining player. New active players join in
the lobby, rather than being inserted into a match already underway.

When a turn passes between different players sharing this device, pass the device
and choose **Ready to Throw**. Throws stay blocked until confirmation and require
a new press afterward. Passing to another device needs no confirmation. Enabled
turn timers continue during handoff. A Bust (**爆分**) briefly shows the restored
score before the handoff; Cut-Throat briefly highlights only opponents receiving
accepted penalty points. The result screen explains the accepted victory reason,
including round-limit results and closest-to-Bull tiebreaks.

A decisive dart completes scoring immediately. Its accepted hit remains visible
for about one second after impact before the Leg/Match result overlay appears.
No additional throw or timeout can alter the completed result during this display.
Leaving the match, starting another Leg or returning to the lobby clears the
pending announcement. The same presentation applies to decisive Cork throws.

Click a player card for that player's throw history or History for everyone.
History includes turn results, busts, checkouts, timeouts and departures, and
retains the latest 500 turns per match (500 individual throws in solo Practice).
Multi-player Practice records three-dart turns. Cork records each one-dart
opportunity and its distance. History spans Legs, retains departed player names,
and records effective Bust totals and Cut-Throat recipients. Viewing history or
the lobby does not pause a running timer; a genuinely new match starts fresh history.

### Debug / practice view

- Press **`D`** (or the Debug button) to see *why* a dart went where it did: your
  recorded gesture and its smoothed path, the final release window and release
  vector, and the flight from the **top** (left/right) and the **side** (drop),
  with the impact point and the derived numbers (duration, release speed, tempo,
  launch velocity). It turns "the game says I missed" into "I missed right because
  my release pulled right."

### Controls

- **Throw**: hold + flick + release on the board or mode panel.
- **`D`** debug view in Practice · **`R`** return a local match to the lobby ·
  **`M`** mute. Local games with Timer Off support **`P`** / `Esc` pause;
  online or timed matches keep their shared/wall-clock turn timer running.

How it is built: [Darts](darts/README.md).
