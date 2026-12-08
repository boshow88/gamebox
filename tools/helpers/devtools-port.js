// Chrome creates DevToolsActivePort before writing it, so "the file exists" doesn't
// mean the port is in it yet. Returns [port, browserPath] once both lines are written.
'use strict';
const fs = require('node:fs');
module.exports = function devtoolsPort(portFile) {
    try {
        const [port, endpoint] = fs.readFileSync(portFile, 'utf8').split(/\r?\n/);
        return /^\d+$/.test(port) && endpoint && endpoint.startsWith('/devtools/') ? [port, endpoint] : null;
    } catch { return null; }   // missing, or (on Windows) still locked by Chrome
};
