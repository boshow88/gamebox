'use strict';
// I5.7 up or down (levels=choice, see docs/night-market/stages/i57.md). Loaded by the 3D page and the tools.
// Runs after a canopy section and its snack guides are in place. Moves a few ordinary
// canopy snacks to the street of the centre lane, where a runner lands between two decks
// and a ramp lifts them back up. Canopies, ramps, obstacles, the random stream and scoring
// stay exactly as they were. Gold, guides and the opening lessons are never touched.
//
// Why a runner who likes the roof would go down: the side canopy they ride has just run out
// of food and stays empty for a few seconds. Beside it the centre drops to the street, a short
// line of food runs straight into a ramp, and that ramp leads to the deck the arrows point to
// anyway. Dropping keeps the meal going and costs nothing but the rest. The split side deck in I5.9b also
// offers a choice: stay high and jump, or take the middle street back to the ramp.
//
// Allocation lives in STRATEGIES. Each receives the section's candidate windows and returns
// the ones to fill. Replace or add one there and point `strategy` at it.
// Units: metres along the road, seconds at the section's generation speed, lanes -1, 0, 1.
const RoofReturns=(()=>{
    const RULES={
        lessons:2,        // the first two canopy sections stay the opening lessons
        variants:['cross','wave'],
        groundMin:.8,     // street between the deck end and the ramp foot (s)
        quietMin:1.5,     // the canopy beside must be empty at least this long around the window (s)
        count:3,          // snacks in the line; fewer available means no line
        fromHead:2,       // take up to this many from the start of the deck after the ramp…
        keepTop:1,        // …and the rest from the end of the deck before the drop, leaving this many there
        firstAt:.75,      // first snack this long after the deck before the drop ends (s): a runner
                          // on the canopy beside can still swipe down about .45 s after that end
        onRamp:4,         // last snack this far up the ramp (m), so the line visibly climbs
        strategy:'quiet'
    };
    const STRATEGIES={
        // One line per long section, beside the emptiest side canopy.
        quiet:list=>{
            const best=list.filter(w=>w.quiet>=RULES.quietMin).sort((a,b)=>b.quiet-a.quiet)[0];
            const choice=best||list.find(w=>w.split);
            return choice?[choice]:[];
        }
    };
    // Both are page-level constants loaded before this file.
    const fallSec=config=>Math.sqrt(2*MarketRoofs.height/SnackGuides.physics(config).g);
    const end=o=>o.z+o.len;

    // Street stretches where a runner drops off a deck and the next ramp in the same lane
    // lifts them again, with nothing else in that lane between the two.
    function windows(decks,obstacles,snacks,v,entry){
        const found=[];
        const roofFood=snacks.filter(s=>s.roof);
        for(const top of decks)for(const ramp of decks){
            if(ramp===top || ramp.lane!==top.lane || !ramp.ramp || ramp.z<=end(top))continue;
            const lane=top.lane,from=end(top),foot=ramp.z-entry;
            if(decks.some(d=>d!==top && d!==ramp && d.lane===lane && d.z<ramp.z && end(d)>from))continue;
            if((foot-from)/v<RULES.groundMin)continue;
            if(obstacles.some(o=>!o.market && o.lane===lane && (o.zMeet??o.z)<ramp.z && (o.zMeet??o.z)+o.len>from))continue;
            if(snacks.some(s=>!s.roof && s.lane===lane && s.z>from-1 && s.z<ramp.z+1))continue;
            // The canopy beside: its longest empty stretch that overlaps the street here.
            let beside=null,quiet=0;
            for(const side of decks){
                if(Math.abs(side.lane-lane)!==1 || side.z>from || end(side)<foot)continue;
                const marks=[side.z,end(side),...roofFood.filter(s=>s.lane===side.lane &&
                    s.z>side.z && s.z<end(side)).map(s=>s.z)].sort((x,y)=>x-y);
                for(let i=1;i<marks.length;i++){
                    if(marks[i]<from || marks[i-1]>foot)continue;
                    if((marks[i]-marks[i-1])/v>quiet){quiet=(marks[i]-marks[i-1])/v;beside=side;}
                }
            }
            // A cut through the side deck ends the continuous stretch above. The
            // centre lane is still clear, so keep a low route alongside that jump.
            const split=decks.some(d=>d.splitGap && Math.abs(d.lane-lane)===1 && d.z<=from &&
                end(d)>from && end(d)<=foot);
            found.push({lane,top,ramp,from,foot,beside,quiet,split,ground:(foot-from)/v});
        }
        return found.sort((a,b)=>a.from-b.from);
    }

    // Plain canopy snacks that may move: never gold, never part of a guide or cue.
    function sources(w,snacks){
        const plain=d=>snacks.filter(s=>s.roof && !s.gold && !s.guide && s.lane===d.lane &&
            s.z>=d.z && s.z<=end(d)).sort((a,b)=>a.z-b.z);
        const onDeck=snacks.filter(s=>s.roof && s.lane===w.ramp.lane && s.z>=w.ramp.z && s.z<=end(w.ramp)).sort((a,b)=>a.z-b.z);
        const head=[];
        for(const s of onDeck){
            if(s.gold || s.guide || head.length>=RULES.fromHead)break;
            head.push(s);
        }
        const top=plain(w.top);
        const need=Math.max(0,RULES.count-head.length);
        const tail=top.slice(Math.max(RULES.keepTop,top.length-need));
        return {head,tail};
    }

    // Lay the moved snacks from the street to partway up the ramp, evenly in time. Starting
    // later than a plain drop lands leaves time to swipe down from the canopy beside.
    function place(w,moved,v,config){
        const surface=MarketRoofs.surface;
        const first=w.from+Math.max(fallSec(config)+.08,RULES.firstAt)*v, last=w.foot+RULES.onRamp;
        const n=moved.length, kind=moved[0].kind;
        return moved.map((s,i)=>{
            const z=first+(last-first)*i/(n-1);
            const y=(z>w.foot?surface(w.ramp.entry,z-w.foot):0)+.75;
            return {from:{z:s.z,y:s.y,roof:s.roof},snack:Object.assign(s,{z,y,kind,roof:false,gold:false,guide:true,roofReturn:true})};
        });
    }

    // a: the chunk context, o0/s0: where this chunk's obstacles and snacks begin.
    // records: the course's list; one entry per section that was considered.
    function revise(a,o0,s0,records){
        const {obstacles,snacks}=a.world,v=a.v;
        const decks=obstacles.slice(o0).filter(o=>o.kind==='roof' && o.market);
        if(!decks.length)return null;
        const section=decks[0].section,variant=decks[0].variantName;
        const record={section,variant,v,from:a.z,lines:[],skipped:null};
        if(!RULES.variants.includes(variant)){record.skipped='variant';records.push(record);return record;}
        if(section<RULES.lessons){record.skipped='lesson';records.push(record);return record;}
        const entry=MarketRoofs.entryLength;
        const list=windows(decks,obstacles.slice(o0),snacks.slice(s0),v,entry);
        record.windows=list.map(w=>({lane:w.lane,from:w.from,foot:w.foot,quiet:w.quiet,ground:w.ground}));
        const chosen=STRATEGIES[RULES.strategy](list,{section,variant,v});
        if(!chosen.length)record.skipped='no quiet roof';
        for(const w of chosen){
            const {head,tail}=sources(w,snacks.slice(s0));
            const moved=[...tail,...head];
            if(moved.length<RULES.count){record.skipped='too few plain snacks';continue;}
            const placed=place(w,moved,v,a.config);
            record.lines.push({...w,v,points:placed.map(p=>p.snack),moved:placed.map(p=>p.from),
                fromTop:tail.length,fromRamp:head.length});
        }
        records.push(record);
        return record;
    }
    return {RULES,STRATEGIES,windows,revise};
})();
