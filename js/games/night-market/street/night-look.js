'use strict';
// What the street looks like: every switch in the address that changes a colour, a model or the
// framing, never the road or the rules (those are course/options.js). Read once, before the first
// model. The long run's own choices are in course/address.js (HOME); a switch left out is the older
// look, which the study pages still show.
//   NightLook          this page's
//   NightLook.of('?…') any other, so a Node check can build every style
const NightLook=(()=>{
    function of(search){
        const q=new URLSearchParams(search), is=(k,v)=>q.get(k)===v;
        // color=calm: quieter walls and pavement so the road stands out, in one light with it, see
        // docs/night-market/research/study-color.html. look=festive needs it: every stall keeps its own
        // colour, and the order comes from plain cloth, straight rows and balloons sorted by colour.
        const calm=is('color','calm'), festive=calm && is('look','festive');
        const fit=q.get('fit')||'up', sky=q.get('sky');
        return Object.freeze({
            calm, festive,
            lean:festive?(is('park','slant')?.42:0):null,   // scooters parked straight, at one angle, or each its own
            quiet:is('quiet','more'),           // more closed fronts between the stalls
            // canopies: umbrella stalls and food trucks to run on (render/stall-roofs.js)
            stallRoofs:is('canopy','stalls'),
            // The people. street=old: the shops, shopkeepers and riders before 2026-12-27.
            fresh:!is('street','old'),
            courier:is('courier','otter')?'always':!is('street','old') && !is('courier','none')?'mixed':null,
            vendors:q.get('vendors'),           // legacy, classic, festival or navy shopkeepers
            shopLight:q.get('bearLight'),       // clear or legacy: earlier light on the ring-toss bear
            bearRim:is('bear','light')?'ffe0b8':null,       // light on the outside of the oncoming bear
            // Things.
            corn:q.get('corn')||'jade', awning:q.get('awning'), truck:q.get('relay'),
            beam:is('warn','beam')?{mode:'beam',length:6}:null,     // headlight on the road
            // The frame. fit: where the height beyond 2:3 goes (game.js asks the address too, to line up its
            // text layer: it also runs without any drawing). vanish: view=high, the vanishing point a
            // third of the way down the screen.
            fit:['up','mid','down'].includes(fit)?fit:null,
            vanish:is('view','high')?.33:0,
            sky:fit==='up' && sky!=='legacy'?sky||'blue':null   // drawn above the old frame, or not at all
        });
    }
    return Object.freeze({...of(typeof location==='undefined'?'':globalThis.NightPlayer?.search??location.search),of});
})();
if(typeof module!=='undefined')module.exports=NightLook;
