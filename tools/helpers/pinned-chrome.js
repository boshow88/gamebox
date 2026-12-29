'use strict';
// The Chrome the checks run on: one fixed version (tools/ci/chrome-version.txt), so a new
// Chrome cannot turn every check red on a day nobody changed anything. It is Google's
// "Chrome for Testing" build, kept outside the repository and shared by all worktrees.
// node tools/ci/get-chrome.mjs downloads it.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const VERSION_FILE = path.join(__dirname, '../ci/chrome-version.txt');
const PLATFORM = process.platform === 'win32' ? 'win64' : process.platform === 'darwin' ? (process.arch === 'arm64' ? 'mac-arm64' : 'mac-x64') : 'linux64';
const PROGRAM = { win64: 'chrome.exe', linux64: 'chrome' }[PLATFORM] || 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';

function pinnedChrome() {
    const version = fs.readFileSync(VERSION_FILE, 'utf8').trim();
    const folder = path.join(os.homedir(), '.cache', 'gamebox-chrome', version), bin = path.join(folder, 'chrome-' + PLATFORM, PROGRAM);
    return { version, folder, bin, platform: PLATFORM, installed: fs.existsSync(bin) };
}
module.exports = { pinnedChrome, VERSION_FILE };
