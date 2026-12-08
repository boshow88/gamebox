const assert=require('node:assert/strict');
require('../../js/games/tangle/geometry.js');require('../../js/games/tangle/simulation.js');require('../../js/games/tangle/generator.js');
require('../../js/games/tangle/templates.js');
const G=TangleGeometry,S=TangleSimulation,C=TangleGenerator;
const baseline=S.create(),record=C.record(baseline.config,baseline.state,'baseline',0),source=JSON.stringify(record);
for(let root=0;root<18;root++){
 const r=C.reindex(record,root),b=G.forward(r.state,r.config);C.validate(r);
 b.forEach((x,i)=>assert.ok(G.length(G.sub(x.p,baseline.bodies[(i+root)%18].p))<1e-7));
}
assert.equal(JSON.stringify(record),source);
for(const mutate of [r=>r.state.p[0]=NaN,r=>r.state.u[0]=2,r=>r.state.angles.pop(),r=>r.state.angles[2]+=.1,r=>r.generatorVersion=99]){
 const r=JSON.parse(source);mutate(r);assert.throws(()=>C.validate(r));
}
const sim=S.create(record.config,record.state);record.state.p[0]+=1;sim.reset();assert.equal(JSON.stringify(sim.snapshot()),JSON.stringify(baseline.snapshot()));
for(const percent of [60,100,135,150,175])for(const seed of [0,1]){
 const r=C.generate({category:'coiled',seed,percent});C.validate(r);assert.ok(r.quality.coil.turns>2.9&&r.quality.coil.turns<3.5&&r.quality.coil.radialCV<.12);assert.equal(r.details.returnSegments,percent<=150?5:6);
 assert.deepEqual(r.state,C.generate({category:'coiled',seed:99,percent}).state);
}
for(const count of [4,8,12,16,18,20,24,32])for(const percent of [60,100,135,150,175]){
 const r=C.generate({category:'extended',count,percent});C.validate(r);assert.ok(r.quality.elongation<1.1&&r.quality.planarity<.05);
 const s=S.create(r.config,r.state);s.setMode('sliding');const local=G.localPoint(Math.PI/4),p=G.worldPoint(s.bodies[0],local);s.grab(0,0,local,p);
 for(let k=0;k<60;k++){s.target(0,G.add(p,[.2*Math.sin(k*.1),0,0]));s.tick();S.validateState(s.state,s.config);}s.reset();assert.deepEqual(s.state,r.state);
}
const round=C.generate({category:'extended',seed:0}),long=C.generate({category:'extended',seed:1});assert.ok(long.quality.elongation>2.5&&round.quality.elongation<1.1);
const results=[],descriptors=[];let minimumDeformation=Infinity;
const descriptor=r=>{const p=G.forward(r.state,r.config).map(b=>G.worldPoint(b,G.localPoint(Math.PI/4))),d=[];for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++)d.push(G.length(G.sub(p[i],p[j])));return d.sort((a,b)=>a-b);};
for(const count of C.COUNTS.filter(n=>n!==4))for(const percent of [60,100,135,175])for(let seed=0;seed<8;seed++){
 const start=performance.now(),r=C.generate({category:'freeform',count,percent,seed}),ms=performance.now()-start;C.validate(r);
 assert.deepEqual(C.generate({category:'freeform',count,percent,seed}),r);
 const original=C.generate({category:r.details.startCategory,count,percent,seed}),before=descriptor(original),after=descriptor(r);
 const deformation=Math.sqrt(before.reduce((sum,x,i)=>sum+(x-after[i])**2,0)/before.length);minimumDeformation=Math.min(minimumDeformation,deformation);assert.ok(deformation>.01);
 results.push({count,percent,seed,ms,accepted:r.details.accepted,clearance:r.quality.clearance});
 if(count===18&&percent===175)descriptors.push(descriptor(r));
 const s=S.create(r.config,r.state);s.setMode('sliding');s.setFeel(S.FEEL_PRESETS.comfort);const local=G.localPoint(Math.PI/4);
 for(let i=0;i<3;i++){const segment=i*2,p=G.worldPoint(s.bodies[segment],local);s.grab(i,segment,local,G.add(p,[.2,-.1,.1]));}
 for(let i=0;i<30;i++){s.tick();S.validateState(s.state,s.config);}s.reset();assert.deepEqual(s.state,r.state);
}
let minimumDiversity=Infinity;for(let i=0;i<descriptors.length;i++)for(let j=i+1;j<descriptors.length;j++){const rms=Math.sqrt(descriptors[i].reduce((sum,x,k)=>sum+(x-descriptors[j][k])**2,0)/descriptors[i].length);minimumDiversity=Math.min(minimumDiversity,rms);}assert.ok(minimumDiversity>.05);
for(const options of [{category:'coiled',count:8},{category:'extended',count:10},{category:'freeform',count:4},{category:'extended',seed:NaN},{category:'extended',percent:200},{category:'bogus'},{generatorVersion:99}])assert.throws(()=>C.generate(options));
for(const seed of [0,1,0xffffffff])C.validate(C.generate({category:'surprise',seed}));
for(const category of ['coiled','extended','freeform']){
 const r=C.generate({category,seed:5,percent:175}),b=G.forward(r.state,r.config);
 for(let root=0;root<18;root++){const reindexed=C.reindex(r,root),q=G.forward(reindexed.state,reindexed.config);q.forEach((body,i)=>assert.ok(G.length(G.sub(body.p,b[(i+root)%18].p))<1e-7));}
}
let seedRefusals=0;for(let seed=0;seed<16;seed++){
 const r=C.generate({category:'freeform',percent:60,seed}),s=S.create(r.config,r.state),saved=JSON.stringify(s.snapshot());
 try{s.setThickness(175);}catch(_){seedRefusals++;assert.equal(JSON.stringify(s.snapshot()),saved);}s.reset();S.validateState(s.state,s.config);
}assert.ok(seedRefusals>0);
console.log(JSON.stringify({generated:results.length,minimumDiversity,minimumDeformation,seedRefusals,maximumMs:Math.max(...results.map(r=>r.ms)),meanMs:results.reduce((s,r)=>s+r.ms,0)/results.length,results},null,2));
