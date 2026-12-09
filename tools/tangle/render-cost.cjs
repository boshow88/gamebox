// Same framebuffer size, geometry and camera; draw+readback latency, not FPS.
module.exports=async evaluate=>{
 const fs=require('node:fs'),git=require('node:child_process').execFileSync;
 const old=git('git',['show','69bce70:js/games/tangle/view.js'],{encoding:'utf8'}),oldA=git('git',['show','69bce70:js/games/tangle/appearance.js'],{encoding:'utf8'});
 await evaluate(`(()=>{window.dispatchEvent(new PageTransitionEvent('pagehide'));Object.defineProperty(window,'devicePixelRatio',{value:1.25,configurable:true});window.costCurrent={view:TangleView,appearance:TangleAppearance};(0,eval)(${JSON.stringify(old)});(0,eval)(${JSON.stringify(oldA)});window.costOld={view:TangleView,appearance:TangleAppearance};window.TangleView=costCurrent.view;window.TangleAppearance=costCurrent.appearance;})()`);
 const results=[];
 for(const category of ['freeform','coiled','chain'])for(const name of ['before-classic','before-metallic','before-jelly','matte','classic','metallic','jelly','iridescent','gradient']){
  const r=await evaluate(`(()=>{const category=${JSON.stringify(category)},name=${JSON.stringify(name)},old=name.startsWith('before-'),source=old?costOld:costCurrent;window.TangleAppearance=source.appearance;
   const record=category==='freeform'?TangleGenerator.initialDefault():category==='coiled'?TangleGenerator.generate({category:'coiled',percent:250}):null;
   const s=record?TangleSimulation.create(record.config,record.state):TangleSimulation.create({count:128,topology:'open',tube:.45});
   const canvas=document.createElement('canvas');canvas.style.cssText='position:fixed;left:0;top:0;width:640px;height:480px';document.body.append(canvas);
   const view=source.view.create(canvas,s.config),gl=canvas.getContext('webgl'),ext=gl.getExtension('WEBGL_debug_renderer_info');view.fit(s.bodies,true);view.setAppearance(name.replace('before-',''));
   const pixels=new Uint8Array(canvas.width*canvas.height*4),times=[];for(let i=0;i<35;i++){const t=performance.now();view.draw(s.bodies,new Map());gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);if(i>=5)times.push(performance.now()-t);}
   times.sort((a,b)=>a-b);const out={category,name,width:canvas.width,height:canvas.height,antialias:gl.getContextAttributes().antialias,renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),medianMs:times[15],p95Ms:times[28],error:gl.getError()};view.dispose();gl.getExtension('WEBGL_lose_context')?.loseContext();canvas.remove();return out;})()`);
  if(r.error)throw Error(JSON.stringify(r));results.push(r);
 }
 await evaluate('window.TangleAppearance=costCurrent.appearance');
 const suffix=process.argv.includes('--hardware')?'-hardware':'';
 fs.writeFileSync('.cache/appearance-render-cost'+suffix+'.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
};
