#!/usr/bin/env node
// Run a group of checks from tools/ci/checks.mjs, several at a time.
//
//   node tools/ci/run.mjs --group node [--shard 2/3] [--jobs 4] [--chrome /usr/bin/google-chrome]
//   node tools/ci/run.mjs --only darts,rooms         # the checks whose name has one of these, any group but emulators
//   node tools/ci/run.mjs --group browser --slow     # the same with every page slowed four times
//   node tools/ci/run.mjs --list                     # print each group's size and total time
//
// --slow finds checks that only pass on a fast machine; a new or changed browser check must
// pass it. On GitHub --slow-changed <commit> does that by itself: browser checks whose own
// file changed since that commit run once more, slowed.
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
import { CHECKS } from './checks.mjs';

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

const only = opt('only'), group = only ? 'chosen' : opt('group');
if (!group) { console.error('Usage: run.mjs --group <name> [--shard k/n] [--jobs n] [--chrome path]'); process.exit(2); }
const [k, n] = (opt('shard', '1/1')).split('/').map(Number);
const jobs = Number(opt('jobs', 0)) || os.availableParallelism?.() || os.cpus().length;
const chrome = opt('chrome', process.env.CHROME || '/usr/bin/google-chrome');
const timeoutMs = Number(opt('timeout', 15 * 60 * 1000));

let inGroup = CHECKS.filter(c => (only ? ['node', 'browser'].includes(c.group) && only.split(',').some(part => label(c).includes(part)) : c.group === group));
if (!inGroup.length) { console.error(only ? `No check is named like "${only}"` : `No checks in group "${group}"`); process.exit(2); }
const SLOWED = 4, usesChrome = c => c.group === 'browser';
if (argv.includes('--slow')) inGroup = inGroup.map(c => (usesChrome(c) ? { ...c, slow: true, ms: c.ms * 2 } : c));
if (opt('slow-changed')) {
    let changed = [];
    try { changed = execFileSync('git', ['diff', '--name-only', opt('slow-changed'), 'HEAD', '--', 'tools'], { cwd: root, encoding: 'utf8' }).split('\n'); }
    catch { console.log('The commit before this push is not here; no check runs slowed.'); }
    inGroup.push(...inGroup.filter(c => usesChrome(c) && changed.includes(c.cmd[0])).map(c => ({ ...c, slow: true, ms: c.ms * 2 })));
}
const mine = plan(inGroup, n)[k - 1].checks;
fs.mkdirSync(path.join(root, '.cache'), { recursive: true });   // several checks keep scratch files there

if (mine.some(usesChrome)) {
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
console.log(`Group ${group}, shard ${k}/${n}: ${mine.length} checks, ${jobs} at a time`);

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
    const text = [...said, ...tail, `exited with ${r.code}`].join('\n');
    return text.slice(0, 3000).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

const queue = [...mine], results = [];
async function worker() {
    for (let c = queue.shift(); c; c = queue.shift()) {
        const r = await run(c); results.push(r);
        const status = r.ok ? 'PASS' : 'FAIL';
        const head = `${status}  ${label(c)}  (${(r.ms / 1000).toFixed(1)}s)`;
        if (onCI) console.log(`::group::${head}`); else console.log(head);
        // Speeds a check wrote down (measured() in tools/helpers/page-actions.js): shown, never judged.
        r.speeds = r.out.split('\n').filter(line => line.startsWith('MEASURED ')).map(line => line.slice(9));
        if (!onCI && r.ok) for (const speed of r.speeds) console.log('      ' + speed);
        if (onCI || !r.ok) process.stdout.write(r.out.endsWith('\n') || !r.out ? r.out : r.out + '\n');
        if (onCI) console.log('::endgroup::');
        if (onCI && !r.ok) console.log(`::error title=${label(c)}::${annotation(r)}`);
    }
}
await Promise.all(Array.from({ length: Math.min(jobs, mine.length) }, worker));

const failed = results.filter(r => !r.ok);
const tally = `${results.length - failed.length} passed` + (failed.length ? `, ${failed.length} failed` : '');
results.sort((a, b) => b.ms - a.ms);
const rows = results.map(r => `| ${r.ok ? '✅' : '❌'} | \`${label(r.check)}\` | ${(r.ms / 1000).toFixed(1)}s |`);
const summary = [`### ${group} ${k}/${n}: ${tally}`, '', '| | check | time |', '|---|---|---|', ...rows, '',
    ...results.filter(r => r.speeds.length).flatMap(r => [`Speeds in \`${label(r.check)}\` (for information, they decide nothing):`, '', ...r.speeds.map(speed => '- ' + speed), ''])].join('\n');
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');
console.log(`\n${tally}` + (failed.length ? `: ${failed.map(r => label(r.check)).join(', ')}` : ''));
process.exit(failed.length ? 1 : 0);
