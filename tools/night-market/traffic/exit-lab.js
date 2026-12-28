// I5.9 X lab. Loads the real 3D game for an address (load.js: the page's own script list,
// generator and physics), uses js/games/night-market/course/oncoming-exit.js in the same
// global scope and wraps the course exactly as the trial page does. Nothing here re-implements
// movement, collision or generation: every swipe is the game's own act() / update() / collide().
//
//   open(query,{variant,drill,gap})  a fresh game with X installed (variant null = original road)
//   survey(sim,seconds)              lay out the road on the ideal clock, X events included
//   scan(run,event)                  frame-by-frame dodge windows for one event
// Read only.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const L=require('../pace/load.js'),S=require('../pace/sim.js');
const STEP=1/60;
const MODULE='js/games/night-market/course/oncoming-exit.js';
const BASE='pace=slow&course=chunks&dodge=soft&rhythm=split&roofs=flow&exits=snack&pillars=mix&hurdles=combo&trails=glide&seed=19&cut=close&levels=choice';
const source=fs.readFileSync(path.join(L.ROOT,MODULE),'utf8');

function query(route,{peak=false,extra=''}={}){return BASE+'&route='+route+(peak?'&start=peak':'')+extra;}

// variant: 'long' | 'short' | null; drill: the practice segment; install:false leaves the game untouched.
function open(q,{variant=null,drill=false,gap,install=true}={}){
    const sim=L.load(q);
    if(!sim.load.loaded.includes('stall-exits'))throw Error('the page no longer loads stall-exits.js');
    if(!install)return {sim,state:null,events:[]};
    if(!sim.load.loaded.includes('oncoming-exit'))vm.runInContext(source,sim.window,{filename:MODULE});
    const events=[];
    sim.window.__exitOptions={variant,drill,gap,keep:Infinity,onEvent:(e,s,r)=>events.push({event:e,section:s,fit:r})};
    const state=vm.runInContext('OncomingExit.install(NightMarketCourse,__exitOptions)',sim.window);
    delete sim.window.__exitOptions;
    const X=vm.runInContext('OncomingExit',sim.window);
    return {sim,state,events,X};
}

// The road on the ideal clock (sim.survey), plus what X did.
function survey(run,seconds=360,{skills='plain'}={}){
    run.events.length=0;
    const road=S.survey(run.sim,seconds,{skills});
    return Object.assign(run,{road,time:road.time,dist:road.dist});
}

