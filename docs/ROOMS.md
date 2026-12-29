# Online rooms

| File in `js/net/` | Role |
| --- | --- |
| `rooms.mjs` | Membership, seats, readiness, host, start, rematch, subscriptions. No Firebase, no DOM |
| `rtdb-rooms.mjs`, `rtdb-values.mjs`, `rtdb-clock.mjs` | Realtime Database transport, value encoding, clock for cleanup |
| `room-lobby.mjs` (and `css/room-lobby.css`) | Shared lobby view, used by Rune Stones and Trash Toss |
| `net.js` | Sign-in; exposes `ArcadeNet.rooms` |

`await ArcadeNet.rooms.ready()` before `create`, `presence`, `lobby` or `clock`. It loads the
database SDK and these modules once and can be retried; `rooms.ok` is null, then true or false.
Load it when the player goes online, never on the homepage.

A game's own match protocol is with the game: [Darts](darts/README.md#room-and-match-protocol),
[Impressions](impressions/README.md#room-and-match-protocol),
[Trash Toss](trash-toss/README.md#rooms). The table below covers [Beam](beam/RULES.md) and [Rune Stones](rune-stones/RULES.md).

| | Beam (`beam_rooms`) | Rune Stones (`duel_rooms`) |
| --- | --- | --- |
| Players | 2–8, people and CPUs together | Exactly 2 |
| Seats | `order`, with stable colours | `slots`, host and guest |
| Spectators | Yes, without a seat | No |
| Someone leaves | The match goes on | They forfeit; the room waits for a replacement |
| Missing after | 8 s without a beat | 15 s without a beat |
| Lobby | Its own, `js/games/beam-lobby.js` | The shared one |

In both, guests ready up, the host starts, a rematch uses the same room, and closing the results
leaves the room.

## Creating a service

```js
const matchmaking = net.rooms.create({
    collection: 'beam_rooms',      // must be allowed in database.rules.json
    identity: 'tab',               // 'account' (default) or 'tab'
    layout: 'order',               // 'order' (default) or 'slots'
    minPlayers: 2,
    maxPlayers: 4,
    startMode: 'host',             // 'host' (default) or 'all-ready'
    allowSpectators: true,
    startPatch(data, playerIds) {
        const hp = Object.fromEntries(playerIds.map(uid => [uid, 3]));
        return { status: 'playing', game: { status: 'playing', round: 1, hp } };
    },
});
```

| Option | Meaning |
| --- | --- |
| `waitingStatus`, `occupiedStatus` | Default `lobby` for both. Joining needs the waiting status and no running match |
| `onCreate(input)` | Initial game data; `input` comes from `create(input)` |
| `onJoin(data, player, ids)`, `onLeave(data, player, ids, reason)` | Extra patch when someone comes or goes. That player's readiness is cleared anyway |
| `onReset(data)` | Extra patch for a rematch, on top of clearing `game`, `round` and readiness |
| `isPlaying(data)` | Default `game.status === 'playing'` |
| `isAvailable(uid, data)` | Who counts as present, for starting and for choosing the host |
| `canStart(data, ids, uid)` | Extra condition, checked in the UI and again in the start transaction |
| `presenceField` | Where the beat counters live (`presence`, or `game.beat` for Beam) |

Hooks return plain patches (dotted fields allowed) and must have no side effects: the database may
run a transaction again.

## Service API

| Method | Behaviour |
| --- | --- |
| `create(input)`, `join(code)` | Return the room code. Joining a room you are in is harmless |
| `resume(code, buildPatch)` | Return to a seat you still hold, with a game patch; never joins |
| `leave(code)`, `kick(code, uid)` | Free a seat, move the host on, delete an empty room. `kick` is for the host |
| `setReady(code, ready)` | Ignored during play |
| `start(code)`, `reset(code)` | Host only; `false` when not allowed |
| `canStart(data)`, `primaryAction(data, { finished }?)` | What the main button should be: join, start, ready, wait-ready, rematch, wait-rematch, none |
| `playerIds(data, availableOnly)`, `host(data)`, `currentPlayer()`, `isConnected()` | Reading a room |
| `updateMatch(code, expected, buildPatch)` | Change a match only if ID, round and status are still the expected ones |
| `settleRound(code, expected, buildPatch)` | The same, once per round |
| `heartbeat(code, intervalMs = 3000)` | A beat, unless this player wrote something recently |
| `releaseDisconnected(code, candidates)` | Free a missing player's seat if their counter has not moved |
| `get`, `watch`, `update`, `remove` | Plain access within the collection |
| `cleanup(maxAgeMs)` | Delete rooms idle for 5 minutes |

Errors carry a code (`room/full`, `room/started`, `room/not-found`, `room/auth`,
`room/spectator`); the game translates them.

### Presence

`net.rooms.presence({ timeoutMs })` watches the counters: call `observe(data)` on every snapshot
and use `isAvailable(uid)` in the service. It times changes on the observer's own clock, so
players' clocks need not agree. `disconnected(data)` gives the missing players for
`releaseDisconnected`.

### Match and round guards

Every start gives a new `game.matchId` and sets `game.settledRound` to zero.

```js
await matchmaking.settleRound(code, { matchId: observed.matchId, round: observed.round }, data => {
    const game = data.game; // the current inputs, not the caller's old snapshot
    if (!bothAttacksSubmitted(game)) return null;   // nothing is settled yet
    return { 'game.hp': computeHp(game), 'game.round': game.round + 1, 'game.atk': {} };
});
```

Only the first valid call commits; a retry, another player or an older match gets `false`. Send
moves through `updateMatch`, so that a late one cannot land in the next round.

### Subscriptions

```js
const session = matchmaking.session({
    onChange(data, activeRoom) { room = activeRoom; renderLobby(); onRoomGame(data); },
    onError: showLobbyError,
});
session.attach(code);                     // replaces the previous one
session.attach(code, { spectate: true });
await session.leave();                    // and free the seat
session.detach();                         // keep the seat
```

Keep it for a rematch, detach for solo play. Snapshots queued before a detach are dropped.

## Shared lobby view

```js
const view = net.rooms.lobby({ onClose: closeLobby, onError: showLobbyError });
view.render({
    title, closeLabel, status,
    auth: { text: accountLabel, actions: [signOutAction] },   // these actions need an id
    room: {                                                   // or `entry` before joining
        code, players, notes: [],
        copy: { label: t('copy'), onClick: () => copyCode(code) },
        primary: { label: t('ready'), primary: true, onClick: doReady },   // or { text: waiting }
        leave: { label: t('leaveRoom'), onClick: doLeave },
    },
});
```

- A player has `uid`, `name`, optional `color` and `muted`, and `badges: [{ label, tone }]` with tone
  `host`, `ready` or `rank`. `entry` has `codeLabel`, `create`, `join` and optional `spectate`.
- It keeps what was typed, the focus and the selection across redraws, and shows text as text.
- `view.element` and `view.refs` are the DOM. The view never joins, leaves or starts by itself.

## Behind the API

- **Codes.** Players see `ABCD`; the database key is `R-ABCD`. Old prefixed codes are accepted.
- **Values.** Null, empty objects and arrays are stored with `__room_*` markers, because the
  database drops them. Callers get ordinary JSON.
- **Writes.** One client's writes to a room are queued, so an update cannot cancel its own
  transaction. An unchanged payload writes nothing. A write also carries that player's beat; a
  rejected one, or another player's, does not count as a sign of life.
- **Disconnect.** The server sets a lost player's counter to −1. Impressions opts out
  (`nativeDisconnect`), because a refresh could overwrite its own new connection.
- **No database.** If rooms cannot load, solo play and accounts still work. There is no fallback to
  Firestore.

### Cleanup time and entry points

There is no server job: clients delete rooms idle for five minutes, by `lastActionAt`, at most 20
per pass and one pass a minute. Never await it or let it block entry. It runs only with a clock
calibrated against the server (`rtdb-clock.mjs`), so a device with the wrong time cannot delete live
rooms, and each deletion checks again that nothing has happened in the room since.

## Security boundary

Rooms run on trust. Any signed-in user, anonymous ones included, can list rooms and change or
delete someone else's; the rules check only the shape of the data, and the guards above protect
honest clients from each other. Firestore profiles and feedback are not reachable this way. The
project owner accepted this for playing with friends. Decide again before adding a public
leaderboard or rewards, and do not describe rooms as protected.

If that day comes:

- Checking `hostUid` in the rules is not enough, since anyone can write that field. Who may write a
  room has to live outside the room (for example `/roomAccess/<game>/<code>`), tied to the account,
  with a request to join that a seated player admits.
- A rule on a child cannot take back what its parent allows.
- Rooms made before would have to finish first; an unprotected fallback would undo it.

The full proposal is in git: `git show 9a5a198:docs/ROOMS.md`, "Proposed room access protection".

## Deployment

**Publishing the site does not publish the rules.** Paste the whole
[`database.rules.json`](../database.rules.json) into Firebase Console, **Realtime Database > Rules**
(project `games-7e19b`), before the site that needs it. Firestore's rules are a different page.
A new game adds its collection to both lists in the `rooms` part of that file.

- Compare with what is published first; git does not know what was pasted by hand. Leave unchanged
  rules alone and never drop another game's collection.
- Localhost works against the real database, so rules can be tried before the site is pushed. Use
  your own room and never test deletion on players' rooms.
- Say separately what was deployed (rules, site) and what was tested (real Firebase or a fake).
- The address is `FIREBASE_ROOMS.databaseURL` in [`js/firebase-config.js`](../js/firebase-config.js),
  without a path.

### By hand, after changing rules or shared room code

In two tabs: create a room in Beam and join it with the code (the same account takes two seats);
ready, start, finish, rematch; leave and come back; close one tab and see the other take over. Then
the same in Rune Stones, Darts, Impressions and Trash Toss. The local checks use a fake database and
cannot prove that the published rules allow all this.
