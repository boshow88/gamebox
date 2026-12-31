// Compare cached artwork with direct vector rendering in a real Canvas browser.
// node tools/trash-toss/render-browser-check.js /usr/bin/google-chrome
'use strict';
const { IN_PAGE_UNTIL } = require('../helpers/page-actions.js');
const fixtures = require('../helpers/birthday-browser-fixtures.js');
fixtures.fixedClock = '';
fixtures.accountStub = `window.ArcadeNet={ok:false}; dispatchEvent(new CustomEvent('arcade-net-ready'));`;
fixtures.transformSource = (file, body) => file.endsWith('js/games/trash-toss/game.js')
    ? body.toString().replace('    reset(); arrange();', '    window.__ttTestShell=shell; window.__ttTestPaint=()=>render(true); window.__ttTestState=()=>({phase,power,time:worldTime,seed:match.seed,age:ball&&ball.age}); reset(); arrange();') : body;
fixtures.runner = `<!doctype html><meta charset="utf-8"><pre id="result">RUNNING</pre>
<script src="/js/games/trash-toss/rules.js"></script><script>
(async()=>{
 const source=(await Promise.all(['street','view'].map(async name=>(await fetch('/js/games/trash-toss/'+name+'.js')).text()))).join(';'), R=TrashTossRules;
 const make=(cached,code=source)=>{
  const parent=document.createElement('div');parent.style.width='351px';
  const canvas=document.createElement('canvas');parent.append(canvas);document.body.append(parent);
  canvas.getContext('2d',{willReadFrequently:true});
  const root={document:cached?document:null,TrashTossRules:R,innerWidth:375,innerHeight:812,devicePixelRatio:2};
  new Function('window',code)(root);
  return {root,canvas,view:root.TrashTossView.create(canvas)};
 };
 const cached=make(true), direct=make(false);let checks=0,maxMae=0,maxDifferent=0,maxSeam=0;
 function compare(model,label){
  document.getElementById('result').textContent='RUNNING '+label;
  cached.view.render(model);direct.view.render(model);
  const a=cached.canvas.getContext('2d').getImageData(0,0,cached.canvas.width,cached.canvas.height).data;
  const b=direct.canvas.getContext('2d').getImageData(0,0,direct.canvas.width,direct.canvas.height).data;
  if(a.length!==b.length)throw Error(label+': backing dimensions differ');
  let total=0,different=0;
  for(let i=0;i<a.length;i+=4){let delta=0;for(let j=0;j<4;j++){const d=Math.abs(a[i+j]-b[i+j]);total+=d;delta=Math.max(delta,d);}if(delta>32)different++;}
  const mae=total/a.length,ratio=different/(a.length/4); maxMae=Math.max(maxMae,mae);maxDifferent=Math.max(maxDifferent,ratio);checks++;
  if(mae>1.5||ratio>.03)throw Error(label+': cached artwork differs: MAE='+mae+', changed pixels='+ratio);
 }
 for(const id of Object.keys(R.SCENES)){
  const scene=R.scenario({scene:id},1,42);
  const debris=Object.keys(R.ITEMS).map((item,i)=>({item,radius:R.ITEMS[item].radius,x:130+i%10*52,y:24+Math.floor(i/10)*55,rotation:i*.23,resting:true}));
  const model={scene,time:3,visualRain:scene.rain,angle:45,ball:null,trail:[],ghost:[],debris,
   binContents:R.binContents(scene,debris),players:2,active:0,playerLabels:['P1','P2'],aiming:true,practice:true,qa:false};
  cached.view.follow();direct.view.follow();compare(model,id+' first');compare(model,id+' reused');
  debris[0].rotation+=.3;debris[0].x+=12;compare(model,id+' changed resting trash');
  model.active=1;model.charging=true;model.power=80;compare(model,id+' wind-up');
  model.charging=false;model.aiming=false;model.releaseAt=model.time-.12;
  compare(model,id+' follow-through');
  for(const item of [cached,direct])item.view.panBy(-10000,item.canvas.getBoundingClientRect().top+20);
  compare(model,id+' panned');
  model.qa=true;compare(model,id+' resized QA');
 }
 // The street repeats: where one lap meets the next there is no hairline, at phone widths whose laps are not whole pixels.
 for(const width of [368,338,392,429]){
  for(const item of [cached,direct]){item.canvas.parentElement.style.width=width+'px';item.view.fit();}
  const scene=R.scenario({scene:'truck'},1,42);scene.truck=R.createTruck();scene.wind=0;scene.rain=0;
  const model={scene,time:(1680-250)/R.TRUCK.run,visualRain:0,angle:45,ball:null,trail:[],ghost:[],debris:[],binContents:{},players:1,active:0,playerLabels:['P1'],aiming:true,practice:true,qa:false};
  const columns=[cached,direct].map(item=>{item.view.follow();item.view.render(model);const k=item.canvas.width/720;return item.canvas.getContext('2d').getImageData(Math.round(250*k)-4,Math.round(225*k),9,Math.round(60*k));});
  let worst=0;for(let x=0;x<9;x++){let sum=0;for(let y=0;y<columns[0].height;y++)for(let j=0;j<3;j++)sum+=Math.abs(columns[0].data[(y*9+x)*4+j]-columns[1].data[(y*9+x)*4+j]);worst=Math.max(worst,sum/columns[0].height/3);}
  if(worst>9)throw Error('truck: a hairline where the street repeats at '+width+'px: '+worst.toFixed(1));maxSeam=Math.max(maxSeam,worst);
 }
 // Sample the actual sprite above and below every rim, including raised arena bins.
 let rimChecks=0;
 for(const renderer of [cached,direct]){
  renderer.canvas.parentElement.style.width='962px';renderer.root.innerWidth=1200;renderer.root.innerHeight=900;renderer.view.fit();
  {
   // The truck's hopper is part of the truck: trash shows above its lip and goes behind it.
   const scene={...R.scenario({scene:'truck'},1,42),wind:0,rain:0},bin=scene.bins[0],top=bin.y+bin.height;scene.truck=R.createTruck();
   const model={scene,time:2,visualRain:0,angle:45,trail:[],ghost:[],debris:[],binContents:{},players:1,active:0,playerLabels:['P1'],aiming:false,practice:true,qa:false,resultPosition:null};
   const at=R.truckAt(scene,2).x+44,x=at-R.clamp(at-960*.42,0,R.fieldWidth(scene)-960),scale=renderer.canvas.width/960,shot=ball=>{renderer.view.follow();renderer.view.render({...model,ball});return [8,-1].map(up=>Array.from(renderer.canvas.getContext('2d').getImageData(Math.round(x*scale),Math.round((R.WORLD.floor-top-up)*scale),1,1).data));};
   const ball=item=>({x:at,y:top+2,vx:0,vy:0,item,radius:16,rotation:0,age:1,power:50,hits:[]}),dark=shot(ball('trashbag')),pale=shot(ball('clearbag')),delta=i=>Math.max(...dark[i].map((v,j)=>Math.abs(v-pale[i][j])));
   if(delta(0)<12)throw Error('truck: the lip hides trash that is still above it');if(delta(1)>3)throw Error('truck: the lip must stay in front of entering trash');rimChecks++;
  }
  for(const id of Object.keys(R.SCENES).filter(id=>!R.SCENES[id].truck))for(const bin of R.SCENES[id].bins){
   const scene={...R.scenario({scene:id},1,42),qa:true,wind:0,rain:0,bins:[]};
   const ball={x:bin.x,y:(bin.y||0)+bin.height,item:'receipt',radius:8,rotation:0};
   const model={scene,time:0,visualRain:0,angle:45,ball,trail:[],ghost:[],debris:[],binContents:{},players:1,active:0,playerLabels:['P1'],aiming:false,practice:true,qa:true};
   renderer.view.follow();renderer.view.render(model);
   const scale=renderer.canvas.width/scene.width;
   const top=Math.max(540,540*scene.width/960)-540+R.WORLD.floor-ball.y;
   const pixel=offset=>Array.from(renderer.canvas.getContext('2d').getImageData(Math.round(bin.x*scale),Math.round((top+offset)*scale),1,1).data);
   const offsets=[-5,0,5],before=offsets.map(pixel);
   scene.bins=[bin];renderer.view.render(model);
   const after=offsets.map(pixel),delta=i=>Math.max(...before[i].map((v,j)=>Math.abs(v-after[i][j])));
   for(let i=0;i<2;i++)if(delta(i)>3)throw Error(id+'/'+bin.id+': rim obscures trash above the opening');
   if(delta(2)<20)throw Error(id+'/'+bin.id+': near lip must remain in front of entering trash');
   rimChecks++;
  }
 }
 // Exercise the actual obstacle painter in isolation and compare reflected pixels.
 const facing=make(false,source.replace('fit(); return { fit,','root.__paintObstacle=obstacle; fit(); return { fit,'));
 facing.canvas.parentElement.style.width='960px';facing.canvas.parentElement.style.padding='1px';
 facing.root.innerWidth=1200;facing.root.innerHeight=900;facing.view.fit();
 if(facing.canvas.width!==1920)throw Error('Facing check needs an integer canvas scale');
 const facingContext=facing.canvas.getContext('2d'),spriteWidth=320,spriteHeight=400;
 let facingChecks=0;
 for(const id of ['mother','boss','walker','worker','worker-far','cleaner','baby','parrot','bird','files','planks','cart','wheelbarrow','umbrella']){
  const paint=direction=>{
   facingContext.save();facingContext.setTransform(1,0,0,1,0,0);facingContext.fillStyle='#ffffff';facingContext.fillRect(0,0,facing.canvas.width,facing.canvas.height);facingContext.restore();
   facing.root.__paintObstacle({id,x:240,y:0,width:46,height:130,direction,carrying:true,working:id==='cleaner',reach:0},.37);
   return facingContext.getImageData(320,(R.WORLD.floor-180)*2,spriteWidth,spriteHeight).data;
  };
  const right=paint(1),left=paint(-1);let error=0;
  for(let y=0;y<spriteHeight;y++)for(let x=0;x<spriteWidth;x++)for(let c=0;c<4;c++)error+=Math.abs(left[(y*spriteWidth+x)*4+c]-right[(y*spriteWidth+spriteWidth-1-x)*4+c]);
  if(error/left.length>.25)throw Error(id+': left-facing artwork does not mirror right-facing artwork: MAE='+error/left.length);
  facingChecks++;
 }
${IN_PAGE_UNTIL}
 localStorage.setItem('arcadeGames:prefs:trash-toss',JSON.stringify({motion:'efficient'}));
 const frame=document.createElement('iframe');frame.style.width='375px';frame.style.height='667px';frame.src='/games/trash-toss.html';document.body.append(frame);
 const w=()=>frame.contentWindow,d=()=>frame.contentDocument;
 await until(()=>w().__ttTestState,'real controller');
 // The cards lie in the sky of the picture: inside it, apart from each other, and above the play area, with every
 // object's name in both languages on the narrowest phones.
 {
  const box=q=>d().querySelector(q).getBoundingClientRect(),i18n=w().ArcadeCommon.i18n,language=d().documentElement.lang.slice(0,2);
  for(const width of [320,375]){
   frame.style.width=width+'px';await until(()=>w().innerWidth===width,'phone '+width);
   for(const lang of ['zh','en']){
    i18n.setLocale(lang);
    for(const item of Object.keys(R.ITEMS)){
     const name=d().getElementById('tt-material'),old=name.textContent;name.textContent=i18n.t('tt'+item[0].toUpperCase()+item.slice(1));
     const field=box('#stage'),weather=box('.tt-field-weather'),material=box('.tt-field-material'),where=width+' '+lang+' '+name.textContent+': ';name.textContent=old;
     if(!weather.width||!material.width)throw Error(where+'a card is not shown');
     if(weather.left<field.left||material.right>field.right||weather.top<field.top||material.top<field.top||weather.right>material.left)throw Error(where+'the cards leave the field or cover each other');
     if(Math.max(weather.bottom,material.bottom)>field.top+field.height*.35)throw Error(where+'the cards cover the play area: '+Math.round((Math.max(weather.bottom,material.bottom)-field.top)/field.height*100)+'%');
    }
   }
  }
  i18n.setLocale(language);
 }
 for(const id of ['stage','tt-angle','tt-angle-up','tt-throw']){
  const node=d().getElementById(id);
  if(w().getComputedStyle(node).userSelect!=='none'||node.dispatchEvent(new (w().MouseEvent)('contextmenu',{bubbles:true,cancelable:true})))
   throw Error('Play surface does not suppress long-press selection and context menus: '+id);
 }
 const editable=d().createElement('input');d().getElementById('tt-game').append(editable);
 if(!editable.dispatchEvent(new (w().MouseEvent)('contextmenu',{bubbles:true,cancelable:true})))throw Error('Long-press prevents text editing');
 editable.remove();
 // Load the actual classic worker URL through the local static server. A
 // fallback-only test would miss importScripts/path/loading regressions.
 let workerStarts=0,workerMessages=0,workerErrors=0,pulses=0;
 const Worker=w().Worker;
 const planner=w().TrashTossCPU.create({Worker:class extends Worker{
  constructor(url){super(url);workerStarts++;this.addEventListener('message',()=>workerMessages++);this.addEventListener('error',()=>workerErrors++);}
 }});
 const workerArgs=[R.scenario({scene:'construction'},1,42),'hard',42,0,[]],expectedPlan=R.cpuPlan(...workerArgs);
 const heartbeat=setInterval(()=>pulses++,1);
 try{
  const planned=await new Promise(resolve=>planner.plan(...workerArgs,resolve));
  if(JSON.stringify(planned)!==JSON.stringify(expectedPlan))throw Error('Worker strategy differs from rules');
  if(workerStarts!==1||workerMessages!==1||workerErrors||!pulses)throw Error('Real worker did not finish while main-thread timers continued');
 }finally{clearInterval(heartbeat);planner.destroy();}
 w().ArcadeCommon.audio.setMuted(true);
 // Restart goes back to the start card, where the map and mode are chosen; from there Space starts, and does not charge yet.
 const start=d().getElementById('overlay-btn'),space=type=>w().dispatchEvent(new (w().KeyboardEvent)(type,{key:' ',code:'Space'}));
 start.click();if(w().__ttTestShell.state!=='playing')throw Error('Start does not start');
 d().getElementById('restart-btn').click();
 if(d().getElementById('overlay').hidden||w().__ttTestShell.state!=='idle')throw Error('Restart must show the start card');
 space('keydown');if(w().__ttTestShell.state!=='playing'||w().__ttTestState().phase==='charge')throw Error('Space on the start card must start, and only start: '+w().__ttTestShell.state+' '+w().__ttTestState().phase);
 space('keyup');
 w().dispatchEvent(new (w().KeyboardEvent)('keydown',{key:' ',code:'Space'}));
 if(w().__ttTestState().phase!=='charge')throw Error('Real charge input failed');
 const state=w().__ttTestState();
 if(d().getElementById('tt-motion')||w().ArcadeCommon.prefs.get('trash-toss').motion!==undefined)throw Error('Retired 30 FPS option/preference remains');
 await until(()=>w().__ttTestState().power>0,'the power rises');w().dispatchEvent(new (w().KeyboardEvent)('keyup',{key:' ',code:'Space'}));
 if(w().__ttTestState().phase!=='flight')throw Error('Release failed');
 if(w().__ttTestState().phase!=='flight'||w().__ttTestState().seed!==state.seed)throw Error('Live flight reset');
 await until(()=>w().__ttTestState().age>0,'the flight clock runs');
 const previous=d();w().location.reload();await until(()=>d()!==previous&&w().__ttTestState,'reload');
 if(d().getElementById('tt-motion')||w().ArcadeCommon.prefs.get('trash-toss').motion!==undefined)throw Error('Retired FPS option survived reload');
 if(d().documentElement.scrollWidth>w().innerWidth+1)throw Error('Settings overflow phone width');
 d().getElementById('overlay-btn').click();
 d().getElementById('tt-throw').dispatchEvent(new (w().PointerEvent)('pointerdown',{pointerId:7,pointerType:'touch',button:0,isPrimary:true,bubbles:true}));
 await until(()=>w().__ttTestState().power>0,'the power rises under the finger');
 d().getElementById('tt-throw').dispatchEvent(new (w().PointerEvent)('lostpointercapture',{pointerId:7,pointerType:'touch',bubbles:true}));
 if(w().__ttTestState().phase!=='charge')throw Error('Capture loss cancelled an otherwise valid touch');
 w().dispatchEvent(new (w().TouchEvent)('touchend',{touches:[],changedTouches:[],bubbles:true}));
 if(w().__ttTestState().phase!=='flight')throw Error('Touchend did not recover missing pointerup');
 await until(()=>w().__ttTestState().age>0,'the flight clock runs after a touch');const age=w().__ttTestState().age;
 w().dispatchEvent(new (w().PointerEvent)('pointerup',{pointerId:7,pointerType:'touch',bubbles:true}));
 if(w().__ttTestState().age<age)throw Error('Duplicate pointerup launched twice');
 // The browser may throw canvas contents away (graphics process restart, reclaimed memory) and then announces
 // contextrestored on a blank canvas with default state. The picture depends on the game's state alone: the same state
 // painted again, from nothing and with every cached layer lost, is the same picture to the pixel.
 {
  const doc=d(),made=[],create=doc.createElement;
  doc.createElement=function(tag,...rest){const node=create.call(doc,tag,...rest);if(tag==='canvas')made.push(node);return node;};
  w().__ttTestShell.goIdle();w().__ttTestPaint();
  const canvas=doc.getElementById('stage'),context=canvas.getContext('2d');
  const pixels=()=>context.getImageData(0,0,canvas.width,canvas.height).data;
  const before=pixels();if(!made.length)throw Error('No cached layers were painted');
  for(const node of [canvas,...made])node.getContext('2d').reset();
  canvas.dispatchEvent(new (w().Event)('contextrestored'));
  const after=pixels();let changed=0;
  for(let i=0;i<after.length;i+=4)if(after[i]!==before[i]||after[i+1]!==before[i+1]||after[i+2]!==before[i+2]||after[i+3]!==before[i+3])changed++;
  doc.createElement=create;
  if(changed)throw Error('A restored canvas context leaves the field unpainted: '+changed+' of '+after.length/4+' pixels differ');
 }
 // Choosing another map moves nothing on the page: the picture keeps its place and height. (Its width follows the
 // room: a map with nothing beyond its walls is not drawn wider than it is.)
 for(const [width,height] of [[375,667],[1200,800],[1200,560]]){
  frame.style.width=width+'px';frame.style.height=height+'px';await until(()=>w().innerWidth===width&&w().innerHeight===height,'resize frame');
  let expected;
  for(const scene of Object.keys(R.SCENES)){
   const select=d().getElementById('tt-scene');select.value=scene;select.dispatchEvent(new (w().Event)('input',{bubbles:true}));
   const canvas=d().getElementById('stage'),bounds=canvas.parentElement.getBoundingClientRect();
   const size=[bounds.top+w().scrollY,bounds.height,bounds.left+bounds.width/2];
   if(bounds.width<bounds.height*(width===375?1.15:1.4)||bounds.right>width)throw Error(scene+': the picture is '+bounds.width+' wide in '+width+'x'+height);
   if(expected&&size.some((v,i)=>Math.abs(v-expected[i])>1))throw Error(scene+': scene switch resizes '+width+'px frame: '+JSON.stringify({expected,size}));
   expected=size;
  }
 }
 // Sideways phones: the field and the throw button are on screen together on every map.
 for(const [width,height] of [[844,390],[844,340],[667,375]]){
  frame.style.width=width+'px';frame.style.height=height+'px';await until(()=>w().innerWidth===width&&w().innerHeight===height,'turn frame');
  for(const scene of Object.keys(R.SCENES)){
   const select=d().getElementById('tt-scene');select.value=scene;select.dispatchEvent(new (w().Event)('input',{bubbles:true}));
   d().getElementById('tt-playfield').scrollIntoView({block:'start'});
   for(const id of ['stage','tt-throw','tt-angle','tt-power-meter']){const box=d().getElementById(id).getBoundingClientRect();if(box.top<-1||box.bottom>height+1||box.right>width+1)throw Error(scene+': #'+id+' is off a '+width+'x'+height+' screen: '+Math.round(box.top)+'–'+Math.round(box.bottom));}
  }
 }
 // A slider or button used with the pointer gives the keyboard back, so Space throws instead of pressing it again.
 for(const id of ['tt-angle','sound-toggle']){
  d().getElementById('tt-mode').value='practice';d().getElementById('tt-mode').dispatchEvent(new (w().Event)('input',{bubbles:true}));w().__ttTestShell.goIdle();d().getElementById('overlay-btn').click();
  const control=d().getElementById(id);control.focus();control.dispatchEvent(new (w().MouseEvent)('click',{detail:1,bubbles:true}));
  (d().activeElement||d().body).dispatchEvent(new (w().KeyboardEvent)('keydown',{key:' ',code:'Space',bubbles:true,cancelable:true}));
  await until(()=>w().__ttTestState().phase==='charge','Space does not charge after using #'+id);
  w().dispatchEvent(new (w().KeyboardEvent)('keyup',{key:' ',code:'Space'}));
 }
 document.getElementById('result').textContent='PASS: '+checks+' real-canvas comparisons, '+rimChecks+' rim occlusion checks and '+facingChecks+' actor reflection checks across six scenes, all 60 resting item sprites, cache reuse/invalidation, players/poses, panning and QA resize; max pixel MAE='+maxMae.toFixed(3)+', worst street join='+maxSeam.toFixed(1)+', pixels differing >32='+(maxDifferent*100).toFixed(2)+'%; real CPU worker with responsive main thread, charge/flight, retired FPS preference removal, mobile layout and stable frame dimensions across scene switches at phone/desktop widths, sideways phones showing field and controls together, keyboard throws after pointer clicks';
})().catch(error=>document.getElementById('result').textContent='FAIL: '+error.stack);
</script>`;
require('../birthday-browser-check.js');
