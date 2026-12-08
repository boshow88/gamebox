// node tools/tangle/feel-check.cjs — deterministic kinematic feel comparison.
const assert=require('node:assert/strict');require('../../js/games/tangle/geometry.js');require('../../js/games/tangle/simulation.js');const G=TangleGeometry,S=TangleSimulation;
const presets={Friction:{resistance:0,locality:0,friction:.25},Inspired:S.FEEL_PRESETS.inspired,Relaxed:{resistance:0,locality:0,friction:0},Resistance:{resistance:.35,locality:0,friction:0},Locality:{resistance:0,locality:.7,friction:0}};
const points=s=>s.bodies.map(b=>G.worldPoint(b,G.localPoint(Math.PI/4))),center=p=>G.mul(p.reduce(G.add,[0,0,0]),1/p.length);
const angles=s=>s.bodies.map((b,i)=>{const next=s.bodies[(i+1)%s.config.count];return Math.atan2(G.dot(b.w,next.v),-G.dot(b.u,next.v));}).slice(0,s.config.topology==='closed'?s.config.count:s.config.count-1);
const {fit}=require('./metrics.cjs');
const results=[];let checks=0;
for(const [preset,feel] of Object.entries(presets))for(const percent of [60,100,135])for(const scenario of ['single','opposing','twist','five','dense','long']){
 const s=S.create();s.setMode('sliding');s.setThickness(percent);s.setFeel(feel);const before=points(s),starts=[];
 const count=scenario==='five'?5:['opposing','twist'].includes(scenario)?2:1;
 for(let i=0;i<count;i++){const segment=(5+i*7)%18,local=G.localPoint(Math.PI/4),p=G.worldPoint(s.bodies[segment],local);starts.push(p);s.grab(i,segment,local,p);}
 const steps=scenario==='long'?7200:600;let near=0,remote=0,total=0,error=0,ms=0,maxPosition=0,maxAxis=0,iterations=0,contactMs=0;
 for(let k=0;k<steps;k++){
  for(const g of s.grabs.values()){const a=k*.015,sign=g.id%2?-1:1,amp=scenario==='dense'?3:1;s.target(g.id,G.add(starts[g.id],[Math.sin(a)*amp*sign,(1-Math.cos(a))*.5*amp*sign,scenario==='twist'?Math.sin(a)*sign:0]));}
  const old=angles(s),start=performance.now();s.tick();ms+=performance.now()-start;const next=angles(s),d=s.diagnostics();
  assert.ok(Object.values(d).every(Number.isFinite));assert.ok(d.positionError<1e-6&&d.axisError<1e-6&&d.penetration<=1e-9&&d.rigidityError<1e-10);checks++;
  iterations+=d.iterations;contactMs+=d.contactMs;maxPosition=Math.max(maxPosition,d.positionError);maxAxis=Math.max(maxAxis,d.axisError);
  for(let j=0;j<old.length;j++){const delta=Math.abs(Math.atan2(Math.sin(next[j]-old[j]),Math.cos(next[j]-old[j])));let distance=18;for(const g of s.grabs.values())for(const endpoint of [j,(j+1)%18]){const n=Math.abs(endpoint-g.segment);distance=Math.min(distance,n,18-n);}total+=delta;if(distance<=2)near+=delta;if(distance>=5)remote+=delta;}
  for(const g of s.grabs.values())error+=G.length(G.sub(G.worldPoint(s.bodies[g.segment],g.local),g.target))/count;
 }
 const after=points(s);let diff=0,n=0;for(let i=0;i<18;i++)for(let j=i+1;j<18;j++){diff+=(G.length(G.sub(before[i],before[j]))-G.length(G.sub(after[i],after[j])))**2;n++;}
 results.push({preset,percent,scenario,...fit(before,after),shapeRMS:Math.sqrt(diff/n),translation:G.length(G.sub(center(after),center(before))),nearRotation:near,remoteRotation:remote,totalRotation:total,remoteShare:total?remote/total:0,targetError:error/steps,acceptedContactSteps:s.stats.contactSteps,stationaryAcceptedContactSteps:s.stats.contactSteps-s.stats.slidingSteps,rejectedSteps:s.stats.rejected,frictionCorrections:s.stats.frictionCorrections,iterations:iterations/steps,contactMs:contactMs/steps,tangentTravel:s.stats.tangentTravel,slidingSteps:s.stats.slidingSteps,backtracks:s.stats.backtracks/steps,ms:ms/steps,maxPosition,maxAxis});
 const pose=JSON.stringify(s.snapshot());s.setFeel(presets.Relaxed);assert.equal(JSON.stringify(s.snapshot()),pose);assert.equal(s.grabs.size,0);assert.throws(()=>s.setFeel({resistance:NaN}));
}
for(const count of [2,18,36,64,128])for(const percent of [60,135]){
 const s=S.create({count,topology:count===18?'closed':'open'});s.setMode('sliding');s.setThickness(percent);s.setFeel({resistance:1,locality:1,friction:1});
 const local=G.localPoint(Math.PI/4),segment=Math.min(5,count-1),p=G.worldPoint(s.bodies[segment],local);s.grab(0,segment,local,p);
 for(let k=0;k<300;k++){s.target(0,G.add(p,[Math.sin(k*.05),Math.cos(k*.04),Math.sin(k*.03)]));s.tick();const d=s.diagnostics();assert.ok(d.positionError<1e-6&&d.axisError<1e-6&&d.penetration<=1e-9&&d.rigidityError<1e-10);checks++;}
 s.release(0);for(let k=0;k<600;k++)s.tick();assert.ok(s.diagnostics().maxSpeed<1e-7,'released response decays to rest');
 const snapshot=JSON.stringify(s.snapshot());for(const bad of [-1,1.1,NaN,Infinity])assert.throws(()=>s.setFeel({friction:bad}));assert.equal(JSON.stringify(s.snapshot()),snapshot);
}
console.log(JSON.stringify({checks,presets,results,note:'Near <=2 graph edges, remote >=5, accumulated absolute joint rotation including the implicit closing joint. Five grabs leave few remote joints. CPU times include only tick.'},null,2));
