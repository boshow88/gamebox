# Page loading

What every page does while it opens, and how a page left open gets the newest files.

## Moving between pages

Moving between pages (homepage ⇄ a game, including Back) animates through
cross-document View Transitions in `css/page-transition.css`, which every page
links. The old page sinks and fades, and the new one rises in. It's pure CSS:
browsers without support just navigate as before, and it's off under
`prefers-reduced-motion`.

## Startup

Startup doesn't wait on the network layer. `launcher.js` `boot()`, the shells'
i18n bootstrap (`js/shell-core.js`) and every game's own boot run when
`readyState` turns `interactive`, not at `DOMContentLoaded`. Games boot through
`AC.whenParsed(init)` / `PC.whenParsed(init)`. By then every classic `<script>` at the end
of `<body>` has run and registered its strings, but `DOMContentLoaded` would also
wait for the `js/net/net.js` module and its imports. Pages that load `net.js`
`modulepreload` it and its three static imports, so they download together instead
of one after another. Auth and Firestore still announce themselves via the
`arcade-auth-ready` and `arcade-net-ready` events, so early code must listen for
those rather than expect `window.ArcadeNet` to be set.

Pages are built before they're shown. Each page's head has
`<link rel="expect" href="#document-parsed" blocking="render">`; the id is
deliberately absent. Chromium holds the first paint until the document is fully
parsed: by then the end-of-`<body>` scripts have translated the page, rendered the
icons, injected the sound toggle and drawn the game. So a slow first load shows the
previous page (then the transition) instead of half-built HTML that jumps. Other
browsers ignore the hint. For them, `css/page-transition.css` reserves a
zero-specificity 1em box for each not-yet-rendered `[data-icon]`, and the
`i18n-pending` guard hides untranslated text.

## Tabs left open

A tab can stay open for weeks, and a tab Chrome unloaded to save memory, or restored
after a restart, runs the files it kept without asking the site. So `keepCurrent` in
`js/shell-core.js` (the launcher and every game page) notes the version of each script and style it runs and
compares it with the version the site names now: an `ETag` on Cloudflare Pages, on the GitHub
address the deploy time in `Last-Modified` (its servers differ by seconds, so under a minute
counts as the same deploy). There is no version number to raise. It asks when a page opens,
when someone comes back to it and every 30 minutes, at most once per ten minutes for each file
in the whole browser. A change to a page's HTML alone is not noticed.

An old page renews its scripts and styles and reloads: at once if nobody has used it
since it opened (or since coming back after ten minutes or more), otherwise after two
minutes without input. It waits while a round is on (`GameBoxAnalytics.playing()`,
paused rounds included), in an online room (`GameBoxInRoom`, set by `js/net/rooms.mjs`),
over a dialog in use, in full screen and while typed text is unsent, and it reloads once
per version at most. Only the published site does this, at both addresses.
`tools/update-browser-check.js` covers the rules and opens every page; `--engine webkit`
or `--engine firefox` runs it there (Playwright).

Temporary, delete after 2027-03-31: tabs opened before this existed have no such check.
The one file of ours they still ask the site for is `js/net/analytics-auth.mjs`, when a
member starts a round; on those pages it loads `js/net/renew-old-tabs.mjs`, which renews
the browser's kept files, so the tab is new the next time it loads.
