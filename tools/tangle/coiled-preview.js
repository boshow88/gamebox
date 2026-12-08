/* Actual WebGL geometry; one reusable renderer, fixed scale, no physics changes. */
(function(){
 'use strict';
 const G=TangleGeometry,S=TangleSimulation,T=TangleShapeTemplates,A=TangleCoiledAnalysis;
 const renderer=TangleView.create(document.querySelector('#renderer'),S.configuration());
 const teal=[.3,.78,.73],orange=[.95,.57,.3],colors=['#52c7bb','#73a5e3','#d3a0e5','#dfd38a','#98cd96','#f0b295'].map(c=>c.slice(1).match(/../g).map(x=>parseInt(x,16)/255));
 const entries=()=>[
  ...T.coiled.map((x,i)=>({...x,id:'phase3-'+i,label:'Phase 3 original '+i+' · 12 + 6'})),
  {...T.coiledRefined[0],id:'existing',label:'Phase 3.1 existing · 13 + 5 (100% template)'},
  ...Object.entries(T.coiledCandidates||{}).map(([id,x])=>({...x,id,label:x.label,changedJoints:x.provenance?.changedJoints})),
  ...TangleConstructiveResearch.open.map(x=>({id:'open-'+x.count,label:'Ideal open helix '+x.count,count:x.count,open:true,coilSegments:x.count,angles:Array(x.count-1).fill(x.mean)}))];
 let extraEntries=[];
 function render(extra){
  if(extra)extraEntries=extra;
  const percent=Number(document.querySelector('#thickness').value),part=document.querySelector('#view-part').value,rows=[],report=[];
  renderer.setTube(.18*percent/100);
  for(const entry of [...entries(),...extraEntries]){
   const config=S.configuration({count:entry.count||18,topology:entry.open?'open':'closed',tube:.18*percent/100});
   const state={p:[0,0,0],u:[1,0,0],v:[0,1,0],angles:entry.angles},row=document.createElement('section');row.className='row';row.id=entry.id;
   const heading=document.createElement('h2');heading.textContent=entry.label;row.append(heading);
   try{S.validateState(state,config);}catch(_){const p=document.createElement('p');p.textContent='Not legal at this thickness / 此粗度碰撞，不提供試玩';row.append(p);rows.push(row);report.push({id:entry.id,valid:false});continue;}
   const bodies=G.forward(state,config),q=A.measure(state,config,entry.coilSegments),f=q.frame,views=document.createElement('div');views.className='views';
   const frames=[['Front / 正面',f.right,f.up],['Side / 側面',f.forward,f.up],['Top / 頂部',f.right,G.mul(f.forward,-1)],['Debug / 段落分界',G.unit(G.add(f.right,G.mul(f.forward,.45))),f.up]];
   for(const [index,[label,right,up]] of frames.entries()){
    renderer.setCamera({right,up,center:f.center,span:6.4});
    const visible=bodies.map((b,i)=>({b,i})).filter(x=>part==='full'||(part==='helix'?x.i<entry.coilSegments:x.i>=entry.coilSegments));
    renderer.draw(visible.map(x=>x.b),new Map(),{colors:visible.map(({i})=>index===3?colors[i%colors.length]:i<entry.coilSegments?teal:orange)});
    const figure=document.createElement('figure');figure.className='view';const title=document.createElement('figcaption');title.textContent=label;
    const picture=document.createElement('div');picture.className='picture';const img=document.createElement('img');img.src=document.querySelector('#renderer').toDataURL();img.alt=entry.label+' '+label;picture.append(img);
    if(index===3){
     const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 300 300');const nodes=[];
     visible.forEach(({b,i})=>{const p=renderer.project(G.worldPoint(b,G.localPoint(Math.PI/4))),joint=renderer.project(b.p),x=i<9?15:280,y=28+(i%9)*30;
      const changed=entry.changedJoints?.includes(i);
      nodes.push(`<circle cx="${joint.x}" cy="${joint.y}" r="${changed?5:3}" style="stroke:${changed?'#ff6262':'#fff'}"/><line x1="${x}" y1="${y}" x2="${p.x}" y2="${p.y}" stroke-opacity=".45"/><text x="${x}" y="${y}">${i+1}</text>`);
     });svg.innerHTML=nodes.join('');picture.append(svg);
    }
    figure.append(title,picture);views.append(figure);
   }
   row.append(views);const m=document.createElement('p');m.className='metrics';const n=x=>x.toFixed(3);
   m.textContent=`Segments 1–${entry.coilSegments}: coil; ${entry.open?'open helix, no return':(entry.coilSegments+1)+'–18: return'} | ${n(q.turns)} turns | pitch ${n(q.pitch)} R | radial CV ${n(q.radialCV*100)}% | axial RMS ${n(q.axialRMS)} R | turn gap ${q.turnGapRange.map(n).join('–')} R | min coil capsule gap ${q.coilGap.toExponential(3)} R | return overhang ${n(q.returnExcess)} R | W × H × D ${[q.width,q.totalHeight,q.depth].map(n).join(' × ')} R`;
   if(entry.changedJoints)m.textContent+=' | end flare '+n(q.endFlare)+' R | changed coil joints (red rings): '+entry.changedJoints.join(', ');
   row.append(m);rows.push(row);report.push({id:entry.id,valid:true,quality:q});
  }
  document.querySelector('#gallery').replaceChildren(...rows);window.coiledReviewReport=report;window.coiledReviewReady=true;
 }
 window.renderCoiledReview=render;
 document.querySelector('#thickness').addEventListener('change',()=>render());
 document.querySelector('#view-part').addEventListener('change',()=>render());
 try{render();}catch(e){document.querySelector('#error').textContent=e.message;throw e;}
})();
