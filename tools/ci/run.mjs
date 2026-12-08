#!/usr/bin/env node
// Run a group of checks from tools/ci/checks.mjs, several at a time.
//
//   node tools/ci/run.mjs --group node [--shard 2/3] [--jobs 4] [--chrome /usr/bin/google-chrome]
//   node tools/ci/run.mjs --list            # print each group's size and total time
//
// --shard k/n splits the group across n machines: checks are dealt longest-first to
// whichever shard has the least total time so far, so shards finish together and the
// slowest check isn't stuck behind others. --jobs caps how many run at once on this
// machine (default: available cores). Output of each check is buffered and printed
// as one block when it finishes, so parallel logs don't interleave.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHECKS } from './checks.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : fallback; };
const onCI = !!process.env.GITHUB_ACTIONS;
const label = c => c.cmd.filter(a => a !== '$CHROME').join(' ');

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

const group = opt('group');
if (!group) { console.error('Usage: run.mjs --group <name> [--shard k/n] [--jobs n] [--chrome path]'); process.exit(2); }
const [k, n] = (opt('shard', '1/1')).split('/').map(Number);
const jobs = Number(opt('jobs', 0)) || os.availableParallelism?.() || os.cpus().length;
const chrome = opt('chrome', process.env.CHROME || '/usr/bin/google-chrome');
const timeoutMs = Number(opt('timeout', 15 * 60 * 1000));

const inGroup = CHECKS.filter(c => c.group === group);
if (!inGroup.length) { console.error(`No checks in group "${group}"`); process.exit(2); }
const mine = plan(inGroup, n)[k - 1].checks;
fs.mkdirSync(path.join(root, '.cache'), { recursive: true });   // several checks keep scratch files there

console.log(`Group ${group}, shard ${k}/${n}: ${mine.length} checks, ${jobs} at a time`);

function run(check) {
    return new Promise(resolve => {
        const args = check.cmd.map(a => (a === '$CHROME' ? chrome : a));
        const started = Date.now(); let out = '';
        const child = spawn(process.execPath, args, { cwd: root, env: process.env });
        child.stdout.on('data', d => { out += d; });
        child.stderr.on('data', d => { out += d; });
        const timer = setTimeout(() => { out += `\n[ci] timed out after ${timeoutMs / 1000}s\n`; child.kill('SIGKILL'); }, timeoutMs);
        child.on('close', (code, signal) => {
            clearTimeout(timer);
            resolve({ check, ok: code === 0, code: code ?? signal, ms: Date.now() - started, out });
        });
        child.on('error', err => { clearTimeout(timer); resolve({ check, ok: false, code: 'spawn', ms: Date.now() - started, out: out + String(err) }); });
    });
}

const queue = [...mine], results = [];
async function worker() {
    for (let c = queue.shift(); c; c = queue.shift()) {
        const r = await run(c); results.push(r);
        const status = r.ok ? 'PASS' : r.check.quarantined ? 'FAIL (quarantined)' : 'FAIL';
        const head = `${status}  ${label(c)}  (${(r.ms / 1000).toFixed(1)}s)`;
        if (onCI) console.log(`::group::${head}`); else console.log(head);
        if (onCI || !r.ok) process.stdout.write(r.out.endsWith('\n') || !r.out ? r.out : r.out + '\n');
        if (onCI) console.log('::endgroup::');
        if (onCI && !r.ok && !c.quarantined) console.log(`::error title=${label(c)}::exited with ${r.code}; expand its log group above`);
        if (onCI && !r.ok && c.quarantined) console.log(`::warning title=${label(c)}::quarantined check still failing`);
        if (onCI && r.ok && c.quarantined) console.log(`::notice title=${label(c)}::quarantined check now passes; drop its quarantine flag in tools/ci/checks.mjs`);
    }
}
await Promise.all(Array.from({ length: Math.min(jobs, mine.length) }, worker));

const failed = results.filter(r => !r.ok && !r.check.quarantined);
const passed = results.filter(r => r.ok).length, known = results.length - passed - failed.length;
const tally = `${passed} passed` + (failed.length ? `, ${failed.length} failed` : '') + (known ? `, ${known} quarantined still failing` : '');
results.sort((a, b) => b.ms - a.ms);
const rows = results.map(r => `| ${r.ok ? '✅' : r.check.quarantined ? '⚠️' : '❌'} | \`${label(r.check)}\` | ${(r.ms / 1000).toFixed(1)}s |`);
const summary = [`### ${group} ${k}/${n}: ${tally}`, '', '| | check | time |', '|---|---|---|', ...rows, ''].join('\n');
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');
console.log(`\n${tally}` + (failed.length ? `: ${failed.map(r => label(r.check)).join(', ')}` : ''));
process.exit(failed.length ? 1 : 0);
