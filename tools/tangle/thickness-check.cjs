const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{execFileSync}=require('node:child_process');
require('../../js/games/tangle/geometry.js');require('../../js/games/tangle/simulation.js');global.window=globalThis;require('../../js/games/tangle/view.js');delete global.window;
const G=TangleGeometry,S=TangleSimulation;let states=0,refusals=0;const sizes=[];
for(const percent of [60,100,135,150,175])for(const count of [2,18,36,64,128]){
 const s=S.create({count,topology:count===18?'closed':'open'});s.setMode('sliding');const before=JSON.stringify(s.snapshot().state);s.setThickness(percent);assert.equal(JSON.stringify(s.snapshot().state),before);
 const mesh=TangleView.mesh(s.config);sizes.push(mesh.byteLength);
 for(let i=0;i<24*14*6*6;i+=6){const p=Array.from(mesh.slice(i,i+3)),t=Math.max(0,Math.min(Math.PI/2,Math.atan2(p[0],1-p[1])));assert.ok(Math.abs(G.length(G.sub(p,G.localPoint(t)))-s.config.tube)<2e-7);}
 assert.ok(Math.abs(G.capsules(s.bodies,s.config)[0].r-s.config.tube-(1-Math.cos(Math.PI/32)))<1e-12);
 const local=G.localPoint(Math.PI/4),seg=Math.min(5,count-1),origin=G.worldPoint(s.bodies[seg],local);s.grab(0,seg,local,origin);
 for(let k=0;k<(count===18?1200:120);k++){s.target(0,G.add(origin,[Math.sin(k*.015),(1-Math.cos(k*.015))*.5,0]));s.tick();const d=s.diagnostics();assert.ok(d.positionError<1e-6&&d.axisError<1e-6&&d.penetration<=1e-9&&d.rigidityError<1e-10);states++;}
 const snapshot=JSON.stringify(s.snapshot()),holds=s.grabs.size;
 try{s.setThickness(175);}catch(_){refusals++;assert.equal(JSON.stringify(s.snapshot()),snapshot);assert.equal(s.grabs.size,holds);}
 s.reset();assert.equal(s.diagnostics().penetration,0);assert.equal(s.grabs.size,0);
 for(const x of [NaN,Infinity,49,251,-1]){const saved=JSON.stringify(s.snapshot());assert.throws(()=>s.setThickness(x));assert.equal(JSON.stringify(s.snapshot()),saved);}
}
assert.ok(refusals>0);assert.equal(new Set(sizes).size,1);
const baseline=vm.createContext({});for(const f of ['geometry','simulation'])vm.runInContext(execFileSync('git',['show','82b52b9:js/games/tangle/'+f+'.js'],{encoding:'utf8'}),baseline);
for(const mode of ['legacy','reshape','move','sliding']){const a=S.create(),b=baseline.TangleSimulation.create();a.setMode(mode);b.setMode(mode);a.setThickness(100);const local=G.localPoint(Math.PI/4),p=G.worldPoint(a.bodies[5],local);for(const s of [a,b])s.grab(0,5,local,p);for(let k=0;k<1200;k++){for(const s of [a,b]){s.target(0,G.add(p,[Math.sin(k*.015),(1-Math.cos(k*.015))*.5,0]));s.tick();}assert.equal(JSON.stringify(a.snapshot()),JSON.stringify(b.snapshot()));}}
// Adjacent analytic tubes occupy opposite halfspaces of the connector plane.
// Check arbitrary twists, scales, surface parameters and the common end disk,
// independently of the adjacent-pair capsule exemption (including proposed 200%).
let seamSamples=0;
for(const radius of [.25,1,4])for(const percent of [50,55,100,135,150,175,200,225,250])for(let twist=0;twist<72;twist++){
 const tube=.18*radius*percent/100,c={count:2,topology:'open',radius,tube};
 const [a,b]=G.forward({p:[0,0,0],u:[1,0,0],v:[0,1,0],angles:[twist*Math.PI/36]},c);
 assert.ok(G.length(G.sub(a.end,b.p))<1e-12&&G.length(G.sub(a.v,b.u))<1e-12);
 for(let step=0;step<=16;step++)for(let side=0;side<16;side++){
  const t=step*Math.PI/32,phi=side*Math.PI/8;
  const surface=(body,angle)=>G.worldPoint(body,G.add(G.localPoint(angle,radius),G.mul([Math.sin(angle)*Math.cos(phi),-Math.cos(angle)*Math.cos(phi),Math.sin(phi)],tube)));
  const incoming=G.dot(G.sub(surface(a,Math.PI/2-t),a.end),a.v),outgoing=G.dot(G.sub(surface(b,t),a.end),a.v);
  assert.ok(incoming<=1e-12&&outgoing>=-1e-12);
  if(step){assert.ok(-incoming>=(radius-tube)*Math.sin(t)-1e-12);assert.ok(outgoing>=(radius-tube)*Math.sin(t)-1e-12);}
  seamSamples++;
 }
}
// Establish the real seed obstruction, without bypassing validation in runtime code.
const seed=S.create(),proposals=[];
for(const percent of [100,135,150,175,190,195,200]){
 const config={...seed.config,tube:.18*percent/100},collision=G.collision(seed.bodies,config);
 proposals.push({percent,...collision,minimumSeedGap:Math.min(...G.contacts(seed.bodies,config,1).map(c=>c.gap))});
 if(percent<=175)assert.equal(collision.penetration,0);
 else if(percent>=195)assert.ok(collision.penetration>0);
}
// An interior common-normal witness demonstrates actual analytic-tube overlap at
// 200%, not merely inflated capsules. Golden-section refinement is test-only.
const a=seed.bodies[5],b=seed.bodies[17];let t=.69,u=.69;
const distance=(x,y)=>G.length(G.sub(G.worldPoint(a,G.localPoint(x)),G.worldPoint(b,G.localPoint(y))));
const minimize=f=>{let lo=0,hi=Math.PI/2;for(let i=0;i<70;i++){const x=lo+(hi-lo)/3,y=hi-(hi-lo)/3;if(f(x)<f(y))hi=y;else lo=x;}return (lo+hi)/2;};
for(let i=0;i<20;i++){t=minimize(x=>distance(x,u));u=minimize(y=>distance(t,y));}
const pa=G.worldPoint(a,G.localPoint(t)),pb=G.worldPoint(b,G.localPoint(u)),v=G.sub(pb,pa);
const tangent=(body,x)=>G.add(G.mul(body.u,Math.cos(x)),G.mul(body.v,Math.sin(x)));
assert.ok(Math.abs(G.dot(v,tangent(a,t)))<1e-7&&Math.abs(G.dot(v,tangent(b,u)))<1e-7);
assert.ok(G.length(v)<2*.36);assert.throws(()=>S.initial({...seed.config,tube:.36}));
assert.doesNotThrow(()=>S.configuration({...seed.config,tube:.36})); // Radius is supported; the invalid seed above still rejects.
for(const count of [2,18,36,64,128])assert.doesNotThrow(()=>S.initial({count,topology:'open',radius:1,tube:.36}));
for(const radius of [.25,4]){const s=S.create({radius,tube:.18*radius});s.setThickness(175);assert.equal(s.config.tube,.18*radius*175/100);s.reset();assert.equal(s.diagnostics().penetration,0);}

