const fs=require('node:fs'),assert=require('node:assert/strict');
require('../../js/games/tangle/geometry.js');require('../../js/games/tangle/simulation.js');require('../../js/games/tangle/templates.js');require('../../js/games/tangle/generator.js');
const G=TangleGeometry,S=TangleSimulation,C=TangleGenerator,results=[];let states=0;
for(let percent=50;percent<=250;percent+=5)for(const category of ['open','extended','coiled','freeform'])for(const count of category==='open'?[2,18,64,128]:C.COUNTS.filter(n=>C.categories(n).includes(category)))for(const seed of (category==='open'?[0]:[0,1,5])){
 const r=category==='open'?null:C.generate({category,count,percent,seed}),s=r?S.create(r.config,r.state):S.create({count,topology:'open',tube:.18*percent/100});
 s.setMode('sliding');s.setDragResponse('adaptive');const original=s.snapshot(),local=G.localPoint(Math.PI/4);
 for(let id=0;id<Math.min(3,count);id++){const segment=(id*7)%count,p=G.worldPoint(s.bodies[segment],local);s.grab(id,segment,local,G.add(p,[id%2?.5:-.5,.2,.1]));}
 for(let i=0;i<30;i++){s.tick();S.validateState(s.state,s.config);states++;}
 s.reset();assert.deepEqual(s.snapshot(),original);results.push({category,count,percent,seed,valid:true});
}
fs.writeFileSync('.cache/expansion-check.json',JSON.stringify({states,results},null,2));console.log(JSON.stringify({states,cases:results.length,passed:true}));
