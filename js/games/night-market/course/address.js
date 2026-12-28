'use strict';
// What an address means, before anything else runs: which switches a short address stands for.
// The page opens every address through here, and so do the Node tools, so a new default is written
// once, in HOME. Loaded first by night-market-3d.html (no DOM, no other script needed).
//
//   NightAddress.open('?lab=live&home=1')  →  {search, params, home, menu}
//     search  the full address; the page shows it in the address bar, tape.js and trials.js read it there
//     params  the same as URLSearchParams
//     home    the installable entry players use
//   NightAddress.player(search)            the same for the published page, plus
//     records whether a run there counts as a score
//   Scripts read the full address with  globalThis.NightPlayer?.search??location.search
//     menu    an old trial bookmark that belongs to the lab menu (night-lab.html)
//
// Rules, in this order. A switch spelled out in the address always wins.
//   1 nothing at all          the current map
//   2 lab=live&home=1         a random route, and HOME unless the address spells out its course
//   3 only a comparison       the current map under it, so one switch can be tried by itself
//   4 any lab                 the current map, seed 19 and route 24 under it
// Everything else, such as a historical address with its course written out, stays as it is.
const NightAddress=(()=>{
    // The course as of I5.9, spelled out. Older shared addresses carry some of these switches.
    const MAP='pace=slow&course=chunks&dodge=soft&rhythm=split&roofs=flow&exits=snack&pillars=mix&hurdles=combo&trails=glide&cut=close&levels=choice&traffic=mix&warn=beam&alleyPlan=repeat&center=all&cadence=steady&layout=cache&art=review&lively=1&top=23';
    // What the home entry adds. 2026-12-27: the twenty sections, umbrella stalls and food trucks, the
    // higher jump, the calmer colours. 2026-12-28: the festive look (tidy rows, coral umbrellas, a cloth
    // curtain to slide under), the bear's rim light, whole sections only, the tight alley exit, more
    // quiet fronts and the higher camera. Any of them with =old brings the earlier one back.
    const HOME={canopy:'stalls',leap:'high',color:'calm',look:'festive',bear:'light',quiet:'more',view:'high'};
    // …and its road. A practice section (preview=) keeps its own.
    const HOME_ROAD={fun:'patterns',forms:'whole',exit:'close'};
    // Switches that compare one thing against its older version.
    // 單獨試穿新款或切回舊判定時維持現行地圖，保留有指定關卡的歷史網址。
    // boar, guests and chairs chose between models that have since been settled. They change nothing now;
    // they stay listed so an old link still opens the present road.
    const COMPARE=['street','bearLight','vendors','corn','awning','boar','guests','chairs','relay','sky','hitbox','collision','ramp','lineup'];
    const MENU=['offset','sync','bend','fill'];

    function open(search){
        const given=search||'?'+MAP, params=new URLSearchParams(given), has=k=>params.has(k);
        const under=values=>{for(const [k,v] of values)if(!has(k))params.set(k,v);};
        const home=params.get('lab')==='live' && params.get('home')==='1';
        let filled=false;
        if(home){
            under([['route','random']]);
            if(!has('course'))under(Object.entries({...HOME,...!has('preview')&&HOME_ROAD}));
        }
        if(!has('lab') && !has('course') && COMPARE.some(has)){under(new URLSearchParams(MAP));filled=true;}
        if(has('lab')){under(new URLSearchParams(MAP+'&seed=19&route=24'));filled=true;}
        // An address that needed nothing keeps its own spelling.
        return Object.freeze({search:filled?'?'+params:given,params,home,menu:MENU.includes(params.get('lab'))});
    }
    // The published page, games/night-market.html. Its plain address is the home entry, and the page keeps the
    // address bar as it is: a bookmark with every switch spelled out would hold on to today's defaults.
    // A run counts as a score only on the road everybody gets, so any switch but these turns scores off.
    const NEUTRAL=['video','boost','flat','log'];
    function player(search){
        const given=new URLSearchParams(search), keys=[...given.keys()];
        const entry=open(given.has('lab')?search:'?lab=live&home=1'+(keys.length?'&'+given:''));
        return Object.freeze({...entry,records:entry.home && !given.has('lab') && keys.every(k=>NEUTRAL.includes(k))});
    }
    return Object.freeze({MAP,open,player});
})();
if(typeof module!=='undefined')module.exports=NightAddress;
