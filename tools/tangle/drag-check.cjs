// Paired fixed-clock inputs: baseline and bounded adaptive effort, tick CPU only.
const assert=require('node:assert/strict'),crypto=require('node:crypto'),vm=require('node:vm'),{execFileSync}=require('node:child_process');
require('../../js/games/tangle/geometry.js');require('../../js/games/tangle/simulation.js');require('../../js/games/tangle/templates.js');require('../../js/games/tangle/generator.js');
const G=TangleGeometry,S=TangleSimulation,C=TangleGenerator,{fit}=require('./metrics.cjs'),results=[];
const local=G.localPoint(Math.PI/4),points=s=>s.bodies.map(b=>G.worldPoint(b,local));
let checked=0;
function run(category,percent,preset,scenario,response,mode='sliding',count=18){
 const record=category==='open'?null:C.generate({category,percent,seed:5}),s=record?S.create(record.config,record.state):S.create({count,topology:'open',tube:.18*percent/100});
 s.setMode(mode);s.setFeel(S.FEEL_PRESETS[preset]);s.setDragResponse(response);const before=points(s),starts=[],holds=scenario==='conflicts'?5:1;
 for(let id=0;id<holds;id++){const segment=(5+id*3)%s.config.count,p=G.worldPoint(s.bodies[segment],local);starts.push(p);s.grab(id,segment,local,p);}
 let error=0,earlyError=0,travel=0,ms=0,maxPosition=0,maxAxis=0,peakMotion=0;const hash=crypto.createHash('sha256'),steps=600;
 for(let k=0;k<steps;k++){
  for(let id=0;id<holds;id++){
   let delta;
   if(scenario==='small')delta=[Math.sin(k*.02)*.1,0,0];
   else if(scenario==='medium')delta=[1,0,0];
   else if(scenario==='large')delta=[5,0,0];
   else if(scenario==='reversal')delta=[Math.floor(k/60)%2?-5:5,0,0];
   else if(scenario==='strong')delta=[5*Math.cos(k*.012),3*Math.sin(k*.012),2*Math.sin(k*.02)];
   else delta=[(id%2?-1:1)*3,Math.sin(k*.02),0];
   s.target(id,G.add(starts[id],delta));
  }
  const old=G.worldPoint(s.bodies[5%s.config.count],local),start=performance.now();s.tick();ms+=performance.now()-start;
  const d=s.diagnostics();S.validateState(s.state,s.config);assert.ok(Object.values(d).every(Number.isFinite));assert.ok(d.maxMotion<s.config.tube*.2);checked++;
  maxPosition=Math.max(maxPosition,d.positionError);maxAxis=Math.max(maxAxis,d.axisError);peakMotion=Math.max(peakMotion,d.maxMotion);
  travel+=G.length(G.sub(G.worldPoint(s.bodies[5%s.config.count],local),old));
  let e=0;for(const g of s.grabs.values())e+=G.length(G.sub(G.worldPoint(s.bodies[g.segment],g.local),g.target))/holds;
  error+=e;if(k<120)earlyError+=e;hash.update(JSON.stringify(s.snapshot()));
 }
 const row={category,percent,preset,scenario,response,mode,count:s.config.count,targetError:error/steps,earlyError:earlyError/120,acceptedSpeed:travel/(steps*S.STEP),...fit(before,points(s)),tickMs:ms/steps,extraSteps:s.stats.extraSteps,forceLimited:s.stats.forceLimited,speedLimited:s.stats.speedLimited,rejected:s.stats.rejected,backtracks:s.stats.backtracks,collisionRejected:s.stats.collisionRejected,closureRejected:s.stats.closureRejected,motionRejected:s.stats.motionRejected,maxPosition,maxAxis,peakMotion,hash:hash.digest('hex')};
 assert.ok(s.stats.steps<=3*s.stats.clockTicks);const saved=JSON.stringify(s.snapshot());s.setDragResponse('baseline');assert.equal(JSON.stringify(s.snapshot()),saved);assert.equal(s.grabs.size,0);s.tick();assert.equal(JSON.stringify(s.snapshot()),saved);
 results.push(row);return row;
}
const benchmark=process.argv.includes('--benchmark');
for(const category of ['baseline','coiled'])for(const percent of (benchmark?[100,150]:[100,150,175]))for(const preset of (benchmark?['comfort']:['relaxed','comfort','inspired']))for(const scenario of (benchmark?['large','conflicts']:['small','medium','large','reversal','strong','conflicts'])){
 const a=run(category,percent,preset,scenario,'baseline'),b=run(category,percent,preset,scenario,'adaptive');
 if(scenario==='small')assert.equal(a.hash,b.hash,'fine manipulation must be exact');
}
if(!benchmark)for(const category of ['extended','freeform','open'])for(const mode of ['legacy','reshape','move','sliding'])for(const response of ['baseline','adaptive'])run(category,175,'comfort','large',response,mode,64);
// Large unobstructed rigid translation must actually follow faster, not just request it.
if(!benchmark)for(const category of ['extended','freeform','open']){
 const a=results.find(x=>x.category===category&&x.mode==='move'&&x.response==='baseline'),b=results.find(x=>x.category===category&&x.mode==='move'&&x.response==='adaptive');
 assert.ok(b.earlyError<a.earlyError*.8,'large Move must materially improve tracking');
}
// Same fixed target for one second produces exactly the same accepted state at
// 30/60/120/144 Hz. Below 15 Hz the existing eight-clock-tick catch-up cap applies.
const frames=[];for(const hz of [30,60,120,144]){
 const s=S.create();s.setMode('sliding');s.setDragResponse('adaptive');const p=G.worldPoint(s.bodies[5],local);s.grab(0,5,local,G.add(p,[5,0,0]));
 for(let i=0;i<hz;i++){s.advance(1/hz);S.validateState(s.state,s.config);}frames.push(JSON.stringify(s.snapshot()));assert.equal(s.stats.clockTicks,120);
}assert.equal(new Set(frames).size,1);
for(const mode of ['legacy','reshape','move','sliding']){
 const a=run('baseline',100,'comfort','small','baseline',mode),b=run('baseline',100,'comfort','small','adaptive',mode);assert.equal(a.hash,b.hash);
}
for(const [count,topology] of [[2,'open'],[128,'open'],[4,'closed'],[32,'closed']])for(const percent of [60,175]){
 const r=topology==='closed'?C.generate({category:'extended',count,percent}):null,s=r?S.create(r.config,r.state):S.create({count,topology,tube:.18*percent/100});s.setMode('sliding');s.setDragResponse('adaptive');s.setFeel(S.FEEL_PRESETS.comfort);
 for(let id=0;id<5;id++){const segment=id%count,p=G.worldPoint(s.bodies[segment],local);s.grab(id,segment,local,G.add(p,[(id%2?-1:1)*5,1,1]));}
 for(let k=0;k<120;k++){s.tick();S.validateState(s.state,s.config);checked++;}for(let id=0;id<5;id++)s.release(id);for(let k=0;k<600;k++)s.tick();assert.ok(s.diagnostics().maxSpeed<1e-7);
}
const old=vm.createContext({});for(const name of ['geometry','simulation'])vm.runInContext(execFileSync('git',['show','18c7d33:js/games/tangle/'+name+'.js'],{encoding:'utf8'}),old);
for(const mode of ['legacy','reshape','move','sliding']){
 const a=S.create(),b=old.TangleSimulation.create();for(const s of [a,b]){s.setMode(mode);s.grab(0,5,local,G.add(G.worldPoint(s.bodies[5],local),[5,0,0]));}
 for(let k=0;k<600;k++){a.tick();b.tick();assert.equal(JSON.stringify(a.snapshot()),JSON.stringify(b.snapshot()));}
}
console.log(JSON.stringify({checked,frameRateExact:true,phase3BaselineExact:true,results},null,2));
