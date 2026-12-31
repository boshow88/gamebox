/**
 * Puzzle Games — shared utilities
 *
 * Everything in here is intentionally framework-free so it works on
 * GitHub Pages / file:// / `python -m http.server` without any build.
 *
 * The plumbing shared with the arcade shell (js/arcade.js) — storage, i18n,
 * icons, audio synth, toast, rng, whenParsed — lives in js/shell-core.js,
 * which every page loads just before this file.
 */
(function (global) {
    'use strict';

    const core = global.GameBoxCore;   // js/shell-core.js, loaded just before this file
    const { storageKey, readJSON, writeJSON } = core.storage('puzzleGames', 'puzzle');

    // -----------------------------------------------------------------
    // Audio — a minimal WebAudio synth (no asset files), mirrored from the arcade
    // shell. Mute is the SHARED global preference `gamebox:muted`, so one toggle
    // silences every game. Games pass a `solveSound` to shell.create for the win.
    // -----------------------------------------------------------------
    const audio = core.createAudio({ type: 'triangle', volume: 0.14, noiseVolume: 0.1 });

    // -----------------------------------------------------------------
    // Solved-puzzle log
    //
    // We store the *count* of solves and the fastest solve per
    // (game,size,difficulty), plus a small ring buffer of recent solves.
    // The launcher's "Records & achievements" shows the fastest times, the year recap counts too, and
    // CloudSync carries them to a signed-in account (js/cloud-sync.js).
    // -----------------------------------------------------------------

    function logSolve(game, size, difficulty, elapsedMs) {
        const key = storageKey('solves', game);
        const data = readJSON(key, { byBucket: {}, best: {}, recent: [] });
        const bucket = `${size}x${size}:${difficulty}`;
        data.byBucket = data.byBucket || {};
        data.byBucket[bucket] = (data.byBucket[bucket] || 0) + 1;
        data.best = data.best || {};
        const ms = Math.round(elapsedMs);
        if (ms > 0 && data.best[bucket] > ms) global.GameBoxAnalytics?.beat?.();
        if (ms > 0 && !(data.best[bucket] <= ms)) data.best[bucket] = ms;
        data.recent = Array.isArray(data.recent) ? data.recent : [];
        data.recent.unshift({
            t: Date.now(),
            size,
            difficulty,
            elapsedMs: elapsedMs || null,
        });
        data.recent = data.recent.slice(0, 25);
        writeJSON(key, data);
    }

    // -----------------------------------------------------------------
    // Timer
    // -----------------------------------------------------------------

    function createTimer(displayEl) {
        // `startedAt` is the *effective* start: on resume it's back-dated by
        // the already-elapsed time so the display continues seamlessly.
        let startedAt = null;
        let stopped = true;
        let elapsedMs = 0; // time accumulated as of the last stop()
        let turn = 0;      // the wake-up at the next full second

        function format(ms) {
            const s = Math.floor(ms / 1000);
            const mm = String(Math.floor(s / 60)).padStart(2, '0');
            const ss = String(s % 60).padStart(2, '0');
            return `${mm}:${ss}`;
        }

        // The display changes once a second, so it runs once a second: when the second turns.
        // Never in the background; coming back shows the right time at once.
        function tick() {
            clearTimeout(turn);
            if (stopped || document.hidden) return;
            const ms = Date.now() - startedAt;
            if (displayEl) displayEl.textContent = format(ms);
            turn = setTimeout(tick, 1000 - ms % 1000);
        }
        document.addEventListener('visibilitychange', tick);

        return {
            start() {
                stopped = false;
                startedAt = Date.now();
                elapsedMs = 0;
                tick();
            },
            stop() {
                stopped = true;
                clearTimeout(turn);
                elapsedMs = startedAt != null ? Date.now() - startedAt : 0;
                return elapsedMs;
            },
            // Continue counting from where stop() left off (no reset to 0).
            // Used when a game undoes back out of a solved state.
            resume() {
                if (!stopped || startedAt == null) return;
                stopped = false;
                startedAt = Date.now() - elapsedMs;
                tick();
            },
            reset() {
                this.stop();
                startedAt = null;
                elapsedMs = 0;
                if (displayEl) displayEl.textContent = format(0);
            },
            elapsed() {
                if (startedAt == null) return 0;
                return (stopped ? elapsedMs : Date.now() - startedAt);
            },
        };
    }


    // -----------------------------------------------------------------
    // Misc
    // -----------------------------------------------------------------

    const clamp = core.clamp;

    // Nearest entry in a discrete values list (for stepped sliders).
    function nearestValue(v, values) {
        let best = values[0];
        for (const x of values) if (Math.abs(x - v) < Math.abs(best - v)) best = x;
        return best;
    }

    function el(tag, attrs, ...children) {
        const node = document.createElement(tag);
        if (attrs) {
            for (const k in attrs) {
                if (k === 'class') node.className = attrs[k];
                else if (k === 'text') node.textContent = attrs[k];
                else if (k.startsWith('on') && typeof attrs[k] === 'function') {
                    node.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
                } else if (attrs[k] != null) {
                    node.setAttribute(k, attrs[k]);
                }
            }
        }
        for (const c of children) {
            if (c == null) continue;
            node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
        }
        return node;
    }

    function svgEl(tag, attrs) {
        const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
        if (attrs) {
            for (const k in attrs) {
                if (attrs[k] != null) node.setAttribute(k, attrs[k]);
            }
        }
        return node;
    }

    // -----------------------------------------------------------------
    // Icons — a tiny self-contained subset of Lucide (lucide.dev, ISC).
    // Kept inline so the site stays dependency-free / offline-capable
    // (no CDN). Each entry is the inner markup of a 24×24 stroke icon;
    // `icon(name)` wraps it in an <svg> that inherits colour via
    // `stroke: currentColor` and scales with font-size (width/height
    // 1em). `renderIcons(root)` fills every `[data-icon]` placeholder,
    // so static HTML can just write `<span data-icon="crown"></span>`.
    // -----------------------------------------------------------------

    const ICONS = {
        'rotate-ccw':
            '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>'
            + '<path d="M3 3v5h5"/>',
        'undo-2':
            '<path d="M9 14 4 9l5-5"/>'
            + '<path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11"/>',
        dices:
            '<rect width="12" height="12" x="2" y="10" rx="2" ry="2"/>'
            + '<path d="m17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6"/>'
            + '<path d="M6 18h.01"/><path d="M10 14h.01"/>'
            + '<path d="M15 6h.01"/><path d="M18 9h.01"/>',
        lightbulb:
            '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/>'
            + '<path d="M9 18h6"/><path d="M10 22h4"/>',
        eye:
            '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/>'
            + '<circle cx="12" cy="12" r="3"/>',
        share:
            '<path d="M9 17H7A5 5 0 0 1 7 7h2"/>'
            + '<path d="M15 7h2a5 5 0 1 1 0 10h-2"/>'
            + '<line x1="8" x2="16" y1="12" y2="12"/>',
        pencil:
            '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>'
            + '<path d="m15 5 4 4"/>',
        eraser:
            '<path d="M21 21H8a2 2 0 0 1-1.42-.587l-3.994-3.999a2 2 0 0 1 0-2.828l10-10a2 2 0 0 1 2.829 0l5.999 6a2 2 0 0 1 0 2.828L12.834 21"/>'
            + '<path d="m5.082 11.09 8.828 8.828"/>',
        'arrow-left':
            '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
        sparkles:
            '<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/>'
            + '<path d="M20 2v4"/><path d="M22 4h-4"/><circle cx="4" cy="20" r="2"/>',
        'triangle-alert':
            '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/>'
            + '<path d="M12 9v4"/><path d="M12 17h.01"/>',
        crown:
            '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/>'
            + '<path d="M5 21h14"/>',
        sun:
            '<circle cx="12" cy="12" r="4"/>'
            + '<path d="M12 2v2"/><path d="M12 20v2"/>'
            + '<path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/>'
            + '<path d="M2 12h2"/><path d="M20 12h2"/>'
            + '<path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
        moon:
            '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
        'grid-3x3':
            '<rect width="18" height="18" x="3" y="3" rx="2"/>'
            + '<path d="M3 9h18"/><path d="M3 15h18"/>'
            + '<path d="M9 3v18"/><path d="M15 3v18"/>',
        image:
            '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/>'
            + '<circle cx="9" cy="9" r="2"/>'
            + '<path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
        square:
            '<rect width="18" height="18" x="3" y="3" rx="2"/>',
        x:
            '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
        'refresh-cw':
            '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/>'
            + '<path d="M21 3v5h-5"/>'
            + '<path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/>'
            + '<path d="M3 21v-5h5"/>',
        user:
            '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/>'
            + '<circle cx="12" cy="7" r="4"/>',
        route:
            '<circle cx="6" cy="19" r="3"/>'
            + '<path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/>'
            + '<circle cx="18" cy="5" r="3"/>',
        waypoints:
            '<circle cx="12" cy="4.5" r="2.5"/>'
            + '<path d="m10.2 6.3-3.9 3.9"/>'
            + '<circle cx="4.5" cy="12" r="2.5"/>'
            + '<path d="M7 12h10"/>'
            + '<circle cx="19.5" cy="12" r="2.5"/>'
            + '<path d="m13.8 17.7 3.9-3.9"/>'
            + '<circle cx="12" cy="19.5" r="2.5"/>',
        // lucide: graph-star (Hashi brand)
        'graph-star':
            '<path d="m12.342 9.316 1.764-3.527"/>'
            + '<path d="m12.59 14.545 2.35 3.759"/>'
            + '<path d="m13.982 12.332 4.03.447"/>'
            + '<path d="M5.414 17.586 8.88 14.12"/>'
            + '<path d="M9.025 9.742 5.317 5.505"/>'
            + '<circle cx="11" cy="12" r="3"/>'
            + '<circle cx="15" cy="4" r="2"/>'
            + '<circle cx="16" cy="20" r="2"/>'
            + '<circle cx="20" cy="13" r="2"/>'
            + '<circle cx="4" cy="19" r="2"/>'
            + '<circle cx="4" cy="4" r="2"/>',
        // lucide: layout-template, rotated 90° counter-clockwise (Patches brand)
        'layout-template-ccw':
            '<g transform="rotate(-90 12 12)">'
            + '<rect width="18" height="7" x="3" y="3" rx="1"/>'
            + '<rect width="9" height="7" x="3" y="14" rx="1"/>'
            + '<rect width="5" height="7" x="16" y="14" rx="1"/></g>',
        // custom: lucide sun rays around a lucide moon crescent at the centre (Tango brand)
        'sun-moon-balance':
            '<path d="M12 2v2"/><path d="M12 20v2"/>'
            + '<path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/>'
            + '<path d="M2 12h2"/><path d="M20 12h2"/>'
            + '<path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>'
            + '<g transform="translate(6 6) scale(0.5)" stroke-width="4"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/></g>',
        // lucide: combine (Sumbreak brand)
        combine:
            '<path d="M14 3a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1"/>'
            + '<path d="M19 3a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1"/>'
            + '<path d="m7 15 3 3"/>'
            + '<path d="m7 21 3-3H5a2 2 0 0 1-2-2v-2"/>'
            + '<rect x="14" y="14" width="7" height="7" rx="1"/>'
            + '<rect x="3" y="3" width="7" height="7" rx="1"/>',
        lock:
            '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/>'
            + '<path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
        sigma:
            '<path d="M18 7V5a1 1 0 0 0-1-1H7l6 8-6 8h10a1 1 0 0 0 1-1v-2"/>',
    };

    const { icon, renderIcons } = core.createIcons(ICONS);

    // Build a positioned board symbol: a Lucide icon centred at (cx, cy)
    // and scaled to `size`, wrapped so it can "pop" in place on win.
    // Structure:
    //   <g translate(cx,cy)>            positioning (SVG attribute)
    //     <g class="board-pop [pop]">   animation target
    //       <svg class="board-icon …"/> the icon, centred on 0,0
    // A CSS scale on the inner group pivots around its local origin,
    // which the outer translate has placed at the cell centre — so the
    // symbol scales in place with no `transform-box` needed (that trick
    // is unreliable on nested <svg> and made every symbol lurch toward
    // the board corner). `opts.className` is appended to the icon
    // (`board-icon <className>`); `opts.pop` toggles the win animation.
    function boardIcon(name, cx, cy, size, opts) {
        const svg = icon(name);
        if (!svg) return null;
        svg.setAttribute('x', -size / 2);
        svg.setAttribute('y', -size / 2);
        svg.setAttribute('width', size);
        svg.setAttribute('height', size);
        svg.setAttribute('class',
            'board-icon' + (opts && opts.className ? ' ' + opts.className : ''));
        const animG = svgEl('g',
            { class: 'board-pop' + (opts && opts.pop ? ' pop' : '') });
        if (opts && opts.pop && opts.popDelay) animG.style.animationDelay = opts.popDelay;
        animG.appendChild(svg);
        const posG = svgEl('g', { transform: `translate(${cx}, ${cy})` });
        posG.appendChild(animG);
        return posG;
    }

    // -----------------------------------------------------------------
    // Game shell
    //
    // Every game page shares the same chrome: a difficulty segmented
    // control, a size selector (slider or segmented), New / Reset /
    // Reveal buttons, a timer, and a win badge. `createShell` owns that
    // wiring so each game only writes its own rules + rendering.
    //
    // The shell handles:
    //   - Reading / writing prefs (game id namespaced).
    //   - Wiring difficulty buttons; difficulty values are read from
    //     `data-value` on the segmented control's buttons.
    //   - Wiring the size control. Two kinds:
    //       { kind: 'slider', min, max, default }
    //       { kind: 'segmented', default }   (values from data-value)
    //     The shell expects the matching DOM ids in the page.
    //   - Wiring New / Reset / Reveal buttons. New and Reset ask first (GameBoxCore.ask)
    //     when the board differs from how the puzzle began and isn't solved. The board is
    //     what PC.history snapshots, so games have nothing to add.
    //   - Owning `shell.revealed` and keeping the button's
    //     `active` class + `aria-pressed` in sync. Whenever a new game
    //     starts the shell resets `revealed` to false automatically.
    //   - Creating a Timer bound to `#timer`.
    //   - `setWin(bool)` toggling `#win-message` visibility.
    //   - `setViolationCount(n)` for the three games that share the
    //     "⚠ N conflict(s)" pill format. Zip ignores this and writes
    //     into its own pill element directly.
    //
    // The game supplies callbacks:
    //   onNewGame()         — start a fresh puzzle (timer is auto-started
    //                         by the shell *after* onNewGame returns)
    //   onReset()           — clear placements but keep the same puzzle
    //                         (also followed by an auto timer restart)
    //   onReveal(revealed)  — repaint to reflect the new reveal state
    //   newGame()           — optional; what the New Game button runs instead of
    //                         shell.start(), for games that wrap it (e.g. to catch errors)
    //
    // Returned shell object exposes:
    //   shell.dom.board    — the SVG board element
    //   shell.timer        — PC.timer instance (already wired to #timer)
    //   shell.difficulty   — current difficulty string
    //   shell.size         — current size number
    //   shell.revealed     — current reveal flag (read-only from games)
    //   shell.setWin(b)
    //   shell.setViolationCount(n)
    //   shell.markSolved() — convenience: stops timer + logs solve +
    //                        sets win. Returns elapsed ms.
    //   shell.start()      — fire the first game. Caller is responsible
    //                        for invoking this after attaching their
    //                        own board listeners.
    // -----------------------------------------------------------------

    let boardHistory = null;   // the page's undo history (createHistory), which knows whether the board was touched

    const DIFFICULTY_VALUES = ['easy', 'medium', 'hard'];

    function createShell(opts) {
        const gameId = opts.gameId;
        const sizeCfg = opts.size;
        const diffCfg = opts.difficulty || { default: 'medium' };
        const onNewGame = opts.onPuzzle ? newPuzzle : opts.onNewGame || (() => {});
        const onReset = opts.onReset || (() => {});
        const onReveal = opts.onReveal || (() => {});

        const dom = {
            board: document.getElementById('board'),
            difficultySeg: document.getElementById('difficulty-seg'),
            sizeSeg: document.getElementById('size-seg'),
            sizeSlider: document.getElementById('size-slider'),
            sizeReadout: document.getElementById('size-readout'),
            newGameBtn: document.getElementById('new-game-btn'),
            resetBtn: document.getElementById('reset-btn'),
            revealBtn: document.getElementById('reveal-btn'),
            hintBtn: document.getElementById('hint-btn'),
            shareBtn: document.getElementById('share-btn'),
            timer: document.getElementById('timer'),
            violations: document.getElementById('violations'),
            violationsText: document.getElementById('violations-text'),
            winMessage: document.getElementById('win-message'),
        };

        // Tapping a cell twice must not zoom the page; Tango and Sudoku act on the click it sends.
        if (dom.board) core.guardDoubleTap(dom.board);

        // Size / difficulty intentionally do NOT persist across reloads —
        // we always boot at each game's declared default. Stats (solve
        // counts) are still tracked via the separate `solves:<game>` key.
        let segmentedSizes = null;
        if (sizeCfg.kind === 'segmented' && dom.sizeSeg) {
            segmentedSizes = Array.from(dom.sizeSeg.querySelectorAll('button'))
                .map((b) => parseInt(b.dataset.value, 10))
                .filter((n) => !Number.isNaN(n));
        }

        // The puzzle a shared link names, for a game that leaves new boards to the shell.
        const linked = opts.onPuzzle ? readLink() : { size: null, difficulty: null, seed: null };
        const firstSize = linked.size ?? sizeCfg.default;

        let difficulty = linked.difficulty ?? diffCfg.default;
        let size = sizeCfg.kind === 'slider'
            ? (sizeCfg.values
                ? nearestValue(firstSize, sizeCfg.values)
                : clamp(firstSize, sizeCfg.min, sizeCfg.max))
            : firstSize;
        // "Committed" mirrors the difficulty/size that the currently
        // displayed puzzle was generated with. It diverges from
        // `difficulty`/`size` the moment the player picks a new value
        // in the toolbar and snaps back when they press New Game.
        // The toolbar paints both states so the player can see what's
        // running and what they've staged.
        let appliedDifficulty = difficulty;
        let appliedSize = size;
        let revealed = false;
        // Whether this puzzle's solve has already been recorded, so that
        // undoing a win and re-solving doesn't double-count it in the stats.
        let solveLogged = false;
        // Whether the answer was shown during this puzzle: such a solve still counts,
        // but its time is not a fastest time.
        let revealUsed = false;

        const timer = createTimer(dom.timer);
        let analyticsRun;

        // Last-rendered conflict count, kept so a locale change can
        // re-render the violations pill without the game needing to
        // know to recall setViolationCount.
        let lastViolationN = 0;

        function renderViolationCount() {
            if (!dom.violations || !dom.violationsText) return;
            if (lastViolationN > 0) {
                dom.violations.hidden = false;
                dom.violations.classList.add('active');
                dom.violationsText.textContent =
                    global.PuzzleCommon.i18n.t('conflict', lastViolationN);
            } else {
                dom.violations.hidden = true;
                dom.violations.classList.remove('active');
            }
        }

        // Subscribe BEFORE returning the shell so games that never
        // call setViolationCount (Zip) still get any future label
        // re-renders for free.
        global.PuzzleCommon.i18n.subscribe(renderViolationCount);

        const shell = {
            dom,
            timer,
            get difficulty() { return difficulty; },
            get size() { return size; },
            get revealed() { return revealed; },
            setWin(b) {
                if (dom.winMessage) dom.winMessage.hidden = !b;
                // Play the per-game solve jingle once, on the transition into the win
                // (not on every re-assert, nor when undoing back out).
                if (b && !this._wasWin) { this._wasWin = true; if (typeof opts.solveSound === 'function') { try { opts.solveSound(); } catch (e) { /* ignore */ } } }
                else if (!b) { this._wasWin = false; }
            },
            setViolationCount(n) {
                lastViolationN = n;
                renderViolationCount();
            },
            recordMove() {
                if (isGenerating) return;
                analyticsRun ||= global.GameBoxAnalytics?.createRun({
                    outcomes: true, variant: [appliedDifficulty, appliedSize].filter(value => value != null && value !== '').join('-')
                });
                analyticsRun?.start();
            },
            markSolved() {
                analyticsRun?.settle();
                const elapsed = timer.stop();
                // Log the solve once per puzzle (an undo-then-re-solve must
                // not double-count it).
                if (!solveLogged) {
                    // The board being played, not a pending toolbar choice.
                    logSolve(gameId, appliedSize, appliedDifficulty, revealUsed ? null : elapsed);
                    solveLogged = true;
                }
                shell.setWin(true);
                // Once solved the reveal overlay is redundant, and
                // re-toggling it would replay the win animation, so drop
                // it and lock the button. The caller's own repaint (run
                // right after markSolved) picks up revealed=false. Re-
                // enabled on New Game / Reset / undo-out-of-win.
                revealed = false;
                syncRevealButton();
                if (dom.revealBtn) dom.revealBtn.disabled = true;
                // Nothing left to hint once solved — disable it too (matches
                // Reveal). Re-enabled on New Game / Reset / undo-out-of-win.
                if (dom.hintBtn) dom.hintBtn.disabled = true;
                return elapsed;
            },
            // Reverse the win chrome when a game undoes back out of a solved
            // state: hide the badge, re-enable Hint / Reveal, and resume the
            // clock (you're playing again). The solve stays logged just once,
            // so re-finishing won't double-count it.
            clearWin() {
                shell.setWin(false);
                if (dom.revealBtn) dom.revealBtn.disabled = false;
                if (dom.hintBtn) dom.hintBtn.disabled = false;
                // Back in play → resume the clock from the finish time.
                timer.resume();
                shell.recordMove();
            },
        };

        function syncRevealButton() {
            if (!dom.revealBtn) return;
            dom.revealBtn.classList.toggle('active', revealed);
            dom.revealBtn.setAttribute(
                'aria-pressed', revealed ? 'true' : 'false');
        }

        function syncDifficultyButtons() {
            if (!dom.difficultySeg) return;
            dom.difficultySeg.querySelectorAll('button').forEach((btn) => {
                const v = btn.dataset.value;
                btn.classList.toggle('active', v === difficulty);
                btn.classList.toggle('committed', v === appliedDifficulty);
            });
        }

        function syncSizeButtons() {
            if (sizeCfg.kind === 'segmented' && dom.sizeSeg) {
                dom.sizeSeg.querySelectorAll('button').forEach((btn) => {
                    const v = parseInt(btn.dataset.value, 10);
                    btn.classList.toggle('active', v === size);
                    btn.classList.toggle('committed', v === appliedSize);
                });
            } else if (sizeCfg.kind === 'slider' && dom.sizeSlider) {
                dom.sizeSlider.value = sizeCfg.values ? String(sizeCfg.values.indexOf(size)) : String(size);
                if (dom.sizeReadout) {
                    if (size === appliedSize) {
                        dom.sizeReadout.textContent = `${size}×${size}`;
                        dom.sizeReadout.classList.remove('pending');
                    } else {
                        // Render "current → pending" so the player can
                        // tell at a glance that the slider value isn't
                        // yet what the board shows.
                        dom.sizeReadout.innerHTML = '';
                        const cur = document.createElement('span');
                        cur.className = 'readout-current';
                        cur.textContent = `${appliedSize}×${appliedSize}`;
                        const arrow = document.createElement('span');
                        arrow.className = 'readout-arrow';
                        arrow.textContent = '→';
                        const next = document.createElement('span');
                        next.className = 'readout-next';
                        next.textContent = `${size}×${size}`;
                        dom.sizeReadout.appendChild(cur);
                        dom.sizeReadout.appendChild(arrow);
                        dom.sizeReadout.appendChild(next);
                        dom.sizeReadout.classList.add('pending');
                    }
                }
            }
        }

        // A link counts only whole, unless the game takes its parts one by one (`linkParts`).
        // A size between two steps of the slider is taken, and moved to the nearest step.
        function readLink() {
            const raw = share.readParams();
            const known = sizeCfg.kind === 'slider' ? raw.size >= sizeCfg.min && raw.size <= sizeCfg.max : segmentedSizes?.includes(raw.size);
            const link = {
                size: known ? raw.size : null,
                difficulty: DIFFICULTY_VALUES.includes(raw.difficulty) ? raw.difficulty : null,
                seed: raw.seed,
            };
            return opts.linkParts || Object.values(link).every((part) => part != null) ? link : { size: null, difficulty: null, seed: null };
        }

        // The board of the link first, then a new one each time.
        async function newPuzzle() {
            const seed = linked.seed ?? rngSeed();
            linked.seed = null;
            const puzzle = await global.PuzzleGenerators[gameId](size, difficulty, seed, opts.showProgress === false ? null : progress.follow);
            boardHistory?.clear();
            opts.onPuzzle(puzzle);
            share.replaceUrl({ size, difficulty, seed });
        }

        let isGenerating = false;
        async function startFreshGame() {
            if (isGenerating) return;
            isGenerating = true;
            analyticsRun?.finish();
            try {
                // Commit the toolbar's pending selection — the board is
                // about to regenerate at these values.
                appliedDifficulty = difficulty;
                appliedSize = size;
                syncDifficultyButtons();
                syncSizeButtons();
                revealed = false;
                syncRevealButton();
                if (dom.revealBtn) dom.revealBtn.disabled = false;
                if (dom.hintBtn) dom.hintBtn.disabled = false;
                solveLogged = false;
                revealUsed = false;
                shell.setWin(false);
                if (dom.newGameBtn) dom.newGameBtn.disabled = true;
                progress.start('generatingPuzzle');
                // Let the browser paint the overlay (still invisible
                // thanks to its CSS fade-in delay) before we hand the
                // main thread to the generator. The fade-in then
                // continues on the compositor thread even while
                // onNewGame() blocks.
                await progress.waitNextPaint();
                try {
                    await onNewGame();
                } finally {
                    progress.finish();
                    if (dom.newGameBtn) dom.newGameBtn.disabled = false;
                }
                boardHistory?.mark();
                timer.start();
            } finally {
                isGenerating = false;
            }
        }

        function applyReset() {
            analyticsRun?.finish();
            shell.setWin(false);
            if (dom.revealBtn) dom.revealBtn.disabled = false;
            if (dom.hintBtn) dom.hintBtn.disabled = false;
            solveLogged = false;
            revealUsed = revealed;   // a restart keeps the answer shown if it was showing
            onReset();
            boardHistory?.mark();
            timer.start();
        }

        // New Game and Reset by the player: ask first if there is work on the board. The
        // clock keeps running, as a puzzle has no pause.
        function askFirst(what, label, go) {
            if (isGenerating) return;
            if (shell._wasWin || !boardHistory?.changed()) { go(); return; }
            core.ask({
                title: t(what), message: t(what + 'Loses'), confirm: t(label), cancel: t('askKeep'), onConfirm: go,
            });
        }

        // Difficulty / size selection updates only the toolbar state.
        // The actual puzzle isn't regenerated until the player clicks
        // New Game — this lets them flip multiple settings at once
        // without spawning a throwaway puzzle in between.
        function setDifficulty(value) {
            if (!DIFFICULTY_VALUES.includes(value)) return;
            if (value === difficulty) return;
            difficulty = value;
            syncDifficultyButtons();
        }

        function setSize(rawValue) {
            let n;
            if (sizeCfg.kind === 'slider') {
                if (sizeCfg.values) {
                    const idx = clamp(parseInt(rawValue, 10) || 0, 0, sizeCfg.values.length - 1);
                    n = sizeCfg.values[idx];
                } else {
                    n = clamp(parseInt(rawValue, 10) || sizeCfg.default,
                        sizeCfg.min, sizeCfg.max);
                }
            } else {
                n = parseInt(rawValue, 10);
                if (!segmentedSizes || !segmentedSizes.includes(n)) return;
            }
            if (n === size) return;
            size = n;
            syncSizeButtons();
        }

        function toggleReveal() {
            revealed = !revealed;
            if (revealed) revealUsed = true;
            syncRevealButton();
            onReveal(revealed);
        }

        // ---------- wire DOM events ----------

        if (dom.difficultySeg) {
            dom.difficultySeg.querySelectorAll('button').forEach((btn) => {
                btn.addEventListener('click',
                    () => setDifficulty(btn.dataset.value));
            });
        }

        if (sizeCfg.kind === 'segmented' && dom.sizeSeg) {
            dom.sizeSeg.querySelectorAll('button').forEach((btn) => {
                btn.addEventListener('click',
                    () => setSize(btn.dataset.value));
            });
        } else if (sizeCfg.kind === 'slider' && dom.sizeSlider) {
            if (sizeCfg.values) {
                // Discrete steps at equidistant slider positions: the slider
                // indexes into the values list rather than being the size itself.
                dom.sizeSlider.min = '0';
                dom.sizeSlider.max = String(sizeCfg.values.length - 1);
                dom.sizeSlider.step = '1';
            }
            // 'input' (not 'change') so the "current → pending" readout updates
            // live as the player drags, before releasing — setSize only stages
            // the size (no board work), so this is cheap to fire every step.
            dom.sizeSlider.addEventListener('input',
                (ev) => setSize(ev.target.value));
        }

        if (dom.newGameBtn) {
            dom.newGameBtn.addEventListener('click', () => askFirst('askNewGame', 'newGame', opts.newGame || startFreshGame));
        }
        if (dom.resetBtn) {
            dom.resetBtn.addEventListener('click', () => askFirst('askReset', 'reset', applyReset));
        }
        if (dom.revealBtn) {
            dom.revealBtn.addEventListener('click', toggleReveal);
        }
        if (dom.shareBtn) {
            dom.shareBtn.addEventListener('click', async () => {
                toast.show(t(await share.copyCurrentUrl() ? 'shareCopied' : 'shareFailed'));
            });
        }

        // ---------- initial paint ----------

        syncDifficultyButtons();
        syncSizeButtons();
        syncRevealButton();
        shell.setWin(false);

        // The caller decides when to fire the first game (after attaching
        // its own board listeners) by calling shell.start().
        shell.start = startFreshGame;

        return shell;
    }

    // -----------------------------------------------------------------
    // Public surface
    // -----------------------------------------------------------------

    // -----------------------------------------------------------------
    // i18n
    //
    // The language is the one chosen on the homepage (js/shell-core.js).
    //
    // Strings table is intentionally flat: one key → one string (or
    // formatter function) per locale. Games can extend it at load
    // time by mutating PC.i18n.STRINGS[loc] before subscribers fire.
    //
    // Translation reaches the DOM through `data-i18n="key"` attrs on
    // any element that should carry localised text:
    //   <span data-i18n="difficulty">Difficulty</span>
    // Plus `data-i18n-title="..."` for tooltips and
    // `data-i18n-aria-label="..."` for ARIA labels.
    //
    // Anything dynamic (the violations pill, the hint banner) calls
    // PC.i18n.subscribe(cb) so it knows to re-render on a locale
    // change without an extra event-bus.
    // -----------------------------------------------------------------

    const STRINGS = {
        en: {
            // Shared topbar / toolbar / actions
            menu: 'Menu',
            generatingPuzzle: 'Generating puzzle…',
            difficulty: 'Difficulty',
            easy: 'Easy',
            medium: 'Medium',
            hard: 'Hard',
            boardSize: 'Board size',
            gameSettings: 'Game settings',
            newGame: 'New Game',
            reset: 'Reset',
            undo: 'Undo',
            undoTitle: 'Undo the last move (Ctrl+Z)',
            hint: 'Hint',
            reveal: 'Reveal',
            share: 'Share',
            shareTitle: 'Copy a link to this puzzle',
            shareCopied: 'Link copied!',
            shareFailed: 'Copy failed — copy from the address bar instead.',
            winMessage: 'You Win!',
            soundOn: 'Sound on',
            soundOff: 'Sound off',
            howToPlay: 'How to play',
            conflict: (n) => `${n} conflict${n === 1 ? '' : 's'}`,
            clearPlacements: 'Clear placements',
            clearPath: 'Clear path',
            highlightDeducible: 'Highlight one deducible cell',
            showSolution: 'Show solution overlay',
            showSolutionPath: 'Show solution path',
            clearBoard: 'Clear the board',
        },
        zh: {
            menu: '選單',
            generatingPuzzle: '正在產生關卡…',
            difficulty: '難度',
            easy: '簡單',
            medium: '中等',
            hard: '困難',
            boardSize: '盤面大小',
            gameSettings: '遊戲設定',
            newGame: '新局',
            reset: '重設',
            undo: '復原',
            undoTitle: '復原上一步（Ctrl+Z）',
            hint: '提示',
            reveal: '解答',
            share: '分享',
            shareTitle: '複製本關卡的連結',
            shareCopied: '連結已複製！',
            shareFailed: '複製失敗 — 請從網址列手動複製。',
            winMessage: '你贏了！',
            soundOn: '音效開',
            soundOff: '音效關',
            howToPlay: '遊玩方式',
            conflict: (n) => `${n} 個衝突`,
            clearPlacements: '清除目前的標記',
            clearPath: '清除路徑',
            highlightDeducible: '標出一格可推論的位置',
            showSolution: '顯示解答',
            showSolutionPath: '顯示解答路徑',
            clearBoard: '清空盤面',
        },
    };

    const i18n = core.createI18n({ strings: STRINGS, renderIcons, audio });
    const { t, subscribe } = i18n;

    // -----------------------------------------------------------------
    // Progress indicator
    //
    // A single shared overlay rendered into `.board-wrap` (or the body,
    // if no board exists) while a long synchronous task — currently
    // just puzzle generation — runs on the main thread. The visible
    // part is delayed by ~250ms via a CSS keyframe so quick generations
    // don't flash a card on screen for ~50ms.
    //
    // The indeterminate progress bar is driven entirely by a CSS
    // transform animation. Compositor-thread animations keep ticking
    // even when the JS thread is blocked, so the bar continues to
    // visibly move during a multi-second generate() call without us
    // needing to make the generator async.
    // -----------------------------------------------------------------

    const progress = (function () {
        let overlay = null;
        let textEl = null;
        let attachedTo = null;
        let activeCount = 0;

        function ensureDom(host) {
            if (overlay && attachedTo === host) return;
            if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
            overlay = document.createElement('div');
            overlay.className = 'puzzle-progress';
            overlay.setAttribute('role', 'status');
            overlay.setAttribute('aria-live', 'polite');
            overlay.hidden = true;
            const card = document.createElement('div');
            card.className = 'puzzle-progress-card';
            textEl = document.createElement('div');
            textEl.className = 'puzzle-progress-text';
            const bar = document.createElement('div');
            bar.className = 'puzzle-progress-bar';
            const fill = document.createElement('span');
            fill.className = 'puzzle-progress-bar-fill';
            bar.appendChild(fill);
            card.appendChild(textEl);
            card.appendChild(bar);
            overlay.appendChild(card);
            host.appendChild(overlay);
            attachedTo = host;
        }

        function resolveHost() {
            return document.querySelector('.board-wrap')
                || document.querySelector('main')
                || document.body;
        }

        function start(key) {
            const host = resolveHost();
            ensureDom(host);
            // Reset the keyframe so each new generate restarts its
            // fade-in delay. Cheap trick: remove + reflow + add the
            // running class.
            textEl.dataset.i18n = key;       // follows a change of language meanwhile
            textEl.textContent = i18n.t(key);
            overlay.classList.remove('is-running', 'is-determinate');
            const fillEl = overlay.querySelector('.puzzle-progress-bar-fill');
            if (fillEl) {
                fillEl.style.width = '';
                fillEl.style.transform = '';
            }
            overlay.hidden = false;
            void overlay.offsetWidth;
            overlay.classList.add('is-running');
            activeCount += 1;
        }

        function update(text) {
            if (!textEl) return;
            textEl.textContent = text || '';
        }

        // Switch the bar to determinate mode and set its fill ratio
        // (0..1). First call also kills the indeterminate slide
        // animation. Safe to call repeatedly with the same overlay.
        function setFraction(fraction) {
            if (!overlay) return;
            const fillEl = overlay.querySelector('.puzzle-progress-bar-fill');
            if (!fillEl) return;
            const f = Math.max(0, Math.min(1, fraction));
            const pct = (f * 100).toFixed(2) + '%';
            if (!overlay.classList.contains('is-determinate')) {
                // First determinate frame: snap the width in place with
                // the CSS transition suppressed. Otherwise the bar
                // animates from the indeterminate 40% slide down to the
                // real fraction — and if the generator then blocks the
                // main thread mid-transition, that width freezes around
                // the middle (while the compositor-driven fade still
                // reveals the overlay), so the bar appears to start
                // "in the middle" before snapping to the first cell.
                fillEl.style.transition = 'none';
                overlay.classList.add('is-determinate');
                fillEl.style.width = pct;
                void fillEl.offsetWidth; // commit without transition
                fillEl.style.transition = '';
                return;
            }
            fillEl.style.width = pct;
        }

        function finish() {
            if (activeCount > 0) activeCount -= 1;
            if (activeCount > 0) return;
            if (overlay) {
                overlay.classList.remove('is-running', 'is-determinate');
                overlay.hidden = true;
            }
        }

        function waitNextPaint() {
            return new Promise((resolve) => {
                requestAnimationFrame(() => {
                    requestAnimationFrame(() => resolve());
                });
            });
        }

        // What a generator reports to: move the bar, and let the browser paint it.
        function follow(fraction) {
            setFraction(fraction);
            return waitNextPaint();
        }

        return { start, update, setFraction, finish, waitNextPaint, follow };
    })();

    // -----------------------------------------------------------------
    // Share helpers
    //
    // A game page that wants shareable URLs publishes its current
    // (size, difficulty, seed) into the address bar via
    // `share.replaceUrl(...)` after every successful generation. The
    // friend who opens the link reads the same three values via
    // `share.readParams()` on boot and uses them to seed their first
    // puzzle. Anything missing or malformed is silently ignored —
    // partial state is treated as "no shared puzzle, use defaults".
    // The shell does both for a game that gives it `onPuzzle`.
    //
    // The seed travels as base36 (uint32 → up to 7 chars) to match
    // the format already baked into `puzzle.id`. Determinism of the
    // generator given (size, difficulty, seed) is the contract that
    // makes this work end-to-end.
    // -----------------------------------------------------------------

    const share = (function () {
        const KEY_SIZE = 'size';
        const KEY_DIFF = 'diff';
        const KEY_SEED = 'seed';

        function parseSeed(raw) {
            if (raw == null) return null;
            // base36 uint32 — matches puzzle.id encoding.
            const n = parseInt(String(raw).trim(), 36);
            if (!Number.isFinite(n) || n < 0) return null;
            return (n >>> 0);
        }

        function formatSeed(n) {
            return ((n >>> 0)).toString(36);
        }

        function readParams() {
            try {
                const sp = new URL(location.href).searchParams;
                const sizeRaw = sp.get(KEY_SIZE);
                const sizeNum = sizeRaw == null ? null
                    : parseInt(sizeRaw, 10);
                return {
                    size: Number.isFinite(sizeNum) ? sizeNum : null,
                    difficulty: sp.get(KEY_DIFF),
                    seed: parseSeed(sp.get(KEY_SEED)),
                };
            } catch (e) {
                return { size: null, difficulty: null, seed: null };
            }
        }

        function replaceUrl(params) {
            try {
                const url = new URL(location.href);
                if (params.size != null) {
                    url.searchParams.set(KEY_SIZE, String(params.size));
                }
                if (params.difficulty != null) {
                    url.searchParams.set(KEY_DIFF, params.difficulty);
                }
                if (params.seed != null) {
                    url.searchParams.set(KEY_SEED, formatSeed(params.seed));
                }
                history.replaceState(null, '', url.toString());
            } catch (e) {
                // history API can throw on file:// — silently ignore so
                // the rest of the page keeps working.
            }
        }

        async function copyCurrentUrl() {
            return copyText(location.href);
        }

        async function copyText(text) {
            try {
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    await navigator.clipboard.writeText(text);
                    return true;
                }
            } catch (e) {
                // Permissions denied / not in secure context — fall
                // through to the legacy path.
            }
            try {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.setAttribute('readonly', '');
                ta.style.position = 'fixed';
                ta.style.top = '0';
                ta.style.left = '0';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                const ok = document.execCommand
                    && document.execCommand('copy');
                document.body.removeChild(ta);
                return !!ok;
            } catch (e) {
                return false;
            }
        }

        return { readParams, replaceUrl, copyCurrentUrl, copyText };
    })();

    // -----------------------------------------------------------------
    // Toast
    //
    // A single shared pill-shaped notice that fades in at the bottom
    // of the viewport for a couple of seconds. Used for transient
    // confirmations like "link copied" — anything that demands user
    // attention should still go through a modal/alert.
    // -----------------------------------------------------------------

    const toast = core.toast;

    // A seed for a board nobody asked for by link.
    const rngSeed = () => (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;

    // -----------------------------------------------------------------
    // Undo history
    //
    // A tiny bounded snapshot stack. The caller supplies `snapshot()` (return
    // a deep copy of whatever mutable state matters) and `restore(snap)`
    // (put it back + repaint). We never diff or invert actions — for the
    // small boards here, copying the whole state before each edit is simplest
    // and impossible to get subtly wrong.
    // -----------------------------------------------------------------

    //
    // It also tells whether the board has been worked on: mark() notes it as untouched and
    // changed() compares. `board()` is what counts as work, by default the whole snapshot;
    // a game whose snapshot holds more than that (a cursor) supplies its own. A page has one
    // board, so the shell reads the history last made.
    //
    // With `buttons: true` it also owns the undo button and Ctrl/⌘+Z. While `locked()` (a
    // solved board) nothing is added.
    function createHistory(opts) {
        const limit = opts.limit || 20;
        const { snapshot, restore, locked } = opts;
        const button = opts.buttons ? document.getElementById('undo-btn') : null;
        const print = () => JSON.stringify((opts.board || snapshot)(), (key, value) => (value instanceof Set || value instanceof Map ? [...value] : value));
        let stack = [];
        let untouched = null;
        const history = boardHistory = {
            mark() { untouched = print(); },
            changed() { return untouched != null && print() !== untouched; },
            push() {
                if (locked?.()) return;
                stack.push(snapshot());
                if (stack.length > limit) stack.shift();
                showButton();
            },
            undo() {
                if (!stack.length) return false;
                restore(stack.pop());
                showButton();
                return true;
            },
            clear() { stack = []; showButton(); },
            canUndo() { return stack.length > 0; },
        };
        function showButton() { if (button) button.disabled = !stack.length; }
        if (button) {
            button.addEventListener('click', history.undo);
            window.addEventListener('keydown', (ev) => {
                if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey && (ev.key === 'z' || ev.key === 'Z')) {
                    history.undo();
                    ev.preventDefault();
                }
            });
        }
        return history;
    }

    // -----------------------------------------------------------------
    // Hint: one at a time, a text above the board and marks on it
    // -----------------------------------------------------------------

    // Owns the hint button and banner. Pressing the button again takes the hint away.
    // opts: find()      the hint to give, `{ kind, … }`, or null when there is none
    //       text(h)     its text, HTML with data-icon placeholders allowed. For { kind: 'none' } the text for
    //                   "nothing to give"; nothing then happens without one
    //       draw(h)     marks it on the board; null takes the marks away. Also runs with 'none'
    //       wrong(h)    whether it tells of a mistake (the banner's error look)
    //       allowed()   whether there is a board to give one for
    function createHint(opts) {
        const banner = document.getElementById('hint-banner'), button = document.getElementById('hint-btn');
        const hint = {
            now: null,
            clear() {
                if (!hint.now && banner.hidden) return;
                hint.now = null;
                banner.hidden = true; banner.textContent = ''; banner.classList.remove('error');
                opts.draw(null);
            },
            // Its marks again, after the board was drawn anew.
            draw() { opts.draw(hint.now); },
        };
        function write() {
            banner.innerHTML = opts.text(hint.now);
            renderIcons(banner);
            banner.classList.toggle('error', opts.wrong(hint.now));
            banner.hidden = false;
        }
        button.addEventListener('click', () => {
            if (!opts.allowed()) return;
            if (hint.now) { hint.clear(); return; }
            const found = opts.find() || { kind: 'none' };
            if (!opts.text(found)) return;
            hint.now = found;
            write(); hint.draw();
        });
        subscribe(() => { if (hint.now) write(); });
        return hint;
    }

    // -----------------------------------------------------------------
    // Conflicts: the broken rules shown in red
    // -----------------------------------------------------------------

    // An edit takes away at once what it has put right, but what it breaks shows only after 800 ms without
    // another edit, so a burst of taps never flashes red. Whether the board is solved does not wait for this.
    // opts: find()      the broken rules, a list for each rule: `{ over: [3, 8], cross: [[1, 4]] }`
    //       rules       the names of those lists
    //       changed()   the ones shown changed by themselves: paint them
    // `shown` holds the lists as they are to be painted.
    function createConflicts(opts) {
        let timer = null;
        const conflicts = {
            shown: {},
            count: () => Object.values(conflicts.shown).reduce((sum, list) => sum + list.length, 0),
            edited() {
                const real = opts.find();
                for (const rule in real) {
                    const still = new Set(real[rule].map(String));
                    conflicts.shown[rule] = conflicts.shown[rule].filter(item => still.has(String(item)));
                }
                clearTimeout(timer);
                timer = setTimeout(() => { conflicts.showAll(); opts.changed(); }, 800);
            },
            showAll() { clearTimeout(timer); conflicts.shown = opts.find(); },
            clear() { clearTimeout(timer); conflicts.shown = {}; for (const rule of opts.rules) conflicts.shown[rule] = []; },
        };
        conflicts.clear();
        return conflicts;
    }

    // -----------------------------------------------------------------
    // Paint: a board whose cells are empty (0), filled (1) or ruled out (2)
    // -----------------------------------------------------------------

    // Owns the four tools (their buttons and keys 1-4) and the strokes: a tap changes a cell as the tool
    // says, and a drag gives every cell it passes what its first cell got.
    // opts: board              the element strokes start on
    //       tools              the buttons, in the order cycle, fill, rule out, erase
    //       keys               a second key for each of the last three
    //       cellAt(event)      the cell under the pointer as an index, or -1
    //       grid()             the cells
    //       allowed()          whether the board takes strokes
    //       begin(), change()  before a stroke changes anything; after each cell it changed
    function createPaint(opts) {
        const { board, tools, keys } = opts;
        let tool = 0, stroke = null;   // stroke: { pointer, value, last }
        // Cycling follows the tools: empty, filled, ruled out, empty.
        const after = value => (tool === 0 ? (value + 1) % 3 : tool === 3 || value === tool ? 0 : tool);
        function pick(next) {
            tool = next;
            tools.forEach((button, i) => { button.classList.toggle('active', i === tool); button.setAttribute('aria-checked', String(i === tool)); });
        }
        function put(cell) {
            stroke.last = cell;
            if (opts.grid()[cell] === stroke.value) return;
            opts.grid()[cell] = stroke.value;
            opts.change();
        }
        function stop() {
            if (!stroke) return;
            try { board.releasePointerCapture(stroke.pointer); } catch (_) { /* already gone */ }
            stroke = null;
        }
        tools.forEach((button, i) => button.addEventListener('click', () => pick(i)));
        window.addEventListener('keydown', (ev) => {
            if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
            const key = ev.key.toLowerCase(), next = ['1', '2', '3', '4'].includes(key) ? key - 1 : keys.indexOf(key) + 1 || -1;
            if (next >= 0) { pick(next); ev.preventDefault(); }
        });
        // No touch gestures of the browser's own here, or a finger's drag would scroll the page.
        board.classList.add('drag-board');
        board.addEventListener('pointerdown', (ev) => {
            if (!opts.allowed() || ev.button > 0) return;
            const cell = opts.cellAt(ev); if (cell < 0) return;
            ev.preventDefault();
            try { board.setPointerCapture(ev.pointerId); } catch (_) { /* ignore */ }
            opts.begin();
            stroke = { pointer: ev.pointerId, value: after(opts.grid()[cell]), last: cell };
            put(cell);
        });
        board.addEventListener('pointermove', (ev) => {
            if (!stroke || ev.pointerId !== stroke.pointer) return;
            const cell = opts.cellAt(ev);
            if (cell >= 0 && cell !== stroke.last) put(cell);
        });
        const end = (ev) => { if (stroke && ev.pointerId === stroke.pointer) stop(); };
        board.addEventListener('pointerup', end);
        board.addEventListener('pointercancel', end);
        board.addEventListener('contextmenu', ev => ev.preventDefault());
        pick(0);
        return { stop };
    }

    global.PuzzleCommon = {
        whenParsed: core.whenParsed,
        storage: { readJSON, writeJSON, storageKey },
        solves: { log: logSolve },
        timer: createTimer,
        shell: { create: createShell },
        audio,
        rng: { make: core.rng.make, pickInt: core.rng.int, shuffle: core.rng.shuffle, seed: rngSeed },
        clamp,
        el,
        svgEl,
        icon,
        icons: { render: renderIcons },
        boardIcon,
        i18n,
        progress,
        share,
        toast,
        history: { create: createHistory },
        hint: { create: createHint },
        conflicts: { create: createConflicts },
        paint: { create: createPaint },
    };
})(window);
