// Runs in the page before anything of its own (tools/compare/versions.js). Time, chance, sound
// and CSS motion are ours, so the same presses give the same game down to the last digit.
(() => {
    'use strict';
    const real = { raf: requestAnimationFrame.bind(window), timeout: setTimeout.bind(window) };
    const seeded = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const chance = seeded(20261231), EPOCH = Date.UTC(2027, 2, 10, 4, 0, 0);   // no holiday
    let now = 1000, ids = 1, frames = new Map();
    const timers = new Map(), sound = [], errors = [];

    Math.random = chance;
    crypto.getRandomValues = array => { for (let i = 0; i < array.length; i++) array[i] = chance() * 4294967296; return array; };
    crypto.randomUUID = () => 'uuid-' + Math.floor(chance() * 1e12);
    const NativeDate = Date;
    window.Date = class extends NativeDate { constructor(...a) { if (a.length) super(...a); else super(EPOCH + now); } static now() { return EPOCH + Math.floor(now); } };
    performance.now = () => now;
    window.setTimeout = (f, ms = 0, ...a) => { const id = ids++; timers.set(id, { at: now + Math.max(0, +ms || 0), f, a }); return id; };
    window.setInterval = (f, ms = 0, ...a) => { const id = ids++, every = Math.max(1, +ms || 0); timers.set(id, { at: now + every, every, f, a }); return id; };
    window.clearTimeout = window.clearInterval = id => { timers.delete(id); };
    window.requestAnimationFrame = f => { const id = ids++; frames.set(id, f); return id; };
    window.cancelAnimationFrame = id => { frames.delete(id); };
    window.requestIdleCallback = f => window.setTimeout(() => f({ didTimeout: false, timeRemaining: () => 10 }), 1);
    window.cancelIdleCallback = window.clearTimeout;
    // Its answer would come at a moment of its own; games then work on the page itself.
    window.Worker = class { constructor() { throw Error('no worker while comparing'); } };
    addEventListener('error', e => errors.push(String(e.message)));
    addEventListener('unhandledrejection', e => errors.push('rejected: ' + (e.reason && e.reason.message || e.reason)));

    // A sound engine that writes down what it is asked to play.
    const param = () => new Proxy({ value: 0 }, { get: (o, k) => (k in o ? o[k] : (...a) => { sound.push(k + ':' + a.map(x => (typeof x === 'number' ? +x.toPrecision(9) : typeof x)).join(',')); }), set: (o, k, v) => { o[k] = v; sound.push(k + '=' + v); return true; } });
    const node = kind => new Proxy({}, {
        get(o, k) {
            if (k in o) return o[k];
            if (['gain', 'frequency', 'detune', 'Q', 'delayTime', 'pan', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release', 'offset'].includes(k)) return o[k] = param();
            return (...a) => { sound.push(kind + '.' + String(k) + ':' + a.map(x => (typeof x === 'number' ? +x.toPrecision(9) : typeof x)).join(',')); return a[0]; };
        },
        set(o, k, v) { o[k] = v; if (typeof v !== 'object' && typeof v !== 'function') sound.push(kind + '.' + String(k) + '=' + v); return true; },
    });
    window.AudioContext = window.webkitAudioContext = class {
        constructor() {
            this.state = 'running'; this.sampleRate = 8000; this.destination = {}; this.listener = node('listener');
            return new Proxy(this, { get: (o, k) => {
                if (k === 'currentTime') return now / 1000;
                if (k in o) return o[k];
                if (k === 'createBuffer') return (channels, length, rate) => { const data = Array.from({ length: channels }, () => new Float32Array(length)); return { length, sampleRate: rate, numberOfChannels: channels, duration: length / rate, getChannelData: c => data[c], copyToChannel() {} }; };
                if (k === 'decodeAudioData') return async () => ({ duration: 1, length: 8000, sampleRate: 8000, getChannelData: () => new Float32Array(8000) });
                if (k === 'resume') return async () => { o.state = 'running'; };
                if (k === 'suspend') return async () => { o.state = 'suspended'; };
                if (k === 'close') return async () => {};
                if (/^create/.test(String(k))) return () => node(String(k).slice(6));
                return undefined;
            } });
        }
    };

    // Events made here have no pointer the browser knows.
    let held = null;
    Element.prototype.setPointerCapture = function () { held = this; };
    Element.prototype.releasePointerCapture = function () { if (held === this) held = null; };
    Element.prototype.hasPointerCapture = function () { return held === this; };
    // Drawn by the processor: a graphics card may round the last bit of a colour another way next time.
    const context = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, options) { return context.call(this, type, type === '2d' ? { ...options, willReadFrequently: true } : options); };
    HTMLMediaElement.prototype.play = async function () {}; HTMLMediaElement.prototype.pause = function () {};
    window.open = url => { sound.push('open:' + url); return null; };
    try { navigator.clipboard.writeText = async text => { sound.push('copied:' + tidy(text)); }; } catch { /* not here */ }
    const tidy = text => String(text).split(location.origin).join('SITE').replace(/blob:SITE\/[\w-]+/g, 'blob');

    // Let promises, messages and image decoding that are ready take their turn.
    const turn = () => new Promise(done => { const c = new MessageChannel(); c.port1.onmessage = done; c.port2.postMessage(0); });
    function motion() {   // CSS motion ends within the frame it began in; endless motion stands still
        for (const a of document.getAnimations()) try { if (a.effect.getComputedTiming().endTime !== Infinity) a.finish(); else if (a.playState === 'running') { a.pause(); a.currentTime = 0; } } catch { /* gone */ }
    }
    let pictures = [];
    async function step(ms = 1000 / 60, look = false) {
        const end = now + ms;
        for (let guard = 0; guard < 5000; guard++) {
            let next = null, id = 0;
            for (const [i, t] of timers) if (t.at <= end && (!next || t.at < next.at)) { next = t; id = i; }
            if (!next) break;
            now = Math.max(now, next.at);
            if (next.every) next.at += next.every; else timers.delete(id);
            try { if (typeof next.f === 'function') next.f(...next.a); } catch (e) { errors.push('timer: ' + e.message); }
            await null;
        }
        now = end;
        const due = frames; frames = new Map();
        for (const f of due.values()) try { f(now); } catch (e) { errors.push('frame: ' + e.message); }
        // WebGL keeps its picture only until this task ends.
        if (look) pictures = [...document.querySelectorAll('canvas')].map(c => { try { return c.width + 'x' + c.height + ' ' + hash(c.toDataURL()); } catch (e) { return e.name; } });
        motion();
        await turn();
    }
    async function run(ms) { for (let left = ms; left > 0; left -= 1000 / 60) await step(); }
    const busy = () => !!document.querySelector('.puzzle-progress.is-running, .is-loading, [aria-busy="true"]');
    async function ready(most = 6000) { for (let i = 0; i < most && busy(); i++) await step(); }

    function hash(text) {
        let a = 0xdeadbeef, b = 0x41c6ce57;
        for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
        return ((b >>> 0).toString(16).padStart(8, '0') + (a >>> 0).toString(16).padStart(8, '0'));
    }
    function store(box) { const all = {}; for (let i = 0; i < box.length; i++) all[box.key(i)] = tidy(box.getItem(box.key(i))); return Object.keys(all).sort().filter(k => k !== 'gamebox:site-files').map(k => k + ' = ' + all[k]).join('\n'); }
    function dom() {
        const copy = document.documentElement.cloneNode(true);
        for (const e of copy.querySelectorAll('script, link, style, meta, title')) e.remove();
        const from = document.querySelectorAll('input, select, textarea, dialog'), to = copy.querySelectorAll('input, select, textarea, dialog');
        from.forEach((e, i) => { if (to[i] && e.tagName !== 'DIALOG') to[i].setAttribute('data-now', e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value); });
        // One tag per line, so a difference can be read.
        return tidy(copy.outerHTML).replace(/<!--[^]*?-->/g, '').replace(/\?v=[\w.-]+/g, '').replace(/>\s+</g, '><').replace(/></g, '>\n<');
    }
    async function look() {
        await step(1000 / 60, true);
        const heard = sound.splice(0);
        return { page: dom(), title: document.title, address: location.pathname + location.search + location.hash, saved: store(localStorage) + '\n--\n' + store(sessionStorage),
            pictures: pictures.join('\n'), sound: heard.length > 400 ? heard.slice(0, 200).join('\n') + '\n' + heard.length + ' ' + hash(heard.join('\n')) : heard.join('\n'), errors: errors.splice(0).join('\n'), clock: String(now) };
    }

    // ---- fingers ----
    const make = (Type, type, x, y, extra) => { const e = new Type(type, { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y, button: 0, buttons: /up|click|cancel/.test(type) ? 0 : 1, ...extra }); Object.defineProperty(e, 'timeStamp', { value: now }); return e; };
    const under = (x, y) => document.elementFromPoint(x, y) || document.body;
    const kind = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
    function pointer(type, x, y, button = 0) {
        const at = held || under(x, y);
        at.dispatchEvent(make(PointerEvent, type, x, y, { pointerId: 7, pointerType: kind, isPrimary: true, button: type === 'pointermove' ? -1 : button, width: 20, height: 20, pressure: 0.5 }));
        return at;
    }
    async function tap(x, y, button = 0) {
        const target = under(x, y);
        pointer('pointermove', x, y); pointer('pointerdown', x, y, button); target.dispatchEvent(make(MouseEvent, 'mousedown', x, y, { button }));
        await step();
        pointer('pointerup', x, y, button); held = null; under(x, y).dispatchEvent(make(MouseEvent, 'mouseup', x, y, { button }));
        if (button) under(x, y).dispatchEvent(make(MouseEvent, 'contextmenu', x, y, { button })); else under(x, y).dispatchEvent(make(MouseEvent, 'click', x, y));
        await step();
    }
    async function drag(points, wait = 1) {
        pointer('pointerdown', ...points[0]);
        for (const p of points.slice(1)) { for (let i = 0; i < wait; i++) await step(); pointer('pointermove', ...p); }
        await step(); pointer('pointerup', ...points.at(-1)); held = null;
        await step();
    }
    async function key(k, code = k, frames = 1, extra = {}) {
        const at = () => document.activeElement || document.body;
        const press = type => { const e = new KeyboardEvent(type, { key: k, code, bubbles: true, cancelable: true, ...extra }); Object.defineProperty(e, 'timeStamp', { value: now }); at().dispatchEvent(e); };
        press('keydown'); for (let i = 0; i < frames; i++) await step(); press('keyup'); await step();
    }
    const middle = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const shown = e => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden'; };

    // Presses whatever is there: buttons, keys, taps and strokes on the board, chosen by `seed`. Not what loads the page again.
    async function monkey(seed, actions, avoid = 'a, .topbar-actions *, .recap-button, #birthday-retry') {
        const pick = seeded(seed), one = list => list[Math.floor(pick() * list.length)], did = [];
        for (let n = 0; n < actions; n++) {
            const dialog = [...document.querySelectorAll('dialog[open]')].at(-1), scope = dialog || document.querySelector('main') || document.body;
            const board = [...document.querySelectorAll('#board, canvas, .board-wrap svg')].find(shown), what = pick();
            if (!dialog && board && what < 0.5) {
                board.scrollIntoView({ block: 'center', behavior: 'instant' });
                const r = board.getBoundingClientRect(), at = () => [r.left + pick() * r.width, r.top + pick() * r.height];
                if (what < 0.32) { const p = at(); did.push('tap'); await tap(...p, pick() < 0.06 ? 2 : 0); }
                else { const a = at(), b = at(), k = 3 + Math.floor(pick() * 9); did.push('drag'); await drag(Array.from({ length: k + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k])); }
            } else if (what < 0.72) {
                const k = one(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Enter', '1', '2', '3', '4', '5', 'n', 'x', 'e', 'z', 'Backspace', 'Tab', 'w', 'a', 's', 'd']);
                did.push('key ' + k); await key(k, k === ' ' ? 'Space' : /^[a-z]$/.test(k) ? 'Key' + k.toUpperCase() : /^\d$/.test(k) ? 'Digit' + k : k, 1 + Math.floor(pick() * 20), k === 'z' ? { ctrlKey: true } : {});
            } else {
                const controls = [...scope.querySelectorAll('button, input, select, summary, [role="button"], [role="radio"], [role="tab"]')].filter(e => shown(e) && !e.disabled && !e.matches(avoid) && !e.closest('a'));
                const e = controls.length ? one(controls) : null;
                if (!e) continue;
                did.push('press ' + (e.id || e.className || e.tagName));
                if (e.tagName === 'SELECT') { e.selectedIndex = Math.floor(pick() * e.options.length); e.dispatchEvent(new Event('change', { bubbles: true })); }
                else if (e.type === 'range') { e.value = +e.min + pick() * (e.max - e.min); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }
                else if (e.tagName === 'INPUT' && !['checkbox', 'radio', 'button'].includes(e.type)) { e.value = 'ab' + Math.floor(pick() * 99); e.dispatchEvent(new Event('input', { bubbles: true })); }
                else { e.scrollIntoView({ block: 'center', behavior: 'instant' }); const p = middle(e); if (e.contains(under(...p))) await tap(...p); else e.click(); }
            }
            await run(pick() * 300);
            await ready();
        }
        return did.join(', ');
    }
    // The browser's own observers answer at a real screen refresh.
    const paint = () => new Promise(done => real.raf(() => real.raf(() => real.timeout(done, 0))));
    window.__compare = { step, run, ready, look, tap, drag, key, monkey, middle, paint, motion, seeded };
})();
