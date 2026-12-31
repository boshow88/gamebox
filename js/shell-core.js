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
 *   ask(opts)              the question before something is thrown away (Restart, New Game)
 *   rng                    seeded mulberry32 + helpers
 *   guardDoubleTap(root)   no zoom on iPhones when something is tapped twice
 *   whenParsed(fn)         run fn once the document is parsed (see below)
 *
 * It also moves tabs left open on to the newest version (keepCurrent).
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
        // The home page used to write 1 and 0.
        let muted = [true, 1].includes(shared.readJSON(MUTE_KEY, false));
        let stale = false;   // stopped, or the page was in the background, since the engine last started
        let seen = null;     // [wall clock, engine clock] at the last look

        function ensureCtx() {
            if (ctx) return ctx;
            const A = global.AudioContext || global.webkitAudioContext;
            if (!A) return null;
            try { ctx = new A(); } catch (e) { ctx = null; }
            if (ctx) ctx.onstatechange = () => { if (ctx.state === 'running') flush(); };
            return ctx;
        }
        // A locked phone or a call leaves the engine 'interrupted' on iOS, or 'running' but silent
        // with its clock stopped. The first only needs resume(); the second a full stop and start.
        function wake(c) {
            const go = () => { const p = c.resume(); if (p) p.catch(() => {}); };
            try {
                if (c.state !== 'running') { stale = false; seen = null; go(); return; }
                const now = performance.now(), look = !seen || now - seen[0] > 500;
                const stuck = seen && look && c.currentTime === seen[1];
                if (look) seen = [now, c.currentTime];
                if (!stale && !stuck) return;
                stale = false; seen = null;
                c.suspend().then(go, go);
            } catch (e) {}
        }
        document.addEventListener('visibilitychange', () => { if (document.hidden) stale = true; });
        // A stopped engine keeps every sound it is given and plays them all at once when it starts,
        // which may be a minute later (iOS wants a tap first). So a sound waits here instead, and is
        // dropped unless the engine starts right away.
        let waiting = [];
        function flush() {
            const from = performance.now() - 300, list = waiting;
            waiting = [];
            for (const [at, play] of list) if (at >= from) play();
        }
        function live(play) {
            if (muted) return null;
            const c = ensureCtx();
            if (!c) return null;
            wake(c);
            if (c.state === 'running') return c;
            const now = performance.now();
            waiting = waiting.filter(w => w[0] >= now - 300);
            waiting.push([now, play]);
            return null;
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
            const c = live(() => tone(freq, dur, opts)); if (!c) return;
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
            const c = live(() => noise(dur, opts)); if (!c) return;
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
            unlock() { const c = ensureCtx(); if (c) wake(c); },
            // 停下時讓音訊引擎休息；unlock() 或下一個音效會喚醒它。
            rest() { if (ctx && ctx.state === 'running') { stale = true; try { ctx.suspend(); } catch (e) {} } },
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
    // runs, so all are in by then — and fills the top bar's right side.
    // -----------------------------------------------------------------
    // Strings both shells' questions use (ask, below); a shell or game may override any.
    const SHARED_STRINGS = {
        en: {
            askRestart: 'Restart this run?', askRestartLoses: 'Its progress and score will not be kept.',
            askNewGame: 'Start a new puzzle?', askNewGameLoses: 'Your progress on this one will not be kept.',
            askReset: 'Reset this puzzle?', askResetLoses: 'The board will be cleared and the clock will start over.',
            askKeep: 'Keep playing', askCancel: 'Cancel',
        },
        zh: {
            askRestart: '要重新開始嗎？', askRestartLoses: '這一局的進度和分數都不會保留。',
            askNewGame: '要換一題新的嗎？', askNewGameLoses: '這一題目前的進度不會保留。',
            askReset: '要重設這一題嗎？', askResetLoses: '盤面會清空，計時也會從頭開始。',
            askKeep: '繼續玩', askCancel: '取消',
        },
    };
    const LANG_KEY = 'gamebox:lang';
    const LANG_SUPPORTED = ['en', 'zh'];
    function createI18n(opts) {
        const STRINGS = opts.strings, renderIcons = opts.renderIcons;
        for (const loc of LANG_SUPPORTED) STRINGS[loc] = Object.assign({}, SHARED_STRINGS[loc], STRINGS[loc]);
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
            for (const cb of subscribers) {
                try { cb(current); } catch (e) { console.warn('[i18n] subscriber threw', e); }
            }
        }
        function subscribe(cb) { subscribers.add(cb); return () => subscribers.delete(cb); }

        // The language is one for the whole site: follow it when it is changed on another page
        // while this one waits in another tab or behind the Back button.
        function followSite() { setLocale(shared.readJSON(LANG_KEY, current)); }
        if (typeof window !== 'undefined') {
            window.addEventListener('storage', (e) => { if (e.key === LANG_KEY) followSite(); });
            window.addEventListener('pageshow', (e) => { if (e.persisted) followSite(); });
        }

        // What every game page has at the right of its top bar: the bell and the sound switch
        // (the shared mute preference). A game may add its own before the sound switch.
        function wireTopbar() {
            const group = document.querySelector('.game-topbar .topbar-actions');
            if (!group || document.getElementById('sound-toggle')) return;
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
            group.append(btn);
            if (global.GameBoxBell) global.GameBoxBell.mount(group);   // js/announcement-bell.js
            sync();
            subscribe(sync);
        }

        function bootstrap() {
            document.documentElement.lang = current === 'zh' ? 'zh-Hant' : 'en';
            translateNode(document); // also renders [data-icon] placeholders
            document.documentElement.classList.remove('i18n-pending'); // see the inline script in the page <head>
            wireTopbar();
            if (global.GameBoxFooter) global.GameBoxFooter.mount({ locale: () => current, setLocale, subscribe });   // js/site-footer.js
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
    // Ask — the one question shown before a press throws something away. The shells call
    // it (requestRestart in js/arcade.js, askFirst in js/puzzle.js); games don't.
    //
    //   ask({ title, message, confirm, cancel, live, onConfirm, onCancel }) -> { close() }
    //
    // The safe answer has the focus, and Esc or Back gives it. `live` says a real-time run
    // was interrupted: the question lands where the player was tapping, so the losing button
    // stays dimmed for a second and a tap beside the card does nothing. close() takes the
    // question away unanswered. One at a time: while one is up, ask() returns null.
    // -----------------------------------------------------------------
    const ask = (function () {
        let open = null;
        // The page's own shortcuts sleep while a question is up. This file loads before the
        // games, so this listener comes before any of theirs. Tab, Esc, Enter and Space still
        // work: the browser handles those itself. A key held down since before must not answer.
        if (typeof document !== 'undefined') window.addEventListener('keydown', (e) => {
            if (!open) return;
            e.stopImmediatePropagation();
            if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
        }, true);

        return function ask(opts) {
            if (open) return null;
            const dialog = document.createElement('dialog');
            if (!dialog.showModal) { opts.onConfirm(); return null; }   // before Safari 15.4: act at once, as ever
            const part = (tag, className, text) => {
                const node = document.createElement(tag);
                node.className = className;
                node.textContent = text;
                return node;
            };
            const card = part('div', 'ask-card', '');
            const title = part('h2', 'ask-title', opts.title), message = part('p', 'ask-message', opts.message);
            const keep = part('button', 'btn btn-primary', opts.cancel), lose = part('button', 'btn', opts.confirm);
            const actions = part('div', 'ask-actions', '');
            title.id = 'ask-title'; message.id = 'ask-message';
            keep.type = lose.type = 'button';
            keep.autofocus = true;
            keep.dataset.ask = 'keep'; lose.dataset.ask = 'lose';
            actions.append(keep, lose);
            card.append(title, message, actions);
            dialog.className = 'ask';
            dialog.setAttribute('role', 'alertdialog');
            dialog.setAttribute('aria-labelledby', title.id);
            dialog.setAttribute('aria-describedby', message.id);
            dialog.append(card);

            const question = { close: () => finish() };
            function finish(answer) {
                if (open !== question) return;
                open = null;
                clearTimeout(waking);
                title.id = message.id = '';      // the next question may open while this one still fades
                dialog.close();
                Promise.allSettled(dialog.getAnimations().map(a => a.finished)).then(() => dialog.remove());
                if (answer) answer();
            }
            lose.disabled = true;
            const waking = setTimeout(() => { lose.disabled = false; }, opts.live ? 1000 : 300);
            keep.addEventListener('click', () => finish(opts.onCancel));
            lose.addEventListener('click', () => { if (!lose.disabled) finish(opts.onConfirm); });
            dialog.addEventListener('click', (e) => { if (e.target === dialog && !opts.live && !lose.disabled) finish(opts.onCancel); });
            dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish(opts.onCancel); });
            dialog.addEventListener('close', () => finish(opts.onCancel));
            open = question;
            document.body.append(dialog);
            dialog.showModal();
            return question;
        };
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

    // -----------------------------------------------------------------
    // Seasons — time-window decoration shared by the launcher and every game page.
    // Each season runs from `from` up to (not including) `to`, as [month, day, hour,
    // minute] on the device's local clock, every year; a window may cross the new year.
    // While one runs <html> gets `season-<id>`, css/seasonal.css is loaded and, if the
    // season has lights, a light string hangs across the top of the page. Nothing is
    // loaded otherwise. A new holiday is one more row in SEASONS plus its rules in
    // css/seasonal.css. A page may name a season to wear when no holiday is on:
    // <html data-default-season="<id>">.
    // localStorage 'gamebox:season-preview' = '<id>' shows that season at any time.
    // -----------------------------------------------------------------
    const SEASONS = [{ id: 'christmas', from: [12, 23, 4, 0], to: [12, 26, 4, 0], lights: true }];
    const SEASON_PREVIEW_KEY = 'gamebox:season-preview';
    // The season's window that starts in `year`: [start, end).
    function seasonWindow(s, year) {
        const at = (y, p) => new Date(y, p[0] - 1, p[1], p[2] || 0, p[3] || 0);
        const start = at(year, s.from), end = at(year, s.to);
        return [start, end > start ? end : at(year + 1, s.to)];
    }
    function season(date) {
        const d = date || new Date();
        const now = SEASONS.find(s => [d.getFullYear() - 1, d.getFullYear()].some(y => { const w = seasonWindow(s, y); return d >= w[0] && d < w[1]; }));
        if (now) return now.id;
        try {
            const preview = localStorage.getItem(SEASON_PREVIEW_KEY);
            return SEASONS.some(s => s.id === preview) ? preview : null;
        } catch (e) { return null; }
    }
    // The season a page wears: the holiday on now, else the page's own default if it
    // names a known season.
    function seasonFor(date, fallback) {
        return season(date) || (SEASONS.some(s => s.id === fallback) ? fallback : null);
    }
    // The next moment any season starts or ends after `date`.
    function nextSeasonChange(date) {
        const d = date || new Date();
        let next = null;
        SEASONS.forEach(s => [d.getFullYear() - 1, d.getFullYear(), d.getFullYear() + 1].forEach(y => {
            seasonWindow(s, y).forEach(t => { if (t > d && (!next || t < next)) next = t; });
        }));
        return next;
    }
    // How long to wait before checking the season again: just past its next change,
    // and at least once a day.
    function seasonDelay(date) {
        const d = date || new Date(), next = nextSeasonChange(d);
        return Math.max(50, Math.min(next ? next - d + 50 : Infinity, 86400000));
    }
    function seasonLights() {
        const garland = document.createElement('div');
        garland.className = 'season-lights';
        garland.setAttribute('aria-hidden', 'true');
        let wire = 'M0 1';
        for (let s = 0; s < 8; s++) wire += 'Q' + (s * 12.5 + 6.25) + ' 9 ' + (s + 1) * 12.5 + ' 1';
        garland.innerHTML = '<svg viewBox="0 0 100 10" preserveAspectRatio="none"><path d="' + wire + '"/></svg>';
        const colors = ['#ff5f5f', '#ffd45c', '#62d98f', '#6cb6ff'];
        for (let i = 0; i < 24; i++) {
            const bulb = document.createElement('i');
            // Hang each bulb on the wire: three per span, each span sagging to its middle.
            const t = ((i + 0.5) / 3) % 1;
            bulb.style.cssText = '--x:' + (i + 0.5) / 24 * 100 + '%;--sag:' + (16 * t * (1 - t) / 4).toFixed(3)
                + ';--color:' + colors[i % 4] + ';--delay:' + -(i % 4) * 0.45 + 's';
            garland.append(bulb);
        }
        return garland;
    }
    const seasonSheet = typeof document !== 'undefined' && document.currentScript
        ? new URL('../css/seasonal.css', document.currentScript.src).href : null;
    function decorateSeason() {
        let current = null, timer = null, sheet = null, garland = null;
        function hang() {
            const spec = SEASONS.find(s => s.id === current);
            if (spec && spec.lights && !garland && document.body) { garland = seasonLights(); document.body.prepend(garland); }
        }
        function apply() {
            clearTimeout(timer);
            const next = seasonFor(new Date(), document.documentElement.dataset.defaultSeason);
            if (next !== current) {
                if (current) document.documentElement.classList.remove('season-' + current);
                if (garland) { garland.remove(); garland = null; }
                current = next;
                if (current) {
                    document.documentElement.classList.add('season-' + current);
                    if (!sheet && seasonSheet) {
                        sheet = document.createElement('link');
                        sheet.rel = 'stylesheet'; sheet.href = seasonSheet;
                        sheet.addEventListener('load', hang);
                        document.head.append(sheet);
                    } else hang();
                }
            }
            timer = setTimeout(apply, seasonDelay());
        }
        whenParsed(apply);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) apply(); });
        window.addEventListener('pageshow', apply);
    }
    if (typeof document !== 'undefined') decorateSeason();

    // -----------------------------------------------------------------
    // Tabs left open move on to the newest version. A tab can stay open for weeks, and one
    // that Chrome unloaded or restored runs the files it kept without asking the site.
    // The host names each file's version (an ETag; the GitHub address, the deploy time), so a
    // page is old when a script or style it runs has another version on the site now: no
    // version number to maintain. It then reloads, but never during a round, in a room, over a
    // dialog in use or text half written.
    // -----------------------------------------------------------------
    const UPDATE_KEY = 'gamebox:site-files';          // { url: [at, version] }: the last answers, shared by every page
    const UPDATED_KEY = 'gamebox:updated-to';         // per tab: the versions it last reloaded for
    const CHECK_MS = 10 * 60_000;                     // how long an answer is good for, and how long away is "away"
    const SAME_DEPLOY_MS = 60_000;                    // GitHub's servers stamp one deploy a few seconds apart
    const QUIET_MS = 2 * 60_000;                      // between rounds: this long without input
    function keepCurrent() {
        // Checks name themselves; anywhere else only the published site updates itself.
        if (!global.GAMEBOX_UPDATE_CHECK && (!['gamebox-play.pages.dev', 'boshow88.github.io'].includes(location.hostname) || navigator.webdriver)) return;
        let running = null;                           // url -> the version this page runs, read once as it opens
        const typed = new Set();                      // fields someone has written in
        let used = false, touched = false, lastInput = 0, hiddenAt = 0, stale = '', waiting = null, updating = false;

        function busy() {
            if (global.GameBoxInRoom || document.fullscreenElement) return true;
            // Some games open their setup by themselves: a dialog counts once the page is in use.
            if (touched && document.querySelector('dialog[open], [aria-modal="true"]')) return true;
            if ([...typed].some(field => field.value && field.getClientRects().length)) return true;
            // Without the statistics script (blocked) nothing says whether a round is on.
            const analytics = global.GameBoxAnalytics;
            return analytics && analytics.playing ? analytics.playing() : used;
        }
        const quiet = () => !document.hidden && !busy() && (!touched || Date.now() - lastInput >= QUIET_MS);

        const ours = () => [...new Set(performance.getEntriesByType('resource').map(entry => entry.name.split('#')[0])
            .filter(url => url.startsWith(location.origin + '/') && /\.(m?js|css)(\?|$)/.test(url)))];
        async function versions(urls, how) {
            const found = {}, left = [...urls];
            await Promise.all(Array.from({ length: 6 }, async () => {
                for (let url; (url = left.pop());) {
                    const answer = await fetch(url, how).catch(() => null);
                    if (!answer?.ok) continue;
                    answer.body?.cancel().catch(() => {});
                    // Compressed or not (W/), it is the same version.
                    found[url] = answer.headers.get('last-modified') || (answer.headers.get('etag') || '').replace(/^W\//, '');
                }
            }));
            return found;
        }
        function differs(own, live) {
            if (!own || !live || own === live) return false;
            return own.startsWith('"') || !(Math.abs(Date.parse(own) - Date.parse(live)) <= SAME_DEPLOY_MS);
        }

        let asking = false;
        async function check() {
            if (document.hidden || stale || !running || asking) return;
            asking = true;
            const own = await running, now = Date.now();
            let known = {};
            try { known = JSON.parse(localStorage.getItem(UPDATE_KEY)) || {}; } catch (e) { /* ask again */ }
            known = Object.fromEntries(Object.entries(known).filter(([, [at]]) => at <= now && now - at < CHECK_MS));
            const live = await versions(Object.keys(own).filter(url => !known[url]), { method: 'HEAD', cache: 'no-store' });
            for (const url of Object.keys(live)) known[url] = [now, live[url]];
            try { localStorage.setItem(UPDATE_KEY, JSON.stringify(known)); } catch (e) { /* no storage: ask again next time */ }
            asking = false;
            stale = Object.keys(own).filter(url => known[url] && differs(own[url], known[url][1])).sort().map(url => url + ' ' + known[url][1]).join('\n');
            if (!stale) return;
            waiting = setInterval(update, 15_000);
            update();
        }

        async function update() {
            if (updating || !quiet()) return;
            // One reload per version and tab: a copy that stays old must not loop.
            try {
                if (sessionStorage.getItem(UPDATED_KEY) === stale) { clearInterval(waiting); return; }
            } catch (e) { clearInterval(waiting); return; }
            updating = true;
            // A reload may still reuse scripts and styles fetched minutes ago: renew them first.
            await Promise.race([
                Promise.allSettled(ours().map(url => fetch(url, { cache: 'reload' }))),
                new Promise(resolve => setTimeout(resolve, 5000))
            ]);
            updating = false;
            if (!quiet()) return;
            try { sessionStorage.setItem(UPDATED_KEY, stale); } catch (e) { clearInterval(waiting); return; }
            clearInterval(waiting);
            location.reload();
        }

        for (const type of ['pointerdown', 'keydown', 'wheel', 'touchmove']) {
            global.addEventListener(type, () => { used = touched = true; lastInput = Date.now(); }, { capture: true, passive: true });
        }
        document.addEventListener('input', event => {
            if (event.target.matches?.('textarea, input:not([type]), input[type="text"], input[type="search"]')) typed.add(event.target);
        }, true);
        function visible() {
            if (document.hidden) { hiddenAt = Date.now(); return; }
            // Back after a while: the page may change before the next touch.
            if (hiddenAt && Date.now() - hiddenAt >= CHECK_MS) touched = false;
            hiddenAt = 0;
            if (stale) update(); else check();
        }
        document.addEventListener('visibilitychange', visible);
        global.addEventListener('pageshow', event => { if (event.persisted) visible(); });
        global.addEventListener('load', () => setTimeout(() => {
            // The copies the browser kept are the ones this page runs; another tab may renew them later.
            running = versions(ours(), { cache: 'force-cache' });
            check();
        }, 0), { once: true });
        setInterval(check, 30 * 60_000);
    }
    if (typeof document !== 'undefined' && typeof location !== 'undefined') keepCurrent();

    // iOS Safari doesn't reliably honour CSS `touch-action` for double-tap-to-zoom (it ignores
    // it on <canvas> and <svg>, whatever an HTML ancestor says), so a quick double tap would zoom
    // the page. This cancels the quick second touchend, which kills the zoom and the click it
    // would have made, and sends a real click instead so buttons and cells still work. Games that
    // act on pointer events don't notice that click.
    // A finger that has travelled was a swipe and gets no click, or two quick swipes that end on
    // a button would press it.
    function guardDoubleTap(root) {
        let lastT = 0, lastX = 0, lastY = 0, downX = 0, downY = 0;
        root.addEventListener('touchstart', (e) => {
            downX = e.changedTouches[0].clientX; downY = e.changedTouches[0].clientY;
        }, { passive: true });
        root.addEventListener('touchend', (e) => {
            if (e.changedTouches.length !== 1) { lastT = 0; return; }
            const { clientX, clientY } = e.changedTouches[0], now = Date.now();
            const near = Math.abs(clientX - lastX) < 40 && Math.abs(clientY - lastY) < 40;
            if (now - lastT <= 350 && near) {
                e.preventDefault();
                const swiped = Math.hypot(clientX - downX, clientY - downY) > 30;
                const el = !swiped && document.elementFromPoint(clientX, clientY);
                if (el) el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX, clientY }));
            }
            lastT = now; lastX = clientX; lastY = clientY;
        }, { passive: false });
    }

    global.GameBoxCore = { storage, whenParsed, guardDoubleTap, createAudio, createIcons, createI18n, toast, ask, rng, clamp, season, seasonFor, nextSeasonChange, seasonDelay };
})(window);
