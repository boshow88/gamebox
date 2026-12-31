# Announcements

Players read announcements under one bell, at the top right of the homepage and of every game
([below](#the-bell)). Administrators write them under 公告 in the
[admin panel](../analytics/PLAN.md): `js/admin/announcements.js` is the list and the editor,
`css/admin.css` its styles, and `js/net/announcements.mjs` publishes over the panel's own
connection (`js/net/monitor.mjs`). The homepage and the games load none of it.

The list's icons and the editor's preview are drawn by the bell itself (`GameBoxBell.mark`, `draw`), so they
look as they will for players. The preview is the bell's list with this post in its place among the
posts already loaded; it is drawn again at every change, in the language being written, and asks for
nothing. On a narrow screen it takes turns with the writing. A drafted post says so in its row. The editor has Traditional Chinese
and English title/body fields, an important flag and an optional selector of games, the year
recap and the achievements (at most 8), which become links. The achievements open on the homepage
(`index.html#achievements`); the homepage itself opens them in place. At least one complete language
pair is required; missing translations fall back to the other language. Titles
are bounded to 120 characters and each body to 6000. Content uses plain text;
links resolve only to this site's own pages. Announcement text cannot
supply HTML or arbitrary link targets. Important puts an icon at the right of the title: the
game's own when the post names one game, otherwise the GameBox mark. It changes neither the order
nor the dot.

Each `announcements/{id}` stores `title` and `body` language maps, `games` (older posts: `game`),
`important`, `published`, a monotonically increasing `revision`, immutable
`createdBy`/`createdAt`, `updatedBy`/`updatedAt`, and nullable `publishedAt`.
Only verified-email admins may write. Everyone may read published posts, including
signed-out visitors; draft reads and the unfiltered admin list are admin-only.
The admin list has 20 per page (server rules cap any list at 50).

**Leaving an open post.** Cancel, the way back at the top, another section and the browser's Back
(an open post is one step in the history) all go through `leaveSheet()` in `preview.html`. It asks only
when something was changed. Closing or reloading the tab gets the browser's own question. Withdrawing
and deleting stand apart from saving and ask first. An unchanged published post cannot be published
again: that would only light every bell.

Save draft does not notify players. Publishing or editing a published post
atomically updates both the post and `announcement_meta/index`, whose public
`versions` map contains only active post IDs and revisions. Rules require the
published document's revision to match that index in the same commit. Withdrawing
to draft removes its index entry in that transaction; draft-only edits never
write the public index. Published posts must be withdrawn before deletion.
Editors compare their captured revision, rejecting stale saves. First publication
and republication receive a server `publishedAt`; edits while published retain
their order but notify readers again. The index caps active posts at 1000.

Before deploying the feature, publish the full updated `firestore.rules`, and add
the collection-scope `announcements` composite index: `published` Ascending,
`publishedAt` Descending. It is included in `firestore.indexes.json`; preserve the
existing feedback indexes. The CLI command in
[feedback deployment](feedback.md#publish-feedback-rules-and-indexes) publishes both sets.
There is no data migration or RTDB change. The admin UI creates documents when
used; implementation does not seed or publish real announcements automatically.

## The bell

`js/announcement-bell.js` with `css/announcement-bell.css`. `js/shell-core.js` mounts it in every
game (`pages-check` sees that each page loads it) and `js/launcher.js` on the homepage, on the
button already in `index.html`. The list drops from the bell over the page. In a game, a run that
can pause does (`gamebox:pause`, `js/arcade.js`); a puzzle has no pause: with the board in view, a
stopped clock would be free thinking time. On the homepage Back closes the list, as it does every
overlay there.

The dot means "something not shown to you yet": opening the list puts it out. A post keeps its
own mark until it is expanded, or until Mark all as read, which covers the posts further down too.
Editing a published post raises its revision, so it is news again. On a guest's first visit what is
already published counts as read: only later posts are news.

- **When it asks**: when a page opens or is returned to, at most every five minutes per device;
  one read of the version index. Only when that has something new to this device does it read the
  account's marks, so what was seen elsewhere never lights it. Until an account's marks are known
  on a device the dot stays dark. Opening the list reads the newest five posts; Earlier
  announcements adds five more below them.
- **An account's marks** are in its profile as ID/revision pairs: `announcementReads` (expanded)
  and `announcementSeen` (shown in the list). They are sent as `maximum` transforms, so an older
  mark arriving late changes nothing and nothing else in the profile is touched. The homepage reads
  the profile anyway (`js/cloud-sync.js`) and hands it to `GameBoxBell.update`.
- **A guest's marks** are in this browser, `gamebox:announcements:guest-reads` and `…:guest-seen`,
  and do not move into an account.
- `gamebox:announcements:index` and `…:account` are copies, so the next page shows the dot at once.
- Most puzzle pages don't load the Firestore library, so it uses plain requests. By itself it asks
  only on the published site; elsewhere a press on it still reads.

`tools/announcement-bell-check.js` checks it with a made-up server, on the homepage and in games,
together with every game's top bar on a phone; `announcements-browser-check.js` checks a
change of account, `admin-content-browser-check.js` the panel's list and editor, and `announcements-rules-check.mjs` sends its requests to the real rules.

## By hand, after changing the rules

Save a draft: visitors must not see it. Publish it: the bell's dot lights for a
reader, opening the list clears it, and the post keeps its own mark until expanded. Edit it: readers are
told again. Withdraw it: it disappears. A visitor's read mark survives a reload, a signed-in one a
sign-out and sign-in.
