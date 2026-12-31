# Feedback ownership, replies and notifications

Players and administrators have separate code, joined only by the stored note:

| | Player | Administrator |
| --- | --- | --- |
| Where | Homepage: feedback box, My feedback. Every game: the feedback box, at the foot of the page | 意見箱 in the [admin panel](../analytics/PLAN.md) |
| Screen | `js/feedback.js`, `css/feedback.css` | `js/admin/feedback.js`, `css/admin.css` |
| Store | `js/net/feedback.mjs` (`ArcadeNet.feedbackBox`, every page with rooms) | `js/net/feedback-admin.mjs`, over the panel's own connection (`js/net/monitor.mjs`) |

`GameBoxFeedback.form()` is the form itself: the homepage puts it in its own dialog, `js/site-footer.js` in
a `<dialog>` over the game, with that game chosen. There it loads the script, its style and, where the
page has none, the connection when the box is first opened.

`ArcadeNet.feedback(data)` is the submission entry point. Text is set with `textContent`.

Each `feedback/{id}` document keeps the immutable original submission (`uid`,
`text`, `at`, account metadata and optional `kind`/`game`), plus:

| Field | Meaning |
| --- | --- |
| `resolved` | Admin-only handled flag; missing is treated as false |
| `reply` | Latest admin response: `{ text, by: adminUid, at: serverTimestamp }` |
| `replyVersion` | Integer revision, starting at zero; each admin response increments it |
| `unread` | Set true by a reply, cleared only by its submitting account after viewing |
| `adminUnread` | New submission awaiting any admin's first view; independent of handled status and player reply unread state |

This is a submission with one replaceable admin response, not a chat archive.
The inbox says that a new response replaces the last one. Updating it
notifies the player again without changing handled status. Legacy submissions
with a valid original UID remain visible; their first response initializes the
new fields. Anonymous submissions remain accepted but have no account history,
reply notifications or automatic transfer to a Google account.

Security is enforced by `firestore.rules`, not visibility of admin buttons.
Create rules pin UID/email/anonymous status to the authenticated identity, bound
text to 2000 characters, require a server timestamp and reject unapproved fields,
pre-filled replies and notification/status forgery. A signed-in account may read
only its own submissions and change only `unread` from true to false. Admins may
read all, mark handled, replace the reply or delete; they cannot rewrite original
submissions. Administrators are verified-email accounts whose `members/{uid}` role is `admin`.
Lists require a limit no greater than 100. Owner queries include the exact UID;
Firestore rules are not result filters.

The inbox is a list with the open note beside it, as a conversation. 待處理, what it opens on, is
every loaded note without `resolved`; its count appears only when everything is loaded, since older
notes may be waiting too. A note marked as handled stays in the list until another filter or
Refresh, so a slip can be taken back. On a narrow screen the list and the note take turns, and the
note is one step in the history, like an open announcement. An unsent reply survives another note,
another filter and Refresh, and the browser asks before the tab closes on one. Deleting asks first:
the note goes for the player too.

An admin response uses a transaction with the editor's captured `replyVersion`.
Another admin's newer response rejects a stale save. Read acknowledgement also
uses a transaction and captured version; viewing an old response cannot mark a
newer one read. Opening the inbox alone does not acknowledge anything: the player
must expand the response. Signing out or changing account closes My feedback,
clears notifications and discards delayed old-account results.

Only the homepage watches unread items (`uid == currentUid`, `unread == true`,
limit 20). The badge displays `20+` when that bounded page is full. Feedback
publishes its count to the shared hub's `feedback` child of `menu`, driving dots
on the menu button, My feedback entry, Unread replies
tab and individual unread reply summaries. Opening a menu or list does not clear
these indicators; successful read acknowledgement clears the corresponding reply,
and the listener clears feedback's outer dots only when no unread replies remain.
Other sources can still keep the menu lit. The indicators reuse the same
subscription and add no queries or writes. Listener failures retain the last
known indicators alongside the error message; account changes clear them immediately.
Background pages unsubscribe; foreground return reconnects. There is no polling, email,
browser push or OS permission request. Notifications persist in Firestore until
read and appear on later homepage visits. History loads 20 items per explicit
page; admin history loads 50. Unread refresh loads the next current unread batch.
Other game pages initialize the service but do not subscribe to feedback.

## Admin submission notifications

After the launcher's verified-admin check succeeds, `setAdmin(true, uid)` starts a separate
`feedback-admin` source under `menu`. It lights 管理後台 in the menu, and while there is something new
that entry leads straight to the inbox (`preview.html#feedback`). Ordinary accounts never start the
listener. Account changes and late answers cannot restore another account's source.

New submissions, including anonymous ones, set `adminUnread: true` in their original
create operation. Only an admin can clear it; clients cannot submit it as false,
and nobody can reset it to true after acknowledgement. Admins **share** this queue:
viewing a submission once clears its notification for every admin. This is an
inbox triage marker, not a personal per-admin reading history. `resolved` remains
an independent workflow decision; replies do not implicitly change either flag.

The homepage watches `adminUnread == true`, limited to 20 documents; a full batch reports `20+`.
The panel listens to nothing: it counts the new notes once per load (one read, up to 100) for the
number on its tab. Notes come 50 at a time, newest first; the filters pick among those loaded and
ask for nothing. The single-field index is enough.

A new note counts as seen once it has been open for 500 ms; being in the list is not enough. On a
wide screen the first note is open from the start. Hiding the page cancels a pending
half second. The mark is one idempotent write without a read before it, so two administrators at
once do no harm. A failed write keeps the note new and says so.

Publish the updated rules **before** serving the new sender. Legacy documents and
already-open older senders may lack `adminUnread`; they remain in history but are
not backfilled as new notifications. No migration or bulk write is needed.

## Publish feedback rules and indexes

A Pages deployment does not publish Firestore configuration. Before publishing
the website, publish the complete `firestore.rules` and the indexes in
`firestore.indexes.json`. Existing data does not need a migration. RTDB rules do
not change. With an authenticated Firebase CLI:

```powershell
firebase deploy --only "firestore:rules,firestore:indexes" --project games-7e19b
```

Alternatively, publish `firestore.rules` in **Firestore Database > Rules**, then
create these **collection-scope** composite indexes on collection `feedback` in
**Firestore Database > Indexes**:

- `uid` Ascending, `at` Descending (account history).
- `uid` Ascending, `unread` Ascending (notification query).

Wait until the indexes are enabled before [trying it by hand](#by-hand-after-changing-the-rules). The standard Firebase client API key is not
a secret or an admin credential. These controls isolate access; they do not add
server-side spam throttling or prevent a legitimate account from creating many
submissions. That pre-existing abuse/billing concern would need a separate policy.

## By hand, after changing the rules

With account A, account B and an administrator in separate browsers:

- A sends a note. The dots on the administrator's menu button and 管理後台 light; only text on screen for half a
  second counts as seen, and one administrator's view clears it for all. The handled box stays as it
  was.
- The administrator replies. A gets a dot, and only expanding the reply clears it. A changed reply
  notifies again.
- B never sees any of it, and signing out removes A's private views at once.
- A guest can still send a note.
