#!/usr/bin/env node
// Downloads the Chrome the checks run on and prints where it is.
//   node tools/ci/get-chrome.mjs            the version in chrome-version.txt
//   node tools/ci/get-chrome.mjs --latest   write down the newest stable version first
// Upgrading is a change like any other: --latest, run the browser checks, commit the file.
// Players' Chrome updates by itself, so do it about once a month.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const { pinnedChrome, VERSION_FILE } = createRequire(import.meta.url)('../helpers/pinned-chrome.js');
const HOST = 'https://storage.googleapis.com/chrome-for-testing-public', VERSIONS = 'https://googlechromelabs.github.io/chrome-for-testing/last-known-good-versions.json';

async function download(url) {
    for (let attempt = 1; ; attempt++) {
        try {
            const answer = await fetch(url);
            if (!answer.ok) throw Error('HTTP ' + answer.status);
            return Buffer.from(await answer.arrayBuffer());
        } catch (error) {
            if (attempt === 4) throw Error(`Could not download ${url}: ${error.message}`);
            await new Promise(resolve => setTimeout(resolve, attempt * 5000));
        }
    }
}

export async function getChrome() {
    const chrome = pinnedChrome();
    if (chrome.installed) return chrome.bin;
    console.error(`Downloading Chrome ${chrome.version} for the checks (once)`);
    const zip = await download(`${HOST}/${chrome.version}/${chrome.platform}/chrome-${chrome.platform}.zip`);
    // Unpacked beside its place and then moved, so a stopped download is never taken for a Chrome.
    fs.mkdirSync(path.dirname(chrome.folder), { recursive: true });
    const part = fs.mkdtempSync(chrome.folder + '-');
    try {
        const file = path.join(part, 'chrome.zip');
        fs.writeFileSync(file, zip);
        if (process.platform === 'linux') execFileSync('unzip', ['-q', file, '-d', part]); else execFileSync('tar', ['-xf', file, '-C', part]);
        fs.rmSync(file);
        try { fs.renameSync(part, chrome.folder); } catch (error) { if (!pinnedChrome().installed) throw error; }   // another check was first
    } finally { fs.rmSync(part, { recursive: true, force: true }); }
    if (!pinnedChrome().installed) throw Error('The download holds no ' + chrome.bin);
    return chrome.bin;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
    if (process.argv.includes('--latest')) {
        const { version } = JSON.parse(await download(VERSIONS)).channels.Stable;
        fs.writeFileSync(VERSION_FILE, version + '\n');
        console.error('chrome-version.txt: ' + version);
    }
    console.log(await getChrome());
}
