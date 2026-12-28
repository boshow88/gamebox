// Vertices use the same metres and +Z travel direction as NightStreet.
// Quads carry local edge coordinates for the ink stroke and a separate UV for the paint.
const NightGeometry = (uv, illustrated=false, distant=false) => {
    // The street kit writes hundreds of thousands of vertices while the page starts, so they go
    // straight into growing Float32Arrays (11 floats each) instead of boxed number lists.
    const stream=()=>({list:new Float32Array(11*768),used:0});
    const data=stream(), glows=stream(), cache=new Map();
    const quadOrder=[0,1,2,0,2,3], firstHalf=[0,1,2], secondHalf=[0,2,3], plain=[-1,-1,-1,-1];
    const ink='351f38';
    let side=1, origin=0;
    function place(s,z) { side=s; origin=z; }
    function color(hex) {
        if(!cache.has(hex)) cache.set(hex,[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255));
        return cache.get(hex);
    }
    function face(a,b,c,d,hex,texture=null,line=.82,shade=1,flip=false) {
        const out=texture==='halo'?glows:data;
        const baseColor=color(hex);
        const tex=texture ? uv[texture] : plain;
        const verts=[a,b,c,d];
        // The poles of a lathed profile need one triangle, not a collapsed quad.
        const same=(p,q)=>p[0]===q[0] && p[1]===q[1] && p[2]===q[2];
        let indices=d ? quadOrder : firstHalf;
        if(illustrated && d) {
            if(same(a,b)) indices=secondHalf;
            else if(same(c,d)) indices=firstHalf;
        }
        if(out.used+66>out.list.length){
            const wider=new Float32Array(out.list.length*2);
            wider.set(out.list);
            out.list=wider;
        }
        const list=out.list;
        let at=out.used;
        for(const i of indices){
            const p=verts[i], u=+(i===1||i===2), v=+(i>1);
            const s=shade*(p[3]??1);
            const rgb=p.tint?color(p.tint):baseColor; // e.g. a headlight fading to the road colour
            list[at]=p[0]*side; list[at+1]=p[1]; list[at+2]=origin+p[2];
            list[at+3]=rgb[0]*s; list[at+4]=rgb[1]*s; list[at+5]=rgb[2]*s;
            // UVs supplied per vertex wrap the artwork onto a shaped surface.
            if (p.uv) {
                list[at+6]=tex[0]+(tex[2]-tex[0])*p.uv[0]; list[at+7]=tex[1]+(tex[3]-tex[1])*p.uv[1];
                list[at+8]=list[at+9]=list[at+10]=0;
            }
            // Curved untextured faces use the UV and edge channels for their normal.
            else if (line < 0) {
                list[at+6]=list[at+7]=-1;
                list[at+8]=p[4]*side; list[at+9]=p[5]; list[at+10]=-2+p[6];
            } else {
                list[at+6]=tex[flip ? 2-u*2 : u*2]; list[at+7]=tex[1]+(tex[3]-tex[1])*(p[7]??v);
                list[at+8]=u; list[at+9]=v; list[at+10]=line;
            }
            at+=11;
        }
        out.used=at;
    }
    function box(x,y,z,w,h,l,hex,tex=null,line=.7) {
        const a=[x,y,z], b=[x+w,y,z], c=[x+w,y+h,z], d=[x,y+h,z];
        const e=[x,y,z+l], f=[x+w,y,z+l], g=[x+w,y+h,z+l], k=[x,y+h,z+l];
        // The viewer always looks from the near end of the street.
        face(d,c,b,a,hex,tex,line,.96,side<0);
        face(d,k,e,a,hex,tex,line,side>0 ? .89:.84);
        face(c,g,f,b,hex,null,line,.72);
        face(k,g,c,d,hex,null,line,1.09);
        face(a,b,f,e,hex,null,line,.58);
    }
    function panel(x,y,z,w,h,texture,tint='ffffff',line=1) {
        face([x,y+h,z],[x+w,y+h,z],[x+w,y,z],[x,y,z],tint,texture,line,1,side<0);
    }
    function wall(x,y,z,w,h,texture,tint='ffffff',line=.8) {
        face([x,y+h,z],[x,y+h,z+w],[x,y,z+w],[x,y,z],tint,texture,line,1,side>0);
    }
    function halo(x,y,z,r) { panel(x-r,y-r,z,r*2,r*2,'halo','ffffff',0); }
    // Profiles are [height, radius, optional colour, brightness]. One silhouette
    // per object, with hand-set bands of light for glazed bowls and metal rims.
    function lathe(x,y,z,rx,ry,rz,profile,hex,n=12,texture=null) {
        // Distant street kits share the profile heights and use fewer slices.
        if(distant && texture!=='metal')n=Math.min(n,6);
        function point(i,j) {
            const a=2*Math.PI*i/n, [h,r,,light=1]=profile[j];
            const s=Math.sin(a), co=Math.cos(a);
            let shade=(.86-.14*co-.09*s+(Math.abs(co+.53)<.15 ? .1:0))*light;
            if (texture==='metal') shade=[1,.76,.94,1.27,1.3,.82,.67,.91,1,.73,.99,1.12][i%12]*light;
            if(illustrated) {
                // Broad, cool reflections only on steel. Porcelain and clay stay diffuse.
                shade=(.89-.065*co-.052*s)*light;
                if (texture==='metal') shade=[.78,.73,.72,.75,.83,.88,.84,.78,.74,.78,.84,.88,
                    .75,.83,1.14,.95,.74,.65,.84,.95,.83,.77,.79,.8][i%24]*light;
            }
            if (texture==='lamp') shade=1.11-.21*Math.abs(co);
            return [x+rx*r*co,y+h*ry,z+rz*r*s,shade,r*co,h,r*s,(1-h)/2];
        }
        for(let j=0;j<profile.length-1;j++) for(let i=0;i<n;i++)
            face(point(i,j+1),point(i+1,j+1),point(i+1,j),point(i,j),
                profile[j][2]||hex,texture==='lamp'?'lamp':null,texture==='round'?-1:0);
    }
    const sphere=[[-1,0,null,.54],[-.77,.68,null,.65],[-.28,.98,null,.88],[.35,.97],[.8,.67,null,1.09],[1,0]];
    const bead=[[-1,0,null,.61],[-.2,.96,null,.86],[.55,.86],[1,0]];
    function ball(x,y,z,rx,ry,rz,hex,n=10) {
        lathe(x,y,z,rx,ry,rz,n<9||distant?bead:sphere,hex,n,n>=9&&!distant?'round':null);
    }
    function drum(x,y,z,r,h,hex,n=12) {
        lathe(x,y,z,r,h,r,[[0,1,null,.8],[1,1],[1,0]],hex,n);
    }
    function stick(a,b,r,hex,n=6) {
        if(distant)n=Math.min(n,5);
        const [x,y,z]=a, dx=b[0]-x,dy=b[1]-y,dz=b[2]-z;
        const len=Math.hypot(dx,dy,dz), hor=Math.hypot(dx,dz);
        if(!len)return;
        const u=hor?[-dz/hor,0,dx/hor]:[1,0,0];
        const v=[dy*u[2]/len,(dz*u[0]-dx*u[2])/len,-dy*u[0]/len];
        function edge(p,i){
            const t=i*Math.PI*2/n, co=r*Math.cos(t), si=r*Math.sin(t);
            return [p[0]+u[0]*co+v[0]*si,p[1]+v[1]*si,p[2]+u[2]*co+v[2]*si,.88+.2*Math.cos(t)];
        }
        for(let i=0;i<n;i++)face(edge(a,i),edge(a,i+1),edge(b,i+1),edge(b,i),hex,null,0);
    }
    function lantern(x,y,z,r,drop) {
        stick([x,y+r,z],[x,y+drop,z],.013,ink);
        drum(x,y+r*.91,z,r*.6,r*.35,'573041',8);
        drum(x,y-r*1.22,z,r*.55,r*.3,'77302d',8);
        drum(x,y-r*1.65,z,r*.15,r*.44,'ffb339',6);
        lathe(x,y,z,r,r,r,[[-1,.58],[-.73,.87],[0,1.05],[.73,.87],[1,.58]],'ffffff',14,'lamp');
        halo(x,y,z-1.12*r,r*2.3);
    }
    // A small oval under a prop anchors it to a ledge. Interpolate the
    // centre and edge colours on the same opaque mesh, without an alpha pass.
    function contact(x,y,z,rx,rz,tint,edge=1) {
        if(!illustrated) return;
        const point=a=>[x+rx*Math.cos(a),y,z+rz*Math.sin(a),edge];
        for(let i=0;i<12;i++)
            face([x,y,z,.41],point(i*Math.PI/6),point((i+1)*Math.PI/6),null,tint,null,0);
    }
    function finish() {
        const vertices=new Float32Array(data.used+glows.used);
        vertices.set(data.list.subarray(0,data.used));
        vertices.set(glows.list.subarray(0,glows.used),data.used);
        return {vertices,solid:data.used/11,count:vertices.length/11};
    }
    return {illustrated,contact,place,box,face,panel,wall,halo,ball,stick,drum,lathe,lantern,finish,ink,opaqueCount:()=>data.used/11};
};
// Every mesh the Blender scripts export is read here. One record per vertex, little-endian, base64:
//   int16 x, y, z in tenths of a millimetre · uint8 light · then what the exporter added: two uint8
//   for a place in the texture (uv), or three int8 for a direction (normal) · uint8 material
// and three uint16 per triangle. part: {points,triangles}. full: the light value that means 1.
// → {points:[{xyz,light,slot,uv?,normal?}],faces:[[a,b,c]]}, read once per part. slot is the number of
// the material in part.materials; a face takes the one of its first corner.
NightGeometry.bytes=text=>typeof atob==='function'?Uint8Array.from(atob(text),c=>c.charCodeAt(0)):new Uint8Array(Buffer.from(text,'base64'));
NightGeometry.readMesh=(()=>{
    const read=new WeakMap();
    return (part,{full=200,uv=false,normal=false}={})=>{
        if(!read.has(part)){
            const data=new DataView(NightGeometry.bytes(part.points).buffer), index=new DataView(NightGeometry.bytes(part.triangles).buffer);
            const last=uv?9:normal?10:7, points=[], faces=[];
            for(let i=0;i<data.byteLength;i+=last+1){
                const p={xyz:[0,2,4].map(j=>data.getInt16(i+j,true)/10000),light:data.getUint8(i+6)/full,slot:data.getUint8(i+last)};
                if(uv)p.uv=[data.getUint8(i+7)/255,data.getUint8(i+8)/255];
                if(normal)p.normal=[7,8,9].map(j=>data.getInt8(i+j)/127);
                points.push(p);
            }
            for(let i=0;i<index.byteLength;i+=6)faces.push([0,2,4].map(j=>index.getUint16(i+j,true)));
            read.set(part,{points,faces});
        }
        return read.get(part);
    };
})();
if (typeof module!=='undefined') module.exports=NightGeometry;