// --- frozen replays -----------------------------------------------------------------------
const fresh=o=>({...o,hit:false,passed:false,late:false,cleared:false,knockT:0});
// Put the runner at distance z in a lane, with the road around [from, to] frozen as surveyed.
function place(run,z,lane,from,to,{build=[],charge=0,dash=0,grace=0}={}){
    const {sim,road}=run,{G}=sim;
    const f=road.frameAt(z),t=road.time(z);
    sim.resetRun();
    const near=o=>(o.z+(o.len||0))>from-3 && Math.min(o.z,o.zMeet??o.z)<to;
    Object.assign(G,{t,dist:z,speed:sim.speedAt(t),lane,px:lane,fromLane:lane,y:0,vy:0,slideT:-1,
        obstacles:road.obstacles.filter(near).map(fresh),snacks:road.snacks.filter(s=>s.z>from-3 && s.z<to).map(s=>({...s,got:false})),
        nextRowZ:Infinity,gate:null,popups:[],build:[...build],charge,dash,graceT:grace,
        startLeap:false,introChase:0});   // the opening leap belongs to a real start only
    for(const o of G.obstacles)if(o.kind==='rider')o.z=o.zMeet+(o.approach?.speed??sim.CONFIG.riderSpeed)*(o.zMeet-G.dist)/Math.max(1,sim.speedAt(G.t));
    return f;
}
// What the runner touches this frame (the collision box of collide(), without the jump trim
// for walls): used only to name the cause of a stumble that collide() does not mark.
function touching(sim,o){
    const {G,CONFIG,KINDS}=sim,k=sim.obstacleShape?.(o)??KINDS[o.kind],rel=o.z-G.dist,trim=k.need==='jump'?.3:0;
    if(rel+trim>CONFIG.bodyHalfLen || rel+o.len-trim< -CONFIG.bodyHalfLen)return false;
    return Math.abs(G.px-sim.lanePos(o))<CONFIG.bodyHalfW/CONFIG.laneX+k.w/2/CONFIG.laneX+.02;
}
// Play from a placed state: inputs [[frame offset, action]], until distance toZ.
// Returns ok / first cause ('wall' | 'rider' | 'other') and what was eaten.
function play(run,inputs,toZ,{watch}={}){
    const {sim}=run,{G}=sim,food=G.snacks.slice(),queue=inputs.slice().sort((a,b)=>a[0]-b[0]);
    let f=0,cause=null,at=null,stumbles=G.stumbles;
    while(G.dist<toZ && !(G.caught>0)){
        while(queue.length && queue[0][0]<=f)sim.act(queue.shift()[1]);
        sim.update(STEP);
        if(!cause && (G.stumbles>stumbles || G.caught>0)){
            // collide() leaves px alone when it bounces the runner back; only lane changes.
            const hit=G.obstacles.find(o=>o.hit && o.kind==='rider' && o.knockT<STEP*1.5)||G.obstacles.find(o=>touching(sim,o));
            cause=!hit?'other':hit.kind==='rider'?'rider':(hit.kind==='cart'||hit.kind==='queue')?'wall':hit.kind;
            at=f;
        }
        stumbles=G.stumbles;
        watch?.(G,f);
        f++;
    }
    return {ok:!cause,cause,at,stumbles:G.stumbles,alive:!(G.caught>0),got:food.filter(s=>s.got)};
}

