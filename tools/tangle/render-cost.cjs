// Same geometry, resolution and camera; draw+full readback latency, not FPS.
module.exports=async evaluate=>{
 const old=require('node:child_process').execFileSync('git',['show','80fd9a8:js/games/tangle/view.js'],{encoding:'utf8'});
 const result=await evaluate(`(()=>{const current=TangleView;try{(0,eval)(${JSON.stringify(old)});const previous=TangleView;window.TangleView=current;
 const record=TangleGenerator.generate({category:'extended',percent:160}),bodies=TangleGeometry.forward(record.state,record.config),out=[];
 for(const name of ['published',...Object.keys(TangleAppearance.presets)]){
  const canvas=document.createElement('canvas');canvas.style.cssText='position:fixed;left:0;top:0;width:640px;height:480px';document.body.append(canvas);
  const view=(name==='published'?previous:current).create(canvas,record.config),gl=canvas.getContext('webgl');view.fit(bodies,true,true);if(name!=='published')view.setAppearance(name);
  const pixels=new Uint8Array(canvas.width*canvas.height*4),times=[];for(let i=0;i<35;i++){const t=performance.now();view.draw(bodies,new Map());gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);if(i>=5)times.push(performance.now()-t);}
  times.sort((a,b)=>a-b);out.push({name,width:canvas.width,height:canvas.height,medianMs:times[15],p95Ms:times[28]});view.dispose();canvas.remove();
 }return out;}finally{window.TangleView=current;}})()`);
 require('node:fs').writeFileSync('.cache/appearance-render-cost.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
};
