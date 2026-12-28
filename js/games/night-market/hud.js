'use strict';
// What the game writes over the street, on the top 2D canvas: floating words, the owner's and the dash's
// bar, the notice before a gate, the red flash and the speed streaks. game.js decides what happens and
// says when to paint; nothing here changes a run.
//   createMarketHud(game) → { place, busy, lines, popups, meters, flash }
//     place({height, top, bar})  after a resize: canvas height, where the 2:3 scene starts, where a bar goes
//     busy(streaks)              is there anything to paint? streaks: this canvas also paints the speed lines
//   MarketSpeedLines             the streaks themselves, also for render/one-layer.js, which paints them
//                                into the 3D canvas (the usual case; ?flat=0 brings them back here)
// Everything is in the game's own units, 600 wide.

// Deterministic 0..1 per scenery index.
function marketHash(i, salt) {
    let h = (i * 374761393 + salt * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Streaks from the vanishing point towards the edges once you are going fast, always in a dash.
const MarketSpeedLines = (() => {
    const rays = Array.from({ length: 26 }, (_, i) => {
        const angle = marketHash(i, 41) * Math.PI * 2;
        return { c: Math.cos(angle), s: Math.sin(angle) * 1.2, phase: marketHash(i, 42) };
    });
    return {
        rays, width: 3,
        // 0: none
        strength: G => G.caught > 0 ? 0 : G.dash > 0 ? 1 : Math.max(0, Math.min(0.5, (G.speed - 21) / 16)),
        // Where a ray starts and ends, as distances along {c, s}, and how strong it is. Fills out, since
        // it runs for every ray in every frame.
        at(G, ray, k, out) {
            const ph = (G.runPhase * 0.35 + ray.phase) % 1;
            out.from = 250 + ph * 420;
            out.to = out.from + 60 + 120 * k;
            out.alpha = k * (1 - ph) * 0.9;
            return out;
        }
    };
})();

window.createMarketHud = function ({ G, CONFIG, ctx, W, H, t, font, lastDistrict }) {
    let height = H, top = 0, barY = 22;
    const gateSoon = () => G.gate !== null && G.gate - G.dist < G.speed * 3;

    const reach = {};
    function lines() {
        const k = MarketSpeedLines.strength(G);
        if (k <= 0) return;
        const cx = W / 2, cy = CONFIG.horizonY;
        ctx.save();
        ctx.translate(0, top);
        ctx.strokeStyle = G.dash > 0 ? 'rgba(255,220,130,0.85)' : 'rgba(255,255,255,0.5)';
        ctx.lineWidth = MarketSpeedLines.width;
        for (const ray of MarketSpeedLines.rays) {
            const { from, to, alpha } = MarketSpeedLines.at(G, ray, k, reach);
            ctx.globalAlpha = alpha;
            ctx.beginPath();
            ctx.moveTo(cx + ray.c * from, cy + ray.s * from);
            ctx.lineTo(cx + ray.c * to, cy + ray.s * to);
            ctx.stroke();
        }
        ctx.restore();
    }

    function popups() {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const p of G.popups) {
            const f = p.t / p.life;
            const x = p.numeric ? 67 : W / 2;
            const y = (p.numeric ? top + 795 : Math.max(top + 153, barY + 131)) - 42 * f;
            ctx.globalAlpha = 1 - f * f;
            ctx.font = `800 ${p.big ? 40 : 32}px ${font()}`;
            ctx.lineWidth = 6;
            ctx.strokeStyle = '#231436';
            ctx.strokeText(p.text, x, y, W - 40);
            ctx.fillStyle = p.color;
            ctx.fillText(p.text, x, y, W - 40);
        }
        ctx.globalAlpha = 1;
    }

    function meters() {
        if (gateSoon()) {
            ctx.font = '800 28px ' + font();
            ctx.textAlign = 'center';
            ctx.lineWidth = 6;
            ctx.strokeStyle = '#201633';
            ctx.fillStyle = '#a4ffed';
            const label = t('nmSoon', lastDistrict());
            const y = Math.max(top + 205, barY + 183);
            ctx.strokeText(label, W / 2, y);
            ctx.fillText(label, W / 2, y);
        }
        if (G.chase > 0 && G.caught <= 0) {
            const k = 0.35 + 0.25 * Math.abs(Math.sin(G.t * 6));
            ctx.save();
            ctx.scale(1, height / H);
            const g = ctx.createRadialGradient(W / 2, H * 0.55, H * 0.35, W / 2, H * 0.55, H * 0.75);
            g.addColorStop(0, 'rgba(255,40,40,0)'); g.addColorStop(1, `rgba(255,40,40,${k})`);
            ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
            ctx.restore();
            bar(G.chase / CONFIG.chaseSec, '#ff5a4a', t('nmChaseBar'));
        } else if (G.dash > 0) {
            bar(G.dash / G.dashDuration, '#ffd36b', G.dashDuration === CONFIG.dashSec ? t('nmDashBar') : t('nmSkill', 'rush'));
        } else if (G.dashExit) {
            bar(G.graceT / CONFIG.dashGraceSec, '#7affec', t('nmDashExit'));
        }
    }
    function bar(f, color, label) {
        const w = 300, h = 12, x = (W - w) / 2, y = barY;
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; roundRect(x - 4, y - 4, w + 8, h + 8, 10);
        ctx.fillStyle = color; roundRect(x, y, Math.max(h, w * Math.max(0, Math.min(1, f))), h, 6);
        ctx.font = `800 18px ${font()}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.strokeText(label, W / 2, y + h + 8);
        ctx.fillStyle = color; ctx.fillText(label, W / 2, y + h + 8);
    }
    function roundRect(x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
        ctx.fill();
    }

    function flash() {
        if (G.flash <= 0) return;
        ctx.fillStyle = `rgba(255,80,60,${G.flash * 0.35})`;
        ctx.fillRect(0, 0, W, height);
    }

    return {
        place(layout) { ({ height, top, bar: barY } = layout); },
        busy: streaks => G.popups.length > 0 || G.dash > 0 || G.dashExit || G.chase > 0 ||
            (streaks && G.speed > 21 && G.caught <= 0) || gateSoon(),
        lines, popups, meters, flash
    };
};
