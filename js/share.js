/* Sharing the site itself: the homepage menu and the year recap. The system's own share sheet,
   or a copied message where the browser has none. */
(function (global) {
    'use strict';
    // Always the public site, also when the page runs somewhere else.
    const SITE = 'https://gamebox-play.pages.dev/';
    function copy(text) {
        return (navigator.clipboard ? navigator.clipboard.writeText(text + '\n' + SITE) : Promise.reject(new Error('share/clipboard')))
            .then(() => 'copied', () => 'failed');
    }
    // 'shared' (or closed without sharing), 'copied', or 'failed': then show SITE. Call it from a tap.
    function site(text) {
        if (!navigator.share) return copy(text);
        return navigator.share({ text, url: SITE }).then(() => 'shared', error => (error.name === 'AbortError' ? 'shared' : copy(text)));
    }
    global.GameBoxShare = { SITE, site };
})(window);
