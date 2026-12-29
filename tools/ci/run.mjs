#!/usr/bin/env node
// Run a group of checks from tools/ci/checks.mjs, several at a time.
//
//   node tools/ci/run.mjs --changed                  # while working: only what your changes touch, minutes
//   node tools/ci/run.mjs --group node [--shard 2/3] [--jobs 4] [--chrome /usr/bin/google-chrome]
//   node tools/ci/run.mjs --only darts,rooms         # the checks whose name has one of these, any group but emulators
//   node tools/ci/run.mjs --group browser --slow     # the same with every page slowed four times
//   node tools/ci/run.mjs --list                     # print each group's size and total time
//
// --changed [commit] picks the checks that have to do with the files changed since that commit
// (default: since this branch left main), committed or not (tools/ci/related.mjs), and stops
// adding them after about --minutes 5. --files a,b asks about these files instead. It says what it left out. The full list is GitHub's job.
//
// --slow finds checks that only pass on a fast machine; a new or changed browser check must
// pass it. On GitHub --slow-changed <commit> does that by itself: browser checks whose own
// file changed since that commit run once more, slowed.
//
// A check that fails runs once more, after the others. Only failing twice counts: with 60
// browser checks, a one in 200 chance of a hiccup in each would turn every fourth push red.
// One that passes the second time is shown as UNSTABLE and counted by tools/ci/report.mjs,
// because it may also be a game that really fails now and then.
//
// Browser checks use the Chrome in chrome-version.txt, downloaded when missing (get-chrome.mjs);
// --chrome <path> uses another.
//
// Before browser checks it opens Chrome once and draws a little WebGL, so a Chrome that
// cannot says so in one line instead of failing some check in a way that looks like a game's fault.
//
// --shard k/n splits the group across n machines: checks are dealt longest-first to
// whichever shard has the least total time so far, so shards finish together and the
// slowest check isn't stuck behind others. --jobs caps how many run at once on this
// machine (default: available cores). Output of each check is buffered and printed
// as one block when it finishes, so parallel logs don't interleave.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { CHECKS, UNSTABLE } from './checks.mjs';
import { getChrome } from './get-chrome.mjs';
import { changedFiles, related } from './related.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : fallback; };
const onCI = !!process.env.GITHUB_ACTIONS;
const label = c => c.cmd.filter(a => a !== '$CHROME').join(' ') + (c.slow ? ' (slowed)' : '');

export function plan(checks, shards) {
    const bins = Array.from({ length: shards }, () => ({ total: 0, checks: [] }));
    [...checks].sort((a, b) => b.ms - a.ms || label(a).localeCompare(label(b))).forEach(c => {
        const bin = bins.reduce((best, b) => (b.total < best.total ? b : best));
        bin.checks.push(c); bin.total += c.ms;
    });
    return bins;
}

if (argv.includes('--list')) {
    const groups = [...new Set(CHECKS.map(c => c.group))];
    for (const g of groups) {
        const list = CHECKS.filter(c => c.group === g);
        console.log(`${g}: ${list.length} checks, ~${Math.round(list.reduce((s, c) => s + c.ms, 0) / 1000)}s total`);
    }
    process.exit(0);
}

const only = opt('only'), changed = argv.includes('--changed') || argv.includes('--files'), group = only || changed ? 'chosen' : opt('group');
if (!group) { console.error('Usage: run.mjs --group <name> [--shard k/n] [--jobs n] [--chrome path]'); process.exit(2); }
const [k, n] = (opt('shard', '1/1')).split('/').map(Number);
const jobs = Number(opt('jobs', 0)) || os.availableParallelism?.() || os.cpus().length;
const timeoutMs = Number(opt('timeout', 15 * 60 * 1000));

