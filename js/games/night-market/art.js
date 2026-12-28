/* Night Market Dash. Cache the characters and scenery in Canvas sprites.
 * Storefronts use projected geometry, with separate signs and food displays. */
window.createMarketArt = function (hash) {
    'use strict';
    const cache = new Map();
    const ink = '#261938', ivory = '#fff2ce', orange = '#ffad41', rust = '#ce5535';
    let c;
    function sprite(id, w, h, paint) {
        if (cache.has(id)) return cache.get(id);
        const sheet = document.createElement('canvas');
        sheet.width = w;
        sheet.height = h;
        c = sheet.getContext('2d');
        c.lineJoin = c.lineCap = 'round';
        paint();
        cache.set(id, sheet);
        return sheet;
    }
    function fill(color, edge, width) {
        if (color) { c.fillStyle = color; c.fill(); }
        if (edge) { c.lineWidth = width; c.strokeStyle = edge; c.stroke(); }
    }
    function path(d, color, edge, width = 3) {
        const p = new Path2D(d);
        if (color) { c.fillStyle = color; c.fill(p); }
        if (edge) { c.strokeStyle = edge; c.lineWidth = width; c.stroke(p); }
    }
    function rect(x, y, w, h, r, color, edge, width = 3) {
        c.beginPath(); c.roundRect(x, y, w, h, r); fill(color, edge, width);
    }
    function oval(x, y, rx, ry, color, edge, width = 3) {
        c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); fill(color, edge, width);
    }
    function fade(y, end, ...colors) {
        const g = c.createLinearGradient(0, y, 0, end);
        colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
        return g;
    }
    function glow(x, y, r, color) {
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, color); g.addColorStop(1, color.slice(0, 7) + '00');
        oval(x, y, r, r, g);
    }
    function label(s, x, y, size, color) {
        c.font = '900 ' + size + 'px "Noto Sans CJK TC",sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.save(); c.translate(x, y);
        if (c.getTransform().a < 0) c.scale(-1, 1);
        c.fillStyle = color; c.fillText(s, 0, 0); c.restore();
    }
    function mirror(fn) {
        for (const sign of [-1, 1]) {
            c.save(); c.scale(sign, 1); fn(sign); c.restore();
        }
    }
    function paw(x, y, k, color) {
        c.save(); c.translate(x, y); c.scale(k, k);
        oval(0, 4, 8, 6, color);
        oval(0, -6, 3, 4, color);
        mirror(() => oval(8, -3, 3, 4, color));
        c.restore();
    }

    // Head, scarf, bag and feet use separate pivots. Facing the player on the title screen.
    function kitten(front) {
        path('M-50 -13 Q-62 -69 -49 -65 L-19 -47 Q0 -52 19 -47 L49 -65 Q62 -69 50 -13 C71 50 -72 50 -50 -13Z',
            fade(-52, 24, '#ffe175', orange, '#f37c30'), ink, 5);
        mirror(() => {
            path('M30 -43 L48 -57 Q51 -55 47 -27Z', '#ff8962', '#d35c36', 2);
            path('M-4 -48 L0 -30 Q6 -30 7 -48 M13 -47 L15 -35 Q20 -36 23 -46', '#bc5030');
            path('M45 -19 L53 -23 L53 -14 L40 -12 M45 -5 L52 -8 L51 0 L40 1', rust);
            path('M24 -46 L48 -61 M10 -46 L1 -47', null, '#fff5b1', 3);
            path('M49 2 L55 5 L49 8 L52 12 Q34 27 5 26', ivory, ink, 3);
        });
        if (!front) {
            path('M-46 8 Q-30 20 -26 14 L-21 19 Q4 24 28 14 L26 18 L47 9 Q33 29 -1 28 Q-31 28 -46 8', '#ffe4a5');
            path('M-48 -31 Q-46 -39 -42 -42', null, '#fff6b7', 4);
            return;
        }
        path('M-49 7 Q-22 12 -8 -5 Q0 -12 8 -5 Q22 12 49 7 Q30 29 0 27 Q-30 29 -49 7', ivory);
        mirror((sign) => {
            if (sign === 1) path('M14 -7 Q22 -15 30 -6', null, ink, 4);
            else {
                oval(22, -9, 7, 10, ink); oval(20, -13, 2.8, 3, 'white');
            }
            oval(33, 3, 7, 3.5, '#f6705b');
            path('M0 5 Q4 14 10 7 M43 0 L60 -4 M43 6 L60 9', null, ink, 2.6);
        });
        path('M-4 1 Q0 -1 4 1 L0 5Z', ink, ink, 2);
    }
    function cat(frame) {
        const front = frame === 'hello', jump = frame === 'air';
        const ratio = front ? 2 : 1;
        return sprite('cat' + frame, 224 * ratio, 256 * ratio, () => {
            c.scale(ratio, ratio);
            if (frame === 'slide') {
                // Tuck both legs forward under the sign, trailing paw on the ground.
                c.translate(109, 171);
                path('M9 42 Q65 67 81 30', null, ink, 21);
                path('M9 42 Q65 67 81 30', null, orange, 13);
                path('M76 39 L81 30', null, ivory, 13);
                rect(20, -1, 54, 30, 11, '#42466b', ink, 4);
                rect(61, -14, 26, 42, 12, '#ef464a', ink, 4);
                rect(76, -12, 11, 38, 5, ivory, ink);
                rect(-40, -4, 87, 49, 21, '#2dbab4', ink, 4);
                rect(-53, -6, 28, 56, 12, '#ec4054', ink, 4);
                rect(-24, 5, 52, 38, 9, '#ff693d', ink, 4);
                paw(4, 22, 1, ivory);
                oval(-53, 44, 14, 11, ivory, ink, 4);
                c.translate(-35, 1); c.rotate(-.4); kitten(false);
                return;
            }
            const phase = Number.isInteger(frame) ? frame * Math.PI / 6 : 0;
            const swing = Math.sin(phase), bob = Math.abs(Math.cos(phase)) * 6;
            c.translate(112, 146 - bob);
            // Ringed tail, with a cream tip.
            c.save(); c.translate(16, 34); c.rotate(0.25 * swing);
            const tail = 'M0 0 C44 54 87 22 65 -12';
            path(tail, null, ink, 22); path(tail, null, orange, 14);
            path('M34 23 L38 24 M58 22 L61 19', null, rust, 14);
            path('M69 -3 L65 -12', null, ivory, 14);
            c.restore();
            mirror(dir => {
                const step = jump ? dir : swing * dir;
                const lift = jump ? (dir > 0 ? 20 : 7) : Math.max(0, step) * 24;
                c.translate(16, 30); c.rotate(jump ? -0.66 : -0.1 - step * 0.11);
                rect(-12, -8, 23, 53 - lift, 10, '#414168', ink, 4);
                rect(-10, 23 - lift, 19, 10, 3, ivory);
                c.translate(0, 48 - lift);
                c.rotate(step * 0.3);
                rect(-13, -15, 31, 26, 10, '#ed4046', ink, 4);
                rect(-12, -3 - lift * 0.43, 29, 13 + lift * 0.43, 7, ivory, ink, 3);
                if (lift > 8) paw(2, -3, 0.7, '#fc755c');
            });
            rect(-34, -31, 68, 77, 25, '#15869a', ink, 5);
            rect(-32, -27, 64, 62, 21, '#40e0c6');
            mirror(dir => {
                c.translate(29, -13);
                c.rotate(front && dir > 0 ? -2.12 : jump ? -1.25 : -0.32 - swing * dir * 0.28);
                const h = front ? 57 : jump ? 39 : 36 + dir * swing * 9;
                rect(-9, -9, 22, h, 11, '#2dbab4', ink, 4);
                rect(-9, h - 17, 21, 10, 4, '#138298', ink, 2);
                oval(2, h, 12, 12, ivory, ink, 4);
                if (front || dir * swing > 0) paw(2, h, 0.72, '#fa9479');
            });
            c.save(); c.translate(-21, -21); c.rotate(-swing * 0.14);
            path('M0 0 C-22 29 -42 -2 -73 16 L-63 2 L-77 -4 C-47 -19 -33 5 -6 -15Z', '#fb374e', ink, 4);
            path('M-66 -2 Q-57 -7 -41 -4', null, '#ff9768', 4);
            c.restore();
            rect(-39, -42, 78, 31, 15, '#fa3c4e', ink, 4);
            if (front) {
                oval(0, -9, 10, 11, '#ffcc4d', ink);
                path('M-8 -9 H8 M0 -5 v6', null, ink, 2);
            } else {
                c.save(); c.translate(-3 * swing, 9); c.rotate(swing * 0.09);
                rect(-27, -25, 54, 55, 13, '#ac352e', ink, 4);
                rect(-25, -24, 50, 46, 11, '#ff6940');
                rect(-27, -27, 54, 23, 9, '#ffcb52', ink, 3);
                rect(-6, -12, 12, 15, 3, '#fff2ae', ink, 2);
                paw(0, 13, 0.85, ivory); c.restore();
            }
            c.translate(3 * swing, -55);
            c.rotate(front ? 0.12 : swing * 0.06);
            kitten(front);
        });
    }

    function lantern(x, y, scale, blue = false) {
        c.save(); c.translate(x, y); c.scale(scale, scale);
        glow(0, 0, 52, blue ? '#65faff80' : '#ff694678');
        rect(-3, 19, 6, 15, 2, '#ffba52');
        rect(-10, -23, 20, 46, 3, ink);
        oval(0, 0, 19, 19, blue ? '#15bcb9' : '#f23547', ink, 2);
        oval(0, 0, 13, 18, blue ? '#68fff0' : '#ff7437');
        oval(0, 0, 7, 17, blue ? '#dcfff6' : '#ffcc55');
        path('M-17 -8 Q0 -5 17 -8 M-17 8 Q0 11 17 8', null, '#92263b66', 1.6);
        c.restore();
    }
    function sky(zone) {
        // A double jump from a truck can put the far road below y=310.
        return sprite('sky' + zone, 640, 360, () => {
            const colors = [['#151746','#62499e','#ff8965'],['#091b46','#235887','#42decf'],['#29144c','#9b3873','#ffb14b']][zone];
            rect(0, 0, 640, 360, 0, fade(0, 277, ...colors));
            for (let i = 0; i < 48; i++) {
                const x = hash(i, 8) * 640, y = hash(i, 9) * 176;
                oval(x, y, 1, i % 8 ? 1 : 3.5, '#ffeacaac');
                if (!(i % 8)) oval(x, y, 3.5, 1, ivory);
            }
            glow(371, 103, 104, '#ffd39588'); oval(371, 103, 36, 36, '#fff0bc');
            path('M67 131 Q92 119 141 124 Q187 91 221 119 Q250 116 264 130Z M340 118 Q381 116 414 109 Q430 98 462 112 L513 117Z', '#ffb4ae77');
            for (let layer = 0; layer < 2; layer++) {
                for (let i = 0; i < 20; i++) {
                    const x = i * 34 - layer * 18;
                    const y = 130 + hash(i, layer) * 65 + layer * 34;
                    rect(x, y, 37, 150, 1, layer ? '#342858' : '#51417b');
                    rect(x + 8, y - 6, 17, 8, 1, layer ? '#342858' : '#51417b');
                    for (let j = 0; j < 18; j++) if (hash(i * 22 + j, layer) > 0.8)
                        rect(x + 5 + j % 3 * 10, y + 5 + Math.floor(j / 3) * 11, 5, 5, 1, j % 2 ? '#fcaa92' : '#95d5ee');
                }
            }
            c.save(); c.translate(264, 60);
            rect(-2, 0, 4, 55, 1, '#26375b'); oval(0, 0, 2, 2, '#ff6987');
            rect(-7, 30, 14, 28, 0, '#272b53');
            for (let i = 0; i < 8; i++) {
                c.translate(0, i ? 15 : 45);
                path('M-16 0 H16 L13 16 H-13Z', '#233057', '#171e46', 1);
                path('M-14 3 H14 M-11 7 H-3 M5 7 H9', null, '#63e9d8', 2);
            }
            c.restore();
            glow(320, 266, 160, colors[2] + 'cc');
            // Distant tiled gate at the far end of the avenue.
            c.save(); c.translate(320, 246);
            mirror(() => {
                rect(21, -3, 6, 54, 1, '#892444');
                rect(20, 0, 8, 8, 1, orange);
                path('M0 -22 Q22 -8 48 -16 L38 -4 H0', '#2e2149', ink, 2);
                path('M0 -18 Q21 -6 43 -13', null, '#e95f4d', 2);
                lantern(33, 4, .25);
            });
            rect(-18, -9, 36, 17, 2, '#b32b41', orange, 1);
            label('夜市', 0, -2, 12, ivory);
            c.restore();
            path('M0 -9 Q311 149 640 -19', null, ink, 3);
            for (const [x, y] of [[144,46],[193,56],[250,64],[405,60],[455,50],[518,35]]) {
                rect(x - 3, y, 6, 9, 1, ink);
                glow(x, y + 10, 12, '#ffac3d9c');
                oval(x, y + 10, 4, 5, ivory);
            }
            lantern(101, 52, .94, zone === 1);
            lantern(312, 77, .56, zone === 1);
            lantern(487, 62, .91, zone === 1);
        });
    }
    // The illustration supplies the shop sign and the work area only.
    // [fabric, stripe, base, sign (x,y,w,h), counter display (x,y,w,h)]
    const sheets = [1, 2].map(n => document.getElementById('stalls-' + n));
    const stalls = [
        ['#b73439','#e85e4b','#c04742',[120,103,231,83],[116,185,239,139]],
        ['#147d73','#70c7a5','#427f70',null,[500,121,252,182]],
        ['#df8030','#ffcd55','#ab4850',[903,67,245,91],[889,164,272,153]],
        ['#88503e','#b9875e','#845047',[119,500,229,97],[120,594,228,161]],
        ['#528866','#ffdb91','#698956',[500,515,252,78],[492,592,262,133]],
        ['#623478','#b574ad','#94474c',[901,515,239,83],[880,598,287,150]],
        ['#df7b24','#ffce68','#ae3f38',[116,908,229,93],[108,1019,246,134]],
        ['#ac353c','#ffd36b','#3b6196',[493,872,255,89],[492,983,260,173]],
        ['#814331','#b97244','#ac6a3f',[900,913,249,100],[891,1011,264,136]],
        ['#225857','#58896e','#35544e',[100,90,243,87],[89,178,261,146]],
        ['#d53745','#ffe6aa','#c89232',[511,104,235,84],[496,190,255,133]],
        ['#a24136','#da653b','#ab5035',[933,75,226,102],[928,181,234,132]],
        ['#127478','#49c6ad','#368687',[101,498,239,89],[98,588,241,154]],
        ['#a91f39','#e85449','#bf4941',[503,501,245,90],[497,594,258,143]],
        ['#36715a','#ffda98','#527044',[921,515,243,84],[913,598,262,144]],
        ['#a44934','#cb7249','#975c39',[93,920,255,94],[94,1013,251,129]],
        ['#935588','#f7c5db','#b64977',[501,918,251,91],[502,1009,251,131]],
        ['#27487a','#f7dfaa','#285182',[930,912,239,89],[913,1002,254,145]],
    ];

    // A distant window is only a few pixels wide. Cache the interior lighting
    // and silhouettes so the horizon doesn't need individual signs and props.
    function windowLight(id) {
        return sprite('lit' + id, 40, 86, () => {
            rect(0, 0, 40, 86, 0, fade(0, 86, '#854957', '#ed985c', '#8a485e'));
            rect(4, 4, 32, 5, 2, '#ffe596');
            if (id) {
                const x = id === 1 ? 13 : 26;
                oval(x, 46, 8, 11, '#62435a');
                rect(x - 11, 54, 22, 34, 7, '#62435a');
            }
        });
    }

    // Local x increases from the vanishing point out towards either edge.
    // Both ends use the same scale as their adjoining shops. Each height
    // therefore follows a separate ray through the street's vanishing point.
    function drawShop(ctx, shop, side, far, near, setback, eye, first) {
        const [cloth, stripe, base, sign, goods] = stalls[shop.id];
        const sheet = sheets[Math.floor(shop.id / 9)];
        const lit = sheet.complete && sheet.naturalWidth;
        const a = far * setback, b = near * setback, width = b - a;
        const scale = 2 * far * near / (far + near);
        const eave = 3.23 + (shop.size - 3.35) * .27;
        const line = Math.min(2.8, scale * .038);
        // A plane bounded by two cross-sections along the pavement.
        function panel(x0, x1, h0, h1, color, border = false) {
            ctx.beginPath();
            ctx.moveTo(x0, h0 * far);
            ctx.lineTo(x1, h0 * near);
            ctx.lineTo(x1, h1 * near);
            ctx.lineTo(x0, h1 * far);
            ctx.closePath();
            ctx.fillStyle = color;
            ctx.fill();
            if (border) ctx.stroke();
        }
        ctx.strokeStyle = ink;
        ctx.lineWidth = line;
        ctx.lineJoin = 'round';
        // Recessed work area, floor-to-ceiling timber divider and warm light.
        const lip = setback - .29, ridge = setback + .48;
        const top = eye - eave - .57, hem = eye - eave;
        const visibility = Math.min(1, Math.max(0, (far - 23) / 10));
        function distant() {
            // Read distant stalls as pools of light below a continuous roof.
            panel(a - 1, b + 1, top, eye, '#483152');
            ctx.save();
            ctx.translate(a, (eye - 2.59) * far);
            ctx.transform(1, (eye - 2.59) / setback, 0, 1, 0, 0);
            ctx.drawImage(windowLight(shop.id % 3), width * .07, 0, width * .86, 1.58 * scale);
            ctx.restore();
            panel(lip * far, lip * near, top, hem + .14, '#513653');
            panel(lip * far, lip * near, hem, hem + .1, '#bf6d5e');
        }
        if (visibility === 0) return distant();
        if (first) {
            // The entrance has exposed end panels when hugging the curb.
            ctx.fillStyle = '#5e404f';
            ctx.fillRect(b - 1, top * near, 155, (eave + .57) * near);
            ctx.fillStyle = '#a86659';
            ctx.fillRect(b, top * near, .15 * near, (eave + .57) * near);
            ctx.fillStyle = '#342336';
            ctx.fillRect(b, top * near, .04 * near, (eave + .57) * near);
        }
        panel(a - 1, b + 1, top, eye, '#422944');
        panel(a, b, eye - eave, eye - .86, '#a15c46');
        panel(a, b, eye - 2.55, eye - 1.15, '#ed9953');
        panel(a, b, eye - 2.1, eye - 1.15, '#ffb85b');
        panel(a, b, eye - 1.46, eye - .96, '#ffdb99');
        const frame = Math.min(width * .1, .085 * far);
        ctx.fillStyle = '#5f3540';
        ctx.fillRect(a, (eye - eave) * far, frame, eave * far);
        ctx.fillStyle = '#f6b265';
        ctx.fillRect(a + frame, (eye - eave) * far, frame * .48, eave * far);

        // Use an upright, shallow angle for the lettering and figures. The
        // street is drawn in mirrored coordinates, but the text reads normally.
        function display(crop, u, y, w, h, slope) {
            ctx.save();
            ctx.globalAlpha *= Math.min(1, (span - 15) / 15) * visibility;
            ctx.translate(u, y);
            ctx.transform(side, slope * side, 0, 1, 0, 0);
            ctx.drawImage(sheet, ...crop, -w / 2, -h / 2, w, h);
            ctx.restore();
        }
        const center = scale * setback;
        const span = Math.min(width * .95, 2.32 * scale);
        const mid = Math.max(a + span / 2, center);
        const height = Math.min((sign ? 1.36 : 1.88) * scale, span * .75);
        const slope = (eye - 2.43) / setback;
        if (span > 26 && sign) {
            const lampY = (eye - 2.23) * far;
            ctx.save();
            ctx.globalAlpha *= Math.min(1, (span - 26) / 14);
            ctx.translate(a + frame * 2, lampY);
            ctx.transform(1, (eye - 2.23) / setback, 0, 1, 0, 0);
            const lamp = Math.min(span * .62, 1.35 * scale);
            ctx.fillStyle = '#ffda6266';
            ctx.fillRect(0, -.04 * scale, lamp, .18 * scale);
            ctx.fillStyle = '#fff8c3';
            ctx.fillRect(0, 0, lamp, .095 * scale);
            ctx.restore();
        }

        if (lit && span > 15) {
            display(goods, mid, (eye - 1.17) * mid / setback - height / 2,
                span, height, slope);
        }

        // Planks and a projecting countertop. The top and bottom have
        // different slopes even as the camera rises above the food trucks.
        const front = setback - .19;
        const l = far * front, r = near * front;
        if (first) {
            ctx.fillStyle = base;
            ctx.fillRect(r, (eye - 1.04) * near, 1.16 * near, near * 1.04);
            ctx.fillStyle = '#28152e66';
            ctx.fillRect(r, (eye - 1.04) * near, 1.16 * near, near * 1.04);
            ctx.fillStyle = '#ffe5a2';
            ctx.fillRect(r, (eye - 1.04) * near, 1.16 * near, .09 * near);
        }
        panel(l, r, eye - .94, eye, base, true);
        ctx.fillStyle = '#35173144';
        for (let i = 1; i < 6; i++) {
            const s = far * near / (near + (far - near) * i / 6);
            ctx.fillRect(front * s, (eye - .94) * s, line * .7, .94 * s);
        }
        panel(l, r, eye - .94, eye - .82, '#46213a66');
        panel(l, r, eye - 1.04, eye - .93, '#d98855', true);
        panel(l, r, eye - 1.04, eye - 1.01, '#ffedaf');
        ctx.beginPath();
        ctx.moveTo(l, (eye - 1.04) * far);
        ctx.lineTo(r, (eye - 1.04) * near);
        ctx.lineTo(b, (eye - 1.13) * near);
        ctx.lineTo(a, (eye - 1.13) * far);
        ctx.closePath();
        ctx.fillStyle = '#ffe3ab';
        ctx.fill();
        ctx.stroke();

        if (shop.id === 0 && width > 34) {
            const note = sprite('whole', 84, 54, () => {
                rect(2, 2, 80, 50, 2, '#ffde9d', ink, 3);
                label('不剪', 42, 25, 32, ink);
            });
            ctx.save();
            ctx.globalAlpha *= Math.min(1, (width - 34) / 18);
            ctx.translate(front * scale, (eye - .56) * scale);
            ctx.transform(side, side * (eye - .56) / front, 0, 1, 0, 0);
            ctx.drawImage(note, -.35 * scale, -.25 * scale, .70 * scale, .52 * scale);
            ctx.restore();
        }

        // Signboards hang under the awning. Tofu pudding uses a separate
        // narrow vertical flag, already included in its work-area painting.
        if (lit && sign && span > 15) {
            const sw = Math.min(span, 1.96 * scale);
            const sh = Math.min(.76 * scale, sw * sign[3] / sign[2] * 1.16);
            display(sign, mid, (eye - eave + .21) * mid / setback + sh / 2,
                sw, sh, (eye - eave + .33) / setback);
        }

        // The valance and the striped fabric use the same evenly spaced
        // world points, foreshortened as they approach the far edge.
        const n = 6;
        ctx.fillStyle = cloth;
        ctx.beginPath();
        ctx.moveTo(lip * near, hem * near);
        ctx.lineTo(ridge * near, top * near);
        ctx.lineTo(ridge * near, hem * near);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        for (let i = 0; i < n; i++) {
            const s0 = far * near / (near + (far - near) * i / n);
            const s1 = far * near / (near + (far - near) * (i + 1) / n);
            ctx.fillStyle = i % 2 ? stripe : cloth;
            ctx.beginPath();
            ctx.moveTo(ridge * s0, top * s0);
            ctx.lineTo(ridge * s1 + .55, top * s1);
            ctx.lineTo(lip * s1 + .55, hem * s1);
            ctx.lineTo(lip * s1 + .55, (hem + .08) * s1);
            ctx.quadraticCurveTo(lip * (s0 + s1) / 2, (hem + .32) * (s0 + s1) / 2,
                lip * s0, (hem + .08) * s0);
            ctx.lineTo(lip * s0, hem * s0);
            ctx.closePath();
            ctx.fill();
        }
        ctx.beginPath();
        ctx.moveTo(ridge * near, top * near);
        ctx.lineTo(ridge * far, top * far);
        ctx.lineTo(lip * far, hem * far);
        ctx.stroke();
        panel(lip * far, lip * near, hem, hem + .035, '#fff0ad99');
        ctx.beginPath();
        ctx.moveTo(lip * far, hem * far);
        ctx.lineTo(lip * far, (hem + .08) * far);
        for (let i = 0; i < n; i++) {
            const s0 = far * near / (near + (far - near) * i / n);
            const s1 = far * near / (near + (far - near) * (i + 1) / n);
            ctx.quadraticCurveTo(lip * (s0 + s1) / 2, (hem + .32) * (s0 + s1) / 2,
                lip * s1, (hem + .08) * s1);
        }
        ctx.stroke();
        if (far < 43) {
            ctx.save();
            ctx.globalAlpha *= Math.min(.54, (43 - far) / 38);
            panel(lip * far, lip * near, top, eye, '#482f59');
            ctx.restore();
        }
        if (visibility < 1) {
            ctx.save();
            ctx.globalAlpha *= 1 - visibility;
            distant();
            ctx.restore();
        }
    }

    // The upper storeys scroll much less than the counters. Keep the two
    // sides distinct, and fade in the smaller details on quiet stretches.
    function facade(side, detail) {
        return sprite('facade' + side + detail, 224, 360, () => {
            if (side < 0) { c.translate(224, 0); c.scale(-1, 1); }
            const tile = side < 0 ? '#b27674' : '#7b667e';
            if (!detail) {
                path('M0 345 V202 L49 164 L65 174 V139 L118 117 V330Z', '#48365c');
                path('M7 255 V219 L39 201 L57 212 V178 L100 160 L131 179 V341 H7Z', '#322847');
                for (let j = 0; j < 4; j++) {
                    const x = 7 + j * 23;
                    rect(x, 253 - 10 * j, 15 + j * 2, 48, 0, fade(223, 275, '#ffc074', '#915269'));
                    rect(x, 250 - 10 * j, 19 + j * 2, 6, 1, j % 2 ? '#775489' : '#b65158');
                }
                c.translate(0, side < 0 ? 0 : 43);
                path('M86 326 V102 L224 18 V360Z', fade(50, 310, tile, '#453555'), ink, 3);
                path('M79 108 V94 L224 4 V21Z', '#422945', ink, 4);
                path('M89 108 L220 28 M91 187 L217 132', null, '#f4a58180', 3);
                rect(89, 108, 6, 180, 1, '#362442');
                path('M106 111 L154 84 V151 L106 174Z', '#312443', '#6a465f', 5);
                path('M108 132 L151 110 V149 L108 169Z', fade(110, 176, '#945264', '#ffbf73'));
                path('M130 99 V158 M107 134 L153 110', null, ink, 4);
                path('M67 246 L74 205 L215 137 L224 228Z', '#433354', ink, 3);
                for (let j = 0; j < 5; j++) {
                    const x = 73 + j * 24;
                    path(`M${x} ${206 - j * 11} l24 -11 -6 44 -24 6Z`, j % 2 ? '#897893' : '#4b6290');
                }
                return;
            }
            c.translate(0, side < 0 ? 0 : 43);
            for (let i = 0; i < 6; i++) {
                const x = 92 + i * 19;
                const y = 109 - i * 11.5;
                path(`M${x} ${y} v11 l19 -10 M${x} ${y + 75} v11 l19 -9`, null, '#33234270', 1.3);
            }
            path('M92 182 L166 148 V116 L92 154 Z M100 153 V177 M116 143 V168 M135 133 V159 M153 124 V153', null, ink, 3);
            path('M91 176 L166 141 M91 160 L166 123', null, '#efb978', 1.4);
            rect(173, 73, 6, 82, 1, '#392d43', ink);
            if (side < 0) {
                rect(126, 67, 60, 43, 4, '#d3adb0', ink);
                oval(148, 89, 17, 17, '#554462');
                for (let i = 0; i < 6; i++) rect(133, 78 + i * 4, 31, 1.5, 0, '#be929a');
                rect(170, 80, 10, 4, 1, '#5b465a');
                path('M187 94 Q198 110 185 147', null, '#312744', 5);
            }
            for (let j = 0; j < 2; j++) {
                c.save(); c.translate(side < 0 ? 105 + 33 * j : 99 + 49 * j, 170 - 16 * j);
                rect(-10, -15, 21, 16, 3, '#c0634a', ink, 2);
                for (let k = 0; k < 8; k++) {
                    c.save(); c.rotate(k * .78);
                    oval(0, -18, 5, 11, k % 2 ? '#83ae58' : '#427362', ink, 1.5);
                    c.restore();
                }
                c.restore();
            }
            // Strings of lights follow the receding eaves on both sides.
            path('M5 190 Q95 213 224 130', null, ink, 2);
            lantern(29, 202, .42);
            lantern(76, 200, .62);
            lantern(180, 177, .96);
            for (const [x, y] of [[53,195],[106,187],[131,178],[151,170],[205,144]]) {
                rect(x - 2, y, 4, 7, 0, ink);
                glow(x, y + 8, 14, '#ffbe69bb');
                oval(x, y + 8, 4, 5, ivory);
            }
        });
    }
    // Low objects along the pavement. All share the same foot anchor.
    function sidewalk(id) {
        return sprite('pavement' + id, 100, 128, () => {
            oval(50, 118, 44, 7, '#25193994');
            if (typeof id === 'number') {
                animal(50, 43, .87, id, true, true);
                rect(61, 73, 26, 29, 5, '#ae623f', ink);
                rect(65, 78, 18, 8, 3, '#fbb976');
            } else if (id === 'cat') {
                rect(11, 78, 78, 40, 3, '#36548a', ink);
                for (let i = 0; i < 6; i++) rect(15 + 12 * i, 84, 7, 27, 1, ink);
                rect(8, 75, 84, 9, 2, '#5383b5', ink);
                rect(7, 96, 84, 4, 0, '#5383b5');
                oval(51, 60, 36, 17, '#382841', ink);
                path('M14 65 L15 41 L26 49 L40 48 L50 39 L54 65 Q39 85 14 65Z', ink);
                path('M21 61 q4 4 8 0 M37 61 q4 4 8 0', null, ivory, 2);
                path('M78 64 Q61 75 46 71', null, '#604553', 5);
            } else if (id === 'stool') {
                path('M19 118 L25 65 H76 L82 118 H67 L62 92 H40 L34 118Z', '#d34346', ink);
                rect(22, 59, 57, 15, 6, '#ff6948', ink);
                oval(50, 64, 8, 2, ink);
            } else {
                rect(29, 74, 43, 43, 9, '#bd5944', ink);
                rect(24, 70, 53, 12, 3, '#ee9866', ink);
                for (let i = -3; i < 4; i++) {
                    c.save(); c.translate(50, 72); c.rotate(i * .39);
                    oval(0, -25, 9, i % 2 ? 21 : 30, i % 2 ? '#93ba57' : '#498471', ink, 2);
                    c.restore();
                }
            }
        });
    }

    function animal(x, y, k, variant, back, customer = false) {
        c.save(); c.translate(x, y); c.scale(k, k);
        const fur = ['#f1cd9c','#94829f','#fff0d9','#f89144'][variant];
        const coat = ['#6fa1ed','#fe5662','#23b4ac','#e03144'][variant];
        mirror(() => {
            rect(6, 56, 16, 28, 6, ink);
            rect(4, 78, 22, 10, 4, ivory, ink);
            rect(22, 18, 14, 32, 7, fur, ink);
        });
        rect(-28, 15, 56, 49, 12, coat, ink, 4);
        if (customer) {
            path('M-20 19 L19 47', null, '#653950', 5);
        } else if (back) {
            path('M-19 20 L21 64 M19 20 L-21 64', null, ivory, 7);
            rect(-28, 46, 56, 9, 2, ivory);
        }
        mirror(() => {
            if (variant === 1) oval(26, -21, 12, 12, ink);
            else path('M14 -21 L32 -37 Q40 -36 33 -5Z', fur, ink, 4);
        });
        rect(-36, -27, 72, 57, 25, fur, ink, 4);
        if (customer) {
            path('M-12 -26 L-8 -14 M0 -26 V-13 M12 -26 L9 -15', null, '#7a455a7d', 5);
        } else if (back) {
            rect(-38, -16, 76, 12, 4, ivory, ink, 2);
            path('M0 -8 Q18 -35 24 -19 L8 -7 L31 0 L25 9Z', ivory, ink, 2);
        } else {
            oval(0, 11, 16, 10, ivory);
            oval(0, 6, 5, 3, ink);
            mirror(() => {
                oval(16, -2, 3.5, 5, ink);
                oval(24, 7, 6, 3, '#f58177');
            });
        }
        c.restore();
    }
    function obstacle(kind) {
        return sprite(kind, 160, 256, () => {
            c.translate(80, 250);
            if (kind === 'cart') {
                mirror(() => {
                    rect(39, -43, 15, 43, 7, ink);
                    rect(49, -169, 8, 111, 3, '#f7b366', ink);
                });
                rect(-49, -155, 98, 75, 2, fade(-155, -80, '#fa7247', '#ffe486'));
                for (let i = -2; i <= 2; i++) {
                    rect(i * 19, -120, 3, 44, 1, ink);
                    for (let j = 0; j < 3; j++) oval(i * 19, -114 + j * 13, 7, 7, '#fa423b', '#a82b37', 2);
                }
                rect(-59, -82, 118, 62, 6, '#c22d45', ink, 5);
                rect(-65, -91, 130, 13, 4, ivory, ink);
                rect(-51, -70, 102, 41, 4, '#752642', '#fe9a4d');
                label('糖葫蘆', 0, -52, 30, ivory);
                path('M-52 -198 H52 L69 -161 H-69Z', '#f45647', ink, 4);
                for (let i = -3; i <= 3; i++) {
                    const x = i * 20;
                    if (i % 2) path(`M${x * 0.75 - 7} -196 h14 L${x + 10} -161 h-20Z`, '#ffedb8');
                    rect(x - 10, -164, 20, 21, 7, i % 2 ? '#ffcd84' : '#d83144', ink, 2);
                }
            } else if (kind === 'queue') {
                animal(1, -123, 0.98, 1);
                animal(-30, -102, 1, 2);
                animal(25, -92, 1, 0);
                rect(-70, -57, 140, 27, 6, '#c5324e', ink);
                label('排 隊 中', 0, -46, 22, ivory);
            } else if (kind === 'chef') {
                animal(0, -123, 1.35, 3, true);
                path('M47 -54 L61 -153', null, ink, 9);
                rect(43, -176, 37, 43, 6, '#acb8d6', ink, 4);
                path('M54 -166 v21 M63 -166 v21 M72 -166 v21', null, ink, 3);
                label('!', -48, -203, 62, orange);
            } else if (kind === 'sign') {
                mirror(() => rect(49, -244, 4, 63, 1, ink));
                rect(-73, -208, 146, 80, 10, '#16617b', ink, 5);
                rect(-67, -202, 134, 68, 7, null, '#67fff0', 4);
                label('低頭', 0, -182, 31, ivory);
                for (const x of [-40, 0, 40]) path(`M${x - 12} -158 l12 10 l12 -10`, null, '#86ffde', 7);
            } else {
                const rider = kind === 'rider';
                if (rider) {
                    oval(0, -120, 37, 35, '#ff644c', ink, 5);
                    rect(-30, -131, 60, 29, 14, '#3d3259', ink);
                    path('M-19 -119 l8 -7 M-8 -119 l8 -7', null, '#bde9ff', 4);
                }
                rect(-13, -48, 26, 48, 11, '#554368', ink, 4);
                rect(-41, -89, 82, 62, 23, rider ? '#fa614b' : '#ffc44c', ink, 5);
                mirror(() => {
                    path('M25 -86 L46 -116 M25 -88 H52', null, ink, 8);
                    oval(46, -116, 10, 7, '#9fcded', ink, 4);
                    oval(30, -70, 7, 6, '#ff7345', ink, 2);
                });
                oval(0, -86, 23, 20, ivory, ink, 4);
                if (rider) glow(0, -86, 66, '#fff6ae');
                rect(-22, -45, 44, 23, 12, '#fc6942', ink);
                path('M-24 -171 L0 -191 L24 -171', null, ink, 15);
                path('M-24 -171 L0 -191 L24 -171', null, '#ffdf69', 9);
            }
        });
    }
    function food(kind, gold) {
        return sprite(kind + gold, 96, 96, () => {
            const boba = kind === 'boba';
            const color = boba ? '#77fff5' : gold ? '#ffcf44' : '#ffe4c7';
            glow(48, 48, 48, color + 'aa');
            oval(48, 48, 34, 34, gold ? '#ffae21' : '#fff1d9', color, 5);
            if (gold || boba) {
                oval(48, 48, 29, 29, null, ivory);
                path('M14 3 L18 15 L30 18 L18 21 L14 33 L10 21 L0 18 L11 15Z', 'white');
            }
            if (boba || kind === 'tea') {
                path('M32 35 H64 L60 68 H36Z', boba ? '#db8c47' : '#de9e60', ink, 4);
                path('M50 35 L55 20 M31 35 H65', null, ink, 6);
                for (let i = 0; i < 5; i++) oval(41 + i * 3.5, 61 - i % 2 * 6, 3, 3, ink);
            } else {
                c.translate(48, 48); c.rotate(0.5);
                path('M0 23 V-15', null, ink, 5);
                if (kind === 'cutlet') {
                    oval(0, -4, 16, 18, orange, ink, 4);
                    path('M-18 -3 L18 1 L11 21 H-10Z', '#fc6470', ink, 3);
                } else if (kind === 'skewer') {
                    for (const y of [-16, -2, 12]) {
                        oval(0, y, 8, 8, '#fc3946', ink);
                        oval(-2, y - 2, 2, 2, ivory);
                    }
                } else {
                    rect(-10, -24, 20, 38, 10, '#db453a', ink, 4);
                    path('M-6 -15 l7 4 M-6 -6 l7 4 M-6 3 l7 4', null, '#ffbc6e', 3);
                }
            }
        });
    }
    return { cat, sky, facade, drawShop, sidewalk, stallCount: stalls.length, obstacle, food };
};
