/**
 * Guards (Akari reskin) — game UI.
 *
 * Consumes window.PuzzleGenerators.guards + the shared shell. Input mirrors
 * Nonogram's four modes (Cycle / Guard / Mark ✗ / Erase): a tap cycles/toggles a
 * floor cell, a drag paints the content decided by its start cell. A guard
 * watches its row/column until a wall (pillar); win when every floor cell is
 * watched, no two guards see each other, and every numbered pillar is exact.
 * (Internally the emitter is still called "bulb"/BULB — the Akari core.)
 */
(function () {
    'use strict';

    const PC = window.PuzzleCommon;

    // -----------------------------------------------------------------
    // Texts of this game's own; the ones every puzzle shows are in js/puzzle.js.
    // -----------------------------------------------------------------
    Object.assign(PC.i18n.STRINGS.en, {
        guardsName: 'Guards',
        guardsBoardAria: 'Guards puzzle board',
        guardsToolsAria: 'Input mode',
        guardsToolCycle: 'Cycle',
        guardsToolBulb: 'Guard',
        guardsToolMark: 'Mark',
        guardsToolErase: 'Erase',
        guardsHelp1Html:
            'Post a <span class="inline-icon lu-ico-bulb" data-icon="user"></span> on a white <strong>floor</strong> cell to watch its whole row and column; its view runs until it meets a black <strong>pillar</strong> or the board edge.',
        guardsHelp2Html:
            'No two <span class="inline-icon lu-ico-bulb" data-icon="user"></span> may see each other, and a numbered pillar must hold <strong>exactly that many</strong> <span class="inline-icon lu-ico-bulb" data-icon="user"></span> in the four cells next to it (up, down, left, right).',
        guardsHelp3Html:
            'Four input modes: <span class="inline-icon lu-ico-cycle" data-icon="refresh-cw"></span> cycle, <span class="inline-icon lu-ico-bulb" data-icon="user"></span> guard, <span class="inline-icon lu-ico-mark" data-icon="x"></span> mark, <span class="inline-icon lu-ico-erase" data-icon="eraser"></span> erase. Tap to apply, or drag to paint from the first cell.',
        guardsHelp4Html:
            'Solved when every floor cell is watched and no rule is broken.',
    });
    Object.assign(PC.i18n.STRINGS.zh, {
        guardsName: 'Guards',
        guardsBoardAria: '守衛盤面',
        guardsToolsAria: '輸入模式',
        guardsToolCycle: '循環',
        guardsToolBulb: '守衛',
        guardsToolMark: '標記',
        guardsToolErase: '擦除',
        guardsHelp1Html:
            '在白色的<strong>地板</strong>格上放一名 <span class="inline-icon lu-ico-bulb" data-icon="user"></span>，看守其整行與整列；視線會一直延伸，直到被黑色的<strong>柱子</strong>或邊界擋住。',
        guardsHelp2Html:
            '任兩名 <span class="inline-icon lu-ico-bulb" data-icon="user"></span> <strong>不能</strong>互相看到；有數字的柱子，其上下左右緊鄰的 <span class="inline-icon lu-ico-bulb" data-icon="user"></span> 數必須<strong>剛好</strong>等於該數字。',
        guardsHelp3Html:
            '四種輸入模式：<span class="inline-icon lu-ico-cycle" data-icon="refresh-cw"></span> 循環、<span class="inline-icon lu-ico-bulb" data-icon="user"></span> 守衛、<span class="inline-icon lu-ico-mark" data-icon="x"></span> 標記、<span class="inline-icon lu-ico-erase" data-icon="eraser"></span> 擦除。點一下套用，或從起點拖曳連續塗畫。',
        guardsHelp4Html:
            '當每一格地板都被看守、且沒有違反任何規則時即過關。',
    });

    const LU = window.PuzzleSolvers.guards;
    const EMITTER_ICON = 'user'; // the guard symbol (theme: Guards)
    const BOARD = 480;

    // Player marks (chosen so they equal the solver's UNKNOWN/BULB/NOBULB).
    const EMPTY = 0, BULB = 1, XMARK = 2;

    const MIN_SIZE = 6, MAX_SIZE = 25;
    const SIZE_STEPS = [6, 8, 10, 12, 16, 20, 25];

    // -----------------------------------------------------------------
    // State
    // -----------------------------------------------------------------
    const state = {
        puzzle: null,
        N: 0,
        wall: null, clue: null,     // parsed from puzzle.grid
        ctx: null,                  // LU.makeCtx (rays / wallNeigh / whites)
        solSet: null,               // Set of solution bulb indices
        numEls: null,               // wall-number <text> elements by index
        grid: null,                 // Int8Array N*N player marks (EMPTY/BULB/XMARK)
        won: false,
        cs: 0, ox: 0, oy: 0,
    };
    let shell = null, board = null, undoHistory = null, hint = null, conflicts = null, paint = null;

    function idx(r, c) { return r * state.N + c; }

    function parsePuzzle(p) {
        const N = p.size;
        const wall = new Uint8Array(N * N);
        const clue = new Int8Array(N * N).fill(-1);
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
            const v = p.grid[r][c], i = r * N + c;
            if (v !== -2) { wall[i] = 1; if (v >= 0) clue[i] = v; }
        }
        state.N = N; state.wall = wall; state.clue = clue;
        state.ctx = LU.makeCtx(N, wall);
        state.solSet = new Set(p.solution.map(([r, c]) => r * N + c));
    }

    // -----------------------------------------------------------------
    // Lighting / rule helpers (operate on state.grid bulbs)
    // -----------------------------------------------------------------
    function computeLit() {
        const { N, ctx, grid } = state;
        const lit = new Uint8Array(N * N);
        for (const i of ctx.whites) if (grid[i] === BULB) { lit[i] = 1; for (const j of ctx.rays[i]) lit[j] = 1; }
        return lit;
    }
    function bulbSeesBulb(i) {
        for (const j of state.ctx.rays[i]) if (state.grid[j] === BULB) return true;
        return false;
    }
    function rulesSatisfied() {
        const { N, ctx, clue, grid } = state;
        for (const i of ctx.whites) if (grid[i] === BULB && bulbSeesBulb(i)) return false;
        for (let w = 0; w < N * N; w++) {
            if (clue[w] < 0) continue;
            let nb = 0; for (const j of ctx.wallNeigh[w]) if (grid[j] === BULB) nb++;
            if (nb !== clue[w]) return false;
        }
        const lit = computeLit();
        for (const i of ctx.whites) if (!lit[i]) return false;
        return true;
    }

    // -----------------------------------------------------------------
    // Two errors can show red (PC.conflicts): two guards that see each other, and a
    // numbered pillar with too many adjacent guards.
    // -----------------------------------------------------------------
    function computeViolations() {
        const { N, ctx, clue, grid } = state;
        const badPairs = [];
        for (const i of ctx.whites) {
            if (grid[i] !== BULB) continue;
            for (const j of ctx.rays[i]) if (j > i && grid[j] === BULB) badPairs.push([i, j]);
        }
        const overClues = [];
        for (let w = 0; w < N * N; w++) {
            if (clue[w] < 0) continue;
            let nb = 0; for (const j of ctx.wallNeigh[w]) if (grid[j] === BULB) nb++;
            if (nb > clue[w]) overClues.push(w);
        }
        return { badPairs, overClues };
    }
    // -----------------------------------------------------------------
    // Render
    // -----------------------------------------------------------------
    function computeLayout() {
        state.cs = BOARD / state.N; state.ox = 0; state.oy = 0;
    }

    function renderBoard() {
        computeLayout();
        const { N, wall, clue, cs } = state;
        const svg = board;
        while (svg.firstChild) svg.removeChild(svg.firstChild);

        // Cell backgrounds: white board + dark walls.
        svg.appendChild(PC.svgEl('rect', { class: 'lu-cell', x: 0, y: 0, width: BOARD, height: BOARD }));
        const wg = PC.svgEl('g', { class: 'lu-walls' });
        for (let i = 0; i < N * N; i++) {
            if (!wall[i]) continue;
            const r = (i / N) | 0, c = i % N;
            wg.appendChild(PC.svgEl('rect', { class: 'lu-wall', x: c * cs, y: r * cs, width: cs, height: cs }));
        }
        svg.appendChild(wg);

        // Lit glow + reveal + symbols layers (repainted live).
        const lit = PC.svgEl('g'); lit.setAttribute('id', 'lu-lit'); svg.appendChild(lit);
        const reveal = PC.svgEl('g'); reveal.setAttribute('id', 'lu-reveal'); svg.appendChild(reveal);

        // Grid lines (thin inner, thick outer frame).
        const lines = PC.svgEl('g');
        for (let i = 0; i <= N; i++) {
            const heavy = (i === 0 || i === N);
            const clsL = 'lu-grid-line' + (heavy ? ' heavy' : '');
            lines.appendChild(PC.svgEl('line', { class: clsL, x1: i * cs, y1: 0, x2: i * cs, y2: N * cs }));
            lines.appendChild(PC.svgEl('line', { class: clsL, x1: 0, y1: i * cs, x2: N * cs, y2: i * cs }));
        }
        svg.appendChild(lines);

        // Wall numbers (static position; `.over` toggled live).
        state.numEls = {};
        const ng = PC.svgEl('g', { class: 'lu-nums' });
        const font = Math.max(10, Math.round(cs * 0.5));
        for (let i = 0; i < N * N; i++) {
            if (!wall[i] || clue[i] < 0) continue;
            const r = (i / N) | 0, c = i % N;
            const t = PC.svgEl('text', {
                class: 'lu-wall-num', x: c * cs + cs / 2, y: r * cs + cs / 2,
                'text-anchor': 'middle', 'dominant-baseline': 'middle', dy: '0.08em', 'font-size': font,
            });
            t.textContent = String(clue[i]);
            ng.appendChild(t); state.numEls[i] = t;
        }
        svg.appendChild(ng);

        const sym = PC.svgEl('g'); sym.setAttribute('id', 'lu-symbols'); svg.appendChild(sym);
        const hints = PC.svgEl('g'); hints.setAttribute('id', 'lu-hint'); svg.appendChild(hints);

        // Hit targets — white cells only.
        const hit = PC.svgEl('g', { class: 'hit' });
        for (let i = 0; i < N * N; i++) {
            if (wall[i]) continue;
            const r = (i / N) | 0, c = i % N;
            hit.appendChild(PC.svgEl('rect', { class: 'cell-hover', x: c * cs, y: r * cs, width: cs, height: cs, 'data-r': r, 'data-c': c }));
        }
        svg.appendChild(hit);

        repaint();
    }

    function repaint() {
        const { N, ctx, grid, cs, numEls, won } = state;
        const litLayer = board.querySelector('#lu-lit');
        const symLayer = board.querySelector('#lu-symbols');
        if (!litLayer || !symLayer) return;
        while (litLayer.firstChild) litLayer.removeChild(litLayer.firstChild);
        while (symLayer.firstChild) symLayer.removeChild(symLayer.firstChild);

        const dispBad = new Set(), dispOver = new Set();
        for (const [i, j] of conflicts.shown.badPairs) { dispBad.add(i); dispBad.add(j); }
        for (const w of conflicts.shown.overClues) dispOver.add(w);

        const lit = computeLit();
        const sweepStep = 260 / N; // keeps the diagonal win sweep ~0.5s at any size
        for (const i of ctx.whites) {
            if (!lit[i]) continue;
            const r = (i / N) | 0, c = i % N;
            const rect = PC.svgEl('rect', { class: 'lu-lit' + (won ? ' won' : ''), x: c * cs, y: r * cs, width: cs, height: cs });
            if (won) rect.style.animationDelay = ((r + c) * sweepStep) + 'ms';
            litLayer.appendChild(rect);
        }

        // Wall-number over-satisfied colouring (from the debounced display set).
        if (numEls) for (const k in numEls) {
            const w = +k;
            numEls[w].classList.toggle('over', !won && dispOver.has(w));
        }

        // Bulbs + ✗.
        const bulbSize = cs * 0.66;
        for (const i of ctx.whites) {
            const r = (i / N) | 0, c = i % N;
            const cx = c * cs + cs / 2, cy = r * cs + cs / 2;
            if (grid[i] === BULB) {
                const bad = !won && dispBad.has(i);
                const g = PC.boardIcon(EMITTER_ICON, cx, cy, bulbSize, { className: 'lu-bulb' + (bad ? ' bad' : '') + (won ? ' won' : ''), pop: won });
                if (g) {
                    if (won && g.firstChild) g.firstChild.style.animationDelay = ((r + c) * sweepStep) + 'ms';
                    symLayer.appendChild(g);
                }
            } else if (grid[i] === XMARK && !won) {
                const m = cs * 0.34, sw = Math.max(1, cs * 0.05), x0 = c * cs, y0 = r * cs;
                symLayer.appendChild(PC.svgEl('line', { class: 'lu-x', 'stroke-width': sw, x1: x0 + m, y1: y0 + m, x2: x0 + cs - m, y2: y0 + cs - m }));
                symLayer.appendChild(PC.svgEl('line', { class: 'lu-x', 'stroke-width': sw, x1: x0 + cs - m, y1: y0 + m, x2: x0 + m, y2: y0 + cs - m }));
            }
        }
    }

    // -----------------------------------------------------------------
    // Interaction
    // -----------------------------------------------------------------
    function eventToCell(ev) {
        if (!state.puzzle) return -1;
        const rect = board.getBoundingClientRect();
        if (!rect.width || !rect.height) return -1;
        const vbx = (ev.clientX - rect.left) / rect.width * 486 - 3;
        const vby = (ev.clientY - rect.top) / rect.height * 486 - 3;
        if (vbx < 0 || vby < 0) return -1;
        const c = Math.floor(vbx / state.cs), r = Math.floor(vby / state.cs);
        if (r < 0 || r >= state.N || c < 0 || c >= state.N) return -1;
        return state.wall[idx(r, c)] ? -1 : idx(r, c); // walls aren't interactive
    }

    function afterChange() {
        shell.recordMove();
        conflicts.edited();
        repaint();
        if (!state.won && rulesSatisfied()) {
            state.won = true;
            shell.markSolved();
            conflicts.clear();
            paint.stop();
            hint.clear();
            const rl = board.querySelector('#lu-reveal'); if (rl) while (rl.firstChild) rl.removeChild(rl.firstChild);
            repaint();
        }
        updateStatusRow();
    }

    function updateStatusRow() { shell.setWin(state.won); shell.setViolationCount(conflicts.count()); }

    // -----------------------------------------------------------------
    // Undo
    // -----------------------------------------------------------------
    function snapshotState() { return { grid: state.grid.slice() }; }
    function restoreSnapshot(snap) {
        const wasWon = state.won;
        state.grid = snap.grid.slice();
        paint.stop(); state.won = false;
        if (wasWon) shell.clearWin();
        conflicts.showAll();
        hint.clear(); repaint(); updateStatusRow();
    }

    // -----------------------------------------------------------------
    // Hints — wrong marks first, else the next basic deduction.
    // -----------------------------------------------------------------
    const XI = '<span class="inline-icon lu-ico-mark" data-icon="x"></span>'; // the ✗ mark as an icon
    const GI = '<span class="inline-icon lu-ico-bulb" data-icon="user"></span>'; // the guard as an icon
    const HINT_TEXTS = {
        en: {
            wrong: 'The highlighted cell(s) disagree with the solution — a ' + GI + ' that shouldn’t be there, or a ' + XI + ' where a ' + GI + ' belongs.',
            conflict: (h) => h.sight && h.over
                ? 'The highlighted cells break a rule — two ' + GI + ' can see each other, and a numbered pillar has too many ' + GI + ' beside it.'
                : h.sight
                    ? 'The highlighted ' + GI + ' can see each other — no two may.'
                    : 'This numbered pillar has too many ' + GI + ' beside it — it must hold exactly its number.',
            clueBulb: (n) => `A numbered pillar forces it: the ${n} highlighted cell(s) must hold a ${GI}.`,
            clueNo: (n) => `A numbered pillar is already satisfied — the ${n} highlighted cell(s) can’t hold a ${GI} (${XI}).`,
            cover: () => 'Only a ' + GI + ' here can watch the highlighted dark cell.',
            deep: (h) => {
                const cause = h.bad.kind === 'sight' ? 'two ' + GI + ' would end up seeing each other'
                    : h.bad.kind === 'cover' ? 'a floor cell could no longer be watched'
                        : 'a numbered pillar would get the wrong number of ' + GI + ' beside it';
                const assume = h.hyp.val === BULB
                    ? 'Assume a ' + GI + ' on the dashed cell'
                    : 'Assume the dashed cell takes no ' + GI + ' (' + XI + ')';
                const concl = h.state === BULB ? 'so it must hold a ' + GI + '.' : 'so it must be ' + XI + '.';
                const mid = h.chain && h.chain.length ? 'follow the numbered steps and ' + cause : cause + ' right away';
                return assume + ': ' + mid + ' — ' + concl;
            },
            none: 'Nothing more to deduce right now.',
        },
        zh: {
            wrong: '醒目格與唯一解不符——有不該放的 ' + GI + '，或在該放 ' + GI + ' 的格打了 ' + XI + '。',
            conflict: (h) => h.sight && h.over
                ? '醒目的格子違反了規則——有兩名 ' + GI + ' 互相看到，且有數字柱旁的 ' + GI + ' 過多。'
                : h.sight
                    ? '醒目的兩名 ' + GI + ' 互相看到了——任兩名都不能看到對方。'
                    : '醒目的數字柱旁 ' + GI + ' 太多了——數量必須剛好等於柱上的數字。',
            clueBulb: (n) => `數字柱逼出：醒目的 ${n} 格必須放 ${GI}。`,
            clueNo: (n) => `數字柱已滿足：醒目的 ${n} 格不能放 ${GI}（${XI}）。`,
            cover: () => '只有在這格放 ' + GI + '，才能照亮醒目的暗格。',
            deep: (h) => {
                const cause = h.bad.kind === 'sight' ? '會逼出兩名互相看到的 ' + GI
                    : h.bad.kind === 'cover' ? '會有一格地板再也無法被看守'
                        : '數字柱旁的 ' + GI + ' 數會不對';
                const assume = h.hyp.val === BULB
                    ? '假設虛線這格放 ' + GI
                    : '假設虛線這格不放 ' + GI + '（' + XI + '）';
                const concl = h.state === BULB ? '所以它必須放 ' + GI + '。' : '所以它必須打 ' + XI + '。';
                const mid = h.chain && h.chain.length ? '順著編號步驟推下去，' + cause : '就會立刻' + cause;
                return assume + '：' + mid + ' — ' + concl;
            },
            none: '目前沒有可推的下一步。',
        },
    };
    function hintTexts() { const l = (PC.i18n && PC.i18n.locale) || 'en'; return HINT_TEXTS[l] || HINT_TEXTS.en; }

    function computeHint() {
        const { ctx, clue, grid, solSet } = state;
        // 1) A live rule break comes first — warn about the broken rule itself
        //    rather than comparing against the solution.
        const v = computeViolations();
        if (v.badPairs.length || v.overClues.length) {
            const cells = new Set();
            for (const [i, j] of v.badPairs) { cells.add(i); cells.add(j); }
            for (const w of v.overClues) cells.add(w);
            return { kind: 'conflict', cells: [...cells], sight: v.badPairs.length > 0, over: v.overClues.length > 0 };
        }
        // 2) Otherwise, cells that disagree with the unique solution.
        const wrong = [];
        for (const i of ctx.whites) {
            if (grid[i] === BULB && !solSet.has(i)) wrong.push(i);
            else if (grid[i] === XMARK && solSet.has(i)) wrong.push(i);
        }
        if (wrong.length) return { kind: 'wrong', cells: wrong };
        // Treat every cell already in a placed guard's sight as a virtual ✗, so
        // the hint never nags you to mark "already-watched" cells — it surfaces
        // guards to place and only genuine (non-shadow) exclusions.
        const aug = grid.slice();
        for (const i of ctx.whites) if (aug[i] === BULB) for (const j of ctx.rays[i]) if (aug[j] === EMPTY) aug[j] = XMARK;
        const step = LU.nextStep(ctx, clue, aug);
        if (step) return { kind: 'deduce', cells: step.cells, state: step.state, reason: step.reason, anchor: step.anchor };
        // 4) Pure propagation stalled (Hard boards) — surface a one-step
        //    "assume → contradiction" deduction with its chain, so the UI can walk
        //    the player through each forced step and point at the broken rule.
        const deep = LU.nextStepDeep && LU.nextStepDeep(ctx, clue, aug);
        if (deep) return { kind: 'deep', cell: deep.cell, state: deep.state, hyp: deep.hyp, chain: deep.chain, bad: deep.bad };
        return null;
    }

    function hintText(h) {
        const t = hintTexts();
        if (h.kind === 'conflict') return t.conflict(h);
        if (h.kind === 'deep') return t.deep(h);
        if (h.kind === 'wrong') return t.wrong;
        if (h.kind === 'none') return t.none;
        if (h.reason === 'cover') return t.cover();
        return (h.state === BULB) ? t.clueBulb(h.cells.length) : t.clueNo(h.cells.length);
    }
    function drawHint(h) {
        const layer = board && board.querySelector('#lu-hint');
        if (!layer) return;
        while (layer.firstChild) layer.removeChild(layer.firstChild);
        if (!h || h.kind === 'none') return;
        const { N, cs } = state;
        const ring = (i, wrong) => {
            const r = (i / N) | 0, c = i % N;
            layer.appendChild(PC.svgEl('rect', {
                class: 'lu-hint-ring' + (wrong ? ' wrong' : ''), x: c * cs + cs * 0.08, y: r * cs + cs * 0.08,
                width: cs * 0.84, height: cs * 0.84, rx: cs * 0.14, ry: cs * 0.14,
            }));
        };
        const anchorOutline = (i) => {
            const r = (i / N) | 0, c = i % N;
            const box = { x: c * cs + cs * 0.06, y: r * cs + cs * 0.06, width: cs * 0.88, height: cs * 0.88, rx: cs * 0.1, ry: cs * 0.1 };
            // White casing under the dash so it stays visible on dark pillars.
            layer.appendChild(PC.svgEl('rect', Object.assign({ class: 'lu-hint-anchor-halo' }, box)));
            layer.appendChild(PC.svgEl('rect', Object.assign({ class: 'lu-hint-anchor' }, box)));
        };
        const ghostAt = (i, val, opts) => {
            opts = opts || {};
            const r = (i / N) | 0, c = i % N, cx = c * cs + cs / 2, cy = r * cs + cs / 2;
            const bad = opts.bad ? ' bad' : '';
            if (val === BULB) {
                const g = PC.boardIcon(EMITTER_ICON, cx, cy, cs * 0.6, { className: 'lu-bulb lu-hint-ghost' + bad });
                if (g) layer.appendChild(g);
            } else {
                const m = cs * 0.34, sw = Math.max(1, cs * 0.05), x0 = c * cs, y0 = r * cs;
                layer.appendChild(PC.svgEl('line', { class: 'lu-x lu-hint-ghost' + bad, 'stroke-width': sw, x1: x0 + m, y1: y0 + m, x2: x0 + cs - m, y2: y0 + cs - m }));
                layer.appendChild(PC.svgEl('line', { class: 'lu-x lu-hint-ghost' + bad, 'stroke-width': sw, x1: x0 + cs - m, y1: y0 + m, x2: x0 + m, y2: y0 + cs - m }));
            }
            if (opts.num) {
                const tn = PC.svgEl('text', {
                    class: 'lu-hint-step', x: c * cs + cs * 0.2, y: r * cs + cs * 0.22,
                    'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-size': Math.max(9, Math.round(cs * 0.3)),
                });
                tn.textContent = String(opts.num);
                layer.appendChild(tn);
            }
        };

        if (h.kind === 'wrong' || h.kind === 'conflict') { for (const i of h.cells) ring(i, true); return; }

        if (h.kind === 'deep') {
            anchorOutline(h.cell);
            ghostAt(h.cell, h.hyp.val, { bad: true });                            // the refuted assumption
            h.chain.forEach((st, k) => ghostAt(st.cell, st.val, { num: k + 1 })); // the forced steps, in order
            const badCells = new Set(h.bad.cells);
            if (typeof h.bad.pillar === 'number' && h.bad.pillar >= 0) badCells.add(h.bad.pillar);
            for (const i of badCells) ring(i, true);                              // where the rule breaks
            return;
        }

        // deduce: outline the source, then ghost + ring each forced cell.
        if (h.anchor >= 0 && h.cells.indexOf(h.anchor) === -1) anchorOutline(h.anchor);
        for (const i of h.cells) { ghostAt(i, h.state); ring(i, false); }
    }

    // -----------------------------------------------------------------
    // Toolbar actions
    // -----------------------------------------------------------------
    function showPuzzle(puzzle) {
        state.puzzle = puzzle;
        parsePuzzle(state.puzzle);
        state.grid = new Int8Array(state.N * state.N);
        paint.stop(); state.won = false;
        conflicts.clear(); hint.clear();
        renderBoard();
        updateStatusRow();
    }
    function resetBoard() {
        if (!state.puzzle) return;
        if (state.won) undoHistory.clear(); else undoHistory.push();
        state.grid = new Int8Array(state.N * state.N);
        state.won = false; conflicts.clear(); hint.clear(); repaint(); updateStatusRow();
    }
    function onReveal() {
        const layer = board && board.querySelector('#lu-reveal');
        if (!layer) return;
        while (layer.firstChild) layer.removeChild(layer.firstChild);
        if (shell.revealed && !state.won) {
            const { N, cs } = state;
            for (const i of state.solSet) {
                const r = (i / N) | 0, c = i % N;
                const g = PC.boardIcon(EMITTER_ICON, c * cs + cs / 2, r * cs + cs / 2, cs * 0.6, { className: 'lu-reveal' });
                if (g) layer.appendChild(g);
            }
        }
        hint.draw();
    }

    // -----------------------------------------------------------------
    // Init
    // -----------------------------------------------------------------
    function init() {
        shell = PC.shell.create({
            gameId: 'guards',
            solveSound: function () {   // the lamps light up — a bright shimmer + sparkle
                [784, 1047, 1319].forEach(function (f, i) { setTimeout(function () { PC.audio.tone(f, 0.16, { type: 'triangle', volume: 0.12, attack: 0.003, detune: 6, filter: { type: 'lowpass', freq: 4600 } }); }, i * 60); });
                setTimeout(function () { PC.audio.tone(2093, 0.12, { type: 'sine', volume: 0.05 }); }, 200);
            },
            difficulty: { default: 'medium' },
            size: { kind: 'slider', values: SIZE_STEPS, min: MIN_SIZE, max: MAX_SIZE, default: 10 },
            onPuzzle: showPuzzle,
            onReset: resetBoard,
            onReveal: onReveal,
        });
        board = shell.dom.board;
        undoHistory = PC.history.create({ snapshot: snapshotState, restore: restoreSnapshot, locked: () => state.won, buttons: true });

        hint = PC.hint.create({
            find: computeHint, text: hintText, draw: drawHint,
            wrong: h => h.kind === 'wrong' || h.kind === 'conflict', allowed: () => state.puzzle && !state.won,
        });
        conflicts = PC.conflicts.create({ rules: ['badPairs', 'overClues'], find: computeViolations, changed: () => { repaint(); updateStatusRow(); } });
        paint = PC.paint.create({
            board, tools: document.querySelectorAll('#lu-tools .lu-tool'), keys: ['b', 'x', 'e'],
            cellAt: eventToCell, grid: () => state.grid, allowed: () => state.puzzle && !state.won,
            begin: () => { hint.clear(); undoHistory.push(); }, change: afterChange,
        });

        shell.start();
    }

    // Boot once the page is parsed, not at DOMContentLoaded (which also waits for
    // module scripts): the game is drawn in the first frame.
    PC.whenParsed(init);
})();
