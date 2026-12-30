/**
 * Arcade Games — shared utilities
 *
 * Everything here is intentionally framework-free so it works on
 * GitHub Pages / file:// / `python -m http.server` with no build step.
 *
 * Its sibling shell `js/puzzle.js` exposes `window.PuzzleCommon`; this one
 * exposes `window.ArcadeCommon`. The plumbing both share (storage / i18n /
 * icons / audio synth / toast / rng / whenParsed) lives in js/shell-core.js,
 * which every page loads just before this file.
 *
 * The big difference: arcade games are real-time, so instead of the
 * puzzle "shell" (difficulty / size / reveal / hint) this file ships:
 *   - loop   : a fixed-timestep requestAnimationFrame game loop
 *   - input  : keyboard state + edge helpers
 *   - audio  : a tiny WebAudio beep synth (no asset files)
 *   - scores : per-game high-score persistence
 *   - shell  : an idle → playing → paused → over lifecycle + overlay
 */
(function (global) {
    'use strict';

    const core = global.GameBoxCore;   // js/shell-core.js, loaded just before this file
    const { storageKey, readJSON, writeJSON } = core.storage('arcadeGames', 'arcade');

    // -----------------------------------------------------------------
    // Per-game preferences (mode, difficulty, etc.)
    // -----------------------------------------------------------------

    function getPrefs(game) {
        return readJSON(storageKey('prefs', game), {});
    }

    function setPrefs(game, patch) {
        const current = getPrefs(game);
        const next = Object.assign({}, current, patch);
        writeJSON(storageKey('prefs', game), next);
        return next;
    }

    // -----------------------------------------------------------------
    // High scores
    //
    // Stored per (game, mode). `mode` lets a single game keep separate
    // leaderboards (e.g. '1p' vs '2p', or a difficulty). We keep the
    // best score plus a small ring buffer of recent runs so a launcher
    // badge / stats view can be added later without re-plumbing.
    // -----------------------------------------------------------------

    function scoreKey(game) {
        return storageKey('scores', game);
    }

    function getBest(game, mode) {
        const data = readJSON(scoreKey(game), { best: {}, recent: [] });
        return (data.best && data.best[mode || 'default']) || 0;
    }

    function submitScore(game, mode, score, meta) {
        const m = mode || 'default';
        const data = readJSON(scoreKey(game), { best: {}, recent: [] });
        if (!data.best) data.best = {};
        if (!data.recent) data.recent = [];
        const prev = data.best[m] || 0;
        const isNewBest = score > prev;
        if (isNewBest) data.best[m] = score;
        data.recent.unshift(Object.assign({
            t: Date.now(), mode: m, score,
        }, meta || {}));
        data.recent = data.recent.slice(0, 25);
        writeJSON(scoreKey(game), data);
        return { best: data.best[m] || 0, isNewBest, previous: prev };
    }

    // A progress record kept beside the bests (e.g. the furthest stage cleared): raise
    // `key` to `value` if that is higher, without logging a run. It syncs and merges
    // across devices like a best (the higher wins). Returns whether it rose.
    function raiseRecord(game, key, value) {
        const data = readJSON(scoreKey(game), { best: {}, recent: [] });
        if (!data.best) data.best = {};
        if (!(value > (data.best[key] || 0))) return false;
        data.best[key] = value;
        writeJSON(scoreKey(game), data);
        return true;
    }

    // (Stale-record resets now live in CloudSync's record MIGRATIONS — they clear both the
    // local copy AND the cloud profile, which the old localStorage-only `scoreEpoch` couldn't.)

    // High-score cloud sync (per account, across devices) is handled by the shared
    // CloudSync engine in js/cloud-sync.js. The shell just repaints when it swaps
    // accounts / merges, and nudges a sync after a new best (see createShell / gameOver).

    // -----------------------------------------------------------------
    // Math / misc helpers
    // -----------------------------------------------------------------

    const clamp = core.clamp;

    // Format an integer with thousands separators, e.g. 12345 → "12,345".
    function formatScore(n) {
        return Math.round(n).toLocaleString('en-US');
    }


    // -----------------------------------------------------------------
    // Icons — a tiny self-contained subset of Lucide (lucide.dev, ISC).
    // Kept inline so the site stays dependency-free / offline-capable.
    // Each entry is the inner markup of a 24×24 stroke icon; `icon(name)`
    // wraps it in an <svg> that inherits colour via `stroke: currentColor`
    // and scales with font-size (1em). `renderIcons(root)` fills every
    // `[data-icon]` placeholder.
    // -----------------------------------------------------------------

    const ICONS = {
        // Three interwoven loops, shared by the launcher, game and dashboard.
        tangle: '<path d="M7.6 7.5C9 1.5 15 1.5 16.4 7.5C17.1 10.8 16.3 14.1 14.4 16.2"/><path transform="rotate(120 12 13.5)" d="M7.6 7.5C9 1.5 15 1.5 16.4 7.5C17.1 10.8 16.3 14.1 14.4 16.2"/><path transform="rotate(240 12 13.5)" d="M7.6 7.5C9 1.5 15 1.5 16.4 7.5C17.1 10.8 16.3 14.1 14.4 16.2"/>',
        // lucide: blend; mirror of js/launcher.js.
        blend: '<circle cx="15" cy="9" r="7"/><circle cx="9" cy="15" r="7"/>',
        // custom: open wastebasket, shared with the launcher.
        'trash-2': '<path d="M4 7h16M9 3h6l1 4H8l1-4Zm-3 4 1 14h10l1-14M10 10v7m4-7v7"/>',
        // custom: diagonal launch arrow.
        'arrow-up-right': '<path d="M5 19 19 5M7 5h12v12"/>',
        // lucide: gift
        gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>',
        // lucide: lock (Sleigh Express's achievements still to earn)
        lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
        'arrow-left':
            '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
        // lucide: chevron-left / chevron-right (steppers)
        'chevron-left': '<path d="m15 18-6-6 6-6"/>',
        'chevron-right': '<path d="m9 18 6-6-6-6"/>',
        pause:
            '<rect x="14" y="4" width="4" height="16" rx="1"/>'
            + '<rect x="6" y="4" width="4" height="16" rx="1"/>',
        'rotate-ccw':
            '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>'
            + '<path d="M3 3v5h5"/>',
        trophy:
            '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/>'
            + '<path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/>'
            + '<path d="M4 22h16"/>'
            + '<path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/>'
            + '<path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/>'
            + '<path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
        'gamepad-2':
            '<line x1="6" x2="10" y1="11" y2="11"/>'
            + '<line x1="8" x2="8" y1="9" y2="13"/>'
            + '<line x1="15" x2="15.01" y1="12" y2="12"/>'
            + '<line x1="18" x2="18.01" y1="10" y2="10"/>'
            + '<path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.544-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z"/>',
        zap:
            '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
        target:
            '<circle cx="12" cy="12" r="10"/>'
            + '<circle cx="12" cy="12" r="6"/>'
            + '<circle cx="12" cy="12" r="2"/>',
        // lucide: slash — Cricket marks use fixed 45-degree strokes.
        slash:
            '<path d="M22 2 2 22"/>',
        // lucide: x
        x:
            '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
        // lucide: circle-x
        'circle-x':
            '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
        // custom: a dartboard (two rings + pip) with a dart arriving from the top-right
        darts:
            '<circle cx="11" cy="13" r="8"/>'
            + '<circle cx="11" cy="13" r="3.5"/>'
            + '<circle cx="11" cy="13" r="0.5"/>'
            + '<path d="m11 13 9-9"/><path d="M21 4h-3m3 0v3"/>',
        clock:
            '<circle cx="12" cy="12" r="10"/>'
            + '<polyline points="12 6 12 12 16 14"/>',
        // lucide: coins (modified) — the front coin reads "2" and the back coin "3" (Prime Zuma's prime theme), replacing the stock "1" + check
        coins:
            '<circle cx="8" cy="8" r="6"/>'
            + '<path d="M18.09 10.37A6 6 0 1 1 10.34 18"/>'
            + '<path d="M6.3 7.1Q6.3 5.8 8 5.8 9.7 5.8 9.7 7.3 9.7 8.6 6.3 10.2L9.8 10.2"/>'
            + '<g transform="rotate(12 16.3 16)"><path d="M14.8 14.1Q16 13.3 17.2 14.3 18 15.2 16.2 16.1 18 17 17.1 18 15.9 18.8 14.7 17.9"/></g>',
        heart:
            '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
        ladder:
            '<path d="M8 3v18"/><path d="M16 3v18"/>'
            + '<path d="M8 8h8"/><path d="M8 13h8"/><path d="M8 18h8"/>',
        swords:
            '<path d="m13 19 6-6"/>'
            + '<path d="M14.5 17.5 3.586 6.586A2 2 0 0 1 3 5.172V3h2.172a2 2 0 0 1 1.414.586L17.5 14.5"/>'
            + '<path d="m14.828 6.172 2.586-2.586A2 2 0 0 1 18.828 3H21v2.172a2 2 0 0 1-.586 1.414l-2.586 2.586"/>'
            + '<path d="m16 16 4 4"/><path d="m19 21 2-2"/><path d="m5 14 4 4"/><path d="m5 21-2-2"/><path d="M7.5 16.5 4 20"/>',
        // a single sword (lucide) — marks the solo "Sandbag" mode toggle
        sword:
            '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/>'
            + '<line x1="13" x2="19" y1="19" y2="13"/>'
            + '<line x1="16" x2="20" y1="16" y2="20"/>'
            + '<line x1="19" x2="21" y1="21" y2="19"/>',
        // lucide "stone" — the Rune Stones brand mark (menu card + in-game)
        stone:
            '<path d="M11.264 2.205A4 4 0 0 0 6.42 4.211l-4 8a4 4 0 0 0 1.359 5.117l6 4a4 4 0 0 0 4.438 0l6-4a4 4 0 0 0 1.576-4.592l-2-6a4 4 0 0 0-2.53-2.53z"/>'
            + '<path d="M11.99 22 14 12l7.822 3.184"/>'
            + '<path d="M14 12 8.47 2.302"/>',
        // two people (lucide) — the online PvP button
        users:
            '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>'
            + '<circle cx="9" cy="7" r="4"/>'
            + '<path d="M22 21v-2a4 4 0 0 0-3-3.87"/>'
            + '<path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
        skull:
            '<circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/>'
            + '<path d="M8 20v2h8v-2"/>'
            + '<path d="m12.5 17-.5-1-.5 1h1z"/>'
            + '<path d="M16 20a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20"/>',
        'volume-2':
            '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>'
            + '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>'
            + '<path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
        'volume-x':
            '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>'
            + '<line x1="22" x2="16" y1="9" y2="15"/>'
            + '<line x1="16" x2="22" y1="9" y2="15"/>',
        // the two Beam mirror glyphs — a "/" and a "\" drawn like the board pieces
        'mirror-slash':
            '<line x1="6" x2="18" y1="18" y2="6"/>',
        'mirror-back':
            '<line x1="6" x2="18" y1="6" y2="18"/>',
        // lucide: cat (modified) — two forehead stripes, like the runner (Night Market Dash)
        cat:
            '<path d="M12 5c.67 0 1.35.09 2 .26 1.78-2 5.03-2.84 6.42-2.26 1.4.58-.42 7-.42 7 .57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3-9-7.56c0-1.25.5-2.4 1-3.44 0 0-1.89-6.42-.5-7 1.39-.58 4.72.23 6.5 2.23A9.04 9.04 0 0 1 12 5Z"/><path d="M10 5.3v3"/><path d="M14 5.3v3"/><path d="M8 13.5v.5"/><path d="M16 13.5v.5"/><path d="M11.25 16.25h1.5L12 17l-.75-.75Z"/>',
        // lucide "fast-forward" — the speed/fast-forward toggle
        'fast-forward':
            '<polygon points="13 19 22 12 13 5 13 19"/>'
            + '<polygon points="2 19 11 12 2 5 2 19"/>',
    };

    const { icon, renderIcons } = core.createIcons(ICONS);

    // -----------------------------------------------------------------
    // i18n
    //
    // The language is the one chosen on the homepage (js/shell-core.js). Games extend the
    // table by mutating AC.i18n.STRINGS[loc] before bootstrap fires.
    //
    // `data-i18n="key"` sets textContent; keys ending in `Html` set
    // innerHTML; `data-i18n-title` / `data-i18n-aria-label` handle those
    // attributes. Anything dynamic subscribes via AC.i18n.subscribe(cb).
    // -----------------------------------------------------------------

    const STRINGS = {
        en: {
            // Shared chrome
            menu: 'Menu',
            play: 'Play',
            start: 'Start',
            pause: 'Pause',
            resume: 'Resume',
            restart: 'Restart',
            paused: 'Paused',
            sound: 'Sound',
            soundOn: 'Sound on',
            soundOff: 'Sound off',
            score: 'Score',
            best: 'Best',
            time: 'Time',
            lives: 'Lives',
            difficulty: 'Difficulty',
            howToPlay: 'How to play',
            newBest: 'New best!',
            gameOver: 'Game Over',
            youWin: 'You Win!',

            // In-game titles (keys match the games' current ids).
            colourLadderName: 'Colour Ladder',
            bulletStormName: 'Bullet Storm',
            runeStonesName: 'Rune Stones',
        },
        zh: {
            menu: '選單',
            play: '開始遊玩',
            start: '開始',
            pause: '暫停',
            resume: '繼續',
            restart: '重新開始',
            paused: '已暫停',
            sound: '音效',
            soundOn: '音效開啟',
            soundOff: '音效關閉',
            score: '分數',
            best: '最佳',
            time: '時間',
            lives: '生命',
            difficulty: '難度',
            howToPlay: '遊玩方式',
            newBest: '新紀錄！',
            gameOver: '遊戲結束',
            youWin: '你贏了！',

            colourLadderName: '彩球梯',
            bulletStormName: '彈幕風暴',
            runeStonesName: '盧恩符石',
        },
    };

    const i18n = core.createI18n({ strings: STRINGS, renderIcons, get audio() { return audio; } });
    const { t, subscribe } = i18n;
    const toast = core.toast;

    // -----------------------------------------------------------------
    // Input — keyboard state + edge detection
    //
    // A single window-level listener records which keys are currently
    // held (for continuous controls) and dispatches "pressed" callbacks
    // on the leading edge (for discrete actions). Games register a set
    // of keys they care about so browser defaults (space scrolling,
    // arrow scrolling) are prevented only for those.
    // -----------------------------------------------------------------

    function createKeyboard(opts) {
        const options = opts || {};
        const prevent = new Set(options.prevent || []);
        const held = new Set();
        const pressHandlers = [];
        let enabled = true;

        function norm(e) {
            // Normalise: use `key` but map Space consistently.
            return e.key === ' ' ? 'Space' : e.key;
        }

        function onKeyDown(e) {
            const k = norm(e);
            if (prevent.has(k) || prevent.has(e.code)) e.preventDefault();
            if (!enabled) return;
            const already = held.has(k);
            held.add(k);
            if (!already) {
                for (const h of pressHandlers) {
                    try { h(k, e); } catch (err) { console.warn('[input] press handler threw', err); }
                }
            }
        }

        function onKeyUp(e) {
            held.delete(norm(e));
        }

        function onBlur() { held.clear(); }

        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        window.addEventListener('blur', onBlur);

        return {
            isDown(...keys) { return keys.some((k) => held.has(k)); },
            onPress(handler) { pressHandlers.push(handler); return this; },
            setEnabled(v) { enabled = v; if (!v) held.clear(); },
            clear() { held.clear(); },
            destroy() {
                window.removeEventListener('keydown', onKeyDown);
                window.removeEventListener('keyup', onKeyUp);
                window.removeEventListener('blur', onBlur);
            },
        };
    }

    // -----------------------------------------------------------------
    // Loop — fixed-timestep game loop on requestAnimationFrame
    //
    // update(dt) is called with a fixed dt (default 1/60 s) as many
    // times as needed to catch up (accumulator pattern), so game
    // physics stay deterministic regardless of display refresh rate.
    // render(alpha) is called once per frame; `alpha` is the leftover
    // interpolation fraction for games that want smooth rendering.
    // A large tab-switch gap is clamped so the sim never spirals.
    // -----------------------------------------------------------------

    function createLoop(opts) {
        const step = (opts && opts.step) || (1 / 60);
        const lead = Math.min(step / 4, opts?.stepLead || 0);
        const maxFrame = (opts && opts.maxFrame) || 0.25; // clamp big gaps
        const update = (opts && opts.update) || function () {};
        const render = (opts && opts.render) || function () {};

        let rafId = null;
        let running = false;
        let last = 0;
        let acc = 0;
        let previousDelta = 0;
        // Opt-in for fixed-step games without interpolation. When callbacks
        // arrive near the simulation rate, absorb short bursts of jitter
        // without alternating a double step with a skipped frame.
        const recent = opts?.steadyStep ? new Float64Array(8) : null;
        let samples = 0, span = 0;

        function frame(now) {
            rafId = null;
            if (!running) return;
            const nowSec = now / 1000;
            let delta = nowSec - last;
            last = nowSec;
            if (delta > maxFrame) delta = maxFrame;
            acc += delta;
            // Opt-in for non-interpolating games. On a near-full callback a
            // tiny shortfall can otherwise produce a skip followed by two steps.
            // Carry the negative remainder forward. Never borrow a second step
            // or react to one late callback in an otherwise fast (120 Hz) stream.
            let steady = false;
            if (recent) {
                const slot = samples++ % recent.length;
                span += delta - recent[slot];
                recent[slot] = delta;
                steady = samples >= recent.length && delta < step * 2 &&
                    Math.abs(span / recent.length - step) < step * .16;
            }
            const tolerance = steady ? step * .42 : Math.min(previousDelta, delta) >= step * .75 ? lead : 0;
            const early = tolerance > 0 && acc < step && acc >= step - tolerance;
            // Only defer the marginal second step after a longer callback.
            // A regular 60 Hz stream must not keep a whole step in reserve.
            const defer = steady && delta > 1.1 * step && acc >= 2 * step && acc < 2.15 * step;
            previousDelta = delta;
            opts?.onFrameStart?.(now, delta, step, acc >= step, early, defer);
            let guard = 0;
            while (acc >= step || (early && guard === 0)) {
                update(step);
                acc -= step;
                if (defer) break;
                if (++guard > 300) { acc = 0; break; } // safety valve
            }
            render(early ? 0 : defer ? 1 : acc / step);
            // update() or render() may have stopped the loop, or already restarted it.
            if (running && rafId == null) rafId = requestAnimationFrame(frame);
        }

        return {
            start() {
                if (running) return;
                running = true;
                last = performance.now() / 1000;
                acc = previousDelta = 0;
                if (recent) { recent.fill(0); samples = span = 0; }
                rafId = requestAnimationFrame(frame);
            },
            stop() {
                running = false;
                if (rafId != null) cancelAnimationFrame(rafId);
                rafId = null;
            },
            isRunning() { return running; },
        };
    }

    // -----------------------------------------------------------------
    // Audio — the shared synth (js/shell-core.js) in the arcade's square-wave
    // voice, plus the shell's own named blips (audio.play('click') etc.).
    // -----------------------------------------------------------------

    const audio = (function () {
        const synth = core.createAudio({ type: 'square', volume: 0.16, noiseVolume: 0.12 });
        const tone = synth.tone;

        // A small palette of blips used by the shell itself (button click +
        // end-of-run jingles). Per-game SFX use audio.tone/noise directly.
        const SFX = {
            levelup:  () => { [523, 659, 784, 1046].forEach((f, i) =>
                              setTimeout(() => tone(f, 0.16, { type: 'square', volume: 0.14 }), i * 90)); },
            gameover: () => { [440, 330, 262].forEach((f, i) =>
                              setTimeout(() => tone(f, 0.28, { type: 'triangle', volume: 0.16 }), i * 160)); },
            click:    () => tone(660, 0.05, { type: 'square', volume: 0.10 }),
        };

        return Object.assign(synth, {
            play(name) {
                const fn = SFX[name];
                if (fn) fn();
            },
        });
    })();

    // -----------------------------------------------------------------
    // Shell — arcade lifecycle + overlay + HUD glue
    //
    // Owns the state machine (idle → playing → paused → over), the
    // fixed-timestep loop, the start/pause/over overlay panel, and the
    // Pause / Restart / Sound buttons. The game supplies update(dt) /
    // render() / reset() and drives its own HUD; when the run ends it
    // calls shell.gameOver({ score, win }).
    //
    // Expected DOM ids on the page (all optional but recommended):
    //   #overlay #overlay-badge #overlay-title #overlay-message
    //   #overlay-btn #overlay-hint
    //   #pause-btn #restart-btn #sound-btn #best
    //
    // Config:
    //   gameId       string, namespaces prefs/scores
    //   mode()       -> string, current leaderboard bucket (optional)
    //   step         fixed timestep seconds (default 1/60)
    //   preventKeys  keys whose browser default should be suppressed
    //   stepLead     optional first-step tolerance in seconds (default zero)
    //   steadyStep   opt-in timing tolerance around a matching display rate
    //   canRun()     optional; false blocks start and resume while the game cannot be shown
    //   onFrameStart(timestamp, delta, step, due, early, defer) optional RAF timing probe
    //   update(dt)   advance the sim one step (only while playing)
    //   render()     paint a frame (called every frame while playing)
    //   reset()      set up a fresh run (called right before playing)
    //   touchGuardRoots  optional elements to protect against double-tap zoom
    //   onStart()    fired after reset when a run begins
    //   onPause() / onResume()
    //   canRestart() optional; false turns Restart (button / R) off
    //   hasProgress(enough)  optional; whether Restart would lose something worth asking
    //                about. `enough` is the shell's own answer: ASK_AFTER seconds played
    //   restartLoses optional string key: what the question says is lost
    //   onHeld(ms)   optional; a run that cannot pause (canPause false) was held still
    //                this long by the question: move the game's own clocks on by as much
    //   onIdle()     optional; Restart went back to the ready screen (restartToReady)
    //   canRecord()  optional; returning false skips score persistence for this run
    //   onGameOver(result)
    //   overlayContent(state, result) -> { badge, title, message, button, hint }
    //
    // Returned object:
    //   shell.state           'idle' | 'playing' | 'paused' | 'over'
    //   shell.isPlaying()
    //   shell.keyboard        the shared ArcadeCommon keyboard instance
    //   shell.start()         begin a fresh run
    //   shell.togglePause()
    //   shell.requestRestart(action)  what the Restart button does: asks first if the run
    //                         has progress, then runs `action` (default: restart). Any other
    //                         control that throws the run away goes through this too
    //   shell.asking          true while that question is up
    //   shell.gameOver(result)
    //   shell.refreshBest()   repaint the #best HUD readout
    // -----------------------------------------------------------------

    const ASK_AFTER = 10;   // seconds played before a run counts as progress worth asking about

    function createShell(opts) {
        const gameId = opts.gameId;
        const modeFn = opts.mode || (() => 'default');
        const update = opts.update || function () {};
        const render = opts.render || function () {};
        const reset = opts.reset || function () {};
        // When true, Restart (button / R) returns to the ready overlay
        // instead of launching straight into a new run.
        const restartToReady = !!opts.restartToReady;

        const dom = {
            overlay: document.getElementById('overlay'),
            overlayBadge: document.getElementById('overlay-badge'),
            overlayTitle: document.getElementById('overlay-title'),
            overlayMessage: document.getElementById('overlay-message'),
            overlayBtn: document.getElementById('overlay-btn'),
            overlayHint: document.getElementById('overlay-hint'),
            pauseBtn: document.getElementById('pause-btn'),
            restartBtn: document.getElementById('restart-btn'),
            soundBtn: document.getElementById('sound-btn'),
            best: document.getElementById('best'),
        };

        let state = 'idle';
        let lastResult = null;
        let played = 0;        // seconds of this run actually played
        let question = null;   // the restart question while it is up
        let analyticsRuns = [];

        function finishAnalytics() {
            analyticsRuns.forEach(run => run.finish());
            analyticsRuns = [];
        }

        function startAnalytics() {
            finishAnalytics();
            if (!window.GameBoxAnalytics) return;
            const seats = typeof opts.analytics === 'function' ? opts.analytics() : Number(!!opts.analytics);
            analyticsRuns = Array.from({ length: seats }, () => window.GameBoxAnalytics.createRun({ outcomes: true }));
            analyticsRuns.forEach(run => run.start());
        }

        const keyboard = createKeyboard({
            prevent: opts.preventKeys || ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'],
        });

        const loop = createLoop({
            step: opts.step || (1 / 60),
            stepLead: opts.stepLead,
            steadyStep: opts.steadyStep,
            onFrameStart: opts.onFrameStart,
            update: (dt) => { if (state === 'playing') { played += dt; update(dt); } },
            render: (alpha) => { render(alpha); },
        });

        const shell = {
            keyboard,
            get state() { return state; },
            get asking() { return !!question; },
            isPlaying() { return state === 'playing'; },
            startAnalytics,
            finishAnalytics,
        };

        // ---------- overlay ----------

        function defaultOverlay(st, result) {
            if (st === 'idle') {
                return {
                    badge: 'gamepad-2',
                    title: t('play'),
                    message: '',
                    button: t('start'),
                    hint: '',
                };
            }
            if (st === 'paused') {
                return {
                    badge: 'pause',
                    title: t('paused'),
                    message: '',
                    button: t('resume'),
                    hint: '',
                };
            }
            // over
            const win = result && result.win;
            return {
                badge: win ? 'trophy' : 'skull',
                title: win ? t('youWin') : t('gameOver'),
                message: '',
                button: t('restart'),
                hint: '',
            };
        }

        function showOverlay(st, result) {
            if (!dom.overlay) return;
            const src = opts.overlayContent
                ? Object.assign(defaultOverlay(st, result),
                    opts.overlayContent(st, result) || {})
                : defaultOverlay(st, result);
            if (dom.overlayBadge) {
                dom.overlayBadge.innerHTML = '';
                const ic = icon(src.badge || 'gamepad-2');
                if (ic) dom.overlayBadge.appendChild(ic);
            }
            if (dom.overlayTitle) dom.overlayTitle.textContent = src.title || '';
            if (dom.overlayMessage) {
                dom.overlayMessage.innerHTML = src.message || '';
                dom.overlayMessage.hidden = !src.message;
            }
            if (dom.overlayBtn) dom.overlayBtn.textContent = src.button || t('start');
            if (dom.overlayHint) {
                dom.overlayHint.innerHTML = src.hint || '';
                dom.overlayHint.hidden = !src.hint;
            }
            dom.overlay.hidden = false;
            fitOverlay();
        }

        // The panel must fit the stage it covers, whatever the stage's shape. A landscape
        // phone makes a wide but short stage, which width-based CSS cannot see, and the
        // stage clips the panel, so its button could end up out of reach. When the card
        // would overflow, compact it; if it still does, zoom it down until it fits.
        function fitOverlay() {
            const ov = dom.overlay, card = ov && ov.querySelector('.overlay-card');
            if (!card || ov.hidden) return;
            ov.classList.remove('overlay-compact');
            card.style.zoom = '';
            const room = () => { const cs = getComputedStyle(ov); return ov.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom); };
            if (card.offsetHeight <= room()) return;
            ov.classList.add('overlay-compact');
            const need = card.offsetHeight, have = room();
            if (need > have) card.style.zoom = String(Math.max(0.5, Math.floor(have / need * 100) / 100));
        }
        if (dom.overlay && window.ResizeObserver) new ResizeObserver(fitOverlay).observe(dom.overlay);

        function hideOverlay() {
            if (dom.overlay) dom.overlay.hidden = true;
        }

        // ---------- lifecycle ----------

        const canRun = () => !opts.canRun || opts.canRun();

        function start() {
            if (!canRun()) return;
            dropQuestion();
            finishAnalytics();
            audio.unlock();
            lastResult = null;
            // With restartToReady the idle "ready" screen already shows a
            // prepared, frozen scene — play that exact one. (From 'over',
            // i.e. play-again, build a fresh scene.)
            if (!(restartToReady && state === 'idle')) reset();
            state = 'playing';
            played = 0;
            hideOverlay();
            syncButtons();
            if (typeof opts.onStart === 'function') opts.onStart();
            startAnalytics();
            loop.start();
        }

        // Return to the ready/idle screen (fresh board behind the overlay)
        // instead of launching straight into play. Used by Restart when the
        // game sets restartToReady.
        function goIdle() {
            dropQuestion();
            finishAnalytics();
            loop.stop();
            reset();
            state = 'idle';
            render(0);
            showOverlay('idle');
            syncButtons();
            if (typeof opts.onIdle === 'function') opts.onIdle();
        }

        function pause() {
            if (state !== 'playing') return;
            if (opts.canPause && !opts.canPause()) return;   // e.g. no pausing during online PvP
            state = 'paused';
            analyticsRuns.forEach(run => run.pause());
            loop.stop();
            if (typeof opts.onPause === 'function') opts.onPause();
            showOverlay('paused');
            syncButtons();
        }

        function resume() {
            if (state !== 'paused' || !canRun()) return;
            audio.unlock();
            state = 'playing';
            analyticsRuns.forEach(run => run.start());
            hideOverlay();
            if (typeof opts.onResume === 'function') opts.onResume();
            loop.start();
            syncButtons();
        }

        function togglePause() {
            if (state === 'playing') pause();
            else if (state === 'paused') resume();
        }

        function restart() {
            if (restartToReady) goIdle(); else start();
        }

        // Whether restarting now would throw away something worth asking about.
        function hasProgress() {
            if (state !== 'playing' && state !== 'paused') return false;
            const enough = played >= ASK_AFTER;
            return opts.hasProgress ? !!opts.hasProgress(enough) : enough;
        }

        // Restart by the player: ask first if the run has progress. The run stands still
        // meanwhile, and carries on (or stays paused) if the answer is no.
        function requestRestart(action) {
            const go = action || restart;
            if (question) return;
            if (!hasProgress()) { go(); return; }
            const live = state === 'playing';
            pause();
            const held = state === 'playing';   // this run has no pause: stop its loop instead
            const from = performance.now();
            if (held) loop.stop();
            question = core.ask({
                title: t('askRestart'), message: t(opts.restartLoses || 'askRestartLoses'),
                confirm: t('restart'), cancel: t(live ? 'askKeep' : 'askCancel'), live,
                onConfirm() { question = null; if (held) loop.start(); go(); },
                onCancel() {
                    question = null;
                    if (held) {
                        if (opts.onHeld) opts.onHeld(performance.now() - from);
                        loop.start();
                    } else if (live) resume();
                },
            });
        }

        // The run ended or was replaced by something else while the question was up.
        function dropQuestion() {
            if (!question) return;
            const old = question;
            question = null;
            old.close();
        }

        function gameOver(result) {
            if (state !== 'playing' && state !== 'paused') return;
            dropQuestion();
            state = 'over';
            analyticsRuns.forEach(run => run.settle()); // Reached an ending; finishing afterwards is not a quit.
            finishAnalytics();
            loop.stop();
            lastResult = result || {};
            // Persist the score to the high-score table.
            const score = lastResult.score || 0;
            const rec = opts.canRecord && !opts.canRecord() ? { best: 0, isNewBest: false } :
                submitScore(gameId, modeFn(), score, lastResult.meta);
            lastResult.best = rec.best;
            lastResult.isNewBest = rec.isNewBest;
            refreshBest();
            if (rec.isNewBest && rec.previous > 0) window.GameBoxAnalytics?.beat?.();
            if (rec.isNewBest && window.CloudSync) window.CloudSync.sync();   // mirror the new best to the cloud profile
            if (typeof opts.onGameOver === 'function') opts.onGameOver(lastResult);
            audio.play(lastResult.win ? 'levelup' : 'gameover');
            showOverlay('over', lastResult);
            syncButtons();
        }

        function refreshBest() {
            if (dom.best) dom.best.textContent = formatScore(getBest(gameId, modeFn()));
        }

        // ---------- buttons ----------

        function syncButtons() {
            if (dom.pauseBtn) {
                const canPause = (state === 'playing' || state === 'paused') && (opts.canPause ? opts.canPause() : true);
                dom.pauseBtn.disabled = !canPause;
                const label = dom.pauseBtn.querySelector('[data-role="pause-label"]');
                if (label) label.textContent = state === 'paused' ? t('resume') : t('pause');
            }
            if (dom.restartBtn) {
                dom.restartBtn.disabled = state === 'idle' || (opts.canRestart ? !opts.canRestart() : false);
            }
        }

        function syncSoundBtn() {
            if (!dom.soundBtn) return;
            const muted = audio.isMuted();
            dom.soundBtn.classList.toggle('is-muted', muted);
            dom.soundBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
            dom.soundBtn.setAttribute('title', t(muted ? 'soundOff' : 'soundOn'));
            const ic = dom.soundBtn.querySelector('[data-role="sound-icon"]');
            if (ic) {
                ic.innerHTML = '';
                ic.setAttribute('data-icon-done', '0');
                const svg = icon(muted ? 'volume-x' : 'volume-2');
                if (svg) ic.appendChild(svg);
            }
        }

        if (dom.overlayBtn) {
            dom.overlayBtn.addEventListener('click', () => {
                audio.play('click');
                if (state === 'idle' || state === 'over') start();
                else if (state === 'paused') resume();
            });
        }
        if (dom.pauseBtn) {
            dom.pauseBtn.addEventListener('click', () => { audio.play('click'); togglePause(); });
        }
        if (dom.restartBtn) {
            dom.restartBtn.addEventListener('click', () => {
                if (opts.canRestart && !opts.canRestart()) return;
                audio.play('click');
                requestRestart();
            });
        }
        if (dom.soundBtn) {
            dom.soundBtn.hidden = true;   // retired: the sound toggle now lives in the topbar, beside the language toggle
            dom.soundBtn.addEventListener('click', () => {
                audio.toggleMuted();
                syncSoundBtn();
                if (!audio.isMuted()) audio.play('click');
            });
        }

        // Global keyboard shortcuts (game-agnostic). The game's own key
        // handling runs independently and checks shell.isPlaying().
        keyboard.onPress((k) => {
            if ((k === 'Space' || k === 'Enter') && (state === 'idle' || state === 'over')) {
                start();
                return;
            }
            if (k === 'Escape' || k === 'p' || k === 'P') {
                togglePause();
                return;
            }
            if (k === 'r' || k === 'R') {
                if (opts.canRestart && !opts.canRestart()) return;
                if (state !== 'idle') requestRestart();
                return;
            }
            if (k === 'm' || k === 'M') {
                audio.toggleMuted();
                syncSoundBtn();
            }
        });

        // Auto-pause when the tab loses focus mid-game.
        document.addEventListener('visibilitychange', () => {
            if (document.hidden && state === 'playing') pause();
        });
        window.addEventListener('gamebox:pause', pause);   // the announcements opened over the game

        for (const root of opts.touchGuardRoots || [document]) core.guardDoubleTap(root);

        // Re-paint the overlay for the CURRENT state. A game calls this after
        // changing something the overlay text depends on while not actively
        // playing (e.g. switching mode on the ready screen) so the panel's
        // message/hint stay in sync with the staged choice.
        function refreshOverlay() {
            if (state === 'idle') showOverlay('idle');
            else if (state === 'paused') showOverlay('paused');
            else if (state === 'over') showOverlay('over', lastResult);
        }
        // React to locale changes: re-show whatever panel is up so its
        // text re-localises, and refresh the button labels.
        subscribe(() => { refreshOverlay(); syncButtons(); syncSoundBtn(); });

        // ---------- boot ----------

        refreshBest();

        // Repaint the Best readout whenever CloudSync swaps accounts or merges cloud data.
        // Re-pull now: CloudSync's first sync can land before this shell exists (net.js is
        // deferred) and that repaint is lost; syncing again (listener now registered) re-applies
        // the cloud best. No-op for guests.
        if (window.CloudSync) { window.CloudSync.onApplied(refreshBest); window.CloudSync.sync(); }
        syncButtons();
        syncSoundBtn();
        showOverlay('idle');

        shell.start = start;
        shell.pause = pause;
        shell.resume = resume;
        shell.togglePause = togglePause;
        shell.requestRestart = requestRestart;
        shell.gameOver = gameOver;
        shell.goIdle = goIdle;             // return to the ready screen (stops the loop, re-shows idle overlay)
        shell.refreshBest = refreshBest;
        shell.syncButtons = syncButtons;   // let games refresh pause/restart enablement (e.g. online start/end)
        shell.refreshOverlay = refreshOverlay;

        return shell;
    }

    // -----------------------------------------------------------------
    // Online: the service behind rooms (window.ArcadeNet, js/net/net.js)
    // -----------------------------------------------------------------

    // Resolves with it once it and its rooms have finished loading, which a tap right after the page
    // opens has to wait for. It may say `ok: false` (no Firebase): that is for the game to explain.
    // Rejects when it does not arrive, at the latest after 15 seconds; asking again tries again.
    async function onlineService() {
        if (!window.ArcadeNet) {
            let done;
            const loaded = new Promise((resolve, reject) => {
                const late = setTimeout(() => reject(Object.assign(new Error('Online initialization timed out'), { code: 'room/init-timeout' })), 15000);
                window.addEventListener('arcade-net-ready', resolve, { once: true });
                done = () => { clearTimeout(late); window.removeEventListener('arcade-net-ready', resolve); };
            });
            // Both observed at once, so a failed import cannot leave a rejected timer behind.
            try { await Promise.all([import(new URL('../js/net/net.js', location.href).href), loaded]); } finally { done(); }
        }
        const net = window.ArcadeNet;
        if (net && net.ok && net.rooms && net.rooms.ready) await net.rooms.ready();
        return net;
    }

    // -----------------------------------------------------------------
    // Stage: a 2D canvas drawn in units of its own (W × H), whatever its size on the page
    // -----------------------------------------------------------------

    function createStage(canvas, W, H) {
        const ctx = canvas.getContext('2d');
        let font = null;
        // The canvas at the screen's sharpness, up to twice. Clears it, so draw again after.
        function fit() {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = W * dpr;
            canvas.height = H * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        fit();
        return {
            ctx, fit,
            // Where a pointer event is, in the stage's units.
            point(e) {
                const rect = canvas.getBoundingClientRect();
                return { x: (e.clientX - rect.left) / rect.width * W, y: (e.clientY - rect.top) / rect.height * H };
            },
            roundRect(x, y, w, h, r) {      // the path only: the caller fills or strokes it
                ctx.beginPath();
                ctx.moveTo(x + r, y);
                ctx.arcTo(x + w, y, x + w, y + h, r);
                ctx.arcTo(x + w, y + h, x, y + h, r);
                ctx.arcTo(x, y + h, x, y, r);
                ctx.arcTo(x, y, x + w, y, r);
                ctx.closePath();
            },
            // The page's display font, to end a ctx.font with.
            font: () => font || (font = getComputedStyle(document.body).getPropertyValue('--font-display') || '"Segoe UI", system-ui, sans-serif'),
        };
    }

    // -----------------------------------------------------------------
    // Choice: a row of buttons picking something for the next run (difficulty, mode).
    // The pick is remembered; the run in progress keeps its own until the game takes `value`.
    // -----------------------------------------------------------------

    // opts: gameId, pref      where the pick is remembered
    //       seg, attr         the row, and the attribute its buttons carry their value in (data-<attr>)
    //       valid(v), first   which values there are, and the one to start with
    //       running()         what the current run uses: marked while it is not the pick
    //       picked()          after another pick: apply it, or sync() to only show it
    function createChoice(opts) {
        const saved = getPrefs(opts.gameId)[opts.pref];
        const choice = { value: opts.valid(saved) ? saved : opts.first, sync };
        function sync() {
            if (!opts.seg) return;
            for (const button of opts.seg.querySelectorAll(`button[data-${opts.attr}]`)) {
                const value = button.dataset[opts.attr], on = value === choice.value;
                button.classList.toggle('active', on);
                button.classList.toggle('committed', !on && value === opts.running());
                button.setAttribute('aria-checked', String(on));
            }
        }
        if (opts.seg) opts.seg.addEventListener('click', e => {
            const button = e.target.closest(`button[data-${opts.attr}]`);
            if (!button) return;
            audio.unlock();
            const value = button.dataset[opts.attr];
            if (!opts.valid(value) || value === choice.value) return;
            choice.value = value;
            setPrefs(opts.gameId, { [opts.pref]: value });
            opts.picked();
        });
        return choice;
    }

    // -----------------------------------------------------------------
    // Public surface
    // -----------------------------------------------------------------

    global.ArcadeCommon = {
        whenParsed: core.whenParsed,
        storage: { readJSON, writeJSON, storageKey },
        prefs: { get: getPrefs, set: setPrefs },
        scores: { best: getBest, submit: submitScore, raise: raiseRecord },
        rng: core.rng,
        math: { clamp },
        format: { score: formatScore },
        icon,
        icons: { render: renderIcons },
        i18n,
        toast,
        input: { keyboard: createKeyboard },
        loop: { create: createLoop },
        audio,
        online: { service: onlineService },
        stage: { create: createStage },
        choice: { create: createChoice },
        shell: { create: createShell },
    };
})(window);
