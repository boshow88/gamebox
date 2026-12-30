/* One number of dots: the board, the wheel and the comparison after a round (js/games/impressions/quantity-groups-view.js
 * has the boards of several groups). It never decides which question or phase it is: the page tells it. */
(function () {
    'use strict';
    window.ImpressionsQuantityView = { create: function (options) {
        var root = options.root, AC = window.ArcadeCommon, t = AC.i18n.t, Quantity = window.ImpressionsQuantity;
        var wheel = null, maximum = null, poolKey = null, pool = null;
        function get(id) { return root.querySelector('#impressions-' + id); }
        function text(element, value) { if (element.textContent !== value) element.textContent = value; }
        function dots(id) { return window.ImpressionsDots.create(get(id)); }
        var preview = dots('dot-preview'), target = dots('target-dots'), answer = dots('answer-dots');
        function dotsOf(question, quantity) {
            var key = question.seed + ':' + JSON.stringify(quantity.generation);
            if (poolKey !== key) { poolKey = key; pool = Quantity.createPool(question.seed, quantity.generation); }
            return pool;
        }
        function board(dot, question, quantity, label, count) { dot.setPool(dotsOf(question, quantity), quantity.generation.dotRadius, t(label)); dot.setCount(count); }
        function wheelFor(quantity) {
            var most = quantity.generation.poolSize;
            if (!wheel) wheel = window.ImpressionsWheel.create({ element: get('wheel-quantity'), channel: '#', label: t('impressionsCount'),
                value: quantity.initialAnswer, min: 0, max: most, pixelsPerUnit: 0.75, wheelPixelsPerUnit: 3, pageStep: 25, disabled: true,
                canChange: options.canChange, onChange: options.onChange });
            if (maximum !== most) { wheel.setRange(0, most); maximum = most; }
            return wheel;
        }
        function clearComparison() { target.clear(); answer.clear(); text(get('target-count'), ''); text(get('answer-count'), ''); }
        // `state`: { phase, question, quantity (its settings), draft, active, watching }.
        function show(state) {
            var phase = state.phase, question = state.question, quantity = state.quantity;
            wheelFor(quantity).setDisabled(phase !== 'answer'); wheel.setLabel(t('impressionsCount'));
            get('quantity-cover').hidden = phase === 'answer' || phase === 'results' || phase === 'waiting' && state.active;
            get('dot-cover').hidden = ['memorize', 'answer', 'waiting', 'results'].includes(phase);
            text(get('dot-note'), t(phase === 'prepare' ? 'impressionsQuantityPrepareMessage' : 'impressionsQuantityIdleMessage'));
            text(get('quantity-note'), t(state.watching ? 'impressionsWatching' : phase === 'memorize' ? 'impressionsMemorizeCover' : 'impressionsPrepareCover'));
            text(get('quantity-range'), '0 — ' + quantity.generation.poolSize);
            if (question && phase === 'memorize') board(preview, question, quantity, 'impressionsQuantityMemorizeTitle', question.target);
            else if (question && (phase === 'answer' || phase === 'waiting')) paint(question, quantity, state.draft);
            else preview.clear();
        }
        function paint(question, quantity, draft) { board(preview, question, quantity, 'impressionsQuantityAnswerTitle', draft); }
        function compare(question, quantity, given) {
            board(target, question, quantity, 'impressionsOriginalQuantity', question.target);
            board(answer, question, quantity, 'impressionsYourQuantity', given === null ? 0 : given);
            text(get('target-count'), String(question.target)); text(get('answer-count'), given === null ? '—' : String(given));
        }
        return { show: show, hide: function () { preview.clear(); if (wheel) wheel.setDisabled(true); }, paint: paint, compare: compare, clearComparison: clearComparison,
            setValue: function (quantity, value) { wheelFor(quantity).setValue(value); }, focus: function () { wheel.focus(); }, destroy: function () { if (wheel) wheel.destroy(); } };
    } };
})();
