'use strict';

// Refresh the static launcher metadata after committing game changes.
// GitHub Pages serves the file as-is, so browsers can sort offline.
const { execFileSync } = require('node:child_process');
const { writeFileSync } = require('node:fs');
const { resolve } = require('node:path');

const root = resolve(__dirname, '..');
const games = require('../js/game-catalog.js').GAMES.map(game => game.id).sort();

// These site-wide commits touched game entry points for shell or telemetry work.
const siteMaintenance = new Set([
    'Add site analytics pilot and dashboard',
    'Revert "Add site analytics pilot and dashboard"',
    'Complete the local GameBox analytics dashboard',
    'Add GameBox home screen icon for iOS',
    'Parallel CI checks, one shared dialog component, shared shell core',
    'Smoother page entry: transitions, first-paint guards, dialog motion, faster boot',
    'Rename stale i18n keys to match current game names',
    'Popular counts: Sleigh Express, tabs left open, and refused statistics',
    'Monitoring: fairer visitor, return and play-time numbers; WebGL in the launcher check',
    'Games: ask before Restart, Reset or New Game throws progress away',
    'Point the Tango generator comment to its local rules',
    'Games: write scores and labels only when they change, and a check that pages come to rest',
    'Tangle: at rest it computes and draws nothing',
    'Games: the language is chosen on the homepage',
    'Announcements under a bell, on the homepage and in every game',
    'Safari and Firefox: a closing window fades instead of vanishing',
    'Launcher: records and account in the header, language follows the browser',
    // The order of the code, 2026-12-31: nothing a player sees changed (docs/site/architecture-review.html).
    'Each puzzle keeps its own texts in its own file',
    'The puzzle shell owns shared links, seeds, the progress bar and undo; eight games drop their copies',
    'One iOS double-tap guard for both shells',
    'One list of the games for the homepage, statistics, recap, announcements and checks',
    'Arcade shell: one stage and one staged choice; five canvas games drop their copies',
    'One wait for the online service; room errors told apart by code, not by their text',
    'Puzzle shell: one hint, one conflict display and one paint tool for the puzzles that share them',
    'Rune Stones: the rules and the computer rival are modules of their own, one set of rules for both sides',
    'Beam: its puzzles and its match rules are modules of their own, with a check that the same seed always gives the same puzzle',
    'Texts, functions and values that nothing used any more are gone',
    'Darts: the throw\'s physics is a module that the game, the CPU and the checks all call; the checks no longer patch the game to reach it',
    'Prime Zuma: how a field becomes a track is a module of its own, with a check over every field',
    'Darts: one set of seat rules for the lobby on this device and for a room, with a check; one place says which Cricket \'auto\' means',
    'Sleigh: where a hazard will be is worked out once, for the red marks and for the check\'s pilot; nights and sounds in files of their own, with a check for the nights',
    'Impressions: one set of seeded numbers, one way of changing settings for practice and rooms, and the single-count board in a view of its own like the other questions',
    'Trash Toss: the angle\'s range, the number of rounds, the penalty and the match score are the rules\' alone',
    'Docs: outdated sentences corrected, a glossary, three decisions written down',
    'Texts that stayed in the old language now follow a switch: Sumbreak\'s spoken line, the generating message, Darts\' default names',
    'Every game ends with the homepage\'s line: feedback box and language'
]);

// The combined release changed Trash Toss gameplay and added telemetry to the other games.
const trashTossRelease = 'Merge Trash Toss updates and admin analytics preview';

function lastUpdate(game) {
    const paths = [
        `games/${game}.html`,
        `css/${game}.css`,
        `js/games/${game}`,
        `js/games/${game}.js`,
        `:(glob)js/games/${game}-*.js`,
        `js/generators/${game}.js`
    ];
    const history = execFileSync('git', ['log', '--no-merges', '--format=%h%x09%aI%x09%s', '--', ...paths],
        { cwd: root, encoding: 'utf8' });
    const record = history.trimEnd().split('\n').map(line => line.split('\t', 3))
        .find(([, date, subject]) => date && !siteMaintenance.has(subject)
            && (subject !== trashTossRelease || game === 'trash-toss'));
    if (!record) throw new Error(`No committed game update found for ${game}`);
    const [commit, date] = record;
    return { commit, date: new Date(date).toISOString() };
}

const entries = games.map(game => {
    const { commit, date } = lastUpdate(game);
    return `    "./games/${game}.html": "${date}", // ${commit}`;
});
writeFileSync(resolve(root, 'js/game-update-dates.js'), [
    '// Generated by node tools/update-game-dates.cjs',
    'window.GameBoxGameUpdates = {',
    ...entries,
    '};',
    ''
].join('\n'));
