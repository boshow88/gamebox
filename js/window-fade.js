/* The fade of a closing window (<dialog>) in Safari and Firefox.
   css/page-transition.css fades every window in and out. Those two browsers do the first half
   only: a window that closes leaves the top layer at once (they have no `overlay` in CSS yet),
   gone before it could fade. Here it stays until it has. To the page it is closed from the start.
   Every page loads this file beside that stylesheet (tools/ci/pages-check.mjs). It does nothing
   where `overlay` works, and can be deleted once Safari and Firefox have it. */
(function () {
    'use strict';
    if (!window.HTMLDialogElement || !window.CSS || CSS.supports('overlay', 'auto')) return;
    var proto = HTMLDialogElement.prototype, showModal = proto.showModal, close = proto.close;
    var isOpen = Object.getOwnPropertyDescriptor(proto, 'open'), leaving = new Map(), known = new WeakSet();

    function finish(dialog) {
        var answer = leaving.get(dialog);
        if (!answer) return;
        leaving.delete(dialog);
        dialog.classList.remove('window-leaving');
        close.apply(dialog, answer);
    }
    proto.close = function () {
        if (leaving.has(this)) return;
        var dialog = this, fades = [];
        if (isOpen.get.call(dialog) && dialog.matches(':modal')) {
            dialog.classList.add('window-leaving');
            fades = dialog.getAnimations().filter(function (a) { return a.effect.getComputedTiming().endTime !== Infinity; });
        }
        leaving.set(dialog, arguments);
        if (!fades.length) { finish(dialog); return; }
        Promise.allSettled(fades.map(function (a) { return a.finished; })).then(function () { finish(dialog); });
    };
    proto.showModal = function () {
        finish(this);      // opened again while it still fades
        if (!known.has(this)) {
            known.add(this);
            // Escape: the browser would close it by itself, at once.
            this.addEventListener('cancel', function (event) {
                if (event.target !== this || event.defaultPrevented) return;
                event.preventDefault(); this.close();
            });
        }
        return showModal.call(this);
    };
    Object.defineProperty(proto, 'open', { configurable: true, enumerable: true, set: isOpen.set,
        get: function () { return isOpen.get.call(this) && !leaving.has(this); } });
})();