// All modes must also accept and move at the new radii, not just preserve the old
// trajectories. Contact gap uses the same conservative radius as acceptance.
let modeStates=0;
for(const percent of [150,175])for(const mode of ['legacy','reshape','move','sliding'])for(const [count,topology] of [[18,'closed'],[36,'open']]){
 const s=S.create({count,topology});s.setThickness(percent);s.setMode(mode);s.setFeel(S.FEEL_PRESETS.comfort);
 const original=JSON.stringify(s.snapshot().state),local=G.localPoint(Math.PI/4),starts=[];
 for(let id=0;id<2;id++){const segment=5+id*7,p=G.worldPoint(s.bodies[segment],local);starts.push(p);s.grab(id,segment,local,p);}
 for(let k=0;k<600;k++){
  for(let id=0;id<2;id++)s.target(id,G.add(starts[id],[Math.sin(k*.015),Math.sin(k*.01)*.5,0]));
  s.tick();const d=s.diagnostics();assert.ok(d.positionError<1e-6&&d.axisError<1e-6&&d.penetration<=1e-9&&d.rigidityError<1e-10);modeStates++;
  if(k%60===0)for(const c of G.contacts(s.bodies,s.config))assert.ok(Math.abs(c.gap-(G.length(G.sub(c.a,c.b))-2*(s.config.tube+1-Math.cos(Math.PI/32))))<1e-12);
 }
 assert.notEqual(JSON.stringify(s.snapshot().state),original);
}

