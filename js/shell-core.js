/**
 * GameBox shell core — the plumbing both game shells share.
 *
 * js/arcade.js (window.ArcadeCommon) and js/puzzle.js (window.PuzzleCommon) used to
 * carry their own copies of all of this. Each page loads this file right before its
 * shell (tools/ci/pages-check.mjs enforces it); the shells build on it and keep their
 * public surface unchanged, so games don't see a difference.
 *
 *   storage(prefix, tag)   localStorage JSON helpers under a per-shell key prefix
 *   createAudio(defaults)  tiny WebAudio synth (tone / noise), shared mute preference
 *   createIcons(ICONS)     inline-svg icons + [data-icon] placeholder rendering
 *   createI18n(opts)       translation table, data-i18n DOM translation, language +
 *                          sound toggles in the topbar, bootstrap at parse time
 *   toast                  one shared bottom-centre notice
 *   rng                    seeded mulberry32 + helpers
 *   whenParsed(fn)         run fn once the document is parsed (see below)
 *
 * Plain script, no build step: works from GitHub Pages, file:// and any static server.
 */
(function (global) {
    'use strict';

    // -----------------------------------------------------------------
    // localStorage JSON helpers. Keys are "<prefix>:<part>:<part>"; the shared
    // cross-game keys (gamebox:lang, gamebox:muted) are passed in whole.
    // -----------------------------------------------------------------
    function storage(prefix, tag) {
        return {
            storageKey(...parts) { return [prefix, ...parts].join(':'); },
            readJSON(key, fallback) {
                try {
                    const raw = localStorage.getItem(key);
                    return raw == null ? fallback : JSON.parse(raw);
                } catch (e) {
                    console.warn(`[${tag}] readJSON failed for`, key, e);
                    return fallback;
                }
            },
            writeJSON(key, value) {
                try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {
                    console.warn(`[${tag}] writeJSON failed for`, key, e);
                }
            },
        };
    }
    const shared = storage('gamebox', 'gamebox');

    // -----------------------------------------------------------------
    // Run fn once the document is parsed (readyState 'interactive'). Pages load their
    // scripts at the end of <body>, so by then every script has run; unlike
    // DOMContentLoaded it doesn't also wait for module scripts (js/net/net.js and its
    // imports). Network-backed features announce themselves later through the
    // arcade-net-ready / arcade-auth-ready events either way. Game boot code uses it
    // so a game draws itself in the first frame.
    // -----------------------------------------------------------------
    function whenParsed(fn) {
        if (document.readyState !== 'loading') { fn(); return; }
        document.addEventListener('readystatechange', function onReady() {
            if (document.readyState === 'loading') return;
            document.removeEventListener('readystatechange', onReady);
            fn();
        });
    }

    // -----------------------------------------------------------------
    // Audio — a minimal WebAudio synth (no asset files). The AudioContext is created
    // lazily on first use (from a user gesture, satisfying autoplay policies). Mute is
    // the SHARED preference `gamebox:muted`, so one toggle silences every game.
    // `defaults` sets each shell's house timbre: { type, volume, noiseVolume }.
    // -----------------------------------------------------------------
    const MUTE_KEY = 'gamebox:muted';
    function createAudio(defaults) {
        const d = defaults || {};
        let ctx = null;
        let muted = shared.readJSON(MUTE_KEY, false) === true;

        function ensureCtx() {
            if (ctx) return ctx;
            const A = global.AudioContext || global.webkitAudioContext;
            if (!A) return null;
            try { ctx = new A(); } catch (e) { ctx = null; }
            return ctx;
        }
        function live() {
            if (muted) return null;
            const c = ensureCtx();
            if (c && c.state === 'suspended') { try { c.resume(); } catch (e) {} }
            return c;
        }
        // Envelope + optional filter sweep ({ type, freq, to }); returns the node to feed.
        function chain(c, o, dur, vol, atk, filterFreq) {
            const now = c.currentTime, gain = c.createGain();
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.exponentialRampToValueAtTime(vol, now + atk);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
            gain.connect(c.destination);
            if (!o.filter) return gain;
            const f = c.createBiquadFilter();
            f.type = o.filter.type || 'lowpass';
            f.frequency.setValueAtTime(o.filter.freq || filterFreq, now);
            if (o.filter.to) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.filter.to), now + dur);
            f.connect(gain);
            return f;
        }

        // One tone: freq in Hz, dur in seconds. opts: `type`, `volume`, `attack` (ramp-up s),
        // `slideTo` (Hz), `detune` (cents for a thicker second oscillator), `filter`.
        function tone(freq, dur, opts) {
            const c = live(); if (!c) return;
            const o = opts || {}, now = c.currentTime;
            const entry = chain(c, o, dur, o.volume != null ? o.volume : (d.volume ?? 0.16),
                o.attack != null ? o.attack : 0.008, 1200);
            const voices = o.detune ? [0, o.detune] : [0];
            for (const cents of voices) {
                const osc = c.createOscillator();
                osc.type = o.type || d.type || 'square';
                if (cents) osc.detune.setValueAtTime(cents, now);
                osc.frequency.setValueAtTime(freq, now);
                if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.slideTo), now + dur);
                osc.connect(entry); osc.start(now); osc.stop(now + dur + 0.02);
            }
        }

        // A short noise burst — impacts, whooshes, air. opts: `volume`, `attack`, `filter`.
        function noise(dur, opts) {
            const c = live(); if (!c) return;
            const o = opts || {}, now = c.currentTime;
            const len = Math.max(1, Math.floor(c.sampleRate * dur));
            const buf = c.createBuffer(1, len, c.sampleRate), data = buf.getChannelData(0);
            for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
            const src = c.createBufferSource(); src.buffer = buf;
            src.connect(chain(c, o, dur, o.volume != null ? o.volume : (d.noiseVolume ?? 0.12),
                o.attack != null ? o.attack : 0.004, 2000));
            src.start(now); src.stop(now + dur + 0.02);
        }

        return {
            tone, noise,
            unlock() { const c = ensureCtx(); if (c && c.state === 'suspended') { try { c.resume(); } catch (e) {} } },
            isMuted() { return muted; },
            setMuted(v) { muted = !!v; shared.writeJSON(MUTE_KEY, muted); },
            toggleMuted() { this.setMuted(!muted); return muted; },
        };
    }

    // -----------------------------------------------------------------
    // Icons: inline Lucide-style svgs from a name → inner-markup table.
    // -----------------------------------------------------------------
    function createIcons(ICONS) {
        function icon(name, opts) {
            const inner = ICONS[name];
            if (!inner) return null;
            const cls = 'icon' + (opts && opts.className ? ' ' + opts.className : '');
            const tmp = document.createElement('div');
            tmp.innerHTML = `<svg class="${cls}" viewBox="0 0 24 24"`
                + ' width="1em" height="1em" fill="none" stroke="currentColor"'
                + ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'
                + ' aria-hidden="true">' + inner + '</svg>';
            return tmp.firstElementChild;
        }
        function renderIcons(root) {
            for (const node of (root || document).querySelectorAll('[data-icon]')) {
                if (node.getAttribute('data-icon-done') === '1') continue;
                const svg = icon(node.getAttribute('data-icon'));
                if (!svg) continue;
                node.insertBefore(svg, node.firstChild);
                node.setAttribute('data-icon-done', '1');
            }
        }
        return { icon, renderIcons };
    }

    // -----------------------------------------------------------------
    // i18n. English is the default; the choice persists in `gamebox:lang`, shared with
    // the launcher so the language carries across every page.
    //
    // `data-i18n="key"` sets textContent; keys ending in `Html` set innerHTML;
    // `data-i18n-title` / `data-i18n-aria-label` set those attributes. Games extend
    // STRINGS[loc] before bootstrap; anything dynamic subscribes for changes.
    //
    // opts: { strings, renderIcons, audio } (audio may be a getter; it's read at bootstrap). Translates once the page is parsed —
    // every page script sits at the end of <body> and registers its strings when it
    // runs, so all are in by then — and wires the topbar language + sound toggles.
    // -----------------------------------------------------------------
    const LANG_KEY = 'gamebox:lang';
    const LANG_SUPPORTED = ['en', 'zh'];
    function createI18n(opts) {
        const STRINGS = opts.strings, renderIcons = opts.renderIcons;
        const subscribers = new Set();
        // No saved choice yet: follow the browser, as the launcher and each page's <head> do.
        const pref = [].concat(navigator.languages || [], navigator.language || []).find(l => /^(zh|en)\b/i.test(l)) || 'en';
        let current = shared.readJSON(LANG_KEY, /^zh/i.test(pref) ? 'zh' : 'en');
        if (!LANG_SUPPORTED.includes(current)) current = 'en';

        function tForLocale(loc, key, ...args) {
            const table = STRINGS[loc] || STRINGS.en;
            let entry = table[key];
            if (entry == null) entry = STRINGS.en[key];
            if (entry == null) return key;
            return typeof entry === 'function' ? entry(...args) : entry;
        }
        function t(key, ...args) { return tForLocale(current, key, ...args); }

        function translateNode(rootEl) {
            if (!rootEl) return;
            for (const node of rootEl.querySelectorAll('[data-i18n]')) {
                const key = node.getAttribute('data-i18n'), text = t(key);
                if (/Html$/.test(key)) node.innerHTML = text;
                else node.textContent = text;
            }
            for (const node of rootEl.querySelectorAll('[data-i18n-title]')) {
                node.setAttribute('title', t(node.getAttribute('data-i18n-title')));
            }
            for (const node of rootEl.querySelectorAll('[data-i18n-aria-label]')) {
                node.setAttribute('aria-label', t(node.getAttribute('data-i18n-aria-label')));
            }
            // HTML strings can embed [data-icon] placeholders that re-injecting wipes.
            renderIcons(rootEl);
        }

        function setLocale(loc) {
            if (!LANG_SUPPORTED.includes(loc) || loc === current) return;
            current = loc;
            shared.writeJSON(LANG_KEY, current);
            document.documentElement.lang = current === 'zh' ? 'zh-Hant' : 'en';
            translateNode(document);
            syncLangToggle();
            for (const cb of subscribers) {
                try { cb(current); } catch (e) { console.warn('[i18n] subscriber threw', e); }
            }
        }
        function subscribe(cb) { subscribers.add(cb); return () => subscribers.delete(cb); }

        function syncLangToggle() {
            const tog = document.getElementById('lang-toggle');
            if (!tog) return;
            for (const btn of tog.querySelectorAll('button[data-lang]')) {
                const on = btn.dataset.lang === current;
                btn.classList.toggle('active', on);
                btn.setAttribute('aria-checked', on ? 'true' : 'false');
            }
        }
        function wireLangToggle() {
            const tog = document.getElementById('lang-toggle');
            if (!tog) return;
            tog.addEventListener('click', (ev) => {
                const btn = ev.target.closest('button[data-lang]');
                if (btn) setLocale(btn.dataset.lang);
            });
            syncLangToggle();
        }

        // The global sound on/off toggle, injected beside the language toggle so every
        // game puts it in the same place. It flips the shared mute preference.
        function wireSoundToggle() {
            const tog = document.getElementById('lang-toggle');
            if (!tog || !tog.parentNode || document.getElementById('sound-toggle')) return;
            const audio = opts.audio;   // read late: shells define audio after their i18n
            const btn = document.createElement('button');
            btn.id = 'sound-toggle'; btn.type = 'button'; btn.className = 'sound-toggle';
            btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4z"/><path class="wave" d="M15.5 8.5a5 5 0 0 1 0 7"/><path class="wave" d="M18.5 5.5a9 9 0 0 1 0 13"/><path class="off" d="m23 9-6 6"/><path class="off" d="m17 9 6 6"/></svg>';
            function sync() {
                const m = audio.isMuted();
                btn.classList.toggle('is-muted', m);
                btn.setAttribute('aria-pressed', m ? 'false' : 'true');
                btn.setAttribute('title', t(m ? 'soundOff' : 'soundOn'));
            }
            btn.addEventListener('click', () => { audio.unlock(); audio.toggleMuted(); sync(); });
            // One right-side group for toggle + language control keeps the topbar's
            // three-item balance (the title stays put).
            const group = document.createElement('div');
            group.className = 'topbar-actions';
            tog.parentNode.insertBefore(group, tog);
            group.appendChild(btn);
            group.appendChild(tog);
            sync();
            subscribe(sync);
        }

        function bootstrap() {
            document.documentElement.lang = current === 'zh' ? 'zh-Hant' : 'en';
            translateNode(document); // also renders [data-icon] placeholders
            document.documentElement.classList.remove('i18n-pending'); // see the inline script in the page <head>
            wireLangToggle();
            wireSoundToggle();
        }
        whenParsed(bootstrap);

        return {
            get locale() { return current; },
            setLocale, t, tForLocale, subscribe, translateNode, STRINGS,
        };
    }

    // -----------------------------------------------------------------
    // Toast — a single shared bottom-centre pill for transient notices ("link
    // copied"). Anything that needs attention should use a dialog instead.
    // -----------------------------------------------------------------
    const toast = (function () {
        let node = null, hideTimer = null;
        function show(text, ms) {
            if (!node) {
                node = document.createElement('div');
                node.className = 'toast';
                node.setAttribute('role', 'status');
                node.setAttribute('aria-live', 'polite');
                document.body.appendChild(node);
            }
            node.textContent = text || '';
            // Restart the fade so consecutive calls each get their full time.
            node.classList.remove('toast-visible');
            void node.offsetWidth;
            node.classList.add('toast-visible');
            if (hideTimer) clearTimeout(hideTimer);
            hideTimer = setTimeout(() => node.classList.remove('toast-visible'), ms || 1800);
        }
        return { show };
    })();

    // -----------------------------------------------------------------
    // PRNG — mulberry32: small, fast, reproducible from a seed.
    // -----------------------------------------------------------------
    function makeRng(seed) {
        let a = (seed >>> 0) || 1;
        return function () {
            a |= 0;
            a = (a + 0x6d2b79f5) | 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    const rng = {
        make: makeRng,
        int(r, min, maxExclusive) { return Math.floor(r() * (maxExclusive - min)) + min; },
        float(r, min, max) { return r() * (max - min) + min; },
        one(r, arr) { return arr[Math.floor(r() * arr.length)]; },
        shuffle(arr, r) {
            for (let i = arr.length - 1; i > 0; i--) {
                const j = Math.floor(r() * (i + 1));
                const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
            }
            return arr;
        },
    };

    function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }

    global.GameBoxCore = { storage, whenParsed, createAudio, createIcons, createI18n, toast, rng, clamp };
})(window);
