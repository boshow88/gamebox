const fs=require('node:fs'),assert=require('node:assert/strict');
require('../../js/games/tangle/geometry.js');require('../../js/games/tangle/simulation.js');require('../../js/games/tangle/templates.js');require('../../js/games/tangle/generator.js');
const G=TangleGeometry,S=TangleSimulation,C=TangleGenerator,results=[];let states=0;
global.window=globalThis;require('../../js/games/tangle/view.js');delete global.window;
for(const percent of [50,55,100,160,175,200,225,250]){
 const config=S.configuration({topology:'open',tube:.18*percent/100}),vertices=TangleView.mesh(config);
 for(let i=0;i<TangleView.SURFACE_VERTICES*6;i+=6){const p=Array.from(vertices.slice(i,i+3)),angle=Math.max(0,Math.min(Math.PI/2,Math.atan2(p[0],1-p[1])));assert.ok(Math.abs(G.length(G.sub(p,G.localPoint(angle)))-config.tube)<2e-7);}
}
if(process.argv.includes('--mesh-only')){console.log('mesh radius consistency passed');process.exit(0);}
if(process.argv.includes('--all-open')){
 let checked=0,cases=0;
 for(let count=2;count<=128;count++)for(let percent=50;percent<=250;percent+=5){
  const s=S.create({count,topology:'open',tube:.18*percent/100}),saved=s.snapshot(),local=G.localPoint(Math.PI/4);
  s.setMode('sliding');s.setDragResponse('adaptive');
  [0,Math.floor(count/2),count-1].forEach((segment,id)=>{const p=G.worldPoint(s.bodies[segment],local);s.grab(id,segment,local,G.add(p,[id%2?.5:-.5,.2,.1]));});
  const ticks=[50,55,100,160,175,200,225,250].includes(percent)?30:1;
  for(let i=0;i<ticks;i++){s.tick();S.validateState(s.state,s.config);checked++;}s.reset();assert.deepEqual(s.snapshot(),saved);cases++;
 }
 const report={passed:true,cases,states:checked,counts:'every integer 2–128',percent:'every 5% 50–250',ticks:'30 at eight priority thicknesses, 1 otherwise'};
 fs.mkdirSync('.cache',{recursive:true});fs.writeFileSync('.cache/expansion-open.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));process.exit(0);
}
for(let percent=50;percent<=250;percent+=5)for(const category of ['open','extended','coiled','freeform'])for(const count of category==='open'?[2,18,64,128]:C.COUNTS.filter(n=>C.categories(n).includes(category)))for(const seed of (category==='open'?[0]:[0,1,5])){
 const r=category==='open'?null:C.generate({category,count,percent,seed,candidate:category==='coiled'&&percent<=100?'constructive14':'existing'}),s=r?S.create(r.config,r.state):S.create({count,topology:'open',tube:.18*percent/100});
 s.setMode('sliding');s.setDragResponse('adaptive');const original=s.snapshot(),local=G.localPoint(Math.PI/4);
 for(let id=0;id<Math.min(3,count);id++){const segment=(id*7)%count,p=G.worldPoint(s.bodies[segment],local);s.grab(id,segment,local,G.add(p,[id%2?.5:-.5,.2,.1]));}
 for(let i=0;i<30;i++){s.tick();S.validateState(s.state,s.config);states++;}
 s.reset();assert.deepEqual(s.snapshot(),original);results.push({category,count,percent,seed,valid:true});
}
fs.mkdirSync('.cache',{recursive:true});fs.writeFileSync('.cache/expansion-check.json',JSON.stringify({states,results},null,2));console.log(JSON.stringify({states,cases:results.length,passed:true}));
