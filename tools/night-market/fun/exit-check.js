// node tools/night-market/fun/exit-check.js [first route] [routes=12]
// exit=close: two walls, out through the middle, a visitor half a second behind the exit. With the game's
// own physics, for every one of them on these roads:
//   it does ask for a dodge, left and right both work, and there is time enough to be late
//   whoever comes to it in a side lane can still get to the middle, .12 s early or late
// and it comes up about once in two minutes, never with exit=old.
'use strict';
const assert=require('node:assert/strict'),{load,entryQuery}=require('../night/run'),{survey}=require('../pace/sim'),L=require('./least');
const [first=1,routes=12]=process.argv.slice(2).map(Number),SECONDS=200,HALF=.3,SLACK=.12;
const still={vy:0,slideT:-1,buffered:null,caught:0,deathReason:null,dash:0,graceT:0,choices:null,popups:[],stumbles:0,nextRowZ:1e6};
const end=o=>o.z+o.len,wall=o=>o.kind==='queue'||o.kind==='cart';
const windows=[],gaps=[],perRun=[];
for(let r=first;r<first+routes;r++){
    const sim=load(entryQuery(r)),road=survey(sim,SECONDS),log=sim.window.NightMarketCourse.style.log.filter(s=>s.id==='X1'&&s.end<road.end).map(s=>({...s}));
    assert(!survey(load(entryQuery(r).replace('exit=close','exit=old')),SECONDS).obstacles.some(o=>o.piece==='X1'),'關掉了還是出現');
    perRun.push(log.length);
    sim.resetRun();sim.update(1/60);
    const {G}=sim;
    for(const s of log){
        const made=road.obstacles.filter(o=>o.piece==='X1'&&(o.zMeet??o.z)>=s.z&&(o.zMeet??o.z)<s.end),who=made.find(o=>o.kind==='rider');
        assert(who&&made.filter(o=>o.kind==='rider').length===1&&made.filter(wall).length===made.length-1);
        const tail=Math.max(...made.filter(wall).map(end)),t0=road.time(tail),v=sim.speedAt(t0),out=tail+HALF;
        gaps.push(road.time(who.zMeet)-road.time(out));
        const from=out-.9*v,near=road.obstacles.filter(o=>(o.zMeet??o.z)<who.zMeet+4&&end(o)>from-5&&o.z>from-60);
        const go=(n,side)=>{
            Object.assign(G,still,{dist:from,t:road.time(from),lane:0,px:0,fromLane:0,y:0,launchY:0,camLift:0,snacks:[],obstacles:near.map(o=>({...o,hit:false,passed:false}))});
            for(let k=0;G.dist<who.zMeet+3&&k<200;k++){if(k===n)sim.act(side);sim.update(1/60);if(G.caught||G.stumbles)return false;}
            return true;
        };
        assert(!go(-1),`路線 ${r} ${s.z.toFixed(0)}：不閃也過得去`);
        for(const side of ['left','right']){
            const good=[];for(let n=0;n<110;n++)if(go(n,side))good.push(n);
            assert(good.length,`路線 ${r} ${s.z.toFixed(0)}：往${side}躲不掉`);
            windows.push(good.length/60);
        }
        // Into the middle in time, from every lane.
        const a=s.z-10,span=road.time(who.zMeet)+.6-road.time(a),things=made.map(o=>{
            const x=o.zMeet??o.z;return {kind:'shut',lane:o.lane,t0:road.time(x)-road.time(a)-SLACK,t1:road.time(x+(o===who?2.2:o.len))-road.time(a)+SLACK};});
        for(const lane of [0,1,2])assert(L.solve(L.grid(things,span),L.OURS,lane).ok,`路線 ${r} ${s.z.toFixed(0)}：從第 ${lane+1} 道來不及進中間`);
    }
}
const f=a=>`${Math.min(...a).toFixed(2)}～${Math.max(...a).toFixed(2)}`,n=perRun.reduce((x,y)=>x+y,0);
assert(n>=routes&&Math.min(...gaps)>=.45&&Math.max(...gaps)<=.65,'距離不對 '+f(gaps));
assert(Math.min(...windows)>=.25,'時間太緊 '+f(windows));
console.log(`PASS 出口就要閃：${routes} 條路 ${n} 次，約 ${(routes*SECONDS/60/n).toFixed(1)} 分鐘一次；出口到交會 ${f(gaps)} 秒；左右都躲得掉，可以按的時間 ${f(windows)} 秒`);
