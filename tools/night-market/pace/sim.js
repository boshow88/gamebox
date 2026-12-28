// I5.8a simulation core, on top of load.js. Everything runs the game's own update(),
// act() and collide(); nothing here re-implements movement, collision or generation.
//
//   survey()  lays out the road on the ideal clock (no runner): what the generator offers.
//   pilot()   plays a road in planned segments: search `look` seconds ahead, carry out the
//             first `commit` seconds, search again from where the runner really is.
//               road:'live'   the live game. The generator keeps running and bubble tea,
//                             dashes, stumbles, checkpoints and the end of a run all happen.
//                             The search sees only what is already generated.
//               road:survey   the frozen survey road on the ideal clock, without snacks, so
//                             nothing changes the pace. With a long look and the lazy goal
//                             this gives the moves the obstacles themselves require.
//             goal lazy  = fewest inputs, each as late as possible (the latest safe moment);
//             goal greedy = also goes after snacks (a plain one ≈ a third of a swipe).
//   For every beat it also records, from the same search tree:
//     idle   how long the runner could do nothing from here before a hit (cap = look)
//     lanes  the lanes it could be in one second from now and still get through
//     best   per lane the fewest inputs and most snack value of any way through it
// Searches act on 0.1 s beats like i54-pilot. Each beat keeps the best few states of each
// lane × phase × height group and widens the beam when a segment would otherwise fail.
'use strict';
const STEP=1/60,BEAT=6;
const ACTIONS=[null,'left','right','up','down'];
const GOALS={
    lazy:null,
    // A plain snack is worth about a third of a swipe, gold three plain, bubble tea a gold.
    greedy:{plain:.35,gold:1.05,boba:1.05},
};

// --- state ------------------------------------------------------------------------------
// Every plain field of G, plus copies of the two small objects update() replaces or reads.
const OBJ_FIELDS=['buffered','exitWall'];
function snapshot(G){
    const s={};
    for(const k in G){
        const v=G[k];
        if(v===null||typeof v!=='object')s[k]=v;
    }
    for(const k of OBJ_FIELDS)s[k]=G[k]?{...G[k]}:null;
    return s;
}
function restore(G,s){
    for(const k in s)G[k]=s[k];
    for(const k of OBJ_FIELDS)G[k]=s[k]?{...s[k]}:null;
}
const keyOf=G=>G.lane+','+G.px.toFixed(2)+','+G.y.toFixed(1)+','+Math.round(G.vy)+','+(G.slideT<0?-1:G.slideT.toFixed(1))+','+
    (G.buffered?G.buffered.action:'')+','+(G.doubleUsed?1:0)+','+(G.dash>0?G.dash.toFixed(1):0);
// Beam groups: lane, what the body is doing, and street or canopy height.
const groupOf=s=>s.lane+(s.vy!==0?'j':s.slideT>=0?'s':Math.abs(s.px-s.lane)>.01?'c':'g')+(s.y>1?'u':'d');
const cloneObstacle=o=>({...o,hit:false,passed:false,late:false,cleared:false,knockT:0});

// Run fn on a scratch copy of the world: no snacks, no generation, no checkpoint, no
// scenery. The live game is restored exactly afterwards.
function scratch(sim,fn){
    const {G}=sim,live=snapshot(G);
    const keep={obstacles:G.obstacles,snacks:G.snacks,popups:G.popups,street:G.street};
    G.popups=[];G.snacks=[];G.gate=null;G.nextRowZ=Infinity;
    G.street={rows:keep.street.rows,rests:[],next:Infinity,detail:keep.street.detail,rng:keep.street.rng};
    try{return fn();}
    finally{Object.assign(G,keep);restore(G,live);}
}

// --- skills -----------------------------------------------------------------------------
// The game pauses at every gate with a choice. The first two gates offer no 'keep', so a real
// player always carries skills after the first gate, and the pick changes the next shuffle
// (and so the road). Policies:
//   plain       take the first offered skill that is not the dash ('rush') while a slot is
//               free, then keep both (the I5.7 replays do the same)
//   none        never pick (what the older i5-harness tools do; the build stays empty)
//   a,b,…       take the first offered skill in this order while a slot is free, then keep
// Mirrors choose() in game.js, which needs a paused shell and the DOM.
function pickSkill(G,policy='plain'){
    if(!G.choices)return null;
    const offered=G.choices.slice();
    G.choices=null;
    if(policy==='none')return {offered,picked:null};
    const skills=offered.filter(k=>k!=='exit'&&k!=='keep');
    const order=policy==='plain'?skills.filter(k=>k!=='rush'):policy.split(',').filter(k=>skills.includes(k));
    let key=null;
    if(G.build.length<2)key=order[0]??skills[0]??null;
    else if(offered.includes('keep'))key='keep';
    if(key&&key!=='keep'){
        if(G.build.length===2)G.build.shift();
        G.build.push(key);
        if(!G.build.includes('guard'))G.shield=false;
        if(!G.build.includes('rush'))G.charge=0;
    }
    return {offered,picked:key,build:G.build.slice()};
}

