'use strict';
// The one stand-in for the arcade shell (ArcadeCommon.shell.create), for checks that run a game's
// code in Node without a page. It has every method the real one has; a check overrides what
// it looks at: shellStub({ isPlaying: () => true }).
// tools/ci/check-rules.mjs compares this list with js/arcade.js, so a method added there
// cannot be missing here.
const nothing = () => {};
module.exports = function shellStub(own = {}) {
    const shell = {
        state: 'idle', asking: false,
        keyboard: { isDown: () => false, onPress() { return this; }, setEnabled: nothing, clear: nothing, destroy: nothing },
        isPlaying: () => shell.state === 'playing',
        startAnalytics: nothing, finishAnalytics: nothing,
        start: nothing, pause: nothing, resume: nothing, togglePause: nothing,
        requestRestart: action => { if (action) action(); },   // the question itself: tools/restart-browser-check.js
        gameOver: nothing, goIdle: nothing,
        refreshBest: nothing, refreshOverlay: nothing, syncButtons: nothing,
    };
    return Object.assign(shell, own);
};
