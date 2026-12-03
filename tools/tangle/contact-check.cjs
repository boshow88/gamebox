// node tools/tangle/contact-check.cjs — isolated geometry and admissible directions.
const assert=require('node:assert/strict');require('../../js/games/tangle/geometry.js');require('../../js/games/tangle/simulation.js');
const G=TangleGeometry,S=TangleSimulation,config={count:3,radius:1,tube:.18,topology:'open'};
const body=z=>({p:[0,0,z],u:[1,0,0],v:[0,1,0],w:[0,0,1]});
let falsePositives=0,falseNegatives=0,cases=0;
// Exact analytic distance for identical parallel quarter-circle centerlines is |z|.
for(let k=0;k<=60;k++){const z=.355+k*.0005,bodies=[body(0),{...body(0),p:[100,100,100]},body(z)],hit=G.collision(bodies,config).penetration>1e-9,exact=z<.36-1e-10;
 if(hit&&!exact)falsePositives++;if(!hit&&exact)falseNegatives++;cases++;
 const contacts=G.contacts(bodies,config);for(const c of contacts){assert.ok(Math.abs(G.length(c.normal)-1)<1e-12);assert.ok(Number.isFinite(c.gap));}
}
assert.equal(falseNegatives,0);assert.ok(falsePositives>0);
const gap=2e-5,radius=.18+(1-Math.cos(Math.PI/32)),bodies=[body(0),{...body(0),p:[100,100,100]},body(2*radius+gap)];
const contact=G.contacts(bodies,config).sort((a,b)=>a.gap-b.gap)[0];
assert.ok(Math.abs(contact.gap-gap)<1e-12);
// The moving body's translation is a simple three-coordinate kinematic system.
// Use a measured normal, not an arbitrary collider bypass.
const row=G.mul(contact.normal,-1),constraint={row,direction:row,denom:G.dot(row,row),bound:0};
function project(v,rows=[constraint]){const velocity=[0,0,0,0,0,0,...v],stats={contactCorrections:0};S.projectContactVelocity(velocity,rows,stats,1);assert.ok(stats.contactSweeps<=12);return velocity.slice(6);}
assert.ok(G.length(G.sub(project([.2,0,0]),[.2,0,0]))<1e-12,'tangent remains');
assert.ok(project([0,0,-1])[2]>=-1e-12,'inward normal blocked');
assert.ok(Math.abs(project([0,0,1])[2]-1)<1e-12,'separation remains');
const multiple=[constraint,{row:[1,0,0],direction:[1,0,0],denom:1,bound:0}];
assert.ok(G.length(G.sub(project([-1,.3,-1],multiple),[0,.3,0]))<1e-12,'two normals preserve common tangent');
const tangential=bodies.map(b=>({...b,p:b.p.slice()}));tangential[2].p[0]+=.1;assert.equal(G.collision(tangential,config).penetration,0);
const inward=bodies.map(b=>({...b,p:b.p.slice()}));inward[2].p[2]-=.01;assert.ok(G.collision(inward,config).penetration>0);
const separated=bodies.map(b=>({...b,p:b.p.slice()}));separated[2].p[2]+=.01;assert.equal(G.collision(separated,config).penetration,0);
// Witness derivatives must agree with finite differences along joint coordinates.
const sim=S.create();let derivativeChecks=0;
for(let k=0;k<17;k++){
 const state=sim.state,eps=1e-6;state.angles[k]+=eps;const after=G.forward(state,sim.config);
 for(let i=0;i<18;i++){const local=G.localPoint(.6),p=G.worldPoint(sim.bodies[i],local),q=G.worldPoint(after[i],local);
 const expected=i>k?G.cross(sim.bodies[k].v,G.sub(p,sim.bodies[k].end)):[0,0,0];assert.ok(G.length(G.sub(G.mul(G.sub(q,p),1/eps),expected))<5e-6);derivativeChecks++;}
}
console.log(JSON.stringify({cases,falsePositives,falseNegatives,parallelFalsePositiveBand:2*(1-Math.cos(Math.PI/32)),generalCenterlineOverestimateBound:4*(1-Math.cos(Math.PI/32)),derivativeChecks,isolatedNormalTangentSeparationMultiple:'PASS',note:'Counts describe the deliberately selected parallel-arc sweep only, not a scene-wide rate. Collider unchanged.'},null,2));
