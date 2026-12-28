'use strict';
// I5.3 staggered stall rows (see docs/night-market/stages/i1.md). Loaded by the 3D page only.
// stallRow walls off two lanes for about two seconds, so after picking the open lane
// there is nothing left to choose. Here the finished section is revised before it comes
// into view: one of the two rows ends early, and the runner may leave through the gap.
//   early  the row ends before the scooter or sign: jump or slide for gold, or go around
//   late   the row ends just past it: clear it, then turn out
// Only existing pieces are removed. The hazard, its gold, the section length, the next
// section and the random stream stay exactly as in the original.
//   exits=open   the gap alone
//   exits=snack  also moves the plain snacks after the gap into the opened lane
// Units: metres along the road, seconds at the predicted speed, lanes -1, 0, 1.
const StallExits=(()=>{
    const RULES={
        closed:.55,  // both rows stand at least this long, so the entrance still matters
        lead:.8,     // early: from the gap to the front of the hazard it avoids…
        leadMin:.5,  // …or this, when the row would otherwise get too short
        turn:.3,     // the moved snacks begin this long after the gap
        snacks:2,    // with fewer snacks left to follow, the gap comes too late to matter
        repeat:2     // after this many gaps in a row on one side, keep the next such section whole
    };
    const end=o=>o.z+o.len;
    const isWall=o=>o.kind==='cart'||o.kind==='queue';

    // Describe a stallRow section from what it just placed.
    function read(made,food){
        const walls=new Map();
        for(const o of made)if(isWall(o)){
            if(!walls.has(o.lane))walls.set(o.lane,[]);
            walls.get(o.lane).push(o);
        }
        const lanes=[...walls.keys()], open=-lanes[0]-lanes[1];
        const hazard=made.find(o=>!isWall(o))||null;
        return {open,walls,hazard,from:walls.get(lanes[0])[0].z,
            shared:Math.min(...lanes.map(l=>end(walls.get(l).at(-1)))),
            bait:lanes.find(l=>walls.get(l)[0].dare)??null,
            trail:food.filter(s=>s.lane===open && !s.gold)};
    }

    // Choose which row to shorten and after which piece. past lists this run's sections,
    // whole ones included, so one original section is enough to break a streak.
    function choose(s,v,past=[]){
        const full=reason=>({type:'full',reason});
        if(!s.hazard)return full('no hazard');
        const beside=[...s.walls.keys()].filter(l=>Math.abs(l-s.open)===1);
        // In the middle both sides can open. Take the side not used last time.
        const recent=past.findLast(p=>p.turn)?.turn;
        beside.sort((a,b)=>(a-s.open===recent)-(b-s.open===recent));
        const tired=turn=>past.length>=RULES.repeat && past.slice(-RULES.repeat).every(p=>p.turn===turn);
        let reason='no room';
        for(const type of ['early','late'])for(const lane of beside){
            const row=s.walls.get(lane);
            // The roofs hide the road behind a row until about six metres before its end.
            // So leave early gaps plenty of lead, and open late ones as soon as possible.
            const stands=o=>end(o)>=s.from+RULES.closed*v;
            const before=lead=>row.findLastIndex(o=>stands(o) && end(o)<=s.hazard.z-lead*v);
            const roomy=type==='early'?before(RULES.lead):-1;
            const last=type==='late'?row.findIndex(o=>stands(o) && end(o)>=end(s.hazard)):
                roomy<0?before(RULES.leadMin):roomy;
            if(last<0 || last===row.length-1)continue;
            const gap=end(row[last]), moved=s.trail.filter(k=>k.z>Math.max(gap+RULES.turn*v,s.hazard.z));
            if(gap>=s.shared || moved.length<RULES.snacks)continue;
            const turn=lane-s.open;
            if(tired(turn)){reason='repeated side';continue;}
            return {type,lane,turn,gap,tail:row[last],cut:row.slice(last+1),moved};
        }
        return full(reason);
    }

    // Run the original section, then shorten one row. history belongs to the current run.
    function revise(a,section,history,guide){
        const {obstacles,snacks}=a.world, o0=obstacles.length, s0=snacks.length;
        const block=section(a);
        const s=read(obstacles.slice(o0),snacks.slice(s0));
        const pick=choose(s,a.v,history);
        if(pick.type!=='full'){
            const cut=new Set(pick.cut);
            obstacles.splice(o0,obstacles.length-o0,...obstacles.slice(o0).filter(o=>!cut.has(o)));
            if(guide)for(const k of pick.moved){
                k.lane=pick.lane;
                // A direct reference lets the overlay follow the last blocker, even in a dash.
                k.exitTail=pick.tail;
            }
        }
        history.push({type:pick.type,reason:pick.reason,open:s.open,bait:s.bait,lane:pick.lane,turn:pick.turn,
            from:s.from,gap:pick.gap,shared:s.shared,end:block.end,foodEnd:s.trail.at(-1)?.z,
            hazard:s.hazard && {kind:s.hazard.kind,z:s.hazard.z,len:s.hazard.len},
            cut:pick.cut?.length||0,moved:pick.moved?.length||0});
        return block;
    }
    return {RULES,read,choose,revise};
})();
