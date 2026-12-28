'use strict';
// Two quick swipes beside a long wall. The body clips the wall before it leaves its lane, so
// it has to bounce back to the open lane, exactly like a single swipe. The baseline bounced
// into the wall and ended the run when the stumble protection ran out.
const {load,homeQuery}=require('./run'),assert=require('node:assert/strict');
function run(kind,start,keys){
    const sim=load(homeQuery(343)),{G}=sim;
    sim.resetRun();
    Object.assign(G,{t:30,dist:1000,lane:start,px:start,fromLane:start,nextRowZ:Infinity,gate:null,
        startLeap:false,introChase:0,obstacles:[],snacks:[]});
    const [step,len]=kind==='cart'?[2,1.6]:[2.8,2.6];
    for(let i=0;i<30;i++)G.obstacles.push({kind,lane:0,z:995+i*step,len,row:i>0,variant:1,hit:false});
    let bounced=null;
    for(let f=0;f<110 && !G.caught;f++){
        for(const a of keys[f]||[])sim.act(a);
        const n=G.stumbles;
        sim.update(1/60);
        if(G.stumbles>n)bounced??=G.lane;
    }
    return {bounced,lane:G.lane,px:G.px,stumbles:G.stumbles,caught:G.deathReason};
}
let cases=0;
for(const kind of ['cart','queue'])for(const start of [-1,1]){
    const toward=start>0?'left':'right';
    for(const keys of [{10:[toward]},{10:[toward,toward]},{10:[toward],11:[toward]},{10:[toward],12:[toward]}]){
        const r=run(kind,start,keys);
        assert.deepEqual(r,{bounced:start,lane:start,px:start,stumbles:1,caught:null},JSON.stringify({kind,start,keys,r}));
        cases++;
    }
}
// Swiping back out of the scooter's lane: the clip must send the cat to the open side it is
// heading for, not back onto the scooter.
{
    const sim=load(homeQuery(343)),{G}=sim;
    sim.resetRun();
    Object.assign(G,{t:30,dist:1000,lane:1,px:.82,fromLane:0,nextRowZ:Infinity,gate:null,startLeap:false,introChase:0,
        snacks:[],obstacles:[{kind:'scooter',lane:1,z:1000,len:1.5,variant:1,hit:false}]});
    sim.act('left');
    sim.update(1/60);
    assert.equal(G.stumbles,1);
    assert.equal(G.lane,0);
    cases++;
}
// Clipping the scooter in lane 0 while a queue fills lane 1: the free side is back over the
// scooter, not the side the body leans to. Every take-off and swipe timing the baseline lives through.
{
    const wall=Array.from({length:9},(_,i)=>({kind:'queue',lane:1,z:1013.6+i*2.8,len:2.6,row:i>0,variant:1,hit:false}));
    let clipped=0;
    for(let jump=0;jump<40;jump++)for(let wait=6;wait<40;wait++){
        const sim=load(homeQuery(343)),{G}=sim;
        sim.resetRun();
        Object.assign(G,{t:30,dist:1000,lane:0,px:0,fromLane:0,nextRowZ:Infinity,gate:null,startLeap:false,introChase:0,snacks:[],
            obstacles:[{kind:'scooter',lane:0,z:1012,len:1.5,variant:1,hit:false},...wall.map(o=>({...o}))]});
        let bounced=false;
        for(let f=0;f<150 && !G.caught;f++){
            if(f===jump)sim.act('up');
            if(f===jump+wait)sim.act('right');
            const n=G.stumbles;
            sim.update(1/60);
            if(!bounced && G.stumbles>n && G.fromLane===0 && G.px>0){
                bounced=true;clipped++;
                assert.equal(G.lane,0,'bounced into the queue: '+JSON.stringify({jump,wait,px:G.px}));
            }
        }
    }
    assert(clipped>40,'clipped '+clipped);
    cases+=clipped;
}
// The same on a natural route, nothing arranged: this run died at 12.7 s with a one-sided check.
{
    const sim=load(homeQuery(5,true)),{G}=sim;
    sim.resetRun();
    const keys={270:'left',354:'up',414:'right',492:'right',618:'left',630:'left',699:'up',708:'right',711:'right'};
    for(let f=0;f<840 && !G.caught;f++){if(keys[f])sim.act(keys[f]);sim.update(1/60);}
    assert.equal(G.stumbles,1);
    assert.equal(G.deathReason,null);
    cases++;
}
console.log('側撞長排後彈回原本的空道，連按兩次也一樣：'+cases+' 組通過');
