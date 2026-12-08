// Offline constructive research. Uses canonical rigid kinematics and acceptance;
// none of these inverse-kinematics choices change the interactive solver.
const fs=require('node:fs'),assert=require('node:assert/strict');
require('../../js/games/tangle/geometry.js');require('../../js/games/tangle/simulation.js');
require('../../js/games/tangle/templates.js');require('../../js/games/tangle/generator.js');require('./coiled-analysis.js');
const G=TangleGeometry,S=TangleSimulation,C=TangleGenerator,A=TangleCoiledAnalysis;
const {add,sub,mul,dot,cross,length,unit}=G;
const stateFor=angles=>({p:[0,0,0],u:[1,0,0],v:[0,1,0],angles:angles.slice()});
function openHelix(count,mean,pattern=[0]){
 const config=S.configuration({count,topology:'open'}),state=stateFor(Array.from({length:count-1},(_,i)=>mean+pattern[i%pattern.length]));
 return {config,state};
}
function stageA(){
 const report=[];
 for(const count of [16,15,14,13])for(const pattern of [[0],[-.01,.01],[-.03,.03],[.02,0,-.02,0]]){
  // Independently bracket each count/pattern; do not assume a cropped longer
  // chain has the same limiting pair or optimum. Refine only the first bracket.
  let lo=.02,hi=null;
  for(let a=.022;a<=.302;a+=.002){const {state,config}=openHelix(count,a,pattern);if(!G.collision(G.forward(state,config),config).penetration){hi=a;break;}lo=a;}
  assert.ok(hi!==null,'Open helix bracket');
  for(let k=0;k<35;k++){const mid=(lo+hi)/2,{state,config}=openHelix(count,mid,pattern);if(G.collision(G.forward(state,config),config).penetration>0)lo=mid;else hi=mid;}
  const boundary=hi;
  // A one-microradian operating offset, not a physical spacing requirement.
  // Both the actual contact boundary and this tiny offset are reported.
  const {state,config}=openHelix(count,boundary+1e-6,pattern),geometry=S.validateState(state,config),quality=A.measure(state,config,count);
  const axis=quality.frame.up,bodies=G.forward(state,config),sampledAxial=[];
  for(const [j,b] of bodies.entries())for(let i=j?1:0;i<=32;i++)sampledAxial.push(dot(G.worldPoint(b,G.localPoint(i*Math.PI/64)),axis));
  report.push({count,pattern,boundary,mean:boundary+1e-6,state,config,geometry,quality,minAxialIncrement:Math.min(...sampledAxial.slice(1).map((x,i)=>x-sampledAxial[i]))});
 }
 return report;
}
function endpoint(state,config=S.configuration()){
 const bodies=G.forward(state,config),first=bodies[0],last=bodies.at(-1);
 return {bodies,residual:[...mul(sub(last.end,first.p),1/config.radius),...sub(last.v,first.u)],position:length(sub(last.end,first.p)),orientation:length(sub(last.v,first.u))};
}
function boundaryFrames(helix){
 const b=G.forward(helix.state,helix.config),last=b.at(-1),first=b[0];
 return {start:{position:last.end,axis:last.v,normal:last.u},end:{position:first.p,axis:first.u,normal:first.v}};
}
function shortReturnConditions(helix){
 const frames=boundaryFrames(helix),a=frames.start.axis,b=frames.end.axis,d=mul(sub(frames.end.position,frames.start.position),1/helix.config.radius),r=18-helix.config.count;
 // A return arc advances R(t_i+t_{i+1}), adjacent unit tangents perpendicular.
 // Two arcs: d=a+2x+b. Three arcs: d=a+2x+2y+b, x.y=0.
 if(r===2){const x=mul(sub(sub(d,a),b),.5);return {frames,returnSegments:r,positionSphereResidual:dot(sub(d,a),sub(d,a))-5,unitResidual:dot(x,x)-1,startOrthogonality:dot(x,a),endOrthogonality:dot(x,b)};}
 if(r===3){const v=sub(sub(d,a),b);return {frames,returnSegments:r,combinedPositionAxisResidual:dot(v,v)-8};}
 return {frames,returnSegments:r};
}
function solveLinear(matrix,rhs){
 const a=matrix.map((r,i)=>[...r,rhs[i]]),n=rhs.length;
 for(let k=0;k<n;k++){
  let pivot=k;for(let i=k+1;i<n;i++)if(Math.abs(a[i][k])>Math.abs(a[pivot][k]))pivot=i;
  [a[k],a[pivot]]=[a[pivot],a[k]];const d=a[k][k];if(Math.abs(d)<1e-18||!Number.isFinite(d))return null;
  for(let j=k;j<=n;j++)a[k][j]/=d;
  for(let i=0;i<n;i++)if(i!==k){const f=a[i][k];for(let j=k;j<=n;j++)a[i][j]-=f*a[k][j];}
 }
 return a.map(r=>r[n]);
}
function jacobian(bodies){
 const last=bodies.at(-1);
 return bodies.slice(0,-1).map(b=>[...cross(b.v,sub(last.end,b.end)),...cross(b.v,last.v)]);
}
function rank(columns){
 const a=Array.from({length:6},(_,i)=>columns.map(c=>c[i]));let row=0;
 for(let col=0;col<columns.length&&row<6;col++){
  let pivot=row;for(let i=row+1;i<6;i++)if(Math.abs(a[i][col])>Math.abs(a[pivot][col]))pivot=i;
  if(Math.abs(a[pivot][col])<1e-7)continue;[a[row],a[pivot]]=[a[pivot],a[row]];
  const d=a[row][col];for(let j=col;j<columns.length;j++)a[row][j]/=d;
  for(let i=row+1;i<6;i++){const f=a[i][col];for(let j=col;j<columns.length;j++)a[i][j]-=f*a[row][j];}row++;
 }
 return row;
}
function collisionDiagnosis(state,config){
 const bodies=G.forward(state,config),caps=G.capsules(bodies,config),coarse=[];
 const sagitta=config.radius*(1-Math.cos(Math.PI/32));
 for(let i=0;i<bodies.length;i++)for(let j=i+2;j<bodies.length;j++){
  if(config.topology==='closed'&&i===0&&j===bodies.length-1)continue;
  let d=Infinity;for(let a=0;a<8;a++)for(let b=0;b<8;b++)d=Math.min(d,Math.sqrt(G.segmentDistance2(caps[i].points[a],caps[i].points[a+1],caps[j].points[b],caps[j].points[b+1])));
  coarse.push({i,j,lower:d-2*config.tube-2*sagitta});
 }
 const minCoarse=Math.min(...coarse.map(x=>x.lower)),slices=128,delta=config.radius*(1-Math.cos(Math.PI/(4*slices)));
 const points=bodies.map(b=>Array.from({length:slices+1},(_,i)=>G.worldPoint(b,G.localPoint(i*Math.PI/(2*slices),config.radius))));
 let lower=Infinity,upper=Infinity,pair=null,interiorWitness=false;
 function inside(p,b){const q=G.toLocal(b,p),a=Math.atan2(q[0],config.radius-q[1]);return a>=0&&a<=Math.PI/2&&Math.hypot(Math.hypot(q[0],q[1]-config.radius)-config.radius,q[2])<config.tube;}
 for(const c of coarse){
  // The 8-slice lower bound rules out other pairs from attaining the current
  // analytic-distance upper bound. This affects diagnostics only, never acceptance.
  if(c.lower>minCoarse+4*sagitta+1e-9){lower=Math.min(lower,c.lower);continue;}
  let d=Infinity,witness=null;
  for(let a=0;a<slices;a++)for(let b=0;b<slices;b++){
   const w={},d2=G.segmentDistance2(points[c.i][a],points[c.i][a+1],points[c.j][b],points[c.j][b+1],w);
   if(d2<d){d=d2;witness=w;}
  }
  const gap=Math.sqrt(d)-2*config.tube;lower=Math.min(lower,gap-2*delta);
  if(gap+2*delta<upper){upper=gap+2*delta;pair=[c.i+1,c.j+1];}
  const midpoint=mul(add(witness.a,witness.b),.5);if(inside(midpoint,bodies[c.i])&&inside(midpoint,bodies[c.j]))interiorWitness=true;
 }
 const geometry=G.metrics(bodies,config),classification=geometry.penetration<=1e-9?(minCoarse<.01?'accepted near-contact configuration':'accepted separated configuration'):
  interiorWitness?'true geometric overlap (interior witness)':lower>0?'conservative collider rejection':'unresolved near-contact / endpoint cap';
 return {classification,coarseClearance:minCoarse,analyticCenterlineGapBounds:[lower,upper],closestPair:pair,interiorWitness,slices,geometry};
}
// Local-joint count and angular excursion are separate experimental axes. Wide
// bounds include the known Phase 3.2 endpoint twist (~0.82 rad from this target).
const levels=[{name:'L0',ends:0,bound:0},{name:'L1',ends:1,bound:.2},{name:'L1-wide',ends:1,bound:.9},
 {name:'L2a',ends:2,bound:.3},{name:'L2a-wide',ends:2,bound:.9},{name:'L2b',ends:3,bound:.3},
 {name:'L3',ends:99,bound:.35},{name:'L3-wide',ends:99,bound:.9}];
