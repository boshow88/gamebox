/* Night Market Dash. Paint each illustration once at its display resolution.
 * Sprites have transparent margins for the outlines and movement of the tail. */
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
        return sprite('sky' + zone, 640, 320, () => {
            const colors = [['#151746','#62499e','#ff8965'],['#091b46','#235887','#42decf'],['#29144c','#9b3873','#ffb14b']][zone];
            rect(0, 0, 640, 320, 0, fade(0, 277, ...colors));
            for (let i = 0; i < 95; i++) {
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
                    for (let j = 0; j < 18; j++) if (hash(i * 22 + j, layer) > 0.6)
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
            c.translate(320, 0);
            mirror(() => {
                path('M0 66 Q108 70 320 -24 M135 68 Q189 112 320 109', null, ink, 3);
                for (const [x, y, k] of [[62,63,.53],[124,54,.75],[202,32,.95],[276,2,1.1],[190,95,.43],[251,105,.6]])
                    lantern(x, y + 16 * k, k, zone === 1);
            });
            lantern(0, 76, 0.5);
        });
    }
    const signs = ['雞排','豆花','滷味','刈包','茶屋','烤串'];
    function shop(i, side) {
        return sprite('store' + i + side, 200, 378, () => {
            if (side < 0) { c.translate(200, 0); c.scale(-1, 1); }
            const hue = ['#fa415b','#23cfc9','#ff9745','#bd63ef','#55a0fc','#ed547f'][i];
            const neon = ['#ff9594','#84fff5','#ffdd77','#ffb2fa','#73efff','#ffa5bc'][i];
            rect(31, 36, 174, 337, 0, '#231d45');
            rect(48, 14, 150, 27, 0, '#34274d');
            for (let j = 0; j < 6; j++) {
                rect(57 + j * 25, 53, 17, 78, 0, fade(53, 128, '#57416d', '#f09b7c'));
            }
            rect(32, 86, 168, 5, 0, ink);
            rect(34, 135, 172, 8, 0, hue);
            rect(27, 209, 180, 153, 0, fade(211, 312, '#ff7350', '#ffe39a', '#f67947'));
            for (let j = 0; j < 6; j++) {
                rect(35 + 30 * j, 209, 5, 105, 0, '#87284a');
                rect(40 + 30 * j, 213, 25, 27, 2, '#a93851');
                oval(53 + 30 * j, 229, 4, 4, '#ffdf96');
            }
            for (let j = 0; j < 3; j++) {
                const x = 48 + j * 58;
                oval(x, 307, 26, 8, '#53406a');
                for (let b = 0; b < 5; b++) oval(x - 15 + b * 8, 299 - b % 2 * 7, 6, 8, b % 2 ? '#e23535' : '#ffc04c');
            }
            rect(18, 309, 185, 65, 3, '#41203c', ink);
            rect(14, 309, 190, 7, 2, neon);
            rect(26, 324, 180, 35, 3, hue);
            label('夜 市', 89, 340, 25, ivory);
            for (let j = 0; j < 7; j++) {
                const x = j * 29 + 9;
                path(`M${x + 25} 149 h29 l-25 48 h-29 Z`, j % 2 ? ivory : hue);
                rect(x, 195, 29, 19, 8, j % 2 ? '#ffc68c' : hue, ink, 1.5);
            }
            glow(48, 99, 88, hue + '88');
            rect(14, 35, 61, 119, 10, ink, ink, 6);
            rect(14, 35, 61, 119, 10, '#411c46', hue, 5);
            rect(16, 37, 57, 115, 9, null, neon, 2);
            for (let j = 0; j < 2; j++) label(signs[i][j], 45, 66 + j * 52, 41, neon);
            lantern(35, 247, 0.98, i === 1);
            glow(83, 252, 67, '#fff5b477');
        });
    }
    function animal(x, y, k, variant, back) {
        c.save(); c.translate(x, y); c.scale(k, k);
        const fur = ['#f1cd9c','#94829f','#fff0d9','#f89144'][variant];
        const coat = ['#6fa1ed','#fe5662','#23b4ac','#e03144'][variant];
        mirror(() => {
            rect(6, 56, 16, 28, 6, ink);
            rect(4, 78, 22, 10, 4, ivory, ink);
            rect(22, 18, 14, 32, 7, fur, ink);
        });
        rect(-28, 15, 56, 49, 12, coat, ink, 4);
        if (back) {
            path('M-19 20 L21 64 M19 20 L-21 64', null, ivory, 7);
            rect(-28, 46, 56, 9, 2, ivory);
        }
        mirror(() => {
            if (variant === 1) oval(26, -21, 12, 12, ink);
            else path('M14 -21 L32 -37 Q40 -36 33 -5Z', fur, ink, 4);
        });
        rect(-36, -27, 72, 57, 25, fur, ink, 4);
        if (back) {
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
    return { cat, sky, shop, obstacle, food };
};
