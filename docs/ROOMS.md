# Shared room matchmaking

`js/net/rooms.mjs` owns room membership, seats, readiness, host selection,
transactional starts, rematches and subscription lifetime. It has no Firebase or
DOM dependency. `js/net/rtdb-rooms.mjs` provides the Realtime Database transport;
[Deployment and Firebase configuration](#deployment-and-firebase-configuration)
covers Console setup and Firestore room retirement.
`js/net/room-lobby.mjs` and `css/room-lobby.css` provide the shared lobby view.
`js/net/net.js` handles authentication and exposes `ArcadeNet.rooms.create(options)`,
`rooms.presence(options)` and `rooms.lobby(options)`. First call and await
`ArcadeNet.rooms.ready()` before using any of these methods. It shares one lazy
load of the RTDB SDK and local room modules; `rooms.ok` is null until loaded, true
on success, and false on failure. A rejected load can be retried. Account/Auth
readiness is independent of rooms. Beam and Rune Stones initialize rooms on their
game pages; Darts, Impressions and Trash Toss wait until online entry (Impressions also
initializes for a stored recovery location). The launcher never loads them.
`rooms.clock()` also requires this readiness. Auth restoration is published through
`ArcadeAuth` before Firestore; guest sign-in waits for restoration instead of
replacing a restoring Google session with an anonymous account.

Rune Stones supplies translated text, player badges, results and actions
to the shared lobby view. Beam and Darts each use their own unified lobby view on
the same room service — Darts so one device can control several participants, Beam
(`js/games/beam-lobby.js`) for its Solo/Online tabs and custom CPUs. Impressions also uses
its own lobby with the same service; its simultaneous submission protocol is
described in [its room and match protocol](impressions/README.md#room-and-match-protocol). Match simulation,
heartbeat cadence and timeouts remain game-specific. Configuration and
synchronous lifecycle hooks replace separate copies of room CRUD and readiness
checks.

## Existing game policies

| Policy | Beam | Rune Stones | Darts |
| --- | --- | --- | --- |
| Collection | `beam_rooms` | `duel_rooms` | `darts_rooms` |
| Identity | One player per page instance; same account can occupy multiple seats | One player per page instance; same account can occupy both seats | One connection per page instance; each connection controls one or more participant slots |
| Capacity | 2–8 (humans and CPUs combined) | Exactly 2 | 1–4 participants across 1–4 devices |
| Seat layout | Join `order`, stable player colour indices | `slots`, host and guest | Connection `slots` plus separate `participants` and `seatOrder`; four participant slots total |
| Start | Host presses Start; guests must be ready | Host presses Start; guest must be ready | Host starts after all guest controllers confirm the current configuration; mode validates participant count |
| Spectators | Watch without joining or consuming a seat | Disabled | Disabled |
| Departure | Clear only the departing player's ready flag; match continues | Record a forfeit during play, clear both ready flags, preserve the room and wait for replacement | Withdraw all slots owned by the departing controller; competitive play continues with 2+ remaining participants, Practice with 1+ |
| Rematch | Host resets the same room; guests ready again, then host starts | Same flow | Return to the same lobby, retain slots/names/configuration and finished results, then configure and start a new match |
| Closing results | Leave the room and return to solo ready screen | Same flow | Keep room membership; leaving is an explicit action |
| Host availability | Game supplies heartbeat-based `isAvailable` | Per-player presence counters; release missing peers after 15 seconds | Same per-connection presence and host migration; temporary loss retains every owned participant slot |

[Darts](darts/README.md#room-and-match-protocol) uses the same service with guarded turn/revision
updates, physical throw events, optional turn timers, configurable rules and
first-to-one/two/three leg wins.

The logical collection names and room layouts are retained, including
Rune Stones' distinction between an occupied room (`status: 'playing'`) and a
running match (`game.status: 'playing'`). Players see and share four-character
codes such as `ABCD`. The adapter keeps the existing `R-ABCD` RTDB key and stored
metadata, so active rooms and published rules need no migration. Firestore rooms
remain retired; four-character input always addresses RTDB.

Each game's own protocol is with the game: [Darts](darts/README.md#room-and-match-protocol),
[Impressions](impressions/README.md#room-and-match-protocol),
[Trash Toss](trash-toss/README.md#rooms).

## Creating a service

```js
const matchmaking = net.rooms.create({
    collection: 'beam_rooms',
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

Choose a room group permitted by `database.rules.json`. Adding a game requires
authorizing its group in the RTDB rules, but no changes to the networking
implementation. Capacity belongs to the configured service; a different mode
can configure a different service.

Additional configuration:

- `waitingStatus` defaults to `lobby`; `occupiedStatus` defaults to the same value.
  Joining requires the waiting status and a match that is not running.
- `onCreate(input)` supplies initial game data. `create(input)` forwards game
  options such as Rune Stones' seed. Core membership fields are set by the service.
- `onJoin(data, player, playerIds)` and `onLeave(data, player, remainingIds)` return
  extra patches, such as resetting the game on a duel departure. Readiness for the
  arriving/departing player is cleared by default; other readiness is preserved.
- `isAvailable(uid, data)` filters eligible players and host candidates, without
  prescribing a heartbeat mechanism or timeout.
- `presenceField` optionally names the room counter map (`presence` for Rune
  Stones, `game.beat` for Beam). Successful member writes include a counter in the
  same commit. Call `heartbeat(code, intervalMs)` on the watchdog; it sends a
  separate pulse only when this player's own committed activity is not recent.
- `isPlaying(data)` defaults to checking `game.status === 'playing'`; games with a
  different match schema can supply their own predicate and `startPatch`.
- `canStart(data, availablePlayerIds, uid)` optionally adds game-specific start
  requirements after the shared host, readiness and minimum-count checks. It runs
  in both local eligibility checks and the Start transaction and defaults to true.
- `onReset(data)` customizes the host's rematch reset. The default reset clears
  `game`, `round` and readiness and restores the waiting status.

Hooks return plain patches and must not perform writes, DOM changes or other side
effects: RTDB can retry a transaction. Dotted fields are supported in patches.
Membership hooks run inside the same transaction as the membership change.

`net.rooms.presence({ timeoutMs })` creates a reusable presence observer. Call
`observe(data)` on room snapshots, write an increasing per-page counter to
`presence.<playerUid>`, and use `isAvailable(uid)` in the service configuration.
It tracks changes on the observer's own clock, including a grace period for
players who have never sent a beat; client wall clocks need not agree.
`disconnected(data)` returns the missing players and their observed counters.
`releaseDisconnected(code, candidates)` rechecks membership, availability and the
counter in a transaction before releasing one seat. A newer heartbeat cancels
the eviction. Normal departure hooks also handle these releases.

Rune Stones sends a beat every 3 seconds and checks presence every second, in
the lobby and during play. A surviving player can release a disconnected host,
inherit the room and accept a replacement. Ready flags are cleared on departure.
Its lobby retains room code/copy controls after pairing, lists player roles,
connection and ready states, and preserves input value, focus and selection on
redraw. A released tab can rejoin but cannot control or enter a replacement match.
Meaningful gameplay and membership writes can replace a separate pulse within
that interval; silent players still send their regular heartbeats.

## Service API

| Method | Behavior |
| --- | --- |
| `currentPlayer()` | Account information with the room UID, or `null` when signed out |
| `isConnected()` | The store's observed connection status; true for stores without a connection observer |
| `create(input)`, `join(code)` | Return the normalized room code; same-player reconnect is idempotent |
| `resume(code, buildPatch)` | Recover existing membership transactionally, pulse presence and apply a pure game-specific recovery patch; missing rooms/members reject without running Join |
| `leave(code)` | Remove this player, migrate the host, delete an empty room; observers do not mutate membership |
| `kick(code, targetUid)` | Host-only removal of another member (frees a seat held by a departed/disconnected player); migrates the host and deletes an empty room via the same departure path |
| `setReady(code, ready = true)` | Member-only, transactional readiness; ignored during play |
| `playerIds(data, availableOnly = false)`, `host(data)` | Seat order and host selection |
| `canStart(data)` | Local UI eligibility, including host, readiness, minimum player count and optional game policy |
| `primaryAction(data, { finished }?)` | Shared action policy: join, start, ready, wait-ready, rematch, wait-rematch, or no action |
| `start(code)` | Recheck eligibility in a transaction and apply the game's start patch once |
| `reset(code)` | Host-only rematch reset; ignored during play |
| `releaseDisconnected(code, candidates)` | Release a missing peer only if its observed counter is still unchanged |
| `heartbeat(code, intervalMs = 3000)` | Publish liveness only when this player's last committed operation is not recent |
| `updateMatch(code, expected, buildPatch)` | Transactional gameplay update guarded by match ID, round, status and optional additional game fields |
| `settleRound(code, expected, buildPatch)` | Guarded, member-only, once-per-round settlement from the current document |
| `get(code)`, `watch(code, cb)`, `update(code, patch)`, `remove(code)` | Collection-scoped document transport for gameplay |
| `cleanup(maxAgeMs)` | Remove inactive rooms in this collection; default 5 minutes |

`start` and `reset` return `false` when ineligible. Other errors include a stable
`room/*` code and readable message, such as `room/full`, `room/started`,
`room/not-found`, `room/auth` and `room/spectator`. Game UI translates errors.

Creation, membership changes, readiness and starts all use transactions. Capacity
checks and ready checks use the authoritative snapshot, preventing concurrent
joins from overfilling a room or repeated starts from replacing an active match.
Gameplay `update` remains available for the game's own synchronization protocol.
These client checks use the RTDB access rules; they are not server
authority or cheat prevention.

Rune Stones renders its primary action from `primaryAction`, then supplies its
own translated text and handlers to the shared lobby. (Beam uses its own lobby
view like Darts.) A host sees a disabled Start
until the guest is ready, a ready guest waits for the host, and results offer
Rematch only to the host while guests see a waiting message. Rematch clears all
readiness inside the same room; it does not create a room or start automatically.
`finished` defaults to `game.status === 'over'`; custom schemas may override it.
The generic core still supports `startMode: 'all-ready'` for future games.

## Match and round guards

Every successful start assigns a new random `game.matchId` and initializes
`game.settledRound` to zero. Match IDs distinguish two games in the same room even
when both are at round one. They also protect against room-code reuse.

```js
await matchmaking.settleRound(code, { matchId: observed.matchId, round: observed.round }, data => {
    const game = data.game; // authoritative inputs/HP, not the caller's old snapshot
    if (!bothAttacksSubmitted(game)) return null;
    return { 'game.hp': computeHp(game), 'game.round': game.round + 1, 'game.atk': {} };
});
```

Only the first valid transaction commits and records `game.settledRound`. A
retry, another coordinator, or a previous match's delayed request returns `false`.
Returning `null` when inputs are incomplete does not consume the settlement.
`updateMatch` requires explicit `matchId`, `round` and `status` guards, and accepts
additional exact game fields. Gameplay submissions use it too, so an old attack
or answer cannot enter the next round. Legacy games without a match ID can use
an explicitly captured `undefined` until their next start assigns an ID.

Rune Stones settles damage and advances the round in one transaction. Beam
settles HP/results once, stores `game.pending` for a decided match, and lets the
reveal animation finish. Its next-round and game-over writes also check the match,
round and settled marker. A replacement host reads the pending outcome from the
document. Its solo mode continues to use local room updates.

## Owning a subscription

```js
const session = matchmaking.session({
    onChange(data, activeRoom) {
        room = activeRoom;          // { code, data, unsub, spectate, starting }
        renderLobby();
        onRoomGame(data);
    },
    onError: showLobbyError,
});
session.attach(code);               // replaces the previous subscription
session.attach(code, { spectate: true }); // only when allowSpectators is enabled
await session.leave();              // detach and release this seat
session.detach();                   // unsubscribe only; do not release the seat
```

Callbacks queued before unsubscribe are ignored, even after attaching another
room with the same code. Each session has at most one subscription. For
`all-ready` rooms, only the host's non-spectating session calls `start`, and the
transaction makes repeated snapshot notifications safe. Errors reach `onError`.

Keep the subscription for a rematch; detach when switching to solo. Page-exit
writes remain best-effort, with heartbeat/forfeit/cleanup rules handling abandoned
clients. Both games release their own seat on page exit, preserve rooms with
remaining players and delete empty rooms. Rune Stones uses the same departure
policy in the lobby and during play, whether the host or guest closes a page.

## Shared lobby layout

The Rune Stones page loads `css/room-lobby.css`. Create one view after the network
layer is ready and keep its element/reference handles for showing, hiding and errors:

```js
const view = net.rooms.lobby({ onClose: closeLobby, onError: showLobbyError });
lobbyEl = view.element;
lobbyRefs = view.refs;
view.render({
    title: t('online'), closeLabel: t('close'), status: statusText,
    auth: { text: accountLabel, actions: [signOutAction] },
    room: {
        code, players, notes: [],
        copy: { label: t('copy'), onClick: () => copyCode(code) },
        primary: { label: t('ready'), primary: true, onClick: doReady },
        leave: { label: t('leaveRoom'), onClick: doLeave },
    },
});
```

An action has `label`, `onClick`, optional `primary` and `disabled`; rejected
action promises and synchronous errors reach `onError`. Auth actions also have an
`id`. A waiting primary action is `{ text: waitingMessage }`. Each player supplies
`uid`, `name`, optional `color`/`muted` and `badges: [{ label, tone }]`; supported
badge tones include `host`, `ready` and `rank`. Text is rendered as text, not HTML.

Before joining, supply `entry` instead of `room`: `codeLabel`, `create`, `join`
and optional `spectate` actions. Join/spectate callbacks receive the entered code.
The shared view preserves the input value, focus and selection across redraws;
Enter activates Join outside an IME composition.

The modal is attached to the document body and uses the same viewport-based
width, spacing and responsive styling in both games, independent of board size:

1. Title and account controls.
2. Entry: Create, code input, then Join and optional Spectate.
3. In-room: room code, player list and optional notes.
4. Copy and the primary action together (Start, Ready, Rematch or waiting text).
5. Leave on a separate full-width row, followed by status and Close.

The game decides which actions to expose. Rune Stones supplies online/ready badges
through this shared structure and CSS. (Beam renders its own spectator notes and
rank badges in `js/games/beam-lobby.js`.) The view never joins/leaves a room or
decides when a game starts.

## Traffic and storage

Rooms, gameplay and presence use RTDB. Authentication, account records/scores,
admin settings, feedback and best-effort Impressions analytics use the existing
Auth/Firestore APIs independently of room transactions. There is
no room backend selector, legacy routing or cross-database fallback. Invalid
RTDB configuration disables rooms while account sync and solo play remain usable.

The room service preserves immediate gameplay updates, the 3-second liveness
interval, Beam's 8-second timeout and Rune Stones' 15-second timeout:

- Successful member operations include their presence counter in the same write.
  Only that player's committed activity postpones its standalone heartbeat.
  Rejected/stale actions and another player's activity do not prove liveness.
  Send times drive scheduling, so delayed acknowledgements cannot extend the
  deadline; failures back off one interval without refreshing presence.
- Identical payloads produce no write or listener update. Transactions still read
  authoritative data and retain their concurrency guards.
- Rune Stones combines phase updates, and Beam skips impossible local work.
- Each adapter shares an in-flight cleanup query and a 60-second cooldown across
  repeated calls. A pass considers at most 20 old rooms, rechecks inactivity in
  per-room transactions, and deletes only rooms that are still inactive. Cleanup
  is not a presence mechanism and can take several passes to drain a backlog.

### Cleanup time and entry points

`rtdb-rooms.mjs.cleanup()` retains a five-minute default based on `lastActionAt`;
heartbeats and other committed room writes refresh that field with
`serverTimestamp()`. `expireAt` is not an automatic TTL. Each pass only queries
its own game collection. The 60-second cooldown uses monotonic time, independently
of the game clock and the client calendar clock.

`createRealtimeCleanupClock()` in `rtdb-clock.mjs` is separate from game timing.
`net.js` creates one at RTDB initialization and shares it with room stores. It
requires both a finite `.info/serverTimeOffset` calibration and a connected
handshake observed after a disconnected state (a late cached `connected=true`
alone is insufficient), anchors server time to monotonic elapsed time, and uses a one-second
conservative uncertainty margin. The default expiry setting remains five minutes;
rooms near the boundary may wait for a later pass. Missing calibration can wait
up to 1.5s in the **background cleanup task**, then returns zero without querying.
Disconnects, information-listener errors, invalid samples and detected wall-clock
jumps invalidate the clock. Cached duplicate info cannot revalidate a wall jump;
a fresh offset/connected calibration is required. Cleanup never reconnects the
SDK or changes game clocks to obtain calibration.

Each deletion transaction/retry must still have the pass's valid calibration,
an unchanged finite nonnegative `lastActionAt` from the query, and an activity
time older than the conservative cutoff. A new heartbeat, changed calibration or
lost connection cancels that deletion. Query/transaction failures resolve to zero
or the count of successful deletions; they do not feed errors into gameplay.
This protects ordinary clock/race failures, not malicious authenticated clients
that bypass the honor-system room API.

Impressions attempts one background cleanup per authenticated page entry after its
optional original-room recovery has committed. Darts attempts it after online
Auth initialization; expanding **Invite / join** starts that initialization,
while its ordinary offline lobby remains local. Repeated initialization for the
same UID does not start another entry sweep. Create/join never await cleanup.
Impressions's 60s and Darts' 30s host-maintenance calls remain; adapter throttling still
limits queries to one per 60s. Beam/Rune Stones keep their existing lobby-entry
and periodic cleanup calls. Failed/pending cleanup cannot block room recovery,
admission or gameplay. If calibration is unavailable on entry, later normal
maintenance can retry; without any eligible online client there is no server job.

The deterministic traffic fixture compares fixed and piggybacked heartbeats:
30 gameplay actions per minute produce 50 versus 30 writes and 100 versus 60
update deliveries to two listeners. Idle clients retain their heartbeat cadence.
These are fixture operation counts, not measurements of Firebase billing or
network bytes. RTDB costs depend on connections, downloads and stored data; see
[Firebase pricing](https://firebase.google.com/pricing).

The RTDB adapter encodes null, empty containers and arrays explicitly, since
native null deletes a field and empty containers disappear. Reserved
`__room_*` markers are internal; callers receive ordinary JSON. Cleanup metadata
remains numeric/indexable at the room root. Cold-cache transactions confirm
server state before evaluating a missing-room decision, disable optimistic game
notifications and retry against fresh data. This client's updates are serialized
with its room transactions to avoid cancelling its own pending transaction.

By default, native `onDisconnect` marks this player's presence counter as `-1` and is
rearmed after reconnect. Existing observers retain the deadline from the last
positive beat. Periodic pulses preserve the existing 8/15-second timeouts even
when server disconnect detection takes longer. Native member-presence registration
starts after room use; the independent cleanup clock observes RTDB info at online
initialization. Solo startup does not scan rooms.
Impressions alone opts out of that shared disconnect-marker write to avoid stale
connection overwrites during refresh; it retains heartbeat/grace cleanup. Its
explicit tab-session override does not change Darts or other games' identities.

The shared service normalizes `ABCD` and `R-ABCD` to the same public code. The
adapter validates the four-character suffix before SDK access and deterministically
maps it to `R-ABCD` for storage. No second lookup, dual writes or alias records are
needed. Transactions decode room metadata for callers and restore its stored code
before writing, preserving the existing rule that metadata matches the RTDB key.

The input accepts four characters and copy/display omit the prefix. Typing or
pasting an old prefixed code is normalized before input truncation. Malformed
codes cannot initiate room reads, subscriptions or writes. Old clients can still
use prefixed room codes; reload them to get the four-character input experience.

## Verification

Local core, game and browser checks live in [DEBUG.md](DEBUG.md#room-checks).
The two-tab procedure below verifies the deployed rules; local fakes cannot do so.

## Deployment and Firebase configuration

### Release gates

Before publishing, preserve and review the complete working tree, including
untracked game modules, fixtures and static assets. Fetch and compare the release
branch before integrating shared Auth/room changes. Retain parallel changes such
as lazy SDK initialization, departure hooks and permissions for other games;
adding Impressions must not remove another game's room collection. Test the integrated
candidate, not just each branch separately.

Compare the **published** Firestore Rules, RTDB Rules and index configuration
with the reviewed candidate using authorized Console/CLI access. A Git diff only
compares repository versions; it cannot establish whether rules were published
manually. If access is unavailable, report deployment state as unverified rather
than requesting an unnecessary redeployment. Retain existing profile, feedback,
announcement and room permissions/indexes. Wait for required index changes to
finish before enabling dependent queries.

After approval, publish only required Rules/index changes, then commit/push the
reviewed website through the repository's configured GitHub Pages source. Check
the Pages build and actual served assets; a successful push alone is insufficient.
Verify Impressions, Darts, Beam and Rune Stones, plus any other changed game, with
fresh browser sessions. Include profiles, feedback and announcements when their
shared Auth/Firestore boundary changed. Follow
[Impressions analytics operations](impressions/ANALYTICS.md#tests-and-deployment) for the
separate upload/export check. Rules deployment, website publication and live
verification remain separately approved/reported actions.

This repository's Pages source is **Deploy from a branch: `main`, `/` (root)**.
GitHub runs the generated `pages-build-deployment` workflow; there is no local
website build step. Pushing `main` can publish automatically. A local commit does
not publish. Approve the complete release commit before pushing, then verify the
successful Pages run and actual served files for that commit.

For a machine without Firebase CLI credentials, run `npx firebase-tools login`
with an existing project-authorized Google account, then
`npx firebase-tools projects:list` to confirm access to `games-7e19b`. This login is
separate from game/browser Auth and does not deploy anything. Use Console or
authorized read-only APIs to compare active RTDB/Firestore Rules and indexes;
do not infer a missing deployment from Git history. ADC/IAM used by analytics
export is a separate credential, described in [analytics operations](impressions/ANALYTICS.md).

### RTDB security boundary

The current collection-level authenticated reads and room-level authenticated
writes are an honor-system policy. Anonymous Firebase users are authenticated:
they can enumerate allowed game collections and edit/delete another room, not
just their own seat. Metadata validation is not an ownership check, and `.validate`
does not run on deletes. Client transaction guards and the conservative cleanup
clock protect normal clients from races/skew; they cannot stop a malicious client
from issuing a direct write. These permissions do not grant access to Firestore
profiles or private feedback.

A small hardening option is to reject `lastActionAt > now + 5000` in the room
validation, using RTDB's server `now`. An emulator-only candidate has verified
ordinary server-timestamp writes, expiry queries and legacy presence-marker
writes alongside this bound. This option is **not applied to the checked-in
rules** and does not prevent enumeration, other-room mutation or deletion.
Compatibility/security review and approval are still required before adopting it.

Changing only the delete predicate to trust a mutable `hostUid` is insufficient
while arbitrary writes can replace that field or membership. Reliable access
isolation needs protected Auth-to-controller ownership and field-specific write
permissions compatible with shared settlement, host migration and frozen rooms.
That can be evaluated without a paid backend, but is a separate permission change;
do not claim the existing rules provide it. Public release must explicitly resolve
or accept this room-tampering risk. Test adversarial cases only in a demo emulator,
never by scanning/deleting real player rooms.

The initial Impressions release for friend playtesting retains this honor-system
policy with the project owner's explicit acceptance of its cheating and
cross-room mutation/deletion risks. The proposed access layer below is deferred;
do not describe the current rooms as isolated or server-authoritative.

### Proposed room access protection (not implemented)

The smallest viable direction is a **shared room admission/access layer**, not
server-authoritative scoring. Keep the existing room transaction path and game
reducers, but authorize writes using protected Firebase Auth ownership rather
than trusting `hostUid`, a controller-ID prefix or caller-supplied new membership.

- Put authorization records outside the writable room snapshot, for example
  `/roomAccess/<game>/<code>/<instanceId>`. A whole-room transaction must never
  grant permission to edit this sibling ACL. Bind a fresh room incarnation to its
  creator and verified human Auth/controller ownership; code reuse must not inherit
  old grants. Require the incarnation on existing-room writes and protect it from
  deletion/replacement. CPUs use their human owner's authorization.
- Existing verified members retain whole-room transactions for simultaneous
  answers, deadlines, settlement and host migration. A nonmember can only submit
  a constrained join request. An authorized seated client admits it through the
  existing lobby policy before the join transaction. Never allow an arbitrary
  caller to grant itself membership merely by knowing a code. Automatic admission
  can preserve the current public-room interaction; a legitimately admitted player
  is then trusted inside that room, including one who joined with bad intent.
- Keep ACL grants/revocations separate from ordinary game writes. Explicit Leave,
  stale-seat eviction and same-account multi-tab cases need per-controller grant
  tracking so one departure neither retains unintended access nor ejects another
  active tab. Room deletion/recreation, failed admission, concurrent joins and
  orphaned ACL/request cleanup need bounded, retry-safe lifecycle handling.
- Active whole-room deletion should require verified last-controller departure,
  not just a mutable host field. Unrelated clients may delete only a server-proven
  stale room after five minutes. Enforce server activity timestamps (while allowing
  unchanged timestamps for native presence-only disconnect writes); otherwise a
  forged old timestamp bypasses that expiry exception. Recheck expiry in Rules
  against current committed data as well as in the cleanup transaction.

This is a proposal, not audited rule code or a claim of current protection.
It changes the shared service/adapter, admission handshake, Rules and tests;
it does not require five independent game rewrites or a paid backend. Additional
ACL/request/grant traffic is concentrated at create/join/leave, not each answer or
physics tick. Exact traffic and implementation effort require a small emulator
prototype. Existing RTDB storage/download/connection quotas still apply.
Rules authenticate accounts, not browser locks: same-UID tabs share that security
principal. Per-controller bookkeeping preserves their lifecycle without claiming
cryptographic isolation between tabs signed into the same account. See
[Firebase pricing](https://firebase.google.com/pricing) for the existing quotas.

Rollout cannot silently secure legacy rooms that lack verified ownership. New
protected rooms need an explicit transport access version; frozen gameplay
protocols/scoring can remain unchanged. Choose either a coordinated refresh after
legacy rooms finish, or a time-limited legacy policy with its old risk clearly
accepted. Do not permanently permit an unprotected fallback, or let a client
downgrade a protected room. Old loaded clients will not automatically understand
the admission handshake. Deployment/migration remains a separate approval.

Before implementation approval, prototype the authorization boundary in the RTDB
Emulator. Required cases include outsider overwrite/delete and self-grant denial,
admission races, replayed grants after code reuse, revocation, same-account tabs,
Impressions refresh/owned CPUs, Darts multi-seat ownership, Beam spectators, Rune
forfeit, Trash Toss departure reasons, host migration, native disconnect and
heartbeat-versus-expiry deletion. Privacy/read-enumeration restrictions are a
separate decision; closing write access alone does not hide targets from readers.

Firebase's [cascading write permissions](https://firebase.google.com/docs/database/security/core-syntax#read_and_write_rules_cascade)
explain why a restrictive child `.write` cannot override a broad parent grant.
Use the [Rules API](https://firebase.google.com/docs/reference/security/database)
for concrete conditions; Rules `val()` on an object is not deep-object equality.

### Development-stage deployment policy

Firebase RTDB Rules may be deployed during development/testing when required.
The development stage is not itself a reason to defer deployment. Before a
rule deployment, validate security and backward compatibility with existing
games/room protocols and run the relevant local rules, shared-room, Darts and
Impressions regression tests. Report a breaking migration or security-sensitive
change before proceeding. Do not redeploy unchanged rules.

After a rule change, supplement local fixtures/emulator checks with real Firebase
Darts and Impressions room verification. Use isolated test clients/rooms, test only
those rooms and clean them up afterward. Do not use fixture SDKs or simulated
clocks for the live smoke test. Check create/join, readiness, shared deadlines,
independent accepted answers, scoring/HP, one settlement, rematch and leaving.

Reports must distinguish three separate actions: **Firebase Rules deployment**,
**website deployment**, and **verification against real Firebase**. Publishing
the website does not publish rules; successful local fixtures do not establish
that the deployed website/rules work together. State the tested website URL and
version, whether rules were changed/deployed, and whether tests used real
Firebase, local fixtures or physical devices.

The current website can run on **localhost against real Firebase** without a
push or website deployment. Verify that the local page and current modules load;
Impressions's [live test modes](impressions/TESTING.md#real-firebase-and-rules) use isolated
clients/rooms, real SDK/Auth/RTDB and normal deadlines, then remove their temporary
room and guest accounts. The explicit `--live` flag is required. The harness
disables unrelated stale-room cleanup and automatic production analytics.

Once published, also verify the actual deployed page. A missing public page
means that website verification is pending; it does not block localhost-to-real-
Firebase verification or imply that rules need republishing. Report the origin
(`localhost` versus a deployed URL) separately from the backend
(real Firebase versus a fixture).

### Configure RTDB in a new environment

Use the same Firebase project as the existing Auth/Firestore configuration.
Check **Realtime Database > Data** for the existing database URL; create a new
database in Locked mode only if no database exists. Publish the complete contents
of [`database.rules.json`](../database.rules.json) in **Realtime Database > Rules**.
This is separate from **Firestore Database > Rules**.

The supplied rules allow authenticated users, including existing anonymous guest
accounts, to use `/rooms/beam_rooms`, `/rooms/duel_rooms`, `/rooms/darts_rooms`,
`/rooms/trash_toss_rooms` and `/rooms/memory_rooms`. Publish
the current RTDB rules before using online rooms; see [Release gates](#release-gates).
They validate basic
room metadata and index `lastActionAt` for cleanup. The project's existing
honor-system room policy remains; these are not server-authoritative anti-cheat
rules. Unknown roots are denied. Local JSON checks do not evaluate server rules.

The public URL is configured in [`js/firebase-config.js`](../js/firebase-config.js):

```js
window.FIREBASE_ROOMS = {
    databaseURL: 'https://games-7e19b-default-rtdb.asia-southeast1.firebasedatabase.app/',
};
```

Use the exact Console URL, without a `/rooms` path, `.json` suffix or query.
Account/project configuration remains in `FIREBASE_CONFIG`. A missing/invalid
room URL disables online rooms while account sync and solo play continue.
RTDB permission/network errors propagate to the caller; they cannot select a
different database or create a fallback room. Deploy all changed modules together.

### Verify in two fresh tabs

1. Reload the deployed page and sign in through the existing Google/guest flow.
2. Create a Beam room, confirm a code such as `ABCD`, and join from a second
   tab. Same-account tabs must occupy separate seats. Test readiness, starting,
   finishing, same-room rematch, leave/rejoin and disconnect recovery.
3. Repeat with Rune Stones. As in Beam, the guest readies up and the host presses
   Start. After results, the host chooses Rematch in the same room; the guest
   readies again and the host starts. Closing results leaves the room and restores
   the solo ready screen. A survivor retains the room when the other leaves or
   disconnects.
4. Confirm RTDB data appears under `rooms/beam_rooms/R-ABCD` or
   `rooms/duel_rooms/R-EFGH`. Existing RTDB rooms need no migration.
5. Check account records/scores still appear; they remain in Firestore profiles.
6. Copied codes must omit `R-`; pasting a previous `R-ABCD` code must normalize to
   `ABCD` and join the same RTDB room. After publishing Firestore rules, a stale
   Firestore client must no longer be able to read or write Firestore rooms.
7. Observe RTDB Usage for connections/downloads and Firestore Usage for accounts.
   Current room clients perform no Firestore room operations. Server rule changes
   are needed to stop stale clients from continuing the old transport.

`window.ArcadeNet.rooms.backend` reports `rtdb`. Successful room creation/joining
is the permissions test; the reported backend alone is not.

### Retired Firestore room access

The following steps complete the server-side cutoff. A website deployment alone
does not publish Firebase rules, and already-loaded old clients retain their old
JavaScript until refreshed.

1. Deploy this code through the existing GitHub Pages branch-based deployment.
   Refresh or close old game tabs. New clients only use RTDB rooms.
2. In Firebase Console, select `games-7e19b`, open **Firestore Database > Rules**,
   replace the complete rules with [`firestore.rules`](../firestore.rules), and
   publish. This file no longer permits `beam_rooms` or `duel_rooms`; unmatched
   paths are denied. Existing profile, admin and feedback rules remain intact.
   Old clients will lose Firestore room access and should reload the website.
3. Verify both games with the [two-tab checks](#verify-in-two-fresh-tabs) and confirm profile records
   still load. Publishing rules ends access to active Firestore matches, so do
   not expect an old Firestore room to continue after this cutoff.
4. If old room data is no longer needed, back up and remove only the Firestore
   collections `beam_rooms` and `duel_rooms` from the Console. Rule publication
   does not delete documents. This code does not delete production data.

No RTDB rule change is needed for this retirement: [`database.rules.json`](../database.rules.json)
already uses the current paths and `R-XXXX` format. Do not remove either database
or change Firestore account collections. There is no `legacyFirestore` flag,
backend selector or built-in Firestore room rollback anymore. Reintroducing that
transport would require restoring compatible code and rules together.

Official references: [setup](https://firebase.google.com/docs/database/web/start),
[transactions](https://firebase.google.com/docs/database/web/read-and-write),
[presence](https://firebase.google.com/docs/database/web/offline-capabilities),
[RTDB rules](https://firebase.google.com/docs/database/security),
[Firestore rules](https://firebase.google.com/docs/firestore/security/get-started).
