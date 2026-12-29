#!/usr/bin/env node
// Reads a run on GitHub and says what to do about it. The checks workflow runs it last.
//   failed twice   was it this push, or was it red before: since which commit, how many runs
//                  in a row? From 23 to 27 December 2026 one check failed 59 runs in a row
//                  and each push took it for someone else's or for a hiccup.
//   unstable       failed, then passed on the same code. How often lately? From the third time
//                  in 30 runs it should come off the must-pass list until it is repaired.
//
//   node tools/ci/report.mjs [run id]     needs GITHUB_TOKEN, or `gh` signed in
//
// Without a run id: the newest finished run on main.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { UNSTABLE } from './checks.mjs';

const FAILED_BACK = 80, UNSTABLE_BACK = 30, TOO_OFTEN = 3;
const repo = process.env.GITHUB_REPOSITORY || 'boshow88/gamebox', onCI = !!process.env.GITHUB_ACTIONS;
const token = process.env.GITHUB_TOKEN || execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();
async function api(path) {
    const answer = await fetch((process.env.GITHUB_API_URL || 'https://api.github.com') + '/repos/' + repo + path, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' } });
    if (!answer.ok) throw Error(`GitHub answered ${answer.status} for ${path}`);
    return answer.json();
}

// What tools/ci/run.mjs wrote on the run's page: an error for each check that failed, a
// warning for each unstable one, titled with its command. A job that failed without an error
// (a package mirror, a machine) counts under its own name.
const reason = note => (note.message.split('\n').find(line => !/^(exited with|failed, )/.test(line)) || note.message).trim().slice(0, 300);
async function read(run, { unstable: wanted }) {
    const failed = new Map(), unstable = new Map();
    // A green run has nothing to say unless unstable checks are asked for.
    if (run.conclusion === 'success' && !wanted) return { failed, unstable };
    const { jobs } = await api(`/actions/runs/${run.id}/jobs?per_page=100`);
    await Promise.all(jobs.filter(job => job.conclusion === 'failure' || wanted && job.conclusion === 'success').map(async job => {
        const notes = (await api(`/check-runs/${job.id}/annotations?per_page=100`)).filter(note => note.title);
        const errors = notes.filter(note => note.annotation_level === 'failure');
        for (const note of errors) failed.set(note.title, reason(note));
        for (const note of notes) if (note.annotation_level === 'warning' && note.title.startsWith('tools/')) unstable.set(note.title, reason(note));
        if (job.conclusion === 'failure' && !errors.length) failed.set('job ' + job.name, 'no check failed in it: look at its setup steps');
    }));
    return { failed, unstable };
}

const chosen = process.argv[2] || process.env.GITHUB_RUN_ID;
const current = chosen ? await api('/actions/runs/' + chosen)
    : (await api('/actions/workflows/checks.yml/runs?branch=main&status=completed&per_page=1')).workflow_runs[0];
const { failed, unstable } = await read(current, { unstable: true });
const commit = run => `${run.head_sha.slice(0, 7)} "${run.display_title.slice(0, 60)}"`;
if (!failed.size && !unstable.size) { console.log(`Run ${current.id} (${commit(current)}): nothing failed, nothing unstable.`); process.exit(0); }

const earlier = (await api(`/actions/workflows/checks.yml/runs?branch=${encodeURIComponent(current.head_branch)}&per_page=${FAILED_BACK}&created=${encodeURIComponent('<' + current.created_at)}`))
    .workflow_runs.filter(run => ['success', 'failure'].includes(run.conclusion));
const history = earlier.map(run => ({ run, failed: new Map(), unstable: new Map() }));
const queue = history.map((entry, i) => ({ entry, unstable: unstable.size > 0 && i < UNSTABLE_BACK - 1 }));
await Promise.all(Array.from({ length: 10 }, async () => {   // ten runs asked at a time
    for (let next = queue.shift(); next; next = queue.shift()) Object.assign(next.entry, await read(next.entry.run, next));
}));

const lines = [...failed].map(([name, why]) => {
    const passed = history.findIndex(entry => !entry.failed.has(name));
    const inRow = (passed < 0 ? history.length : passed) + 1, before = history.filter(entry => entry.failed.has(name)).length;
    const last = passed < 0 ? '' : `; it last passed on ${commit(history[passed].run)}`;
    const text = inRow > 1 ? `has failed ${passed < 0 ? 'at least ' : ''}${inRow} runs in a row, since ${commit(history[inRow - 2].run)}${last}. It was broken before this push: fix it first`
        : before ? `passed on the run before, but has failed in ${before} of the ${history.length} earlier runs: it comes and goes, so look for something it does not wait for (run it with --slow)`
            : `is new: it never failed in the ${history.length} earlier runs${last}. Look at this push first`;
    return { kind: 'Failed', name, text, why };
});
const day = after => new Date(Date.now() + after * 864e5).toISOString().slice(0, 10);
for (const [name, why] of unstable) {
    if (failed.has(name)) continue;
    const recent = history.slice(0, UNSTABLE_BACK - 1), times = 1 + recent.filter(entry => entry.unstable.has(name) || entry.failed.has(name)).length;
    const check = name.replace(' (slowed)', ''), listed = UNSTABLE.find(entry => entry.check === check);
    const text = `failed once in ${times} of the last ${recent.length + 1} runs. ` + (listed && listed.until > day(0) ? `It is off the must-pass list and counts again from ${listed.until}`
        : times >= TOO_OFTEN ? `Too often: add { check: '${check}', since: '${day(0)}', until: '${day(14)}', why: '…' } to UNSTABLE in tools/ci/checks.mjs, and repair it by then`
            : 'Nothing to do yet; it may also be a game that really fails now and then, so read its error');
    lines.push({ kind: 'Unstable', name, text, why });
}
for (const { kind, name, text, why } of lines) {
    console.log(`${kind}: ${name} ${text}.\n    ${why}`);
    if (onCI) console.log(`::notice title=${kind} - ${name}::${(text + '. ' + why).replace(/%/g, '%25').replace(/\n/g, '%0A')}`);
}
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    ['### New or already broken?', '', ...lines.map(({ kind, name, text }) => `- ${kind}: \`${name}\` ${text}.`), ''].join('\n'));
