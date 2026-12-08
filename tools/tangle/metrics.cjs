// Rigid-fit metrics shared by deterministic Tangle comparisons.
require('../../js/games/tangle/geometry.js');
const G=globalThis.TangleGeometry;
const center=p=>G.mul(p.reduce(G.add,[0,0,0]),1/p.length);
// Horn quaternion fit. Largest eigenvector via symmetric Jacobi sweeps.
function fit(a,b){
 const ca=center(a),cb=center(b),x=a.map(p=>G.sub(p,ca)),y=b.map(p=>G.sub(p,cb));
 const m=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>x.reduce((t,p,k)=>t+p[i]*y[k][j],0)));
 const [[xx,xy,xz],[yx,yy,yz],[zx,zy,zz]]=m;
 const n=[[xx+yy+zz,yz-zy,zx-xz,xy-yx],[yz-zy,xx-yy-zz,xy+yx,zx+xz],[zx-xz,xy+yx,-xx+yy-zz,yz+zy],[xy-yx,zx+xz,yz+zy,-xx-yy+zz]];
 const v=Array.from({length:4},(_,i)=>Array.from({length:4},(_,j)=>+(i===j)));
 for(let step=0;step<60;step++){
  let p=0,q=1;for(let i=0;i<4;i++)for(let j=i+1;j<4;j++)if(Math.abs(n[i][j])>Math.abs(n[p][q])){p=i;q=j;}
  if(Math.abs(n[p][q])<1e-12)break;
  const t=.5*Math.atan2(2*n[p][q],n[q][q]-n[p][p]),c=Math.cos(t),sn=Math.sin(t),pp=n[p][p],qq=n[q][q],pq=n[p][q];
  n[p][p]=c*c*pp-2*c*sn*pq+sn*sn*qq;n[q][q]=sn*sn*pp+2*c*sn*pq+c*c*qq;n[p][q]=n[q][p]=0;
  for(let i=0;i<4;i++){if(i!==p&&i!==q){const ip=n[i][p],iq=n[i][q];n[i][p]=n[p][i]=c*ip-sn*iq;n[i][q]=n[q][i]=sn*ip+c*iq;}const ip=v[i][p],iq=v[i][q];v[i][p]=c*ip-sn*iq;v[i][q]=sn*ip+c*iq;}
 }
 let k=0;for(let i=1;i<4;i++)if(n[i][i]>n[k][k])k=i;
 const w=v[0][k],u=[v[1][k],v[2][k],v[3][k]],rotate=p=>G.add(p,G.add(G.mul(G.cross(u,p),2*w),G.mul(G.cross(u,G.cross(u,p)),2)));
 return {globalRotation:2*Math.acos(Math.min(1,Math.abs(w))),alignedRMS:Math.sqrt(x.reduce((sum,p,i)=>sum+G.length(G.sub(rotate(p),y[i]))**2,0)/x.length)};
}

module.exports={fit};
