/* The recap's share picture: a 1080 × 1350 PNG drawn from GameBoxRecapStory's `card`. */
(function () {
    'use strict';
    var W = 1080, H = 1350, PAD = 84, FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans TC", "Microsoft JhengHei", sans-serif';

    function draw(card, colors, host) {
        var canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
        var g = canvas.getContext('2d'), room = W - PAD * 2;
        function font(size, weight) { g.font = weight + ' ' + size + 'px ' + FONT; }
        // Largest size that keeps `text` on one line.
        function fit(text, size, weight, width) { do { font(size, weight); size -= 4; } while (size > 30 && g.measureText(text).width > width); }
        function lines(text, width) {
            var out = [''];
            (text.match(/[A-Za-z0-9’'.,-]+\s*|[\s\S]/g) || []).forEach(function (part) {
                var last = out[out.length - 1];
                if (last && g.measureText(last + part.trim()).width > width) out.push(part); else out[out.length - 1] = last + part;
            });
            return out;
        }
        g.fillStyle = colors.bg; g.fillRect(0, 0, W, H);
        g.fillStyle = colors.ink; g.textBaseline = 'alphabetic';
        font(46, 800); g.fillText('GameBox', PAD, 130);
        g.textAlign = 'right'; g.fillText(card.heading, W - PAD, 130); g.textAlign = 'left';

        var icon = card.game && window.GameBoxStatsModel.GAMES.filter(function (x) { return x.id === card.game; })[0];
        var y = 330;
        g.save(); g.beginPath(); g.roundRect(PAD, 220, 200, 200, 52); g.fill();
        g.strokeStyle = colors.bg; g.fillStyle = colors.bg;
        var done = Promise.resolve();
        if (!icon) { g.textAlign = 'center'; font(140, 900); g.fillText('?', PAD + 100, 370); }
        else done = new Promise(function (resolve) {
            var svg = window.GameBoxStatsModel.iconSvg(icon.icon).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
                .replace('width="1em" height="1em"', 'width="120" height="120"').replace(/currentColor/g, colors.bg);
            var image = new Image();
            image.onload = function () { g.drawImage(image, PAD + 40, 260, 120, 120); resolve(); }; image.onerror = resolve;
            image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        });
        g.restore(); g.fillStyle = colors.ink;
        if (card.gameLabel) { fit(card.gameLabel, 54, 700, room - 240); g.fillText(card.gameLabel, PAD + 240, y + 10); }

        y = 540;
        if (card.name) { fit(card.name, 52, 600, room); g.fillText(card.name, PAD, y); y += 34; }
        font(124, 900);
        var award = lines(card.award, room), size = 124;
        while (award.length > 2 && size > 60) { size -= 8; font(size, 900); award = lines(card.award, room); }
        award.forEach(function (line) { y += size * 1.12; g.fillText(line.trim(), PAD, y); });
        fit(card.type, 56, 700, room); g.fillText(card.type, PAD, y + 100);

        if (card.stats.length) {
            g.fillRect(PAD, 966, room, 6);
            // Every number is the same size with its units small beside it ("123 小時 45 分鐘");
            // a column is as wide as what it holds, and the room left over is shared out.
            var big = 88, columns;
            do {
                big -= 4;
                columns = card.stats.map(function (stat) {
                    var x = 0, parts = (stat.value.match(/[\d.,]+|[^\d.,\s]+/g) || []).map(function (text, i) {
                        var unit = !/\d/.test(text), part = { text: text, size: unit ? big / 2 : big, weight: unit ? 800 : 900 };
                        if (i) x += big * (unit ? .1 : .2);
                        font(part.size, part.weight); part.x = x; x += g.measureText(text).width;
                        return part;
                    });
                    font(38, 600);
                    return { label: stat.label, parts: parts, width: Math.max(x, g.measureText(stat.label).width) };
                });
                var free = room - columns.reduce(function (sum, column) { return sum + column.width; }, 0);
            } while (big > 48 && free < 48 * (columns.length - 1));
            var left = PAD;
            columns.forEach(function (column) {
                column.parts.forEach(function (part) { font(part.size, part.weight); g.fillText(part.text, left + part.x, 1078); });
                font(38, 600); g.fillText(column.label, left, 1132);
                left += column.width + free / columns.length;
            });
        }
        fit(host, 44, 800, room); g.fillText(host, PAD, H - 62);
        g.textAlign = 'left'; fit(card.call, 42, 600, room); g.fillText(card.call, PAD, H - 122);
        return done.then(function () { return canvas; });
    }
    // -> Promise<{ url, file }>
    function make(card, colors, host) {
        return draw(card, colors, host).then(function (canvas) {
            return new Promise(function (resolve, reject) {
                canvas.toBlob(function (blob) {
                    if (!blob) { reject(new Error('recap/image')); return; }
                    resolve({ url: URL.createObjectURL(blob), file: new File([blob], 'gamebox-' + window.GameBoxRecap.YEAR + '-recap.png', { type: 'image/png' }) });
                }, 'image/png');
            });
        });
    }
    window.GameBoxRecapCard = { make: make };
})();
