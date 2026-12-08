/** node tools/tangle/compare.cjs — deterministic rigid-invariant comparison. */
const assert=require('node:assert/strict');
require('../../js/games/tangle/geometry.js');require('../../js/games/tangle/simulation.js');
const G=TangleGeometry,S=TangleSimulation;
const points=s=>s.bodies.map(b=>G.worldPoint(b,G.localPoint(Math.PI/4)));
const center=p=>G.mul(p.reduce(G.add,[0,0,0]),1/p.length);
function shape(a,b){let sum=0,n=0;for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){sum+=(G.length(G.sub(a[i],a[j]))-G.length(G.sub(b[i],b[j])))**2;n++;}return Math.sqrt(sum/n);}

const {fit}=require('./metrics.cjs');
const fixture=[[1,0,0],[0,2,0],[0,0,3],[-1,-1,-1]],turned=fixture.map(p=>G.add(G.rotate(p,[0,0,1],.6),[2,3,4]));
assert.ok(shape(fixture,turned)<1e-12);const fitted=fit(fixture,turned);assert.ok(fitted.alignedRMS<1e-10&&Math.abs(fitted.globalRotation-.6)<1e-10);

const results=[];let checks=0;
for(const mode of (S.create().setMode?['legacy','reshape','move','sliding']:['legacy']))for(const scenario of ['root','single','opposing','twist','repeated','five','conflict','collision','extended','regrab']){
 const s=S.create();s.setMode?.(mode);const before=points(s),angles=s.state.angles;
 const count=scenario==='five'?5:['opposing','twist','conflict'].includes(scenario)?2:1;
 const starts=[];for(let i=0;i<count;i++){const seg=scenario==='root'?0:scenario==='conflict'?5:(5+i*7)%18,local=G.localPoint(Math.PI/4),p=G.worldPoint(s.bodies[seg],local);starts.push(p);s.grab(i,seg,local,p);}
 const steps=scenario==='extended'?7200:600;let error=0,maxPosition=0,maxAxis=0,maxPenetration=0,iterations=0;
 const start=performance.now();
 for(let k=0;k<steps;k++){
  for(const g of s.grabs.values()){
   const a=k*.015,amplitude=scenario==='collision'?5:scenario==='repeated'?.25:1;
   const sign=(g.id%2?-1:1);
   let d=[Math.sin(a)*amplitude*sign,(1-Math.cos(a))*.5*amplitude*sign,scenario==='twist'?Math.sin(a)*sign:0];
   s.target(g.id,G.add(starts[g.id],d));
  }
  s.tick();const d=s.diagnostics();iterations+=d.iterations;
  assert.ok(Object.values(d).every(Number.isFinite));assert.ok(d.positionError<=1e-6&&d.axisError<=1e-6&&d.rigidityError<1e-10&&d.penetration<=1e-9);checks++;
  maxPosition=Math.max(maxPosition,d.positionError);maxAxis=Math.max(maxAxis,d.axisError);maxPenetration=Math.max(maxPenetration,d.penetration);
  for(const g of s.grabs.values())error+=G.length(G.sub(G.worldPoint(s.bodies[g.segment],g.local),g.target))/count;
  if(scenario==='regrab'&&k===300){s.releaseAll();const p=G.worldPoint(s.bodies[5],G.localPoint(Math.PI/4));starts[0]=p;s.grab(0,5,G.localPoint(Math.PI/4),p);}
 }
 const elapsed=(performance.now()-start)/steps,after=points(s);
 results.push({mode,scenario,contactSteps:s.stats.contactSteps,slidingSteps:s.stats.slidingSteps,tangentTravel:s.stats.tangentTravel,rejectionReasons:{closure:s.stats.closureRejected,motion:s.stats.motionRejected,collision:s.stats.collisionRejected,midpoint:s.stats.midpointRejected},...fit(before,after),translation:G.length(G.sub(center(after),center(before))),shapeRMS:shape(before,after),jointRMS:Math.sqrt(s.state.angles.reduce((sum,a,i)=>sum+(a-angles[i])**2,0)/angles.length),targetError:error/steps,backtracks:s.stats.backtracks/steps,iterations:iterations/steps,ms:elapsed,maxPosition,maxAxis,maxPenetration});
 const snapshot=JSON.stringify(s.snapshot());s.setMode?s.setMode('legacy'):s.releaseAll();assert.equal(JSON.stringify(s.snapshot()),snapshot);assert.equal(s.grabs.size,0);s.tick();assert.equal(JSON.stringify(s.snapshot()),snapshot);
}
console.log(JSON.stringify({checks,metric:'RMS change of pairwise arc-midpoint distances; invariant to all global rigid transforms. Translation is centroid displacement. Joint RMS is not a shape metric.',results},null,2));
