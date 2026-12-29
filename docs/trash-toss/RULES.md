# Trash Toss: rules

[Developer notes](README.md)

**Goal.** Toss trash into bins, past people and birds, in a living room, office, park, street
arena or construction site, or run after a garbage truck. Each map has its own thrower and ten
objects of its own.

### Throwing

- Set an angle (15–80 degrees) with the slider, the − / + buttons (hold to repeat) or the arrow
  keys, then hold the throw button or `Space`. Power runs 0–100–0 again and again, 1.3 seconds each
  way. Let go to throw. The angle can still change while charging.
- A short line shows the direction, not the landing point. Your own last throw stays as a dashed
  line, and its angle and power stay visible.
- The same angle, power, moment and conditions give the same flight.
- Drag the field, or the small overview below it, to look around. The next throw returns to the
  thrower.

### Scoring

- The whole object has to drop into the bin **from above**. Dipping into the opening and bouncing
  out does not count; a miss is worth nothing. The harder a bin is to hit, the more it pays, from 10
  up to 70.
- Hitting a person, an animal or something they carry costs **5 points**, once per throw. The trash
  flies on, and a basket after that still pays in full. A score can go below zero.
- Trash stays on the field and gets in the way; the latest 40 pieces remain until New game. A bin
  that fills up calls a cleaner, who empties it. Points already earned stay, and hitting the cleaner
  costs 5 as well.

### Wind and weather

- In calm air every object flies the same way. They differ in how much the wind moves them: light
  (feather), medium (ball) or heavy (kettlebell), shown on the object card. Three arrows show how far
  this wind will carry this object. Bigger objects also need more room at the opening.
- Low, flat throws drift less than high lobs. Rain changes only the picture, but in the park the
  walker opens an umbrella, which is in the way.
- **Rare events**, never in the first round: a hurricane blows hard toward the bins, so light objects
  need only a tap; a tornado lifts whatever enters it and flings it somewhere, sometimes into a bin.
  Indoors these are a runaway fan or A/C and a whirlwind.

### Maps

| Map | Field | Bins | Objects |
| --- | --- | --- | --- |
| Living room | Short, fits the screen | 10, 25 | Cookie box, comic, stinky sock, remote, foot-trap brick, rubber duck, pacifier, dinosaur plush, slipper, toy robot |
| Office | Medium | 10, 15, 25 | Memo, coffee cup, laptop, mouse, rejected folder, boss curse doll, keyboard, badge, stapler, overtime alarm |
| Park | Medium | 10, 15, 25 | Soda can, bottle, banana peel, apple core, giant leaf, frisbee, shuttlecock, pet bag, pigeon snack bag, garden gnome |
| Street arena | Long, several levels | Twelve, 10–70 | Losing lottery receipt, drained bubble tea, stepped-on snapback, unspooled mixtape, empty spray can, mic that lost the battle, scratched vinyl, half a skateboard, dead boombox, sole-flapping sneaker |
| Construction | Longest | 10, 15, 20, 25, 40 | Screwdriver, screw, wrench, empty lunchbox, site notice, bolt, offcut, tape roll, hard hat, red brick |
| Wait for me! | A moving truck | 10, 15, 30 | Knotted trash bag, city trash bag, striped market bag, woven bag, recycling bag, bag of leftovers, rice cooker, fan, pomelo, breakfast |

**Wait for me!** You run after a garbage truck that keeps stopping and driving off. Get the trash into
the big dark opening at its back: anywhere in it pays 10, or 15 from 70 power. A flat throw at 90 or
more smashes the truck down the road for **30**; while the truck is driving it takes nearly full
power, so go when it stops. Pickups come the other way loaded with boxes, melons (10) or fireworks
(20). Hit one to burst its load, or knock the truck into it for double. There are no passers-by, no
cleaner and no rare events here.

### Modes

- **Vs CPU** (Easy, Normal, Hard): five rounds, one throw each per round, with the same object and
  weather for both. You have 12 seconds to release, charging included, except against the Easy CPU. Too
  late scores zero. The first thrower alternates by round.
- **Two players:** the same rules on one device. Confirm Ready after handing it over; the clock waits,
  but people and birds keep moving.
- **Online duel:** pick it, open Online room, sign in with Google or as a guest, create a room and send
  the four-character code to one friend. The guest readies up and the host starts. The host chooses the
  map; changing it asks the guest to ready up again. There is no pause. Leaving, or being gone for more
  than 15 seconds, loses the match. The room stays for the next one.
- **Practice:** unlimited throws, no clock.

The higher total wins. A tie adds up to three extra rounds; still equal after round eight is a draw.
Only Vs CPU keeps a best, one per map and strength, counting the first five rounds.

The page opens on Vs CPU, Easy, on the map you chose last (the office on a first visit). Changed
settings apply from New game. Offline, `P` pauses, `R` returns to the start and `M` mutes; pausing
drops a charge without throwing.

How it is built and tuned: [Trash Toss](trash-toss/README.md).
