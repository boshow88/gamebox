'use strict';
// I5.5 hurdle rows (see docs/night-market/stages/i1.md). Loaded by the 3D page only.
// rhythm puts the same scooter or sign across all three lanes, jump and slide in strict
// turn, so changing lanes never changes the answer. Here each row mixes them: one lane is
// open, one has a scooter to jump, one a sign to slide under. Gold marks one lane, so the
// runner may go straight for free or take the obstacles for the gold. The open lane wanders
// one lane at a time; following it costs a swipe, staying put costs a jump or a slide.
//   hurdles=choice  A: rows with different answers per lane
//   hurdles=ahead   A, and some sections end in what lies beyond: a short canopy whose ramp
//                   stands in one of the obstacle lanes, or a wall across the open lane
//   hurdles=combo   A and B, and some sections chain two or three moves in the gold lane,
//                   jump–jump, slide–slide, mixed, or a turn in the air between rows
// The original rhythm is generated first, so the main random stream, the section length
// and everything after it are unchanged. The layout has its own seeded stream.
// Units: metres along the road, seconds at the predicted speed, lanes -1, 0, 1.
const HurdleRows=(()=>{
    const RULES={
        keep:.2,          // chance a section stays the original full-width rhythm
        fullRow:.3,       // chance of one full-width row (the old beat) in a section
        pair:.25,         // chance a row has two of the same obstacle beside the open lane
        thin:.3,          // chance the gold is on one row only and the open lane gets plain snacks
        // B
        ahead:.5,         // chance an eligible section ends in a canopy or a wall
        rampAfter:.6,     // last row to the foot of the canopy ramp (s): land from a jump first
        deckMin:.9,       // shortest canopy top worth climbing for (s)
        blockAfter:.45,   // a ramp across the street from the open lane gets a middle wall from
                          // this long after the last row to the top, so it cannot be reached late
        drop:1.25,        // canopy end to section end, as market sections keep (s)
        wallAfter:.55,    // last row to a wall across the open lane (s)
        wallLength:.55,
        // C
        combo:.5,         // chance an eligible section chains moves in the gold lane
        comboFrom:.5,     // difficulty from which combos appear
        turnGap:1.3,      // rows at least this far apart where the gold changes lane (s)
        comboGap:[1.1,1.6],
        drought:90        // after this long without a new hurdle section, the next challenge is rhythm
    };
    const LANES=[-1,0,1], KIND={J:'scooter',S:'sign'};
    function stream(seed){
        let s=seed>>>0;
        const next=()=>{
            s=s+0x6D2B79F5>>>0;
            let t=Math.imul(s^s>>>15,1|s);
            t=t+Math.imul(t^t>>>7,61|t)^t;
            return ((t^t>>>14)>>>0)/4294967296;
        };
        return {float:next,int:(a,b)=>a+Math.floor(next()*(b-a+1)),one:list=>list[Math.floor(next()*list.length)]};
    }
    const near=(a,b)=>Math.abs(a-b)===1;

    // Rows: [{t, lanes:{-1:'J'|'S'|'O', 0:…, 1:…}, gold:lane|null}] with t in seconds from the start.
    function rowsFor(rng,times,{gold,calm,d,combo}){
        const rows=[];
        let open=rng.one(LANES.filter(l=>l!==gold)), lane=gold, pairs=0;
        const full=!calm && d>=.3 && times.length>=3 && rng.float()<RULES.fullRow?rng.int(1,times.length-1):-1;
        // Outside the calm part, the open lane moves at least once in three rows or more, so
        // straight on is not free all the way: swipe across, or jump or slide where you are.
        const later=[...times.keys()].filter(i=>i && i!==full);
        const shift=!calm && times.length>=3?rng.one(later):-1;
        for(const [i,t] of times.entries()){
            if(i){
                // C: the gold may step to a neighbouring lane between rows that are far enough apart.
                if(combo && t-times[i-1]>=RULES.turnGap && rng.float()<.6){
                    const next=LANES.filter(l=>near(l,lane));
                    lane=rng.one(next);
                }
                // The open lane wanders one lane at a time and never takes the gold lane. With the
                // gold in the middle it may swap sides: cross twice or jump or slide where you are.
                const moves=LANES.filter(l=>l!==lane && (l===open || near(l,open) || lane===0));
                const away=moves.filter(l=>l!==open);
                open=i===shift && away.length?rng.one(away):rng.float()<.5 && moves.includes(open)?open:rng.one(moves);
            }
            if(open===lane)open=rng.one(LANES.filter(l=>l!==lane && near(l,lane)));
            const lanes={};
            if(i===full){
                const k=rng.float()<.5?'J':'S';
                for(const l of LANES)lanes[l]=k;
            }else{
                const k=rng.float()<.5?'J':'S', third=LANES.find(l=>l!==lane && l!==open);
                lanes[lane]=k;
                lanes[open]='O';
                // At most one row with the same obstacle on both sides of the open lane.
                const same=!pairs && rng.float()<RULES.pair;
                pairs+=same;
                lanes[third]=same?k:k==='J'?'S':'J';
            }
            rows.push({t,lanes,gold:lane});
        }
        // Flip the whole row together. Changing the gold lane while comparing
        // neighbours to it used to turn a full jump into a mixed, closed row.
        function flip(r){
            for(const l of LANES)if(r.lanes[l]!=='O')r.lanes[l]=r.lanes[l]==='J'?'S':'J';
        }
        const alternating=()=>rows.every((r,i)=>!i || r.lanes[r.gold]!==rows[i-1].lanes[rows[i-1].gold]);
        if(rows.length>=3 && alternating())flip(rows[rng.int(1,rows.length-1)]);
        for(let i=1;i<rows.length;i++){
            if(LANES.every(l=>rows[i].lanes[l]===rows[i-1].lanes[l]))flip(rows[i]);
        }
        // A duplicate repair can recreate J-S-J. Flip a suffix at a change
        // of opening so that neighbouring rows must remain distinct.
        if(rows.length>=3 && alternating()){
            const cut=rows.findIndex((r,i)=>i && LANES.some(l=>(r.lanes[l]==='O')!==(rows[i-1].lanes[l]==='O')));
            if(cut>0)for(let i=cut;i<rows.length;i++)flip(rows[i]);
        }
        return rows;
    }

    // Decide the layout. past lists earlier rhythm slots of this run.
    function choose(a,times,length,past,{ahead,combo}){
        const done=past.filter(p=>p.type!=='rhythm');
        const rng=stream(Math.floor(a.z*1000)^(done.length+1)*0x85ebca6b);
        const d=a.d, calm=a.calm;
        const plan={type:'rows',gold:rng.int(-1,1),thin:rng.float()<RULES.thin,seed:rng.int(0,1e9),times:times.slice()};
        const rollAhead=rng.float(), rollCombo=rng.float(), kindAhead=rng.float()<.6?'canopy':'wall';
        // C: re-space fewer rows across the same length, 1.1–1.6 s apart. Not straight after a
        // canopy or pillar run, unless split rhythm has already put a 5.8 s breather in between.
        const busy=(a.before==='market'||a.before==='weave') && !a.split;
        if(combo && !calm && !busy && d>=RULES.comboFrom && rollCombo<RULES.combo && times.length>=3){
            const span=times.at(-1)-times[0];
            const gaps=[RULES.comboGap[0]+(RULES.comboGap[1]-RULES.comboGap[0])*rng.float()];
            const n=Math.max(2,Math.min(3,Math.floor(span/gaps[0]+1e-9)+1));
            const gap=Math.min(RULES.comboGap[1],Math.max(RULES.comboGap[0],span/(n-1)));
            plan.times=Array.from({length:n},(_,i)=>times[0]+i*gap);
            plan.combo=true;
            plan.thin=false; // Every step, including a lane change, needs its own visible cue.
        }
        plan.rows=rowsFor(rng,plan.times,{gold:plan.gold,calm,d,combo:!!plan.combo});
        // B: end in something worth lining up for. Keep only the rows before it.
        if(ahead && !calm && !plan.combo && d>=.2 && rollAhead<RULES.ahead){
            const v=a.v,end=length/v;
            if(kindAhead==='canopy'){
                for(let k=Math.min(2,plan.rows.length);k>=1;k--){
                    const last=plan.rows[k-1],foot=last.t+RULES.rampAfter,top=foot+10/v;
                    const deck=4*Math.floor((end-RULES.drop-top)*v/4)/v;
                    if(deck<RULES.deckMin)continue;
                    // The ramp stands in an obstacle lane of the last row, gold lane or not.
                    const lanes=LANES.filter(l=>last.lanes[l]!=='O');
                    const lane=lanes.includes(plan.gold) && rng.float()<.5?plan.gold:rng.one(lanes);
                    plan.rows=plan.rows.slice(0,k);
                    plan.ahead={kind:'canopy',lane,foot,top,deck};
                    // With the open lane on the far side, a short wall in the middle means that going
                    // up takes the obstacle in the ramp lane: line up early or stay down. Next to the
                    // open lane, a late swipe onto the ramp still works.
                    const open=LANES.find(l=>last.lanes[l]==='O');
                    if(open!==undefined && Math.abs(open-lane)===2)plan.ahead.block={lane:0,from:last.t+RULES.blockAfter,to:top};
                    break;
                }
            }else if(plan.rows.length>=3){
                // Drop the last row; a short wall then closes the open lane of the row before.
                const k=plan.rows.length-1,last=plan.rows[k-1],open=LANES.find(l=>last.lanes[l]==='O');
                const at=last.t+RULES.wallAfter;
                if(open!==undefined && at+RULES.wallLength<=end-.7){
                    plan.rows=plan.rows.slice(0,k);
                    plan.ahead={kind:'wall',lane:open,at,length:RULES.wallLength};
                }
            }
        }
        plan.shape=plan.rows.map(r=>LANES.map(l=>r.lanes[l]).join('')).join(' ')+(plan.ahead?' +'+plan.ahead.kind+(plan.ahead.block?' walled':''):'')+(plan.combo?' combo':'');
        return plan;
    }

    // Lay it out. Snack kinds come from rhythm's own snacks, so no draw from the game's stream.
    function build(a,plan,food){
        const {v}=a, ids=stream(plan.seed), extra=a.zone===2?{festival:true}:{};
        const put=(kind,lane,z,more={})=>a.obstacle(kind,lane,z,{variant:ids.int(0,1000),...extra,...more});
        const kinds=food.map(s=>s.kind);
        let fed=0;
        const snack=(lane,z,y,gold,roof=false)=>{
            a.world.snacks.push({lane,z,y,kind:kinds[fed++%Math.max(1,kinds.length)]||'cutlet',got:false,gold,roof});
        };
        const ahead=plan.ahead;
        const goldRow=plan.thin?ids.int(0,plan.rows.length-1):-1;
        for(const [i,r] of plan.rows.entries()){
            const z=a.z+r.t*v;
            for(const l of LANES)if(r.lanes[l]!=='O')put(KIND[r.lanes[l]],l,z,{hurdle:i});
            if(plan.thin && i!==goldRow)continue;
            // Gold shows the move: an arc over a scooter, a low pair through a sign.
            const k=r.lanes[r.gold];
            if(k==='J')for(const [dz,y] of [[-1.2,1.6],[.2,2.2],[1.6,1.6]])snack(r.gold,z+dz,y,true);
            else if(k==='S'){
                // A middle wall starts 0.45 s after the sign. Lead into the
                // slide instead of inviting the player to linger under it.
                const blocked=i===plan.rows.length-1 && ahead?.block?.lane===r.gold;
                for(const dt of blocked?[-.15,0]:[0,.25])snack(r.gold,z+dt*v,.5,true);
            }
        }
        if(plan.thin){
            // A plain chain along the open lanes instead, kept clear of every obstacle.
            for(const [i,r] of plan.rows.entries()){
                const open=LANES.find(l=>r.lanes[l]==='O');
                if(open===undefined)continue;
                const z=a.z+r.t*v;
                const closing=i===plan.rows.length-1 && ahead?.kind==='wall';
                for(const dt of closing?[-.3,0]:[-.3,0,.3])snack(open,z+dt*v,.75,false);
            }
        }
        if(ahead?.kind==='canopy'){
            const market=MarketRoofs, top=a.z+ahead.top*v, len=Math.round(ahead.deck*v/4)*4;
            const u=4*Math.ceil(.9*v/4);
            a.obstacle('roof',ahead.lane,top,{market:true,section:-1,len,ramp:true,entry:ids.float()<.5?'truck':'crates',
                turn:0,gap:false,variantName:'hurdles',overlap:u,variant:ids.int(0,1000)});
            const n=Math.max(2,Math.min(4,Math.floor(len/(.25*v))));
            for(let i=0;i<n;i++)snack(ahead.lane,top+.15*v+i*(len-.3*v)/Math.max(1,n-1),market.height+.75,true,true);
            // Beside the canopy, one more row on the ground: an obstacle and an open lane.
            const ground=LANES.filter(l=>l!==ahead.lane), z=top+.55*v;
            const blocked=ids.one(ground),kind=ids.float()<.5?'J':'S';
            put(KIND[kind],blocked,z,{hurdle:plan.rows.length});
            ahead.ground={lane:blocked,kind,t:(z-a.z)/v};
            if(ahead.block){
                const from=a.z+ahead.block.from*v,to=a.z+ahead.block.to*v;
                let n=0;
                for(let at=from;at+1.6<=to+.01;at+=2)put('cart',ahead.block.lane,at,n++?{row:true}:{});
            }
        }else if(ahead?.kind==='wall'){
            const z=a.z+ahead.at*v;
            let n=0;
            for(let at=z;at+1.6<=z+ahead.length*v+.01;at+=2)put('cart',ahead.lane,at,n++?{row:true}:{});
        }
        return {snacks:fed,obstacles:plan.rows.length};
    }

    // Generate rhythm as usual, then replace what it placed. history belongs to the current run.
    function revise(a,section,history,options){
        const {obstacles,snacks}=a.world, o0=obstacles.length, s0=snacks.length;
        const block=section(a);
        const made=obstacles.slice(o0);
        const times=[...new Set(made.map(o=>o.z))].sort((x,y)=>x-y).map(z=>(z-a.z)/a.v);
        // dry: chosen because hurdle sections had been missing; the I5.4 road differs from here on.
        const record={from:a.z,end:block.end,v:a.v,d:a.d,calm:a.calm,zone:a.zone,before:a.before??null,dry:!!a.dryRows};
        // Now and then keep the old full-width beat, never twice running.
        const roll=stream(Math.floor(a.z*1000)^0x27d4eb2d).float();
        if(!a.dryRows && history.length && history.at(-1).type!=='rhythm' && roll<RULES.keep){
            history.push({...record,type:'rhythm',reason:'kept'});
            return block;
        }
        const plan=choose(a,times,block.end-a.z,history,options);
        obstacles.length=o0;
        const food=snacks.splice(s0);
        const made2=build(a,plan,food);
        history.push({...record,type:plan.combo?'combo':plan.ahead?'ahead':'choice',shape:plan.shape,gold:plan.gold,thin:plan.thin,
            rows:plan.rows.map(r=>({t:r.t,lanes:r.lanes,gold:r.gold})),ahead:plan.ahead||null,snacks:made2.snacks,was:food.length});
        return block;
    }
    // Has it been too long since the last changed section? Kept slots do not count.
    function dry(history,a){
        const last=history.findLast(p=>p.type!=='rhythm');
        return (a.z-(last?last.end:0))/a.v>RULES.drought;
    }
    return {RULES,choose,build,revise,stream,dry};
})();