// --- one event ------------------------------------------------------------------------------
// Frame-by-frame: for each action, start from the middle lane inside the alley and act on every
// frame from 0.7 s before the release to 0.15 s after the meeting. A frame counts only if the
// runner then passes the scooter's tail and stays clear until one second after the meeting.
function scan(run,ev,{offsets=[0],actions=['left','right','up'],build=[]}={}){
    const {sim}=run,{CONFIG}=sim,e=ev.event,v=sim.speedAt(run.time(e.meet));
    const later=Math.max(...ev.fit.tails),until=e.meet+v*1+1,far=until+10;
    const tMeet=run.time(e.meet),tOpen=run.time(later+CONFIG.bodyHalfLen),tTail=run.time(later-CONFIG.bodyHalfLen);
    const z0=k=>Math.max(e.from+.5,later-1.2*v)+k*v*STEP;
    const out={v,tMeet,tOpen,tTail,tFirstDrawn:tMeet-OncomingRules().reach/(v+(ev.event.rider?.approach?.speed??CONFIG.riderSpeed)),
        tOpenSeen:run.time(later-6),actions:{}};
    for(const action of actions){
        const per=[];
        for(const k of offsets){
            // Start 1.2 s before the release (or at the wall head), a fraction of a step apart per offset.
            place(run,z0(k),0,e.from,far,{build});
            const t0=sim.G.t,first=Math.ceil((tOpen-.7-t0)/STEP),last=Math.floor((tMeet+.15-t0)/STEP);
            const frames=[];
            for(let f=Math.max(0,first);f<=last;f++){
                place(run,z0(k),0,e.from,far,{build});
                const r=play(run,[[f,action]],until);
                frames.push({f,t:t0+f*STEP,ok:r.ok,cause:r.cause});
            }
            per.push(windowOf(frames));
        }
        out.actions[action]=summarize(per,out);
    }
    // Negative controls: no input at all, and the earliest swipe the frames show.
    place(run,z0(0),0,e.from,far,{build});
    out.stay=play(run,[],until);
    return out;
}
function windowOf(frames){
    // The longest run of consecutive good frames; what fails just before and after it.
    let best=null,cur=null;
    for(const x of frames){
        if(x.ok){cur=cur||{from:x,to:x};cur.to=x;if(!best||cur.to.f-cur.from.f>best.to.f-best.from.f)best={...cur};}
        else cur=null;
    }
    if(!best)return {none:true,causes:[...new Set(frames.map(x=>x.cause))]};
    const before=frames.filter(x=>x.f<best.from.f),after=frames.filter(x=>x.f>best.to.f);
    const lastWall=before.filter(x=>x.cause==='wall').at(-1),firstRider=after.find(x=>x.cause==='rider');
    const holes=frames.filter(x=>x.ok && (x.f<best.from.f||x.f>best.to.f)).length;
    return {from:best.from.t,to:best.to.t,width:(best.to.f-best.from.f+1)*STEP,lastWall:lastWall?.t,firstRider:firstRider?.t,
        beforeCauses:[...new Set(before.map(x=>x.cause))],afterCauses:[...new Set(after.map(x=>x.cause))],strayOk:holes};
}
function summarize(per,ref){
    if(per.some(p=>p.none))return {none:true,per};
    const r=x=>+x.toFixed(3);
    const w=per.map(p=>p.width);
    return {width:r(Math.min(...w)),widthMax:r(Math.max(...w)),
        fromOpen:r(Math.max(...per.map(p=>p.from-ref.tOpen))),toMeet:r(Math.min(...per.map(p=>p.to-ref.tMeet))),
        lastWallToOpen:per.every(p=>p.lastWall!==undefined)?r(Math.max(...per.map(p=>p.lastWall-ref.tOpen))):null,
        firstRiderToMeet:per.every(p=>p.firstRider!==undefined)?r(Math.min(...per.map(p=>p.firstRider-ref.tMeet))):null,
        before:[...new Set(per.flatMap(p=>p.beforeCauses))],after:[...new Set(per.flatMap(p=>p.afterCauses))],
        strayOk:Math.max(...per.map(p=>p.strayOk)),
        delays:[0,.1,.2,.25].map(d=>per.every(p=>p.from+d<=p.to+1e-9))};
}
let rulesCache=null;
function OncomingRules(){
    if(!rulesCache){const ctx=vm.createContext({});vm.runInContext(source+';this.R=OncomingExit.RULES;',ctx);rulesCache=ctx.R;}
    return rulesCache;
}

// Everything generated in two runs, compared by value. Returns what differs outside `skip`
// ranges (pairs of distances), so a change can be held to the sections it was allowed in.
function signature(road,skip=[]){
    const r=n=>Math.round(n*1000)/1000;
    const out=x=>!skip.some(([a,b])=>x>=a-1e-6 && x<b+1e-6);
    const obstacles=road.obstacles.filter(o=>out(o.zMeet??o.z)).map(o=>[o.kind,o.lane,r(o.zMeet??o.z),r(o.len),o.row?1:0,o.dare?1:0,o.variant??null,o.festival?1:0].join()).sort();
    const snacks=road.snacks.filter(s=>out(s.z)).map(s=>[s.lane,r(s.z),r(s.y),s.gold?1:0,s.kind,s.roof?1:0].join()).sort();
    return {obstacles,snacks};
}
function diff(a,b){
    const count=list=>{const m=new Map();for(const x of list)m.set(x,(m.get(x)||0)+1);return m;};
    const res={};
    for(const key of ['obstacles','snacks']){
        const A=count(a[key]),B=count(b[key]),only=[];
        for(const [k,n] of A)if((B.get(k)||0)!==n)only.push('-'+k);
        for(const [k,n] of B)if((A.get(k)||0)!==n)only.push('+'+k);
        res[key]=only;
    }
    return res;
}

module.exports={STEP,BASE,MODULE,query,open,survey,place,play,scan,signature,diff,touching,OncomingRules};
