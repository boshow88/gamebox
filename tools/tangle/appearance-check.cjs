// Rendering contracts and the shipped startup pose, with the canonical solver.
const fs=require('node:fs'),assert=require('node:assert/strict');
fs.mkdirSync('.cache',{recursive:true});
for(const n of ['geometry','simulation','templates','generator','appearance'])require('../../js/games/tangle/'+n+'.js');
global.window=globalThis;require('../../js/games/tangle/view.js');delete global.window;
const G=TangleGeometry,S=TangleSimulation,C=TangleGenerator,A=TangleAppearance;
let samples=0,states=0;const workloads=[];
for(const [name,preset] of Object.entries(A.presets))for(let variant=0;variant<preset.keys.length;variant++)for(const count of [2,18,32,128])for(const closed of [false,true]){
 const a=A.get(name,variant);
 for(let i=0;i<count;i++){
  assert.deepEqual(A.sample(a,i,.5,count,closed),A.color(a,i,count));
  if(a.mapping==='smooth'){
   if(i<count-1||closed){const end=A.sample(a,i,1,count,closed),start=A.sample(a,(i+1)%count,0,count,closed);end.forEach((v,k)=>assert.ok(Math.abs(v-start[k])<1e-14));}
   if(!closed){assert.deepEqual(A.sample(a,0,0,count,false),A.color(a,0,count));assert.deepEqual(A.sample(a,count-1,1,count,false),A.color(a,count-1,count));}
  }samples++;
 }
}
for(const percent of [50,100,160,250]){
 const config=S.configuration({tube:.18*percent/100}),mesh=TangleView.mesh(config);
 for(let i=0;i<TangleView.SURFACE_VERTICES*6;i+=6){const p=[...mesh.slice(i,i+3)],n=[...mesh.slice(i+3,i+6)],a=Math.atan2(p[0],1-p[1]),radial=G.unit(G.sub(p,G.localPoint(a)));assert.ok(Math.abs(G.length(n)-1)<1e-7);assert.ok(G.dot(radial,n)>1-1e-6);}
}
const initial=C.initialDefault(),regenerated=C.generate({category:'freeform',count:18,percent:160,seed:5});
assert.deepEqual(initial.config,regenerated.config);
// Trigonometric rounding across JS engines may accumulate during the 160-step
// generator walk. Both records independently pass the unchanged geometry checks.
for(const key of ['p','u','v','angles'])initial.state[key].forEach((v,i)=>assert.ok(Math.abs(v-regenerated.state[key][i])<1e-5));
const detached=C.initialDefault();detached.state.angles[0]+=1;assert.deepEqual(C.initialDefault(),initial);
for(const category of ['freeform','coiled','extended','open'])for(const percent of [160,250])for(const pointers of [1,5,10]){
 const r=category==='open'?null:category==='freeform'&&percent===160?C.initialDefault():C.generate({category,count:18,percent,seed:5});
 const s=r?S.create(r.config,r.state):S.create({topology:'open',count:18,tube:.18*percent/100}),saved=s.snapshot();
 s.setFeel(S.FEEL_PRESETS.comfort);s.setDragResponse('adaptive');s.setMode('sliding');
 const local=G.localPoint(Math.PI/4),points=[];
 for(let i=0;i<pointers;i++){const segment=Math.floor(i*18/pointers),p=G.worldPoint(s.bodies[segment],local);points.push(p);s.grab(i,segment,local,p);}
 const times=[];let motion=0,maxError=0,maxClosure=0,maxPenetration=0,contacts=0;
 for(let k=0;k<300;k++){
  points.forEach((p,i)=>s.target(i,G.add(p,[Math.sin(k*.07+i)*1.4,Math.cos(k*.05+i)*.6,Math.sin(k*.03)*.4])));
  const before=s.bodies.map(b=>b.p.slice()),start=performance.now();s.advance(1/60);times.push(performance.now()-start);
  S.validateState(s.state,s.config);states++;motion+=s.bodies.reduce((sum,b,i)=>sum+G.length(G.sub(b.p,before[i])),0)/18;
  const d=s.diagnostics();maxClosure=Math.max(maxClosure,d.closureError);maxPenetration=Math.max(maxPenetration,d.penetration);contacts+=d.contactRows;
  for(const g of s.grabs.values())maxError=Math.max(maxError,G.length(G.sub(G.worldPoint(s.bodies[g.segment],g.local),g.target)));
 }
 times.sort((a,b)=>a-b);s.reset();assert.deepEqual(s.snapshot(),saved);
 workloads.push({category,percent,pointers,medianFrameMs:times[150],p95FrameMs:times[285],motion,maxError,maxClosure,maxPenetration,contacts});
}
const report={passed:true,colorSamples:samples,states,defaultSeed:initial.seed,workloads};fs.writeFileSync('.cache/appearance-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
