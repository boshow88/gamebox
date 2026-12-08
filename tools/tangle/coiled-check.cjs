// Offline refinement research and independent candidate measurements. No runtime search.
const fs=require('node:fs'),assert=require('node:assert/strict');
require('../../js/games/tangle/geometry.js');require('../../js/games/tangle/simulation.js');require('../../js/games/tangle/generator.js');require('../../js/games/tangle/templates.js');
const G=TangleGeometry,S=TangleSimulation,C=TangleGenerator;
function measure(state,config,coil){
 const q=C.coilQuality(state,config,coil),bodies=G.forward(state,config),caps=G.capsules(bodies,config);
 let coilGap=Infinity;for(let i=0;i<coil;i++)for(let j=i+2;j<coil;j++)for(let x=0;x<8;x++)for(let y=0;y<8;y++)coilGap=Math.min(coilGap,Math.sqrt(G.segmentDistance2(caps[i].points[x],caps[i].points[x+1],caps[j].points[y],caps[j].points[y+1]))-caps[i].r-caps[j].r);
 const right=G.unit(G.cross(q.axis,bodies[0].u)),up=G.cross(q.axis,right),points=caps.slice(0,coil).flatMap(c=>c.points).map(p=>[G.dot(p,right),G.dot(p,up)]);
 const mean=[0,1].map(k=>points.reduce((s,p)=>s+p[k],0)/points.length),z=points.map(p=>G.sub([p[0],p[1],0],[...mean,0]));
 const xx=z.reduce((s,p)=>s+p[0]**2,0),xy=z.reduce((s,p)=>s+p[0]*p[1],0),yy=z.reduce((s,p)=>s+p[1]**2,0),bx=z.reduce((s,p)=>s+p[0]*G.dot(p,p)/2,0),by=z.reduce((s,p)=>s+p[1]*G.dot(p,p)/2,0),det=xx*yy-xy*xy;
 const center=[mean[0]+(bx*yy-by*xy)/det,mean[1]+(by*xx-bx*xy)/det],radial=p=>Math.hypot(G.dot(p,right)-center[0],G.dot(p,up)-center[1]);
 const radii=caps.slice(0,coil).flatMap(c=>c.points).map(radial),meanRadius=radii.reduce((s,x)=>s+x,0)/radii.length;
 const returnRadius=Math.max(...caps.slice(coil).flatMap(c=>c.points).map(radial));
 return {...q,radialCV:Math.sqrt(radii.reduce((s,x)=>s+(x-meanRadius)**2,0)/radii.length)/meanRadius,meanRadius,coilGap,pitchSurfaceGap:q.pitch-2*config.tube,returnRadius,returnExcess:returnRadius-meanRadius,returnLength:(18-coil)*Math.PI/2,...C.quality(state,config)};
}
if(require.main===module){
if(process.argv.includes('--candidates')){
 require('./coiled-analysis.js');const A=TangleCoiledAnalysis,{fit}=require('./metrics.cjs'),catalog=['existing',...Object.keys(TangleShapeTemplates.coiledCandidates)];
 const compatibility=[],measurements=[],runs=[];let states=0,maxPosition=0,maxAxis=0,maxPenetration=0,maxRigidity=0;
 for(const candidate of catalog){
  const entry=candidate==='existing'?TangleShapeTemplates.coiledRefined[0]:TangleShapeTemplates.coiledCandidates[candidate];
  const state={p:[0,0,0],u:[1,0,0],v:[0,1,0],angles:entry.angles},row={candidate,percent:{}};
  for(const percent of [60,100,150,175]){
   const config=S.configuration({tube:.18*percent/100});try{S.validateState(state,config);row.percent[percent]=true;}catch(_){row.percent[percent]=false;}
   if(candidate!=='existing')assert.equal(C.candidates(percent).includes(candidate),row.percent[percent]);
   if(!row.percent[percent]&&candidate!=='existing')assert.throws(()=>C.generate({category:'coiled',percent,candidate}));
  }
  compatibility.push(row);const q=A.measure(state,S.configuration(),entry.coilSegments);measurements.push({candidate,...q});
  assert.equal(q.perSegment.length,entry.coilSegments);assert.ok(q.perSegment.every(x=>x.turns>.12&&x.turns<.38),'Every designated coil arc must advance around the fitted cylinder.');
  const axis=G.unit([1,2,3]),transform=p=>G.rotate(p,axis,1.1),rotated={p:G.add(transform(state.p),[7,-3,2]),u:transform(state.u),v:transform(state.v),angles:state.angles};
  const rotatedQ=A.measure(rotated,S.configuration(),entry.coilSegments);
  for(const key of ['pitch','radialCV','returnExcess','width','totalHeight','depth'])assert.ok(Math.abs(rotatedQ[key]-q[key])<.003,key+' must not depend on camera or rigid pose');
  for(let percent=60;percent<=175;percent+=5){
   if(candidate!=='existing'&&!C.candidates(percent).includes(candidate))continue;
   const r=C.generate({category:'coiled',percent,candidate});C.validate(r);const s=S.create(r.config,r.state);s.reset();assert.deepEqual(s.state,r.state);
  }
  for(const percent of [60,100]){
   const r=C.generate({category:'coiled',percent,candidate}),s=S.create(r.config,r.state);s.setThickness(60);s.setThickness(100);assert.deepEqual(s.state,r.state);
   const before=s.snapshot();assert.throws(()=>s.setThickness(150));assert.deepEqual(s.snapshot(),before);s.reset();S.validateState(s.state,s.config);
   for(const mode of ['legacy','reshape','move','sliding'])for(const preset of ['relaxed','comfort','inspired'])for(const response of ['baseline','adaptive']){
    const sim=S.create(r.config,r.state),local=G.localPoint(Math.PI/4),before=sim.bodies.map(b=>G.worldPoint(b,local));
    sim.setMode(mode);sim.setFeel(S.FEEL_PRESETS[preset]);sim.setDragResponse(response);
    const indices=[1,8,15],starts=indices.map(i=>before[i]);indices.forEach((i,id)=>sim.grab(id,i,local,starts[id],id===0));
    let ms=0,error=0,travel=0,last=starts[1],peakDeformation=0;
    for(let k=0;k<600;k++){
     const strength=k<120?.12:k<300?2:k<420?-2:3;
     sim.target(1,G.add(starts[1],[Math.sin(k*.025)*strength,.3*strength,0]));
     sim.target(2,G.add(starts[2],k>=420?[-strength,Math.cos(k*.03),.5]:[0,0,0]));
     const start=performance.now();sim.tick();ms+=performance.now()-start;
     const d=S.validateState(sim.state,sim.config);maxPosition=Math.max(maxPosition,d.positionError);maxAxis=Math.max(maxAxis,d.axisError);maxPenetration=Math.max(maxPenetration,d.penetration);maxRigidity=Math.max(maxRigidity,d.rigidityError);states++;
     const now=G.worldPoint(sim.bodies[8],local);travel+=G.length(G.sub(now,last));last=now;error+=G.length(G.sub(now,sim.grabs.get(1).target));
     if(k%60===59)peakDeformation=Math.max(peakDeformation,fit(before,sim.bodies.map(b=>G.worldPoint(b,local))).alignedRMS);
    }
    const d=sim.diagnostics(),run={candidate,percent,mode,preset,response,msPerTick:ms/600,meanError:error/600,acceptedSpeed:travel/5,peakDeformation,accepted:d.accepted,rejected:d.rejected,backtracks:d.backtracks,contactSteps:d.contactSteps,slidingSteps:d.slidingSteps,tangentTravel:d.tangentTravel};runs.push(run);
    // Dense shapes can legitimately lock in Legacy/Reshape. Record this instead
    // of weakening geometry; the default Sliding interaction must remain playable.
    if(peakDeformation<.001&&mode!=='move')console.log(JSON.stringify({limitedMotion:run}));
    if(mode==='sliding'&&preset==='relaxed'&&response==='adaptive')assert.ok(peakDeformation>.02,'Default interaction must deform: '+JSON.stringify(run));
    sim.releaseAll();sim.reset();assert.deepEqual(sim.state,r.state);assert.equal(sim.grabs.size,0);assert.equal(sim.dragResponse,response);assert.deepEqual(sim.feel,S.FEEL_PRESETS[preset]);
   }
  }
  console.log(JSON.stringify({completed:candidate,states}));
 }
 // Opt-in research must not alter any default Coiled or seeded category result.
 const vm=require('node:vm'),{execFileSync}=require('node:child_process'),old=vm.createContext({});
 for(const name of ['geometry','simulation','templates','generator'])vm.runInContext(execFileSync('git',['show','b9f95c8:js/games/tangle/'+name+'.js'],{encoding:'utf8'}),old);
 for(const category of ['baseline','coiled','extended','freeform','surprise'])for(const seed of [0,1,5])for(const percent of [60,100,150,175]){
  const opts={category,seed,percent};assert.equal(JSON.stringify(C.generate(opts)),JSON.stringify(old.TangleGenerator.generate(opts)));
 }
 const report={states,compatibility,measurements,maxPosition,maxAxis,maxPenetration,maxRigidity,defaultsExact:true,runs};
 fs.writeFileSync('.cache/coiled-candidate-results.json',JSON.stringify(report,null,2));console.log(JSON.stringify({states,compatibility,maxPosition,maxAxis,maxPenetration,maxRigidity,defaultsExact:true}));
}else if(process.argv.includes('--polish')){
 require('./coiled-analysis.js');const A=TangleCoiledAnalysis,config=S.configuration(),rng=C.random(32019);
 const source=JSON.parse(fs.readFileSync('.cache/coiled-authentic-search.json','utf8')).output;
 const picks=[[4685,.42],[1007,.6],[2207,.6],[11231,.6],[805,.6],[10177,.42]],output=[],history=[];let proposals=0,legal=0;
 for(const [id,target] of picks){
  const seed=source.find(x=>x.seedTrial===id&&x.targetPitch===target),coil=seed.coilSegments;
  let state={p:[0,0,0],u:[1,0,0],v:[0,1,0],angles:seed.angles.slice()},q=A.measure(state,config,coil),accepted=0;
  const cost=q=>q.radialCV**2*4+q.axialRMS**2*2+(q.pitch-.42)**2+Math.max(0,q.returnExcess-.65)**2;
  let value=cost(q);
  for(let iteration=0;iteration<2400;iteration++){
   const trial=JSON.parse(JSON.stringify(state)),scale=iteration<1200?.015:.005;
   for(let j=0;j<3;j++)trial.angles[Math.floor(rng()*17)]+=(rng()-.5)*scale*2;
   const p=S.projectClosedState(trial,config);proposals++;if(!p.ok)continue;
   try{S.validateState(p.state,config);}catch(_){continue;}legal++;
   const next=A.measure(p.state,config,coil),v=cost(next);
   if(v<value&&next.perSegment.every(x=>x.turns>.12&&x.turns<.38)){
    state=p.state;q=next;value=v;accepted++;history.push({seedTrial:id,iteration,coilSegments:coil,angles:state.angles,quality:q});
   }
  }
  output.push({seedTrial:id,coilSegments:coil,accepted,angles:state.angles,quality:q});
  console.log(JSON.stringify({id,coil,accepted,pitch:q.pitch,cv:q.radialCV,axialRMS:q.axialRMS,gap:q.coilGap,range:q.turnGapRange}));
 }
 fs.writeFileSync('.cache/coiled-polished.json',JSON.stringify({seed:32019,proposals,legal,output,history},null,2));
}else if(process.argv.includes('--authentic-search')){
 require('./coiled-analysis.js');const A=TangleCoiledAnalysis,config=S.configuration(),rng=C.random(32018);
 const recovered=JSON.parse(fs.readFileSync('.cache/coiled-recovered.json','utf8')).candidates;
 const seeds=[...recovered.filter(x=>x.coilSegments===15),...recovered.filter(x=>x.coilSegments===14).sort((a,b)=>a.quality.returnExcess-b.quality.returnExcess).slice(0,3)];
 const output=[],history=[];let proposals=0,legal=0;
 for(const seed of seeds){
  for(const targetPitch of [.42,.6]){
   let state={p:[0,0,0],u:[1,0,0],v:[0,1,0],angles:seed.angles.slice()},q=A.measure(state,config,seed.coilSegments);
   // Search aid only. Raw metrics and all starting 3-return candidates are kept;
   // selection is a subsequent visual comparison, not a scalar-score gate.
   const cost=q=>q.radialCV**2*4+q.axialRMS**2*2+(q.pitch-targetPitch)**2+Math.max(0,q.returnExcess-.65)**2;
   let value=cost(q),accepted=0;
   for(let iteration=0;iteration<320;iteration++){
    const trial=JSON.parse(JSON.stringify(state)),scale=iteration<160?.035:.012;
    // All 17 angles are free, including every coil angle; no fixed pitch template.
    for(let j=0;j<3;j++)trial.angles[Math.floor(rng()*17)]+=(rng()-.5)*scale*2;
    const projected=S.projectClosedState(trial,config);proposals++;
    if(!projected.ok)continue;
    try{S.validateState(projected.state,config);}catch(_){continue;}legal++;
    const next=A.measure(projected.state,config,seed.coilSegments),v=cost(next);
    if(v<value&&next.perSegment.every(x=>x.turns>.12&&x.turns<.38)){
     state=projected.state;q=next;value=v;accepted++;
     history.push({seedTrial:seed.trial,targetPitch,iteration,coilSegments:seed.coilSegments,angles:state.angles,quality:q});
    }
   }
   const entry={seedTrial:seed.trial,targetPitch,coilSegments:seed.coilSegments,accepted,angles:state.angles,quality:q};output.push(entry);
   console.log(JSON.stringify({trial:seed.trial,coil:seed.coilSegments,targetPitch,accepted,pitch:q.pitch,cv:q.radialCV,axialRMS:q.axialRMS,overhang:q.returnExcess,gap:q.coilGap}));
  }
 }
 fs.writeFileSync('.cache/coiled-authentic-search.json',JSON.stringify({seed:32018,proposals,legal,output,history},null,2));
}else if(process.argv.includes('--recover')){
 // Reproduce Phase 3.1 starts exactly, retaining EVERY legal 3/4-return result
 // before its old clearance/radial-CV filters. The partition is fixed at creation.
 const percent=100,config=S.configuration({tube:.18}),rng=C.random(31001+percent),all=[],byReturn={};
 for(let trial=0;trial<12000;trial++){
  const coil=13+trial%3,twist=.075+percent*.00055+rng()*.11;
  let state={p:[0,0,0],u:[1,0,0],v:[0,1,0],angles:Array.from({length:17},(_,i)=>i<coil-1?twist:rng()*Math.PI*2)};
  for(let k=0;k<50;k++){const result=S.projectClosedState(state,config,state.angles.map((_,i)=>i<coil-1?.001:1));state=result.state;if(result.ok)break;}
  try{S.validateState(state,config);}catch(_){continue;}
  byReturn[18-coil]=(byReturn[18-coil]||0)+1;
  if(coil>=14)all.push({trial,coilSegments:coil,twist,angles:state.angles,quality:measure(state,config,coil)});
 }
 fs.writeFileSync('.cache/coiled-recovered.json',JSON.stringify({seed:31101,starts:12000,byReturn,candidates:all},null,2));
 console.log(JSON.stringify({starts:12000,byReturn,saved:all.length}));
}else if(process.argv.includes('--search')){
 const all=[];for(const percent of [100,150,175]){
  const config=S.configuration({tube:.18*percent/100}),rng=C.random(31001+percent);let best=Infinity,valid=0;const byReturn={},bestByReturn={};
  for(let trial=0;trial<12000;trial++){
   const coil=13+trial%3,twist=.075+percent*.00055+rng()*(percent===175?.23:.11);
   let state={p:[0,0,0],u:[1,0,0],v:[0,1,0],angles:Array.from({length:17},(_,i)=>i<coil-1?twist:rng()*Math.PI*2)};
   for(let k=0;k<50;k++){const result=S.projectClosedState(state,config,state.angles.map((_,i)=>i<coil-1?.001:1));state=result.state;if(result.ok)break;}
   try{S.validateState(state,config);}catch(_){continue;}
   valid++;byReturn[18-coil]=(byReturn[18-coil]||0)+1;const quality=measure(state,config,coil);
   if(quality.clearance<.006||quality.radialCV>.09)continue;
   const score=(18-coil)*.4+quality.returnExcess*.7+quality.pitchSurfaceGap*1.5+quality.radialCV*5;
   if(score<(bestByReturn[coil]??Infinity)){bestByReturn[coil]=score;best=Math.min(best,score);const entry={percent,trial,coilSegments:coil,twist,score,quality,angles:state.angles};all.push(entry);fs.writeFileSync('.cache/coiled-refinement.json',JSON.stringify(all,null,2));}
  }
  console.log(JSON.stringify({percent,valid,byReturn,best:all.filter(x=>x.percent===percent).sort((a,b)=>a.score-b.score)[0],bestByReturn}));
 }
}else{
 const report=[];let states=0;
 for(const percent of [100,150,175])for(const [index,entry] of [...TangleShapeTemplates.coiled,TangleShapeTemplates.coiledRefined.find(x=>percent<=x.maxPercent)].entries()){
  const config=S.configuration({tube:.18*percent/100}),state={p:[0,0,0],u:[1,0,0],v:[0,1,0],angles:entry.angles};S.validateState(state,config);report.push({percent,index,...measure(state,config,entry.coilSegments)});
 }
 for(let percent=60;percent<=175;percent+=5)C.validate(C.generate({category:'coiled',percent}));
 for(const percent of [100,150,175])for(const mode of ['legacy','reshape','move','sliding'])for(const preset of ['relaxed','comfort','inspired']){
  const r=C.generate({category:'coiled',percent}),s=S.create(r.config,r.state),local=G.localPoint(Math.PI/4),starts=[];s.setMode(mode);s.setFeel(S.FEEL_PRESETS[preset]);
  for(let id=0;id<5;id++){const segment=(id*3)%18,p=G.worldPoint(s.bodies[segment],local);starts.push(p);s.grab(id,segment,local,p);}
  for(let k=0;k<600;k++){for(let id=0;id<5;id++)s.target(id,G.add(starts[id],[Math.sin(k*.02)*(id%2?-1:1),.3*Math.cos(k*.02),0]));s.tick();S.validateState(s.state,s.config);states++;}
  s.reset();assert.deepEqual(s.state,r.state);
 }
 // Phase 3 states/seeds remain recoverable; unrelated categories retain their geometry.
 const vm=require('node:vm'),{execFileSync}=require('node:child_process'),old=vm.createContext({});
 for(const name of ['geometry','simulation','templates','generator'])vm.runInContext(execFileSync('git',['show','18c7d33:js/games/tangle/'+name+'.js'],{encoding:'utf8'}),old);
 for(const category of ['extended','freeform'])for(const seed of [0,1,5])for(const percent of [100,175]){
  const a=C.generate({category,seed,percent}),b=old.TangleGenerator.generate({category,seed,percent});assert.equal(JSON.stringify(a.state),JSON.stringify(b.state));C.validate(JSON.parse(JSON.stringify(b)));
 }
 console.log(JSON.stringify({states,phase3UnrelatedSeedsExact:true,report},null,2));
}
}
module.exports={measure};
