// Rules for the checks themselves. Each one stops a mistake that turned GitHub red without
// any game being wrong (docs/CI.md, "Checks that can be trusted").
//   node tools/ci/check-rules.mjs            fails on a broken rule
//   node tools/ci/check-rules.mjs --lower    after removing fixed waits: write down the lower numbers
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CHECKS, EXCLUDED, UNSTABLE } from './checks.mjs';
import { related } from './related.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
// Their own server is what they are about: the host's caching, the files of an older commit, Night Market's own tools.
const SERVERS = ['tools/helpers/site-server.js', 'tools/update-browser-check.js', 'tools/trash-toss/performance-check.js', 'tools/night-market/perf/lib.js', 'tools/night-market/traffic/light-page.js', 'tools/ci/check-rules.mjs'];
const LIST = 'tools/ci/fixed-waits.json';
const HOW = 'const page = await openChrome({ bin }) or startChrome() from tools/helpers/chrome.js';

// name and source of every script in tools/ -> what is wrong with them
export function broken(files, allowed = {}) {
    const wrong = [];
    for (const [file, source] of files) {
        const lines = source.split('\n'), at = i => `${file}:${i + 1}`;
        // One way to start Chrome. 16 files each started their own; when Chrome began to need
        // a flag for WebGL, the one that lacked it failed 59 runs.
        if (file !== 'tools/helpers/chrome.js') lines.forEach((line, i) => {
            if (/['"`]--(headless|remote-debugging-port|user-data-dir)/.test(line)) wrong.push(`${at(i)} starts its own Chrome. Use ${HOW}; a flag every check needs goes in there.`);
        });
        // One way to talk to it. Thirteen files each had their own; most waited for ever once Chrome was gone.
        if (file !== 'tools/helpers/chrome.js') lines.forEach((line, i) => {
            if (/\bnew WebSocket\(/.test(line)) wrong.push(`${at(i)} has its own DevTools connection. Use chrome.connect(), chrome.connectPage() or connect() from tools/helpers/chrome.js.`);
        });
        // One way to tell Chrome's path from a game's name. Looking for "/" misses a Windows path: two
        // checks took it for a game, so one waited 15 minutes for a Chrome that is not there.
        if (file !== 'tools/ci/check-rules.mjs') lines.forEach((line, i) => {
            if (/\bargs\b.*\.(includes|startsWith)\(['"`]\/['"`]\)/.test(line)) wrong.push(`${at(i)} looks for "/" to find Chrome's path, which Windows writes with "\\". Use isPath() from tools/helpers/chrome.js.`);
        });
        // One way to serve the site. 24 files each had their own list of file types.
        if (!SERVERS.includes(file)) lines.forEach((line, i) => {
            if (/\bcreateServer\(/.test(line)) wrong.push(`${at(i)} starts its own web server. Use serveSite() from tools/helpers/site-server.js; its answer() and edit() take what the check needs different.`);
        });
        // One way to wait. A wait written by hand gives up after a time that a slow machine
        // exceeds, and says "timed out" without saying what the page was doing.
        if (!['tools/helpers/chrome.js', 'tools/helpers/page-actions.js', 'tools/ci/check-rules.mjs'].includes(file)) lines.forEach((line, i) => {
            const loop = /if ?\((await |test\()[^;]*\) ?\{? ?(return|break)\b.*\b(wait|sleep|pause)\(/.test(line);
            if ((loop || /(function|const|let|var)\s+(until|waitFor|waitUntil)\b/.test(line)) && !/pageActions|waitUntil\(|page\.until|p\.until|IN_PAGE_UNTIL|require\(/.test(line) && !/\/\/ by hand: \S/.test(line)) {
                wrong.push(`${at(i)} waits in its own way. Use page.until(expression, what), until() from tools/helpers/page-actions.js, or \${IN_PAGE_UNTIL} in a page's script.`);
            }
        });
        // No new fixed waits: 100 ms is enough here and too short on a busy machine.
        const fixed = lines.flatMap((line, i) => (/\b(pause|sleep|wait|delay)\(\d+\)/.test(line) && !/\/\/ on purpose: \S/.test(line) ? [i] : []));
        if (fixed.length > (allowed[file] || 0)) {
            wrong.push(`${file} waits a fixed time in ${fixed.length} lines (${fixed.slice(0, 8).map(i => i + 1).join(', ')}${fixed.length > 8 ? ', …' : ''}); ${allowed[file] || 0} are allowed. `
                + 'Wait for what should happen: page.until(expression, what). If the time itself is what is tested, end the line with "// on purpose: why".');
        }
        // A long wait on purpose always meant "until the game has got that far", which a busy
        // machine reaches later: 11 s of waiting were 6 s of play.
        lines.forEach((line, i) => {
            const long = /\b(pause|sleep|wait|delay)\((\d+)\).*\/\/ on purpose: \S/.exec(line);
            if (long && long[2] > 2000) wrong.push(`${at(i)} waits ${long[2]} ms for the game to get somewhere. Let the page count it and wait for that: page.until('window.__played >= 10'), as in tools/restart-browser-check.js.`);
        });
    }
    return wrong;
}
// Checks off the must-pass list: named exactly, with a reason, and for three weeks at most.
export function badExcuses(list, names) {
    return list.flatMap(({ check, since, until, why }) => {
        const days = (new Date(until) - new Date(since)) / 864e5;
        return [!names.includes(check) && 'is no check in CHECKS (write its command without $CHROME)', !(days > 0 && days <= 21) && 'needs since and until, at most 21 days apart',
            !(why && why.length > 9) && 'needs a why'].filter(Boolean).map(problem => `UNSTABLE in tools/ci/checks.mjs: ${check} ${problem}.`);
    });
}
// Methods the real arcade shell has.
export function shellMethods(source) {
    const literal = source.match(/const shell = \{([\s\S]*?)\n {8}\};/)[1];
    return [...new Set([...[...literal.matchAll(/^ {12}(?:get )?(\w+)/gm)].map(m => m[1]), ...[...source.matchAll(/^ {8}shell\.(\w+) = /gm)].map(m => m[1])])];
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
    const names = [];
    (function walk(folder) {
        for (const entry of fs.readdirSync(path.join(root, folder), { withFileTypes: true })) {
            if (entry.name === 'node_modules') continue;
            if (entry.isDirectory()) walk(folder + '/' + entry.name); else if (/\.(js|cjs|mjs)$/.test(entry.name)) names.push(folder + '/' + entry.name);
        }
    })('tools');
    const files = names.sort().map(name => [name, read(name)]);
    const allowed = fs.existsSync(path.join(root, LIST)) ? JSON.parse(read(LIST)) : null;
    if (process.argv.includes('--lower')) {
        const now = Object.fromEntries(files.map(([name, source]) => [name, source.split('\n').filter(line => /\b(pause|sleep|wait|delay)\(\d+\)/.test(line) && !/\/\/ on purpose: \S/.test(line)).length])
            .map(([name, count]) => [name, allowed ? Math.min(count, allowed[name] || 0) : count]).filter(([, count]) => count));
        fs.writeFileSync(path.join(root, LIST), JSON.stringify(now, null, 4) + '\n');
        console.log(`${LIST}: ${Object.values(now).reduce((a, b) => a + b, 0)} fixed waits in ${Object.keys(now).length} files`);
        process.exit(0);
    }
    const wrong = broken(files, allowed || {});
    wrong.push(...badExcuses(UNSTABLE, CHECKS.map(c => c.cmd.filter(a => a !== '$CHROME').join(' '))));
    // A check nobody runs says nothing: three were written and never listed. One that another check starts is listed there.
    const run = new Set(CHECKS.flatMap(c => c.cmd)), left = Object.keys(EXCLUDED).map(key => key.split(' ')[0]);
    for (const name of names) if (/-(check|audit)\.[cm]?js$/.test(name) && !run.has(name) && !left.includes(name) && !files.some(([file, source]) => run.has(file) && source.includes(path.basename(name))))
        wrong.push(`${name} is run by nothing. List it in CHECKS in tools/ci/checks.mjs, or in EXCLUDED with the reason.`);
    // Pages that work for nothing heat phones, and nobody sees it on a computer.
    const quiet = CHECKS.filter(c => c.cmd[0] === 'tools/quiet-check.js');
    if (quiet.length !== Number(quiet[0]?.cmd.at(-1).split('/')[1])) wrong.push('tools/ci/checks.mjs must run every part of tools/quiet-check.js.');
    if (UNSTABLE.some(entry => entry.check.startsWith('tools/quiet-check.js'))) wrong.push('tools/quiet-check.js may not be excused in UNSTABLE: make the page it names stop working for nothing.');
    const stub = createRequire(import.meta.url)('../helpers/shell-stub.js')(), missing = shellMethods(read('js/arcade.js')).filter(name => !(name in stub));
    if (missing.length) wrong.push(`tools/helpers/shell-stub.js lacks ${missing.join(', ')}, which the shell in js/arcade.js has. Add it there; every check that stands in for the shell uses that file.`);
    // `run.mjs --changed` is for people at work, so no run on GitHub would notice that it broke.
    const picked = spawnSync(process.execPath, [fileURLToPath(new URL('./run.mjs', import.meta.url)), '--files', 'js/games/zip.js', '--minutes', '0'], { encoding: 'utf8' });
    if (picked.status !== 0 || !/games: zip\./.test(picked.stdout)) wrong.push('run.mjs --changed does not work: ' + (picked.stderr || picked.stdout).trim());
    for (const [file, check] of [['js/games/sleigh/game.js', 'tools/sleigh/rules-check.js'], ['js/arcade.js', 'tools/rune-room-check.js'], ['js/launcher.js', 'tools/launcher-state-browser-check.js'], ['js/games/zip.js', 'tools/quiet-check.js'], ['js/games/zip.js', 'tools/restart-browser-check.js']])
        if (!related([file]).checks.some(c => c.cmd[0] === check)) wrong.push(`related.mjs: a change to ${file} no longer picks ${check}`);
    if (wrong.length) { console.error(wrong.map(text => 'Error: ' + text).join('\n')); process.exit(1); }
    console.log(`PASS: ${files.length} scripts start Chrome and wait the shared way; the stand-in shell matches js/arcade.js`);
}
