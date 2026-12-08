// node tools/tangle/benchmark.cjs — CPU only; no renderer or diagnostic work in timed region.
require('../../js/games/tangle/geometry.js');require('../../js/games/tangle/simulation.js');
const G=TangleGeometry,results=[];
if(process.argv.includes('--generator')){
 require('../../js/games/tangle/templates.js');require('../../js/games/tangle/generator.js');
 for(const count of TangleGenerator.COUNTS)for(const category of TangleGenerator.categories(count))for(const percent of [100,175]){
  const begin=performance.now(),r=TangleGenerator.generate({count,category,percent,seed:5}),generationMs=performance.now()-begin,s=TangleSimulation.create(r.config,r.state);s.setMode('sliding');s.setFeel(TangleSimulation.FEEL_PRESETS.comfort);
  const local=G.localPoint(Math.PI/4),p=G.worldPoint(s.bodies[0],local);s.grab(0,0,local,p);let ms=0;
  for(let k=0;k<1200;k++){s.target(0,G.add(p,[Math.sin(k*.015),Math.sin(k*.01)*.5,0]));const start=performance.now();s.tick();if(k>=200)ms+=performance.now()-start;}TangleSimulation.validateState(s.state,s.config);
  results.push({count,category,percent,generationMs,tickMs:ms/1000,penetration:s.diagnostics().penetration});
 }
 console.log(JSON.stringify({node:process.version,results,note:'Generation includes validation and quality. Runtime uses Comfort + Sliding; 200 warmup / 1000 measured ticks.'},null,2));
}else{
const feelRun=process.argv.includes('--feel');
const thicknessRun=process.argv.includes('--thickness');
for(const mode of (feelRun||thicknessRun?['sliding']:['reshape','sliding']))for(const count of [18,36,64])for(const percent of (thicknessRun?[100,135,150,175]:feelRun?[60,100,135]:[100]))for(const preset of (thicknessRun?['relaxed','comfort','inspired']:feelRun?['relaxed','inspired']:['relaxed'])){
 const s=TangleSimulation.create({count,topology:count===18?'closed':'open'});s.setMode(mode);s.setThickness(percent);s.setFeel(TangleSimulation.FEEL_PRESETS[preset]);
 const local=G.localPoint(Math.PI/4),segment=count===18?5:count-1,p=G.worldPoint(s.bodies[segment],local);s.grab(0,segment,local,p);let ms=0,contact=0;
 for(let k=0;k<1200;k++){s.target(0,G.add(p,[Math.sin(k*.015),(1-Math.cos(k*.015))*.5,0]));const start=performance.now();s.tick();if(k>=200){ms+=performance.now()-start;contact+=s.stats.contactMs;}}
 results.push({mode,count,percent,preset,tickMs:ms/1000,contactMs:contact/1000,backtracks:s.stats.backtracks,penetration:s.diagnostics().penetration});
}
console.log(JSON.stringify({node:process.version,results,note:'1200 ticks, first 200 excluded from timing; input/diagnostics/rendering excluded. Open-chain initial configuration is sparse.'},null,2));

}
