/*
 * The games of the site: what each is called, looks like and belongs to. The homepage, the admin
 * panel's statistics, the year recap and the announcements read this one list, and so do the checks.
 *
 *   GAMES       in the order of firestore.rules and database.rules.json (tools/analytics/plays-check.cjs)
 *     id        its page, games/<id>.html
 *     card      the homepage's older id for it, kept in saved feedback, records and announcements
 *     zh        its Chinese name, if it has one
 *     kind      which engine it runs on: js/arcade.js or js/puzzle.js
 *     tags      its kinds on the homepage, the main one first (TAGS in js/launcher.js)
 *     wip       still behind the "in development" notice
 *     released  first GitHub Pages deployment that listed it, also as WIP; the number is that deployment's
 *               https://api.github.com/repos/boshow88/gamebox/deployments?environment=github-pages
 */
(function (root, factory) {
    const catalog = factory();
    if (typeof module === 'object' && module.exports) module.exports = catalog;
    else root.GameBoxCatalog = catalog;
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const GAMES = [
        { id: 'queens', name: 'Queens', color: '#b341d1', icon: 'crown', kind: 'puzzle',
            tags: ['logic'], released: '2026-10-13T19:04:53Z' }, // 7047513571
        { id: 'prime-zuma', name: 'Prime Zuma', zh: '質數祖瑪', color: '#f97316', icon: 'coins', kind: 'arcade',
            tags: ['action'], released: '2026-10-22T17:07:18Z' }, // 7258533583
        { id: 'sudoku', name: 'Sudoku', color: '#2e7d32', icon: 'grid-3x3', kind: 'puzzle',
            tags: ['logic'], released: '2026-10-13T19:04:53Z' }, // 7047513571
        { id: 'darts', name: 'Darts', zh: '飛鏢', color: '#22c55e', icon: 'darts', kind: 'arcade',
            tags: ['action', 'multi'], released: '2026-11-02T14:58:58Z' }, // 7495387700
        { id: 'beam', name: 'Beam', zh: '追光', color: '#22d3ee', icon: 'zap', kind: 'arcade',
            tags: ['casual', 'multi'], released: '2026-10-16T04:28:51Z' }, // 7110902152
        { id: 'zip', name: 'Zip', color: '#3b82f6', icon: 'route', kind: 'puzzle',
            tags: ['logic'], released: '2026-10-13T19:04:53Z' }, // 7047513571
        { id: 'rune-stones', name: 'Rune Stones', zh: '盧恩符石', color: '#86cfc6', icon: 'stone', kind: 'arcade',
            tags: ['casual', 'multi'], released: '2026-10-13T19:04:53Z' }, // 7047513571
        { id: 'bullet-storm', name: 'Bullet Storm', zh: '彈幕風暴', color: '#a78bfa', icon: 'target', kind: 'arcade',
            tags: ['action'], released: '2026-10-13T19:04:53Z' }, // 7047513571
        { id: 'colour-ladder', name: 'Colour Ladder', zh: '彩球梯', color: '#f472b6', icon: 'ladder', kind: 'arcade',
            tags: ['action'], released: '2026-10-13T19:04:53Z' }, // 7047513571
        { id: 'guards', name: 'Guards', color: '#4f46e5', icon: 'user', kind: 'puzzle',
            tags: ['logic'], released: '2026-10-13T19:04:53Z' }, // 7047513571
        { id: 'hashi', name: 'Hashi', color: '#8a5a2c', icon: 'graph-star', kind: 'puzzle',
            tags: ['logic'], released: '2026-10-13T19:04:53Z' }, // 7047513571
        { id: 'impressions', card: 'memory', name: 'Impressions', zh: '印象派', color: '#d7b98e', icon: 'blend', kind: 'arcade',
            tags: ['casual', 'multi'], wip: true, released: '2026-11-18T18:07:36Z' }, // 7891917714
        { id: 'night-market', name: 'Night Market Dash', zh: '夜市逃亡', color: '#ff8a3d', icon: 'cat', kind: 'arcade',
            tags: ['action'], wip: true, released: '2026-12-16T11:07:08Z' }, // 8597616351
        { id: 'nonogram', name: 'Nonogram', color: '#7c3aed', icon: 'image', kind: 'puzzle',
            tags: ['logic'], released: '2026-10-13T19:04:53Z' }, // 7047513571
        { id: 'patches', name: 'Patches', color: '#e5484d', icon: 'layout-template-ccw', kind: 'puzzle',
            tags: ['logic'], released: '2026-10-13T19:04:53Z' }, // 7047513571
        { id: 'sleigh', name: 'Sleigh Express', zh: '雪橇快遞', color: '#ef5b5b', icon: 'gift', kind: 'arcade',
            tags: ['action'], released: '2026-12-23T19:37:35Z' }, // 8801555846
        { id: 'sumbreak', card: 'fuse', name: 'Sumbreak', color: '#0d9488', icon: 'combine', kind: 'puzzle',
            tags: ['logic'], released: '2026-11-26T18:01:05Z' }, // 8092636693
        { id: 'tangle', name: 'Tangle', color: '#65bcaf', icon: 'tangle', kind: 'arcade',
            tags: ['casual'], released: '2026-12-03T15:14:25Z' }, // 8260144124
        { id: 'tango', name: 'Tango', color: '#f5a623', icon: 'sun-moon-balance', kind: 'puzzle',
            tags: ['logic'], released: '2026-10-13T19:04:53Z' }, // 7047513571
        { id: 'trash-toss', name: 'Trash Toss', zh: '丟垃圾', color: '#92969e', icon: 'trash-2', kind: 'arcade',
            tags: ['action', 'multi'], wip: true, released: '2026-11-15T19:43:22Z' }, // 7808864933
        { id: 'unshackle', name: 'Unshackle', zh: '枷鎖', color: '#b5684e', icon: 'unlink', kind: 'puzzle',
            tags: ['casual'], released: '2026-10-23T14:39:05Z' }, // 7280984095
    ];

    // Lucide where one fits (https://lucide.dev). The page of a game draws the same icon from the
    // table of its engine; tools/analytics/check.cjs compares them.
    const ICONS = {
        // Three interwoven loops, shared by the launcher, game and dashboard.
        tangle: '<path d="M7.6 7.5C9 1.5 15 1.5 16.4 7.5C17.1 10.8 16.3 14.1 14.4 16.2"/><path transform="rotate(120 12 13.5)" d="M7.6 7.5C9 1.5 15 1.5 16.4 7.5C17.1 10.8 16.3 14.1 14.4 16.2"/><path transform="rotate(240 12 13.5)" d="M7.6 7.5C9 1.5 15 1.5 16.4 7.5C17.1 10.8 16.3 14.1 14.4 16.2"/>',
        'trash-2': '<path d="M4 7h16M9 3h6l1 4H8l1-4Zm-3 4 1 14h10l1-14M10 10v7m4-7v7"/>',
        // custom: two rounded links separating along a diagonal.
        unlink: '<path d="m9 15-2 2a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 8a3.5 3.5 0 0 0 5 0l4-4a3.5 3.5 0 0 0-5-5l-2 2M9 3v2m-6 0 2 2m14 10 2 2m-6 0v2"/>',
        ladder: '<path d="M8 3v18"/><path d="M16 3v18"/><path d="M8 8h8"/><path d="M8 13h8"/><path d="M8 18h8"/>',
        // lucide: gift.
        gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>',
        target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
        // lucide: blend.
        blend: '<circle cx="15" cy="9" r="7"/><circle cx="9" cy="15" r="7"/>',
        // custom: a dartboard (two rings + pip) with a dart arriving from the top-right
        darts: '<circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="3.5"/><circle cx="11" cy="13" r="0.5"/><path d="m11 13 9-9"/><path d="M21 4h-3m3 0v3"/>',
        stone: '<path d="M11.264 2.205A4 4 0 0 0 6.42 4.211l-4 8a4 4 0 0 0 1.359 5.117l6 4a4 4 0 0 0 4.438 0l6-4a4 4 0 0 0 1.576-4.592l-2-6a4 4 0 0 0-2.53-2.53z"/><path d="M11.99 22 14 12l7.822 3.184"/><path d="M14 12 8.47 2.302"/>',
        // lucide: graph-star (Hashi)
        'graph-star': '<path d="m12.342 9.316 1.764-3.527"/><path d="m12.59 14.545 2.35 3.759"/><path d="m13.982 12.332 4.03.447"/><path d="M5.414 17.586 8.88 14.12"/><path d="M9.025 9.742 5.317 5.505"/><circle cx="11" cy="12" r="3"/><circle cx="15" cy="4" r="2"/><circle cx="16" cy="20" r="2"/><circle cx="20" cy="13" r="2"/><circle cx="4" cy="19" r="2"/><circle cx="4" cy="4" r="2"/>',
        // lucide: layout-template, rotated 90° counter-clockwise (Patches)
        'layout-template-ccw': '<g transform="rotate(-90 12 12)"><rect width="18" height="7" x="3" y="3" rx="1"/><rect width="9" height="7" x="3" y="14" rx="1"/><rect width="5" height="7" x="16" y="14" rx="1"/></g>',
        // custom: lucide sun rays around a lucide moon crescent at the centre (Tango)
        'sun-moon-balance': '<path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/><g transform="translate(6 6) scale(0.5)" stroke-width="4"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/></g>',
        'grid-3x3': '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/><path d="M15 3v18"/>',
        route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
        user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
        image: '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
        crown: '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
        // lucide: cat (modified) — two forehead stripes, like the runner (Night Market Dash)
        cat: '<path d="M12 5c.67 0 1.35.09 2 .26 1.78-2 5.03-2.84 6.42-2.26 1.4.58-.42 7-.42 7 .57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3-9-7.56c0-1.25.5-2.4 1-3.44 0 0-1.89-6.42-.5-7 1.39-.58 4.72.23 6.5 2.23A9.04 9.04 0 0 1 12 5Z"/><path d="M10 5.3v3"/><path d="M14 5.3v3"/><path d="M8 13.5v.5"/><path d="M16 13.5v.5"/><path d="M11.25 16.25h1.5L12 17l-.75-.75Z"/>',
        zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
        // lucide: combine (Sumbreak)
        combine: '<path d="M14 3a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1"/><path d="M19 3a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1"/><path d="m7 15 3 3"/><path d="m7 21 3-3H5a2 2 0 0 1-2-2v-2"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="3" width="7" height="7" rx="1"/>',
        // lucide: coins (modified) — front coin "2", back coin "3" (Prime Zuma)
        coins: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M6.3 7.1Q6.3 5.8 8 5.8 9.7 5.8 9.7 7.3 9.7 8.6 6.3 10.2L9.8 10.2"/><g transform="rotate(12 16.3 16)"><path d="M14.8 14.1Q16 13.3 17.2 14.3 18 15.2 16.2 16.1 18 17 17.1 18 15.9 18.8 14.7 17.9"/></g>',
    };

    // These take either id.
    const find = id => GAMES.find(game => game.id === id || game.card === id);
    const pageOf = id => find(id)?.id || id;
    const name = (id, zh) => { const game = find(id); return game ? (zh && game.zh) || game.name : id; };

    function iconSvg(name) {
        const inner = ICONS[name];
        if (!inner) return '';
        return '<svg class="icon" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor"'
            + ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
    }

    return { GAMES, ICONS, find, pageOf, name, iconSvg };
});