// --- survey -----------------------------------------------------------------------------
function survey(sim,seconds,{skills='plain'}={}){
    const {G,CONFIG,resetRun,fillCourse,speedAt,checkpoint}=sim;
    resetRun();
    const dist=[0],obstacles=new Set(G.obstacles),snacks=new Set(G.snacks),gates=[];
    let withdrawn=0;
    for(let f=1;f<=seconds*60;f++){
        G.t+=STEP;G.speed=speedAt(G.t);G.dist+=G.speed*STEP;
        dist.push(G.dist);
        if(G.dist+CONFIG.drawFar>G.nextRowZ){
            // A later section may withdraw points it placed ahead (I5.6 trails). Keep what
            // the runner could already have passed, drop only withdrawn future items.
            const before=G.snacks.slice(),blocks=G.obstacles.slice();
            fillCourse();
            for(const s of before)if(s.z>G.dist && !G.snacks.includes(s) && snacks.delete(s))withdrawn++;
            for(const o of blocks)if(o.z+o.len>G.dist && !G.obstacles.includes(o) && obstacles.delete(o))withdrawn++;
            G.obstacles.forEach(o=>obstacles.add(o));
            G.snacks.forEach(s=>snacks.add(s));
        }
        if(G.gate!==null && G.dist>=G.gate){gates.push({z:+G.gate.toFixed(2),t:+G.t.toFixed(2)});checkpoint();gates.at(-1).pick=pickSkill(G,skills);}
    }
    const frameAt=z=>{
        let lo=0,hi=dist.length-1;
        while(lo<hi){const m=(lo+hi)>>1;if(dist[m]<z)lo=m+1;else hi=m;}
        return lo;
    };
    const time=z=>{
        if(z<=0)return z/speedAt(0);
        if(z>dist.at(-1))return Infinity;
        const f=frameAt(z);
        if(f<=0)return 0;
        return (f-1+(z-dist[f-1])/(dist[f]-dist[f-1]))*STEP;
    };
    return {seconds,dist,frameAt,time,obstacles:[...obstacles],snacks:[...snacks],
        rests:G.street.rests.map(r=>[r[0],r[1]]),gates,withdrawn,end:G.dist};
}

