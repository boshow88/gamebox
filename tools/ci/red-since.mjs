#!/usr/bin/env node
// Says, for every check that failed in a run on GitHub, whether this push broke it or it was
// already broken: since which commit, for how many runs in a row, or on and off. From 23 to 27 December
// 2026 one check failed 59 runs in a row and each push took it for someone else's or for a
// hiccup.
//
//   node tools/ci/red-since.mjs [run id]     needs GITHUB_TOKEN, or `gh` signed in
//
// Without a run id: the newest finished run on main. The checks workflow runs it last, when
// something failed; its lines show on the run's page.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const repo = process.env.GITHUB_REPOSITORY || 'boshow88/gamebox', onCI = !!process.env.GITHUB_ACTIONS;
const token = process.env.GITHUB_TOKEN || execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();
async function api(path) {
    const answer = await fetch('https://api.github.com/repos/' + repo + path, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' } });
    if (!answer.ok) throw Error(`GitHub answered ${answer.status} for ${path}`);
    return answer.json();
}

// One annotation per failed check, titled with its command (tools/ci/run.mjs). A job that
// failed without one (a package mirror, a machine) counts under its own name.
async function failedChecks(run) {
    const { jobs } = await api(`/actions/runs/${run}/jobs?per_page=100`), names = new Map();
    for (const job of jobs.filter(job => job.conclusion === 'failure')) {
        const notes = (await api(`/check-runs/${job.id}/annotations?per_page=100`)).filter(note => note.annotation_level === 'failure' && note.title);
        for (const note of notes) names.set(note.title, (note.message.split('\n').find(line => !line.startsWith('exited with')) || note.message).trim().slice(0, 300));
        if (!notes.length) names.set('job ' + job.name, 'no check failed in it: look at its setup steps');
    }
    return names;
}

const chosen = process.argv[2] || process.env.GITHUB_RUN_ID;
const current = chosen ? await api('/actions/runs/' + chosen)
    : (await api('/actions/workflows/checks.yml/runs?branch=main&status=completed&per_page=1')).workflow_runs[0];
const failing = await failedChecks(current.id);
const LOOK_BACK = 80;
const earlier = (await api(`/actions/workflows/checks.yml/runs?branch=${encodeURIComponent(current.head_branch)}&per_page=${LOOK_BACK}&created=${encodeURIComponent('<' + current.created_at)}`))
    .workflow_runs.filter(run => ['success', 'failure'].includes(run.conclusion));

// Every earlier run's failures, ten runs asked at a time.
const history = earlier.map(run => ({ run, failed: new Set() })), queue = history.filter(entry => entry.run.conclusion === 'failure');
await Promise.all(Array.from({ length: 10 }, async () => {
    for (let entry = queue.shift(); entry; entry = queue.shift()) entry.failed = new Set((await failedChecks(entry.run.id)).keys());
}));

const commit = run => `${run.head_sha.slice(0, 7)} "${run.display_title.slice(0, 60)}"`;
const lines = [...failing].map(([name, reason]) => {
    const passed = history.findIndex(entry => !entry.failed.has(name));
    const inRow = (passed < 0 ? history.length : passed) + 1, before = history.filter(entry => entry.failed.has(name)).length;
    const last = passed < 0 ? '' : `; it last passed on ${commit(history[passed].run)}`;
    const text = inRow > 1 ? `has failed ${passed < 0 ? 'at least ' : ''}${inRow} runs in a row, since ${commit(history[inRow - 2].run)}${last}. It was broken before this push: fix it first`
        : before ? `passed on the run before, but has failed in ${before} of the ${history.length} earlier runs: it comes and goes, so look for something it does not wait for (run it with --slow)`
            : `is new: it never failed in the ${history.length} earlier runs${last}. Look at this push first`;
    return { name, text, reason };
});
if (!lines.length) console.log(`Nothing failed in run ${current.id} (${commit(current)}).`);
for (const { name, text, reason } of lines) {
    console.log(`${name} ${text}.\n    ${reason}`);
    if (onCI) console.log(`::notice title=${name}::${(text + '. ' + reason).replace(/%/g, '%25').replace(/\n/g, '%0A')}`);
}
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    ['### New or already broken?', '', ...lines.map(({ name, text }) => `- \`${name}\` ${text}.`), ''].join('\n'));
