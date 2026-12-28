'use strict';
// Build one complete section at a time. Geometry first, then snacks and traffic.
(()=>{
    const {chunks,soft,split,peakStart,flow,reentry,market,exits,pillars,hurdles,trails,glide,motion,rare,
        cut,levels,traffic,practice,alleyPlan,center,lively,fun,forms,exit,leap}=NightCourseOptions;
    if(!chunks)return;

    const LANES=[-1,0,1];
    const others=lane=>LANES.filter(l=>l!==lane);
    const neighbours=lane=>LANES.filter(l=>Math.abs(l-lane)===1);
    // A line of carts or queues nose to tail: one long blocker you go around (or lose the run).
    function line(a,kind,lane,z,length,head={}){
        const step=kind==='cart'?2:2.8, len=kind==='cart'?1.6:2.6;
        let n=0;
        for(let at=z;at+len<=z+length+.01;at+=step)a.obstacle(kind,lane,at,n++?{row:true}:head);
    }
    // Dress at most one complete, surviving row per section after the exits have been cut.
    // Parking uses the same solid barrier as a stall. Individual scooters stay jumpable.
    function parkRow(obstacles,start){
        for(let i=start;i<obstacles.length;i++){
            const head=obstacles[i];
            if(head.kind!=='cart' || head.row || head.pillar!==undefined || head.variant%3!==2)continue;
            let j=i+1;
            while(j<obstacles.length && obstacles[j].row && obstacles[j].kind==='cart' && obstacles[j].lane===head.lane)j++;
            if(j-i<5)continue;
            for(let k=i;k<j;k++){
                const o=obstacles[k];
                o.parking=k===i?'head':k===j-1?'end':['red','blue','cream'][o.variant%3];
            }
            return;
        }
    }
    // Snacks every few metres along a lane, skipping the spots where you jump or slide.
    function trail(a,lane,from,to,{gap=3.4,gold=false,skip=[]}={}){
        for(let z=from;z<=to;z+=gap){
            if(skip.some(s=>Math.abs(z-s)<3.2))continue;
            a.snacks(lane,z,1,1,null,gold);
        }
    }
    // The high arc over a scooter, or a low snack under a sign, in gold.
    function over(a,lane,z,kind){
        if(kind==='scooter')a.snacks(lane,z-1.2,3,1.4,i=>[1.6,2.2,1.6][i],true);
        else a.snacks(lane,z,1,1,()=>.5,true);
    }
    // squeeze: how much of the usual time the road style leaves at this speed.
    const sec=(a,s)=>a.v*s*a.squeeze;

    // Calibrate: one short stall row off to the side, snacks in the lane to take.
    function warmup(a){
        const block=a.rng.int(-1,1), open=a.rng.one(others(block));
        const len=sec(a,1.1);
        line(a,'cart',block,a.z,len);
        trail(a,open,a.z-sec(a,.4),a.z+len);
        return {end:a.z+len+sec(a,1),rows:3};
    }
    // Two lanes walled off for 1.6–2.6 s. Pick the open lane early, then deal with
    // one scooter or sign inside it. Gold at the head of a wall rewards a late dodge.
    function stallRow(a){
        const {rng}=a, open=rng.int(-1,1), len=sec(a,1.6+rng.float());
        // The baited wall head is the one place a late dodge pays (always there with dodge=soft).
        // A snack chain leads into it, so the late dodge is where following the snacks ends,
        // not something to wait for at every obstacle. The walls start later to make room.
        const bait=(soft||rng.float()<.5)?rng.one(neighbours(open)):null;
        const lead=bait===null?0:sec(a,.8), z0=a.z+lead;
        for(const l of others(open))line(a,rng.float()<.7?'cart':'queue',l,z0,len,l===bait?{dare:true}:{});
        const skip=[];
        if(a.d>.2){
            const kind=rng.float()<.5?'scooter':'sign', at=z0+len*(.35+rng.float()*.3);
            a.obstacle(kind,open,at,a.zone===2?{festival:true}:{});
            over(a,open,at,kind);
            skip.push(at);
        }
        if(bait!==null){
            trail(a,bait,a.z-sec(a,.3),z0-a.v*.17-2.4,{gap:2.6});
            a.snacks(bait,z0-a.v*.17,1,1,null,true);
            trail(a,open,z0,z0+len,{skip});
        } else trail(a,open,a.z-sec(a,.5),a.z+len,{skip});
        // Two lanes were closed: from the far one it takes a moment to get anywhere.
        const after=sec(a,1-.35*a.d);
        return {end:z0+len+Math.max(after,a.v*style.after),rows:3};
    }
    // The upper route: a ramp onto food trucks with gold on the roofs. Beside it one lane
    // is a stall row and the other has a scooter or two and plain snacks.
    function trucks(a){
        const {rng}=a, lane=rng.int(-1,1), z=a.z+a.rampLen;
        const end=a.convoy(lane,z,a.v);
        const [wall,free]=rng.shuffle(others(lane));
        line(a,'cart',wall,z,(end-z)*(.55+rng.float()*.3));
        const skip=[];
        if(a.d>.25){
            const at=z+(end-z)*(.3+rng.float()*.4);
            a.obstacle('scooter',free,at);
            skip.push(at);
        }
        trail(a,free,z,end-4,{gap:5,skip});
        return {end:end+sec(a,.8),rows:3,roofEnd:end+a.v*.9};
    }
    // The open lane slides over one lane at a time; snacks draw the path.
    function weave(a){
        const {rng}=a, n=rng.int(3,4)+(a.d>.6?1:0), step=sec(a,1.05-.2*a.d);
        let open=rng.int(-1,1), z=a.z;
        for(let i=0;i<n;i++){
            for(const l of others(open))a.obstacle(rng.float()<.75?'cart':'queue',l,z,{});
            trail(a,open,z-step*.55,z+1,{gap:2.6});
            const next=rng.one(neighbours(open));
            if(i<n-1)open=next;
            z+=step;
        }
        return {end:z+sec(a,.4),rows:n};
    }
    // Rhythm: full-width scooters and signs in turn; one lane shows jump or slide in gold.
    function rhythm(a){
        const {rng}=a, n=rng.int(3,4), step=sec(a,1.15-.1*a.d), lane=rng.int(-1,1);
        let z=a.z, up=rng.float()<.5;
        for(let i=0;i<n;i++){
            const kind=up?'scooter':'sign';
            for(const l of LANES)a.obstacle(kind,l,z,a.zone===2?{festival:true}:{});
            over(a,lane,z,kind);
            up=!up;z+=step;
        }
        return {end:z+sec(a,.5),rows:n};
    }
    // A long queue, an oncoming scooter in the next lane, and the third lane to escape to.
    // practice=greed fixes the queue on one side (the scooter in the middle) and leaves a
    // little more room after it; the random stream is then a practice stream of its own.
    function queueRider(a,side){
        const {rng}=a;
        // Centre queues are the only new alley candidates. During the alley
        // cooldown favour side queues, which can offer a last bite instead.
        const repeat=lively && alleyPlan==='repeat' && !a.calm;
        const lastExit=encounters.records.oncomingExit?.lastExit??-60;
        const overdue=lab?.live && a.world.t-lastExit>90;
        const lanes=lab?.live?(overdue?[-1,0,0,0,1]:[-1,1]):[-1,-1,0,0,0,1,1];
        const queue=side??(repeat?rng.one(lanes):rng.int(-1,1));
        const rider=side===undefined?rng.one(neighbours(queue)):0;
        const open=others(queue).find(l=>l!==rider), len=sec(a,1.5);
        line(a,'queue',queue,a.z,len);
        a.obstacle('rider',rider,a.z+len*.5,{});
        trail(a,open,a.z-sec(a,.6),a.z+len);
        return {end:a.z+len+sec(a,side===undefined?1:1.75),rows:3};
    }
    // Reward: a winding snack trail and nothing to dodge. Time to look at the stalls.
    function reward(a,seconds=2.4){
        const {rng}=a, len=sec(a,seconds),s0=a.world.snacks.length;
        let lane=rng.int(-1,1);
        for(let i=0;i<3;i++){
            trail(a,lane,a.z+i*len/3,a.z+(i+1)*len/3-2,{gap:3,gold:i===2});
            lane=rng.one(neighbours(lane));
        }
        const block={end:a.z+len,rows:3,rewardFrom:a.z};
        if(motion){
            const snacks=a.world.snacks;
            // The pillar generator reserves space for the preceding centre trail.
            // Keep that reservation even when the visible trail now turns away.
            middleEnd=snacks.slice(s0).findLast(p=>p.lane===0)?.z;
            block.bend=SnackGuides.bend(snacks.slice(s0),a.z,block.end,a.v,undefined,glide);
            if(block.bend)snacks.splice(s0,snacks.length-s0,...block.bend.points);
        }
        return block;
    }

    // Weights per district: snack alley favours late dodges, truck row the roofs,
    // lantern lane jumps and slides. Never the same chunk twice in a row.
    const table=[
        {stallRow:3,weave:2,queueRider:1,rhythm:1,trucks:1},
        {trucks:4,stallRow:2,weave:1,rhythm:1,queueRider:1},
        {rhythm:4,stallRow:2,weave:1,trucks:1,queueRider:1},
    ];
    const sections=[];   // stall rows of this run and how each one opens
    const kinds={stallRow:exits?a=>StallExits.revise(a,stallRow,sections,exits==='snack'):stallRow,
        trucks,queueRider,
        rhythm:a=>hurdles?HurdleRows.revise(a,rhythm,beats,{ahead:hurdles!=='choice',combo:hurdles==='combo'}):
            (b=>(beats.push({type:'rhythm',from:a.z,end:b.end,v:a.v,d:a.d,calm:a.calm}),b))(rhythm(a)),
        // Without pillars only note where weave went, for comparing the two roads.
        weave:pillars?a=>PillarRuns.revise(a,weave,runs,{riders:pillars==='mix',center,lively}):a=>{const b=weave(a);runs.push({type:'weave',from:a.z,end:b.end});return b;}};
    const runs=[];       // weave slots of this run and what became of them
    const beats=[];      // rhythm slots of this run and what became of them
    let middleEnd,restCount=0;
    const guides=[];     // I5.6: what each section's snack pass changed
    const returns=[];    // I5.7: each canopy section and the street line it got, if any
    const encounters=NightTraffic.create(NightCourseOptions);
    const params=new URLSearchParams(globalThis.NightPlayer?.search??location.search);
    const trial=lively && !practice && params.has('lab');
    const speed=params.get('faster')??(params.get('lab')==='live'?'10':'0');
    const factor=trial?({10:1.1,20:1.2})[Number(speed)]||1:1;
    const cast=NightCourseOptions.cast?marketCast(lively,factor):null;
    const lab=trial?nightLab(params,cast.roles):null;
    const style=NightRoadStyle.choose({fun,live:lab?.live,market,forms,exit,leap});
    if(lab?.short){
        const tune=window.NightMarketTuning;
        window.NightMarketTuning=c=>{tune(c);lab.tune(c);};
    }
    let calm=false;     // the section just placed was in a calm spell
    let last=null, count=0, section=0, untilMarket=0, lastMeeting=0;
    let patterns=[], previous=null;
    // Alternate crossings and waves, with one or two simpler sections
    // between them. Each bag ends on a long section, so the bound also
    // holds across reshuffles. The opening pair demonstrates both first.
    function flowBag(rng){
        if(!section)return ['cross','wave'];
        const basic=section===2?['step',...rng.shuffle(['fork','shelter','relay','leap'])]:
            rng.shuffle(['step','fork','shelter','relay','leap']);
        const shortSlot=rng.int(0,2);
        const mix=[];
        let next=previous==='cross'?'wave':'cross';
        for(let slot=0;slot<3;slot++){
            mix.push(...basic.splice(0,slot===shortSlot?1:2),next);
            next=next==='cross'?'wave':'cross';
        }
        return mix;
    }
    function challenge(a){
        // One ordinary challenge between canopy sections in the market,
        // one or two elsewhere. The opening lesson always starts in the middle.
        if(market && untilMarket===0){
            last='market';
            const every=style.roofs;
            untilMarket=every?a.rng.int(...every):a.zone===1?1:a.rng.int(1,2);
            if(!patterns.length){
                patterns=flow?flowBag(a.rng):['leap','shelter','fork','relay'];
                if(!flow && section){
                    patterns=a.rng.shuffle(patterns);
                    if(patterns[0]===previous)patterns.push(patterns.shift());
                }
            }
            previous=patterns.shift();
            // Keep the first lesson and quiet crossovers uninterrupted. A wave
            // already has a bypass and its far deck can reach 92 metres.
            const splitLong=lively && (previous==='wave' || (!a.calm && (peakStart || section>0)));
            return market.generate({...a,v:a.v*a.squeeze},section++,previous,reentry,flow,splitLong);
        }
        if(market && untilMarket)untilMarket--;
        const own=style.section(a);
        if(own){last='pattern';return own;}
        // I5.4: after a long stretch without pillars, the next challenge is the weave slot.
        const dry=pillars && !lab?.live && last!=='weave' && PillarRuns.dry(runs,a);
        // I5.5 likewise for the rhythm slot, unless pillars are already due.
        const dryRows=!dry && hurdles && last!=='rhythm' && HurdleRows.dry(beats,a);
        const quiet=(a.z-lastMeeting)/a.v;
        // Keep the opening peak-speed lesson at the original challenge weights.
        const frequent=lively && !a.calm && (!peakStart || count>3);
        const weights=Object.entries(table[a.zone]).filter(([k])=>(!market||k!=='trucks') && k!==last && (k!=='queueRider'||a.d>(frequent?.13:.3)) && (!dry||k==='weave') && (!dryRows||k==='rhythm'));
        // Adjust only ordinary challenge weights. Keep scheduled roofs, rests and overdue combos.
        if(frequent){
            const queue=weights.find(([kind])=>kind==='queueRider');
            // Do not starve alley and single-visitor candidates between long events.
            if(queue)queue[1]=lab?.live?(quiet>50?16:quiet>22?7:1):(quiet>55?5:quiet>25?2:1);
        }
        let r=a.rng.float()*weights.reduce((t,[,w])=>t+w,0);
        for(const [k,w] of weights){
            // before: the previous challenge, so I5.5 combos can wait out a busy one.
            if((r-=w)<0){
                const before=last;last=k;
                // The live schedule owns the four- and five-beat centre runs.
                if(lab?.live && k==='weave')return weave(a);
                return kinds[k]({...a,dry,dryRows,before});
            }
        }
        return reward(a);
    }
    // Give sustained steering and rooftop sequences a longer breather.
    // Shorter breaks after a trip hazard leave time for another decision.
    const recoverySec=()=>style.rest??(last==='weave'||last==='trucks'||last==='market'?5.8:3.25);
    const course=window.NightMarketCourse={
        options:NightCourseOptions,     // what the address asked for
        style,lab,                      // road-style.js, night-lab.js (null outside the lab)
        // What was placed and why, for the tools and the practice courses. Emptied every run.
        sections,runs,beats,guides,returns,...encounters.records,
        // --- game.js calls these. a: see fillCourse() there
        // Seconds of a rest between two groups, or null for the usual ones.
        recoverySec,
        restSec:(tea,split)=>tea && style.tea?style.tea:split?recoverySec():null,
        // What stands in it. Bubble tea and gates never come here.
        // a: {lane,from,to,v,split,world,snacks}, as for chunk().
        rest(a){
            if(style.restSnacks){
                a.snacks(a.lane,a.from+a.v*.3,3,3.2);
                if(motion && !a.split)bendRest(a.world.snacks,a.from,a.to,a.v);
            }
        },
        reset(seed){middleEnd=undefined;restCount=0;calm=false;last=previous=null;count=section=0;untilMarket=style.opening;patterns=[];sections.length=0;runs.length=0;beats.length=0;guides.length=0;returns.length=0;
            lab?.reset(seed);style.reset(seed);lastMeeting=0;encounters.reset(seed);cast?.reset(seed);
        },
        // I5.6 rearranges the snacks a section has just placed; obstacles stay as they are.
        chunk(a){
            a.middleEnd=middleEnd;
            style.begin(a);
            calm=a.calm;
            a.squeeze=style.squeeze(a.v,calm);
            middleEnd=undefined;
            const o0=a.world.obstacles.length,s0=a.world.snacks.length,n=sections.length;
            if(lab?.live){
                const special=lab.schedule(a,lastMeeting,style.scenes);
                if(special){
                    style.finish(a,o0,s0,special);
                    encounters.endGroup();
                    last='weave';
                    return special;
                }
            }
            const drill=encounters.drill(a,course);
            const block=drill?drill.block:layout(a);
            // combo: a section the style made as a whole is left alone from here on.
            const fresh=!!block.combo;
            if(fresh)sections.length=n;
            if(trails && !drill){
                // Guide records reference snacks. Release finished sections on long runs.
                while(guides.length && guides[0].end<a.world.dist)guides.shift();
                const done=fresh?null:SnackGuides.revise(a,o0,s0,{full:trails!=='basic',continuous:trails==='arc',rare,motion,glide,cut,leap});
                if(done || block.bend){
                    const groups=done?.groups||[];
                    if(block.bend)groups.push(block.bend);
                    guides.push({from:a.z,end:block.end,...done,groups});
                }
            }
            if(levels && !drill && !fresh){
                // Like the guides, keep only what is still ahead on long runs.
                while(returns.length && returns[0].end<a.world.dist)returns.shift();
                const done=RoofReturns.revise(a,o0,s0,returns);
                if(done)done.end=block.end;
            }
            if(traffic && !fresh){
                const rec=drill?.rec || (sections.length>n?sections.at(-1):null);
                const entry=drill?.entry || (guides.at(-1)?.from===a.z?guides.at(-1):null);
                encounters.revise(a,o0,s0,block,{rec,entry,recoverySec});
            }
            if(lively)parkRow(a.world.obstacles,o0);
            cast?.assign(a,o0);
            style.finish(a,o0,s0,block);
            if(lively)for(let i=o0;i<a.world.obstacles.length;i++){
                const o=a.world.obstacles[i];
                if(o.kind==='rider')lastMeeting=o.zMeet;
            }
            if(lab && !lab.short && !lab.live && runs.length>1){
                lab.revise(a,o0,s0,block,runs.at(-1),guides);
            }
            return block;
        }
    };
    // Ordinary non-dash rests alternate between a plain line and an optional bend.
    function bendRest(snacks,from,to,v){
        if(restCount++%2)return;
        const food=snacks.slice(-3),lane=food[0].lane;
        const next=lane===0?(restCount%4===1?-1:1):0;
        const bend=SnackGuides.bend(food,from,to,v,next,glide);
        if(!bend)return;
        snacks.splice(-3,3,...bend.points);
        guides.push({from,end:to,groups:[bend]});
    }
    function layout(a){
        count++;
        // practice=greed: the queue scooter in every section, on alternate sides.
        if(practice==='greed'){last='queueRider';return queueRider(a,count%2?1:-1);}
        if(market && count===1 && style.lesson)return challenge(a);
        if(!market && (count===1 || a.d<.08))return warmup(a);
        if(!a.split || style.packed && !a.calm){
            if(a.calm)return reward(a);
            return challenge(a);
        }

        // Keep the easier patterns in the calm phase. Only insert a snack
        // trail if another challenge separates it from the rest or gate.
        const block=challenge(a);
        if(block.rows<a.rowsLeft){
            const z=Math.max(block.end,block.roofEnd||0);
            const bonus=reward({...a,z},recoverySec());
            if(bonus.bend)block.bend=bonus.bend;
            block.rewardFrom=z;
            block.end=bonus.end;
        }
        return block;
    }
})();