// --- search -----------------------------------------------------------------------------
function bites(G,CONFIG,food,was,goal){
    if(!goal||!food.length)return 0;
    let v=0;
    const head=G.y+(G.slideT>=0?CONFIG.slideH:CONFIG.standH);
    for(const s of food){
        if(s.z<=was||s.z>G.dist)continue;
        if(Math.abs(G.px-s.lane)>.45||s.y<G.y-.3||s.y>head+.3)continue;
        v+=s.kind==='boba'?goal.boba:s.gold?goal.gold:goal.plain;
    }
    return v;
}
const better=(a,b)=>a.cost<b.cost-1e-9||(Math.abs(a.cost-b.cost)<=1e-9&&a.late>b.late);
// Breadth-first over beats. roadAt(k) / foodAt(k) give the items of beat k (shared by all
// states of the beat). Every node keeps its in-edges so the tree can be read backwards.
//   cost = inputs + 0.5 for an input right after another − snack value (greedy)
//   ties → the path whose inputs come later
function search(sim,{levels,roadAt,foodAt,goal,beam}){
    const {G,CONFIG,act,update}=sim;
    const air=G.build.includes('air');
    const root={snap:snapshot(G),cost:0,late:0,parent:null,act:null,level:0,edges:[],nullTo:null,nullDead:false};
    const all=[[root]];
    for(let k=0;k<levels;k++){
        const road=roadAt(k),food=foodAt?foodAt(k):[],next=new Map();
        for(const from of all[k]){
            for(const a of ACTIONS){
                const s=from.snap;
                if(a==='left'&&s.lane===-1||a==='right'&&s.lane===1)continue;
                // As i54-pilot: no jump queued in the air (unless a double jump exists) and no
                // fresh slide while sliding. Players can, but it never opens a new way through.
                if(a==='up'&&s.vy!==0&&!air)continue;
                if(a==='down'&&s.slideT>=0)continue;
                restore(G,s);
                G.obstacles=road.slice();
                for(const b of road){b.hit=b.passed=b.late=b.cleared=false;b.knockT=0;}
                G.popups.length=0;
                const s0=G.stumbles;
                if(a)act(a);
                let ok=true,val=0;
                for(let i=0;i<BEAT;i++){
                    const was=G.dist;
                    update(STEP);
                    if(G.stumbles>s0||G.caught>0){ok=false;break;}
                    val+=bites(G,CONFIG,food,was,goal);
                }
                if(!ok){if(!a)from.nullDead=true;continue;}
                const cost=from.cost+(a?1:0)+(a&&from.act?.5:0)-val,late=from.late+(a?k:0);
                const key=keyOf(G);
                let to=next.get(key);
                if(!to){
                    to={snap:snapshot(G),cost,late,parent:from,act:a,level:k+1,edges:[],nullTo:null,nullDead:false};
                    next.set(key,to);
                }else if(better({cost,late},to)){
                    Object.assign(to,{snap:snapshot(G),cost,late,parent:from,act:a});
                }
                to.edges.push({from,a,val});
                if(!a)from.nullTo=to;
            }
        }
        if(!next.size)break;
        let level=[...next.values()];
        if(beam<Infinity){
            const groups=new Map();
            for(const n of level){const g=groupOf(n.snap);(groups.get(g)||groups.set(g,[]).get(g)).push(n);}
            level=[];
            for(const list of groups.values()){list.sort((a,b)=>better(a,b)?-1:better(b,a)?1:0);level.push(...list.slice(0,beam));}
            const kept=new Set(level);
            // Drop edges into pruned nodes' parents' null links so idle chains stay honest.
            for(const n of next.values())if(!kept.has(n))for(const e of n.edges)if(!e.a&&e.from.nullTo===n)e.from.nullTo=undefined;
        }
        all.push(level);
    }
    return all;
}
function bestOf(level){
    let best=null;
    for(const n of level)if(!best||better(n,best))best=n;
    return best;
}
function pathTo(node){
    const nodes=[];
    for(let n=node;n;n=n.parent)nodes.unshift(n);
    return nodes;
}
// Mark nodes that survive to the last level of the tree, with the fewest inputs and most
// value still to come.
function backward(all){
    const last=all.length-1;
    for(const lv of all)for(const n of lv){n.viable=false;n.goN=Infinity;n.goVal=-Infinity;}
    for(const n of all[last]){n.viable=true;n.goN=0;n.goVal=0;}
    for(let k=last;k>0;k--)for(const n of all[k]){
        if(!n.viable)continue;
        for(const e of n.edges){
            const p=e.from;
            p.viable=true;
            p.goN=Math.min(p.goN,n.goN+(e.a?1:0));
            p.goVal=Math.max(p.goVal,n.goVal+e.val);
        }
    }
}
// Seen from node (at its level): the lanes it can be in `ahead` levels later, and per lane
// the fewest inputs and most snack value over a fixed window of `span` levels from node, of
// any way through that lane that is still alive at the end of the window and can reach the
// end of the tree. A fixed window keeps beats early and late in a segment comparable.
function lanesFrom(node,all,ahead,span=2*ahead){
    const last=all.length-1,mid=Math.min(node.level+ahead,last),target=Math.min(node.level+span,last);
    // label: node -> Map(laneAt1s -> {n,val}); before `mid` the lane is not known yet ('*').
    let front=new Map([[node,new Map([['*',{n:0,val:0}]])]]);
    for(let k=node.level;k<target;k++){
        const next=new Map();
        for(const n of all[k+1]){
            let labels=null;
            for(const e of n.edges){
                const from=front.get(e.from);
                if(!from)continue;
                for(const [tag,f] of from){
                    const t=k+1===mid?n.snap.lane:tag;
                    const c={n:f.n+(e.a?1:0),val:f.val+e.val};
                    labels??=new Map();
                    const old=labels.get(t);
                    labels.set(t,old?{n:Math.min(old.n,c.n),val:Math.max(old.val,c.val)}:c);
                }
            }
            if(labels)next.set(n,labels);
        }
        front=next;
    }
    const lanes={};
    for(const [n,labels] of front){
        if(!n.viable)continue;
        for(const [tag,f] of labels){
            const lane=tag==='*'?n.snap.lane:tag;
            const l=lanes[lane]||(lanes[lane]={n:Infinity,val:-Infinity});
            l.n=Math.min(l.n,f.n);
            l.val=Math.max(l.val,f.val);
        }
    }
    return {lanes,horizon:target-node.level};
}
// Beats of doing nothing from node before a hit; null when the beam cut the chain.
function idleChain(node,cap){
    let n=node,k=0;
    while(k<cap){
        if(n.nullDead)return k;
        if(n.nullTo===undefined)return null;
        if(!n.nullTo)return k;   // end of tree
        n=n.nullTo;k++;
    }
    return cap;
}
// Seconds until a hit with no input from the current state (direct, for gaps in a chain).
function idleProbe(sim,road,cap){
    const {G,update}=sim,s0=G.stumbles;
    G.obstacles=road.map(cloneObstacle);
    for(let f=1;f<=cap*60;f++){
        update(STEP);
        if(G.stumbles>s0||G.caught>0)return f*STEP;
    }
    return cap;
}

