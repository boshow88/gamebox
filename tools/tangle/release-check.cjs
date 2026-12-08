const assert=require('node:assert/strict');
require('../../js/games/tangle/geometry.js');require('../../js/games/tangle/simulation.js');require('../../js/games/tangle/templates.js');require('../../js/games/tangle/generator.js');
const G=TangleGeometry,S=TangleSimulation,C=TangleGenerator;let states=0;const results=[];
for(let percent=60;percent<=100;percent+=5)for(const preset of ['relaxed','comfort'])for(const response of ['baseline','adaptive']){
 const r=C.generate({category:'coiled',candidate:'constructive14',percent}),s=S.create(r.config,r.state);s.setMode('sliding');s.setFeel(S.FEEL_PRESETS[preset]);s.setDragResponse(response);
 const local=G.localPoint(Math.PI/4),points=[2,8,14].map(i=>G.worldPoint(s.bodies[i],local));
 [2,8,14].forEach((i,k)=>s.grab(k,i,local,points[k],k===0));let ms=0;
 for(let k=0;k<300;k++){s.target(1,G.add(points[1],[Math.sin(k*.05)*2,.5,0]));s.target(2,G.add(points[2],[-Math.sin(k*.04),0,.3]));const t=performance.now();s.tick();ms+=performance.now()-t;S.validateState(s.state,s.config);states++;}
 s.reset();assert.deepEqual(s.state,r.state);results.push({percent,preset,response,msPerTick:ms/300});
}
console.log(JSON.stringify({passed:true,states,results},null,2));
