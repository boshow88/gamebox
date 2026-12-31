/* How the throw is aimed, drawn at the hand: a line of dots in its direction, and while charging the power. */
(function (root) {
    'use strict';
    const INK = '#2c4a40', CREAM = '#fffaf0', DOTS = 10;
    // The colour changes exactly where the truck map pays more: 70 and 90. Elsewhere it only says "stronger".
    function heat(power, truck) {
        if (truck) return power >= 90 ? '#ef4f3a' : power >= 70 ? '#ffb02e' : '#3fae8a';
        return power >= 85 ? '#ff8a3c' : power >= 50 ? '#ffb02e' : '#3fae8a';
    }
    // o: x, y (the held object), angle, edge (its radius), power, charging, truck, time,
    //    u: how much to enlarge, so it stays readable when the whole field is drawn small.
    function draw(ctx, o) {
        const { x, y, edge, u } = o, a = o.angle * Math.PI / 180, p = o.charging ? o.power / 100 : 0, color = heat(o.power, o.truck);
        const at = d => [x + Math.cos(a) * d, y - Math.sin(a) * d], gap = 14.5 * u;
        ctx.save();
        // The dots drift outwards while aiming; charging stops them and lights them one by one, ten of power each.
        const flow = o.charging ? 0 : o.time * .9 % 1;
        for (let i = 0; i < DOTS; i++) {
            const q = i + flow, lit = Math.max(0, Math.min(1, p * DOTS - i)), on = lit > 0;
            const [dx, dy] = at(edge + 9 * u + q * gap), size = (4.8 - q * .24) * u * (1 + lit * .22);
            ctx.globalAlpha = o.charging ? 1 : Math.min(1, q * 2.5, (DOTS - q) * .8);
            ctx.beginPath(); ctx.arc(dx, dy, size + 1.8 * u, 0, Math.PI * 2); ctx.fillStyle = on ? CREAM : '#2c4a4055'; ctx.fill();
            ctx.beginPath(); ctx.arc(dx, dy, size, 0, Math.PI * 2); ctx.fillStyle = on ? color : CREAM; ctx.fill();
        }
        // The number at the end: the angle, and while charging the power.
        const [lx, ly] = at(edge + 9 * u + DOTS * gap), value = o.charging ? String(Math.round(o.power)) : Math.round(o.angle) + '°';
        ctx.globalAlpha = 1; ctx.lineJoin = 'round';
        ctx.font = `800 ${(o.charging ? 16 : 13) * u}px system-ui, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 4 * u; ctx.strokeStyle = CREAM; ctx.strokeText(value, lx + 7 * u, ly - 5 * u);
        ctx.fillStyle = INK; ctx.fillText(value, lx + 7 * u, ly - 5 * u);
        ctx.restore();
    }
    root.TrashTossAim = { draw };
})(typeof window !== 'undefined' ? window : globalThis);
