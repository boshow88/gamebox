'use strict';
// One page in headless Chrome for every Night Market tool: tools/helpers/chrome.js, with the
// game's own page mode. Servers and the held animation clock: perf/lib.js and traffic/light-page.js.
const shared=require('../helpers/chrome.js');
module.exports={CHROME:shared.CHROME,
    openChrome:({flags=[],...options}={})=>shared.openChrome({graphics:'angle',...options,flags:['--hide-scrollbars',...flags]})};
