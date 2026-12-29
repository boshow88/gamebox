'use strict';
// For checks that run inside a page of their own: wait for its #result to say PASS or FAIL,
// in real frame time. Dynamic imports and async room interactions can stall when Chrome's
// virtual time (--dump-dom) is used. `chrome` comes from startChrome in chrome.js.
const { until, SLOW } = require('./page-actions.js');
module.exports = async function chromeResult(chrome, targetUrl, timeoutMs = 40000) {
    let socket, result = 'LOADING';
    try {
        const target = await until(async () => (await (await fetch('http://127.0.0.1:' + chrome.port + '/json/list')).json())
            .find(item => item.type === 'page' && item.url === targetUrl), 'the check’s page');
        socket = new WebSocket(target.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => {
            socket.addEventListener('open', resolve, { once: true });
            socket.addEventListener('error', reject, { once: true });
        });
        let id = 0;
        const pending = new Map();
        socket.addEventListener('message', event => {
            const message = JSON.parse(String(event.data)), task = pending.get(message.id);
            if (!task) return;
            pending.delete(message.id);
            if (message.error) task.reject(Error(message.error.message)); else task.resolve(message.result);
        });
        const evaluate = expression => new Promise((resolve, reject) => {
            const request = ++id; pending.set(request, { resolve, reject });
            socket.send(JSON.stringify({ id: request, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
        });
        for (const deadline = Date.now() + timeoutMs * SLOW; Date.now() < deadline;) {
            const value = await evaluate('document.getElementById("result")?.textContent || "LOADING"');
            result = value.result && value.result.value || 'LOADING';
            if (result.startsWith('PASS') || result.startsWith('FAIL')) return result;
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        throw Error(`The page had not finished after ${timeoutMs * SLOW / 1000} s; it was at: ${result}\n${chrome.noise().slice(-800)}`);
    } finally { if (socket) socket.close(); }
};
