# Birthday personalization

```text
js/birthday.js               Birthday eligibility, homepage entry and first-entry routing
js/birthday-cake.js          Local directional wind/candle interaction
js/birthday-settings.js      Optional manual birthday account settings
css/birthday-settings.css    Account settings modal styling
js/games/birthday.js         Bilingual birthday-only ceremony and replayable candle game
css/birthday.css             Birthday ceremony and homepage entry visuals
```

The launcher menu's **Personalization** dialog lets a signed-in account manually
set an optional month/day or delete the date. Saving a birthday is sufficient;
there is no separate enable checkbox. Google is used for normal sign-in only;
no birthday scope, People API or extra OAuth setup
is involved. The dialog does not announce or link to the candle ceremony.

Profile metadata lives alongside scores in `profiles/{uid}`:

| Field | Value |
| --- | --- |
| `birthday` | `{ month: 11, day: 3 }`, or null when deleted |

Administrators can't read the date. The launcher copies only whether one is set, as
`members/{uid}.birthday` (true or false), which the admin panel shows.

Only `birthday` is read or written by this feature. The earlier experimental
`birthdayEnabled` and `birthdayUpdatedAt` fields are unused and are not cleaned
up automatically; they may be removed manually from the test profile.

Only a map containing integer `month` and `day` fields is accepted. Strings and
maps containing a year are unsupported; no automatic data migration is performed.
Saves replace the whole birthday field. February 29 matches only an actual leap
day; invalid month/day pairs do not qualify. Dates and midnight use the device's
local calendar. Existing owner-only Firestore profile rules suffice.

`CloudSync.onProfile` reuses the normal profile read. Opening settings adds no
read or write; explicit save/delete uses one targeted metadata write and notifies
subscribers without rereading. Late reads cannot overwrite acknowledged settings,
and account transitions discard old read/save results from the new account UI.

The homepage entry and `games/birthday.html` are available only on a signed-in
account's birthday. There is no anytime/practice route or query flag
that bypasses this eligibility check. The first eligible homepage visit that day
automatically opens the ceremony after any settings/claim dialog closes. Later
visits remain on the homepage with a repeat-entry banner. Midnight or sign-out
removes the active ceremony and cancels pending completion UI.

Daily markers are local to the browser origin, account and local calendar date:

- `gamebox:birthday:entered:<uid>:YYYY-MM-DD`: written before automatic navigation
  or on manual/direct entry, preventing repeated automatic redirects that day.
- `gamebox:birthday:completed:<uid>:YYYY-MM-DD`: written when all candles are out;
  changes the banner/notice to acknowledge completed proceedings and allow repeats.

Both markers are written to localStorage and sessionStorage, and either copy
counts. Changing the birthday does not clear them; a new local day uses new keys.
Old keys are currently retained but ignored. These flags never write to Firebase.
To see the first entry again on the same day, remove that day's `entered` and `completed` keys
from both storages and reload.
The ceremony keeps its bilingual formal register, pointer/keyboard controls,
mobile scroll cue and brief finished-cake pause; detailed mechanics live in
`js/birthday-cake.js` and its checks rather than a duplicate feature manual.