// While working here, browser checks and the others run side by side, and leave some of the machine free.
const BROWSERS = Number(opt('jobs', 3)), OTHERS = Math.max(1, Math.floor(os.cpus().length / 4));
let inGroup = changed ? pickRelated() : CHECKS.filter(c => (only ? ['node', 'browser'].includes(c.group) && only.split(',').some(part => label(c).includes(part)) : c.group === group));
if (!inGroup.length) { console.error(only ? `No check is named like "${only}"` : `No checks in group "${group}"`); process.exit(2); }
const SLOWED = 4, usesChrome = c => c.group === 'browser';
if (argv.includes('--slow')) inGroup = inGroup.map(c => (usesChrome(c) ? { ...c, slow: true, ms: c.ms * 2 } : c));
if (opt('slow-changed')) {
    let changed = [];
    try { changed = execFileSync('git', ['diff', '--name-only', opt('slow-changed'), 'HEAD', '--', 'tools'], { cwd: root, encoding: 'utf8' }).split('\n'); }
    catch { console.log('The commit before this push is not here; no check runs slowed.'); }
    inGroup.push(...inGroup.filter(c => usesChrome(c) && changed.includes(c.cmd[0])).map(c => ({ ...c, slow: true, ms: c.ms * 2 })));
}
function pickRelated() {
    const base = opt('changed'), files = opt('files')?.split(',') || changedFiles(base && !base.startsWith('--') ? base : undefined), { games, checks } = related(files);
    const minutes = Number(opt('minutes', 5)), limit = minutes * 60000;
    const time = list => {   // side by side, and never less than the longest one
        const sum = kind => list.filter(kind).reduce((total, c) => total + c.ms, 0);
        return Math.max(sum(usesChrome) / BROWSERS, sum(c => !usesChrome(c)) / OTHERS, ...list.map(c => c.ms), 0);
    };
    const taken = [], left = [];
    for (const c of checks) (time([...taken, c]) <= limit ? taken : left).push(c);
    console.log(`${files.length} changed files${games.length ? ', games: ' + games.join(', ') : ''}. ${taken.length} checks have to do with them, about ${Math.ceil(time(taken) / 60000)} min.`);
    if (left.length) console.log(`Left to GitHub, over ${minutes} minutes: ${left.map(label).join(', ')}`);
    if (!taken.length) { console.log('No check to run here.'); process.exit(0); }
    return taken;
}
const mine = plan(inGroup, n)[k - 1].checks;
fs.mkdirSync(path.join(root, '.cache'), { recursive: true });   // several checks keep scratch files there

let chrome = opt('chrome', process.env.CHROME);
if (mine.some(usesChrome)) {
    chrome ||= await getChrome();
    process.env.CHROME = chrome;   // for the checks that take no path
    const { openChrome } = createRequire(import.meta.url)('../helpers/chrome.js');
    for (const graphics of ['basic', 'angle']) {
        let said = '';
        try {
            const page = await openChrome({ bin: chrome, graphics });
            try {
                const version = (await page.send('Browser.getVersion')).product;
                const missing = await page.run(`['webgl', 'webgl2'].filter(kind => {
                    const gl = document.createElement('canvas').getContext(kind), dot = new Uint8Array(4);
                    if (!gl) return true;
                    gl.clearColor(0, 1, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
                    return dot[1] !== 255;
                }).join(' and ')`);
                if (missing) said = `${version} cannot draw ${missing} in '${graphics}' mode. This is the browser, not a game: see GRAPHICS in tools/helpers/chrome.js.`;
                else console.log(`${version}, '${graphics}' mode: WebGL works`);
            } finally { await page.close(); }
        } catch (error) { said = 'Chrome is not usable: ' + error.message; }
        if (said) { console.log(onCI ? '::error title=Chrome::' + said : said); process.exit(1); }
    }
}
console.log(group === 'chosen' ? `${mine.length} checks: ${BROWSERS} browsers and ${OTHERS} others at a time` : `Group ${group}, shard ${k}/${n}: ${mine.length} checks, ${jobs} at a time`);

const today = new Date().toISOString().slice(0, 10);
const excused = check => UNSTABLE.find(entry => label({ ...check, slow: false }) === entry.check && today < entry.until);
function run(check) {
    const limit = timeoutMs * (check.slow || argv.includes('--slow') ? 2 : 1);
    return new Promise(resolve => {
        const args = check.cmd.map(a => (a === '$CHROME' ? chrome : a));
        const started = Date.now(); let out = '';
        const child = spawn(process.execPath, args, { cwd: root, env: check.slow ? { ...process.env, GAMEBOX_SLOW: String(SLOWED) } : process.env });
        child.stdout.on('data', d => { out += d; });
        child.stderr.on('data', d => { out += d; });
        const timer = setTimeout(() => { out += `\n[ci] timed out after ${limit / 1000}s\n`; child.kill(); setTimeout(() => child.kill('SIGKILL'), 5000).unref(); }, limit);
        child.on('close', (code, signal) => {
            clearTimeout(timer);
            resolve({ check, ok: code === 0, code: code ?? signal, ms: Date.now() - started, out });
        });
        child.on('error', err => { clearTimeout(timer); resolve({ check, ok: false, code: 'spawn', ms: Date.now() - started, out: out + String(err) }); });
    });
}

