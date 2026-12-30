// Which checks have to do with a set of changed files, for `run.mjs --changed`: a few
// minutes while working on a game. GitHub still runs every check on every push.
//
// Nothing is listed by hand. A check belongs to a game when its source, or a tools/ file it
// loads, names that game or goes through all of games/; and to a tools/ file when it loads it.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHECKS } from './checks.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const isFile = file => fs.existsSync(path.join(root, file)) && fs.statSync(path.join(root, file)).isFile();
const GAMES = fs.readdirSync(path.join(root, 'games')).filter(file => file.endsWith('.html')).map(file => file.slice(0, -5));
const PAGES = new Map(GAMES.map(game => [game, read(`games/${game}.html`)]));
const names = (text, word) => new RegExp('(?<![\\w-])' + word.replace(/[.]/g, '\\.') + '(?![\\w-])').test(text);
export const EMULATED = ['firestore', 'database', 'analytics'];

/** Files changed since `base` (default: where this branch left main), committed or not. */
export function changedFiles(base) {
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
    const from = base || git('merge-base', 'HEAD', 'origin/main')[0];
    return [...new Set([...git('diff', '--name-only', from), ...git('ls-files', '--others', '--exclude-standard')])];
}

function loaded(file, all = new Set()) {   // a tools/ script and everything in tools/ it loads
    if (all.has(file)) return all;
    all.add(file);
    for (const [, target] of read(file).matchAll(/['"`](\.\.?\/[\w./-]+)['"`]/g)) {
        const near = path.posix.join(path.posix.dirname(file), target);
        const found = ['', '.js', '.cjs', '.mjs'].map(end => near + end).find(isFile);
        if (found?.startsWith('tools/') && /js$/.test(found)) loaded(found, all);
    }
    return all;
}

// Files a page loads: its scripts, styles and modules, not its comments.
const LOADS = new Map(GAMES.map(game => [game, [...PAGES.get(game).matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1].split('?')[0]).join('\n')]));
const ownedBy = check => GAMES.filter(game => check.cmd[0].split(/[/.]/).some(part => part === game || part.startsWith(game + '-')));

// The files that load a script or style, and those that load them (net.js loads rooms.mjs).
const SCRIPTS = fs.readdirSync(path.join(root, 'js'), { recursive: true }).map(file => 'js/' + file.split(path.sep).join('/')).filter(file => /js$/.test(file)).map(file => [file, read(file)]);
function users(file, all = new Set()) {
    if (all.has(file)) return all;
    all.add(file);
    const quoted = new RegExp('[\'"`/]' + path.basename(file).replace(/[.]/g, '\\.') + '[\'"`?]');
    for (const [name, text] of SCRIPTS) if (quoted.test(text)) users(name, all);
    return all;
}
const HOME = [...read('index.html').matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1].split('?')[0]).join('\n');

// js/games/beam-lobby.js, css/darts.css, js/generators/zip.js: one game's own. Others belong to
// the pages that load them.
function gamesOf(file) {
    const parts = file.replace(/\.\w+$/, '').split('/');
    const own = GAMES.filter(game => parts.some(part => part === game || part.startsWith(game + '-'))).sort((a, b) => b.length - a.length)[0];
    return own ? [own] : GAMES.filter(game => names(LOADS.get(game), path.basename(file)));
}

export function related(files) {
    const site = files.filter(file => !/\.md$|^docs\/|^tools\/|^\.github\//.test(file)), tools = files.filter(file => file.startsWith('tools/'));
    const touched = [...new Set(site.flatMap(file => [...users(file)]))], games = new Set(touched.flatMap(gamesOf));
    const words = [...touched.map(file => path.basename(file)), ...(touched.some(file => file === 'index.html' || names(HOME, path.basename(file)) && !gamesOf(file).length) ? ['index.html'] : [])];
    const chosen = [];
    for (const check of CHECKS.filter(check => !EMULATED.includes(check.group))) {
        const own = loaded(check.cmd[0]), text = [...own].map(file => file + '\n' + read(file)).join('\n');
        const everyGame = /readdirSync\([^)]*['"]games['"]/.test(text);
        const owners = ownedBy(check), mine = [...games].filter(game => owners.length ? owners.includes(game) : everyGame || names(text, game));   // another game's check may mention this one
        const named = !owners.length && words.some(word => names(text, word));
        const rules = check.cmd[0] === 'tools/ci/check-rules.mjs' && (tools.length || site.length);   // reads every script in tools/, new ones too; under a second
        if (!mine.length && !named && !rules && !tools.some(file => own.has(file))) continue;
        // The game's own checks first, then those of all games, then those that only mention it.
        const rank = rules || tools.includes(check.cmd[0]) || [...games].some(game => owners.includes(game) || check.cmd.some(word => word.startsWith('--' + game))) ? 0 : everyGame ? 1 : 2;
        chosen.push({ ...check, rank, games: mine });
    }
    // A check that goes game by game does only these games, unless it or half the games changed.
    const narrow = chosen.filter(check => check.perGame), few = games.size && games.size < 6 && !narrow.some(check => tools.includes(check.cmd[0]));
    const once = narrow.filter((check, i) => narrow.findIndex(other => other.cmd[0] === check.cmd[0]) === i);   // its parts become one
    const result = few ? [...chosen.filter(check => !check.perGame),
        ...once.map(check => ({ ...check, cmd: [...check.cmd.slice(0, check.cmd.indexOf('--part')), ...games], ms: 15000 * games.size }))] : chosen;
    return { games: [...games], checks: result.sort((a, b) => a.rank - b.rank || a.ms - b.ms) };
}
