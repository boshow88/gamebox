const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const geom=fs.readFileSync('js/games/tangle/geometry.js','utf8'),source=fs.readFileSync('js/games/tangle/simulation.js','utf8');
function load(code,transform){const c=vm.createContext({transform});vm.runInContext(geom,c);vm.runInContext(transform?code.replace('state=initial(config),bodies=', 'state=transform(initial(config),config),bodies='):code,c);return c;}
const current=load(source),baseline=load(execFileSync('git',['show','b630397:js/games/tangle/simulation.js'],{encoding:'utf8'}));
const G=current.TangleGeometry;
function exercise(s,seg=5,steps=600){const local=G.localPoint(Math.PI/4),p=G.worldPoint(s.bodies[seg],local);s.grab(1,seg,local,p);for(let k=0;k<steps;k++){s.target(1,G.add(p,[Math.sin(k*.015)*.25,(1-Math.cos(k*.015))*.125,0]));s.tick();const d=s.diagnostics();assert.ok(d.positionError<1e-6&&d.axisError<1e-6&&d.penetration<=1e-9&&d.rigidityError<1e-10);}}
const a=current.TangleSimulation.create(),b=baseline.TangleSimulation.create();exercise(a);exercise(b);assert.equal(JSON.stringify(a.snapshot()),JSON.stringify(b.snapshot()));
const phase1=load(execFileSync('git',['show','8de68f2:js/games/tangle/simulation.js'],{encoding:'utf8'}));
for(const mode of ['legacy','reshape','move']){const a=current.TangleSimulation.create(),b=phase1.TangleSimulation.create();a.setMode(mode);b.setMode(mode);exercise(a);exercise(b);assert.equal(JSON.stringify(a.snapshot()),JSON.stringify(b.snapshot()));}
const results=[];
for(const feelName of ['relaxed','inspired'])for(const mode of ['reshape','sliding'])for(let root=0;root<18;root++){
 const c=load(source,(state,config)=>{const bodies=G.forward(state,config),q=Array.from({length:18},(_,i)=>bodies[(i+root)%18]);return {p:q[0].p.slice(),u:q[0].u.slice(),v:q[0].v.slice(),angles:q.slice(0,-1).map((body,i)=>Math.atan2(G.dot(body.w,q[i+1].v),-G.dot(body.u,q[i+1].v)))};});
 const s=c.TangleSimulation.create();s.setMode(mode);s.setFeel(current.TangleSimulation.FEEL_PRESETS[feelName]);const before=s.bodies.map(b=>G.worldPoint(b,G.localPoint(Math.PI/4)));exercise(s,(5-root+18)%18);
 const after=s.bodies.map(b=>G.worldPoint(b,G.localPoint(Math.PI/4)));let sum=0,count=0;for(let i=0;i<18;i++)for(let j=i+1;j<18;j++){sum+=(G.length(G.sub(before[i],before[j]))-G.length(G.sub(after[i],after[j])))**2;count++;}
 results.push({feelName,mode,root,shapeRMS:Math.sqrt(sum/count),backtracks:s.stats.backtracks});
}
for(const count of [2,18,36,64,128])for(const mode of ['legacy','reshape','move','sliding']){const s=current.TangleSimulation.create({topology:'open',count});s.setMode(mode);exercise(s,count-1,120);s.releaseAll();const saved=JSON.stringify(s.snapshot());s.tick();assert.equal(JSON.stringify(s.snapshot()),saved);}
assert.throws(()=>a.setMode('smart'));assert.throws(()=>current.TangleSimulation.create({count:19}));
console.log(JSON.stringify({legacyMatchesBaselineExactly:true,reindexedRoots:results,openChains:'2/18/36/64/128 in every mode; release stops motion'},null,2));
