# Accounts

Sign-in, roles, and records that follow an account from device to device.

## Account startup and permissions

`js/net/net.js` starts Firebase App/Auth and Firestore downloads concurrently.
It publishes `window.ArcadeAuth` and `arcade-auth-ready` as soon as Auth initializes;
identity restoration and the launcher account UI do not wait for Firestore or
rooms. `ArcadeAuth.authState()` returns `loading`, `ready` or `error`; `currentUser()`
returns a user or null for compatibility, so callers needing a confirmed identity
must use `onAuth(callback)`. Its return value unsubscribes. Initialization failure
still publishes an `ok:false` facade; later Auth errors emit `arcade-auth-error`.

Auth uses `getAuth(app)` with the SDK's default IndexedDB/localStorage/sessionStorage
fallbacks and popup resolver. Its early popup communication setup on Safari/iOS
must be preserved, including for Home Screen Web Apps. Google uses popup sign-in
on all platforms. Existing persistence keys are retained. Guest fallback waits
for initial Auth restoration and reuses an existing session, so an early online/feedback action cannot replace Google
with an anonymous account. The display-only `gamebox:account-name` hint is retained. See
[Firebase's dependency initialization reference](https://firebase.google.com/docs/auth/web/custom-dependencies).
The 2026-11-17 iPhone A/B test found that the deferred resolver initialization
introduced in `6897781` left Home Screen login pending, while default initialization
completed Google sign-in. Keep the independent Auth facade, concurrent Firestore
download, lazy room loading and permission guards; only the Auth dependency
initialization needed to return to SDK defaults. This restores platform preparation
and may add Auth startup work; the fake-SDK delay checks are not a measurement of
real iPhone latency. The temporary A/B module, panel and switching logic were
removed after diagnosis. The obsolete `gamebox:auth-ab-test:v1` key is deleted on
startup without clearing authentication or game data.

The homepage sign-in button starts the SDK call directly from the user's click.
Busy state survives redraws. Popup errors show translated feedback. After 60
seconds in the foreground without a result, it offers manual retry and reload;
going to the background clears this timer, and returning starts a fresh minute,
so Google account selection/MFA does not consume the foreground wait. This is a
UI recovery timer, not an SDK cancellation or a change to authentication state.
Late real Auth updates still succeed, and obsolete popup promises cannot clear
a newer attempt. Real account state, never a timer, decides whether to show sign-out.

The launcher's head preloads the App/Auth modules; keep their pinned version in
sync with `SDK` in `net.js`.

Firestore services publish `ArcadeNet` and `arcade-net-ready` separately. Existing
profile and feedback consumers use this event. A Firestore download
failure does not replace an already available `ArcadeAuth`. Room code and the
RTDB SDK load only after `await ArcadeNet.rooms.ready()`; see [ROOMS.md](../ROOMS.md).

Role checks (`isAdmin`, `isVip`) and `registerMember` share one server-verified read
of the account's own `members/{uid}` entry per Auth lifetime. Successful results are
reused; transient errors discard the failed promise and remain retryable. A server
`permission-denied` result (an unverified email) grants no role.
`isAdmin({refresh:true})` starts a fresh read for an explicit retry. Auth
transitions invalidate cached reads and stale results.
No browser storage hint grants administrative access; Firestore Rules enforce
actual database authorization.

The launcher maintains permission state separately from account rendering, so
language and score redraws neither query membership nor hide verified controls.
An unknown identity displays a restoration status. The header may show the last
account's initial from local storage while Auth restores the session. An account's picture is the first
character of its nickname, or else of its Google name; the Google picture is neither read nor stored. The colour
behind it is chosen in Personalization: `face` in the profile, colours in `css/launcher.css`. An early WIP
click opens a cancellable access check, keeps its destination, and continues once an
administrator or VIP is confirmed. Network errors offer retry. After 12 seconds the pending action stops automatic
navigation and requires retry; account changes cancel an existing action.

## Members and roles

Each signed-in Google account has one entry, `members/{uid} = { email, name, role, birthday, seen }`,
with `role` one of `member`, `vip` or `admin`, whether a birthday is set, and when the member was
last on any page (`js/site-analytics.js`, at most every ten minutes). The homepage creates the entry as
`member` on sign-in and keeps the email and name current; it never writes the role.
Administrators see every entry and change other accounts' roles in the admin panel
(管理後台, `docs/analytics/preview.html#members`), where a dialog confirms each change.
They cannot change their own role, and an email that has never signed in cannot be given a
role in advance. Rules derive administrator access
(`isOwner()`) from the same entry. Game records and personalization stay in each
player's private `profiles/{uid}`, which administrators cannot read. The first
administrator's role is set by hand in the Firebase console.

Roles used to live in `config/admins` (by email), `vipMembers/{email}` and
`registeredMembers/{uid}`. `tools/members/migrate.cjs` moves them once, with
ADC/IAM like the analytics export; nobody else needs to sign in. It finds each
email's uid in `registeredMembers`, then in Firebase Auth, and only creates missing
entries, so it is safe to run again. Emails that never signed in are listed and
skipped. Run it from the repository root, in this order:

```powershell
npm ci --prefix tools/impressions/analytics
gcloud auth application-default login
gcloud auth application-default set-quota-project games-7e19b   # Auth lookups need a quota project
node tools/members/migrate.cjs --project games-7e19b              # review the plan
node tools/members/migrate.cjs --project games-7e19b --confirm
firebase deploy --only firestore:rules --project games-7e19b
git push origin main                                              # publish the site
node tools/members/migrate.cjs --project games-7e19b --cleanup    # review, then add --confirm
```

The script bypasses Rules, so the entries exist before the new rules go live. Deploy
the rules and the site close together: until both are live, an already-open page
with the other version sees no roles. That fails closed and ends at the next reload.
Cleanup deletes the retired documents and refuses to run while any entry is still
missing.

## Accounts & cloud sync

Sign-in is **Google-only**, via `ArcadeNet` (`js/net/net.js`), surfaced globally on
the launcher. One shared engine — `js/cloud-sync.js` (`window.CloudSync`) — does
everything; it loads on the launcher and every arcade game (right after `net/net.js`).

- **Cloud is the source of truth for an account; the live keys are a working copy.**
  Only the **guest** identity is cached locally (a single "guest drawer"). On sign-in
  CloudSync stashes the guest's live records, **clears the live keys** (so guest
  scores can't bleed into the account), then pulls the account from the cloud; on
  sign-out it brings the guest drawer back. Accounts are never mirrored to a local
  drawer. Signing in on the launcher syncs **all** games at once.
- **Descriptors** (in `cloud-sync.js`) define each record family: how to read/write
  its slice of the game's own localStorage, how to merge two record objects (per
  field **max** for scores, **min** for ranks/rounds), and how it maps to the profile
  doc. Everything nests under `games.<id>`: generic high scores
  (`games.<game>.bests[<mode>]`, achievements among them), Beam ranks
  (`games.beam.ranks[<notch>]`), Rune Stones Sandbag (`games.rune-stones.sandbag[<level>]`), and
  each puzzle's solves and fastest times (`games.<game>.solves`, `.fastest`).