function variables(helix,level){
 const n=helix.config.count;
 return Array.from({length:17},(_,i)=>{
  if(i>=n-1)return {index:i,lo:-Infinity,hi:Infinity,weight:1};
  if(i<level.ends||i>=n-1-level.ends)return {index:i,lo:helix.state.angles[i]-level.bound,hi:helix.state.angles[i]+level.bound,weight:.03};
  return null;
 }).filter(Boolean);
}
function inverse(initial,vars,maxIterations=100){
 let state=stateFor(initial.angles),e=endpoint(state),lambda=1e-4,iterations=0,stalls=0;
 let value=dot(e.residual,e.residual),reason='search budget exhausted';
 for(;iterations<maxIterations;iterations++){
  if(e.position<1e-8&&e.orientation<1e-8){reason='closure converged';break;}
  const columns=jacobian(e.bodies),weights=vars.map(v=>{
   const descent=-columns[v.index].reduce((s,x,i)=>s+x*e.residual[i],0),a=state.angles[v.index];
   return (a<=v.lo+1e-12&&descent<0)||(a>=v.hi-1e-12&&descent>0)?0:v.weight;
  });
  const matrix=Array.from({length:6},(_,i)=>Array.from({length:6},(_,j)=>vars.reduce((s,v,k)=>s+weights[k]*columns[v.index][i]*columns[v.index][j],0)+(i===j?lambda:0)));
  const solution=solveLinear(matrix,e.residual);if(!solution){reason='numerical nonconvergence';break;}
  const delta=vars.map((v,k)=>-weights[k]*columns[v.index].reduce((s,x,j)=>s+x*solution[j],0)),scale=Math.min(1,.35/Math.max(1e-20,...delta.map(Math.abs)));
  const trial=stateFor(state.angles);vars.forEach((v,k)=>trial.angles[v.index]=G.clamp(trial.angles[v.index]+delta[k]*scale,v.lo,v.hi));
  const next=endpoint(trial),cost=dot(next.residual,next.residual);
  if(cost<value){const improvement=value-cost;state=trial;e=next;value=cost;lambda=Math.max(1e-10,lambda*.35);stalls=improvement<1e-15?stalls+1:0;}
  else{lambda*=8;stalls++;}
  if(stalls>14||lambda>1e10){reason='numerical nonconvergence';break;}
 }
 return {state,iterations,position:e.position,orientation:e.orientation,reason,bodies:e.bodies};
}
function shapeMetrics(state,helix){
 const q=A.measure(state,S.configuration(),helix.config.count),{fit}=require('./metrics.cjs');
 const sample=b=>[b.p,G.worldPoint(b,G.localPoint(Math.PI/4)),b.end];
 const ideal=G.forward(helix.state,helix.config).flatMap(sample),actual=G.forward(state,S.configuration()).slice(0,helix.config.count).flatMap(sample);
 const axial=q.frame.up,bodies=G.forward(state,S.configuration()).slice(0,helix.config.count);
 const axialBacktrack=bodies.reduce((s,b)=>{
  let sum=0,prev=dot(b.p,axial);for(let i=1;i<=32;i++){const z=dot(G.worldPoint(b,G.localPoint(i*Math.PI/64)),axial);sum+=Math.max(0,prev-z);prev=z;}return s+sum;
 },0);
 return {...q,gapMax:q.turnGapRange[1],shapeDeviation:fit(ideal,actual).alignedRMS,axialBacktrack,maxAngleChange:Math.max(...helix.state.angles.map((a,i)=>Math.abs(state.angles[i]-a))),
  changedJoints:helix.state.angles.flatMap((a,i)=>Math.abs(state.angles[i]-a)>1e-8?[i+1]:[])};
}
const paretoKeys=['shapeDeviation','gapMax','endFlare','axialBacktrack','radialCV','returnExcess','returnLength'];
function pareto(entries){return entries.filter((a,i)=>!entries.some((b,j)=>i!==j&&paretoKeys.every(k=>b.quality[k]<=a.quality[k])&&paretoKeys.some(k=>b.quality[k]<a.quality[k])));}
function search(){
 const started=performance.now(),open=stageA().filter(x=>x.pattern.length===1),attempts=[],valid=[],summary=[];
 for(const helix of open){
  const coil=helix.config.count,conditions=shortReturnConditions(helix);let warm=[];
  for(const [levelIndex,level] of levels.entries()){
   const seed=33000+coil*100+levelIndex,rng=C.random(seed),vars=variables(helix,level),begin=performance.now(),local=[],counts={};
   for(let trial=0;trial<512;trial++){
    let angles=Array.from({length:17},(_,i)=>i<coil-1?helix.mean:(rng()-.5)*Math.PI*2);
    if(trial<256&&warm.length){angles=warm[trial%warm.length].state.angles.slice();for(const v of vars)angles[v.index]+=v.index>=coil-1?(rng()-.5)*.3:(rng()-.5)*.02;}
    for(let i=0;i<coil-1;i++){const v=vars.find(x=>x.index===i);angles[i]=v?G.clamp(angles[i],v.lo,v.hi):helix.mean;}
    const helixWeight=level.ends===99?[.003,.03,.3,1][trial%4]:.03,trialVars=vars.map(v=>({...v,weight:v.index<coil-1?helixWeight:1}));
    const result=inverse(stateFor(angles),trialVars),geometry=G.metrics(result.bodies,S.configuration()),clearance=C.quality(result.state,S.configuration()).clearance;
    let reason=result.reason;
    if(result.position<=1e-6&&result.orientation<=1e-6){
     if(geometry.penetration>1e-9)reason='collision rejection';
     else{S.validateState(result.state,S.configuration());reason='valid closure found';const q=shapeMetrics(result.state,helix);valid.push({coil,level:level.name,seed,trial,state:result.state,quality:q});}
    }else if(levelIndex===0&&coil===16)reason='endpoint unreachable (two-arc identity)';
    else if(levelIndex===0&&coil===15)reason='position/axis mismatch (three-arc identity)';
    else if(result.position<1e-6&&result.orientation>1e-6)reason='orientation mismatch';
    counts[reason]=(counts[reason]||0)+1;
    const first=result.bodies[0],last=result.bodies.at(-1),joint=result.bodies[coil-1];
    const frames={start:{position:joint.end,axis:joint.v,normal:joint.u},target:{position:first.p,axis:first.u,normal:first.v},returned:{position:last.end,axis:last.v,normal:last.u},closingTwist:Math.atan2(dot(last.w,first.v),-dot(last.u,first.v))};
    const entry={coil,returnSegments:18-coil,level:level.name,seed,trial,helixWeight,iterations:result.iterations,position:result.position,orientation:result.orientation,rank:rank(jacobian(result.bodies).filter((_,i)=>vars.some(v=>v.index===i))),penetration:geometry.penetration,clearance,reason,frames,state:result.state};
    local.push(entry);attempts.push(entry);
   }
   const residualOrder=(a,b)=>(a.position*a.position+a.orientation*a.orientation)-(b.position*b.position+b.orientation*b.orientation),best=local.slice().sort(residualOrder)[0];
   warm=local.slice().sort((a,b)=>{
    const ac=a.position<1e-6&&a.orientation<1e-6,bc=b.position<1e-6&&b.orientation<1e-6;
    return ac&&bc?a.penetration-b.penetration:ac?-1:bc?1:residualOrder(a,b);
   }).slice(0,12);
   const row={coil,returnSegments:18-coil,level:level.name,seed,starts:512,variables:vars.map(x=>x.index+1),helixBound:level.bound,helixWeights:level.ends===99?[.003,.03,.3,1]:[.03],counts,ms:performance.now()-begin,
    bestResidual:{position:best.position,orientation:best.orientation},frames:conditions.frames};summary.push(row);console.log(JSON.stringify(row));
  }
 }
 const frontier=pareto(valid);
 const output={version:1,open,levels,summary,attempts,valid,pareto:frontier,ms:performance.now()-started};
 fs.writeFileSync('.cache/constructive-search.json',JSON.stringify(output,null,2));return output;
}
function preserve(){
 const data=JSON.parse(fs.readFileSync('.cache/constructive-search.json','utf8')),selected=[];
 for(const coil of [16,15,14,13]){
  const representatives=levels.flatMap(level=>{
   const eligible=data.valid.filter(x=>x.coil===coil&&x.level===level.name&&x.quality.perSegment.every(p=>p.turns>.15&&p.turns<.35));
   return eligible.length?[eligible.sort((a,b)=>a.quality.shapeDeviation-b.quality.shapeDeviation)[0]]:[];
  });
  if(representatives.length){selected.push(representatives[0]);const other=representatives.slice(1).sort((a,b)=>a.quality.shapeDeviation-b.quality.shapeDeviation)[0];if(other)selected.push(other);}
 }
 const output=[],history=[],start=performance.now();
 for(const seed of selected.slice(0,8)){
  const helix=data.open.find(x=>x.count===seed.coil),level=levels.find(x=>x.name===seed.level),vars=variables(helix,level),rng=C.random(seed.seed+44000+seed.trial);
  let state=seed.state,q=seed.quality,accepted=0,collisions=0,nonconverged=0,shapeRejected=0;
  for(let trial=0;trial<1024;trial++){
   const proposal=stateFor(state.angles);
   if(trial%3===0){for(const v of vars)if(v.index<seed.coil-1)proposal.angles[v.index]+=(helix.mean-proposal.angles[v.index])*(.005+rng()*.02);}
   else for(let j=0;j<3;j++){const v=vars[Math.floor(rng()*vars.length)];proposal.angles[v.index]+=(rng()-.5)*.04;}
   for(const v of vars)proposal.angles[v.index]=G.clamp(proposal.angles[v.index],v.lo,v.hi);
   const result=inverse(proposal,vars,40);
   if(result.position>1e-6||result.orientation>1e-6){nonconverged++;continue;}
   try{S.validateState(result.state,S.configuration());}catch(_){collisions++;continue;}
   const next=shapeMetrics(result.state,helix);
   // Hard geometry first. Keep the winding direction and bound axial reversal;
   // only then reduce rigid-aligned displacement from the constructed target.
   // Closure error never trades against a soft shape score.
   if(next.perSegment.every(p=>p.turns>.15&&p.turns<.35)&&next.axialBacktrack<=Math.max(.005,q.axialBacktrack)&&next.shapeDeviation<q.shapeDeviation){
    state=result.state;q=next;accepted++;history.push({coil:seed.coil,level:seed.level,trial,state,quality:q});
   }else shapeRejected++;
  }
  const result={coil:seed.coil,level:seed.level,sourceTrial:seed.trial,seed:seed.seed+44000+seed.trial,proposals:1024,accepted,collisions,nonconverged,shapeRejected,state,quality:q};output.push(result);
  console.log(JSON.stringify({coil:seed.coil,level:seed.level,accepted,collisions,nonconverged,pitch:q.pitch,cv:q.radialCV,backtrack:q.axialBacktrack,deviation:q.shapeDeviation,clearance:q.clearance}));
 }
 fs.writeFileSync('.cache/constructive-preserved.json',JSON.stringify({output,history,pareto:pareto(output),ms:performance.now()-start},null,2));
}
function diagnose(){
 const data=JSON.parse(fs.readFileSync('.cache/constructive-search.json','utf8')),preserved=JSON.parse(fs.readFileSync('.cache/constructive-preserved.json','utf8')),report={levels:[],open:[],candidates:[],controls:[]};
 for(const row of data.summary){
  const trials=data.attempts.filter(x=>x.coil===row.coil&&x.level===row.level),closed=trials.filter(x=>x.position<1e-6&&x.orientation<1e-6);
  const representative=closed.slice().sort((a,b)=>b.clearance-a.clearance)[0];
  report.levels.push({...row,rankRange:[Math.min(...trials.map(x=>x.rank)),Math.max(...trials.map(x=>x.rank))],representative:representative?{trial:representative.trial,frames:representative.frames,...collisionDiagnosis(representative.state,S.configuration())}:null});
 }
 for(const h of data.open){
  const blocked=openHelix(h.count,h.boundary-1e-6);
  report.open.push({count:h.count,operating:collisionDiagnosis(h.state,h.config),belowBoundary:collisionDiagnosis(blocked.state,blocked.config)});
 }
 for(const c of preserved.output)report.candidates.push({coil:c.coil,level:c.level,...collisionDiagnosis(c.state,S.configuration())});
 for(const [id,entry] of Object.entries(TangleShapeTemplates.coiledCandidates).filter(([id])=>['return3','return4'].includes(id))){
  const helix=data.open.find(x=>x.count===entry.coilSegments),state=stateFor(entry.angles),q=shapeMetrics(state,helix);
  report.controls.push({id,withinWideBound:q.maxAngleChange<=.9,maxAngleChange:q.maxAngleChange,geometry:S.validateState(state,S.configuration()),quality:q});
 }
 fs.writeFileSync('.cache/constructive-diagnostics.json',JSON.stringify(report,null,2));console.log(JSON.stringify({open:report.open,candidates:report.candidates,levels:report.levels.map(x=>({coil:x.coil,level:x.level,rank:x.rankRange,collision:x.representative?.classification})),controls:report.controls.map(x=>({id:x.id,withinWideBound:x.withinWideBound,maxAngleChange:x.maxAngleChange}))},null,2));
}
function locality(){
 const data=JSON.parse(fs.readFileSync('.cache/constructive-search.json','utf8')),polished=JSON.parse(fs.readFileSync('.cache/constructive-preserved.json','utf8')),report=[];
 for(const coil of [14,13])for(const side of ['first','last']){
  const helix=data.open.find(x=>x.count===coil),seed=33500+coil*2+(side==='last'?1:0),rng=C.random(seed),free=side==='first'?0:coil-2;
  const vars=Array.from({length:17},(_,i)=>i===free?{index:i,lo:helix.mean-.9,hi:helix.mean+.9,weight:.03}:i>=coil-1?{index:i,lo:-Infinity,hi:Infinity,weight:1}:null).filter(Boolean);
  const trials=[],valid=[],start=performance.now(),source=polished.output.find(x=>x.coil===coil);
  for(let trial=0;trial<128;trial++){
   const angles=trial<64?source.state.angles.slice():Array.from({length:17},(_,i)=>i<coil-1?helix.mean:(rng()-.5)*Math.PI*2);
   for(let i=0;i<coil-1;i++)angles[i]=i===free?G.clamp(angles[i]+(trial?(rng()-.5)*.1:0),helix.mean-.9,helix.mean+.9):helix.mean;
   if(trial&&trial<64)for(let i=coil-1;i<17;i++)angles[i]+=(rng()-.5)*.2;
   const r=inverse(stateFor(angles),vars),geometry=G.metrics(r.bodies,S.configuration());
   const closed=r.position<=1e-6&&r.orientation<=1e-6,ok=closed&&geometry.penetration<=1e-9;
   trials.push({trial,position:r.position,orientation:r.orientation,iterations:r.iterations,penetration:geometry.penetration,reason:ok?'valid closure found':closed?'collision rejection':r.reason,state:r.state});
   if(ok){S.validateState(r.state,S.configuration());valid.push({trial,state:r.state,quality:shapeMetrics(r.state,helix)});}
  }
  const row={coil,side,freeJoint:free+1,seed,bound:.9,starts:128,valid,counts:trials.reduce((o,x)=>(o[x.reason]=(o[x.reason]||0)+1,o),{}),trials,ms:performance.now()-start};report.push(row);
  console.log(JSON.stringify({coil,side,counts:row.counts,ms:row.ms}));
 }
 fs.writeFileSync('.cache/constructive-locality.json',JSON.stringify(report,null,2));
}
if(require.main===module){
 fs.mkdirSync('.cache',{recursive:true});
 if(process.argv.includes('--open')){
  const start=performance.now(),open=stageA(),diagnostics=open.filter(x=>x.pattern.length===1).map(shortReturnConditions);
  fs.writeFileSync('.cache/constructive-open.json',JSON.stringify({open,diagnostics,ms:performance.now()-start},null,2));
  console.log(JSON.stringify(open.map(x=>({count:x.count,pattern:x.pattern,angle:x.mean,turns:x.quality.turns,pitch:x.quality.pitch,cv:x.quality.radialCV,gap:x.quality.coilGap,turnGap:x.quality.turnGapRange,minAxialIncrement:x.minAxialIncrement})),null,2));
  console.log(JSON.stringify(diagnostics,null,2));
 }else if(process.argv.includes('--search'))search();
 else if(process.argv.includes('--preserve'))preserve();
 else if(process.argv.includes('--diagnose'))diagnose();
 else if(process.argv.includes('--locality'))locality();
}
module.exports={stageA,openHelix,stateFor,endpoint,boundaryFrames,shortReturnConditions,variables,inverse,shapeMetrics,pareto,levels,jacobian,rank,collisionDiagnosis};
