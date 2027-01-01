#!/usr/bin/env node
// Every page carries the same few <head> blocks (no build step to inject them). This
// file is their single source: it checks each page has them, word for word, and
// `--fix` rewrites or inserts them.
//
//   node tools/ci/pages-check.mjs          # check (runs in CI)
//   node tools/ci/pages-check.mjs --fix    # bring every page in line
//
// Blocks (see docs/DEV.md, "Adding a new game"):
//   i18n     inline script hiding untranslated text while Chinese is pending
//            (pages built on js/arcade.js or js/puzzle.js)
//   preload  modulepreload hints for js/net/net.js and the modules it imports — the
//            list is read from net.js itself, so a new import is picked up here
//            (pages that load net.js)
//   expect   <link rel=expect> holding first paint until the document is parsed
//   page-transition stylesheet, first among the stylesheets, with js/window-fade.js after it
//   shell-core.js, announcement-bell.js and site-footer.js right before the page's shell
//            script, and css/announcement-bell.css and css/site-footer.css right after css/common.css
// Redirect stubs (pages that only location.replace() elsewhere) are skipped.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fix = process.argv.includes('--fix');
const pages = ['index.html', ...fs.readdirSync(path.join(root, 'games')).filter(f => f.endsWith('.html')).map(f => 'games/' + f)];

