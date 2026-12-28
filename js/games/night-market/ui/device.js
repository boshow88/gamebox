'use strict';
// The only place that decides whether this is an iPhone or iPad. All iOS browsers (Firefox, Chrome) run
// on Safari's engine, so they count too. What is done for them: docs/night-market/engineering/iphone.md
const NightDevice=Object.freeze({
    ios:/iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1)   // an iPad, or "request desktop site"
});
