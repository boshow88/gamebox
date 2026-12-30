# Launcher

The homepage: its menu, dialogs, motion and unread dots. How a page loads is in
[page loading](page-loading.md).

## Launcher menu (drawer)

The ☰ menu is the left `#drawer` in `index.html`, driven by `openDrawer` /
`closeDrawer` in `js/launcher.js`. On touch devices a right swipe anywhere on the
page pulls it out and a left swipe on the drawer or scrim pushes it back; it tracks
the finger and settles by distance (35% of its width) or flick speed. Swipes that
start on form fields, open modals (`.wip-gate`), horizontally scrollable strips or
anything marked `data-no-swipe` are ignored, so add that attribute to any future
sideways-scrolling or draggable widget on the launcher. The closed drawer is
`inert` and `aria-hidden`. While open, Tab stays inside it and closing returns
focus to its opener. Every launcher dialog is built on
`openDialog(card, opts)`, and behaves the same way: focus moves in, Tab stays
inside, Esc and a backdrop click close only the topmost, and focus goes back to the
opener. `openModal(title, { tall, wide, form })` (records, My feedback, birthday settings) adds a titled card with a close button; `confirmCard(...)` builds
the message + two-button card used by the WIP gate, feedback composer and claim
prompt. Build new dialogs on these rather than by hand. On touch devices the page behind an open drawer or dialog doesn't scroll.
Menu entries open their dialog on top of the drawer, which stays open behind it.
Closing the dialog lands back in the menu with focus on the entry, so you can open
another; Back closes the dialog first, then the menu. The `MENU` table in
`js/launcher.js` lists launcher-owned labels and actions alongside the admin
entries, which appear after account verification. Feedback and announcements
own their entries' labels and actions. Sound and language are set once and left alone, so they
are a quiet line at the bottom of the drawer (`.drawer-quick`), not entries; the page's top right
keeps only Records & achievements, the [announcement bell](announcements.md#the-bell) and the account. Feedback is also a link at the foot of the page
(`#footer-feedback`), not a floating button: on a phone that would cover a game.

Share with friends (`js/share.js`, also behind the recap's invitations) opens the system's share
sheet, or copies the message and the address where there is none. The address is always the
public site. Chat apps make the link's preview from the `og:` lines in `index.html` and `share.png`
(1200 × 630) and keep it for days, so give a new picture a new file name.

Back (Android button, browser ←) closes the topmost overlay instead of leaving the
page. While the drawer or any dialog is open, one `{ gameboxOverlay: true }` history
entry sits on top; closing from the UI pops it again. New launcher dialogs get this
for free through `openDialog`. The drawer, the only overlay not built on it, calls
`overlayOpened(close)` when shown and `overlayClosed(close)` when closed. Code
that navigates away from an open overlay uses `leaveTo(href)` (which takes the
overlay entry away first; replacing it would make Back reload the homepage). Same-origin `<a>` links
inside an overlay are routed through `leaveTo` automatically. All of this is off
when the launcher runs inside an iframe, because frames share one history.

Dialogs fade in, and the card rises slightly as it appears. Closing goes through
`dismissOverlay(ov)`, which removes the real overlay at once, so `isConnected`
checks and stacking see the dialog close immediately. The inert exit copy stays
inside `<body>` to inherit its typography and preserves live select values and
scroll positions. It is `aria-hidden` and has no ids, `data-*` attributes, or
`.wip-gate` class. Menu and dialog buttons shrink slightly while
pressed (`scale`), and their hover styles apply only on devices that hover, so they
don't stick after a tap. The card takes initial focus for titled dialogs and the
feedback composer. Confirm prompts can place focus on a button through `openDialog`.

List dialogs pass `tall` to keep the card height stable while loading, filtering
or refreshing. On a computer they are 720px wide, for reading, and `wide` (Records & achievements)
1000px, all its records on one page: a table for the puzzles and one for the rest, side by side; `form` (Personalization, writing feedback) is 560px, and
questions stay small. Phones give every
dialog the full width. My feedback keeps the previous page visible while loading,
dims it after 120 ms, and announces the loading state through a visually hidden
status. Its tab buttons stay mounted and update `aria-pressed`.

On a fresh visit (not when returning from a game, which the page transition
already covers), an inline script in `index.html` adds `<html class="intro">`. While that class is
present, the header, search bar, tags and game cards rise in one after another,
using only opacity and translate, so layout and measured sizes don't change.
`boot()` removes the class after 1.5s, so later re-renders (search, tag or language
changes) don't replay it. The birthday entry and the feedback notice ease in whenever
they're unhidden. All of this is off under `prefers-reduced-motion`.

The launcher rebuilds the tag chips when their localized labels change. Tag and
language changes update the DOM synchronously, and `animateHome` animates the
resulting card movements with the Web Animations API when motion is enabled.
Game pages have no language switch: they follow the homepage's, also while they wait in
another tab. Their Menu, bell, trophy and sound share a 32px height, with the border and
background defined in `css/common.css`. On a phone Menu is only its arrow.

## Shared unread indicators

`js/notifications.js` owns an in-memory unread tree and DOM bindings;
`css/notifications.css` renders shared corner dots without changing button padding
or dimensions. The launcher creates one hub and passes it to feature controllers.
It binds the menu button once to the aggregate `menu` node. Features never toggle
that button directly. The menu dot is 12px; other corner dots are 9px, with a dark
outline. Labels include unread counts for assistive technology.

The hub has no Firebase dependency and does not decide when content is read.
Each feature owns its persistence, permissions and read policy, and publishes a
count. A parent's count is the sum of its children; its dot stays lit while any
descendant is unread. Multiple controls may bind to one source without counting
those items again. Each logical unread item should be published by one source.

```js
// A feature controller uses the hub passed by the launcher:
const invitations = notifications.source('invitations', 'menu');
const unbind = notifications.bind(invitationButton, 'invitations', state =>
    'Invitations' + (state.unread ? ' · ' + notifications.describe(state) : ''));
invitations.publish(3); // lights both this entry and the shared menu
invitations.publish(0); // unread feedback can still keep the menu lit
// On teardown: invitations.dispose(); unbind();
```

`source(id, parent)` returns a publisher with `publish(count, { atLeast }?)` and
`dispose()`. Lower-bound counts propagate (20+ replies plus one invitation
becomes 21+ notifications). Source replacement invalidates the older publisher;
cycle/reparenting attempts are rejected. `bind(element, id, label)` should run
after attaching the element; it returns an unsubscribe function. Disconnected
elements are pruned on refresh. `refresh()` also updates localized labels.

The launcher calls `setScope(uidOrNull)` before notifying feature controllers of
an account change. This clears counts and invalidates old publishers. Controllers
must acquire a new publisher for the new scope, so old asynchronous callbacks
cannot relight or clear another account's notifications. The feedback
controller uses this hub. Announcements have their own dot, on their bell.
