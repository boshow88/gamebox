'use strict';
// I5.9 G "one more bite" (traffic=greed, see docs/night-market/stages/i59-greed.md). Loaded by the 3D
// page and the tools. Runs after a section's snack guides and I5.7 returns are in place.
//
// queueRider already sends one scooter down the lane beside a queue and lays a trail in the third
// lane, a few snacks before the meeting point and a few after it. Where that third lane is next
// to the scooter's lane, this pass moves only the snacks before the meeting point: they become a
// straight line down the scooter's lane toward it, the last one RULES.lead seconds before the
// meeting point. The snacks after it stay exactly where they were, in the empty lane, where the
// scooter goes by. Leaving early is easy and costs the tail of the line. Staying until the last
// one disappears and then swiping once into the empty lane still gets past. The empty lane stays
// clear throughout, so running straight there is always safe. Obstacles, the queue, the scooter,
// gold, guides, canopy food, the random stream and the number of snacks stay as they were, and so
// does everything a later section can see: nothing after the meeting point moves.
//
// revise() is a pure check on what the section has just placed, followed by a single batch of
// moves only when every check passes. A refused section is left untouched and says why.
// Units: metres along the road, seconds at the section's predicted speed, lanes -1, 0, 1.
const OncomingGreed=(()=>{
    const RULES={
        lead:.30,         // centre of the last snack in the scooter's lane, before the meeting point (s)
        gap:.17,          // between snacks of the line and of the exit (s), the I5.6 rhythm
        chain:[4,6],      // snacks toward the scooter: fewest, most (at least one stays after it)
        span:[-1.6,1.0],  // queueRider's own trail around the meeting point (s)
        clearBefore:.5,   // nothing else in the scooter's lane this long before the line (s)
        calmBefore:.8,    // no canopy, sign or parked scooter in the two lanes this long before the line (s)
        crowd:.25,        // no other food in the two lanes this close to the line or the exit (s)
        warmup:15,        // natural runs: none before this game time (s)…
        spacing:12,       // …nor within this of the previous one, and one per group at most
        menu:2,           // nor this close to a skill stop (s)
        dashClear:.4      // a bubble-tea dash and its grace end at least this long before the meeting (s)
    };
    // Plain street food nobody else has claimed.
    const free=s=>!s.gold && !s.roof && !s.roofReturn && !s.exitTail && !s.guide && !s.crossing &&
        s.kind!=='boba' && s.y<1.2 && Number.isInteger(s.lane);

    // The queueRider scooter of this section, its queue and the third lane.
    function find(made){
        const rider=made.find(o=>o.kind==='rider' && o.pillarRider===undefined);
        if(!rider)return null;
        const wall=made.find(o=>o.kind==='queue' && o.z<=rider.zMeet+.3 && o.z+o.len>=rider.zMeet-.3);
        if(!wall)return null;
        return {rider,queue:wall.lane,lane:rider.lane,open:-wall.lane-rider.lane};
    }

    // a: the chunk arguments. o0, s0: where this section's obstacles and snacks start.
    // t0: predicted game time at a.z. last: the previous applied record. group: the rest group.
    // practice: the short repeat course skips the pacing caps, never the safety checks.
    function revise(a,o0,s0,{t0=0,last=null,group=0,practice=false,lead=RULES.lead}={}){
        const {world,v}=a,{obstacles,snacks}=world;
        const c=find(obstacles.slice(o0));
        if(!c)return null;
        const {rider,lane,open}=c,meet=rider.zMeet;
        const at=T=>meet+T*v, time=z=>(z-meet)/v;
        const out={type:'greed',z:a.z,meet,v,...c,t:t0+(meet-a.z)/v,group,lead,gap:RULES.gap};
        const no=why=>(out.why=why,out);
        if(Math.abs(open-lane)!==1)return no('apart');
        if(!practice){
            if(a.calm)return no('calm');
            if(out.t<RULES.warmup)return no('warmup');
            if(last && (out.t-last.t<RULES.spacing || last.group===group))return no('spacing');
        }
        // Only queueRider's own trail in the empty lane is used. What lies before the meeting
        // point becomes the line, what lies after it is the exit and stays put.
        const pool=snacks.slice(s0).filter(s=>time(s.z)>=RULES.span[0] && time(s.z)<=RULES.span[1]).sort((x,y)=>x.z-y.z);
        if(pool.some(s=>s.lane!==open || !free(s)))return no('food');
        const before=pool.filter(s=>s.z<meet), exit=pool.filter(s=>s.z>=meet);
        if(!exit.length)return no('exit');
        const n=Math.min(RULES.chain[1],before.length);
        if(n<RULES.chain[0])return no('few');
        const first=-(lead+(n-1)*RULES.gap), lastExit=time(exit.at(-1).z);
        const keep=before.slice(0,before.length-n), chain=before.slice(keep.length);
        // Leftovers stay ahead of the line.
        if(keep.some(s=>time(s.z)>first-RULES.crowd))return no('crowd');
        const span=o=>[(o.zMeet??o.z)-(o.ramp?a.rampLen:0),(o.zMeet??o.z)+o.len];
        const hits=(o,from,to)=>{const [b,e]=span(o);return b<to && e>from;};
        if(obstacles.some(o=>o!==rider && o.lane===lane && hits(o,at(first-RULES.clearBefore),meet+rider.len)))return no('lane');
        if(obstacles.some(o=>o.lane===open && hits(o,at(first-.3),at(Math.max(lastExit,1)))))return no('open');
        const calm=at(first-RULES.calmBefore);
        if(obstacles.some(o=>o.kind==='roof' && hits(o,calm,meet)))return no('canopy');
        if(obstacles.some(o=>(o.kind==='sign'||o.kind==='scooter') && (o.lane===lane||o.lane===open) && hits(o,calm,meet)))return no('move');
        if(snacks.some(s=>!pool.includes(s) && (s.lane===lane||s.lane===open) &&
            time(s.z)>first-RULES.crowd && time(s.z)<lastExit+RULES.crowd))return no('crowd');
        const C=a.config, reach=(C.dashSec*C.dashMul+C.dashGraceSec+RULES.dashClear)*v;
        if(snacks.some(s=>s.kind==='boba' && s.z<=meet && s.z>meet-reach))return no('dash');
        if(world.gate!=null && Math.abs(world.gate-meet)<RULES.menu*v)return no('menu');

        // One batch: the snacks before the meeting point move into the scooter's lane.
        const from=chain.map(s=>({lane:s.lane,z:s.z}));
        chain.forEach((s,i)=>Object.assign(s,{lane,z:at(first+i*RULES.gap),greed:'line'}));
        return Object.assign(out,{chain,exit,keep,from,last:chain.at(-1)});
    }
    return {RULES,revise,find,free};
})();
