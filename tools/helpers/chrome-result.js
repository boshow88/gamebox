'use strict';
// For checks that run inside a page of their own: wait for its #result to say PASS or FAIL,
// in real frame time. Dynamic imports and async room interactions can stall when Chrome's
// virtual time (--dump-dom) is used. `chrome` comes from startChrome in chrome.js.
const { SLOW } = require('./page-actions.js');
module.exports = async function chromeResult(chrome, targetUrl, timeoutMs = 40000) {
    let page, result = 'LOADING';
    try {
        page = await chrome.connectPage({ url: targetUrl });
        for (const deadline = Date.now() + timeoutMs * SLOW; Date.now() < deadline;) {
            result = await page.evaluate('document.getElementById("result")?.textContent || "LOADING"');
            if (result.startsWith('PASS') || result.startsWith('FAIL')) return result;
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        throw Error(`The page had not finished after ${timeoutMs * SLOW / 1000} s; it was at: ${result}\n${chrome.noise().slice(-800)}`);
    } finally { page?.close(); }
};