// --- pilot ------------------------------------------------------------------------------
function windowed(list,from,to,startOf,endOf){
    // Items overlapping [d+from, d+to], for any d in any order.
    const items=list.slice().sort((a,b)=>startOf(a)-startOf(b));
    const starts=items.map(startOf),span=Math.max(0,...items.map(o=>endOf(o)-startOf(o)));
    const first=x=>{let lo=0,hi=starts.length;while(lo<hi){const m=(lo+hi)>>1;if(starts[m]<x)lo=m+1;else hi=m;}return lo;};
    return d=>{
        const out=[];
        for(let i=first(d+from-span),n=first(d+to);i<n;i++)if(endOf(items[i])>=d+from)out.push(items[i]);
        return out;
    };
}
const BEAMS=[3,10,Infinity];
function pilot(sim,seconds,{road='live',goal='greedy',look=3,commit=2,decide=1,forced=1,skills='plain'}={}){
    const {G,CONFIG,act,update}=sim;
    const live=road==='live',frozen=live?null:road;
    const want=GOALS[goal];
    const eaten=[],log={road:live?'live':'survey',goal,look,commit,inputs:[],beats:[],stumbles:[],dash:[],checkpoints:[],death:null,
        rests:[],eaten,widened:0,replans:0,blocked:[]};
    sim.window.onBite=(s,magnet,value)=>eaten.push({t:+G.t.toFixed(3),z:+s.z.toFixed(2),lane:s.lane,gold:!!s.gold,magnet:!!magnet,
        roof:!!s.roof,boba:false,value:Math.round(value)});
    sim.window.onGameOver=()=>{};
    sim.resetRun();
    const lookLv=Math.round(look*60/BEAT),commitLv=Math.round(commit*60/BEAT),aheadLv=Math.round(decide*60/BEAT);
    const totalLv=Math.round(seconds*60/BEAT);
    const seenRests=new Set();
    const noteRests=()=>{for(const r of G.street.rests)if(!seenRests.has(r)){seenRests.add(r);log.rests.push([+r[0].toFixed(2),+r[1].toFixed(2)]);}};
    // The live road differs from the survey once a dash or stumble changes the pace.
    const seenRoad=new Set();
    const noteRoad=()=>{for(const o of G.obstacles)seenRoad.add(o);};
    if(live){noteRests();noteRoad();}
    // Frozen road: one sliding window over the whole survey, per beat.
    const near=frozen?windowed(frozen.obstacles.map(cloneObstacle),-3,look*CONFIG.speedMax*1.1+CONFIG.rampLen+10,o=>o.zMeet??o.z,o=>o.z+o.len):null;
    let dashOn=false,bobaSeen=0,lv=0;
    if(frozen){G.obstacles=[];G.snacks=[];}
    while(lv<totalLv&&!log.death){
        const levels=Math.min(lookLv,totalLv-lv+aheadLv);
        // --- plan
        const liveSnacks=G.snacks;
        const plan=scratch(sim,()=>{
            let roadAt,foodAt=null;
            if(live){
                const d=G.dist,far=d+look*Math.max(G.speed,1)*1.6+CONFIG.rampLen+8;
                const items=G.obstacles.filter(o=>o.z+o.len>d-3&&(o.zMeet??o.z)-CONFIG.rampLen<far).map(cloneObstacle);
                roadAt=()=>items;
                if(want){
                    const food=liveSnacks.filter(s=>!s.got&&s.z>d-1&&s.z<far).map(s=>({...s}));
                    foodAt=()=>food;
                }
            }else{
                const d0=lv,cache=[];
                roadAt=k=>cache[k]??=near(frozen.dist[Math.min((d0+k)*BEAT,frozen.dist.length-1)]);
            }
            for(let b=0;b<BEAMS.length;b++){
                const all=search(sim,{levels,roadAt,foodAt,goal:want,beam:BEAMS[b]});
                if(all.length-1>=levels||b===BEAMS.length-1){
                    if(b)log.widened++;
                    return {all,roadAt};
                }
            }
        });
        const {all}=plan;
        const reached=all.length-1;
        const end=bestOf(all[reached]);
        if(reached<levels)log.blocked.push({t:+G.t.toFixed(2),dist:+G.dist.toFixed(1),reached:reached/10});
        backward(all);
        const nodes=pathTo(end);
        const steps=Math.min(commitLv,reached,totalLv-lv)||1;
        // --- carry out and record
        for(let k=0;k<steps&&!log.death;k++){
            const node=nodes[k],nextNode=nodes[k+1];
            let idle=idleChain(node,lookLv);
            if(idle===null)idle=Math.round(10*scratch(sim,()=>{restore(G,node.snap);return idleProbe(sim,plan.roadAt(k),look);}));
            const {lanes,horizon}=lanesFrom(node,all,aheadLv);
            const beat={t:+G.t.toFixed(2),dist:+G.dist.toFixed(1),lane:G.lane,y:+G.y.toFixed(2),air:G.vy!==0,idle:idle/10,
                lanes:Object.fromEntries(Object.entries(lanes).map(([l,v])=>[l,[v.n,+v.val.toFixed(2)]])),horizon:horizon/10,
                dash:G.dash>0,chase:G.chase>0,act:nextNode?.act??null};
            log.beats.push(beat);
            const a=nextNode?.act;
            if(a){
                log.inputs.push({t:+G.t.toFixed(3),a,idle:idle/10,forced:idle/10<forced,lane:G.lane,y:+G.y.toFixed(2),dash:G.dash>0});
                if(live)act(a);
            }
            if(live){
                for(let i=0;i<BEAT&&!log.death;i++){
                    const s0=G.stumbles,boba=G.snacks.filter(s=>s.kind==='boba'&&!s.got);
                    update(STEP);
                    noteRests();
                    if(i===BEAT-1)noteRoad();
                    for(const s of boba)if(s.got){bobaSeen++;eaten.push({t:+G.t.toFixed(3),z:+s.z.toFixed(2),lane:s.lane,boba:true});}
                    if(G.stumbles>s0){
                        const hit=G.obstacles.filter(o=>o.hit&&!o.passed).sort((a,b)=>Math.abs(a.z-G.dist)-Math.abs(b.z-G.dist))[0];
                        log.stumbles.push({t:+G.t.toFixed(2),dist:+G.dist.toFixed(1),kind:hit?.kind??null,caught:G.caught>0});
                    }
                    if(G.dash>0&&!dashOn){dashOn=true;log.dash.push({from:+G.t.toFixed(2),to:null});}
                    if(!(G.dash>0)&&dashOn){dashOn=false;log.dash.at(-1).to=+G.t.toFixed(2);}
                    if(G.choices)log.checkpoints.push({t:+G.t.toFixed(2),dist:+G.dist.toFixed(1),zone:G.zone,...pickSkill(G,skills)});
                    if(G.caught>0)log.death={t:+G.t.toFixed(2),dist:+G.dist.toFixed(1),reason:G.deathReason};
                }
            }else restore(G,nextNode?nextNode.snap:node.snap);
            lv++;
            // A bubble tea, a stumble or a checkpoint changed the state: search again now.
            if(live&&nextNode&&keyOf(G)!==keyOf(nextNode.snap)){log.replans++;break;}
        }
    }
    if(dashOn)log.dash.at(-1).to=+G.t.toFixed(2);
    log.end={t:+G.t.toFixed(2),dist:+G.dist.toFixed(1)};
    if(live)log.obstacles=[...seenRoad].map(o=>({kind:o.kind,lane:o.lane,z:o.z,zMeet:o.zMeet,len:o.len,ramp:!!o.ramp,base:o.base||0}));
    if(live)Object.assign(log.end,{points:Math.floor(G.points),snacks:G.snacksEaten,boba:bobaSeen,stumbles:G.stumbles,heat:+G.maxHeat.toFixed(2),
        vouchers:G.vouchers,zone:G.zone,build:[...G.build]});
    sim.window.onBite=null;sim.window.onGameOver=null;
    return log;
}

module.exports={STEP,BEAT,GOALS,pickSkill,snapshot,restore,scratch,survey,search,backward,lanesFrom,idleChain,pilot,cloneObstacle,windowed};
