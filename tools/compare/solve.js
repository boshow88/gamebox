// Runs in the page after clock.js: plays a puzzle to its end from the generator's own answer,
// so winning, its record, undo after winning and the second game are compared too.
(() => {
    'use strict';
    const C = window.__compare, SVG = 480, EDGE = 3;
    const board = () => document.getElementById('board');
    const cell = (r, c) => { const e = board().querySelector(`.hit [data-r="${r}"][data-c="${c}"], [data-r="${r}"][data-c="${c}"]`); return e && C.middle(e); };
    // From the board's own units, for boards that have no element per cell.
    const at = (x, y) => { const r = board().getBoundingClientRect(), k = r.width / (SVG + 2 * EDGE); return [r.left + (x + EDGE) * k, r.top + (y + EDGE) * k]; };
    const grid = (r, c, N) => at((c + 0.5) * SVG / N, (r + 0.5) * SVG / N);
    const HOW = {
        async queens(p) { for (let r = 0; r < p.size; r++) for (let i = 0; i < 2; i++) await C.tap(...cell(r, p.solution[r])); },
        async tango(p) { for (let r = 0; r < p.size; r++) for (let c = 0; c < p.size; c++) if (!p.prefilled[r][c]) for (let i = 0; i < p.solution[r][c]; i++) await C.tap(...cell(r, c)); },
        async sudoku(p) { for (let r = 0; r < p.size; r++) for (let c = 0; c < p.size; c++) if (!p.prefilled[r][c]) { await C.tap(...cell(r, c)); const v = p.solution[r][c]; if (v < 10) await C.key(String(v), 'Digit' + v); else await C.tap(...C.middle(document.querySelectorAll('#keypad button')[v - 1])); } },
        async nonogram(p) { for (let r = 0; r < p.size; r++) for (let c = 0; c < p.size; c++) if (p.solution[r][c] === 1) await C.tap(...cell(r, c)); },
        async guards(p) { for (const [r, c] of p.solution) await C.tap(...cell(r, c)); },
        async hashi(p) { for (const s of p.solution) for (let i = 0; i < s.v; i++) { const a = p.islands[s.a], b = p.islands[s.b], A = grid(a.r, a.c, p.size), B = grid(b.r, b.c, p.size); await C.drag([A, [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], B]); } },
        async patches(p) { for (const s of p.solution) { const a = grid(s.r, s.c, p.size), b = grid(s.r + s.h - 1, s.c + s.w - 1, p.size); await C.drag([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b]); } },
        async zip(p) { await C.drag(p.solution.map(([r, c]) => grid(r, c, p.size))); },
    };
    C.solve = async (game, size, difficulty, seed) => {
        const p = await (async () => { let done, out; window.PuzzleGenerators[game](size, difficulty, seed, null).then(v => { out = v; done = true; }); while (!done) await C.step(); return out; })();
        board().scrollIntoView({ block: 'center', behavior: 'instant' });
        await HOW[game](p);
        await C.run(1500);
        const won = document.getElementById('win-message');
        return !!won && !won.hidden;
    };
})();
