// node tools/tangle/sliding-check.cjs — independent before/after contact measurements.
const assert=require('node:assert/strict');require('../../js/games/tangle/geometry.js');require('../../js/games/tangle/simulation.js');
const G=TangleGeometry,S=TangleSimulation,results=[];
const center=b=>G.mul(b.reduce((s,p)=>G.add(s,G.worldPoint(p,G.localPoint(Math.PI/4))),[0,0,0]),1/b.length);
const scenarios={continuous:7200,opposing:1200,twist:1200,dense:2400,across:2400,separation:1200,conflictingFive:1200,rapid:1200,long:14400,release:600};
for(const mode of ['reshape','sliding'])for(const [scenario,steps] of Object.entries(scenarios)){
 const s=S.create();s.setMode(mode);const startCenter=center(s.bodies),starts=[];
 const count=scenario==='conflictingFive'?5:['opposing','twist'].includes(scenario)?2:1;
 for(let i=0;i<count;i++){const segment=scenario==='conflictingFive'?5:(5+i*7)%18,local=G.localPoint(Math.PI/4),p=G.worldPoint(s.bodies[segment],local);starts.push(p);s.grab(i,segment,local,p);}
 let tickMs=0,targetError=0,tangentTravel=0,nearSteps=0,slidingSteps=0,multipleSteps=0,maxStall=0,stall=0,maxPosition=0,maxAxis=0,maxMotion=0,maxRows=0,maxContactMs=0,contactMs=0;
 const pairHistory=new Set();
 for(let k=0;k<steps;k++){
  for(const g of s.grabs.values()){
   const t=k*.015,sign=g.id%2?-1:1,amp=scenario==='dense'?5:1,phase=scenario==='conflictingFive'?g.id*2*Math.PI/5:0;
   const x=scenario==='rapid'?(Math.floor(k/20)%2?1:-1):Math.sin(t+phase);
   const z=['twist','across'].includes(scenario)?Math.sin(t*.7+phase)*sign:0;
   s.target(g.id,G.add(starts[g.id],[amp*x*sign,(1-Math.cos(t+phase))*.5*amp*sign,z]));
  }
  const before=s.bodies,contacts=G.contacts(before,s.config,.002),started=performance.now();s.tick();tickMs+=performance.now()-started;
  const d=s.diagnostics();for(const n of Object.values(d))assert.ok(Number.isFinite(n));
  assert.ok(d.positionError<=1e-6&&d.axisError<=1e-6&&d.rigidityError<1e-10&&d.penetration<=1e-9);
  assert.ok(d.maxMotion<s.config.tube*.2+1e-12);maxPosition=Math.max(maxPosition,d.positionError);maxAxis=Math.max(maxAxis,d.axisError);maxMotion=Math.max(maxMotion,d.maxMotion);maxRows=Math.max(maxRows,d.contactRows);maxContactMs=Math.max(maxContactMs,d.contactMs);contactMs+=d.contactMs;
  const pairs=new Set(contacts.map(c=>c.i+':'+c.j));if(pairs.size){nearSteps++;if(pairs.size>1)multipleSteps++;for(const p of pairs)pairHistory.add(p);}
  const afterPairs=new Set(G.contacts(s.bodies,s.config,.002).map(c=>c.i+':'+c.j));let travel=0;
  for(const c of contacts){if(!afterPairs.has(c.i+':'+c.j))continue;
   const bLocal=G.toLocal(before[c.j],c.b),old=G.toLocal(before[c.i],c.b),now=G.toLocal(s.bodies[c.i],G.worldPoint(s.bodies[c.j],bLocal));
   const delta=G.sub(now,old),n=[G.dot(c.normal,before[c.i].u),G.dot(c.normal,before[c.i].v),G.dot(c.normal,before[c.i].w)];travel=Math.max(travel,G.length(G.sub(delta,G.mul(n,G.dot(delta,n)))));
  }
  if(travel>1e-6){slidingSteps++;tangentTravel+=travel;stall=0;}else if(pairs.size){stall++;maxStall=Math.max(maxStall,stall);}else stall=0;
  for(const g of s.grabs.values())targetError+=G.length(G.sub(G.worldPoint(s.bodies[g.segment],g.local),g.target))/count;
  if(scenario==='release'&&k===300){s.releaseAll();const saved=JSON.stringify(s.snapshot());for(let q=0;q<10;q++)s.tick();assert.equal(JSON.stringify(s.snapshot()),saved);const local=G.localPoint(Math.PI/4),p=G.worldPoint(s.bodies[5],local);starts[0]=p;s.grab(0,5,local,p);}
 }
 results.push({mode,scenario,steps,nearSteps,slidingSteps,multipleSteps,pairs:pairHistory.size,tangentTravel,maxStallSeconds:maxStall/120,translation:G.length(G.sub(center(s.bodies),startCenter)),targetError:targetError/steps,backtracks:s.stats.backtracks/steps,tickMs:tickMs/steps,contactMs:contactMs/steps,maxContactMs,maxRows,maxPosition,maxAxis,maxMotion,penetration:s.diagnostics().penetration});
 s.reset();assert.equal(s.grabs.size,0);assert.equal(s.diagnostics().penetration,0);
}
const before=results.find(r=>r.mode==='reshape'&&r.scenario==='continuous'),after=results.find(r=>r.mode==='sliding'&&r.scenario==='continuous');
assert.ok(after.tangentTravel>Math.max(1,before.tangentTravel*5),'actual sustained contact-relative travel improves');assert.ok(after.targetError<before.targetError);assert.ok(after.slidingSteps>100);assert.ok(results.some(r=>r.mode==='sliding'&&r.multipleSteps>100));
console.log(JSON.stringify({results,note:'Tangential travel is the maximum material-witness displacement per step in the other body frame, summed only while the body pair stays within 0.002R both before and after. No whole-object motion is counted. Timing isolates tick from external diagnostics.'},null,2));
