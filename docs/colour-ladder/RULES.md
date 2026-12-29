# Colour Ladder: rules

[Developer notes](README.md)

Move the rungs to guide falling balls into baskets of the same colour. The
baskets stay in the same order each run.

## Steering

A rung sends a ball across to the next lane. Thin grey rungs are fixed and
deflect every colour. On Hard, each movable rung lets balls of its own
colour pass straight through and deflects all others.

Drag a movable rung between any two neighbouring lanes in the bright band.
It keeps working in its old position until you release. The preview shifts
to the nearest free height so rungs sharing a lane stay apart. A red preview
means the rung will stay put.

Wait for the rings at both ends to refill before moving that rung again.
Recharge starts at 4.2 seconds and gets shorter as waves arrive faster.

## Score and lives

Start with **4 lives**. Each correct delivery earns 1 point, up to 999,999.
A wrong basket costs a life. The run ends at zero lives.

A bonus **+** ball arrives about once every 12 waves and falls 1.5 times
as fast. Catch it in the right basket for a point and a life, up to 4 lives.
Missing it costs nothing.

## Difficulty

| Level | Lanes | Movable rungs | Fixed rungs | Balls per wave |
| --- | --- | --- | --- | --- |
| Easy | 3 | 3 plain | 2 | 1 |
| Normal | 4 | 4 plain | 3 | 1 |
| Hard | 4 | 4 coloured | 3 | 1, with a 33% chance of 2 |

On Hard, a pair always has two different colours. If both start in the
same lane, use a rung matching one of them to split them up.

After the 3-second countdown, balls gradually fall faster and waves come
more often. Easy has the fastest falls and Hard the slowest. Each level
keeps its own best score. Restart returns you to the ready screen.
