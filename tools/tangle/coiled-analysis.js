/* Read-only research measurements, shared by the offline check and comparison view.
 * R is the unchanged bend radius. Never used by the simulation or candidate solver. */
(function(global){
 'use strict';
 const G=global.TangleGeometry,C=global.TangleGenerator;
 const delta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
 function cylinder(points,axis){
  const right=G.unit(G.cross(axis,Math.abs(axis[0])<.9?[1,0,0]:[0,1,0])),up=G.cross(axis,right);
  const projected=points.map(p=>[G.dot(p,right),G.dot(p,up)]),mean=[0,1].map(k=>projected.reduce((s,p)=>s+p[k],0)/points.length);
  const q=projected.map(p=>[p[0]-mean[0],p[1]-mean[1]]);
  let xx=0,xy=0,yy=0,bx=0,by=0;
  for(const [x,y] of q){xx+=x*x;xy+=x*y;yy+=y*y;bx+=x*(x*x+y*y)/2;by+=y*(x*x+y*y)/2;}
  const det=xx*yy-xy*xy,c=[mean[0]+(bx*yy-by*xy)/det,mean[1]+(by*xx-bx*xy)/det];
  const center=G.add(G.mul(right,c[0]),G.mul(up,c[1])),radii=points.map(p=>Math.hypot(G.dot(p,right)-c[0],G.dot(p,up)-c[1]));
  const radius=radii.reduce((s,r)=>s+r,0)/radii.length,variance=radii.reduce((s,r)=>s+(r-radius)**2,0)/radii.length;
  return {axis,right,up,center,radius,variance,radialCV:Math.sqrt(variance)/radius};
 }
 function measure(state,config,coil){
  const bodies=G.forward(state,config),caps=G.capsules(bodies,config);
  const points=caps.slice(0,coil).flatMap(c=>c.points.slice(0,-1)).concat([bodies[coil-1].end]);
  // Fit the cylinder axis as well as its transverse center. Mean joint twist is
  // not an axis estimator for a nonuniform-twist coil (the old metric assumed it).
  let fit=cylinder(points,C.coilQuality(state,config,coil).axis);
  for(let step=.25;step>1e-5;step*=.5){
   for(let sweep=0;sweep<30;sweep++){
    let next=fit;
    for(const tangent of [fit.right,fit.up])for(const sign of [-1,1]){
     const f=cylinder(points,G.unit(G.add(fit.axis,G.mul(tangent,step*sign))));
     if(f.radius>.6*config.radius&&f.radius<1.4*config.radius&&f.variance<next.variance)next=f;
    }
    if(next===fit)break;fit=next;
   }
  }
  if(G.dot(G.sub(points.at(-1),points[0]),fit.axis)<0)fit=cylinder(points,G.mul(fit.axis,-1));
  const phase=p=>Math.atan2(G.dot(G.sub(p,fit.center),fit.up),G.dot(G.sub(p,fit.center),fit.right));
  const phases=points.map(phase),unwrapped=[0];
  for(let i=1;i<phases.length;i++)unwrapped.push(unwrapped.at(-1)+delta(phases[i-1],phases[i]));
  const turns=Math.abs(unwrapped.at(-1))/(2*Math.PI),axial=points.map(p=>G.dot(p,fit.axis));
  const perSegment=Array.from({length:coil},(_,i)=>({segment:i+1,turns:(unwrapped[(i+1)*8]-unwrapped[i*8])/(2*Math.PI),rise:axial[(i+1)*8]-axial[i*8]}));
  const height=Math.max(...axial)-Math.min(...axial),pitch=height/turns;
  const meanPhase=unwrapped.reduce((s,x)=>s+x,0)/points.length,meanZ=axial.reduce((s,x)=>s+x,0)/points.length;
  const slope=unwrapped.reduce((s,x,i)=>s+(x-meanPhase)*(axial[i]-meanZ),0)/unwrapped.reduce((s,x)=>s+(x-meanPhase)**2,0);
  const axialRMS=Math.sqrt(axial.reduce((s,z,i)=>s+(z-meanZ-slope*(unwrapped[i]-meanPhase))**2,0)/points.length);
  // Fit pitch to the central turns, then measure terminal flare separately.
  // A low whole-coil RMS must not hide the displacement of its end arcs.
  const central=unwrapped.map((_,i)=>i).filter(i=>i>=16&&i<=coil*8-16);
  const cp=central.reduce((s,i)=>s+unwrapped[i],0)/central.length,cz=central.reduce((s,i)=>s+axial[i],0)/central.length;
  const cs=central.reduce((s,i)=>s+(unwrapped[i]-cp)*(axial[i]-cz),0)/central.reduce((s,i)=>s+(unwrapped[i]-cp)**2,0);
  const endFlare=Math.max(...unwrapped.flatMap((p,i)=>i<16||i>coil*8-16?[Math.abs(axial[i]-cz-cs*(p-cp))]:[]));
  const radial=p=>G.length(G.sub(G.sub(p,fit.center),G.mul(fit.axis,G.dot(p,fit.axis))));
  const returnPoints=caps.slice(coil).flatMap(c=>c.points),outer=(returnPoints.length?returnPoints:points).reduce((a,b)=>radial(a)>radial(b)?a:b);
  const forward=G.unit(G.sub(G.sub(outer,fit.center),G.mul(fit.axis,G.dot(outer,fit.axis)))),right=G.unit(G.cross(fit.axis,forward));
  const all=caps.flatMap(c=>c.points),basis=[right,fit.axis,forward],ranges=basis.map(a=>{const x=all.map(p=>G.dot(p,a));return [Math.min(...x)-config.tube,Math.max(...x)+config.tube];});
  const center=ranges.reduce((p,x,i)=>G.add(p,G.mul(basis[i],(x[0]+x[1])/2)),[0,0,0]);
  let coilGap=Infinity;for(let i=0;i<coil;i++)for(let j=i+2;j<coil;j++)for(let x=0;x<8;x++)for(let y=0;y<8;y++)coilGap=Math.min(coilGap,Math.sqrt(G.segmentDistance2(caps[i].points[x],caps[i].points[x+1],caps[j].points[y],caps[j].points[y+1]))-caps[i].r-caps[j].r);
  // Actual one-revolution spacing: interpolate equal polar phases on the next
  // turn, report every sample instead of calling average pitch a surface gap.
  const turnGaps=[];const sign=Math.sign(unwrapped.at(-1));
  for(let i=0;i<points.length;i++){
   const target=unwrapped[i]+sign*2*Math.PI;
   for(let j=i+1;j<points.length;j++)if(sign*unwrapped[j]>=sign*target){
    const t=(target-unwrapped[j-1])/(unwrapped[j]-unwrapped[j-1]);
    const p=G.add(G.mul(points[j-1],1-t),G.mul(points[j],t));turnGaps.push(G.length(G.sub(p,points[i]))-2*config.tube);break;
   }
  }
  const width=ranges[0][1]-ranges[0][0],totalHeight=ranges[1][1]-ranges[1][0],depth=ranges[2][1]-ranges[2][0];
  return {coilSegments:coil,returnSegments:config.count-coil,turns,pitch,height,axialRMS,endFlare,meanRadius:fit.radius,radialCV:fit.radialCV,
   coilGap,turnGapRange:[Math.min(...turnGaps),Math.max(...turnGaps)],returnExcess:returnPoints.length?Math.max(...returnPoints.map(radial))-fit.radius:0,
   returnLength:(config.count-coil)*Math.PI/2*config.radius,width,totalHeight,depth,aspect:totalHeight/width,boxVolume:width*totalHeight*depth,
   perSegment,frame:{right,up:fit.axis,forward,center},...C.quality(state,config)};
 }
 global.TangleCoiledAnalysis={measure};
})(typeof window==='undefined'?globalThis:window);
