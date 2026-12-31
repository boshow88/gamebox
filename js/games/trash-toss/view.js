/* Canvas artwork uses the same world coordinates and obstacle geometry as the rules. */
(function (root) {
    'use strict';
    const R = root.TrashTossRules, W = R.WORLD;
    function interpolate(model) {
        const previous = model.previous, dt = previous && model.time - previous.time;
        if (!(dt > 0 && dt <= .05) || !(model.alpha >= 0 && model.alpha < 1)) return model;
        const alpha = model.alpha;
        function body(current) {
            const old = current && previous.bodies.get(current);
            if (!old) return current;
            return Object.assign({}, current, {
                x: old.x + (current.x - old.x) * alpha,
                y: old.y + (current.y - old.y) * alpha,
                rotation: old.rotation + (current.rotation - old.rotation) * alpha,
            });
        }
        const ball = body(model.ball);
        return Object.assign({}, model, { time: previous.time + dt * alpha, ball, debris: model.debris.map(body),
            trail: ball && ball !== model.ball && model.trail.length ? model.trail.slice(0, -1).concat({ x: ball.x, y: ball.y }) : model.trail });
    }
    function create(canvas) {
        // The stage is fully painted; an opaque canvas avoids an alpha compositing layer.
        let ctx = canvas.getContext('2d', { alpha: false });
        let backdrop = null, backdropScene = '', pixelScale = 1;
        let binLayers = new WeakMap(), personLayers = new Map(), restingLayers = new WeakMap(), ruler = null;
        let street = null;   // the moving street and garbage truck (street.js), for the truck map only
        let portrait = false, qa = false, cameraX = 0, cameraY = 0, manual = false, lastTime = null, wasFlying = false;
        // The opening sweep: glide right to show every bin, pause, then snap back to the thrower.
        let intro = null;
        const clock = () => (globalThis.performance ? performance.now() : Date.now()) / 1000;
        function sweepPlan(span) { return { out: R.clamp(span / 260, .9, 1.8), hold: .45, back: .5 }; }
        function sweep(scene) {
            const layout = R.SCENES[scene.scene];
            const span = R.fieldWidth(scene) - (space ? frameWidth(R.fieldWidth(scene)) : portrait ? layout.phoneWidth : layout.viewWidth);
            if (qa || span <= 0) { intro = null; return 0; }
            const plan = sweepPlan(span);
            intro = Object.assign({ start: clock() }, plan);
            manual = false;
            return plan.out + plan.hold + plan.back;
        }
        function skipSweep() { intro = null; lastTime = null; }
        function sweeping() { return !!intro; }
        let worldWidth = W.width, layout = R.SCENES.office, overviewGrab = null;
        const overviewHeight = 68, viewport = R.SCENES.construction;
        const playfield = canvas.parentElement.closest?.('.tt-playfield');
        const reduceMotion = root.matchMedia?.('(prefers-reduced-motion: reduce)');
        function cameraEnabled() { return !qa && worldWidth > frameWidth(); }
        // The room the page gives the picture, in CSS pixels. The picture takes the room's shape: a wide window sees
        // more of the field at once. It never shows less than an upright phone does, nor past the painted field.
        let space = null, shownScale = 1;
        const PIXELS = 1920 * 1216;   // backing pixels at most; a larger window is enlarged rather than redrawn finer
        function setSpace(width, height) { space = width > 0 && height > 0 ? { width, height } : null; fit(); }
        function frameWidth(world = worldWidth) {
            if (qa) return world;
            if (space) return R.clamp((W.height + overviewHeight) * space.width / space.height, viewport.phoneWidth, Math.max(world, W.width));
            return portrait ? viewport.phoneWidth : viewport.viewWidth;
        }
        function frameHeight() { return qa ? Math.max(W.height, W.height * worldWidth / W.width) : W.height; }
        function fit() {
            const dpr = Math.min(root.devicePixelRatio || 1, 2);
            const roomy = space && !qa;
            portrait = !roomy && !qa && root.innerWidth <= 620 && root.innerHeight > root.innerWidth;
            canvas.parentElement.classList.toggle('is-portrait', portrait);
            canvas.parentElement.classList.toggle('is-camera', cameraEnabled());
            canvas.parentElement.classList.toggle('has-overview', !qa);
            const total = frameHeight() + (!qa ? overviewHeight : 0);
            const shown = roomy ? Math.floor(Math.min(space.width - 2, space.height * frameWidth() / total)) : 0;
            if (canvas.parentElement.style) canvas.parentElement.style.width = roomy ? shown + 2 + 'px' : '';
            const maxWidth = !qa && !portrait && !roomy ? frameWidth() + 'px' : '';
            canvas.parentElement.style.maxWidth = maxWidth;
            if (playfield) playfield.style.maxWidth = maxWidth;
            canvas.parentElement.style.setProperty('--tt-map-height', ((shown || canvas.parentElement.clientWidth - 2) * overviewHeight / frameWidth()) + 'px');
            // A dragged camera keeps its place, but a wider view (rotating the phone) must not show past the field's end.
            if (!cameraEnabled()) { manual = false; cameraX = 0; cameraY = 0; }
            else cameraX = R.clamp(cameraX, 0, worldWidth - frameWidth());
            // Match backing pixels to the displayed size, rather than the whole logical map.
            const displayWidth = shown || Math.min(frameWidth(), Math.max(1, canvas.parentElement.clientWidth - 2));
            shownScale = displayWidth / frameWidth();
            pixelScale = dpr * shownScale;
            if (roomy) pixelScale = Math.min(pixelScale, Math.sqrt(PIXELS / (frameWidth() * total)));
            canvas.width = Math.round(frameWidth() * pixelScale);
            canvas.height = Math.round(total * pixelScale);
            ctx.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
            backdrop = null; backdropScene = '';
            binLayers = new WeakMap(); personLayers = new Map(); restingLayers = new WeakMap(); ruler = null;
            if (street) street.reset();
            lastTime = null;
        }
        function follow() {
            manual = false; cameraX = 0; cameraY = 0; lastTime = null; wasFlying = false; overviewGrab = null;
        }
        function beginPan(clientX, clientY) {
            overviewGrab = null;
            if (!cameraEnabled()) return false;
            const bounds = canvas.getBoundingClientRect();
            if ((clientY - bounds.top) / bounds.height * (W.height + overviewHeight) < W.height) return false;
            const x = (clientX - bounds.left) / bounds.width * worldWidth;
            overviewGrab = x >= cameraX && x <= cameraX + frameWidth() ? x - cameraX : frameWidth() / 2;
            manual = true; cameraY = 0;
            cameraX = R.clamp(x - overviewGrab, 0, worldWidth - frameWidth());
            return true;
        }
        function inOverview(clientY) {
            const bounds = canvas.getBoundingClientRect();
            return !qa && (clientY - bounds.top) / bounds.height * (W.height + overviewHeight) >= W.height;
        }
        // The camera has been moved away from the thrower, by hand or by the last flight.
        function away() { return cameraX > 2; }
        // The angle from the thrower's hand to a point of the screen; null where that says nothing.
        function aimAt(scene, clientX, clientY) {
            if (away() || inOverview(clientY)) return null;
            const bounds = canvas.getBoundingClientRect();
            const x = cameraX + (clientX - bounds.left) / bounds.width * frameWidth() - W.launchX;
            const y = W.floor - (scene.launchY || layout.launchY) - (cameraY + (clientY - bounds.top) / bounds.height * (W.height + overviewHeight));
            return x <= 4 && y <= 4 ? null : R.clamp(Math.atan2(y, Math.max(x, .01)) * 180 / Math.PI, 0, 90);
        }
        function panBy(pixels, clientY, clientX) {
            if (!cameraEnabled()) return;
            const bounds = canvas.getBoundingClientRect();
            const inOverview = (clientY - bounds.top) / bounds.height * (W.height + overviewHeight) >= W.height;
            manual = true; cameraY = 0;
            const target = inOverview ? Number.isFinite(clientX) ? (clientX - bounds.left) / bounds.width * worldWidth - (overviewGrab == null ? frameWidth() / 2 : overviewGrab) : cameraX + pixels * worldWidth / bounds.width : cameraX - pixels * frameWidth() / bounds.width;
            cameraX = R.clamp(target, 0, worldWidth - frameWidth());
        }
        function track(model) {
            const width = frameWidth();
            const truck = layout.truck && !qa;
            let anchor = model.ball || (!model.aiming ? model.resultPosition : null);
            // On the truck map the camera drops ahead of a falling lob, so the truck is in view well before the trash
            // arrives; then it stays with the truck, with room ahead of it for what it may run into, or with a burst load.
            if (truck && anchor) anchor = model.ball ? { x: anchor.x, y: anchor.vy < 0 ? Math.max(0, anchor.y + anchor.vy * .55) : anchor.y } : model.result && model.result.kind === 'load' ? { x: anchor.x, y: 0 } : { x: R.truckAt(model.scene, model.time).x + (model.scene.truck.blast ? 130 : 0), y: 0 };
            if (model.ball && !wasFlying) manual = false;
            const target = anchor ? R.clamp(anchor.x - width * .42, 0, worldWidth - width) : 0;
            const targetY = qa ? W.height - frameHeight() : manual ? 0 : anchor ? Math.min(0, W.floor - anchor.y - 140) : 0;
            const dt = lastTime == null ? 0 : R.clamp(model.time - lastTime, 0, .1);
            if (intro && (model.ball || manual || !cameraEnabled())) intro = null;
            if (intro) {
                const span = worldWidth - width, t = clock() - intro.start;
                const smooth = u => u * u * (3 - 2 * u);
                if (t < intro.out) cameraX = span * smooth(t / intro.out);
                else if (t < intro.out + intro.hold) cameraX = span;
                else if (t < intro.out + intro.hold + intro.back) cameraX = span * (1 - smooth((t - intro.out - intro.hold) / intro.back));
                else { intro = null; cameraX = 0; }
                cameraY = 0; lastTime = model.time; wasFlying = false;
                return width;
            }
            if (!manual) {
                if (!cameraEnabled() || lastTime == null || model.time < lastTime || model.ball && !wasFlying) cameraX = target;
                else cameraX += (target - cameraX) * (1 - Math.exp(-dt * 12));
            }
            if (lastTime == null || !cameraEnabled()) cameraY = targetY;
            else cameraY += (targetY - cameraY) * (1 - Math.exp(-dt * 12));
            lastTime = model.time; wasFlying = !!model.ball;
            return width;
        }
        function rect(x, y, width, height, color, radius) {
            ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x, y, width, height, radius || 0); ctx.fill();
        }
        function line(points, color, width) {
            ctx.strokeStyle = color; ctx.lineWidth = width || 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
        }
        function circle(x, y, radius, color) {
            ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
        }
        function text(value, x, y, size, color, align) {
            ctx.font = '600 ' + size + 'px system-ui, sans-serif'; ctx.fillStyle = color;
            ctx.textAlign = align || 'left'; ctx.fillText(value, x, y);
        }
        function visible(x, radius) { return x + radius >= cameraX && x - radius <= cameraX + frameWidth(); }
        // `solid` is for pictures that fill their whole rectangle: copying them needs no blending.
        function layer(left, top, width, height, paint, solid = false) {
            const canvas = root.document.createElement('canvas'), right = left + width, bottom = top + height;
            // Start on a whole pixel: drawn back in place, the picture is copied rather than resampled.
            left = Math.floor(left * pixelScale) / pixelScale; top = Math.floor(top * pixelScale) / pixelScale;
            canvas.width = Math.ceil((right - left) * pixelScale - 1e-6); canvas.height = Math.ceil((bottom - top) * pixelScale - 1e-6);
            const main = ctx;
            ctx = canvas.getContext('2d', { alpha: !solid }); ctx.setTransform(pixelScale, 0, 0, pixelScale, -left * pixelScale, -top * pixelScale);
            try { paint(); } finally { ctx = main; }
            return { canvas, left, top, width: canvas.width / pixelScale, height: canvas.height / pixelScale };
        }
        function blit(sprite, x = sprite.left, y = sprite.top) {
            ctx.drawImage(sprite.canvas, x, y, sprite.width, sprite.height);
        }
        function plant(x, y) {
            line([[x, y], [x - 4, y - 64]], '#63816c', 5);
            for (let i = 0; i < 4; i++) {
                ctx.fillStyle = i % 2 ? '#6c947b' : '#87a88a'; ctx.beginPath();
                ctx.ellipse(x + (i % 2 ? -11 : 9), y - 18 - i * 12, 9, 18, i % 2 ? -.7 : .7, 0, Math.PI * 2); ctx.fill();
            }
            rect(x - 18, y - 2, 36, 34, '#c7896f', 4);
        }
        function background(scene) {
            const arena = scene.scene === 'arena', park = scene.scene === 'park', living = scene.scene === 'living', construction = scene.scene === 'construction', field = Math.max(R.fieldWidth(scene), frameWidth());
            const sky = ctx.createLinearGradient(0, 0, 0, W.floor);
            sky.addColorStop(0, park || construction ? '#d7e9e5' : '#efe6d9'); sky.addColorStop(1, park || construction ? '#f3eedb' : '#e8dcca');
            ctx.fillStyle = sky; ctx.fillRect(0, 0, field, W.height);
            if (arena) {
                rect(0, 92, field, 374, '#a7aaa1');
                for (let y = 105; y < 458; y += 28) for (let x = (y % 56 ? -35 : 0); x < field; x += 72) {
                    // Low-contrast bricks and faded wall art keep the twelve painted bins the loudest thing on screen.
                    rect(x + 2, y, 68, 24, ['#a5a79e', '#acada2', '#a0a49d'][(Math.abs(x) + y) % 3], 1);
                }
                rect(0, 86, field, 8, '#798e88');
                line([[240, 278], [315, 214], [393, 275], [466, 203]], '#c07d8740', 14);
                line([[260, 299], [324, 255], [401, 308], [480, 237]], '#73a6a540', 8);
                text('THROW / REPEAT', 280, 153, 23, '#efe2c47a', 'center');
                line([[45, 60], [field - 45, 65]], '#6d7a75', 2);
                for (let x = 75; x < field - 10; x += 96) circle(x, 63 + Math.sin(x) * 3, 5, '#efd5a0');
                rect(180, 374, 97, 55, '#6b8381', 3);
                for (let x = 190; x < 270; x += 12) line([[x, 382], [x, 420]], '#91a29a', 3);
                line([[185, 440], [255, 440]], '#ba8d70', 6); circle(196, 449, 5, '#657976'); circle(246, 449, 5, '#657976');
            } else if (construction) {
                rect(0, 296, field, 170, '#ddcfb4');
                for (let x = 220; x < field; x += 360) {
                    rect(x, 90, 170, 276, '#a9b4ad', 3);
                    for (let y = 110; y < 350; y += 62) for (let col = 0; col < 3; col++) rect(x + 12 + col * 51, y, 36, 44, '#d7e2d9', 2);
                    for (const dx of [-15, 185]) line([[x + dx, 66], [x + dx, 400]], '#899687', 5);
                    for (let y = 80; y < 390; y += 65) { line([[x - 15, y], [x + 185, y]], '#a8aa88', 4); line([[x - 15, y], [x + 185, y + 65]], '#a8aa8870', 2); }
                }
                const craneX = field * .72;
                line([[craneX, 375], [craneX, 23], [craneX - 230, 23], [craneX + 290, 23]], '#bd9c56', 13);
                line([[craneX, 26], [craneX + 190, 26], [craneX, 86], [craneX, 26], [craneX - 200, 26]], '#d9b771', 5);
                line([[craneX + 260, 25], [craneX + 260, 224], [craneX + 250, 236]], '#7d8576', 3);
                for (let x = 360; x < field; x += 460) {
                    rect(x, 412, 94, 16, '#b88967', 2); rect(x + 8, 396, 78, 16, '#c79a72', 2);
                    line([[x - 35, 455], [x - 23, 422], [x - 10, 455]], '#d69958', 9);
                    rect(x - 43, 454, 41, 7, '#747b6e', 2);
                }
            } else if (living) {
                rect(0, 316, field, 150, '#e4d3bd'); rect(0, 312, field, 5, '#c9b398');
                for (let x = 28; x < field; x += 132) rect(x, 336, 104, 104, '#d9c4a833', 5);
                rect(0, 452, field, 14, '#bcaa90'); line([[0, 452], [field, 452]], '#f2e4cf', 3);
                // Window and seating occupy the front third, leaving the thrower clear.
                rect(91, 76, 148, 172, '#c7b9a1', 5); rect(99, 84, 132, 154, '#c2dcd4', 2);
                circle(199, 116, 18, '#f4e6bc');
                rect(161, 84, 6, 154, '#f5ecdb'); rect(99, 158, 132, 5, '#f5ecdb');
                line([[78, 66], [252, 66]], '#a99b83', 5);
                rect(80, 69, 23, 192, '#c99584', 7); rect(228, 69, 23, 192, '#c99584', 7);
                rect(86, 183, 15, 8, '#e5bea1', 3); rect(230, 183, 15, 8, '#e5bea1', 3);
                rect(171, 326, 152, 88, '#90a88f', 17); rect(156, 365, 183, 57, '#7e9b80', 12);
                rect(175, 342, 54, 43, '#b7c6a1', 9); rect(263, 343, 54, 42, '#cda587', 9);
                line([[178, 398], [318, 398]], '#a5b69a', 2);
                rect(170, 420, 11, 28, '#957b5c', 3); rect(314, 420, 11, 28, '#957b5c', 3);
                // A quiet gallery wall keeps the middle throwing lane readable.
                for (const [x, y, color] of [[358, 124, '#a6b59a'], [435, 145, '#c8a48b']]) {
                    rect(x, y, 59, 75, '#bc9e7d', 3); rect(x + 6, y + 6, 47, 63, '#f1e6d1', 1);
                    circle(x + 29, y + 25, 12, color);
                    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x + 9, y + 61); ctx.lineTo(x + 27, y + 37); ctx.lineTo(x + 49, y + 61); ctx.closePath(); ctx.fill();
                }
                circle(550, 112, 27, '#cbb99d'); circle(550, 112, 23, '#f7eddc');
                line([[550, 96], [550, 112], [562, 118]], '#857f6c', 2);
                rect(463, 385, 66, 9, '#b89a76', 4); rect(472, 394, 5, 48, '#a88b68'); rect(516, 394, 5, 48, '#a88b68');
                rect(481, 374, 30, 6, '#a3b39b', 2); rect(485, 369, 26, 5, '#c4a18a', 1);
                // TV console, reading lamp and bookcase balance the full desktop viewport.
                rect(620, 329, 144, 15, '#b89a76', 3); rect(627, 344, 130, 83, '#c4aa86', 5);
                rect(635, 353, 52, 61, '#b79b77', 3); rect(695, 353, 54, 61, '#d4bea0', 3);
                circle(676, 384, 2, '#8d816b'); circle(705, 384, 2, '#8d816b');
                rect(634, 426, 8, 20, '#9e896d'); rect(742, 426, 8, 20, '#9e896d');
                rect(638, 239, 109, 79, '#5c7270', 6); rect(645, 246, 95, 65, '#b6cbc0', 2);
                line([[659, 294], [684, 267], [706, 290], [726, 277]], '#a2bbad', 3);
                rect(685, 318, 15, 10, '#758a7d', 2); rect(673, 325, 39, 4, '#758a7d', 2);
                line([[799, 287], [799, 443]], '#a28f72', 4); rect(779, 441, 40, 6, '#a28f72', 4);
                ctx.fillStyle = '#e0ca9e'; ctx.beginPath(); ctx.moveTo(786, 244); ctx.lineTo(812, 244); ctx.lineTo(825, 288); ctx.lineTo(773, 288); ctx.closePath(); ctx.fill();
                rect(838, 233, 96, 213, '#b59a79', 5);
                for (let row = 0; row < 4; row++) {
                    const y = 244 + row * 48;
                    rect(846, y, 80, 39, '#ddc7a8', 2);
                    for (let i = 0; i < 5; i++) {
                        const height = 22 + (i + row) % 3 * 5;
                        rect(852 + i * 14, y + 36 - height, 10, height, ['#90a88f', '#c99584', '#a4abb2', '#d5b779'][(i + row) % 4], 1);
                    }
                }
                plant(885, 210);
            } else if (park) {
                circle(775, 87, 39, '#f7dd9d');
                for (const [x, y] of [[130, 100], [450, 61], [660, 130]]) {
                    rect(x, y, 118, 18, '#ffffff80', 20); circle(x + 37, y, 24, '#ffffff80'); circle(x + 75, y + 2, 19, '#ffffff80');
                }
                ctx.fillStyle = '#b6ccad'; ctx.beginPath(); ctx.moveTo(0, 320);
                ctx.bezierCurveTo(260, 180, 390, 360, 580, 275); ctx.bezierCurveTo(760, 190, 870, 250, field, 230); ctx.lineTo(field, 466); ctx.lineTo(0, 466); ctx.fill();
                for (const x of [170, 525, 915]) {
                    rect(x - 7, 250, 14, 151, '#9b9e79', 4);
                    circle(x, 241, 58, '#9ab89a'); circle(x - 31, 267, 34, '#a5c2a1'); circle(x + 35, 267, 35, '#a5c2a1');
                }
                rect(0, 403, field, 63, '#d5dbb9');
                for (let x = 0; x < field; x += 48) { rect(x, 376, 5, 69, '#b1b99a'); rect(x, 389, 48, 4, '#b1b99a'); }
                rect(235, 402, 115, 10, '#b79473', 3); rect(240, 378, 105, 17, '#b79473', 3);
                line([[250, 410], [250, 444]], '#8e8c74', 5); line([[332, 410], [332, 444]], '#8e8c74', 5);
            } else {
                rect(415, 21, 138, 32, '#cdd7cb', 6);
                rect(423, 40, 122, 5, '#9cb2a3', 2);
                for (const x of [145, 450]) {
                    rect(x, 69, 222, 191, '#d4c6b3', 5); rect(x + 8, 77, 206, 175, '#bad3cf', 2);
                    const gradient = ctx.createLinearGradient(x, 80, x, 250); gradient.addColorStop(0, '#a9c9ca'); gradient.addColorStop(1, '#e1e8d8');
                    ctx.fillStyle = gradient; ctx.fillRect(x + 8, 77, 206, 175);
                    for (let i = 0; i < 5; i++) rect(x + 15 + i * 42, 191 - (i % 3) * 20, 28, 61 + (i % 3) * 20, '#a2bbb5');
                    rect(x + 107, 77, 7, 175, '#f6f0e6'); rect(x + 8, 157, 206, 6, '#f6f0e6'); rect(x - 6, 256, 234, 10, '#c5b39b', 3);
                }
                circle(802, 126, 35, '#c7bba7'); circle(802, 126, 30, '#f9f3e9');
                line([[802, 108], [802, 126], [819, 135]], '#617a73', 3);
                rect(748, 282, 118, 8, '#baa58b', 3);
                for (let i = 0; i < 7; i++) rect(756 + i * 13, 238 + (i % 3) * 8, 10, 44 - (i % 3) * 8, ['#8ba99b', '#d7a485', '#a4abb2'][i % 3], 1);
                rect(0, 353, field, 113, '#e0d1bc'); rect(0, 350, field, 4, '#cbb99f');
                plant(890, 397); rect(170, 384, 140, 10, '#b39b7e', 3);
                rect(181, 394, 7, 72, '#a38f77'); rect(292, 394, 7, 72, '#a38f77');
                rect(212, 340, 56, 40, '#6d8580', 4); rect(216, 344, 48, 31, '#bad0c5', 2); rect(236, 380, 8, 5, '#6d8580');
            }
            rect(0, W.floor, field, 74, arena ? '#8f9892' : construction ? '#bca88a' : park ? '#c8baa0' : '#c8ad8d');
            line([[0, W.floor], [field, W.floor]], park ? '#a5ac87' : '#b89c7b', 3);
            for (let x = -100; x < field + 100; x += 120) line([[x, 466], [x + 55, 540]], '#ffffff1e', 2);
            line([[0, 508], [field, 508]], '#ffffff20', 2);
        }
        function drawBackground(scene) {
            if (!root.document) { background(scene); return; }
            if (!backdrop || backdropScene !== scene.scene) {
                backdrop = layer(0, 0, Math.max(worldWidth, frameWidth()), W.height, () => background(scene), true); backdropScene = scene.scene;
            }
            blit(backdrop);
        }
        // People: one profile figure facing +x (obstacle() mirrors anyone heading left), dressed from a
        // per-role look. The head is a single circle that hair is clipped to and that at most one hat sits on.
        // Poses put the near hand where the prop is: throw = launch point (96, launchY), hold = under the
        // files, overhead = under the planks, push = the cart handle (see the cart drawing).
        const SKIN = '#deb38c', SKIN_FAR = '#c99d79', EAR = '#d2a37d', PANTS = '#465d61', SHOES = '#354f51';
        const LOOKS = {
            employee: { shirt: ['#6f9d90', '#7393b8'], hair: 'short', hairColor: '#4c655a', detail: 'lanyard' },
            child: { shirt: ['#cc8f88', '#7d9bbb'], hair: 'tuft', hairColor: '#4c655a', detail: 'star', size: .72 },
            grandma: { shirt: ['#a18ba7', '#8c9cbf'], hair: 'bun', hairColor: '#d4d4c8', detail: 'cardigan', glasses: true },
            skater: { shirt: ['#5f9481', '#6a88b3'], hair: 'short', hairColor: '#4c655a', hat: 'cap', hatColor: '#9a7f99', detail: 'backpack' },
            foreman: { shirt: '#d79856', hair: 'short', hairColor: '#4c655a', hat: 'hardhat', hatColor: ['#eee6d2', '#a9c9cf'], detail: 'vest' },
            boss: { shirt: '#647785', hair: 'short', hairColor: '#596365', detail: 'tie', pose: 'hold', holdX: 28, holdY: -93 },
            mother: { shirt: '#c99591', hair: 'ponytail', hairColor: '#655c52' },
            walker: { shirt: '#c49567', hair: 'short', hairColor: '#6a6358', hat: 'bucket', hatColor: '#829585', pose: 'push', handX: 8 },
            worker: { shirt: '#d79856', hair: 'short', hairColor: '#4c655a', hat: 'hardhat', hatColor: '#edcc70', detail: 'vest', pose: 'overhead' },
            'worker-far': { shirt: '#d79856', hair: 'short', hairColor: '#4c655a', hat: 'hardhat', hatColor: '#edcc70', detail: 'vest', pose: 'push', handX: 18 },
            cleaner: { shirt: '#6096a1', hair: 'short', hairColor: '#4c655a', hat: 'cap', hatColor: '#527d89', pose: 'broom' },
            // The truck map: whoever heard the truck too late, and the neighbours who were on time. bare: a vest, so
            // the arms are skin; pants stop at the knee; slippers: blue-and-white flip-flops; run: always running.
            chaser: { shirt: ['#f6f1e4', '#bfd8dc'], hair: 'tuft', hairColor: '#3f3a38', bare: true, shorts: true, pants: ['#5b7d6d', '#7a6a9a'], slippers: true, run: true },
            ama: { shirt: '#b0708c', hair: 'bun', hairColor: '#d4d4c8', detail: 'cardigan', glasses: true, pants: '#6d6478', slippers: true, pose: 'carry' },
            uncle: { shirt: '#f1ecdf', hair: 'short', hairColor: '#8f8f88', bare: true, shorts: true, pants: '#71808c', slippers: true, pose: 'carry' },
            student: { shirt: '#f4f1e6', hair: 'ponytail', hairColor: '#40393a', hatColor: '#c98a4d', detail: 'backpack', pants: '#50658c', pose: 'carry' },
            auntie: { shirt: '#d7a24f', hair: 'curlers', hairColor: '#5f4a42', pants: '#a2607a', slippers: true, pose: 'carry' },
        };
        const shades = new Map();
        function shade(hex, f) {
            const key = hex + f;
            if (!shades.has(key)) {
                const n = parseInt(hex.slice(1, 7), 16), c = s => Math.round((n >> s & 255) * f);
                shades.set(key, 'rgb(' + c(16) + ',' + c(8) + ',' + c(0) + ')');
            }
            return shades.get(key);
        }
        function arm(shoulder, elbow, hand, sleeve, skin) {
            circle(shoulder[0], shoulder[1], 5, sleeve);
            line([shoulder, elbow], sleeve, 9);
            line([elbow, hand], skin, 8); circle(hand[0], hand[1], 4.6, skin);
        }
        // face: undefined (calm), 'easy' (light toss, half smile), 'effort' (normal throw at high power),
        // 'strain' (heavy object: squeezed eye, gritted teeth, flushed cheek) or 'puff' (heavy release: blowing out).
        function head(look, hat, face) {
            // Local coordinates: (0, 0) is the head's centre, radius 15, facing +x.
            const hair = look.hairColor;
            if (look.hair === 'bun') circle(-8, -15, 7.5, hair);
            if (look.hair === 'ponytail') {
                ctx.fillStyle = hair; ctx.beginPath(); ctx.ellipse(-16, 6, 6, 12, .35, 0, Math.PI * 2); ctx.fill();
            }
            circle(0, 0, 15, SKIN); circle(14, 2, 3.4, SKIN);
            ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 16.2, 0, Math.PI * 2); ctx.clip();
            ctx.fillStyle = hair; ctx.beginPath();
            ctx.moveTo(20, -24); ctx.lineTo(20, -7); ctx.quadraticCurveTo(6, -10, 0, -3);
            ctx.quadraticCurveTo(-5, 3, -6, look.hair === 'ponytail' ? 18 : 13); ctx.lineTo(-20, 20); ctx.lineTo(-20, -24); ctx.closePath(); ctx.fill();
            ctx.restore();
            if (look.hair === 'tuft') line([[-5, -14], [-1, -21], [3, -15]], hair, 4);
            if (look.hair === 'curlers') for (const [x, y] of [[8, -14], [0, -17], [-8, -14], [-14, -7]]) { circle(x, y, 5, '#e79aae'); circle(x, y, 2.2, '#b9657f'); }
            circle(-3, 3, 3.4, EAR);
            if (face === 'strain' || face === 'effort') line([[4.5, -3.2], [8.5, -1], [4.5, 1]], '#3d5853', 1.6);
            else if (face === 'gasp') { circle(7, -2, 4, '#fffaf0'); circle(7.6, -3, 1.8, '#3d5853'); }
            else circle(7, -1, 1.8, '#3d5853');
            circle(6, 5, face === 'strain' || face === 'puff' ? 3.4 : 2.6, face === 'strain' || face === 'puff' ? '#e0857399' : '#e7a28a66');
            if (face === 'strain') { rect(7.5, 6.5, 6.5, 4, '#f6f0e1', 1.5); line([[7.5, 8.5], [14, 8.5]], '#b07d64', 1); line([[5, -6.5], [10, -5.5]], '#3d5853', 1.4); }
            else if (face === 'gasp') { ctx.fillStyle = '#7e4f45'; ctx.beginPath(); ctx.ellipse(11, 9, 3, 4, 0, 0, Math.PI * 2); ctx.fill(); }
            else if (face === 'puff') { ctx.fillStyle = '#7e4f45'; ctx.beginPath(); ctx.ellipse(12.5, 8.5, 2.4, 3, 0, 0, Math.PI * 2); ctx.fill(); }
            else if (face === 'effort') line([[8.5, 8.8], [13, 8.2]], '#b07d64', 2);
            else if (face === 'ouch') { line([[4.5, -3.2], [8.5, -1], [4.5, 1]], '#3d5853', 1.6); ctx.fillStyle = '#7e4f45'; ctx.beginPath(); ctx.ellipse(11.5, 8.4, 2.6, 2, 0, 0, Math.PI * 2); ctx.fill(); }
            else if (face === 'angry') { line([[3.5, -6.5], [10, -3.6]], '#3d5853', 2); line([[9, 8.4], [13.5, 7.6]], '#7e4f45', 2.2); circle(6, 5, 3.4, '#e0857399'); }
            else if (face === 'easy') { ctx.strokeStyle = '#b07d64'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(10.5, 5.5, 3.2, .35, 1.6); ctx.stroke(); }
            else line([[9, 8.5], [12.5, 8]], '#b07d64', 1.4);
            if (look.glasses) {
                ctx.strokeStyle = '#7f7772'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(7, -1, 4, 4.5, 0, 0, Math.PI * 2); ctx.stroke();
                line([[-2, -2], [3, -1.5]], '#7f7772', 1.4);
            }
            if (look.hat === 'hardhat') {
                ctx.fillStyle = hat; ctx.beginPath(); ctx.arc(0, -5, 16.5, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
                rect(-3, -21, 6, 15, shade(hat, .9), 3); rect(-17, -8, 40, 4.5, shade(hat, .82), 2);
            } else if (look.hat === 'cap') {
                ctx.fillStyle = hat; ctx.beginPath(); ctx.arc(0, -4, 16, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
                rect(9, -7.5, 15, 4, shade(hat, .8), 2); circle(0, -20, 1.8, shade(hat, .8));
            } else if (look.hat === 'bucket') {
                rect(-12, -25, 24, 17, hat, [9, 9, 0, 0]); rect(-12, -12, 24, 3, shade(hat, .82));
                rect(-19, -10, 40, 4.5, shade(hat, .9), 2);
            }
        }
        const THROW_REACH = 37;
        // Stand the thrower so the raised hand lands on (launchX, launchY) at its own scale.
        function throwerStand(role, launchY) {
            const look = LOOKS[role] || LOOKS.walker;
            return { x: W.launchX - THROW_REACH * (look.size || 1), launchY };
        }
        // How the thrower handles the current object. Every object flies the same (unified flight), so its
        // weight is acted out instead: light trash is flicked one-handed, heavy trash is heaved with both hands,
        // shaking and sweating as the charge builds. Only the body moves; the hand stays on the launch point.
        const THROW_STYLES = {
            // Light: an effortless flick. The body stays completely still (no load, lean, lunge or counter-swing);
            // only the hand cocks back a little with the charge (cock) and snaps forward on release.
            light: { load: 0, crouch: 0, lean: 0, swing: .22, reach: .55, lunge: 0, followLean: 0, still: true, cock: [-3, 6], twoHand: false, grip: [.35, -.5] },
            normal: { load: 1, crouch: 10, lean: .25, swing: .48, reach: 1, lunge: 12, twoHand: false, grip: [.3, -.55] },
            heavy: { load: 1.25, crouch: 16, lean: .3, swing: .7, reach: .85, reachUp: -.4, lunge: 16, push: 2.4, followLean: .05, twoHand: true, grip: [.05, -.8] },
        };
        // Bags are carried by the knot: they hang under the hand and swing, instead of sitting on the palm.
        const KNOTTED = new Set(['trashbag', 'citybag', 'redbag', 'wovenbag', 'clearbag']);
        function throwingPose(model, look) {
            const angle = (model.angle || 45) * Math.PI / 180;
            const windClass = (R.ITEMS[model.scene.item] || {}).wind || 'normal', style = THROW_STYLES[windClass] || THROW_STYLES.normal;
            const strength = R.clamp((model.power || 0) / 100, 0, 1);
            const fired = model.releaseAt != null && model.time >= model.releaseAt;
            const elapsed = fired ? model.time - model.releaseAt : 0;
            const motion = !reduceMotion?.matches;
            const charge = (.18 + strength * .82) * style.load;
            const windingUp = model.charging || model.releaseAt != null && !fired;
            const load = fired ? charge * Math.max(0, 1 - elapsed / .12) : windingUp ? charge : 0;
            const swing = motion ? Math.sin(Math.PI * Math.pow(R.clamp(elapsed / style.swing, 0, 1), .58)) : 0;
            const breath = motion && model.aiming && !model.charging && !style.still ? Math.sin(model.time * 3.3) : 0;
            // Heavy objects make the whole body tremble, harder as the charge grows.
            const tremble = motion && windClass === 'heavy' && windingUp ? strength * strength * 1.8 : 0;
            const shake = tremble * Math.sin(model.time * 53), shakeY = tremble * Math.cos(model.time * 41);
            const crouch = load * style.crouch + swing * style.crouch * .5 + breath + shakeY;
            const shift = -load * 7 + swing * style.lunge + shake;
            const lean = -load * style.lean + swing * (style.followLean ?? .29) + breath * .025;
            const handY = -(model.scene.launchY || R.SCENES[model.scene.scene].launchY) / (look.size || 1);
            const rest = fired ? R.clamp((elapsed - style.swing / 3) / (style.swing * .66), 0, 1) : Number(!model.aiming && !windingUp);
            // The held object rides with the body: the wind-up (crouch, lean back, tremble, breath) moves the
            // hand like the rest of the upper body instead of stretching the arm. hold is that displacement;
            // it fades with load in the first .12 s after release, so the flying object joins its real path.
            const holdCrouch = load * style.crouch + breath + shakeY, holdShift = -load * 7 + shake, holdLean = -load * style.lean + breath * .025;
            const hc = Math.cos(holdLean), hs = Math.sin(holdLean), dy = handY + 42;
            const hold = [holdShift + THROW_REACH * hc - dy * hs - THROW_REACH, -42 + holdCrouch + THROW_REACH * hs + dy * hc - handY];
            if (style.cock) { const k = strength * (windingUp ? 1 : fired ? Math.max(0, 1 - elapsed / .12) : 0); hold[0] += style.cock[0] * k; hold[1] += style.cock[1] * k; }
            // Heavy objects are shoved forward and down (negative reachUp) rather than lifted overhead, keeping the arms below the face. Returning to rest, the hand drops first and only then comes back in, so it passes in front of
            // the body rather than across the face; it also travels with the body's forward lunge.
            const hand = [
                THROW_REACH + Math.cos(angle) * swing * 31 * style.reach + swing * style.lunge * (style.push || .8) - rest * rest * rest * 29 + hold[0],
                handY - Math.sin(angle) * swing * 34 * (style.reachUp || style.reach) + Math.sqrt(rest) * (-31 - handY) + hold[1]
            ];
            const face = windClass === 'heavy' ? windingUp ? 'strain' : fired && elapsed < .7 ? 'puff' : undefined
                : windClass === 'light' ? windingUp || fired && elapsed < .5 ? 'easy' : undefined
                : windingUp && strength > .7 ? 'effort' : undefined;
            const size = look.size || 1;
            // The hand grips the object's lower edge (both hands under it for heavy objects), so the object
            // sits a little up and forward of the hand; like hold, this fades to the launch point after release.
            const radius = (R.ITEMS[model.scene.item] || { radius: 10 }).radius, gripFade = fired ? Math.max(0, 1 - elapsed / .12) : 1;
            const knot = KNOTTED.has(model.scene.item), grip = knot ? [.1, 1.15] : style.grip;
            // Everyone gapes when the garbage truck is knocked down the road, the one who did it included.
            const knocked = model.scene.truck && model.scene.truck.blast ? R.blastAge(model.scene.truck, model.time) : -1, amazed = knocked > .1 && knocked < 1.5;
            return { crouch, shift, lean, hand, counter: style.still ? 0 : load - swing, swing, lookUp: amazed ? -.08 : Math.sin(angle) * -.22 - (style.still ? 0 : swing * .16),
                hold: [hold[0] * size + grip[0] * radius * gripFade, hold[1] * size + grip[1] * radius * gripFade],
                // knot: from the held bag's middle back up to the hand, for its swing.
                knot: knot ? [-grip[0] * radius, -grip[1] * radius] : null, sway: knot && motion ? Math.sin(model.time * RUN.hz * Math.PI * 2) * .13 - load * .45 : 0,
                twoHand: style.twoHand && rest < 1, face: amazed ? 'gasp' : face, time: model.time, motion,
                // Sweat beads from half power on a heavy charge; after release they fly off with the exhale.
                sweat: windClass === 'heavy' ? windingUp ? R.clamp((strength - .45) / .4, 0, 1) : 0 : 0,
                fling: windClass === 'heavy' && fired && elapsed < .7 ? elapsed / .7 : null };
        }
        // Sweat beads and the exhale, in head-local coordinates (head centre at 0, 0, facing +x).
        function effort(pose) {
            if (!pose.motion) return;
            const drop = (x, y, a) => {
                ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#7fb6cf'; ctx.beginPath();
                ctx.moveTo(x, y - 4); ctx.quadraticCurveTo(x + 3, y + 1, x, y + 2.5); ctx.quadraticCurveTo(x - 3, y + 1, x, y - 4); ctx.fill(); ctx.restore();
            };
            if (pose.sweat > 0) for (let i = 0; i < 3; i++) {
                const cycle = (pose.time * .9 + i / 3) % 1;
                if (i / 3 < pose.sweat) drop([-9, 2, -13][i], [-13, -16, -6][i] + cycle * 9, Math.min(1, (1 - cycle) * 2));
            }
            if (pose.fling != null) {
                const k = pose.fling, a = 1 - k;
                for (const [dx, dy] of [[-1, -.6], [-.7, -1], [-1.1, -.1]]) drop(-12 + dx * 30 * k, -10 + dy * 22 * k + 30 * k * k, a);
                ctx.save(); ctx.globalAlpha = a * .8; ctx.fillStyle = '#f3efe2';
                for (const [d, r] of [[0, 3], [6, 4], [13, 5.5]]) { ctx.beginPath(); ctx.arc(17 + d + k * 14, 9 - d * .2, r * (.6 + k), 0, Math.PI * 2); ctx.fill(); }
                ctx.restore();
            }
        }

        // Skeleton: every limb is two bones of fixed length, solved by two-bone IK, so no pose can stretch or
        // shrink an arm or a leg. Poses only say where the hands and feet go; elbows and knees follow anatomy.
        const BONES = Object.freeze({ upperArm: 26, forearm: 25, thigh: 19, shin: 19 }), ELBOW = 1, KNEE = -1, UMBRELLA_HAND = 131, UMBRELLA_BACK = 9;
        // Two-bone IK in canvas coordinates (y down). ELBOW: the joint sits on the side an elbow does (the forearm
        // folds toward the front of the body, so a hanging arm's elbow points back); KNEE: bends forward.
        // Out of reach, the limb points straight at the target.
        function ik(root, target, a, b, side) {
            const dx = target[0] - root[0], dy = target[1] - root[1], d = Math.max(1e-6, Math.hypot(dx, dy));
            const reach = Math.min(d, a + b - 1e-6), along = (reach * reach + a * a - b * b) / (2 * reach);
            const h = Math.sqrt(Math.max(0, a * a - along * along)), ux = dx / d, uy = dy / d;
            const joint = [root[0] + ux * along - side * uy * h, root[1] + uy * along + side * ux * h];
            return [joint, [root[0] + ux * reach, root[1] + uy * reach]];
        }
        // A hit reaction's strength over its age: a sharp recoil in .12 s that settles by 1 s.
        function recoil(age) { return age == null || age < 0 ? 0 : age < .12 ? Math.sin(age / .12 * Math.PI / 2) : Math.max(0, 1 - (age - .12) / .88) ** 2; }
        const JOLT = -7;   // how far a struck person and what they carry are knocked back
        // Running in slippers: short, quick steps. On the ground a foot slides back with the road; then the heel kicks up
        // behind and the foot swings through. u is the foot's place in its own step (0 to 1).
        const RUN = Object.freeze({ hz: 2.7, stance: .4, reach: 15, lean: .11 });
        function runFoot(u) {
            u = (u % 1 + 1) % 1;
            if (u < RUN.stance) return { x: RUN.reach - 2 * RUN.reach * u / RUN.stance, y: -6, tilt: 0 };
            const k = (u - RUN.stance) / (1 - RUN.stance), ease = k * k * (3 - 2 * k), kick = Math.sin(Math.PI * Math.pow(k, .7));
            return { x: -RUN.reach + 2 * RUN.reach * ease - 8 * Math.sin(Math.PI * k) * (1 - k), y: -6 - 15 * kick, tilt: .9 * kick * (1 - k) - .25 * Math.sin(Math.PI * k) * k };
        }
        // Joint positions of one figure in its own frame (feet centre at 0, 0 on the floor, facing +x, before size).
        // Hand targets: rest hangs the arms to mid-thigh and swings them against the stride; props put the hands
        // on the files, planks, cart handle or broom; the thrower's near hand comes from throwingPose.
        function skeleton(box, time, motion) {
            const role = box.role || box.id, look = LOOKS[role] || LOOKS.walker;
            const pose = box.waiting ? 'rest' : look.pose || 'rest';
            const step = look.run ? time * RUN.hz + (box.player || 0) * .37 + (box.waiting ? .2 : 0) : null;
            const stride = motion || box.waiting || box.working || pose === 'carry' ? 0 : Math.sin(time * 5) * 9;
            let { crouch = 0, shift = 0, lean = 0 } = motion || {};
            // Struck: knocked back and leaning away, hands still on what they carry (which jolts back with them).
            // Someone holding planks overhead only steps back (leaning or sagging would pull the hands off them).
            const hitK = recoil(box.react), jolt = JOLT * hitK, overhead = pose === 'overhead';
            lean -= (overhead ? 0 : .28) * hitK; shift -= 5 * hitK; crouch += (overhead ? 0 : 2) * hitK;
            // Two light hops a stride, leaning into the chase; the hand with the trash stays level.
            if (step != null) { lean += RUN.lean * (motion ? .6 : 1); crouch += 1.5 - 2 * Math.abs(Math.sin(Math.PI * 2 * step)); }
            const c = Math.cos(lean), s = Math.sin(lean);
            const upper = (x, y) => [shift + x * c - (y + 42) * s, -42 + crouch + x * s + (y + 42) * c];
            const lift = pose === 'overhead' ? -5 : 0;   // shoulders rise when the arms go overhead
            // The umbrella hand rises above the hat, so that shoulder lifts too.
            const shoulderNear = upper(1, -79 + lift), shoulderFar = upper(-1, -79 + (box.umbrella ? -5 : lift));
            const swing = step != null && !motion ? Math.sin(Math.PI * 2 * step) * 13 : stride * .8, pump = step != null && !motion ? 13 : 0;
            const held = (x, y) => [x + jolt, y];
            const handNear = motion ? motion.hand
                : pose === 'hold' ? held(look.holdX, look.holdY) : pose === 'overhead' ? held(25, -128)
                : pose === 'push' ? held(look.handX, -60) : pose === 'broom' ? held(25, -66)
                : pose === 'carry' ? box.gasp ? [19, -84] : [16, -47] : [8 + pump - swing, -31 - pump];
            const handFar = motion && motion.twoHand ? [motion.hand[0] - 8, motion.hand[1] + 3]
                : motion ? upper(-6 - motion.counter * 4, -33 - motion.counter * 4)
                : pose === 'hold' ? held(look.holdX - 5, look.holdY + 2) : pose === 'overhead' ? held(6, -128)
                : box.umbrella ? held(-UMBRELLA_BACK, -UMBRELLA_HAND) : pose === 'push' ? held(look.handX - 2, -60) : pose === 'broom' && box.carrying ? [-22, -36] : [-6 + pump * .6 + swing, -32 - pump];
            const footNear = motion ? 14 + (motion.twoHand ? Math.max(0, motion.shift) * .6 : 0) : 4 + stride;
            const footFar = motion ? -11 : -3 - stride;
            const hipNear = upper(3, -42), hipFar = upper(-1, -42);
            const paceNear = step == null ? { x: footNear, y: -6, tilt: 0 } : runFoot(step), paceFar = step == null ? { x: footFar, y: -6, tilt: 0 } : runFoot(step + .5);
            const [elbowNear, wristNear] = ik(shoulderNear, handNear, BONES.upperArm, BONES.forearm, ELBOW);
            const [elbowFar, wristFar] = ik(shoulderFar, handFar, BONES.upperArm, BONES.forearm, ELBOW);
            const [kneeNear, ankleNear] = ik(hipNear, [paceNear.x, paceNear.y], BONES.thigh, BONES.shin, KNEE);
            const [kneeFar, ankleFar] = ik(hipFar, [paceFar.x, paceFar.y], BONES.thigh, BONES.shin, KNEE);
            return { pose, crouch, shift, lean, upper, shoulderNear, elbowNear, handNear: wristNear, shoulderFar, elbowFar, handFar: wristFar,
                hipNear, kneeNear, ankleNear, hipFar, kneeFar, ankleFar, tiltNear: paceNear.tilt, tiltFar: paceFar.tilt, targets: { handNear, handFar } };
        }
        // Above a struck head (head-local coordinates): dizzy stars circling, or the boss's / mom's anger mark.
        function hitMark(angry, age, time) {
            const fade = Math.min(1, (1.2 - age) / .3);
            ctx.save(); ctx.globalAlpha = Math.max(0, fade);
            if (angry) {
                ctx.translate(-11, -19); ctx.rotate(.2); ctx.strokeStyle = '#d0453a'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
                for (const [dx, dy, a] of [[-3, -3, 0], [3, -3, Math.PI / 2], [3, 3, Math.PI], [-3, 3, Math.PI * 1.5]]) { ctx.beginPath(); ctx.arc(dx, dy, 2.6, a, a + Math.PI / 2); ctx.stroke(); }
            } else for (let i = 0; i < 3; i++) {
                const a = time * 5 + i * Math.PI * 2 / 3, sx = Math.cos(a) * 11, sy = -24 + Math.sin(a) * 3.5;
                ctx.fillStyle = '#f1c75b'; ctx.beginPath();
                for (let j = 0; j < 10; j++) { const r = j % 2 ? 1.6 : 3.8, b = j * Math.PI / 5 - Math.PI / 2; ctx[j ? 'lineTo' : 'moveTo'](sx + Math.cos(b) * r, sy + Math.sin(b) * r); }
                ctx.closePath(); ctx.fill();
            }
            ctx.restore();
        }
        function person(box, time, motion) {
            const role = box.role || box.id, look = LOOKS[role] || LOOKS.walker;
            const pick = value => Array.isArray(value) ? value[box.player === 1 ? 1 : 0] : value;
            const shirt = pick(look.shirt), sleeve = look.bare ? SKIN : shirt, sleeveFar = look.bare ? SKIN_FAR : shade(shirt, .82), pants = pick(look.pants) || PANTS;
            const rig = skeleton(box, time, motion), pose = rig.pose, { crouch, shift, lean } = rig;
            function leg(hip, knee, ankle, colour, shoe, tilt, skin) {
                if (look.shorts) { line([hip, knee, ankle], skin, 8); line([hip, [hip[0] + (knee[0] - hip[0]) * .85, hip[1] + (knee[1] - hip[1]) * .85]], colour, 12); }
                else line([hip, knee, ankle], colour, 10);
                if (!look.slippers) { rect(ankle[0] - 5, -8, 17, 8, shoe, [3, 5, 2, 2]); return; }
                // Blue-and-white slippers: the foot, a white sole with a blue edge that flaps off the heel, a blue strap.
                ctx.save(); ctx.translate(ankle[0], ankle[1]); ctx.rotate(tilt || 0);
                rect(-5, -3, 16, 6, skin, [3, 5, 3, 3]);
                ctx.save(); ctx.translate(9, 4); ctx.rotate(-Math.abs(tilt || 0) * .45); rect(-16, -1.5, 20, 2.6, '#fbf8ee', 1); rect(-16, .8, 20, 1.8, '#3f74b5', 1); ctx.restore();
                line([[3, 2], [5.5, -3.5], [9, 2]], '#3f74b5', 2.6); ctx.restore();
            }
            ctx.save(); ctx.translate(box.x, W.floor); if (look.size) ctx.scale(look.size, look.size);
            ctx.fillStyle = '#263e3420'; ctx.beginPath(); ctx.ellipse(0, 4, 27, 6, 0, 0, Math.PI * 2); ctx.fill();
            // Far side, darker: leg and arm behind the torso.
            leg(rig.hipFar, rig.kneeFar, rig.ankleFar, shade(pants, .85), shade(SHOES, .85), rig.tiltFar, SKIN_FAR);
            arm(rig.shoulderFar, rig.elbowFar, rig.handFar, sleeveFar, SKIN_FAR);
            if (pose === 'broom' && box.carrying) { ctx.fillStyle = '#718878'; ctx.beginPath(); ctx.ellipse(-32, -31, 18, 25, -.15, 0, Math.PI * 2); ctx.fill(); }
            leg(rig.hipNear, rig.kneeNear, rig.ankleNear, pants, SHOES, rig.tiltNear, SKIN);
            ctx.save();
            ctx.translate(shift, -42 + crouch); ctx.rotate(lean); ctx.translate(0, 42);
            if (look.detail === 'backpack') rect(-21, -83, 11, 30, shade(look.hatColor, .85), 4);
            rect(-11, -50, 23, 12, pants, 4);
            rect(-3, -91, 7, 8, SKIN_FAR);
            if (look.bare) { rect(-12, -86, 25, 30, SKIN, [11, 11, 4, 4]); rect(-12, -76, 25, 39, shirt, [8, 5, 7, 7]); rect(-6, -87, 6, 14, shirt, 2); rect(6, -84, 5, 12, shirt, 2); }
            else rect(-12, -86, 25, 49, shirt, [11, 11, 7, 7]);
            if (look.detail === 'lanyard') {
                line([[3, -86], [11, -80]], '#efe3ce', 3); line([[1, -85], [8, -66]], '#efe3ce', 2);
                rect(4, -66, 9, 12, '#e4d7b7', 2); rect(6, -63, 5, 3, '#869f9a');
            } else if (look.detail === 'tie') {
                line([[3, -86], [10, -81]], '#d8e4de', 4); line([[10, -81], [12, -62]], '#e4a48b', 5);
            } else if (look.detail === 'vest') {
                line([[-3, -84], [-3, -40]], '#f2df9c', 4); line([[-11, -52], [12, -52]], '#f2df9c', 4);
            } else if (look.detail === 'cardigan') {
                line([[11, -84], [12, -40]], shade(shirt, .85), 2);
                for (const dy of [-74, -63, -52]) circle(9, dy, 2, '#e6d3df');
            } else if (look.detail === 'star') {
                circle(6, -64, 5.5, '#eed38f'); circle(6.5, -64.5, 1.8, '#77765a');
            } else if (look.detail === 'backpack') line([[-6, -85], [-2, -58]], shade(look.hatColor, .7), 3);
            // Struck grown-ups wince and see stars; the boss and mom glare instead.
            const angry = role === 'boss' || role === 'mother', hurt = !motion && box.react != null && box.react < 1.2;
            ctx.save(); ctx.translate(1, -101); if (motion) ctx.rotate(motion.lookUp); else if (box.gasp) ctx.rotate(-.42); else if (hurt) ctx.rotate(-.12 * recoil(box.react));
            head(look, pick(look.hatColor), motion ? motion.face : hurt ? angry ? 'angry' : 'ouch' : box.gasp ? 'gasp' : undefined);
            if (motion) effort(motion);
            if (hurt) hitMark(angry, box.react, time);
            ctx.restore();
            ctx.restore();
            // Near arm, on top of everything.
            const sway = box.working ? Math.sin(time * 8) * 9 : 0;
            if (pose === 'broom') {
                line([[25, -70], [42 + sway, -4 - (box.working ? box.reach || 0 : 0)]], '#987b55', 4);
                rect(29 + sway, -7, 29, 7, '#a5b58a', 3);
            }
            // The held object goes between the body and the near hand, so the hand is seen gripping it.
            if (motion && motion.drawHeld) { ctx.save(); ctx.scale(1 / (look.size || 1), 1 / (look.size || 1)); ctx.translate(-box.x, -W.floor); motion.drawHeld(); ctx.restore(); }
            arm(rig.shoulderNear, rig.elbowNear, rig.handNear, sleeve, SKIN);
            ctx.restore();
        }
        function drawWaitingPlayer(box, time) {
            if (!root.document || (LOOKS[box.role] || {}).run) { person(box, time); return; }
            const key = [box.role, box.player].join(':');
            let sprite = personLayers.get(key);
            if (!sprite) {
                sprite = layer(-32, W.floor - 136, 80, 148, () => person({ ...box, x: 0 }, time));
                personLayers.set(key, sprite);
            }
            blit(sprite, box.x + sprite.left);
        }
        // Birds: one side-view figure facing +x around its body centre (obstacle() mirrors it), dressed per kind.
        // The wings run a real flap cycle: a quick downstroke and a slower, folded upstroke. Mid-stroke the wing
        // points at the viewer, so its visible length shrinks; the body lifts a little on each downstroke.
        // react (seconds since a hit): the bird tumbles once and recovers (fx.js drops the feathers).
        const BIRDS = {
            pigeon: { scale: 1, hz: 4.6, body: '#8d9da0', belly: '#b9c3c1', back: '#7b8c90', wing: '#8597a0', wingFar: '#6a7b80', tip: '#66767c',
                head: '#8d9da0', neck: '#6f9585', neck2: '#9a7fa3', iris: '#e3a25a', beak: '#d6b48a', tail: '#6c7c80', feet: '#c98b82', wingLength: 27, chord: .72 },
            parrot: { scale: 1.22, hz: 6, body: '#5f9f5b', belly: '#93c070', back: '#4f8a52', wing: '#5c9a63', wingFar: '#3f7346', tip: '#3f7fa8',
                head: '#c9c45c', cheek: '#f3efe1', iris: '#f0e6c8', beak: '#4c4a44', tail: '#3c8d94', tail2: '#74b9c0', feet: '#8f8a7a', wingLength: 25, chord: .78, hooked: true },
        };
        function bird(kind, cx, cy, time, react) {
            const k = kind, phase = (time * k.hz) % 1;
            // Downstroke 0-45% of the cycle (eased), upstroke the rest with the wing folded mid-way.
            const down = phase < .45, u = down ? phase / .45 : (phase - .45) / .55, ease = .5 - Math.cos(Math.PI * u) / 2;
            const flap = down ? ease * Math.PI : Math.PI - ease * Math.PI, fold = down ? 1 : 1 - .32 * Math.sin(Math.PI * u);
            const bob = -Math.sin(flap) * (down ? 1.6 : .6);
            ctx.save(); ctx.translate(cx, cy + bob); ctx.scale(k.scale, k.scale);
            if (react != null && react < .7) { const t = react / .7; ctx.rotate(-Math.PI * 2 * (1 - Math.pow(1 - t, 3))); }
            // A wing in its own frame: u along the wing from the shoulder (0) to the tip (L), v across it, negative on
            // the leading edge, which always faces the flight direction. Broad at the root, a rounded leading edge,
            // scalloped trailing feathers and darker primaries on the outer third.
            const WING = [[0, -4.6], [.3, -5.6], [.6, -4.8], [.8, -3.4], [.94, -1.4], [1.04, .6], [.92, 2.6], [.84, 3.2], [.76, 4.4], [.66, 4.4], [.56, 5.6], [.44, 5.2], [.3, 6.4], [.12, 6], [0, 5]];
            const PRIMARIES = [[.66, -4.4], [.8, -3.4], [.94, -1.4], [1.04, .6], [.92, 2.6], [.84, 3.2], [.76, 4.4], [.66, 4.4]];
            const wing = (shoulder, color, tipColor) => {
                const L = k.wingLength * fold, tip = [shoulder[0] - L * (.5 + .2 * Math.sin(flap)), shoulder[1] - L * Math.cos(flap) * .9];
                const len = Math.hypot(tip[0] - shoulder[0], tip[1] - shoulder[1]) || 1, ax = (tip[0] - shoulder[0]) / len, ay = (tip[1] - shoulder[1]) / len;
                let nx = ay, ny = -ax; if (nx > 0) { nx = -nx; ny = -ny; }
                const at = ([u, v]) => [shoulder[0] + ax * u * len + nx * v * k.chord, shoulder[1] + ay * u * len + ny * v * k.chord];
                const shape = (points, fill) => { ctx.fillStyle = fill; ctx.beginPath(); points.map(at).forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); ctx.fill(); };
                shape(WING, color); shape(PRIMARIES, tipColor);
            };
            wing([1, -3], k.wingFar, shade(k.tip, .8));               // far wing, behind the body
            // Tail: a fan for the pigeon, two long streamers for the parrot.
            if (k.tail2) {
                ctx.fillStyle = shade(k.tail, .8); ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-25, 9); ctx.lineTo(-23, 11); ctx.lineTo(-7, 4); ctx.closePath(); ctx.fill();
                ctx.fillStyle = k.tail; ctx.beginPath(); ctx.moveTo(-8, -1.5); ctx.lineTo(-27, 5); ctx.lineTo(-26, 8); ctx.lineTo(-8, 3); ctx.closePath(); ctx.fill();
                line([[-22, 5.8], [-27, 6.5]], k.tail2, 2.6);
            } else {
                // A spread fan with the pigeon's dark terminal band along its rounded end.
                const fan = (r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-8, -1.5); ctx.lineTo(-8 - r * .82, -5.2 * r / 13);
                    ctx.quadraticCurveTo(-8 - r * 1.08, 0, -8 - r * .82, 4.8 * r / 13); ctx.lineTo(-8, 3); ctx.closePath(); ctx.fill(); };
                fan(14, shade(k.tail, .7)); fan(11.5, k.tail);
            }
            // Body, belly, back.
            ctx.fillStyle = k.body; ctx.beginPath(); ctx.ellipse(0, 0, 11.5, 6.8, -.12, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = k.belly; ctx.beginPath(); ctx.ellipse(2.5, 2.6, 8, 3.8, -.1, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = k.back; ctx.beginPath(); ctx.ellipse(-2, -3.4, 7.5, 2.6, -.15, 0, Math.PI * 2); ctx.fill();
            line([[-1, 6], [-5, 8]], k.feet, 1.6); line([[2, 6.4], [-2, 8.6]], k.feet, 1.6);   // feet tucked in flight
            // Neck and head.
            if (k.neck) { circle(8, -4, 5.2, k.neck); circle(9.5, -2.6, 2.4, k.neck2); }
            circle(11, -7, k.hooked ? 6 : 4.8, k.head);
            if (k.cheek) { ctx.fillStyle = k.cheek; ctx.beginPath(); ctx.ellipse(12.4, -7, 3.4, 3, 0, 0, Math.PI * 2); ctx.fill(); }
            const hurt = react != null && react < 1;
            if (hurt) line([[11.3, -9], [13.7, -7.6], [11.3, -6.4]], '#2f3b3a', 1.3);   // squeezed eye
            else { circle(12.6, -7.8, 1.6, k.iris); circle(12.9, -7.8, .8, '#2f3b3a'); circle(12.4, -8.3, .35, '#ffffff'); }
            ctx.fillStyle = k.beak; ctx.beginPath();
            if (k.hooked) { ctx.moveTo(15.4, -9.4); ctx.quadraticCurveTo(21.5, -9.4, 19.6, -4.4); ctx.quadraticCurveTo(18.4, -6.4, 15.6, -5.4); }
            else { ctx.moveTo(15.2, -8); ctx.lineTo(19.6, -6.8); ctx.lineTo(15.2, -5.8); }
            ctx.closePath(); ctx.fill();
            if (hurt) { ctx.fillStyle = '#7e4f45'; ctx.beginPath(); ctx.moveTo(15.4, -6.2); ctx.lineTo(19, -4.2); ctx.lineTo(15.6, -4.6); ctx.closePath(); ctx.fill(); }  // open beak: squawk
            wing([0, -3.5], k.wing, k.tip);                           // near wing, over the body
            ctx.restore();
        }
        function obstacle(box, time) {
            const x = box.x, y = W.floor - box.y;
            ctx.save(); ctx.translate(x, y); ctx.scale(box.direction || 1, 1); ctx.translate(-x, -y);
            if (box.jolt) ctx.translate(JOLT * recoil(box.jolt), 0);   // a carried prop knocked back with its carrier
            if (box.id === 'baby') {
                const cry = box.react != null && box.react < 1.3, crawl = cry ? 0 : Math.sin(time * 4) * 5;
                if (cry) ctx.translate(0, -Math.abs(Math.sin(box.react * 16)) * 3 * recoil(box.react));
                ctx.fillStyle = '#617b6a24'; ctx.beginPath(); ctx.ellipse(x, y - 1, 25, 5, 0, 0, Math.PI * 2); ctx.fill();
                line([[x - 11, y - 17], [x - 20 - crawl, y - 3]], '#d8ad8b', 7); line([[x + 7, y - 17], [x + 17 + crawl, y - 3]], '#d8ad8b', 7);
                rect(x - 15, y - 25, 30, 18, '#e2daca', 8); circle(x + 16, y - 28, 10, '#deb58e');
                line([[x + 15, y - 37], [x + 18, y - 40]], '#8c795e', 2);
                if (cry) {
                    // Crying: eyes squeezed shut, mouth wide open, tears running down.
                    line([[x + 18.5, y - 31], [x + 22.5, y - 29.6]], '#586354', 1.6);
                    ctx.fillStyle = '#7e4f45'; ctx.beginPath(); ctx.ellipse(x + 22, y - 23.5, 2.8, 3.2, 0, 0, Math.PI * 2); ctx.fill();
                    for (const k of [0, .5]) { const f = (box.react * 2.2 + k) % 1; circle(x + 20 - f * 3, y - 27 + f * 12, 1.6, '#7fb6cf'); }
                } else circle(x + 21, y - 29, 1.5, '#586354');
            } else if (box.id === 'parrot') {
                bird(BIRDS.parrot, x, y - box.height / 2, time, box.react);
            } else if (box.id === 'bird') {
                bird(BIRDS.pigeon, x, y - box.height / 2, time, box.react);
            } else if (box.id === 'files') {
                const left = x - box.width / 2;
                for (let i = 0; i < Math.round(box.height / 12); i++) {   // one folder per 12 units of the stack's height
                    rect(left + i % 2 * 3, y - 12 - i * 13, box.width - 3 - i % 2 * 4, 12, ['#c0a77f', '#8ca59b', '#e4d5b7'][i % 3], 2);
                    rect(left + 7, y - 8 - i * 13, 14, 3, '#f5eddb', 1);
                }
            } else if (box.id === 'umbrella') {
                // The pole ends in the walker's raised far hand, just above and behind the head (box.holder: the
                // walker's facing, since the umbrella itself does not turn).
                line([[x, y], [x - UMBRELLA_BACK * (box.holder || 1), y + box.y - UMBRELLA_HAND + 3]], '#6b7776', 3);
                const half = box.width / 2;
                ctx.fillStyle = '#6e99aa'; ctx.beginPath(); ctx.moveTo(x - half, y);
                ctx.quadraticCurveTo(x, y - half * .6, x + half, y); ctx.closePath(); ctx.fill();
                line([[x - half, y], [x + half, y]], '#527c90', 2);
            } else if (box.id === 'planks') {
                for (let i = 0; i < 3; i++) rect(x - box.width / 2 + i * 3, y - 8 - i * 8, box.width - 3, 7, i % 2 ? '#c49b6c' : '#d7b180', 2);
            } else if (box.id === 'cart' || box.id === 'wheelbarrow') {
                rect(x - 24, y - 45, 48, 31, '#879f94', 5); line([[x - 24, y - 41], [x - 20, y - 60]], '#657e75', 3);
                circle(x - 14, y - 7, 7, '#5e766d'); circle(x + 14, y - 7, 7, '#5e766d');
            } else person(box, time, false, false);
            ctx.restore();
        }
        function binRim(bin, front, rimColor, rimWidth) {
            const y = W.floor - (bin.y || 0) - bin.height;
            const color = rimColor || '#72917a';
            // The rear half sits behind trash; only the near lip belongs in front.
            ctx.strokeStyle = color; ctx.lineWidth = rimWidth || 3;
            ctx.beginPath(); ctx.ellipse(bin.x, y, bin.width / 2, 5, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2); ctx.stroke();
        }
        function binCount(bin, contents) {
            if (!contents || !contents.count) return;
            const x = bin.x, y = W.floor - (bin.y || 0) + 20;
            ctx.save(); ctx.globalAlpha = .65;
            line([[x - 10, y - 8], [x - 5, y - 9], [x - 3, y - 4], [x - 6, y], [x - 11, y - 2], [x - 10, y - 8]], '#547367', 1.2);
            line([[x - 9, y - 6], [x - 6, y - 4], [x - 5, y - 7]], '#547367', 1);
            text(String(contents.count), x + 4, y, 11, '#547367'); ctx.restore();
        }
        function parkBin(bin, front) {
            const x = bin.x, base = W.floor - (bin.y || 0), y = base - bin.height, width = bin.width;
            const left = x - width / 2, frame = '#3e6557';
            if (!front) {
                ctx.fillStyle = '#314d3d24'; ctx.beginPath(); ctx.ellipse(x + 4, base + 7, width * .57, 9, 0, 0, Math.PI * 2); ctx.fill();
                ctx.save(); ctx.globalAlpha = .14;
                rect(left + 3, y + 2, width - 6, bin.height - 8, frame, [6, 6, 10, 10]); ctx.restore();
                ctx.fillStyle = '#29483c55'; ctx.beginPath(); ctx.ellipse(x, y, width / 2 - 6, 4, 0, 0, Math.PI * 2); ctx.fill();
                binRim(bin, false);
            } else {
                // Spaced wooden slats leave stored trash visible behind the front face.
                const step = (width - 12) / 8;
                ctx.save(); ctx.globalAlpha = .4;
                for (let i = 0; i < 8; i++) {
                    const sx = left + 6 + i * step;
                    rect(sx, y + 7, step - 3, bin.height - 17, i % 2 ? '#b4986b' : '#a38860', 2);
                    line([[sx + 2, y + 13], [sx + 2, base - 16]], '#ddc59a', 1);
                }
                ctx.restore();
                line([[left + 3, y + 4], [left + 3, base - 7], [x + width / 2 - 3, base - 7], [x + width / 2 - 3, y + 4]], frame, 4);
                for (const row of [.24, .85]) {
                    const bandY = y + bin.height * row;
                    rect(left + 2, bandY, width - 4, 5, frame, 2);
                    for (const side of [-1, 1]) circle(x + side * (width / 2 - 8), bandY + 2.5, 1.2, '#b9c8ac');
                }
                binRim(bin, true);
                const badgeY = y + bin.height * .56;
                rect(x - 13, badgeY - 14, 26, 28, '#ede6ce', 4);
                circle(x - 5, badgeY - 8, 2.2, frame);
                line([[x - 5, badgeY - 3], [x - 5, badgeY + 2], [x - 9, badgeY + 9]], frame, 2);
                line([[x - 5, badgeY + 2], [x - 1, badgeY + 9]], frame, 2);
                line([[x - 5, badgeY - 3], [x + 1, badgeY]], frame, 2);
                rect(x + 3, badgeY + 2, 6, 8, frame, 1); circle(x + 5, badgeY - 2, 1.3, frame);
                text(String(bin.points), x, y - 12, 22, frame, 'center');
            }
        }
        // Each scene dresses its bins in its own style (drawing only: openings, walls and sizes stay as in rules.js).
        // Fronts stay see-through so stored trash shows. The park keeps its slatted bins (parkBin).
        function binFrame(bin) {
            const x = bin.x, base = W.floor - (bin.y || 0), width = bin.width;
            return { x, base, y: base - bin.height, width, left: x - width / 2, right: x + width / 2, h: bin.height };
        }
        function binShadow(f) { ctx.fillStyle = '#314d3d24'; ctx.beginPath(); ctx.ellipse(f.x + 4, f.base + 7, f.width * .57, 9, 0, 0, Math.PI * 2); ctx.fill(); }
        function shelf(bin, f) {
            if (!bin.y) return;
            rect(f.left - 8, f.base, f.width + 16, 8, '#6a7d78', 2);
            line([[f.left, f.base + 8], [f.left + 22, f.base + 34], [f.left + 22, f.base + 8]], '#7d8c83', 3);
        }
        function sees(color, alpha, f, radius) { ctx.save(); ctx.globalAlpha = alpha; rect(f.left + 3, f.y + 4, f.width - 6, f.h - 6, color, radius || [0, 0, 8, 8]); ctx.restore(); }
        function sides(f, color, width) { line([[f.left + 2, f.y + 3], [f.left + 2, f.base - 4], [f.right - 2, f.base - 4], [f.right - 2, f.y + 3]], color, width || 3); }
        function hashOf(text) { let h = 7; for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
        // Office: a black wire-mesh basket, a blue paper-recycling bin and a stainless pedal bin with its lid up.
        function officeBin(bin, front) {
            const f = binFrame(bin), kind = bin.id === 'large' ? 'mesh' : bin.id === 'medium' ? 'recycle' : 'pedal';
            const ink = { mesh: '#3a4447', recycle: '#2f6c9e', pedal: '#7d8a8b' }[kind];
            if (!front) {
                binShadow(f);
                if (kind === 'pedal') {
                    // Flip lid swung open on a hinge at the right of the rim, leaning out so its round face shows
                    // and the points label above the opening stays clear.
                    ctx.save(); ctx.translate(f.right + 2, f.y - 2); ctx.rotate(-.95);
                    ctx.fillStyle = '#d3dad9'; ctx.beginPath(); ctx.ellipse(f.width / 2, 0, f.width / 2 + 1, 9, 0, 0, Math.PI * 2); ctx.fill();
                    ctx.strokeStyle = '#8d9898'; ctx.lineWidth = 2; ctx.stroke();
                    ctx.fillStyle = '#eef2f1'; ctx.beginPath(); ctx.ellipse(f.width / 2 - 4, -2, f.width / 2 - 10, 3.5, 0, 0, Math.PI * 2); ctx.fill();
                    ctx.restore();
                    rect(f.right - 4, f.y - 5, 8, 8, '#8d9898', 2);   // hinge
                }
                sees(kind === 'recycle' ? '#2f6c9e' : '#33393b', .14, f);
                binRim(bin, false, ink);
                return;
            }
            if (kind === 'mesh') {
                ctx.save(); ctx.beginPath(); ctx.rect(f.left + 3, f.y + 6, f.width - 6, f.h - 14); ctx.clip(); ctx.globalAlpha = .55;
                for (let d = -f.h; d < f.width + f.h; d += 9) { line([[f.left + d, f.y], [f.left + d + f.h, f.base]], ink, 1.2); line([[f.left + d, f.base], [f.left + d + f.h, f.y]], ink, 1.2); }
                ctx.restore();
                sides(f, ink, 3); rect(f.left + 1, f.base - 10, f.width - 2, 7, ink, 2); rect(f.left + 1, f.y + 7, f.width - 2, 4, ink, 2);
            } else if (kind === 'recycle') {
                sees('#3f86c0', .3, f, [0, 0, 6, 6]); sides(f, ink, 3.5); rect(f.left + 2, f.base - 9, f.width - 4, 6, ink, 2);
                // Three chasing arrows around a centre, in white.
                const cx = f.x, cy = f.y + f.h * .5, r = Math.min(13, f.width * .17);
                ctx.save(); ctx.strokeStyle = '#f4f7f6'; ctx.fillStyle = '#f4f7f6'; ctx.lineWidth = 3; ctx.lineCap = 'round';
                for (let i = 0; i < 3; i++) {
                    const a0 = i * Math.PI * 2 / 3 - Math.PI / 2 + .25, a1 = a0 + Math.PI * 2 / 3 - .55;
                    ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1); ctx.stroke();
                    const hx = cx + Math.cos(a1) * r, hy = cy + Math.sin(a1) * r, tx = -Math.sin(a1), ty = Math.cos(a1);
                    ctx.beginPath(); ctx.moveTo(hx + tx * 5, hy + ty * 5); ctx.lineTo(hx - ty * 4 - tx * 1, hy + tx * 4 - ty * 1); ctx.lineTo(hx + ty * 4 - tx * 1, hy - tx * 4 - ty * 1); ctx.closePath(); ctx.fill();
                }
                ctx.restore();
                rect(cx - 9, f.y + f.h * .76, 18, 5, '#f4f7f6', 2);
            } else {
                sees('#b8c2c2', .3, f, [3, 3, 6, 6]); sides(f, ink, 3);
                ctx.save(); ctx.globalAlpha = .55; rect(f.left + 9, f.y + 8, 5, f.h - 24, '#ffffff', 3); ctx.restore();
                rect(f.left + 1, f.base - 12, f.width - 2, 9, '#3b4244', 3);
                rect(f.left - 9, f.base - 7, 14, 5, '#3b4244', 2);        // foot pedal
            }
            binRim(bin, true, ink);
            text(String(bin.points), f.x, f.y - 12, 22, kind === 'recycle' ? ink : kind === 'mesh' ? '#3a4447' : '#6d7879', 'center');
        }
        // Living room: a woven wicker basket and a bear-faced kids' bin.
        function livingBin(bin, front) {
            const f = binFrame(bin), bear = bin.id !== 'large', ink = bear ? '#b5755a' : '#9a7445';
            if (!front) {
                binShadow(f);
                if (bear) for (const side of [-1, 1]) { circle(f.x + side * f.width * .3, f.y - 5, 11, '#d9a07c'); circle(f.x + side * f.width * .3, f.y - 5, 5.5, '#f1c3ad'); }
                sees(bear ? '#d9a07c' : '#a37f4d', .14, f);
                binRim(bin, false, ink, bear ? 3 : 5);
                return;
            }
            if (!bear) {
                sees('#c9a46c', .32, f, [0, 0, 10, 10]);
                // Weave: offset rows of short strands, with darker uprights.
                ctx.save(); ctx.beginPath(); ctx.rect(f.left + 3, f.y + 7, f.width - 6, f.h - 11); ctx.clip(); ctx.globalAlpha = .75;
                for (let row = 0, yy = f.y + 9; yy < f.base - 4; row++, yy += 8) for (let xx = f.left + (row % 2 ? 3 : 9); xx < f.right; xx += 12) line([[xx, yy], [xx + 7, yy + 1]], '#a37f4d', 3);
                ctx.restore();
                sides(f, '#9a7445', 3);
                for (const side of [-1, 1]) { ctx.fillStyle = '#6f5333aa'; ctx.beginPath(); ctx.ellipse(f.x + side * (f.width / 2 - 13), f.y + 15, 7, 3.2, 0, 0, Math.PI * 2); ctx.fill(); }
                binRim(bin, true, '#b48a52', 6);
                for (let xx = f.left + 4; xx < f.right - 2; xx += 6) line([[xx, f.y + 1], [xx + 3, f.y + 5]], '#8a6a3c', 1.2);
            } else {
                sees('#e0a882', .34, f, [4, 4, 12, 12]); sides(f, '#c2805f', 3);
                for (const side of [-1, 1]) rect(f.x + side * f.width * .28 - 9, f.base - 7, 18, 7, '#b5755a', 4);   // feet
                const cy = f.y + f.h * .38;
                for (const side of [-1, 1]) { circle(f.x + side * 12, cy - 4, 3.4, '#4a3b36'); circle(f.x + side * 12 + 1, cy - 5, 1, '#ffffff'); circle(f.x + side * 20, cy + 5, 4, '#f0a9a0aa'); }
                ctx.fillStyle = '#f6e6d4'; ctx.beginPath(); ctx.ellipse(f.x, cy + 8, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
                circle(f.x, cy + 4.5, 3, '#4a3b36');
                ctx.strokeStyle = '#4a3b36'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(f.x - 3, cy + 9, 3, .2, Math.PI - .4); ctx.arc(f.x + 3, cy + 9, 3, .4, Math.PI - .2); ctx.stroke();
                binRim(bin, true, '#c2805f');
            }
            text(String(bin.points), f.x, f.y - (bear ? 20 : 12), 22, ink, 'center');
        }
        // Street arena: spray-painted metal cans, each with its own colour, tags and stickers.
        const STREET = ['#5cc3b4', '#f2c14e', '#e86a5c', '#b07cd8', '#7fb069', '#f08fb0'];
        function streetBin(bin, front) {
            const f = binFrame(bin), h = hashOf(bin.id), paint = STREET[h % STREET.length], tag = STREET[(h >> 3) % STREET.length] === paint ? STREET[(h + 2) % STREET.length] : STREET[(h >> 3) % STREET.length];
            if (!front) {
                shelf(bin, f); binShadow(f);
                sees('#2f3a3c', .16, f);
                binRim(bin, false, '#56656a');
                return;
            }
            sees('#3a4648', .3, f); sides(f, '#4b585b', 3);
            ctx.save(); ctx.globalAlpha = .45; rect(f.left + 3, f.y + f.h * .5, f.width - 6, f.h * .5 - 6, paint, [0, 0, 8, 8]); ctx.restore();
            for (const row of [.3, .72]) rect(f.left + 2, f.y + f.h * row, f.width - 4, 3, '#6d7c80', 1);
            // Tags: two loose spray strokes and a drip.
            ctx.save(); ctx.beginPath(); ctx.rect(f.left + 3, f.y + 6, f.width - 6, f.h - 10); ctx.clip();
            ctx.strokeStyle = tag; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
            const sx = f.left + 8 + h % 9, sy = f.y + f.h * .42;
            ctx.moveTo(sx, sy); ctx.bezierCurveTo(sx + 8, sy - 12, sx + 10, sy + 10, sx + 18, sy - 4); ctx.bezierCurveTo(sx + 24, sy - 12, sx + 26, sy + 6, Math.min(f.right - 8, sx + 36), sy - 2); ctx.stroke();
            line([[sx + 4, sy + 8], [Math.min(f.right - 10, sx + 30), sy + 6]], '#f4f1e8', 2);
            line([[sx + 18, sy], [sx + 18, sy + 9 + h % 6]], tag, 2);
            ctx.restore();
            // A sticker or two.
            ctx.save(); ctx.translate(f.right - 14, f.y + f.h * .62); ctx.rotate(((h >> 5) % 7 - 3) * .08);
            rect(-6, -5, 12, 10, '#f4f1e8', 2); circle(0, 0, 2.6, paint); ctx.restore();
            binRim(bin, true, '#6d7c80');
            text(String(bin.points), f.x, f.y - 12, bin.y ? 14 : 16, '#4b585b', 'center');
        }
        // Construction: ribbed steel oil drums in weathered industrial paint (muted, dusty), rolled rims, hoops,
        // grime at the foot, a worn hazard band and rust.
        const DRUMS = ['#a7784f', '#64798a', '#a39360', '#6c7f69', '#8f5f52'];
        function drumBin(bin, front) {
            const f = binFrame(bin), index = R.SCENES.construction.bins.findIndex(b => b.id === bin.id), color = DRUMS[(index < 0 ? 0 : index) % DRUMS.length];
            if (!front) {
                binShadow(f);
                sees(shade(color, .6), .16, f);
                binRim(bin, false, shade(color, .7), 5);
                return;
            }
            sees(color, .3, f, [2, 2, 6, 6]); sides(f, shade(color, .75), 3.5);
            // Dust and grime gathered at the foot of the drum.
            ctx.save(); ctx.globalAlpha = .22; rect(f.left + 3, f.base - f.h * .3, f.width - 6, f.h * .3 - 6, '#5b4c3c', [0, 0, 6, 6]); ctx.restore();
            for (const row of [.33, .66]) { rect(f.left, f.y + f.h * row - 3, f.width, 6, shade(color, .8), 3); line([[f.left + 3, f.y + f.h * row - 2], [f.right - 3, f.y + f.h * row - 2]], shade(color, 1.15), 1); }
            rect(f.left, f.base - 8, f.width, 6, shade(color, .7), 3);
            if (index === 0) {   // hazard band on the big drum
                ctx.save(); ctx.beginPath(); ctx.rect(f.left + 4, f.y + f.h * .78, f.width - 8, 9); ctx.clip();
                rect(f.left, f.y + f.h * .78, f.width, 9, '#c9ab55');
                for (let xx = f.left - 10; xx < f.right; xx += 12) { ctx.fillStyle = '#3d3b36'; ctx.beginPath(); ctx.moveTo(xx, f.y + f.h * .78 + 9); ctx.lineTo(xx + 6, f.y + f.h * .78 + 9); ctx.lineTo(xx + 12, f.y + f.h * .78); ctx.lineTo(xx + 6, f.y + f.h * .78); ctx.closePath(); ctx.fill(); }
                ctx.restore();
            }
            // Rust spots and a stencilled mark.
            for (const [u, v, r] of [[.18, .2, 3], [.8, .5, 2.4], [.3, .88, 2]]) circle(f.left + f.width * u, f.y + f.h * v, r, '#8a4f2d88');
            rect(f.x - 10, f.y + f.h * .46, 20, 3, shade(color, 1.3), 1);
            binRim(bin, true, shade(color, .65), 5);
            text(String(bin.points), f.x, f.y - 12, 22, shade(color, .6), 'center');
        }
        const BIN_ART = new Map([[R.SCENES.living, livingBin], [R.SCENES.office, officeBin], [R.SCENES.park, parkBin], [R.SCENES.construction, drumBin], [R.SCENES.arena, streetBin]]);
        function bin(b, front) { BIN_ART.get(layout)(b, front); }
        function drawBin(b, front, contents) {
            if (!visible(b.x, b.width / 2 + 40)) return;
            if (!root.document) bin(b, front);
            else {
                let layers = binLayers.get(b);
                if (!layers) { layers = {}; binLayers.set(b, layers); }
                const key = front ? 'front' : 'back';
                // The back layer leaves room above and to the right for whatever stands behind the rim (the office
                // pedal bin's open lid reaches about .6 of the width right and .8 of it up; the bear's ears).
                const above = front ? 42 : Math.max(42, b.width * .9 + 12), right = front ? 8 : 24 + b.width * .7;
                if (!layers[key]) layers[key] = layer(b.x - b.width / 2 - (front ? 8 : 24), W.floor - (b.y || 0) - b.height - above,
                    b.width + (front ? 8 : 24) + right, b.height + above + (front ? 10 : 42), () => bin(b, front));
                blit(layers[key]);
            }
            if (front) binCount(b, contents);
        }
        function poly(points, color) {
            ctx.fillStyle = color; ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill();
        }
        // A full bag tied at the neck: sagging body, knot and two ears. r: the item's physical radius.
        function sackPath(r) {
            ctx.beginPath(); ctx.moveTo(-2, -r * .72); ctx.bezierCurveTo(-r * .7, -r * .6, -r * 1.05, -r * .1, -r * .95, r * .45);
            ctx.bezierCurveTo(-r * .85, r * 1.02, r * .85, r * 1.02, r * .95, r * .45); ctx.bezierCurveTo(r * 1.05, -r * .1, r * .7, -r * .6, 2, -r * .72); ctx.closePath();
        }
        function sack(r, color, light, dark) {
            for (const side of [-1, 1]) poly([[0, -r * .75], [side * r * .5, -r * 1.22], [side * r * .18, -r * 1.3]], color);
            sackPath(r); ctx.fillStyle = color; ctx.fill();
            line([[-r * .55, -r * .05], [-r * .3, -r * .38]], light, r * .16); line([[-3, -r * .5], [-5, -r * .28]], dark, 1.3); line([[3, -r * .5], [4, -r * .3]], dark, 1.3);
            rect(-3, -r * .86, 6, 3.6, dark, 1.6);
        }
        // One drawing per item in local coordinates around (0, 0); trash() translates and rotates.
        const ITEM_ART = {
            paper() {
                ctx.fillStyle = '#faf5e6'; ctx.strokeStyle = '#b2ac97'; ctx.lineWidth = 1.5;
                ctx.beginPath(); [[-7, -6], [1, -9], [8, -4], [7, 5], [0, 8], [-8, 3]].forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); ctx.fill(); ctx.stroke();
                line([[-5, -4], [0, 0], [5, -4]], '#c7c1ae', 1); line([[0, 0], [-2, 6]], '#c7c1ae', 1);
            },
            can() {
                rect(-7, -10, 14, 20, '#d09461', 3); rect(-7, -2, 14, 7, '#f1d5ab'); rect(-6, -10, 12, 3, '#d9ded4', 2);
            },
            bottle() {
                rect(-7, -8, 14, 19, '#8bb5a8', 4); rect(-4, -15, 8, 9, '#9ec4b7', 2); rect(-4, -16, 8, 3, '#658b80', 1); rect(-7, -1, 14, 7, '#dfebd0', 1);
            },
            cup() {
                ctx.fillStyle = '#f5e8cd'; ctx.beginPath(); ctx.moveTo(-10, -11); ctx.lineTo(10, -11); ctx.lineTo(6, 11); ctx.lineTo(-6, 11); ctx.closePath(); ctx.fill();
                line([[-10, -11], [10, -11]], '#ba9d7c', 2); rect(-5, -2, 10, 6, '#a1b49a', 1);
            },
            carton() {
                rect(-12, -10, 24, 22, '#c9a776', 2); ctx.fillStyle = '#e1c393'; ctx.beginPath(); ctx.moveTo(-12, -10); ctx.lineTo(-5, -17); ctx.lineTo(12, -10); ctx.fill(); line([[0, -10], [0, 12]], '#ad875d', 2);
            },
            peel() {
                line([[-11, 7], [-3, 1], [0, -9], [4, 1], [13, 7]], '#d0aa46', 6); line([[0, -7], [-3, 6], [3, 10]], '#ecd173', 5);
            },
            apple() {
                // custom: symmetric bitten apple core with flat peel caps and visible seeds.
                ctx.fillStyle = '#eee0b5'; ctx.beginPath(); ctx.moveTo(-8, -9);
                ctx.quadraticCurveTo(0, -4, -4, 0); ctx.quadraticCurveTo(0, 4, -8, 9);
                ctx.lineTo(8, 9); ctx.quadraticCurveTo(0, 4, 4, 0); ctx.quadraticCurveTo(0, -4, 8, -9);
                ctx.closePath(); ctx.fill();
                rect(-9, -11, 18, 4, '#b86e55', 2); rect(-9, 7, 18, 4, '#b86e55', 2);
                line([[0, -11], [2, -15]], '#7e7954', 2);
                ctx.fillStyle = '#88634b'; ctx.beginPath(); ctx.ellipse(-1.8, -.5, 1.3, 2.3, -.3, 0, Math.PI * 2); ctx.fill();
                ctx.beginPath(); ctx.ellipse(1.8, 1, 1.3, 2.3, .3, 0, Math.PI * 2); ctx.fill();
            },
            screwdriver() {
                line([[-14, 0], [6, 0]], '#a8b5b1', 4); rect(3, -5, 16, 10, '#bd8055', 3); line([[-17, 0], [-12, 0]], '#6c807b', 3);
            },
            screw(item) {
                line([[-9, 0], [9, 0]], '#8fa19a', item === 'bolt' ? 5 : 3);
                rect(-12, -5, 5, 10, '#9daaa4', 1);
                for (let x = -3; x <= 7; x += 4) line([[x, -3], [x - 2, 3]], '#607c73', 1);
            },
            bolt() { ITEM_ART.screw('bolt'); },
            wrench() {
                line([[-9, 7], [10, -8]], '#9aacaa', 7);
                line([[2, -12], [10, -5], [18, -12]], '#849a98', 6); circle(-10, 8, 6, '#8c9f9b'); circle(-10, 8, 2.5, '#dce3d5');
            },
            bento() {
                // custom: empty paper lunchbox, lid flipped half open, chopsticks poking out.
                rect(-13, -3, 26, 13, '#d9c49a', 2); rect(-11, -1, 22, 4, '#efe3c4', 1);
                ctx.save(); ctx.rotate(-.35); rect(-14, -12, 26, 5, '#c7a873', 2); ctx.restore();
                line([[-4, -2], [9, -15]], '#a98a5d', 2); line([[0, -2], [12, -13]], '#a98a5d', 2);
            },
            notice() {
                // custom: crumpled site notice with a hazard stripe and an exclamation mark.
                ctx.save(); ctx.rotate(.12); rect(-10, -13, 20, 26, '#f1ead3', 1);
                rect(-10, -13, 20, 6, '#d9a24f', 1); for (const x of [-6, 0, 6]) line([[x - 2, -7], [x + 2, -13]], '#5f625a', 2);
                line([[0, -3], [0, 5]], '#b25d4c', 2.5); circle(0, 9, 1.4, '#b25d4c'); ctx.restore();
            },
            offcut() {
                rect(-15, -6, 30, 12, '#c49d6e', 1); line([[-10, -3], [10, -2]], '#a78258', 1); line([[-7, 3], [13, 2]], '#a78258', 1);
            },
            tape() {
                circle(0, 0, 11, '#b7a77d'); circle(0, 0, 5, '#efe5ce'); rect(6, -7, 11, 5, '#d1c299', 1);
            },
            laptop() {
                rect(-17, -12, 34, 23, '#687e82', 3); rect(-14, -9, 28, 16, '#b2c8bd', 1); line([[-8, -4], [6, 4]], '#8ea69d', 1);
                rect(-20, 9, 40, 4, '#8fa2a0', 2); rect(-4, 9, 8, 2, '#c5cabc', 1);
            },
            mouse() {
                ctx.fillStyle = '#879b9b'; ctx.beginPath(); ctx.ellipse(0, 0, 9, 13, .2, 0, Math.PI * 2); ctx.fill();
                line([[0, -11], [1, -2]], '#d1d5c8', 1); rect(-1, -8, 3, 5, '#5c7776', 1); line([[0, -13], [-5, -18], [1, -21]], '#687d75', 1);
            },
            folder() {
                rect(-14, -10, 28, 23, '#be9b63', 2); rect(-12, -14, 14, 6, '#d5b77d', 2); rect(-10, -8, 22, 17, '#f3e9cf', 1);
                for (let y = -4; y < 7; y += 4) line([[-7, y], [8, y]], '#a1ad9a', 1);
            },
            voodoo() {
                circle(0, -8, 8, '#c3a078'); rect(-6, 0, 12, 13, '#c3a078', 4);
                line([[-5, 3], [-12, -1]], '#c3a078', 5); line([[5, 3], [12, 0]], '#c3a078', 5);
                line([[-3, 11], [-6, 18]], '#c3a078', 4); line([[3, 11], [6, 18]], '#c3a078', 4);
                for (const x of [-3, 3]) { line([[x - 2, -11], [x + 2, -7]], '#685e55', 1); line([[x + 2, -11], [x - 2, -7]], '#685e55', 1); }
                line([[3, 5], [13, -6]], '#8e8e7c', 1); circle(13, -6, 2.5, '#bc6f67');
            },
            keyboard() {
                rect(-19, -8, 38, 16, '#829395', 3);
                for (let y = -4; y <= 3; y += 6) for (let x = -14; x < 16; x += 7) if (!(x === 0 && y === -4)) rect(x, y, 5, 4, '#d6d8ca', 1);
            },
            badge() {
                line([[-4, -8], [0, -18], [5, -8]], '#78968c', 2); rect(-8, -9, 16, 21, '#eee3c6', 2); circle(-2, -2, 3, '#b8b99b');
                line([[-4, 5], [5, 5]], '#94ac9a', 2); rect(-8, -9, 16, 4, '#8ea99a', 1);
            },
            stapler() {
                rect(-12, 4, 25, 5, '#6a807b', 2); ctx.save(); ctx.rotate(-.2); rect(-12, -7, 25, 9, '#b37669', 3); ctx.restore(); rect(-10, 0, 4, 6, '#8d9a8a', 1);
            },
            overtime() {
                circle(0, 0, 11, '#b98670'); circle(0, 0, 8, '#eee4c8'); line([[0, -5], [0, 0], [5, 3]], '#64796e', 1.5);
                rect(-12, -13, 8, 4, '#a77c64', 2); rect(4, -13, 8, 4, '#a77c64', 2); line([[-6, 9], [-9, 14]], '#98735e', 3); line([[6, 9], [9, 14]], '#98735e', 3);
            },
            sock() {
                ctx.fillStyle = '#a794ae'; ctx.beginPath(); [[-7, -14], [4, -14], [4, 3], [13, 6], [13, 13], [-1, 13], [-7, 8]].forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); ctx.fill();
                line([[-6, -10], [3, -10]], '#d9c6d3', 3); line([[6, 10], [12, 10]], '#d9c6d3', 2);
            },
            remote() {
                rect(-7, -16, 14, 32, '#667d7d', 4); circle(0, -10, 2, '#c58572'); circle(0, -1, 4, '#b2c0ad');
                for (const x of [-3, 3]) for (const y of [7, 12]) circle(x, y, 1.4, '#dedbc1');
            },
            block() {
                rect(-10, -6, 20, 16, '#c88772', 2); rect(-7, -10, 5, 5, '#dcaa89', 1); rect(2, -10, 5, 5, '#dcaa89', 1); line([[-8, 1], [8, 1]], '#aa735f', 1);
            },
            duck() {
                ctx.fillStyle = '#e4c567'; ctx.beginPath(); ctx.ellipse(-2, 4, 12, 8, 0, 0, Math.PI * 2); ctx.fill(); circle(7, -6, 7, '#edcf70');
                circle(9, -8, 1.5, '#617566'); line([[12, -4], [18, -3]], '#c28f4f', 4); line([[-9, 0], [-15, -4]], '#ddbd61', 4);
            },
            pacifier() {
                ctx.fillStyle = '#bda2b5'; ctx.beginPath(); ctx.ellipse(0, 1, 11, 5, 0, 0, Math.PI * 2); ctx.fill(); circle(0, -5, 4, '#d5c6b5');
                ctx.strokeStyle = '#8c98b1'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 6, 5, 0, Math.PI * 2); ctx.stroke();
            },
            plush() {
                ctx.fillStyle = '#8ba78a'; ctx.beginPath(); ctx.ellipse(-1, 4, 11, 12, .2, 0, Math.PI * 2); ctx.fill(); circle(6, -9, 8, '#91ad8e'); circle(10, -10, 1.5, '#566f5a');
                line([[-8, 9], [-19, 10]], '#8ba78a', 7); line([[-5, 13], [-8, 19]], '#79997d', 5); line([[5, 13], [8, 19]], '#79997d', 5); line([[-5, 0], [4, 8]], '#c8d3a5', 5);
            },
            slipper() {
                ctx.fillStyle = '#8aafae'; ctx.beginPath(); ctx.ellipse(0, 0, 8, 17, -.25, 0, Math.PI * 2); ctx.fill(); rect(-7, -7, 14, 9, '#b6cbba', 4); line([[-4, 9], [4, 11]], '#6a9596', 2);
            },
            robot() {
                rect(-9, -7, 18, 21, '#90a7a5', 3); rect(-9, -18, 18, 12, '#b1bcb0', 3); circle(-4, -12, 2, '#647d79'); circle(4, -12, 2, '#647d79');
                line([[0, -18], [2, -24]], '#8a9a8e', 2); circle(2, -24, 2, '#c48c74'); line([[-10, 0], [-15, 6]], '#96a8a0', 4); line([[10, 0], [15, 6]], '#96a8a0', 4); circle(0, 3, 4, '#cabd8a');
            },
            leaf() {
                ctx.fillStyle = '#a9b779'; ctx.beginPath(); ctx.moveTo(-13, 9); ctx.quadraticCurveTo(-16, -12, 14, -13); ctx.quadraticCurveTo(15, 10, -13, 9); ctx.fill(); line([[-15, 13], [10, -9]], '#7e9a64', 2);
            },
            frisbee() {
                ctx.fillStyle = '#ce956a'; ctx.beginPath(); ctx.ellipse(0, 1, 16, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#e9c495'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, -1, 11, 4, 0, 0, Math.PI * 2); ctx.stroke();
            },
            shuttlecock() {
                ctx.fillStyle = '#e9e5cd'; ctx.beginPath(); ctx.moveTo(-5, 7); ctx.lineTo(-13, -13); ctx.lineTo(13, -13); ctx.lineTo(5, 7); ctx.closePath(); ctx.fill();
                for (const x of [-9, -3, 3, 9]) line([[x, -12], [x / 3, 5]], '#b5c0aa', 1); circle(0, 9, 5, '#b59b78');
            },
            dogbag() {
                ctx.fillStyle = '#7e9c7c'; ctx.beginPath(); ctx.moveTo(-5, -8); ctx.quadraticCurveTo(-17, 12, 0, 14); ctx.quadraticCurveTo(16, 11, 5, -8); ctx.closePath(); ctx.fill(); line([[-5, -13], [4, -7], [7, -14]], '#6d8b6c', 4);
            },
            seedbag() {
                rect(-11, -14, 22, 28, '#c8ae7b', 3); rect(-11, -14, 22, 4, '#a79067', 1); circle(1, -2, 5, '#8a9f83'); circle(6, -6, 3, '#8a9f83');
                for (const x of [-6, 0, 6]) circle(x, 8, 1.5, '#8f7853');
            },
            gnome() {
                rect(-9, 0, 18, 15, '#7b9ba0', 4); circle(0, -4, 7, '#d5af8b');
                ctx.fillStyle = '#be7f71'; ctx.beginPath(); ctx.moveTo(-9, -6); ctx.lineTo(0, -23); ctx.lineTo(9, -6); ctx.fill();
                ctx.fillStyle = '#e7dfc5'; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(0, 10); ctx.lineTo(6, 0); ctx.fill(); circle(0, -2, 3, '#d8aa86');
            },
            helmet() {
                ctx.fillStyle = '#ddbd62'; ctx.beginPath(); ctx.arc(0, 3, 14, Math.PI, Math.PI * 2); ctx.fill(); rect(-18, 2, 36, 5, '#ceb066', 3); line([[-2, -10], [2, -5], [-2, -1]], '#9b865b', 1.5);
            },
            brick() {
                rect(-17, -10, 34, 20, '#b47e64', 2); rect(-14, -8, 28, 5, '#cf9b7a', 1); for (const x of [-9, 0, 9]) rect(x - 2, -6, 4, 3, '#926c58', 1);
            },
            receipt() {
                rect(-7, -13, 14, 26, '#eee6ce', 1); for (let y = -8; y < 11; y += 5) line([[-4, y], [4, y]], '#9d9e8a', 1);
            },
            cassette() {
                rect(-14, -9, 28, 18, '#677a7e', 3); rect(-11, -6, 22, 9, '#c9c3a3', 1); circle(-6, -1, 3, '#64736e'); circle(6, -1, 3, '#64736e'); line([[-6, 12], [-13, 18], [5, 18], [8, 11]], '#75675b', 1);
            },
            vinyl() {
                circle(0, 0, 15, '#526467'); ctx.strokeStyle = '#81908a'; ctx.lineWidth = 1; for (const r of [9, 12]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke(); } circle(0, 0, 5, '#ba8d9b'); circle(0, 0, 1.5, '#dfddc4');
            },
            bubbletea() {
                // custom: emptied bubble tea, domed lid, fat straw, a few pearls left at the bottom.
                ctx.fillStyle = '#e9e1cdcc'; ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(8, -8); ctx.lineTo(6, 13); ctx.lineTo(-6, 13); ctx.closePath(); ctx.fill();
                rect(-7, 2, 13, 4, '#c9a27e', 1); for (const [x, y] of [[-3, 10], [1, 9], [3, 11], [-1, 11]]) circle(x, y, 1.7, '#4d4440');
                ctx.fillStyle = '#f2ecdc'; ctx.beginPath(); ctx.ellipse(0, -9, 9, 4, 0, Math.PI, Math.PI * 2); ctx.fill(); line([[-9, -8], [9, -8]], '#bdb39b', 2);
                line([[2, -12], [6, -21]], '#c96f68', 4);
            },
            snapback() {
                // custom: flat-brim cap, crown dented flat, a shoe print across it.
                ctx.fillStyle = '#5f6d8c'; ctx.beginPath(); ctx.moveTo(-11, 4); ctx.quadraticCurveTo(-10, -9, 1, -8); ctx.quadraticCurveTo(9, -7, 9, 4); ctx.closePath(); ctx.fill();
                rect(6, 2, 13, 4, '#46516b', 2); circle(15, 4, 1.6, '#dcc68c');
                for (const x of [-6, -2, 2]) line([[x, -5], [x + 3, 1]], '#8b93a8', 1.5);
                circle(-1, -8, 1.5, '#46516b');
            },
            spraycan() {
                // custom: empty spray can with a paint drip down the side.
                rect(-6, -10, 12, 22, '#b6bec0', 3); rect(-6, -3, 12, 8, '#d07a5d', 1); rect(-3, -14, 6, 5, '#8f9a9b', 2); rect(-1, -16, 3, 3, '#6b7676', 1);
                line([[4, 5], [4, 12]], '#d07a5d', 2); circle(4, 13, 1.6, '#d07a5d');
            },
            mic() {
                // custom: handheld mic with a dented grille and a tangled cord.
                line([[-2, 2], [-7, 15]], '#4f5658', 5); circle(1, -5, 7, '#a9b1b0');
                for (const r of [3, 6]) { ctx.strokeStyle = '#7c8685'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(1, -5, r, 0, Math.PI * 2); ctx.stroke(); }
                line([[-7, 15], [-12, 13], [-9, 9], [-14, 6]], '#3d3f40', 1.5);
            },
            deck() {
                // custom: half a skateboard deck with a jagged break and one truck still on.
                ctx.fillStyle = '#c4884f'; ctx.beginPath(); ctx.moveTo(-17, -2); ctx.quadraticCurveTo(-20, -8, -15, -7);
                ctx.lineTo(10, -4); ctx.lineTo(13, -7); ctx.lineTo(12, -2); ctx.lineTo(15, 0); ctx.lineTo(10, 2); ctx.lineTo(-15, 2); ctx.closePath(); ctx.fill();
                line([[-15, -4], [8, -2]], '#e8c38f', 1.5); line([[-14, 0], [9, 1]], '#7e5f4a', 1);
                rect(-11, 2, 10, 3, '#8e9999', 1); circle(-11, 7, 3, '#e5d9b5'); circle(-1, 7, 3, '#e5d9b5');
            },
            boombox() {
                // custom: dead boombox: two speakers, a tape door and a bent carry handle.
                rect(-17, -7, 34, 19, '#545d61', 3); line([[-11, -7], [-9, -14], [8, -15], [11, -7]], '#868f91', 2.5);
                for (const x of [-10, 10]) { circle(x, 3, 6, '#2f3537'); circle(x, 3, 2.5, '#7c8587'); }
                rect(-4, -3, 8, 6, '#a5aea6', 1); rect(-4, 6, 8, 3, '#bf6f62', 1);
            },
            sneaker() {
                // custom: retired sneaker whose sole has come unglued at the toe, flapping open.
                rect(-15, -5, 27, 13, '#98a5b4', 5); rect(-13, -10, 11, 12, '#8c8ca4', 2);
                for (let x = -3; x < 9; x += 4) line([[x, -4], [x + 2, 1]], '#efdfba', 2);
                rect(-16, 7, 18, 5, '#ddd7bd', 3);
                ctx.save(); ctx.translate(2, 10); ctx.rotate(.45); rect(0, -2, 16, 4, '#ddd7bd', 2); ctx.restore();
                ctx.fillStyle = '#4f4743'; ctx.beginPath(); ctx.moveTo(2, 8); ctx.lineTo(12, 8); ctx.lineTo(8, 14); ctx.closePath(); ctx.fill();
            },
            trashbag() {
                sack(16, '#4d5a55', '#64736c', '#3a4541');
                line([[-6, 9], [-3, 2]], '#3a4541', 1.6); line([[5, 10], [4, 3]], '#3a4541', 1.6);
            },
            citybag() {
                sack(14, '#5a93c4', '#86b5db', '#437aa9');
                rect(-6.5, -2, 13, 9, '#f5f6ee', 1.5); text('專用', 0, 5.4, 6.4, '#437aa9', 'center');
            },
            redbag() {
                // The market bag: red and white stripes, its two handles tied in a bow.
                ctx.save(); sackPath(12); ctx.fillStyle = '#f8f1e6'; ctx.fill(); ctx.clip();
                for (let x = -13; x < 13; x += 6) rect(x, -14, 3, 28, '#d9534a'); ctx.restore();
                ctx.strokeStyle = '#d9534a'; ctx.lineWidth = 2.4; for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(side * 5, -13, 4.6, 2.8, side * -.5, 0, Math.PI * 2); ctx.stroke(); } circle(0, -11, 2.4, '#b9403a');
            },
            wovenbag() {
                // Grandma's woven nylon shopping bag, red, blue and green.
                ctx.strokeStyle = '#3f6fae'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(0, -9, 7, Math.PI, Math.PI * 2); ctx.stroke();
                rect(-14, -9, 28, 23, '#c9483f', 2);
                for (const [x, w, color] of [[-10, 3, '#3f6fae'], [-5, 2, '#4c9a6b'], [-1, 2.5, '#3f6fae'], [4, 2, '#4c9a6b'], [8, 3, '#3f6fae']]) rect(x, -9, w, 23, color);
                for (let y = -5; y < 13; y += 4.5) line([[-14, y], [14, y]], '#ffffff2e', 1); rect(-14, -10, 28, 3, '#8f332e', 1);
            },
            clearbag() {
                rect(-8, -5, 7, 15, '#7fb2a2', 2); rect(1, -3, 8, 12, '#d09461', 2); rect(1, 1, 8, 4, '#f1d5ab'); rect(-3, 4, 10, 7, '#e9dfc7', 1);
                ctx.save(); ctx.globalAlpha = .55; sack(16, '#dcebea', '#ffffff', '#a9c2c3'); ctx.restore();
            },
            scrapbag() {
                sack(13, '#c9a07b', '#dfbf9d', '#a17c5c');
                line([[-6, 4], [5, 4]], '#f3ead6', 1.6); for (const x of [-3, 0, 3]) line([[x, 1], [x, 7]], '#f3ead6', 1.2); poly([[5, 4], [9, 1], [9, 7]], '#f3ead6');
                ctx.fillStyle = '#8d9a4e'; ctx.beginPath(); ctx.moveTo(-1, 12); ctx.quadraticCurveTo(3, 18, 0, 19); ctx.quadraticCurveTo(-3, 18, -1, 12); ctx.fill();
            },
            ricecooker() {
                rect(-16, -3, 5, 6, '#4a4642', 2); rect(11, -3, 5, 6, '#4a4642', 2); rect(-12, -7, 24, 19, '#cf5a4c', [3, 3, 7, 7]); rect(-12, 6, 24, 3, '#b2463b');
                ctx.fillStyle = '#d5dad6'; ctx.beginPath(); ctx.ellipse(0, -7, 13, 5, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill(); rect(-13, -8, 26, 3, '#aeb6b3', 1); circle(0, -13, 2.6, '#4a4642'); rect(-3, 1, 6, 4, '#f5ecd8', 1);
            },
            fan() {
                line([[0, 4], [0, 15]], '#b9beb8', 4); rect(-8, 13, 16, 4, '#8fa3a3', 2);
                circle(0, -3, 12.5, '#e6ebe6'); for (let i = 0; i < 3; i++) { ctx.save(); ctx.translate(0, -3); ctx.rotate(i * Math.PI * 2 / 3); ctx.fillStyle = '#6fa8bd'; ctx.beginPath(); ctx.ellipse(1.5, -6, 3.6, 5.4, .4, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
                ctx.strokeStyle = '#8fa3a3'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, -3, 12.5, 0, Math.PI * 2); ctx.stroke(); circle(0, -3, 2.6, '#d98b5f');
            },
            pomelo() {
                // Peeled in one piece, as worn on every child's head at Mid-Autumn.
                ctx.fillStyle = '#a8b85a'; ctx.beginPath(); ctx.moveTo(-12, 7); ctx.quadraticCurveTo(-11, -12, 0, -13); ctx.quadraticCurveTo(11, -12, 12, 7);
                ctx.lineTo(7, 2); ctx.lineTo(4, 9); ctx.lineTo(0, 2); ctx.lineTo(-4, 9); ctx.lineTo(-7, 2); ctx.closePath(); ctx.fill();
                line([[-11, 5], [-7, 1], [-4, 7], [0, 1], [4, 7], [7, 1], [11, 5]], '#f3e8c4', 2); circle(0, -12, 2, '#7d8a40'); for (const [x, y] of [[-5, -5], [3, -7], [6, -2]]) circle(x, y, .9, '#8c9b47');
            },
            breakfast() {
                poly([[-8, -9], [8, -9], [6, 11], [-6, 11]], '#e9d3b4'); poly([[-6.6, 4], [6.6, 4], [6, 11], [-6, 11]], '#b98a62'); rect(-9, -11, 18, 3, '#f6f1e4', 1);
                line([[3, -10], [6, -18]], '#d9534a', 2.4); circle(-2, -2, .9, '#8a5a3c'); circle(3, -2, .9, '#8a5a3c'); ctx.strokeStyle = '#8a5a3c'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.arc(.5, -.5, 2.6, .3, 2.8); ctx.stroke();
            },
            book() { rect(-11, -8, 22, 16, '#9a6e61', 2); rect(-7, -6, 18, 12, '#eee4c9', 1); rect(-11, -8, 4, 16, '#7f594e', 1); },
        };
        function trash(item, x, y, rotation) {
            ctx.save(); ctx.translate(x, y); ctx.rotate(rotation || 0);
            (ITEM_ART[item] || ITEM_ART.book)(item);
            ctx.restore();
        }
        function body(scene, item) {
            if (!visible(item.x, 48)) return;
            const inside = !scene.freeFlight && !scene.truck && scene.bins.find(bin => Math.abs(item.x - bin.x) <= bin.width / 2 - 6 && item.y >= (bin.y || 0) && item.y <= (bin.y || 0) + bin.height);
            ctx.save();
            if (inside) {
                ctx.beginPath(); ctx.rect(inside.x - inside.width / 2 + 6, 0, inside.width - 12, W.floor - (inside.y || 0) - W.binFloor); ctx.clip();
            }
            if (item.resting && root.document) {
                let cached = restingLayers.get(item);
                if (!cached || cached.item !== item.item || cached.rotation !== item.rotation) {
                    cached = { item: item.item, rotation: item.rotation, sprite: layer(-32, -32, 64, 64, () => trash(item.item, 0, 0, item.rotation)) };
                    restingLayers.set(item, cached);
                }
                blit(cached.sprite, item.x + cached.sprite.left, W.floor - item.y + cached.sprite.top);
            } else trash(item.item, item.x, W.floor - item.y, item.rotation);
            ctx.restore();
        }
        // Wind at a glance beside the thrower: a pennant outdoors, paper streamers on a stand indoors.
        // Stronger wind lifts the cloth toward horizontal and flutters it faster; calm air lets it hang.
        const FLAG_X = 150;
        function windFlag(scene, time, outdoor) {
            const sign = scene.wind < 0 ? -1 : 1, strength = R.clamp(Math.abs(scene.wind) / 60, 0, 1);
            const top = W.floor - (outdoor ? 82 : 50), droop = (1 - strength) * 1.35;
            const dx = Math.cos(droop) * sign, dy = Math.sin(droop), nx = -dy, ny = dx;
            const length = outdoor ? 30 : 24, speed = 4 + strength * 10, amplitude = 1 + strength * 3;
            const wave = (i, phase) => Math.sin(time * speed - i * 1.3 + phase) * amplitude * i / 4;
            if (outdoor) {
                line([[FLAG_X, W.floor], [FLAG_X, top - 4]], '#7d867c', 3); circle(FLAG_X, top - 5, 2.5, '#b9a26a');
                const along = i => [FLAG_X + dx * length * i / 4, top + dy * length * i / 4];
                ctx.fillStyle = '#d98b5f'; ctx.beginPath(); ctx.moveTo(FLAG_X, top);
                for (let i = 1; i <= 4; i++) { const [x, y] = along(i), half = 7 * (1 - i / 4); ctx.lineTo(x + nx * (wave(i, 0) - half), y + ny * (wave(i, 0) - half)); }
                for (let i = 3; i >= 0; i--) { const [x, y] = along(i), half = 7 * (1 - i / 4); ctx.lineTo(x + nx * (wave(i, 0) + half), y + ny * (wave(i, 0) + half)); }
                ctx.closePath(); ctx.fill();
            } else {
                rect(FLAG_X - 7, W.floor - 4, 14, 4, '#a89a83', 2); line([[FLAG_X, W.floor - 3], [FLAG_X, top]], '#a89a83', 2);
                for (const [offset, phase, color] of [[-3, 0, '#c9a46e'], [0, 2, '#7fa894'], [3, 4, '#d28c6c']]) {
                    const points = [];
                    for (let i = 0; i <= 4; i++) points.push([FLAG_X + dx * length * i / 4 + nx * (wave(i, phase) + offset), top + dy * length * i / 4 + ny * (wave(i, phase) + offset)]);
                    line(points, color, 3);
                }
            }
        }
        // A translucent swaying funnel with spinning rings, dust kicked up at its base.
        function drawTornado(scene, time) {
            const funnel = R.tornadoAt(scene, time);
            if (!funnel || !visible(funnel.x, funnel.top + 30)) return;
            const ground = W.floor, color = layout.outdoor ? '#5f665f' : '#8c806e', rings = 16;
            const at = f => ({ x: funnel.x + Math.sin(time * 2.4 + f * 8.8) * 7 * f, y: ground - funnel.height * f, half: funnel.base + (funnel.top - funnel.base) * f });
            ctx.save(); ctx.fillStyle = color;
            ctx.globalAlpha = .25; ctx.beginPath(); ctx.ellipse(funnel.x, ground - 2, funnel.base * 3.4, 7, 0, 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = .2; ctx.beginPath();
            for (let i = 0; i <= rings; i++) { const p = at(i / rings); i ? ctx.lineTo(p.x - p.half, p.y) : ctx.moveTo(p.x - p.half, p.y); }
            for (let i = rings; i >= 0; i--) { const p = at(i / rings); ctx.lineTo(p.x + p.half, p.y); }
            ctx.closePath(); ctx.fill();
            ctx.globalAlpha = .6; ctx.strokeStyle = color; ctx.lineWidth = 2.5;
            for (let i = 1; i <= rings; i++) {
                const f = i / rings, p = at(f), spin = (time * 4 + i * .7) % (Math.PI * 2);
                ctx.beginPath(); ctx.ellipse(p.x, p.y, p.half, 2.5 + 4 * f, 0, spin, spin + Math.PI * 1.3); ctx.stroke();
            }
            ctx.restore();
        }
        const CARRIED_PROPS = new Set(['files', 'cart', 'umbrella', 'planks', 'wheelbarrow']);
        function overview(model, boxes) {
            const y = W.height, width = frameWidth(), scale = width / Math.max(worldWidth, width);
            rect(0, y, width, overviewHeight, '#e7e9da');
            const x = cameraX * scale;
            rect(x + 1, y + 5, width * scale - 2, 40, '#9fbdae35', 5);
            ctx.strokeStyle = '#688f7f88'; ctx.lineWidth = 1;
            ctx.strokeRect(x + 1, y + 5, width * scale - 2, 40);
            const drawRuler = () => {
                line([[12, y + 38], [width - 12, y + 38]], '#93a697', 2);
                for (let distance = 0; distance <= worldWidth - W.launchX; distance += worldWidth > W.width ? 400 : 200) {
                    const tick = (W.launchX + distance) * scale;
                    line([[tick, y + 44], [tick, y + 49]], '#95a899', 1);
                    text(String(distance), tick, y + 63, 14, '#71877a', 'center');
                }
            };
            if (root.document) {
                if (!ruler) ruler = layer(0, y + 36, width, overviewHeight - 36, drawRuler);
                blit(ruler);
            } else drawRuler();
            for (const p of model.debris) circle(p.x * scale, y + 37 - Math.min(24, p.y * .05), 2.5, '#8a9280');
            if (model.trail && model.trail.length) line(model.trail.map(p => [p.x * scale, y + 37 - R.clamp(p.y * .05, 0, 24)]), '#4b8b7790', 2);
            circle(W.launchX * scale, y + 37, 5, '#3e8c7b');
            const funnel = R.tornadoAt(model.scene, model.time);
            if (funnel) circle(funnel.x * scale, y + 24, 5, '#6f746d');
            // Every person and animal gets a dot; carried props do not. Flyers sit on the top row.
            for (const box of boxes) {
                if (CARRIED_PROPS.has(box.id)) continue;
                circle(box.x * scale, y + (box.y > 100 ? 12 : 33), box.id === 'cleaner' ? 5 : 4, box.id === 'cleaner' ? '#478aa0' : '#8e9b9b');
            }
            if (layout.truck && !qa) street.mini(model.scene, model.time, scale, y + 38);
            else for (const b of model.scene.bins) {
                const bx = b.x * scale, color = b.id === 'large' ? '#3c8f7d' : '#bf7955';
                const arena = model.scene.scene === 'arena';
                // Separate the dense arena targets into three rows, including stacked bins at the same x.
                const by = arena ? y + ((b.y || 0) >= 220 ? 3 : b.y ? 16 : 29) : y + 23 - (b.y || 0) * .06;
                rect(bx - b.width * scale / 2, by, b.width * scale, arena ? 10 : 15, color + '55', 3);
                text(String(b.points), bx, arena ? by + 9 : by - 4, arena ? 14 : 19, color, 'center');
            }
            if (model.ball) circle(R.clamp(model.ball.x * scale, 5, width - 5), y + 37 - R.clamp(model.ball.y * .05, 0, 24), 5, '#f4b24a');
        }
        // Feedback effects from fx.js (world coordinates, y up from the floor). Confetti and dust use fixed
        // per-piece numbers, so a given effect always looks the same at the same age.
        const CONFETTI = ['#e0a13c', '#d0574a', '#3f8f7c', '#6c86c4', '#f0d36b', '#b36fa0'];
        const POP = { 0: '#b0622e', 1: '#2b6958', 2: '#c27a2c', 3: '#c8463b' };
        function drawEffects(effects, time, still, width) {
            for (const effect of effects) {
                const age = time - effect.t;
                if (age < 0) continue;
                if (effect.kind === 'confetti') {
                    const count = still ? Math.min(6, effect.count) : effect.count;
                    if (age > 1.6) continue;
                    ctx.save(); ctx.globalAlpha = Math.min(1, (1.6 - age) / .5);
                    for (let i = 0; i < count; i++) {
                        const spread = ((i * 37) % 100 / 100 - .5) * 2, lift = 260 + (i * 53) % 140;
                        const vx = spread * (90 + effect.spread * 1.5), x = effect.x + spread * effect.spread * .6 + vx * age;
                        const y = effect.y + lift * age - 380 * age * age;
                        if (y < -10) continue;
                        ctx.save(); ctx.translate(x, W.floor - y); ctx.rotate(age * (6 + i % 5) * (i % 2 ? 1 : -1));
                        ctx.fillStyle = CONFETTI[i % CONFETTI.length]; ctx.fillRect(-4.5, -2, 9, 4); ctx.restore();
                    }
                    ctx.restore();
                } else if (effect.kind === 'pop') {
                    const life = effect.life || 1.4;
                    if (age > life) continue;
                    const grow = age < .14 ? .5 + age / .14 * .8 : 1.3 - Math.min(.3, (age - .14) * 1.5), size = (effect.tier === 3 ? 44 : effect.tier === 2 ? 36 : 30) * (still ? 1 : grow);
                    const x = R.clamp(effect.x, cameraX + 50, cameraX + width - 50), y = W.floor - effect.y - age * 18;
                    ctx.save(); ctx.globalAlpha = Math.min(1, (life - age) / .4);
                    ctx.font = '800 ' + size.toFixed(1) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
                    ctx.lineWidth = 5; ctx.strokeStyle = '#fffaf0'; ctx.strokeText(effect.text, x, y);
                    ctx.fillStyle = POP[effect.tier] || POP[1]; ctx.fillText(effect.text, x, y); ctx.restore();
                } else if (effect.kind === 'blast') {
                    // The blow that shoves the truck: a jagged burst where the trash went in, over in a blink.
                    if (age > .34 || still) continue;
                    const k = age / .34, reach = 60 + 95 * (1 - (1 - k) ** 3);
                    ctx.save(); ctx.globalAlpha = 1 - k * k; ctx.translate(effect.x, W.floor - effect.y); ctx.scale(1.15, 1);
                    for (const [size, color] of [[1, '#ffb43a'], [.68, '#ffe08a'], [.38, '#fffbe8']]) {
                        ctx.fillStyle = color; ctx.beginPath();
                        for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, r = reach * size * (i % 2 ? .62 : 1 - i % 3 * .1); ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
                        ctx.closePath(); ctx.fill();
                    }
                    ctx.restore();
                } else if (effect.kind === 'flash') {
                    if (age > .5 || still) continue;
                    ctx.save(); ctx.globalAlpha = 1 - age / .5; ctx.strokeStyle = '#f4d27a'; ctx.lineWidth = 6 * (1 - age / .5) + 1;
                    ctx.beginPath(); ctx.arc(effect.x, W.floor - effect.y, 14 + age * 160, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
                } else if (effect.kind === 'dust') {
                    if (age > .55) continue;
                    ctx.save(); ctx.globalAlpha = .75 * (1 - age / .55); ctx.fillStyle = '#a28d6a';
                    const n = Math.max(2, Math.round(3 + effect.size * 3));
                    for (let i = 0; i < n; i++) {
                        const side = i / (n - 1) - .5, r = (3 + effect.size * 4) * (.6 + age * 2.2);
                        ctx.beginPath(); ctx.arc(effect.x + side * (18 + effect.size * 30) * (.4 + age * 1.6), W.floor - 2 - (4 + i % 2 * 5) * effect.size * age * 3, r, 0, Math.PI * 2); ctx.fill();
                    }
                    ctx.restore();
                } else if (effect.kind === 'feathers') {
                    if (age > 1.8) continue;
                    ctx.save(); ctx.globalAlpha = Math.min(1, (1.8 - age) / .5);
                    for (let i = 0; i < 10; i++) {
                        const out = ((i * 47) % 100 / 100 - .5) * 2, burst = 1 - Math.exp(-age * 6);
                        const fx = effect.x + out * 34 * burst + Math.sin(age * 4 + i) * 6 * age, fy = effect.y + (8 + i % 3 * 6) * burst - 22 * age * age - 10 * age;
                        ctx.save(); ctx.translate(fx, W.floor - fy); ctx.rotate(Math.sin(age * 5 + i * 1.7) * .9 + i);
                        // A soft feather: a leaf shape, fuller on one side, no hard outline.
                        ctx.fillStyle = effect.colors[i % effect.colors.length]; ctx.beginPath(); ctx.moveTo(-8, 0);
                        ctx.quadraticCurveTo(-2, -4.2, 8, -.6); ctx.quadraticCurveTo(0, 2.6, -8, 0); ctx.fill(); ctx.restore();
                    }
                    ctx.restore();
                } else if (effect.kind === 'spark') {
                    if (age > .2) continue;
                    ctx.save(); ctx.globalAlpha = 1 - age / .2;
                    for (let i = 0; i < 5; i++) {
                        const a = i / 5 * Math.PI * 2 + .3, r0 = 6 + age * 40, r1 = r0 + 7;
                        line([[effect.x + Math.cos(a) * r0, W.floor - effect.y - Math.sin(a) * r0], [effect.x + Math.cos(a) * r1, W.floor - effect.y - Math.sin(a) * r1]], '#f6d778', 2);
                    }
                    ctx.restore();
                }
            }
        }
        // A picture depends on the model and the camera, never on the picture before it: nothing one frame sets
        // (line ends, fonts, colours) is left for the next.
        function render(model) { ctx.save(); try { paint(model); } finally { ctx.restore(); } }
        function paint(model) {
            model = interpolate(model);
            const scene = model.scene;
            if (!scene) return;
            if (qa !== !!model.qa || worldWidth !== R.fieldWidth(scene) || layout !== R.SCENES[scene.scene]) { qa = !!model.qa; worldWidth = R.fieldWidth(scene); layout = R.SCENES[scene.scene]; fit(); }
            const width = track(model);
            const height = frameHeight();
            const boxes = R.obstacles(scene, model.time);
            // The height is not a whole number of pixels, so what is drawn covers the last row only partly; without a
            // blank start that row would keep a rest of the frames before.
            ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#e7e9da'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.restore();
            ctx.save(); ctx.beginPath(); ctx.rect(0, 0, width, height); ctx.clip(); ctx.translate(-cameraX, -cameraY);
            const effects = model.effects || [], still = !!reduceMotion?.matches;
            // Screen shake (heavy landings, top-bin baskets) and bin wobble, both decaying; none with reduced motion.
            const wobble = {};
            if (!still) for (const effect of effects) {
                const age = model.time - effect.t, left = effect.duration ? 1 - age / effect.duration : 0;
                if (left <= 0) continue;
                if (effect.kind === 'shake') ctx.translate(Math.sin(age * 90) * effect.amp * left, Math.cos(age * 77) * effect.amp * left * .6);
                if (effect.kind === 'wobble') wobble[effect.bin] = (wobble[effect.bin] || 0) + Math.sin(age * 38) * effect.amp * left;
            }
            const binDraw = (b, front, contents) => {
                if (!wobble[b.id]) { drawBin(b, front, contents); return; }
                ctx.save(); ctx.translate(wobble[b.id], 0); drawBin(b, front, contents); ctx.restore();
            };
            const chase = !!layout.truck;
            rect(cameraX, cameraY, width, height, !layout.outdoor ? '#efe6d9' : '#d7e9e5');
            if (chase) street.drawStreet(scene, model.time, cameraX, cameraY, width, height);
            else drawBackground(scene);
            const rain = model.visualRain == null ? scene.rain : model.visualRain;
            if (rain) { ctx.fillStyle = '#6c8d9e22'; ctx.globalAlpha = rain / 1.6; ctx.fillRect(cameraX, cameraY, width, height); ctx.globalAlpha = 1; }
            if (Math.abs(scene.wind) > 1) {
                // Streak speed and length stop growing past gale force; a hurricane reads through the flag and rain.
                const magnitude = Math.min(Math.abs(scene.wind), 160), direction = Math.sign(scene.wind);
                ctx.save(); ctx.globalAlpha = .10 + Math.min(magnitude, 100) / 700;
                for (let i = 0; i < Math.min(15, Math.ceil(magnitude / 15) * worldWidth / W.width); i++) {
                    const wrap = worldWidth + 140;
                    const x = ((model.time * (35 + magnitude * 1.5) * direction + i * 227) % wrap + wrap) % wrap - 70;
                    const y = 94 + i * 47, end = x + direction * (18 + magnitude * .6);
                    ctx.save(); ctx.translate(end, y); ctx.scale(direction, 1);
                    ctx.beginPath(); ctx.moveTo(-Math.abs(end - x), 0); ctx.lineTo(0, 0);
                    ctx.bezierCurveTo(13, 0, 13, -12, 5, -12); ctx.bezierCurveTo(0, -12, -1, -8, 2, -7);
                    ctx.strokeStyle = '#386b62'; ctx.lineWidth = 1.8; ctx.stroke(); ctx.restore();
                }
                ctx.restore();
            }
            if (model.ghost && model.ghost.length > 1) {
                ctx.setLineDash([7, 5]); line(model.ghost.map(p => [p.x, W.floor - p.y]), model.qa ? '#c9853ed0' : '#527c7370', 2); ctx.setLineDash([]);
            }
            if (model.reference) {
                ctx.setLineDash([2, 7]); line(model.reference.map(p => [p.x, W.floor - p.y]), '#467eafb0', 2); ctx.setLineDash([]);
            }
            if (!model.qa && !chase && visible(FLAG_X, 40)) windFlag(scene, model.time, layout.outdoor);
            drawTornado(scene, model.time);
            if (chase) { if (!model.qa) street.drawTraffic(scene, model.time, still, model.aiming || !!model.ball); street.drawBack(scene, model.time, effects, still); }
            else scene.bins.forEach(b => binDraw(b, false));
            if (model.players === 2 && visible(22, 80)) {
                ctx.save(); ctx.translate(22, W.floor); ctx.scale(.78, .78); ctx.translate(-22, -W.floor);
                drawWaitingPlayer({ x: 22, player: 1 - model.active, waiting: true, role: scene.thrower }, model.time); ctx.restore();
                text(model.playerLabels[1 - model.active], 23, W.floor + 27, 14, '#38564d', 'center');
            }
            const throwerLook = LOOKS[scene.thrower] || LOOKS.walker, pose = throwingPose(model, throwerLook);
            const heldX = W.launchX + pose.hold[0], heldY = W.floor - (scene.launchY || layout.launchY) + pose.hold[1];
            if (model.aiming) pose.drawHeld = !pose.knot ? () => trash(scene.item, heldX, heldY, -.3) : () => {
                ctx.save(); ctx.translate(heldX + pose.knot[0], heldY + pose.knot[1]); ctx.rotate(pose.sway); trash(scene.item, -pose.knot[0], -pose.knot[1], 0); ctx.restore();
            };
            if (visible(73, 100)) {
                const stand = throwerStand(scene.thrower, scene.launchY || layout.launchY);
                person({ x: stand.x, player: model.active, role: scene.thrower }, model.time, pose);
                text(model.playerLabels[model.active], 73, W.floor + 27, 15, model.active ? '#47638b' : '#2e6657', 'center');
            }
            if (model.aiming && visible(W.launchX, 80)) {
                const angle = model.angle * Math.PI / 180;
                const launchY = scene.launchY || layout.launchY;
                // The aim line starts at the object's edge, so it never crosses the object or the gripping hand.
                const edge = (R.ITEMS[scene.item] || { radius: 10 }).radius + 6;
                if (root.TrashTossAim && !qa) root.TrashTossAim.draw(ctx, { x: heldX, y: heldY, angle: model.angle, edge, power: model.power || 0, charging: model.charging, truck: !!scene.truck,
                    time: model.time, u: R.clamp(.92 / shownScale, 1, 1.6) });
                else { ctx.setLineDash([5, 7]); line([[heldX + Math.cos(angle) * edge, heldY - Math.sin(angle) * edge], [heldX + Math.cos(angle) * (edge + 60), heldY - Math.sin(angle) * (edge + 60)]], '#315d51', 2); ctx.setLineDash([]); }
                if (!visible(73, 100)) trash(scene.item, heldX, heldY, -.3);
            }
            // The road moves on under a finished throw, so on the truck map its path goes with the flight.
            if (model.trail && (!chase || model.ball || model.qa)) line(model.trail.map(p => [p.x, W.floor - p.y]), model.qa ? '#2f8570d9' : '#ffffff99', 2);
            for (const scrap of model.debris) if (chase && scrap.caughtAt != null) street.drawSwallowed(scrap, model.time); else body(scene, scrap);
            if (model.ball) {
                // Just after release the object leaves from the hand, which the wind-up had moved; the offset
                // fades to zero within .12 s (pose.hold), after which this is exactly the physics position.
                const b = model.ball.age < .2 && (pose.hold[0] || pose.hold[1])
                    ? Object.assign({}, model.ball, { x: model.ball.x + pose.hold[0], y: model.ball.y - pose.hold[1] }) : model.ball;
                ctx.fillStyle = '#34544822'; ctx.beginPath(); ctx.ellipse(b.x, W.floor + 3, Math.max(3, 11 - b.y / 80), 3, 0, 0, Math.PI * 2); ctx.fill();
                body(scene, b);
                if (b.y > W.floor - cameraY - 18) {
                    const x = R.clamp(b.x, cameraX + 18, cameraX + width - 18);
                    line([[x - 5, cameraY + 25], [x, cameraY + 18], [x + 5, cameraY + 25]], '#31594c', 3);
                    trash(b.item, x, cameraY + 40, b.rotation);
                }
            }
            if (chase) {
                street.drawFront(scene, model.time, effects, still, qa ? null : model.ball ? model.ball.power : model.aiming ? model.charging ? model.power : 0 : null, model.angle);
                if (!qa) { street.drawSpills(scene, model.time, still, cameraX, cameraY, width); if (model.aiming) street.drawSign(scene, model.time, cameraX, width); }
            }
            else scene.bins.forEach(b => binDraw(b, true, model.binContents[b.id]));
            // Actors occupy one foreground layer, never between the bin's back and front.
            // In rain the walker holds the umbrella up with the far hand (both other hands stay on the cart).
            const umbrellaUp = boxes.some(box => box.id === 'umbrella'), walkerBox = boxes.find(box => box.id === 'walker');
            // Hit reactions (fx.js): the one struck reacts; a carried prop jolts with its carrier.
            const reactions = model.reactions || {}, carrier = {};
            for (const actor of layout.actors) if (actor.follow) carrier[actor.id] = actor.follow;
            boxes.forEach(box => {
                if (!visible(box.x, box.width / 2 + 80)) return;
                ctx.save(); if (box.id === 'umbrella') ctx.globalAlpha = Math.min(1, rain / .22);
                const extra = {}, age = reactions[carrier[box.id] || box.id];
                if (age != null) { if (carrier[box.id]) extra.jolt = age; else extra.react = age; }
                if (umbrellaUp && box.id === 'walker') extra.umbrella = true;
                if (box.id === 'umbrella' && walkerBox) extra.holder = walkerBox.direction || 1;
                obstacle(Object.keys(extra).length ? Object.assign({}, box, extra) : box, model.time); ctx.restore();
            });
            drawEffects(effects, model.time, still, width);
            for (const event of model.feedback || []) {
                const age = model.time - event.time;
                ctx.save(); ctx.globalAlpha = Math.max(0, 1 - age / 1.5);
                text('−5', event.x, W.floor - event.y - 35 - age * 28, 32, '#a05043', 'center'); ctx.restore();
            }
            if (rain) {
                const count = Math.round(35 * rain), drift = R.clamp(scene.wind, -160, 160);
                for (let i = 0; i < count; i++) {
                    const x = cameraX + ((i * 103 + model.time * (40 + drift * 2)) % width + width) % width;
                    const y = cameraY + (i * 79 + model.time * 480) % height;
                    line([[x, y], [x + drift * .15 + 3, y + 14]], '#6e95a75c', 1.5);
                }
            }
            ctx.restore();
            if (!qa) overview(model, boxes);
        }
        // rig: the skeleton solver, for tools/trash-toss/rig-check.js (bone lengths, bend sides, hands on targets).
        const rig = { BONES, ELBOW, KNEE, roles: Object.keys(LOOKS), skeleton, throwingPose: (model, role) => throwingPose(model, LOOKS[role] || LOOKS.walker) };
        if (root.TrashTossStreet) street = root.TrashTossStreet.create({ get ctx() { return ctx; }, get scale() { return pixelScale; }, rect, line, circle, poly, text, shade, layer, blit, person, trash });
        fit(); return { fit, setSpace, aimAt, away, inOverview, render, follow, beginPan, panBy, canPan: cameraEnabled, isPortrait: () => portrait, sweep, skipSweep, sweeping, rig };
    }
    root.TrashTossView = { create };
})(window);
