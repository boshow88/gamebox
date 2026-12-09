module.exports=async function({assert,evaluate,resize,open,base,layout,click,shot,pickPoints,cdp,pause,errors,missing,external}){
 await resize(1280,900);await open(base+'games/tangle.html');await layout();
 assert.equal(await evaluate('document.querySelector("#tube-thickness").value'),'160');
 const original=await evaluate('JSON.stringify(TanglePrototype.snapshot())'),resources=await evaluate('JSON.stringify(glResources)'),timings=[];
 const names=await evaluate('Object.keys(TangleAppearance.presets)');
 for(const name of names){
  await evaluate(`document.querySelector('#appearance').value='${name}';document.querySelector('#appearance').dispatchEvent(new Event('change'))`);
  assert.equal(await evaluate('JSON.stringify(TanglePrototype.snapshot())'),original);
  // Frame times are reported, never asserted: sample up to 60 frames but stop after 3s, so a
  // slow software-rendered CI machine yields fewer samples instead of a CDP timeout.
  const timing=await evaluate(`new Promise(resolve=>{let last=0,a=[];const end=performance.now()+3000;function done(){a.sort((x,y)=>x-y);resolve({frames:a.length,median:a[Math.floor(a.length/2)]??null,p95:a[Math.floor(a.length*0.95)]??null});}function frame(t){if(last)a.push(t-last);last=t;if(a.length<60&&t<end)requestAnimationFrame(frame);else done();}requestAnimationFrame(frame);})`);timings.push({name,...timing});
  await shot('appearance-'+name);
  await click('#reset');assert.equal(await evaluate('document.querySelector("#appearance").value'),name);
 }
 const [p]=await pickPoints(1);await cdp.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...p});
 assert.equal(await evaluate('TanglePrototype.diagnostics().activeGrabs'),1);
 await evaluate(`(()=>{const before=JSON.stringify(TanglePrototype.snapshot()),steps=TangleGenerator.steps;try{TangleGenerator.steps=function*(){throw Error('injected failure while held')};document.querySelector('#tube-thickness').value=250;document.querySelector('#tube-thickness').dispatchEvent(new Event('change'));if(JSON.stringify(TanglePrototype.snapshot())!==before||TanglePrototype.diagnostics().activeGrabs!==1||document.querySelector('#tube-thickness').value!=='160')throw Error('Failed change mutated held state');}finally{TangleGenerator.steps=steps;}})()`);
 const palettes=await evaluate(`(()=>{const before=JSON.stringify(TanglePrototype.snapshot());let count=0;for(const [name,preset] of Object.entries(TangleAppearance.presets)){document.querySelector('#appearance').value=name;document.querySelector('#appearance').dispatchEvent(new Event('change'));for(let i=0;i<preset.palettes.length;i++){document.querySelector('#appearance-palette').value=i;document.querySelector('#appearance-palette').dispatchEvent(new Event('change'));if(JSON.stringify(TanglePrototype.snapshot())!==before||TanglePrototype.diagnostics().activeGrabs!==1)throw Error('Appearance mutated physics');count++;}}return count;})()`);
 await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,...p});
 for(const [id,value] of [['shape-category','coiled'],['tube-thickness','250'],['shape-category','freeform'],['topology','open'],['segment-count','128'],['tube-thickness','50']]){
  await evaluate(`document.querySelector('#${id}').value='${value}';document.querySelector('#${id}').dispatchEvent(new Event('change'))`);
  await evaluate(`new Promise(resolve=>{function check(){if(!TanglePrototype.diagnostics().generating)resolve();else setTimeout(check,10);}check();})`);
  await evaluate('TangleSimulation.validateState(TanglePrototype.snapshot().state,TanglePrototype.snapshot().config)');
  assert.equal(await evaluate('document.querySelector("#appearance").value'),'gradient');
  const saved=await evaluate('JSON.stringify(TanglePrototype.snapshot())');
  for(const name of names){
   await evaluate(`document.querySelector('#appearance').value='${name}';document.querySelector('#appearance').dispatchEvent(new Event('change'))`);await pause(40);
   assert.equal(await evaluate('JSON.stringify(TanglePrototype.snapshot())'),saved);
   if(id==='tube-thickness'&&value==='250')await shot('appearance-thick-'+name);
   await evaluate(`document.querySelector('canvas').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}))`);await pause(20);
  }
  const [point]=await pickPoints(1);
  await cdp.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...point});
  assert.equal(await evaluate('TanglePrototype.diagnostics().activeGrabs'),1);
  for(const name of names){
   await evaluate(`document.querySelector('#appearance').value='${name}';document.querySelector('#appearance').dispatchEvent(new Event('change'))`);
   await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,x:point.x+12,y:point.y+8});await pause(40);
   await evaluate('TangleSimulation.validateState(TanglePrototype.snapshot().state,TanglePrototype.snapshot().config)');
  }
  await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,x:point.x+12,y:point.y+8});await click('#reset');
 }
 assert.equal(await evaluate('JSON.stringify(glResources)'),resources);
 for(const [w,h] of [[320,640],[390,844],[844,390],[768,1024]]){await resize(w,h,true);await pause(40);await layout();}
 assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);assert.deepEqual(external,[]);
 const report={passed:true,palettes,timings,posePreserved:true,grabPreserved:true,stableResources:true,errors,missing,external};require('fs').writeFileSync('.cache/appearance-browser.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
};
