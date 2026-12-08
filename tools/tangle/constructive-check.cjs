// Research invariants, numerical robustness and interaction checks. No new physics.
const fs=require('node:fs'),assert=require('node:assert/strict'),X=require('./constructive-search.cjs');
const {fit}=require('./metrics.cjs'),G=TangleGeometry,S=TangleSimulation,C=TangleGenerator;
fs.mkdirSync('.cache',{recursive:true});
const open=X.stageA(),ideal=open.filter(x=>x.pattern.length===1),rng=C.random(33118);
let candidates;
if(process.argv.includes('--from-search')){
 const results=JSON.parse(fs.readFileSync('.cache/constructive-preserved.json','utf8')).output;
 const locality=JSON.parse(fs.readFileSync('.cache/constructive-locality.json','utf8')).find(x=>x.coil===13&&x.side==='last');
 const single=locality.valid.slice().sort((a,b)=>a.quality.shapeDeviation-b.quality.shapeDeviation)[0];
 candidates=[{...single,coil:13,level:'L1-one-end',seed:locality.seed,sourceTrial:single.trial},results.find(x=>x.coil===14&&x.level==='L1-wide')].map(x=>{
  const id='constructive'+x.coil,h=ideal.find(y=>y.count===x.coil);
  const entry={label:'Constructive '+x.coil+' + '+(18-x.coil),coilSegments:x.coil,angles:x.state.angles,
   provenance:{search:'constructive',level:x.level,searchSeed:x.seed,sourceTrial:x.sourceTrial,helixMean:h.mean,changedJoints:x.quality.changedJoints}};
  TangleShapeTemplates.coiledCandidates[id]=entry;return [id,entry];
 });
}else candidates=Object.entries(TangleShapeTemplates.coiledCandidates).filter(([id])=>id.startsWith('constructive'));
assert.equal(candidates.length,2);
if(process.argv.includes('--benchmark')){
 const reports=[],cases=['existing','return3','constructive13','constructive14'].flatMap(candidate=>['baseline','adaptive'].map(response=>({candidate,response})));
 // Repeat in alternating order: a late host-load or JIT change must not be
 // mistaken for a particular candidate's solver cost. Retain every raw run.
 for(let round=0;round<3;round++)for(const {candidate,response} of (round%2?cases.slice().reverse():cases)){
  const r=C.generate({category:'coiled',candidate}),s=S.create(r.config,r.state),local=G.localPoint(Math.PI/4),before=s.bodies.map(b=>G.worldPoint(b,local)),indices=[1,8,15];
  s.setMode('sliding');s.setFeel(S.FEEL_PRESETS.comfort);s.setDragResponse(response);indices.forEach((i,id)=>s.grab(id,i,local,before[i],id===0));
  let ms=0,cpuMicros=0,error=0,travel=0,last=before[8],deformation=0;
  for(let k=0;k<600;k++){
   const strength=k<120?.12:k<300?2:k<420?-2:3;
   s.target(1,G.add(before[8],[Math.sin(k*.025)*strength,.3*strength,0]));s.target(2,G.add(before[15],k>=420?[-strength,Math.cos(k*.03),.5]:[0,0,0]));
   const cpuStart=process.cpuUsage(),start=performance.now();s.tick();ms+=performance.now()-start;const cpu=process.cpuUsage(cpuStart);cpuMicros+=cpu.user+cpu.system;S.validateState(s.state,s.config);
   const p=G.worldPoint(s.bodies[8],local);travel+=G.length(G.sub(p,last));last=p;error+=G.length(G.sub(p,s.grabs.get(1).target));
   if(k%60===59)deformation=Math.max(deformation,fit(before,s.bodies.map(b=>G.worldPoint(b,local))).alignedRMS);
  }
  const d=s.diagnostics();reports.push({candidate,response,round,msPerTick:ms/600,cpuMsPerTick:cpuMicros/600000,meanError:error/600,speed:travel/5,deformation,accepted:d.accepted,rejected:d.rejected,slidingSteps:d.slidingSteps,backtracks:d.backtracks});
 }
 const summary=cases.map(({candidate,response})=>{
  const runs=reports.filter(x=>x.candidate===candidate&&x.response===response),times=runs.map(x=>x.msPerTick).sort((a,b)=>a-b),cpu=runs.map(x=>x.cpuMsPerTick).sort((a,b)=>a-b);
  for(const x of runs)for(const key of ['meanError','speed','deformation','accepted','rejected','slidingSteps','backtracks'])assert.equal(x[key],runs[0][key]);
  return {...runs[0],msPerTick:times[1],wallRange:[times[0],times[2]],cpuMsPerTick:cpu[1],cpuRange:[cpu[0],cpu[2]]};
 });
 fs.writeFileSync('.cache/constructive-benchmark.json',JSON.stringify({states:14400,node:process.version,rounds:3,order:'forward/reverse/forward',reports,summary},null,2));console.log(JSON.stringify(summary,null,2));process.exit(0);
}
for(const h of open)S.validateState(h.state,h.config);
for(const h of ideal){
 assert.ok(h.quality.coilGap>0&&h.quality.coilGap<5e-6);assert.ok(h.minAxialIncrement>0);assert.ok(h.quality.radialCV<.0001);
 const a=h.mean,theta=Math.acos((Math.cos(a)-1)/2),axis=G.unit([1,1,1/Math.tan(a/2)]),advance=G.dot([1,1,0],axis);
 assert.ok(Math.abs(h.quality.turns-h.count*theta/(2*Math.PI))<2e-5);
 // The exact tangent on every rigid arc has positive projection on this screw axis.
 for(const b of G.forward(h.state,h.config))assert.ok(G.dot(b.u,axis)>0&&G.dot(b.v,axis)>0);
 assert.ok(Math.abs(h.quality.pitch-2*Math.PI*advance/theta)<3e-5);
}
// Verify the short-return identities against random rigid chains, not just the
// particular failed target. They include the entering and leaving joint axes.
for(let k=0;k<100;k++)for(const count of [2,3]){
 const state=X.stateFor(Array.from({length:count-1},()=>rng()*Math.PI*2)),b=G.forward(state,S.configuration({count,topology:'open'}));
 const a=b[0].u,z=b.at(-1).v,d=G.sub(b.at(-1).end,b[0].p);
 if(count===2){const x=G.mul(G.sub(G.sub(d,a),z),.5);assert.ok(Math.abs(G.dot(G.sub(d,a),G.sub(d,a))-5)<1e-12);assert.ok(Math.abs(G.dot(x,x)-1)<1e-12&&Math.abs(G.dot(x,a))<1e-12&&Math.abs(G.dot(x,z))<1e-12);}
 else{const v=G.sub(G.sub(d,a),z);assert.ok(Math.abs(G.dot(v,v)-8)<1e-12);}
}
for(const h of ideal.slice(0,2)){const q=X.shortReturnConditions(h);assert.ok(Math.abs(q.positionSphereResidual??q.combinedPositionAxisResidual)>1);}
// Independent finite-difference check of the offline IK Jacobian.
const probe=X.stateFor(TangleShapeTemplates.coiledCandidates.return3.angles),e=X.endpoint(probe),J=X.jacobian(e.bodies);
for(let i=0;i<17;i++){const p=X.stateFor(probe.angles);p.angles[i]+=1e-6;const next=X.endpoint(p);for(let j=0;j<6;j++)assert.ok(Math.abs((next.residual[j]-e.residual[j])/1e-6-J[i][j])<5e-6);}
assert.equal(X.rank(J),5);
let states=0,maxPosition=0,maxAxis=0,maxPenetration=0,maxRigidity=0;const runs=[],roots=[],robustness=[];
function validate(s){const d=S.validateState(s.state,s.config);states++;maxPosition=Math.max(maxPosition,d.positionError);maxAxis=Math.max(maxAxis,d.axisError);maxPenetration=Math.max(maxPenetration,d.penetration);maxRigidity=Math.max(maxRigidity,d.rigidityError);}
for(const [candidate,entry] of candidates){
 const h=ideal.find(x=>x.count===entry.coilSegments),config=S.configuration(),raw=X.stateFor(entry.angles),q=X.shapeMetrics(raw,h),changed=entry.provenance.changedJoints;
 assert.deepEqual(changed,entry.coilSegments===13?[12]:[1,13]);assert.ok(q.axialBacktrack<1e-8);
 for(let i=0;i<h.count-1;i++)if(!changed.includes(i+1))assert.equal(raw.angles[i],h.mean);
 S.validateState(JSON.parse(JSON.stringify(raw)),config);
 const rounded=X.stateFor(raw.angles.map(a=>+a.toFixed(11)));S.validateState(rounded,config);
 let perturbations=0;
 for(let k=0;k<256;k++){const p=X.stateFor(raw.angles.map(a=>a+(rng()-.5)*2e-9));S.validateState(p,config);perturbations++;}
 const compatibility={};for(let percent=60;percent<=175;percent+=5){
  let valid=false;try{C.validate(C.generate({category:'coiled',candidate,percent}));valid=true;}catch(_){}
  assert.equal(valid,percent<=100);compatibility[percent]=valid;
 }
 robustness.push({candidate,quality:q,perturbations,roundedDecimals:11,compatibility,collision:X.collisionDiagnosis(raw,config)});
 for(const percent of [60,100])for(const mode of ['legacy','reshape','move','sliding'])for(const preset of ['relaxed','comfort','inspired'])for(const response of ['baseline','adaptive']){
  const r=C.generate({category:'coiled',candidate,percent}),s=S.create(r.config,r.state),local=G.localPoint(Math.PI/4),before=s.bodies.map(b=>G.worldPoint(b,local)),indices=[1,8,15];
  s.setMode(mode);s.setFeel(S.FEEL_PRESETS[preset]);s.setDragResponse(response);indices.forEach((i,id)=>s.grab(id,i,local,before[i],id===0));
  let ms=0,error=0,travel=0,last=before[8],deformation=0;
  for(let k=0;k<300;k++){
   const strength=k<60?.12:k<150?2:k<210?-2:3;
   s.target(1,G.add(before[8],[Math.sin(k*.05)*strength,.3*strength,0]));s.target(2,G.add(before[15],k>=210?[-strength,Math.cos(k*.06),.5]:[0,0,0]));
   const start=performance.now();s.tick();ms+=performance.now()-start;validate(s);
   const p=G.worldPoint(s.bodies[8],local);travel+=G.length(G.sub(p,last));last=p;error+=G.length(G.sub(p,s.grabs.get(1).target));
   if(k%30===29)deformation=Math.max(deformation,fit(before,s.bodies.map(b=>G.worldPoint(b,local))).alignedRMS);
  }
  const d=s.diagnostics();runs.push({candidate,percent,mode,preset,response,msPerTick:ms/300,meanError:error/300,speed:travel/2.5,deformation,accepted:d.accepted,rejected:d.rejected,slidingSteps:d.slidingSteps,backtracks:d.backtracks});
  if(mode==='sliding'&&response==='adaptive'&&preset==='relaxed')assert.ok(deformation>.02,'Default interaction must deform '+candidate);
  s.releaseAll();s.reset();assert.deepEqual(s.state,r.state);assert.equal(s.grabs.size,0);assert.equal(s.dragResponse,response);assert.deepEqual(s.feel,S.FEEL_PRESETS[preset]);
  s.setThickness(60);s.setThickness(100);const saved=s.snapshot();assert.throws(()=>s.setThickness(150));assert.deepEqual(s.snapshot(),saved);
 }
 const original=C.generate({category:'coiled',candidate});
 for(let root=0;root<18;root++)for(const response of ['baseline','adaptive']){
  const r=C.reindex(original,root),s=S.create(r.config,r.state),local=G.localPoint(Math.PI/4),before=s.bodies.map(b=>G.worldPoint(b,local));
  s.setMode('sliding');s.setFeel(S.FEEL_PRESETS.comfort);s.setDragResponse(response);
  const indices=[1,8,15].map(i=>(i-root+18)%18);indices.forEach((i,id)=>s.grab(id,i,local,before[i],id===0));
  for(let k=0;k<150;k++){s.target(1,G.add(before[indices[1]],[2*Math.sin(k*.05),.6,0]));s.target(2,G.add(before[indices[2]],[-1,.3*Math.cos(k*.05),.2]));s.tick();validate(s);}
  roots.push({candidate,root,response,deformation:fit(before,s.bodies.map(b=>G.worldPoint(b,local))).alignedRMS,rejected:s.diagnostics().rejected});
  s.reset();assert.deepEqual(s.state,r.state);
 }
 console.log(JSON.stringify({completed:candidate,states}));
}
const vm=require('node:vm'),{execFileSync}=require('node:child_process'),old=vm.createContext({});
for(const name of ['geometry','simulation','templates','generator'])vm.runInContext(execFileSync('git',['show','583619f:js/games/tangle/'+name+'.js'],{encoding:'utf8'}),old);
for(const category of ['baseline','coiled','extended','freeform','surprise'])for(const percent of [60,100,150,175])for(const seed of [0,1,5]){
 const options={category,percent,seed};assert.equal(JSON.stringify(C.generate(options)),JSON.stringify(old.TangleGenerator.generate(options)));
}
for(const candidate of ['return3','return4'])for(const percent of [60,100])assert.equal(JSON.stringify(C.generate({category:'coiled',candidate,percent})),JSON.stringify(old.TangleGenerator.generate({category:'coiled',candidate,percent})));
const result={passed:true,states,maxPosition,maxAxis,maxPenetration,maxRigidity,defaultsAndPreviousCandidatesExact:true,open:ideal,robustness,runs,roots};
fs.writeFileSync('.cache/constructive-check.json',JSON.stringify(result,null,2));console.log(JSON.stringify({passed:true,states,maxPosition,maxAxis,maxPenetration,maxRigidity,defaultsAndPreviousCandidatesExact:true}));
