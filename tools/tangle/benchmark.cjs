// node tools/tangle/benchmark.cjs — CPU only; no renderer or diagnostic work in timed region.
require('../../js/games/tangle/geometry.js');require('../../js/games/tangle/simulation.js');
const G=TangleGeometry,results=[];
for(const mode of ['reshape','sliding'])for(const count of [18,36,64]){
 const s=TangleSimulation.create({count,topology:count===18?'closed':'open'});s.setMode(mode);
 const local=G.localPoint(Math.PI/4),segment=count===18?5:count-1,p=G.worldPoint(s.bodies[segment],local);s.grab(0,segment,local,p);let ms=0,contact=0;
 for(let k=0;k<1200;k++){s.target(0,G.add(p,[Math.sin(k*.015),(1-Math.cos(k*.015))*.5,0]));const start=performance.now();s.tick();if(k>=200){ms+=performance.now()-start;contact+=s.stats.contactMs;}}
 results.push({mode,count,tickMs:ms/1000,contactMs:contact/1000,backtracks:s.stats.backtracks,penetration:s.diagnostics().penetration});
}
console.log(JSON.stringify({node:process.version,results,note:'1200 ticks, first 200 excluded from timing; input/diagnostics/rendering excluded. Open-chain initial configuration is sparse.'},null,2));
