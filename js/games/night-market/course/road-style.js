'use strict';
// The seam between the street everybody shares and what one kind of road does differently.
// course-chunks.js builds a section at a time and asks the current style at fixed points. It never
// asks which style that is, and neither does game.js. PLAIN is the road without any fun= switch;
// every style is PLAIN with the parts it changes:
//   patterns.js  fun=patterns, the road of the home entry
// The trials that were not taken up (metro, tight, combo, link, zone, both) were removed on 2026-12-28;
// commit 8ef5c79 is the last with them. See docs/night-market/adr/0002-trials-stay-behind-the-road-style-seam.md.
// Lengths are in metres, times in seconds, lanes -1, 0, 1. a is what course.chunk() gets from game.js
// (z, v, d, calm, zone, world, rng, obstacle, …). o0 and s0 are where this section's obstacles and
// snacks begin in a.world. A style draws its lots from its own random stream (reset), so a road
// without it stays the same, item by item.
const NightRoadStyle=(()=>{
    const PLAIN={
        name:null,
        log:[],                 // what this style placed in the run, for the tools
        // --- the run
        reset(seed){},
        words:null,             // {zh:{},en:{}}: strings of the start screen
        firstSnacks:[12,6],     // the opening line of snacks: where it starts, how many
        lesson:true,            // the run opens with a canopy section…
        opening:0,              // …or with this many ordinary sections before the first one
        // --- the ground rules of a section
        begin(a){},             // may change a.calm and a.d
        squeeze:(v,calm)=>1,    // how much of its usual time a section still gets
        packed:false,           // no trail of snacks behind each section at full speed
        after:0,                // from the end of a stall row to the next section, at the least
        // --- what comes next
        roofs:null,             // [least,most] ordinary sections between two canopies, or null for the usual
        section:a=>null,        // a section of its own (block) in place of an ordinary one
        // --- the big scenes (night-lab.js)
        scenes:{
            kinds:undefined,            // which ones are in the draw, or undefined for the usual
            apart:squeeze=>[9,4],       // from one to the next, at least and at random on top
            pace:(v,id)=>1,             // how much of its usual time a scene made of beats gets
            hurdle:null                 // ()=>kind: something for the lane the waves leave open
        },
        // --- once a section is placed
        finish(a,o0,s0,block){},// after every other pass. May move block.end
        // --- rests
        rest:null,              // length of a rest, or null for the usual one
        tea:null,               // …of one with bubble tea in it
        gate:null,              // [to the gate, to the end of its rest]
        restSnacks:true         // a line of snacks in a rest
    };
    // live: the long run. The styles only know that one.
    function choose({fun,live,market,forms,exit,leap}){
        const rng=window.GameBoxCore.rng;
        const style=live && fun==='patterns' && market?NightPatterns.create({rng,height:market.height,forms,exit,leap}):null;
        for(const k in style)if(!(k in PLAIN))throw Error('Unknown part of a road style: '+k);
        return Object.freeze({...PLAIN,...style,scenes:{...PLAIN.scenes,...style?.scenes}});
    }
    return {PLAIN,choose};
})();