const I18N = `<script>
    // Chinese chosen: hide the English placeholder text until the page's own
    // script has translated it (css/page-transition.css), so a slow first load
    // never flashes English. Layout is kept; a 2s fallback unhides regardless.
    try {
        // First visit: follow the browser's language (the same rule as js/launcher.js).
        if (localStorage.getItem('gamebox:lang') === null) {
            var pref = [].concat(navigator.languages || [], navigator.language || []).filter(function (l) { return /^(zh|en)\\b/i.test(l); })[0] || 'en';
            localStorage.setItem('gamebox:lang', JSON.stringify(/^zh/i.test(pref) ? 'zh' : 'en'));
        }
        if (JSON.parse(localStorage.getItem('gamebox:lang')) === 'zh') {
            document.documentElement.lang = 'zh-Hant';
            document.documentElement.classList.add('i18n-pending');
            setTimeout(function () { document.documentElement.classList.remove('i18n-pending'); }, 2000);
        }
    } catch (e) { /* no storage: English as before */ }
</script>`;
const EXPECT = `<!-- Hold the first paint until the whole document is parsed, i.e. until the
     scripts at the end of <body> have built and translated the page, so a slow
     first load never shows half-built HTML (English text, missing icons and
     controls) that then jumps. The id is deliberately absent: the hold ends when
     parsing finishes. Chromium only; other browsers ignore it. -->
<link rel="expect" href="#document-parsed" blocking="render">`;
const netImports = [...fs.readFileSync(path.join(root, 'js/net/net.js'), 'utf8')
    .matchAll(/^import\s[^'"]*from\s+['"]\.\/([^'"]+)['"]/gm)].map(m => m[1]);
const PRELOAD = base => [`<!-- js/net/net.js is a module that imports these; hinting them lets them all
     download at once instead of one after another (it gates DOMContentLoaded).
     Generated from net.js's imports by tools/ci/pages-check.mjs --fix. -->`,
    ...['net.js', ...netImports].map(f => `<link rel="modulepreload" href="${base}js/net/${f}">`)].join('\n');

const indent = (block, pad) => block.split('\n').map(l => (l ? pad + l : l)).join('\n');
const problems = [];
let changed = 0;

for (const page of pages) {
    const file = path.join(root, page);
    // Compared with plain line ends, and written back with its own: git on Windows checks files out with \r\n.
    const text = fs.readFileSync(file, 'utf8'), ends = text.includes('\r\n') ? '\r\n' : '\n';
    let html = text.replaceAll('\r\n', '\n');
    if (/<script>\s*location\.replace\(/.test(html)) continue;   // redirect stub
    const base = page.includes('/') ? '../' : './';
    const original = html;
    const report = msg => problems.push(`${page}: ${msg}`);
    const usesShell = /js\/(arcade|puzzle)\.js"/.test(html);
    const usesNet = /<script type="module" src="[^"]*js\/net\/net\.js"/.test(html);

    // Replace an existing block (matched by `re`) with the canonical text, or insert
    // it before `anchor`. Indentation follows the surrounding <head> (4 spaces).
    function ensure(name, re, block, anchor) {
        const want = indent(block, '    ');
        const m = html.match(re);
        if (m && m[0] === want) return;
        if (!fix) { report(m ? `${name} block differs from the canonical one` : `${name} block missing`); return; }
        if (m) html = html.replace(re, () => want);
        else {
            const a = html.match(anchor);
            if (!a) { report(`${name}: no place to insert it`); return; }
            html = html.slice(0, a.index) + want + '\n' + html.slice(a.index);
        }
    }

    const firstSheet = /^[ \t]*<link rel="stylesheet"/m;
    if (usesShell) {
        ensure('i18n', /^[ \t]*<script>\n(?:(?!<\/script>)[^])*?gamebox:lang(?:(?!<\/script>)[^])*?<\/script>/m, I18N,
            /^[ \t]*<title>/m);
    }
    if (usesNet) {
        ensure('preload', /^[ \t]*<!-- js\/net\/net\.js is a module[^]*?-->(?:\n[ \t]*<link rel="modulepreload" href="[^"]*js\/net\/[^"]*">)+/m,
            PRELOAD(base), /^[ \t]*<!-- Hold the first paint|^[ \t]*<link rel="expect"|^[ \t]*<link rel="stylesheet"/m);
    }
    ensure('expect', /^[ \t]*<!-- Hold the first paint[^]*?-->\n[ \t]*<link rel="expect"[^>]*>|^[ \t]*<link rel="expect"[^>]*>/m,
        EXPECT, firstSheet);

    const sheet = html.match(/^[ \t]*<link rel="stylesheet" href="([^"]+)">/m);
    if (!sheet || sheet[1] !== base + 'css/page-transition.css') {
        if (!fix) report('css/page-transition.css must be the first stylesheet');
        else {
            html = html.replace(new RegExp(`^[ \\t]*<link rel="stylesheet" href="${base.replace(/\./g, '\\.')}css/page-transition\\.css">\\n`, 'm'), '');
            html = html.replace(firstSheet, m => `    <link rel="stylesheet" href="${base}css/page-transition.css">\n` + m);
        }
    }

    const fade = `    <link rel="stylesheet" href="${base}css/page-transition.css">\n`, later = `    <script src="${base}js/window-fade.js" defer></script>\n`;
    if (!html.includes(fade + later)) {
        if (!fix) report('js/window-fade.js must come right after css/page-transition.css');
        else html = html.replace(later, '').replace(fade, fade + later);
    }

    if (usesShell) {
        const link = name => `    <link rel="stylesheet" href="${base}css/${name}.css">\n`, common = link('common'), shared = ['announcement-bell', 'site-footer'].map(link);
        if (!html.includes(common + shared.join(''))) {
            if (!fix || !html.includes(common)) report('css/announcement-bell.css and css/site-footer.css must come right after css/common.css');
            else html = shared.reduce((text, sheet) => text.replace(sheet, ''), html).replace(common, common + shared.join(''));
        }
        const tag = html.match(/^([ \t]*)<script src="([^"]*)js\/(arcade|puzzle)\.js"><\/script>/m);
        const before = html.slice(0, tag.index).trimEnd().split('\n').slice(-3).map(line => line.trim()).join('\n');
        const parts = ['shell-core', 'announcement-bell', 'site-footer'].map(name => `<script src="${tag[2]}js/${name}.js"></script>`);
        if (before !== parts.join('\n')) {
            if (!fix) report(`js/shell-core.js, js/announcement-bell.js and js/site-footer.js must load right before js/${tag[3]}.js`);
            else {
                html = html.replace(new RegExp(`^[ \\t]*<script src="[^"]*js/(?:shell-core|announcement-bell|site-footer)\\.js"></script>\\n`, 'gm'), '');
                html = html.replace(/^([ \t]*)(<script src="[^"]*js\/(?:arcade|puzzle)\.js"><\/script>)/m, (m, pad) => parts.map(part => pad + part + '\n').join('') + m);
            }
        }
    }

    if (html !== original) { fs.writeFileSync(file, html.replaceAll('\n', ends)); changed++; }
}

// Game boot code waits for parsing (AC/PC.whenParsed), not DOMContentLoaded, which
// also waits for module scripts (net.js and its imports) — see docs/site/page-loading.md.
for (const dir of ['js/games', 'js']) {
    const walk = d => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap(e =>
        e.isDirectory() ? (d === 'js' ? [] : walk(d + '/' + e.name)) : e.name.endsWith('.js') ? [d + '/' + e.name] : []);
    for (const f of walk(dir)) {
        if (/addEventListener\(\s*['"]DOMContentLoaded['"]/.test(fs.readFileSync(path.join(root, f), 'utf8'))) {
            problems.push(`${f}: boots on DOMContentLoaded; use whenParsed (js/shell-core.js)`);
        }
    }
}

if (fix) console.log(`${changed} page(s) updated`);
if (problems.length) {
    console.error(problems.join('\n') + (fix ? '' : '\n\nRun: node tools/ci/pages-check.mjs --fix'));
    process.exit(1);
}
console.log(`pages-check: ${pages.length} pages ok`);
