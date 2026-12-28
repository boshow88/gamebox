'use strict';
// I5.4 pillar runs (see docs/night-market/stages/i1.md). Loaded by the 3D page only.
// weave makes the runner chase the one open lane from row to row. Here its slot becomes a
// line of short stalls standing in the middle lane, a pillar every 1.3–1.6 s, with snacks
// between them. A short wall beside some pillars, or one oncoming scooter, decides which
// side is open next. The runner may stay on one side, dip into the middle for the snacks
// and go back, or cross to the other side. A runner who reads ahead never has to cross more
// than once (one who does not may have to twice), and only some gaps hold snacks, so even a
// snack chaser does not swipe twice at every pillar.
//   pillars=static   walls only
//   pillars=mix      from difficulty 0.5 one wall may become an oncoming scooter
//   lively=1         use stalls, bring in the mixed cast earlier and dodge by changing lanes
// The original weave is generated first, so the main random stream, the section length
// and everything after it are unchanged. The layout has its own seeded stream, and the
// snacks are weave's own, moved. A weave too short for three pillars is kept as it was.
// Units: metres along the road, seconds at the predicted speed, lanes -1, 0, 1.
const PillarRuns=(()=>{
    const RULES={
        lead:0,           // first pillar at the section start, like weave's first row; every
                          // section ends with at least 0.65 s of open road before the next…
        clear:.35,        // …but behind any earlier snack in the middle lane by this much
        exit:.8,          // last pillar to section end: room to line up for the next section,
                          // whose own lead-in snacks may start up to 0.6 s before it
        spacing:[1.6,1.35], // pillar fronts apart, at difficulty 0 and 1 (s)
        squeeze:1.3,      // closest allowed when pillars only just fit
        longExit:.7,      // only before a guaranteed rest in split rhythm
        before:[.45,.65], // a side wall starts this long before its pillar, leaving a runner beside
                          // the previous pillar at least 0.5 s to get out of its way…
        after:.15,        // …and ends this long after the pillar has passed
        margin:.33,       // centre snacks keep this clear of a pillar (s)…
        chain:.86,        // …but stay close enough across it to keep a streak (0.9 s)
        snackGap:.15,     // between centre snacks (s), about weave's 2.6–3.4 m at speed
        drought:60,       // after this long without a pillar run, the next challenge is weave
        riders:.5,        // difficulty from which a rider may stand in for one wall
        swap:[.6,2.5]     // from this difficulty, layouts that force one crossing weigh this much
                          // more, so the walls more often change the plan of a runner on either side
    };
    const CART=1.6, QUEUE=2.6;

    // A small seeded generator, so the layout never draws from the game's own stream.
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

    // Fewest side changes for a runner who goes around every pillar on an open side.
    function crossings(blocks){
        let best={'-1':0,'1':0};
        for(const b of blocks){
            const next={};
            for(const s of [-1,1])next[s]=s===b?Infinity:Math.min(best[s],best[-s]+1);
            best=next;
        }
        return Math.min(best[-1],best[1]);
    }
    // Every wall layout for n pillars. The first pillar is always open on both sides.
    function layouts(n){
        let all=[[0]];
        for(let i=1;i<n;i++)all=all.flatMap(l=>[0,-1,1].map(b=>[...l,b]));
        return all;
    }
    // Same shape regardless of mirroring, for spotting repeats.
    const shape=(blocks,rider)=>{
        const first=blocks.find(b=>b)||1;
        return blocks.map(b=>b*first).join()+(rider===null?'':'/r'+rider);
    };

    // Decide the layout. past lists earlier pillar runs of this run.
    function choose(a,length,past,{riders,center,lively,lead=RULES.lead}){
        const v=a.v, d=a.d, room=length/v-lead-RULES.exit;
        const ideal=RULES.spacing[0]+(RULES.spacing[1]-RULES.spacing[0])*Math.min(1,d);
        if(room/2<RULES.squeeze-1e-9)return {type:'weave',reason:'too short'};
        const runs=past.filter(p=>p.type==='pillars');
        const rng=stream(Math.floor(a.z*1000)^runs.length*0x9e3779b9);
        // Teach first: the first run is open on both sides. Then one wall while still slow,
        // and in the calm part of a wave nothing that forces a crossing.
        const first=!runs.length, gentle=d<.3;
        // A five-row weave lasts only 4.65 s at peak. Split rhythm always puts a
        // reward, a rest or a gate after it. Borrow 0.1 s of the exit only there.
        const longGap=(length/v-lead-RULES.longExit)/3;
        const long=a.split && !first && !a.calm && d>=.6 && runs.at(-1).n!==4 && longGap>=RULES.squeeze-1e-9;
        const n=long?4:3, gap=Math.min(ideal,long?longGap:room/2);
        const options=layouts(n).filter(l=>{
            const walls=l.filter(Boolean).length,cross=crossings(l);
            if(first)return walls===0;
            if(!walls || walls>2 || cross>1)return false;
            if(gentle && walls>1)return false;
            if(a.calm && cross)return false;
            return true;
        });
        const last=runs.at(-1)?.shape;
        const weight=l=>d>=RULES.swap[0] && !a.calm && crossings(l)?RULES.swap[1]:1;
        const total=options.reduce((t,l)=>t+weight(l),0);
        const draw=()=>{let r=rng.float()*total;return options.find(l=>(r-=weight(l))<0)||options.at(-1);};
        let blocks=draw();
        for(let i=0;i<3 && shape(blocks,null)===last?.split('/')[0];i++)blocks=draw();
        if(rng.float()<.5)blocks=blocks.map(b=>b?-b:0);
        const kinds=blocks.map(()=>rng.float()<.3?'queue':'cart');
        const before=RULES.before[0]+(RULES.before[1]-RULES.before[0])*rng.float();
        // Snacks in one gap of three pillars, two of four; the rest stay empty. A gap where
        // the walls swap sides costs nothing extra, since the crossing passes the middle.
        // Any other gap is a lure: dip in and back, or cross early.
        const gaps=[...Array(n-1).keys()];
        const forced=gaps.filter(g=>blocks[g] && blocks[g]===-blocks[g+1]);
        const fed=[];
        while(fed.length<n-2){
            const left=gaps.filter(g=>!fed.includes(g)), swap=forced.filter(g=>!fed.includes(g));
            fed.push(swap.length && rng.float()<.5?rng.one(swap):rng.one(left));
        }
        const exitLine=rng.float()<.6 && !long, seed=rng.int(0,1e9);
        // One wall may become an oncoming scooter that can be jumped instead. Drawn last and
        // always, so pillars=static is the same layout with every wall still a wall.
        const walls=blocks.map((b,i)=>b?i:-1).filter(i=>i>0), roll=rng.float(), pick=rng.one(walls);
        const eligible=lively?d>=.20 && roll<.82:d>=RULES.riders && roll<.5;
        const rider=riders && !first && !a.calm && eligible && walls.length?pick:null;
        // Keep the seeded layout and both snack margins. A single queue is too short to read.
        if(lively)kinds.fill('cart');
        // Draw the legacy selection first so the vehicle, walls and exit stay identical.
        return {type:'pillars',n,lead,gap,blocks,rider,kinds,before,fed:center==='all'?gaps:fed.sort(),exitLine,crossings:crossings(blocks),
            shape:shape(blocks,rider),seed};
    }

    // Lay it out from the section start. Snack objects are reused, so values stay weave's.
    function build(a,plan,food){
        const {v}=a, ids=stream(plan.seed);
        const put=(kind,lane,z,extra={})=>a.obstacle(kind,lane,z,{variant:ids.int(0,1000),...extra});
        const pillars=[],tails=[];
        for(let i=0;i<plan.n;i++){
            const z=a.z+(plan.lead+i*plan.gap)*v, kind=plan.kinds[i], len=kind==='cart'?CART:QUEUE;
            tails.push(put(kind,0,z,{pillar:i}));
            pillars.push({z,len,kind});
            const side=plan.blocks[i];
            if(!side)continue;
            if(i===plan.rider){put('rider',side,z+len/2,{pillarRider:i});continue;}
            // A short wall beside this pillar only, starting part way through the last gap.
            // Whole pieces only, so the wall really ends where the rule says (as in line()).
            const from=z-plan.before*v, to=z+len+RULES.after*v, step=kind==='cart'?2:2.8;
            let n=0;
            for(let at=from;at+len<=to+.01;at+=step)put(kind,side,at,n++?{row:true}:{});
        }
        // Centre snacks in the chosen gaps and maybe just after the last pillar, never at a pillar.
        // weave's own trail began before its first row, so a lead-in line may too.
        const spots=[];
        const line=(from,to,most=4)=>{
            if(to<from)return;
            const count=Math.max(1,Math.min(most,Math.floor((to-from)/(RULES.snackGap*v)+1e-9)+1));
            const step=count>1?(to-from)/(count-1):0;
            for(let i=0;i<count;i++)spots.push(from+i*step);
        };
        const enter=Math.min(RULES.margin,(RULES.chain-pillars[0].len/v)/2)*v;
        // Keep a previous section's centre trail intact. A short approach loses
        // its first bites instead of doubling up or leading into the previous wall.
        let start=pillars[0].z-1.05*v;
        if(a.middleEnd!=null)start=Math.max(start,a.middleEnd+RULES.snackGap*v);
        for(const s of a.world.snacks)if(!s.got && s.lane===0)start=Math.max(start,s.z+RULES.snackGap*v);
        for(const o of a.world.obstacles){
            const z=o.zMeet??o.z;
            if(o.lane===0 && z<a.z)start=Math.max(start,z+o.len+.2*v);
        }
        line(start,pillars[0].z-enter,6);
        for(const [i,p] of pillars.entries()){
            const margin=Math.min(RULES.margin,(RULES.chain-p.len/v)/2)*v;
            const next=pillars[i+1];
            if(next){
                if(!plan.fed.includes(i))continue;
                const stop=next.z-Math.min(RULES.margin,(RULES.chain-next.len/v)/2)*v;
                // The glide around the first pillar ends in a pair. Reserve
                // the remaining weave snacks for later gaps and the exit.
                const count=plan.fed.length===plan.n-1?(i===0?2:3):4;
                line(p.z+p.len+margin,stop,count);
            }
            else if(plan.exitLine)line(p.z+p.len+margin,Math.min(p.z+p.len+margin+.6*v,a.z+plan.length-.1*v));
        }
        let used=0;
        for(const z of spots){
            if(used===food.length)break;
            const s=food[used++];
            Object.assign(s,{lane:0,z,y:.75,gold:false});
            // Reuse the I5.3 silhouette clip for the canvas layer over the 3D street.
            const tail=tails.findLast(o=>o.z<z);
            if(tail)s.exitTail=tail;
            a.world.snacks.push(s);
        }
        return {pillars,snacks:used,spare:food.length-used};
    }

    // Generate weave as usual, then replace what it placed. history belongs to the current run.
    function revise(a,section,history,options){
        const {obstacles,snacks}=a.world, o0=obstacles.length, s0=snacks.length;
        // A snack of an earlier section may lie just before the start. Never put a pillar right behind it.
        const near=snacks.slice(0,s0).filter(s=>s.lane===0 && !s.got && s.z>a.z-RULES.clear*a.v).map(s=>s.z);
        if(a.middleEnd!=null)near.push(a.middleEnd);
        const lead=Math.max(RULES.lead,near.length?(Math.max(...near)-a.z)/a.v+RULES.clear:0);
        const block=section(a);
        const plan=choose(a,block.end-a.z,history,{...options,lead});
        // dry: chosen because pillars had been missing for a while; the I5.3 road differs from here on.
        const record={type:plan.type,reason:plan.reason,from:a.z,end:block.end,v:a.v,d:a.d,calm:a.calm,dry:!!a.dry};
        if(plan.type==='pillars'){
            obstacles.length=o0;
            const food=snacks.splice(s0);
            const made=build(a,{...plan,length:block.end-a.z},food);
            Object.assign(record,{n:plan.n,gap:plan.gap,blocks:plan.blocks,rider:plan.rider,crossings:plan.crossings,fed:plan.fed,
                shape:plan.shape,pillars:made.pillars,snacks:made.snacks,dropped:made.spare,before:plan.before});
        }
        history.push(record);
        return block;
    }
    // Has it been too long since the last pillar run?
    function dry(history,a){
        const last=history.findLast(p=>p.type==='pillars');
        return (a.z-(last?last.end:0))/a.v>RULES.drought;
    }
    return {RULES,crossings,layouts,choose,build,revise,dry};
})();
