// TEMPORARY: delete after 2027-03-31, with its line in js/net/analytics-auth.mjs, its two
// scenarios in tools/update-browser-check.js and its paragraph in docs/site/page-loading.md.
//
// Tabs opened before pages updated themselves (keepCurrent in js/shell-core.js, December
// 2026) cannot tell they are old: a tab Chrome unloads and brings back runs the files it
// kept. analytics-auth.mjs is the one file of ours they still ask the site for, so it loads
// this on those pages only. It renews the kept files without touching the page: the next
// time the tab loads, it is the new one and looks after itself.
if (window.GAMEBOX_UPDATE_CHECK || (location.hostname === 'boshow88.github.io' && !navigator.webdriver)) {
    const files = performance.getEntriesByType('resource').map(entry => entry.name.split('#')[0])
        .filter(url => url.startsWith(location.origin + '/') && /\.(m?js|css)(\?|$)/.test(url));
    for (const url of new Set([location.origin + location.pathname + location.search, ...files])) fetch(url, { cache: 'reload' }).catch(() => {});
}
