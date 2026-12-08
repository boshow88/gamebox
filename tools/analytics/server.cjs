'use strict';

const { createReadStream } = require('node:fs');
const { stat } = require('node:fs/promises');
const { createServer } = require('node:http');
const { resolve, relative, extname } = require('node:path');
const { createEndpoint, maxBodyBytes } = require('../../functions/site-analytics/endpoint.cjs');

const port = Number(process.argv[2] || 8781);
const host = '127.0.0.1';
const origin = 'http://' + host + ':' + port;
const root = resolve(__dirname, '../..');
const events = new Map();
const publicTree = /^(?:games|css|js|assets|docs\/analytics)\//;
const types = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg'
};

const analytics = createEndpoint({
    write(batch) {
        for (const event of batch) if (!events.has(event.id)) events.set(event.id, event);
    },
    read({ from, to }, limit) {
        return [...events.values()].filter(event => event.at >= from && event.at < to).slice(0, limit);
    },
    canRead: () => true // This development server binds only to loopback.
});

async function handle(req, res) {
    if (req.headers.host !== host + ':' + port || (req.headers.origin && req.headers.origin !== origin)) {
        res.writeHead(403).end();
        return;
    }
    const url = new URL(req.url, origin);
    res.setHeader('Cache-Control', 'no-store');
    if (url.pathname === '/analytics-endpoint.json' && req.method === 'GET') {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ url: '/api/analytics', local: true }));
        return;
    }
    if (url.pathname === '/api/analytics') {
        const chunks = [];
        let size = 0;
        if (req.method === 'POST') {
            for await (const chunk of req) {
                size += chunk.length;
                if (size > maxBodyBytes) {
                    res.writeHead(413).end();
                    return;
                }
                chunks.push(chunk);
            }
        }
        const result = await analytics({
            method: req.method, query: Object.fromEntries(url.searchParams), body: Buffer.concat(chunks)
        });
        res.setHeader('Content-Type', 'application/json');
        res.writeHead(result.status).end(result.data ? JSON.stringify(result.data) : undefined);
        return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405).end();
        return;
    }
    if (url.pathname === '/analytics.html') {
        res.writeHead(302, { Location: '/docs/analytics/preview.html?live=1' }).end();
        return;
    }
    const file = resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    const path = relative(root, file);
    if (path.split('/').some(name => name.startsWith('.'))
        || (!publicTree.test(path) && !['index.html', 'favicon.svg', 'apple-touch-icon.png'].includes(path))) {
        res.writeHead(404).end();
        return;
    }
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) {
        res.writeHead(404).end();
        return;
    }
    res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream');
    res.setHeader('Content-Length', info.size);
    if (req.method === 'HEAD') res.end();
    else createReadStream(file).pipe(res);
}

createServer((req, res) => {
    handle(req, res).catch(error => {
        console.error('Local analytics request failed', error.message);
        if (!res.headersSent) res.writeHead(500);
        res.end();
    });
}).listen(port, host, () => console.log('GameBox: ' + origin + '/   Analytics: ' + origin + '/analytics.html'));