// A failure's annotation begins with the line that names the error and carries the end of the
// output, so the reason shows on the run page and through the public API without the log.
function annotation(r) {
    const lines = r.out.split('\n').map(s => s.trimEnd()).filter(Boolean);
    const reason = lines.findIndex(line => /^\s*(FAIL\b|\w*Error\b)|\[ci\] timed out/.test(line));
    const said = reason < 0 ? [] : lines.slice(reason, reason + 3).map(line => line.slice(0, 600));
    const tail = lines.slice(-8).filter(line => !said.includes(line));
    return escaped([...said, ...tail, `exited with ${r.code}`].join('\n'));
}
function escaped(text) {
    return text.slice(0, 3000).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

const results = [], again = [];
const seconds = r => `(${(r.ms / 1000).toFixed(1)}s)`;
function show(status, r, open) {
    const head = `${status}  ${label(r.check)}  ${seconds(r)}`;
    if (onCI) console.log(`::group::${head}`); else console.log(head);
    // Speeds a check wrote down (measured() in tools/helpers/page-actions.js): shown, never judged.
    r.speeds = r.out.split('\n').filter(line => line.startsWith('MEASURED ')).map(line => line.slice(9));
    if (!onCI && !open) for (const speed of r.speeds) console.log('      ' + speed);
    if (onCI || open) process.stdout.write(r.out.endsWith('\n') || !r.out ? r.out : r.out + '\n');
    if (onCI) console.log('::endgroup::');
}
async function work(queue, workers, done) {
    await Promise.all(Array.from({ length: Math.min(workers, queue.length) }, async () => {
        for (let c = queue.shift(); c; c = queue.shift()) done(await run(c));
    }));
}
const lanes = group === 'chosen' ? [[mine.filter(usesChrome), BROWSERS], [mine.filter(c => !usesChrome(c)), OTHERS]] : [[[...mine], jobs]];
await Promise.all(lanes.map(([queue, workers]) => work(queue, workers, r => {
    if (r.ok) { r.status = 'PASS'; results.push(r); show('PASS', r); return; }
    const entry = excused(r.check);
    if (entry) {
        r.status = 'EXCUSED'; r.note = `failed, but is off the must-pass list until ${entry.until}: ${entry.why}`;
        results.push(r); show('EXCUSED', r, true);
        if (onCI) console.log(`::warning title=${label(r.check)}::${escaped(r.note + '\n')}${annotation(r)}`);
        return;
    }
    again.push(r); show('FAILED ONCE', r, true);
})));
if (again.length) {
    console.log(`\nOnce more: ${again.map(r => label(r.check)).join(', ')}`);
    // A few at a time on a quiet machine; many at once are no hiccup, so no time is spent on being gentle.
    await work(again.map(r => r.check), again.length > 3 ? jobs : 1, r => {
        const first = again.find(entry => entry.check === r.check);
        r.ms += first.ms; results.push(r);
        r.status = r.ok ? 'UNSTABLE' : 'FAIL';
        r.note = r.ok ? 'failed, then passed on the same code' : 'failed twice';
        show(r.status, r, !r.ok);
        if (!onCI) return;
        if (r.ok) console.log(`::warning title=${label(r.check)}::${escaped(r.note + '. The first time:\n')}${annotation(first)}`);
        else console.log(`::error title=${label(r.check)}::${annotation(r)}`);
    });
}

const having = status => results.filter(r => r.status === status), failed = having('FAIL');
const tally = [['PASS', 'passed'], ['UNSTABLE', 'unstable (passed the second time)'], ['EXCUSED', 'failed while off the must-pass list'], ['FAIL', 'failed twice']]
    .map(([status, words]) => [having(status), words]).filter(([list], i) => list.length || !i).map(([list, words]) => `${list.length} ${words}`).join(', ');
results.sort((a, b) => b.ms - a.ms);
const rows = results.map(r => `| ${{ PASS: '✅', FAIL: '❌' }[r.status] || '⚠️'} | \`${label(r.check)}\`${r.note ? ' ' + r.note : ''} | ${(r.ms / 1000).toFixed(1)}s |`);
const summary = [`### ${group} ${k}/${n}: ${tally}`, '', '| | check | time |', '|---|---|---|', ...rows, '',
    ...results.filter(r => r.speeds.length).flatMap(r => [`Speeds in \`${label(r.check)}\` (for information, they decide nothing):`, '', ...r.speeds.map(speed => '- ' + speed), ''])].join('\n');
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');
console.log(`\n${tally}` + ['FAIL', 'UNSTABLE', 'EXCUSED'].map(status => having(status).map(r => `\n  ${status}  ${label(r.check)}`).join('')).join(''));
process.exit(failed.length ? 1 : 0);
