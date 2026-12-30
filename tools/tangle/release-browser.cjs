// Player configuration integration checks using the shared local Chrome harness.
const {until}=require('../helpers/page-actions.js');
module.exports=async function({assert,evaluate,resize,open,base,layout,click,shot,pickPoints,cdp,pause,errors,missing,external}){
 await resize(1280,900);await open(base+'games/tangle.html');
 const readyMs=await evaluate('performance.now()');const generationTimes=[];
 const change=async(id,value)=>evaluate(`document.getElementById('${id}').value=${JSON.stringify(String(value))};document.getElementById('${id}').dispatchEvent(new Event('change'))`);
 const idle=()=>evaluate(`new Promise((resolve,reject)=>{let n=0;function check(){if(!TanglePrototype.diagnostics().generating)return resolve();if(++n>500)return reject(Error('timeout'));setTimeout(check,10);}check();})`);
 const snapshot=()=>evaluate('JSON.stringify(TanglePrototype.snapshot())');
 const valid=()=>evaluate(`TangleSimulation.validateState(TanglePrototype.snapshot().state,TanglePrototype.snapshot().config)`);
 assert.equal(await evaluate('TanglePrototype.shape().category'),'freeform');
 assert.equal(await evaluate('document.querySelector("#thickness-value").textContent'),'1.6×');
 assert.deepEqual(await evaluate('TanglePrototype.feel()'),{resistance:.05,locality:.7,friction:.15});
 assert.equal(await evaluate('TanglePrototype.diagnostics().dragResponse'),'adaptive');
 assert.equal(await evaluate('TanglePrototype.diagnostics().mode'),'sliding');
 const startup=await snapshot(),seed=await evaluate('TanglePrototype.shape().seed');
 await click('#reset');assert.equal(await snapshot(),startup);assert.equal(await evaluate('TanglePrototype.shape().seed'),seed);
 await click('#shuffle-shape');await idle();assert.equal(await evaluate('TanglePrototype.shape().seed'),seed+1);await valid();
 await change('tube-thickness',200);await idle();await click('#standard-thickness');await idle();
 assert.equal(await evaluate('document.querySelector("#tube-thickness").value'),'160');
 assert.equal(await evaluate('document.querySelector("#thickness-value").textContent'),'1.6×');
 // Exercise real touch lifecycle on the shipped dense-ish Freeform/Comfort default.
 await change('shape-seed',seed);await idle();const touchStartState=await snapshot();
 for(const count of [5,10]){
  const points=(await pickPoints(count)).map((p,i)=>({...p,id:i+1,radiusX:2,radiusY:2,force:1}));
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:10});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});assert.equal(await evaluate('TanglePrototype.diagnostics().activeGrabs'),count);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points.map((p,i)=>({...p,x:p.x+(i%2?10:-10),y:p.y+6}))});await pause(150);await valid();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await click('#reset');assert.equal(await snapshot(),touchStartState);
 }
 const resources=await evaluate('JSON.stringify(glResources)');
 await cdp.send('HeapProfiler.collectGarbage');const heapBefore=await evaluate('performance.memory?.usedJSHeapSize||0');
 for(const [id,value] of [['shape-category','coiled'],['tube-thickness',150],['shape-category','extended'],['tube-thickness',175],['loop-count',8],['shape-category','freeform'],['shape-category','coiled'],['topology','open'],['segment-count',32],['topology','closed']]){
  await change(id,value);await idle();await valid();
  if(value==='freeform')generationTimes.push(await evaluate('TanglePrototype.diagnostics().generationMs'));
  assert.equal(await evaluate('Number(document.querySelector("#tube-thickness").value)'),await evaluate('Math.round(TanglePrototype.snapshot().config.tube/.18*100)'));
  const saved=await snapshot();await click('#reset');assert.equal(await snapshot(),saved);
 }
 await change('shape-category','coiled');await idle();
 for(let percent=60;percent<=175;percent+=5){
  await change('tube-thickness',percent);await idle();await valid();
  assert.equal(await evaluate('TanglePrototype.shape().details.candidate||"existing"'),percent<=100?'constructive14':'existing');
 }
 const saved=await snapshot();
 await evaluate(`window.savedSteps=TangleGenerator.steps;TangleGenerator.steps=function*(){throw Error('injected generation failure')}`);
 await change('tube-thickness',100);await idle();assert.equal(await snapshot(),saved);
 assert.equal(await evaluate('Number(document.querySelector("#tube-thickness").value)'),175);
 await evaluate('TangleGenerator.steps=window.savedSteps');
 await change('shape-category','freeform');await click('#cancel-shape');await pause(100);assert.equal(await snapshot(),saved);
 assert.equal(await evaluate('document.querySelector("#shape-category").value'),'coiled');
 await change('shape-category','freeform');await change('shape-category','extended');await idle();await pause(100);
 assert.equal(await evaluate('TanglePrototype.shape().category'),'extended');
 await change('tube-thickness',100);await idle();
 const localizedLabels=()=>evaluate(`[
  document.querySelector('.stage-hint').textContent,
  document.querySelector('#feel-preset').selectedOptions[0].textContent,
  document.querySelector('#loop-count').getAttribute('aria-label')
 ]`);
 await evaluate("ArcadeCommon.i18n.setLocale('zh')");
 assert.deepEqual(await localizedLabels(),['拖曳任一段試試。','適中','段數']);
 await evaluate("ArcadeCommon.i18n.setLocale('en')");
 assert.deepEqual(await localizedLabels(),['Drag any piece.','Balanced','Pieces']);
 for(const [width,height] of [[1280,900],[320,640],[390,844],[844,390],[768,1024]]){
  await resize(width,height,true);await evaluate('window.scrollTo(0,0)');await layout();
  for(const lang of ['zh','en']){await evaluate("ArcadeCommon.i18n.setLocale('"+lang+"')");await layout();}
  await shot('release-'+width);
 }
 await resize(1280,900,true);await evaluate('window.scrollTo(0,0)');await pause(150);
 const resetState=await snapshot(),[mouse]=await pickPoints(1);
 await cdp.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...mouse});
 await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,x:mouse.x+35,y:mouse.y+20});
 await until(async()=>await snapshot()!==resetState,'the dragged piece moves');   // before letting go, or a slow page never drags
 await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,x:mouse.x+35,y:mouse.y+20});
 assert.notEqual(await snapshot(),resetState);await click('#reset');assert.equal(await snapshot(),resetState);
 // At rest the page does nothing: no steps, no pictures, until something changes what is seen.
 const asleep=async why=>{await until(()=>evaluate('!TanglePrototype.diagnostics().awake'),why);
  const work=()=>evaluate('[TanglePrototype.diagnostics().clockTicks,pictures].join()'),before=await work();await pause(300);   // on purpose: nothing may happen in it
  assert.equal(await work(),before,why);};
 await evaluate(`window.pictures=0;for(const C of [WebGLRenderingContext,WebGL2RenderingContext]){const clear=C.prototype.clearColor;C.prototype.clearColor=function(...a){pictures++;return clear.apply(this,a);}}`);
 const drawn=async(act,why)=>{const before=await evaluate('pictures');await act();await until(async()=>await evaluate('pictures')>before,why);await asleep(why+', then rests');};
 await asleep('rests when nobody touches it');
 await drawn(()=>click('#zoom-in'),'zoom is drawn');await drawn(()=>click('#fit-view'),'fit is drawn');
 await drawn(()=>change('appearance','jelly'),'a new look is drawn');await drawn(()=>change('appearance','classic'),'the old look is drawn');
 await drawn(()=>resize(1100,800,true),'a new size is drawn');await drawn(()=>resize(1280,900,true),'the old size is drawn');
 // In the quickest mode: the others close in on a held finger for some ten seconds.
 await change('interaction-mode','legacy');
 {const [p]=await pickPoints(1),held=await snapshot(),at=(x,y)=>({x:p.x+x,y:p.y+y}),mouse=(type,to,buttons)=>cdp.send('Input.dispatchMouseEvent',{type,button:'left',buttons,clickCount:1,...to});
  await mouse('mousePressed',p,1);await mouse('mouseMoved',at(30,18),1);await until(async()=>await snapshot()!==held,'a drag wakes it');
  await until(()=>evaluate('!TanglePrototype.diagnostics().awake'),'held still, it settles');const settled=await snapshot();await pause(200);   // on purpose: nothing may move in it
  assert.equal(await snapshot(),settled);
  await mouse('mouseMoved',at(-30,-18),1);await until(async()=>await snapshot()!==settled,'moving the finger again wakes it');
  await mouse('mouseReleased',at(-30,-18),0);await asleep('let go');await click('#reset');}
 await change('interaction-mode','sliding');
 for(const count of [5,10]){
  const points=(await pickPoints(count)).map((p,i)=>({...p,id:i+1,radiusX:2,radiusY:2,force:1}));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
  assert.equal(await evaluate('TanglePrototype.diagnostics().activeGrabs'),count);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points.map((p,i)=>({...p,x:p.x+(i%2?5:-5),y:p.y+3}))});await pause(100);await valid();
  await change('shape-category','coiled');await idle();assert.equal(await evaluate('TanglePrototype.diagnostics().pointers'),0);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await change('shape-category','extended');await idle();
 }
 assert.equal(await evaluate('JSON.stringify(glResources)'),resources);
 await cdp.send('HeapProfiler.collectGarbage');const heapAfter=await evaluate('performance.memory?.usedJSHeapSize||0');
 assert.ok(!heapBefore||heapAfter-heapBefore<3e6,'Unexpected retained heap growth');
 const timing=await evaluate(`(()=>{const G=TangleGeometry,S=TangleSimulation,out=[];for(const preset of ['relaxed','inspired']){const s=S.create();s.setMode('sliding');s.setFeel(S.FEEL_PRESETS[preset]);const local=G.localPoint(Math.PI/4),p=G.worldPoint(s.bodies[5],local);s.grab(0,5,local,p);let ms=0;for(let k=0;k<1200;k++){s.target(0,G.add(p,[Math.sin(k*.015),(1-Math.cos(k*.015))*.5,0]));const start=performance.now();s.tick();ms+=performance.now()-start;}out.push({preset,msPerTick:ms/1200});}return out;})()`);
 assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);assert.deepEqual(external,[]);
 const result={passed:true,transitions:true,failureAtomic:true,cancellation:true,staleResults:true,allThicknessSteps:true,mouse:true,touches:[5,10],stableResources:true,readyMs,generationTimes,heapBefore,heapAfter,timing,errors,missing,external};require('node:fs').writeFileSync('.cache/release-browser.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
};
