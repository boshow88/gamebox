/* 等等我啦！ A Taiwanese side street at dusk and the garbage truck, drawn with the view's own brushes.
 * Presentation only: where the truck is, whether it brakes and when it flies all come from rules.js (truckAt),
 * so two devices, a replay and the physics always agree with what is on screen.
 */
(function (root) {
    'use strict';
    const R = root.TrashTossRules, W = R.WORLD, TRUCK = R.TRUCK, BLAST = TRUCK.blast, ROAD = R.ROAD;
    const STRIP = 1680, UNIT = 210, FAR = 1200, WALK = 440;   // one lap of shophouses; the arcade's floor line
    const LEAP = 66, WHEEL = 23, AXLES = TRUCK.axles;
    const YELLOW = '#f2bd2e', DEEP = '#d99a1f', PALE = '#ffd865', STEEL = '#8b9698', DARK = '#33363a';
    // One entry per shophouse, left to right. shutter: how far the roller door is down (0 open, 1 shut).
    const SHOPS = [
        { wall: '#cdb9a5', sign: '阿財五金', ink: '#4f7f74', shutter: .5, inside: 'tools', upper: 'grille', top: 128, roof: 'tank' },
        { wall: '#b9c0b2', sign: '巷口小吃', ink: '#b2563f', shutter: 0, inside: 'noodles', upper: 'laundry', top: 160, roof: 'shed' },
        { wall: '#c9b0a4', shutter: .55, inside: 'home', upper: 'plants', top: 112, roof: 'none' },
        { wall: '#c0b8c4', sign: '家庭理髮', ink: '#5d7ea3', shutter: 0, inside: 'barber', upper: 'grille', top: 150, roof: 'tank' },
        { wall: '#cbc0a6', sign: '古早味紅茶', ink: '#bd7d35', shutter: 0, inside: 'drinks', upper: 'laundry', top: 124, roof: 'shed' },
        { wall: '#b6bcc0', shutter: 1, inside: 'shut', upper: 'grille', top: 168, roof: 'none' },
        { wall: '#ceb29d', sign: '明明文具', ink: '#76699e', shutter: .35, inside: 'paper', upper: 'plants', top: 134, roof: 'tank' },
        { wall: '#bdc4b4', sign: '自助洗衣', ink: '#4c879b', shutter: 0, inside: 'washers', upper: 'grille', top: 156, roof: 'shed' },
    ];
    // People who came down with their own rubbish. x: their place along the street.
    const NEIGHBOURS = [
        { x: 236, role: 'ama', bag: 'redbag' }, { x: 486, role: 'uncle', bag: 'trashbag' }, { x: 742, role: 'student', bag: 'clearbag' },
        { x: 1108, role: 'auntie', bag: 'citybag' }, { x: 1322, role: 'ama', bag: 'wovenbag' }, { x: 1568, role: 'uncle', bag: 'citybag' },
    ];
    const FLAGS = [{ x: 402, text: '麵', color: '#c4573f' }, { x: 1032, text: '茶', color: '#4f8a72' }];
    // From here down the terrace is one unbroken wall: nothing behind it needs drawing.
    const WALLS = Math.max(...SHOPS.map(shop => shop.top)) + 6;
    const smooth = u => { u = R.clamp(u, 0, 1); return u * u * (3 - 2 * u); };
    function create(kit) {
        const { rect, line, circle, poly, text, shade } = kit;
        let sky = null, far = null, roofs = null, houses = null, sprites = new Map(), parts = {};
        function reset() { sky = far = roofs = houses = null; sprites = new Map(); parts = {}; }
        function oval(x, y, rx, ry, color, turn) { const c = kit.ctx; c.fillStyle = color; c.beginPath(); c.ellipse(x, y, rx, ry, turn || 0, 0, Math.PI * 2); c.fill(); }

        // ---- the street -------------------------------------------------------------------------------------
        function paintSky(width) {
            const c = kit.ctx, g = c.createLinearGradient(0, 0, 0, 360);
            g.addColorStop(0, '#b9c6d2'); g.addColorStop(.42, '#ecd3b8'); g.addColorStop(1, '#f6bd8f');
            c.fillStyle = g; c.fillRect(0, 0, width, W.height);
            circle(width * .7, 214, 74, '#fbe0b030'); circle(width * .7, 214, 50, '#fce2b260'); circle(width * .7, 214, 33, '#fdebc4');
            for (const [x, y, w] of [[120, 74, 130], [430, 48, 170], [700, 108, 140], [860, 60, 120]]) {
                rect(x, y, w, 9, '#fdf0dc80', 5); rect(x + 24, y - 9, w * .55, 10, '#fdf0dc80', 5); rect(x + 10, y + 7, w * .6, 6, '#f3c8a870', 4);
            }
        }
        function paintFar() {
            // Hills, then flats with a few lit windows; low contrast, so arcs and the truck stay the loudest things.
            poly([[0, 250], [140, 196], [300, 236], [470, 178], [640, 232], [820, 190], [980, 238], [1100, 204], [FAR, 250], [FAR, 420], [0, 420]], '#c9b3b5');
            for (let i = 0; i < 12; i++) {
                const x = i * 100 + 6, h = 96 + (i * 53) % 74, y = 372 - h;
                rect(x, y, 86, h + 40, ['#c2a8a5', '#b9a7ae', '#c9b1a4'][i % 3], 2);
                for (let row = 0; row < Math.floor(h / 22); row++) for (let col = 0; col < 4; col++) rect(x + 9 + col * 19, y + 10 + row * 22, 11, 12, (i * 7 + row * 3 + col * 5) % 6 ? '#ab989e' : '#f6d694', 1);
                if (i % 3 === 0) { rect(x + 28, y - 17, 24, 17, '#a99da3', 3); rect(x + 26, y - 19, 28, 4, '#988d94', 2); }
            }
        }
        function scooter(x, color, flip) {
            const c = kit.ctx, y = WALK + 6;
            c.save(); c.translate(x, y); c.scale(flip ? -.86 : .86, .86);
            circle(-21, -8, 8.5, '#45474a'); circle(21, -8, 8.5, '#45474a'); circle(-21, -8, 3.5, '#a9b0ae'); circle(21, -8, 3.5, '#a9b0ae');
            c.fillStyle = color; c.beginPath(); c.moveTo(-31, -20); c.quadraticCurveTo(-30, -32, -14, -31); c.lineTo(1, -30); c.quadraticCurveTo(4, -14, 11, -14);
            c.lineTo(16, -40); c.lineTo(23, -39); c.quadraticCurveTo(27, -20, 20, -14); c.quadraticCurveTo(12, -7, -8, -9); c.quadraticCurveTo(-30, -9, -31, -20); c.fill();
            rect(-30, -37, 30, 7, '#4a4a4d', 4); line([[19, -40], [15, -51], [9, -52]], '#55585b', 3); circle(23, -37, 3.6, '#f6e7bd'); line([[16, -50], [19, -57]], '#55585b', 1.6); circle(19, -58, 3, '#9fb0b2');
            c.restore();
        }
        function chair(x) {
            // The red plastic stool chair outside every shop.
            const y = WALK + 5;
            for (const [a, b] of [[-9, -12], [9, 12]]) line([[x + a, y - 17], [x + b, y]], '#c6473c', 3);
            rect(x - 11, y - 20, 22, 5, '#d8564a', 2); rect(x - 10, y - 41, 4, 22, '#c6473c', 2); rect(x - 10, y - 42, 20, 13, '#d8564a', 3); line([[x - 5, y - 36], [x + 6, y - 36]], '#b53f35', 1.5);
        }
        function pot(x, h) { rect(x - 8, WALK - 8, 16, 14, '#b9785a', 2); for (const [dx, a] of [[-6, -.5], [0, 0], [6, .5]]) oval(x + dx, WALK - 14 - h / 2, 4, h / 2, a ? '#6f9271' : '#7fa27c', a); }
        function inside(kind, x) {
            const y = 336, floor = WALK - 2;
            if (kind === 'tools') {
                for (let i = 0; i < 5; i++) { line([[x + 40 + i * 28, y + 6], [x + 40 + i * 28, y + 24 + i % 3 * 7]], '#b8a68c', 3); rect(x + 35 + i * 28, y + 24 + i % 3 * 7, 10, 7, ['#c96a4d', '#6f94a5', '#d2a64d'][i % 3], 2); }
                rect(x + 34, floor - 34, 60, 34, '#a08a72', 2); rect(x + 102, floor - 24, 54, 24, '#8f9a93', 2);
            } else if (kind === 'noodles') {
                rect(x + 32, floor - 42, 74, 42, '#c9d2cf', 3); rect(x + 32, floor - 46, 78, 6, '#aab6b4', 2); rect(x + 42, floor - 60, 26, 14, '#9fabac', 3);
                for (const [dx, dy, r] of [[50, -68, 6], [58, -78, 8], [48, -88, 6]]) circle(x + dx, floor + dy, r, '#fff4e055');
                rect(x + 122, floor - 28, 50, 4, '#b98a62', 2); line([[x + 132, floor - 24], [x + 132, floor]], '#9b7453', 3); line([[x + 162, floor - 24], [x + 162, floor]], '#9b7453', 3);
                for (let i = 0; i < 4; i++) { rect(x + 118 + i * 16, y + 4, 11, 20, '#f3d9a6', 1); line([[x + 121 + i * 16, y + 9], [x + 126 + i * 16, y + 9]], '#b2563f', 1.5); }
            } else if (kind === 'home') {
                rect(x + 36, floor - 34, 88, 14, '#8a7a94', 6); rect(x + 32, floor - 24, 96, 18, '#7b6c86', 5);
                rect(x + 138, floor - 40, 30, 22, '#4f5a5e', 2); rect(x + 141, floor - 37, 24, 16, '#a9d0cf', 1);
            } else if (kind === 'barber') {
                rect(x + 36, y + 16, 62, 42, '#d3e2df', 3); rect(x + 52, floor - 34, 26, 8, '#a4574c', 4); rect(x + 72, floor - 56, 8, 26, '#a4574c', 4); line([[x + 65, floor - 26], [x + 65, floor]], '#8d9593', 4);
                rect(x + 164, y + 4, 13, 46, '#f7f2e6', 4); for (let i = 0; i < 4; i++) poly([[x + 164, y + 12 + i * 11], [x + 177, y + 6 + i * 11], [x + 177, y + 11 + i * 11], [x + 164, y + 17 + i * 11]], i % 2 ? '#5d7ea3' : '#c4584a');
            } else if (kind === 'drinks') {
                rect(x + 30, floor - 40, 148, 40, '#b98450', 3); rect(x + 26, floor - 44, 156, 6, '#d6a56c', 2);
                for (let i = 0; i < 6; i++) { rect(x + 38 + i * 24, floor - 60, 12, 16, ['#c98f58', '#a96b43', '#dcb98a'][i % 3], 2); rect(x + 37 + i * 24, floor - 62, 14, 3, '#f1e6d2', 1); }
                rect(x + 48, y + 5, 112, 22, '#f5e6c4', 2); for (let i = 0; i < 3; i++) line([[x + 56, y + 10 + i * 6], [x + 150 - i * 14, y + 10 + i * 6]], '#b48255', 1.6);
            } else if (kind === 'paper') {
                for (let row = 0; row < 3; row++) { rect(x + 34, y + 30 + row * 24, 138, 3, '#a08c78'); for (let i = 0; i < 9; i++) rect(x + 38 + i * 15, y + 14 + row * 24 + i % 3 * 3, 10, 16 - i % 3 * 3, ['#c98a72', '#7e9fae', '#d0b263', '#8fa988'][(i + row) % 4], 1); }
            } else if (kind === 'washers') {
                for (let i = 0; i < 4; i++) for (const row of [0, 1]) { const wx = x + 32 + i * 37, wy = floor - 42 - row * 44; rect(wx, wy, 34, 42, '#dfe5e2', 3); circle(wx + 17, wy + 24, 11, '#8fb2bd'); circle(wx + 17, wy + 24, 7, '#c7dde0'); rect(wx + 5, wy + 5, 15, 4, '#a9b6b5', 1); }
            }
        }
        function shop(s, i) {
            const c = kit.ctx, x = i * UNIT, w = UNIT, dark = shade(s.wall, .86), line2 = shade(s.wall, .93);
            // Upper floors: small tiles, a band between storeys, iron window cages.
            rect(x, s.top, w, WALK - s.top, s.wall);
            for (let y = s.top + 12; y < 292; y += 14) line([[x + 2, y], [x + w - 2, y]], line2, 1);
            rect(x, s.top - 5, w, 9, dark, 2); rect(x, 226, w, 5, dark);
            for (const [floor, high] of [[242, 46], [168, 44]]) {
                if (floor - 8 < s.top) continue;
                for (const col of [0, 1]) {
                    const wx = x + 28 + col * 86, lit = (i * 3 + col + (floor > 200 ? 1 : 0)) % 4 === 0;
                    rect(wx - 3, floor - 3, 70, high + 6, dark, 2); rect(wx, floor, 64, high, lit ? '#f8dfa3' : '#9db0b8', 1); rect(wx + 30, floor, 4, high, '#e9e2d4'); rect(wx, floor, 64, 7, lit ? '#fbeabd' : '#b3c3c8');
                    if (s.upper === 'grille') { for (let k = 0; k <= 6; k++) line([[wx - 2 + k * 11.4, floor - 2], [wx - 2 + k * 11.4, floor + high + 5]], '#87918f', 1.6); line([[wx - 4, floor + high + 5], [wx + 69, floor + high + 5]], '#87918f', 2.4); }
                    else if (s.upper === 'plants') { rect(wx - 2, floor + high - 1, 68, 8, '#a9826a', 2); for (let k = 0; k < 6; k++) oval(wx + 5 + k * 11, floor + high - 5 - k % 2 * 3, 5, 7, k % 2 ? '#7e9f7b' : '#6d9070', k * .7); }
                    else if (floor > 200) { line([[wx - 6, floor + 6], [wx + 72, floor + 6]], '#8e8578', 1.6); [['#d2dfe2', 16], ['#d59a86', 20], ['#93abc0', 15], ['#e8d9b2', 18]].forEach(([color, h], k) => { rect(wx + 1 + k * 17, floor + 7, 13, h, color, 2); }); }
                }
            }
            rect(x + 188, 250, 17, 15, '#dcd9cf', 2); circle(x + 196, 257, 5, '#a9ada8');   // air conditioner
            if (s.roof === 'tank') { for (const dx of [36, 64]) line([[x + dx, s.top - 4], [x + dx, s.top - 20]], '#8c8f8c', 3); rect(x + 28, s.top - 52, 44, 34, '#c3cbca', 6); rect(x + 28, s.top - 42, 44, 3, '#a4aeae'); rect(x + 40, s.top - 57, 20, 6, '#aab4b3', 3); }
            if (s.roof === 'shed') { rect(x + 22, s.top - 36, 116, 34, '#a3b1a6', 2); for (let k = 0; k < 9; k++) line([[x + 30 + k * 13, s.top - 34], [x + 30 + k * 13, s.top - 5]], '#92a196', 1.6); poly([[x + 14, s.top - 34], [x + 146, s.top - 34], [x + 132, s.top - 46], [x + 28, s.top - 46]], '#b98a72'); }
            // The arcade: a shaded walkway under the first floor, tiled columns, a shop lit from inside.
            rect(x, 322, w, WALK - 322, '#86736a');
            const lit = s.inside === 'shut' ? '#7d6e67' : '#dcb98b';
            rect(x + 26, 330, w - 48, WALK - 330, lit, 2);
            c.save(); c.beginPath(); c.rect(x + 26, 330, w - 48, WALK - 330); c.clip(); inside(s.inside, x); c.restore();
            if (s.shutter) {
                const h = (WALK - 330) * s.shutter; rect(x + 26, 330, w - 48, h, '#b4bab6');
                for (let y = 336; y < 330 + h; y += 6) line([[x + 27, y], [x + w - 23, y]], '#9da5a1', 1.4);
                rect(x + 26, 326 + h, w - 48, 5, '#848d8a', 2);
                if (s.shutter === 1) { rect(x + 84, 366, 42, 30, '#f3ead2', 1); text('吉屋出租', x + 105, 385, 9, '#b2563f', 'center'); }
            }
            rect(x, 322, w, 9, '#6f5f58');
            for (const side of [0, w - 20]) { rect(x + side, 322, 20, WALK - 322, shade(s.wall, .95)); for (let y = 330; y < WALK; y += 11) line([[x + side + 1, y], [x + side + 19, y]], dark, 1); line([[x + side + 10, 322], [x + side + 10, WALK]], dark, 1); }
            // The shop sign, and one hanging over the pavement.
            if (s.sign) {
                rect(x + 6, 296, w - 12, 28, s.ink, 3); rect(x + 9, 299, w - 18, 22, shade(s.ink, 1.1), 2); text(s.sign, x + w / 2, 317, 18, '#fbf3df', 'center');
                rect(x + w - 25, 184, 19, 17 * s.sign.length + 8, s.ink, 3); [...s.sign].forEach((ch, k) => text(ch, x + w - 15.5, 201 + k * 17, 14, '#fbf3df', 'center'));
            } else { rect(x, 298, w, 24, dark); rect(x + 86, 303, 38, 14, '#5c8792', 2); text((i * 12 + 8) + '號', x + 105, 314, 10, '#f4f1e4', 'center'); }
        }
        function paintNear() {
            const c = kit.ctx;
            SHOPS.forEach(shop);
            // Pavement, kerb with the red no-parking line, and what people leave outside.
            rect(0, WALK - 2, STRIP, 16, '#c0ab9a'); for (let x = 0; x < STRIP; x += 30) line([[x, WALK - 1], [x - 5, WALK + 13]], '#ab9787', 1);
            rect(0, WALK + 13, STRIP, 6, '#d6c9b8'); rect(0, WALK + 16, STRIP, 3, '#c4584a');
            [[62, '#7f9fb0'], [120, '#c0705c'], [344, '#8fa58c', 1], [596, '#d2b15f'], [648, '#8a8fa8'], [820, '#b77a8a', 1], [950, '#7f9fb0'], [1212, '#c0705c'], [1262, '#8fa58c'], [1448, '#d2b15f', 1], [1636, '#8a8fa8']].forEach(a => scooter(...a));
            [176, 288, 700, 1006, 1392].forEach(chair);
            for (const [x, h] of [[430, 24], [446, 32], [560, 26], [904, 28], [1150, 34], [1168, 24], [1520, 30]]) pot(x, h);
            // A cat asleep on a scooter seat.
            oval(604, 409, 11, 5.5, '#d99a57'); circle(613, 405, 5, '#d99a57'); poly([[609, 402], [610, 396], [613, 401]], '#d99a57'); poly([[613, 401], [617, 396], [617, 403]], '#d99a57'); line([[594, 409], [588, 413], [591, 418]], '#c98a49', 3); line([[611, 405], [614, 406]], '#6d5138', 1.2);
            // Convex mirror on its orange post, and a utility pole with a transformer.
            line([[1300, WALK + 4], [1300, 352]], '#dd8437', 5); circle(1300, 340, 19, '#dd8437'); circle(1300, 340, 15, '#cfe0e2'); oval(1296, 345, 9, 5, '#a9bfc3'); line([[1288, 334], [1296, 330]], '#ffffff', 2);
            for (const x of [214, 1052]) {
                rect(x - 5, 70, 10, WALK - 66, '#a39a90', 2); rect(x - 24, 92, 48, 5, '#8b837a', 1); rect(x + 7, 112, 18, 28, '#9aa19f', 4);
                rect(x - 5, 392, 10, 7, '#e5c04b'); rect(x - 5, 406, 10, 7, '#e5c04b'); rect(x - 5, 399, 10, 7, '#4a4a48');
            }
            c.save(); c.globalAlpha = .55;
            for (const dy of [0, 9]) for (const [a, b] of [[214 - STRIP + 838, 214], [214, 1052], [1052, 1052 + 842]]) { c.strokeStyle = '#6d6a6c'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(a, 93 + dy); c.quadraticCurveTo((a + b) / 2, 132 + dy, b, 93 + dy); c.stroke(); }
            c.restore();
        }
        // One lap of scenery that runs on into the next for a moment, so its end never meets an empty pixel.
        const JOIN = 3, joined = (lap, paint) => () => { paint(); kit.ctx.translate(lap, 0); paint(); };
        // Repeats a cached strip across the view at a scroll offset.
        function scroll(sprite, lap, offset, cameraX, width) {
            const c = kit.ctx, scale = sprite.canvas.width / sprite.width;
            let from = ((offset + cameraX) % lap + lap) % lap, x = cameraX;
            while (x < cameraX + width - .01) {
                const run = Math.min(lap - from + JOIN, cameraX + width - x);
                c.drawImage(sprite.canvas, from * scale, 0, run * scale, sprite.canvas.height, x, sprite.top, run, sprite.height);
                x += lap - from; from = 0;
            }
        }
        // What a mighty lob flies past on its way up: clouds, sky lanterns someone let go, and pigeons minding their business.
        function drawHigh(time, travelled, cameraX, cameraY, width) {
            const c = kit.ctx, bottom = cameraY + 480;
            const across = (at, pace, lap = 1100) => ((at - travelled * pace) % lap + lap) % lap - 120 + cameraX;
            for (const [at, y, w] of [[60, -90, 150], [420, -190, 190], [820, -130, 130], [230, -330, 170], [640, -420, 210], [980, -300, 150], [120, -560, 200], [560, -660, 170], [900, -600, 190]]) {
                if (y < cameraY - 40 || y > bottom) continue;
                const x = across(at, .1); rect(x, y, w, 15, '#f4ead999', 8); rect(x + w * .2, y - 13, w * .5, 18, '#f4ead999', 9); rect(x + w * .1, y + 11, w * .65, 8, '#ecd9c580', 5);
            }
            for (const [at, y, size] of [[330, -250, 1], [700, -500, .8], [40, -430, .7], [860, -720, .9]]) {
                const ly = y - 9 * Math.sin(time * .8 + at); if (ly < cameraY - 40 || ly > bottom) continue;
                c.save(); c.translate(across(at, .16) + 5 * Math.sin(time * .6 + at), ly); c.scale(size, size); circle(0, 2, 34, '#ffc56a2e');
                c.fillStyle = '#f0894d'; c.beginPath(); c.moveTo(-13, -18); c.quadraticCurveTo(0, -27, 13, -18); c.lineTo(17, 8); c.lineTo(10, 19); c.lineTo(-10, 19); c.lineTo(-17, 8); c.closePath(); c.fill();
                poly([[-5, -21], [5, -21], [6, 19], [-6, 19]], '#fbb768'); oval(0, 19, 9, 2.6, '#ffe9a8'); text('發', 0, 5, 12, '#a8432c', 'center'); c.restore();
            }
            for (let i = 0; i < 5; i++) {
                const y = -285 - i % 2 * 12 - i * 7, x = across(520 + i * 25, .22), flap = Math.sin(time * 9 + i * 1.3) * 7; if (y < cameraY - 30 || y > bottom) continue;
                line([[x - 11, y - flap], [x, y], [x + 11, y - flap]], '#6f7681', 3.4); oval(x + 1, y + 1, 6, 3, '#6f7681');
            }
        }
        function neighbour(who, gasp) {
            const key = who.role + who.bag + (gasp ? '!' : '');
            const paint = (x = 0, up = 0) => {
                const c = kit.ctx, hand = gasp ? [19, -84] : [16, -47];
                c.save(); c.translate(x, W.floor - up); c.scale(.8, .8); c.translate(0, -W.floor);
                kit.person({ x: 0, role: who.role, gasp }, 0);
                kit.trash(who.bag, hand[0], W.floor + hand[1] + R.ITEMS[who.bag].radius * .95, gasp ? .15 : 0); c.restore();
            };
            if (!root.document) return { paint };
            if (!sprites.has(key)) sprites.set(key, kit.layer(-44, W.floor - 122, 92, 128, () => paint()));
            return sprites.get(key);
        }
        // time drives the scroll; everything on the street is fixed to it.
        function drawStreet(scene, time, cameraX, cameraY, width, height) {
            // Whole pixels only, so the tiles and shutters stay sharp instead of shimmering as they slide past.
            const c = kit.ctx, px = kit.scale, travelled = scene.qa ? 0 : Math.round(TRUCK.run * time * px) / px, lap = Math.round(STRIP * px) / px;
            if (cameraY < 0) rect(cameraX, cameraY, width, -cameraY + 1, '#b9c6d2');
            if (root.document) {
                const seam = Math.ceil(WALLS * px) / px, top = Math.round(60 * px) / px;
                if (!sky || sky.width < width) sky = kit.layer(0, 0, width, seam, () => paintSky(width), true);
                if (!far) far = kit.layer(0, 160, FAR + JOIN, seam - 160, joined(FAR, paintFar));
                if (!roofs) roofs = kit.layer(0, top, STRIP + JOIN, seam - top, joined(lap, paintNear));
                if (!houses) houses = kit.layer(0, seam, STRIP + JOIN, WALK + 19 - seam, () => { rect(0, seam, STRIP + JOIN + 1, W.height, '#b5aca4'); joined(lap, paintNear)(); }, true);
                kit.blit(sky, cameraX, 0);
                scroll(far, FAR, travelled * .13, cameraX, width); scroll(roofs, lap, travelled, cameraX, width); scroll(houses, lap, travelled, cameraX, width);
            } else {
                // Without offscreen layers the same strips are drawn in place, lap after lap.
                const strip = (paint, lap, offset, top, high) => {
                    const from = ((offset + cameraX) % lap + lap) % lap; c.save(); c.beginPath(); c.rect(cameraX, top, width, high); c.clip(); c.translate(cameraX - from, 0);
                    for (let x = 0; x < from + width; x += lap) { paint(); c.translate(lap, 0); } c.restore();
                };
                strip(() => paintSky(width), width + 1, -cameraX, 0, W.height); strip(paintFar, FAR, travelled * .13, 160, 270); strip(paintNear, lap, travelled, 60, WALK - 41);
            }
            if (cameraY < -30) drawHigh(time, travelled, cameraX, cameraY, width);
            // The road: asphalt, passing lane marks and patches that make the running speed readable.
            rect(cameraX, WALK + 19, width, height - WALK, '#8f8a88'); rect(cameraX, WALK + 19, width, 3, '#7d7876');
            const mark = 150, first = -(((travelled + cameraX) % mark + mark) % mark);
            for (let x = first; x < width + mark; x += mark) { rect(cameraX + x, 513, 74, 7, '#ece4d2c0', 2); line([[cameraX + x + 96, 486], [cameraX + x + 118, 486]], '#7f7a78', 2); oval(cameraX + x + 40, 497, 15, 2.4, '#857f7d'); }
            // Neighbours with their own bags. When the truck is knocked down the road, they all gasp together.
            const blast = !scene.qa && scene.truck.blast, age = blast ? R.blastAge(scene.truck, time) : -1, gasp = age > BLAST.lift + .06 && age < BLAST.stop + .5 || !scene.qa && (scene.truck.bursts || []).some(b => time > b.at + .08 && time < b.at + 1.1);
            for (const who of NEIGHBOURS) {
                const x = ((who.x - travelled - cameraX + 90) % lap + lap) % lap - 90 + cameraX;
                if (x > cameraX + width + 60) continue;
                const hop = gasp && age < 2 ? Math.max(0, Math.sin((age - BLAST.lift) * 9)) * Math.max(0, 1 - (age - BLAST.lift) * 1.6) * 7 : 0;
                const sprite = neighbour(who, gasp);
                if (sprite.paint) sprite.paint(x, 21 + hop); else kit.blit(sprite, x + sprite.left, sprite.top - 21 - hop);
            }
            // Shop flags tell the wind.
            const wind = scene.wind, push = R.clamp(wind / 5, -1, 1);
            for (const flag of FLAGS) {
                const x = ((flag.x - travelled - cameraX + 60) % lap + lap) % lap - 60 + cameraX;
                if (x > cameraX + width + 40) continue;
                line([[x, WALK + 6], [x, 346]], '#e9e3d5', 3);
                const wave = k => push * (7 + k * 5) + Math.sin(time * (4 + Math.abs(push) * 5) + k * 1.4) * (1.5 + Math.abs(push) * 2);
                poly([[x, 348], [x + 21 + wave(0) * .3, 349], [x + 21 + wave(1), 372], [x + 20 + wave(2), 408], [x + wave(1.5) * .6, 408], [x, 372]], flag.color);
                text(flag.text, x + 10 + wave(1) * .6, 384, 15, '#fdf4e0', 'center');
            }
        }

        // ---- the truck --------------------------------------------------------------------------------------
        // Everything the springs, tyres and lights show, as a pure function of the shared state and time.
        function pose(scene, time, effects, still) {
            const at = R.truckAt(scene, time), before = R.truckAt(scene, time - .28);
            const p = { x: at.x, lift: 0, turn: 0, bob: 0, pitch: 0, droop: 0, sway: 0, brake: !at.air && (at.accel < 0 || at.speed === 0) && at.speed < 340 && !scene.qa,
                spin: (at.x + (scene.qa ? 0 : TRUCK.run * time)) / WHEEL, moving: at.speed, air: at.air, swallow: null, grade: 0, knocked: null };
            // Pulling away lifts the nose, braking dips it.
            if (!at.air && !still) p.pitch -= R.clamp((at.speed - before.speed) / .28, -400, 400) * .00011;
            if (!still && !scene.qa) p.bob += Math.sin(time * 47) * .35;
            for (const effect of effects) {
                const age = time - effect.t;
                if (age < 0) continue;
                if (effect.kind === 'jolt' && age < 1 && !still) {
                    const k = effect.amp * Math.exp(-age * 5.2); p.bob += Math.sin(age * 31) * 6 * k; p.pitch += Math.sin(age * 25) * .05 * k * (effect.from === 'cab' ? 1 : -1); p.sway += Math.sin(age * 37) * 6 * k;
                } else if (effect.kind === 'swallow') {
                    if (age < 1.5) { p.swallow = age; p.grade = effect.grade; }
                    if (effect.grade < 3 && age < 1.4) {
                        // The tail takes the weight: a nod for 10, down to the bump stops and back for 15.
                        const heavy = effect.grade === 2, k = still ? Math.max(0, 1 - age * 2) : Math.exp(-age * (heavy ? 2.9 : 5)) * Math.cos(age * (heavy ? 14 : 12));
                        const on = smooth(age / .07); p.bob += (heavy ? 13 : 4.5) * k * on; p.pitch -= (heavy ? .075 : .022) * k * on;
                    }
                }
            }
            const blast = !scene.qa && scene.truck && scene.truck.blast, age = blast ? R.blastAge(scene.truck, time) : Infinity;
            if (blast && age >= 0 && age < blast.back) {
                p.back = blast.back;
                // Hit from behind: the box lurches into the cab, the whole truck shoots off low with its nose up, comes
                // down, hops once and slides to a stop on its nose.
                p.knocked = age;
                if (age < BLAST.lift) p.sway = still ? 0 : 15 * smooth(age / BLAST.lift);
                else if (at.air) {
                    const u = at.air; p.lift = (still ? 20 : LEAP) * 4 * u * (1 - u);
                    if (!still) { p.turn = -.2 * Math.sin(Math.PI * Math.min(1, u * 1.25)) + .07 * smooth((u - .6) / .4); p.sway = 15 * Math.exp(-u * 5); p.droop = 7 * smooth(u * 6) * smooth((1 - u) * 6); p.spin = time * 34; }
                } else if (!still) {
                    const a = age - BLAST.down, k = Math.exp(-a * 3.4);
                    if (a < .19) p.lift = 13 * 4 * (a / .19) * (1 - a / .19);
                    p.turn = .07 * Math.exp(-a * 9); p.bob += 13 * k * Math.cos(a * 15); p.pitch = .055 * smooth(a / .1) * (1 - smooth((age - BLAST.stop) / .16)) - .045 * Math.exp(-Math.max(0, age - BLAST.stop - .1) * 5) * Math.sin(Math.max(0, age - BLAST.stop - .1) * 15);
                }
            }
            return p;
        }
        // Local truck coordinates: (0, 0) is the road under the hopper's centre, x forward, y down.
        const HALF = R.SCENES.truck.bins[0].width / 2, LIP = -(R.SCENES.truck.bins[0].y + R.SCENES.truck.bins[0].height);
        const [BODY, CAB] = TRUCK.shell, REAR = BODY.x - BODY.width / 2, FRONT = BODY.x + BODY.width / 2, ROOF = -(BODY.y + BODY.height), CABL = CAB.x - CAB.width / 2, CABR = CAB.x + CAB.width / 2, CABT = -(CAB.y + CAB.height);
        function part(name, left, top, width, height, paint) {
            if (!root.document) { paint(); return; }
            if (!parts[name]) parts[name] = kit.layer(left, top, width, height, paint);
            kit.blit(parts[name]);
        }
        function placed(p, paint) {
            // The whole truck: carried by the jump, turned about its middle.
            const c = kit.ctx, middle = 118;
            c.save(); c.translate(p.x + p.sway * .35, W.floor + 3 - p.lift);
            if (p.turn) { c.translate(middle, -70); c.rotate(p.turn); c.translate(-middle, 70); }
            paint(c); c.restore();
        }
        function sprung(p, paint) {
            // The box rides on springs: it sinks and pitches about the rear axle while the wheels stay put.
            const c = kit.ctx; c.save(); c.translate(AXLES[0] + p.sway, -40 + p.bob); c.rotate(p.pitch); c.translate(-AXLES[0], 40); paint(c); c.restore();
        }
        function hollow() {
            // The opening, behind anything falling in: all of the dark is the way in (TRUCK.mouth), nothing else is.
            poly([[-HALF - 1, LIP], [REAR, ROOF], [REAR + 4, ROOF], [REAR + 4, LIP + 12], [-HALF - 1, LIP + 12]], DEEP);
            poly([[-HALF + 5, LIP + 2], [REAR + 2, ROOF + 11], [REAR + 2, LIP + 12], [-HALF + 5, LIP + 12]], '#3b3733');
            poly([[-HALF + 30, LIP + 2], [REAR + 2, ROOF + 38], [REAR + 2, LIP + 12], [-HALF + 26, LIP + 12]], '#2b2926');
            line([[-HALF, LIP - 1], [REAR, ROOF + 1]], PALE, 4);
        }
        function blade(age) {
            // The packing blade: parked up against the back wall, it sweeps over the load and presses it into the body.
            const down = age == null ? 0 : age < .5 ? smooth((age - .12) / .34) : 1 - smooth((age - .85) / .5);
            const angle = -Math.PI / 2 - Math.PI * down, x = REAR - 9, y = LIP - 10, length = 62, ex = x + Math.cos(angle) * length, ey = y + Math.sin(angle) * length;
            line([[x, y], [ex, ey]], '#6f7a7d', 11); line([[x, y], [ex, ey]], '#a6b1b2', 5); circle(x, y, 6, '#596366'); circle(ex, ey, 4, '#d6dcda');
        }
        function drawBack(scene, time, effects, still) {
            const p = pose(scene, time, effects, still), c = kit.ctx, high = p.lift / LEAP;
            if (!scene.qa && scene.truck.blast) {
                // Where it came down and slid: two black streaks that leave with the road.
                const { at } = scene.truck.blast, age = time - at, run = TRUCK.run;
                if (age > BLAST.down && age < BLAST.stop + 5) {
                    const from = R.truckAt(scene, at + BLAST.down).x - run * (age - BLAST.down), to = age < BLAST.stop ? p.x : scene.truck.blast.far - run * (age - BLAST.stop);
                    for (const axle of AXLES) line([[from + axle, W.floor + 7], [to + axle, W.floor + 7]], 'rgba(48,44,46,.42)', 5);
                }
            }
            oval(p.x + 118, W.floor + 6, 172 * (1 - .22 * high), 9 * (1 - .3 * high), 'rgba(38,34,40,' + (.34 - .14 * high).toFixed(3) + ')');
            if (!still && p.moving > 60 && !p.air) for (let i = 0; i < 3; i++) {
                // Exhaust, thicker while pulling away.
                const k = (time * 1.7 + i / 3) % 1; circle(p.x + 58 - k * 46, W.floor - 24 - k * 16, 3 + k * 8, 'rgba(120,112,112,' + (.2 * (1 - k)).toFixed(3) + ')');
            }
            placed(p, () => sprung(p, () => { part('hollow', -HALF - 6, ROOF - 4, HALF + REAR + 16, 160, hollow); blade(p.swallow); }));
            return p;
        }
        function wheel(x, y, spin) {
            const c = kit.ctx; circle(x, y, WHEEL, '#2f3032'); circle(x, y, WHEEL - 3, '#3d3e41'); circle(x, y, 12.5, '#c9cdc8'); circle(x, y, 9.5, '#a5aca9');
            c.save(); c.translate(x, y); c.rotate(spin % (Math.PI * 2)); for (let i = 0; i < 5; i++) { c.rotate(Math.PI * 2 / 5); circle(0, -7, 2, '#5e6566'); } line([[0, 0], [0, -11]], '#e9ece6', 1.6); c.restore(); circle(x, y, 3.6, '#dfe3dc');
        }
        function chassis() {
            rect(-26, -47, 314, 10, DARK, 3); rect(124, -40, 92, 18, '#54585b', 3); rect(130, -36, 80, 4, '#6d7275', 2); rect(166, -40, 3, 18, '#464a4d');
            rect(-46, -38, 26, 6, DARK, 2); for (let i = 0; i < 4; i++) rect(-50 + i * 9, -44, 9, 8, i % 2 ? '#f4efe2' : '#cf4a3b');   // under-run bar
        }
        function cab() {
            const c = kit.ctx, L = CABL, r = CABR;
            c.fillStyle = YELLOW; c.beginPath(); c.moveTo(L, -42); c.lineTo(L, CABT + 7); c.quadraticCurveTo(L, CABT, L + 8, CABT); c.lineTo(r - 19, CABT); c.quadraticCurveTo(r - 13, CABT, r - 11, CABT + 6);
            c.lineTo(r - 1, -100); c.lineTo(r, -92); c.lineTo(r, -42); c.closePath(); c.fill();
            rect(L, -60, CAB.width, 18, DEEP, [0, 0, 4, 4]); rect(L, CABT, CAB.width - 18, 5, PALE, 3);
            poly([[L + 10, CABT + 14], [r - 18, CABT + 14], [r - 9, -100], [L + 10, -100]], '#33474e'); poly([[L + 12, CABT + 16], [r - 19, CABT + 16], [r - 12, -102], [L + 12, -102]], '#a9ccd0');
            // The driver has seen everything: a cap, a flat mouth, hands at ten and two.
            const hx = L + 31, hy = -117; rect(hx - 13, hy + 9, 25, 10, '#4f8a72', [6, 6, 0, 0]); circle(hx, hy, 9.5, '#deb38c'); circle(hx + 9, hy + 1, 2.2, '#deb38c'); c.fillStyle = '#3f7565'; c.beginPath(); c.arc(hx, hy - 2, 10, Math.PI, Math.PI * 2); c.closePath(); c.fill(); rect(hx + 4, hy - 4, 11, 3, '#356455', 1);
            circle(hx + 5, hy + 1, 1.2, '#3d3a36'); line([[hx + 4, hy + 5.5], [hx + 8, hy + 5.5]], '#96654d', 1.3); line([[hx + 6, hy + 15], [hx + 20, hy + 11]], '#deb38c', 4); line([[hx + 21, hy + 4], [hx + 18, hy + 15]], '#3a3c3f', 2.6);
            poly([[L + 14, CABT + 16], [L + 22, CABT + 16], [L + 15, -102], [L + 12, -102]], '#ffffff55');
            line([[L + 10, -96], [L + 10, -48], [r - 22, -48], [r - 22, -96]], DEEP, 1.8); rect(L + 15, -88, 11, 3, '#6b6d66', 1);
            rect(r - 9, -82, 9, 14, '#fdf3cf', 3); rect(r - 9, -66, 9, 6, '#f09a3a', 2); rect(r - 6, -52, 14, 12, '#55595c', 3); line([[r - 8, CABT + 22], [r + 5, CABT + 26]], '#55595c', 2.5); rect(r + 2, CABT + 24, 6, 15, '#55595c', 2);
            // Wheel arch, loudspeaker and beacon base.
            c.fillStyle = '#2a2b2d'; c.beginPath(); c.arc(AXLES[1], -22, WHEEL + 5, Math.PI, Math.PI * 2); c.closePath(); c.fill();
            poly([[L + 34, CABT - 3], [L + 34, CABT - 12], [L + 47, CABT - 17], [L + 47, CABT + 1]], '#d9dcd5'); rect(L + 28, CABT - 11, 8, 8, '#a9b0ac', 2); rect(L + 10, CABT - 5, 14, 5, '#5b5f61', 1);
        }
        function box() {
            const c = kit.ctx;
            // The body: ribs, a rounded roof, a stencilled name.
            rect(REAR, ROOF, BODY.width, 154, YELLOW, [6, 10, 4, 0]); rect(REAR, ROOF, BODY.width, 7, PALE, [6, 10, 0, 0]); rect(REAR, -64, BODY.width, 18, DEEP);
            for (const dx of [6, 40, 108, 142]) { rect(REAR + dx, ROOF + 10, 5, 122, DEEP, 2); rect(REAR + dx, ROOF + 10, 1.6, 122, PALE, 1); }
            rect(REAR + 48, ROOF + 22, 57, 74, '#f8d469', 4); text('垃圾車', REAR + 76.5, ROOF + 44, 17, '#3f7565', 'center');
            c.save(); c.translate(REAR + 76.5, ROOF + 71); c.strokeStyle = '#3f7565'; c.lineWidth = 3.4; c.lineCap = 'round';
            for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 - 1.3, b = a + 1.45; c.beginPath(); c.arc(0, 0, 13, a, b); c.stroke(); poly([[Math.cos(b) * 13 - Math.sin(b) * 6, Math.sin(b) * 13 + Math.cos(b) * 6], [Math.cos(b) * 18, Math.sin(b) * 18], [Math.cos(b) * 8, Math.sin(b) * 8]], '#3f7565'); }
            c.restore();
            c.fillStyle = '#2a2b2d'; c.beginPath(); c.arc(AXLES[0], -22, WHEEL + 6, Math.PI, Math.PI * 2); c.closePath(); c.fill();
            // The tub under the opening is closed sheet metal, with the slogan every one of these trucks carries.
            poly([[-HALF - 1, LIP], [REAR + 2, LIP], [REAR + 2, -46], [-HALF + 12, -46], [-HALF - 1, LIP + 22]], YELLOW);
            poly([[-HALF + 7, -52], [REAR + 2, -52], [REAR + 2, -46], [-HALF + 12, -46]], DEEP); text('垃圾不落地', 6, LIP + 24, 14, '#3f7565', 'center');
            line([[REAR + 1, ROOF + 6], [REAR + 1, -50]], DEEP, 4);
        }
        function lip() {
            // The sill of the opening, taped from end to end: no part of it is worth more than another.
            const c = kit.ctx, y = LIP - 2;
            rect(-HALF - 3, y - 2, HALF * 2 + 5, 11, '#4a3a22', 4);
            c.save(); c.beginPath(); c.roundRect(-HALF - 1, y, HALF * 2 + 1, 7, 3); c.clip(); rect(-HALF - 1, y, HALF * 2 + 1, 7, '#fbf3df');
            for (let x = -HALF - 8; x < HALF + 8; x += 13) poly([[x, y + 7], [x + 6, y], [x + 12, y], [x + 6, y + 7]], '#d8493a');
            c.restore();
        }
        function drawFront(scene, time, effects, still, power, angle) {
            const p = pose(scene, time, effects, still);
            placed(p, c => {
                const y = -WHEEL + p.droop;
                part('chassis', -56, -52, 350, 34, chassis);
                sprung(p, () => {
                    part('box', -HALF - 12, ROOF - 4, HALF + FRONT + 18, 168, box); part('lip', -HALF - 6, LIP - 8, HALF * 2 + 12, 20, lip);
                    // Brake lights are the tell: on while it slows and waits, out the moment it leaves.
                    for (const [lx, ly, h] of [[-HALF - 2, LIP + 9, 16], [REAR - 1, ROOF + 2, 13]]) {
                        if (p.brake) { circle(lx + 2, ly + h / 2, 25, '#ff4a3526'); circle(lx + 2, ly + h / 2, 15, '#ff5a4045'); }
                        rect(lx - 3, ly, 10, h, '#4a2a26', 3); rect(lx - 1, ly + 2, 6, h - 4, p.brake ? '#ff5340' : '#8f3a31', 2); if (p.brake) rect(lx + .5, ly + 4, 2.4, h - 8, '#ffd9c9', 1);
                    }
                });
                // The cab sits on the chassis: when the box slams down, the two part ways for a moment.
                c.save(); c.translate(p.sway * .4, p.bob * .28); part('cab', CABL - 4, CABT - 20, CAB.width + 18, 150, cab);
                const flash = (time * 1.6) % 1 < .5, bx = CABL + 17, by = CABT - 10; if (flash) circle(bx, by, 15, '#ffb02e40'); rect(bx - 6, by - 6, 12, 11, flash ? '#ffb02e' : '#c9802a', [6, 6, 1, 1]); c.restore();
                for (const x of AXLES) wheel(x, y, p.spin);
                if (p.knocked != null && p.moving > 260 && !still) {
                    // Speed lines trailing off the back: it went that way, fast.
                    c.save(); c.globalAlpha = Math.min(.85, (p.moving - 260) / 500);
                    for (const [y, l, gap] of [[-188, 80, 34], [-150, 150, 6], [-112, 105, 20], [-74, 170, 4], [-36, 120, 16]]) line([[-HALF - 14 - gap, y], [-HALF - 14 - gap - l * Math.min(1.4, p.moving / 700), y]], '#fff6de', 4.5);
                    c.restore();
                }
            });
            if (p.knocked > BLAST.down) {
                // Stunned: it stands there smoking out of the back, stars going round over the cab.
                const on = smooth((p.knocked - BLAST.down) / .25) * (1 - smooth((p.knocked - p.back + .5) / .5)), spin = still ? 0 : time * 5;
                for (let i = 0; i < 7; i++) {
                    const k = still ? i / 7 : (p.knocked * .62 + i / 7) % 1;
                    circle(p.x + 34 - k * 58 + Math.sin(i * 2.4 + k * 4) * 9, W.floor + LIP - 26 - k * 125, 8 + k * 19, 'rgba(74,70,76,' + (.62 * Math.sqrt(1 - k) * on).toFixed(3) + ')');
                }
                for (let i = 0; i < 3; i++) {
                    const a = spin + i * 2.1, x = p.x + CABL + 32 + Math.cos(a) * 34, y = W.floor + CABT - 24 + Math.sin(a) * 8, star = [];
                    for (let n = 0; n < 10; n++) { const r = (n % 2 ? 3.2 : 7.5) * on, b = n * Math.PI / 5 - Math.PI / 2; star.push([x + Math.cos(b) * r, y + Math.sin(b) * r]); }
                    poly(star, '#ffd24a');
                }
            }
            // Its jingle: a couple of notes from the loudspeaker while it waits.
            if (!still && !scene.qa && p.brake && p.knocked == null) for (let i = 0; i < 2; i++) { const k = (time * .55 + i / 2) % 1, c = kit.ctx; c.save(); c.globalAlpha = Math.sin(k * Math.PI) * .75; text(i ? '♪' : '♫', p.x + CABL + 58 + k * 24, W.floor + CABT - 14 - k * 34, 17, '#6d5a72', 'center'); c.restore(); }
            // What this throw pays if it goes in: climbs with the charge, gold while a knock-out is on. With something tall
            // in the way there is no promise to make.
            if (power != null && !p.air && !R.blocked(scene, time)) {
                const level = R.promise(scene, time, angle, power) - 1, beat = level && !still ? 1 + .07 * Math.sin(time * 16) : 1;
                price(R.prize(scene, time, angle, power), p.x + 14, W.floor + LIP - 24 + p.bob, [23, 29, 36][level] * beat, level);
            }
        }
        function price(points, x, y, size, level) {
            const c = kit.ctx; c.save(); c.font = '800 ' + size.toFixed(1) + 'px system-ui, sans-serif'; c.textAlign = 'center'; c.lineJoin = 'round';
            c.lineWidth = 5; c.strokeStyle = level === 2 ? '#7a2f12' : '#fff8e6'; c.strokeText(points, x, y); c.fillStyle = ['#4b585b', '#c4701c', '#ffcf3a'][level]; c.fillText(points, x, y); c.restore();
        }

        // ---- the oncoming pickups ----------------------------------------------------------------------------
        // Local coordinates: (0, 0) is the road under its middle, it drives to the left. rules.js (ROAD) says where it is,
        // what it carries and when the load goes up; the pieces in the air follow from that moment alone.
        const BLUE = '#3f79b3', NAVY = '#2d5b8c', LIGHT = '#6fa3d3', part01 = (i, k) => (i * k) % 100 / 100;
        function carton(x, y, w, h, shade) {
            rect(x, y, w, h, shade ? '#b78a54' : '#cda06a', 2); rect(x, y, w, 4, '#dfb884', 2); rect(x + w / 2 - 3, y, 6, h, '#e9d5a9'); rect(x + 5, y + h - 11, 11, 6, '#a47a48', 1);
        }
        function melon(x, y, r) {
            circle(x, y, r, '#4c8d4d'); const c = kit.ctx; c.strokeStyle = '#2b5f35'; c.lineWidth = r * .2;
            for (const k of [-.55, 0, .55]) { c.beginPath(); c.ellipse(x, y, Math.abs(k) * r + .1, r * .93, 0, k < 0 ? Math.PI / 2 : -Math.PI / 2, k < 0 ? Math.PI * 1.5 : Math.PI / 2); c.stroke(); }
            circle(x - r * .35, y - r * .4, r * .2, '#8cc07c');
        }
        function rocket(x, y, h) { line([[x, y], [x, y - h]], '#d9c9a4', 2.4); rect(x - 4, y - h - 15, 8, 19, '#e8b93c', 2); poly([[x - 6, y - h - 14], [x, y - h - 25], [x + 6, y - h - 14]], '#d0392b'); }
        const CARGO = {
            boxes() {
                const rows = [[-54, 4], [-88, 4], [-121, 3], [-153, 3], [-186, 2]];
                rows.forEach(([y, n], row) => { const w = 128 / 4, left = 30 - n * w / 2 + (row % 2 ? 4 : -3); for (let i = 0; i < n; i++) carton(left + i * w, y - (row ? 0 : 1), w - 2, 33, (i + row) % 2); });
                line([[-28, -50], [22, -184], [92, -50]], '#5e7f56', 2.6); line([[6, -50], [44, -184]], '#5e7f56', 2.6);
            },
            melons() {
                for (const [y, n] of [[-64, 5], [-84, 4], [-102, 3]]) for (let i = 0; i < n; i++) melon(30 + (i - (n - 1) / 2) * 25, y, 14);
                rect(-34, -66, 128, 16, '#e9dfc6', 2); text('西瓜 大特價', 30, -54, 12.5, '#b13d2e', 'center');
            },
            fireworks() {
                for (let i = 0; i < 6; i++) rocket(-18 + i * 19, -112, 22 + i % 3 * 6);
                rect(-32, -114, 124, 64, '#c5402f', 4); rect(-32, -114, 124, 8, '#e0604a', 4); rect(-32, -84, 124, 4, '#e8b93c'); text('煙火', 30, -90, 21, '#ffd865', 'center'); text('小心火燭', 30, -62, 13, '#ffe7b0', 'center');
            },
        };
        const LEFTOVER = {
            boxes() { const c = kit.ctx; carton(38, -78, 30, 28, 0); c.save(); c.translate(4, -52); c.rotate(-.35); carton(-14, -26, 30, 26, 1); c.restore(); },
            melons() { oval(30, -51, 52, 5, '#d94f3c'); for (const [x, r] of [[2, 11], [34, 13], [66, 10]]) { const c = kit.ctx; c.fillStyle = '#4c8d4d'; c.beginPath(); c.arc(x, -58, r, 0, Math.PI); c.fill(); c.fillStyle = '#e4604a'; c.beginPath(); c.ellipse(x, -58, r - 1.5, 3, 0, 0, Math.PI * 2); c.fill(); } },
            fireworks() { poly([[-32, -50], [-30, -78], [-12, -66], [6, -84], [30, -62], [52, -80], [74, -64], [92, -76], [92, -50]], '#4a3b38'); poly([[-26, -50], [-22, -64], [2, -58], [30, -56], [60, -62], [86, -58], [88, -50]], '#8a3a2c'); },
        };
        function pickupBody(shocked) {
            const c = kit.ctx;
            rect(-90, -34, 184, 12, DARK, 3); rect(-34, -52, 130, 22, BLUE, 2); rect(-34, -52, 130, 4, LIGHT, 2); rect(-34, -35, 130, 5, NAVY); for (const x of [-4, 28, 60]) rect(x, -47, 2.4, 11, NAVY);
            // The cab: a flat little face with a big windscreen, and someone who has just seen everything.
            c.fillStyle = BLUE; c.beginPath(); c.moveTo(-96, -26); c.lineTo(-97, -62); c.lineTo(-84, -106); c.quadraticCurveTo(-82, -112, -75, -112); c.lineTo(-44, -112); c.quadraticCurveTo(-38, -112, -38, -106); c.lineTo(-38, -26); c.closePath(); c.fill();
            rect(-80, -112, 40, 4, LIGHT, 2); rect(-97, -38, 59, 12, NAVY, 3); poly([[-91, -66], [-80, -103], [-73, -103], [-73, -66]], '#b7d6da'); poly([[-69, -103], [-45, -103], [-45, -66], [-69, -66]], '#a9ccd0');
            const hx = -61, hy = -80; rect(hx - 12, hy + 8, 24, 8, '#c4803f', [6, 6, 0, 0]); circle(hx, hy, 9, '#deb38c'); c.fillStyle = '#e9e3d2'; c.beginPath(); c.arc(hx, hy - 2, 9.6, Math.PI, Math.PI * 2); c.closePath(); c.fill(); rect(hx - 14, hy - 4, 9, 2.6, '#cfc7b2', 1);
            if (shocked) { circle(hx - 5, hy + 1, 2.4, '#fff'); circle(hx + 1, hy + 1, 2.4, '#fff'); circle(hx - 5.4, hy + 1, 1, '#3d3a36'); circle(hx + .6, hy + 1, 1, '#3d3a36'); oval(hx - 2.5, hy + 6, 2, 2.8, '#8c4638'); }
            else { circle(hx - 5, hy + 1, 1.2, '#3d3a36'); line([[hx - 7, hy + 5], [hx - 3, hy + 5.6]], '#96654d', 1.3); }
            line([[-71, -103], [-71, -34]], NAVY, 1.8); rect(-56, -58, 9, 3, '#dfe5e2', 1); rect(-99, -58, 8, 12, '#fdf3cf', 3); rect(-99, -44, 7, 6, '#f09a3a', 2); line([[-90, -84], [-99, -86]], '#55595c', 2.4); rect(-102, -92, 5, 13, '#55595c', 2);
        }
        function drawTraffic(scene, time, still, aiming) {
            R.eachPickup(scene, time, p => {
                const c = kit.ctx, age = p.burst ? time - p.burst.at : null, hard = p.burst && p.burst.by === 'truck', long = hard ? .5 : .34, u = age == null ? 1 : age / long;
                const lift = u < 1 && !still ? (hard ? 30 : 13) * 4 * u * (1 - u) : 0, tilt = age == null || still ? 0 : (hard ? .16 : .07) * Math.exp(-age * 4) * Math.cos(age * 14), bob = still ? 0 : Math.sin(time * 41 + p.pass) * .7;
                oval(p.x, W.floor - 6, 100, 7, 'rgba(38,34,40,.28)');
                c.save(); c.translate(p.x, W.floor - 9 - lift + bob); if (tilt) c.rotate(tilt);
                if (age == null) part('cargo-' + p.load, -44, -190, 150, 146, CARGO[p.load]); else part('left-' + p.load, -44, -100, 150, 56, LEFTOVER[p.load]);
                part(age == null ? 'pickup' : 'pickup!', -106, -116, 206, 96, () => pickupBody(age != null));
                for (const x of [-64, 60]) { circle(x, -15, 16, '#2f3032'); circle(x, -15, 8, '#c9cdc8'); const a = -(p.x + TRUCK.run * time) / 16; line([[x, -15], [x + Math.cos(a) * 7, -15 + Math.sin(a) * 7]], '#6f7678', 2); }
                c.restore();
                if (aiming && age == null) price(p.points, p.x + 30, W.floor - p.height * .55, 25, p.points > 10 ? 1 : 0);
            });
        }
        // A piece thrown up from the load: up, down, one bounce, then away with the road.
        function thrown(x, y, vx, vy, age, floor) {
            const g = 900, down = (vy + Math.sqrt(vy * vy + 2 * g * Math.max(0, y - floor))) / g;
            if (age < down) return { x: x + vx * age, y: y + vy * age - g * age * age / 2, turn: age, landed: 0 };
            const since = age - down, hop = (g * down - vy) * .32, air = hop * 2 / g;
            return { x: x + vx * down + vx * .3 * Math.min(since, air) - TRUCK.run * since, y: floor + (since < air ? hop * since - g * since * since / 2 : 0), turn: down + Math.min(since, air), landed: since };
        }
        const SPARKS = ['#ffcf33', '#ff5a3c', '#4fc3ff', '#ff6cc0', '#7be04f', '#c08bff'];
        function drawSpills(scene, time, still, cameraX, cameraY, width) {
            if (scene.qa || !scene.truck.bursts) return;
            const c = kit.ctx;
            for (const burst of scene.truck.bursts) {
                const age = time - burst.at; if (age < 0 || age > 3.4) continue;
                let from = null; R.eachPickup(scene, burst.at, p => { if (p.pass === burst.pass) from = { x: p.x, load: p.load, height: p.height }; }); if (!from) continue;
                const hard = burst.by === 'truck', x0 = from.x + 30, count = still ? 6 : { boxes: 18, melons: 14, fireworks: 7 }[from.load];
                // The evening darkens a little for the fireworks, so they glow.
                if (from.load === 'fireworks') rect(cameraX, cameraY, width, W.height, 'rgba(28,22,58,' + (.42 * smooth(age / .3) * (1 - smooth((age - 1.7) / .7))).toFixed(3) + ')');
                c.save(); c.globalAlpha = Math.min(1, (3.4 - age) / .4);
                for (let i = 0; i < count; i++) {
                    const a = part01(i, 37), b = part01(i, 53), d = part01(i, 71);
                    const vx = hard ? 170 + a * 520 : -90 + a * 400, vy = (hard ? 330 : 280) + b * 330, p = thrown(x0 + (d - .5) * 110, 60 + b * (from.height - 70), vx, vy, age, from.load === 'melons' ? 8 : 12);
                    if (from.load === 'melons') {
                        if (!p.landed) { melon(p.x, W.floor - p.y, 12 + d * 3); continue; }
                        // It lands and it is a mess: a red splash and two halves rocking in it.
                        const wide = Math.min(1, p.landed / .1); oval(p.x + 6, W.floor + 1, 25 * wide, 4.5, '#df5642'); for (let n = 0; n < 4 && p.landed < .4; n++) circle(p.x + (n - 1.5) * 15 * (.4 + p.landed * 3), W.floor - 5 - Math.max(0, 90 * p.landed - 300 * p.landed * p.landed) - n % 2 * 5, 3.2, '#e4604a');
                        for (const side of [-1, 1]) { c.save(); c.translate(p.x + 6 + side * 12 * wide, W.floor - 5); c.rotate(side * .5); c.fillStyle = '#4c8d4d'; c.beginPath(); c.arc(0, 0, 11, 0, Math.PI); c.fill(); c.fillStyle = '#e6eecb'; c.beginPath(); c.ellipse(0, 0, 11, 3.6, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#e4604a'; c.beginPath(); c.ellipse(0, 0, 9, 2.7, 0, 0, Math.PI * 2); c.fill(); c.restore(); }
                        continue;
                    }
                    const size = from.load === 'boxes' ? 24 + d * 13 : 17;
                    c.save(); c.translate(p.x, W.floor - p.y); c.rotate((a - .4) * 11 * p.turn); if (from.load === 'boxes') carton(-size / 2, -size / 2, size, size * .86, i % 2); else { rect(-9, -7, 18, 14, i % 2 ? '#c5402f' : '#4a3b38', 2); } c.restore();
                }
                if (from.load === 'fireworks') for (let i = 0; i < (still ? 3 : 10); i++) {
                    // One after another they go up over the roofs and open.
                    const a = part01(i, 37), b = part01(i, 61), at = age - .05 - i * .12, up = .34, tx = x0 + (a - .5) * 470 - (hard ? 110 : -60), ty = 255 + b * 165; if (at < 0) continue;
                    if (at < up) { const k = at / up, x = x0 + (tx - x0) * k, y = 120 + (ty - 120) * (1 - (1 - k) ** 2); line([[x - (tx - x0) * .09, W.floor - y + 34], [x, W.floor - y]], '#ffe9a8', 3); circle(x, W.floor - y, 4, '#fff6d8'); continue; }
                    const k = (at - up) / .95; if (k > 1) continue;
                    const reach = (76 + b * 52) * (1 - (1 - k) ** 3), color = SPARKS[i % SPARKS.length];
                    c.save(); c.globalAlpha = (1 - k * k) * Math.min(1, (3.4 - age) / .4); if (k < .3) circle(tx, W.floor - ty, 40 * (1 - k * 3), '#fffbe6dd');
                    for (let n = 0; n < 18; n++) { const w = n * Math.PI / 9 + i, r = reach * (n % 2 ? .66 : 1), sx = tx + Math.cos(w) * r, sy = W.floor - ty + Math.sin(w) * r + 46 * k * k; line([[tx + Math.cos(w) * r * .72, W.floor - ty + Math.sin(w) * r * .72 + 40 * k * k], [sx, sy]], n % 2 ? '#fff1b8' : color, 5 * (1 - k) + 1.4); if (!(n % 2)) circle(sx, sy, 3.4 * (1 - k) + 1, color); }
                    c.restore();
                }
                c.restore();
            }
        }
        // Coming, but still off the edge of the picture: a tag there says what with.
        function drawSign(scene, time, cameraX, width) {
            let next = null; R.eachPickup(scene, time, p => { if (!p.burst && p.x + ROAD.front > cameraX + width - 24 && (!next || p.x < next.x)) next = { x: p.x, load: p.load }; });
            if (!next) return;
            const c = kit.ctx, x = cameraX + width - 40, y = 222, near = R.clamp(1 - (next.x - cameraX - width) / 640, 0, 1);
            c.save(); c.globalAlpha = .55 + .45 * near; c.translate(x, y); c.scale(.85 + .2 * near, .85 + .2 * near); poly([[-34, 0], [-20, -10], [-20, 10]], '#33474e'); circle(0, 0, 25, '#33474e'); circle(0, 0, 21.5, '#fbf3df');
            if (next.load === 'boxes') carton(-13, -12, 26, 23, 0); else if (next.load === 'melons') melon(0, 0, 14); else { c.translate(0, 13); rocket(-6, 0, 9); rocket(6, 0, 4); }
            c.restore();
        }
        // The packed-in load, squashed as the blade comes over (between drawBack and drawFront).
        function drawSwallowed(scrap, time) {
            const c = kit.ctx, age = time - scrap.caughtAt, press = smooth((age - .16) / .26);
            c.save(); c.translate(scrap.x + press * 26, W.floor - scrap.y + press * 6); c.scale(1 - press * .5, 1 - press * .35); kit.trash(scrap.item, 0, 0, scrap.rotation); c.restore();
        }
        function mini(scene, time, scale, y) {
            R.eachPickup(scene, time, p => {
                const x = p.x * scale, h = p.burst ? 0 : p.height * .075; rect(x + ROAD.front * scale, y - 8, (ROAD.bed - ROAD.front) * scale, 7, BLUE, 1); rect(x + ROAD.bed * scale, y - 5, (ROAD.back - ROAD.bed) * scale, 4, NAVY, 1);
                if (h) rect(x + ROAD.bed * scale, y - 4 - h, (ROAD.back - ROAD.bed) * scale, h, { boxes: '#c79a62', melons: '#4c8d4d', fireworks: '#d0392b' }[p.load], 1);
            });
            // On the overview: a little truck, its hopper marked, hopping when the big one does.
            const at = R.truckAt(scene, time), x = at.x * scale, up = at.air ? 9 * at.air * (1 - at.air) * 4 : 0, base = y - up;
            rect(x + REAR * scale, base - 15, BODY.width * scale, 13, YELLOW, 2); rect(x + CABL * scale, base - 11, CAB.width * scale, 9, DEEP, 2); for (const a of AXLES) circle(x + a * scale, base - 1, 2.6, DARK);
            rect(x - HALF * scale, base - 7, HALF * 2 * scale, 5, YELLOW, 1); poly([[x - HALF * scale, base - 7], [x + REAR * scale, base - 15], [x + REAR * scale, base - 7]], '#3b3733'); line([[x - HALF * scale, base - 8], [x + REAR * scale, base - 16]], '#e8512f', 2.5);
        }
        return { reset, drawStreet, drawTraffic, drawBack, drawFront, drawSwallowed, drawSpills, drawSign, mini, pose };
    }
    root.TrashTossStreet = { create };
})(window);