// Compare mobility at identical seeds/targets, including multiple holds, Comfort,
// sparse open chains and sustained contact. CPU timing stays in benchmark.cjs.
const motion=[];
for(const percent of [100,135,150,175])for(const preset of ['relaxed','comfort','inspired'])for(const [count,topology] of [[2,'open'],[18,'closed'],[18,'open'],[36,'open'],[64,'open'],[128,'open']])for(const holds of [1,5]){
 const s=S.create({count,topology});s.setMode('sliding');s.setThickness(percent);s.setFeel(S.FEEL_PRESETS[preset]);
 const original=JSON.stringify(s.snapshot().state),local=G.localPoint(Math.PI/4),starts=[];
 for(let id=0;id<holds;id++){const segment=(5+id*7)%count,p=G.worldPoint(s.bodies[segment],local);starts.push(p);s.grab(id,segment,local,p);}
 let error=0,maxPosition=0,maxAxis=0,peakRows=0;
 const steps=topology==='closed'?1200:120;
 for(let k=0;k<steps;k++){
  for(let id=0;id<holds;id++)s.target(id,G.add(starts[id],[Math.sin(k*.015)*(id%2?-1:1),(1-Math.cos(k*.015))*.5,Math.sin(k*.01)*.3]));
  s.tick();const d=s.diagnostics();assert.ok(Object.values(d).every(Number.isFinite));
  assert.ok(d.positionError<1e-6&&d.axisError<1e-6&&d.penetration<=1e-9&&d.rigidityError<1e-10);states++;
  maxPosition=Math.max(maxPosition,d.positionError);maxAxis=Math.max(maxAxis,d.axisError);peakRows=Math.max(peakRows,d.contactRows);
  for(const g of s.grabs.values())error+=G.length(G.sub(G.worldPoint(s.bodies[g.segment],g.local),g.target))/holds;
 }
 assert.notEqual(JSON.stringify(s.snapshot().state),original,'must be movable');
 const end=s.snapshot().state,rotation=end.angles.reduce((sum,x,i)=>sum+Math.abs(x-JSON.parse(original).angles[i]),0);
 motion.push({percent,preset,count,topology,holds,error:error/steps,rotation,slidingSteps:s.stats.slidingSteps,rejected:s.stats.rejected,backtracks:s.stats.backtracks,peakRows,truncated:s.stats.contactTruncated,maxPosition,maxAxis});
 // A decrease always succeeds; increases may be rejected, but never partially apply.
 s.setThickness(60);const thin=JSON.stringify(s.snapshot());s.grab(99,0,local,G.worldPoint(s.bodies[0],local));
 try{s.setThickness(175);}catch(_){assert.equal(JSON.stringify(s.snapshot()),thin);assert.equal(s.grabs.size,1);refusals++;}
 s.reset();assert.equal(s.diagnostics().penetration,0);assert.equal(s.grabs.size,0);assert.deepEqual(s.feel,S.FEEL_PRESETS[preset]);
 s.setThickness(175);assert.equal(s.config.tube,.315);
}
// The entire pre-extension feel implementation stays bit-for-bit equivalent at
// both old reference thicknesses, including the user's previously custom values.
const previous=vm.createContext({});for(const f of ['geometry','simulation'])vm.runInContext(execFileSync('git',['show','08f95af:js/games/tangle/'+f+'.js'],{encoding:'utf8'}),previous);
for(const percent of [100,135])for(const mode of ['legacy','reshape','move','sliding'])for(const preset of ['relaxed','comfort','inspired']){
 const a=S.create(),b=previous.TangleSimulation.create(),local=G.localPoint(Math.PI/4);
 for(const s of [a,b]){s.setMode(mode);s.setThickness(percent);s.setFeel(S.FEEL_PRESETS[preset]);for(let id=0;id<2;id++){const segment=5+id*7;s.grab(id,segment,local,G.worldPoint(s.bodies[segment],local));}}
 const starts=[...a.grabs.values()].map(g=>g.target.slice());
 for(let k=0;k<600;k++){for(const s of [a,b]){for(let id=0;id<2;id++)s.target(id,G.add(starts[id],[Math.sin(k*.015)*(id?-1:1),(1-Math.cos(k*.015))*.5,0]));s.tick();}assert.equal(JSON.stringify(a.snapshot()),JSON.stringify(b.snapshot()));}
}
console.log(JSON.stringify({states,modeStates,refusals,meshBytes:sizes[0],seamSamples,proposals,analyticSeedWitness:{segments:[5,17],t,u,distance:G.length(v),tubeDiameterAt200:.72},published100PercentExact:true,previous100And135PercentExact:true,motion},null,2));