- Sync only what merges by **a max or a min**. A puzzle's number of solves takes the larger of the
  two sides, so solves made on two devices apart are not added up. Rune Stones' duel records stay
  on the device.
- **Guest → account** is a per-game **claim** (move, not copy), offered only at the
  moment of signing in and only for games the account doesn't have yet but the device
  does. Accepting merges just those games in, pushes, and drops them from the guest
  drawer; games the account already has are left in the drawer untouched. Because
  "already has the game" is the gate, a game is claimable into a given account **at
  most once**. Declining or ignoring the prompt just waits until the next sign-in.
- Games stay out of it — they just `CloudSync.onApplied(repaint)` and call
  `CloudSync.sync()` after writing a new best. Everything is guarded, so **guests and
  offline play are unaffected**.
- A game that syncs must load `firebase-config.js` + `net/net.js` + `cloud-sync.js`,
  and `firestore.rules` must allow `profiles/{uid}` for its owner.
- **Sign-in needs an authorized https domain.** Google OAuth uses a **popup on every
  platform** — a full-page redirect would need the app and Firebase's `authDomain` to
  share an origin, which GitHub Pages can't do, so browsers' cross-site storage
  partitioning silently drops the redirected session. It only works on a domain in
  Firebase's *Authorized domains* over https — i.e. `localhost` or the deployed site.
  A phone hitting a LAN-IP `http` dev server **can't** sign in (the popup flashes and
  vanishes); test sign-in on the deployed site or an https tunnel.

## By hand, after changing sign-in

Chrome with a fake SDK cannot prove this. On a real iPhone, both in Safari and as a Home Screen app:
sign out and in, cancel the Google window, come back from it, then close the app fully and open it
again.
