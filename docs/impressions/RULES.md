# Impressions: rules

[Developer notes](README.md)

Memorize a color, count or melody, then recreate it with the wheels.
Closer answers earn more points, up to 100. Practice locally or play
online with 2–8 participants, including at least one human. CPUs get
more accurate from Easy through Normal and Hard to Expert.

Choose how often each category appears. Off, Low, Medium and High have
relative weights of 0, 1, 2 and 4. Enable at least one. Question difficulty
varies independently of your score.

## Color memory

Match a single color by adjusting the HSL or RGB wheels. Switching
between them preserves your answer. Your score depends on how similar
the colors look.

## Quantity memory

Estimate one count or use a separate wheel for each group of shapes.
Each group's percentage error counts equally, so equal totals alone
won't give you a perfect score. Each entry shows the possible target
range followed by the range you can enter.

| Stage | Single target / answer range | Two groups, each | Three groups, each |
|---|---|---|---|
| 0 | 20–80 / 0–100 | 10–35 / 0–45 | 10–25 / 0–35 |
| 1 | 30–110 / 0–140 | 15–45 / 0–60 | 12–35 / 0–45 |
| 2 | 40–150 / 0–190 | 20–60 / 0–80 | 15–45 / 0–60 |
| 3 | 50–190 / 0–230 | 25–75 / 0–100 | 18–55 / 0–70 |

Start at stage 0. Advance one stage when every human playing at the start
of the round submits every count exactly by hand before time runs out.
A departure, missed answer, automatic submission or wrong count keeps
the stage unchanged. CPU answers have no effect. The number of groups
can vary at any stage. A new match resets the stage.

## Pitch memory

Listen to three or four tones twice. One stays fixed as a reference.
Tune the others from 440 Hz with Coarse or Fine controls. Tap a note
to hear it or play your whole answer. Only adjustable notes count,
and larger pitch errors cost more. Replay the original after scoring.

With Pitch enabled, each human must play the test sound and confirm
**I can hear it**. Repeat the check after muting, resetting sound or a
failed audio recovery.

## Online matches

The host sets categories, capacity, HP, round limit and timers. Guests
select Ready, then the host starts, even if the room isn't full. Lobby
changes clear Ready. Defaults are 500 HP, 12 rounds, 3 seconds to prepare
and 15 seconds for results. Color starts from 4 seconds to memorize and
25 to answer. Timing varies by question and is shared by all players.

Lock in one answer. The game tries to send an unlocked answer 350 ms
before the deadline. Missing answers score zero. The round can end early
once all answers arrive. Disconnecting or opening a dialog won't stop
the clock. Refreshing the same tab can restore your seat.

Round leaders take no damage. Everyone else loses HP equal to the gap
from the best score times the round multiplier. By default it rises
from ×1 in rounds 1–2 to ×1.3 in 3–4, ×1.7 in 5–6, ×2.2 in 7–8 and
×3 from round 9. At zero HP you can watch. Leaving withdraws your CPUs too.

The last survivor wins. At the round limit, the highest remaining HP
wins and tied leaders share victory. Survivors rank ahead of eliminated
players. Among eliminated players, a later exit ranks higher. In the same
round, losing fewer HP beyond zero breaks the tie. A match can end
without a winner even if someone ranks first.

The host can prepare another match in the same room. Guests ready up
again. Previous results remain available until the next start.
