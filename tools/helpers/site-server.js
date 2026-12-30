'use strict';
// The site on this machine, for a check that opens its pages. One way to serve it: a new
// kind of file, or a page that must not be reachable, is dealt with here, once.
//
//   const site = await serveSite({ answer, edit, keep, root });
//       site.base, site.port     where it is
//       site.missing             paths asked for that are not there
//       await site.close()
//
//   answer(url, request, response)   anything that is not a file of the site. Return
//       { body, type, status, headers } to answer (type: JavaScript unless given), false for
//       "not there", true when it has answered by itself, nothing to let the file be served
//       (at url.pathname, which it may change)
//   edit(file, text, url)            a file with something changed in it, before it goes out;
//       `file` is its path from the root, with forward slashes
//   keep: true                       let the browser keep pages (Back, a restored tab); it may
//       not otherwise, so that every page load asks again
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.cjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
    '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
    '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.txt': 'text/plain', '.md': 'text/plain' };
const TEXT = /^text\/|javascript|json|svg/;

async function serveSite({ answer, edit, keep = false, root = ROOT } = {}) {
    const missing = [];
    const server = http.createServer(async (request, response) => {
        const url = new URL(request.url, 'http://localhost');
        const send = ({ body, type = 'text/javascript', status = 200, headers }) => {
            response.writeHead(status, { 'Content-Type': type + (TEXT.test(type) ? '; charset=utf-8' : ''), ...(keep ? {} : { 'Cache-Control': 'no-store' }), ...headers });
            response.end(body);
        };
        const none = () => { missing.push(url.pathname); response.writeHead(404).end(); };
        try {
            const own = answer && await answer(url, request, response);
            if (own === true) return;
            if (own === false) { none(); return; }
            if (own) { send(own); return; }
            const file = path.resolve(root, '.' + decodeURIComponent(url.pathname)), name = path.relative(root, file).split(path.sep).join('/');
            // Nothing outside the site, nor its hidden folders.
            if (name.split('/').some(part => part.startsWith('.')) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) { none(); return; }
            const type = TYPES[path.extname(file)] || 'application/octet-stream', body = fs.readFileSync(file);
            send({ body: edit && TEXT.test(type) ? edit(name, body.toString(), url) : body, type });
        } catch (error) {
            if (!response.headersSent) response.writeHead(500, { 'Content-Type': 'text/plain' });
            response.end(String(error.stack || error));
        }
    });
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const { port } = server.address();
    return { port, base: 'http://127.0.0.1:' + port, missing, close: () => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }) };
}

module.exports = { serveSite };
