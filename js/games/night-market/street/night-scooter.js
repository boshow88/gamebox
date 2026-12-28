// B1 Taiwanese scooter. Places the mesh exported from docs/night-market/models/scooter.blend
// (assets/models/scooter.js) into a NightGeometry, in road metres: X right, Y up, +Z forward.
// The model origin is the ground point at the middle of its rear end; length runs to +Z.
// Collision stays with the game's own boxes (hitbox below), never the mesh bounds.
const NightScooter=(()=>{
    const model=typeof NightScooterModel!=='undefined' ? NightScooterModel
        : require('../assets/models/scooter.js');
    const paints={yellow:'f2b437',cream:'eee0c0',red:'cf4a3f',blue:'7192d6',grey:'9d98ab'};
    const parts=Object.keys(model.parts);
    const geometry=typeof NightGeometry!=='undefined' ? NightGeometry : require('./night-geometry.js');
    // A placement is the world position of the model origin, a yaw about Y and a ground height
    // (0 on the road, .08 on the sidewalk). yaw=0 shows the tail to the runner.
    function placeAt(x,near,facing=1,y=0){
        return facing>0 ? {x,z:near,yaw:0,y} : {x,z:near+model.meta.length,yaw:Math.PI,y};
    }
    function transform({x=0,z=0,yaw=0,y=0}){
        const c=Math.cos(yaw), s=Math.sin(yaw);
        return ([u,h,d])=>[x+c*u+s*d,y+h,z-s*u+c*d];
    }
    function anchor(name,place){
        const local=model.anchors[name];
        if(!local) throw Error('Unknown scooter anchor '+name);
        return transform(place)(local);
    }
    // Soft contact shadow on the ground, same fan as NightGeometry.contact but rotatable.
    function shadow(g,place){
        if(!g.illustrated) return;
        const to=transform(place), [cx,,cz]=model.anchors.Shadow;
        const point=a=>{const v=to([cx+.37*Math.cos(a),.004,cz+.74*Math.sin(a)]);v[3]=1;return v;};
        const centre=to([cx,.004,cz]);
        centre[3]=.41;
        for(let i=0;i<14;i++) g.face(centre,point(i*Math.PI/7),point((i+1)*Math.PI/7),null,
            place.y>.04?'79505d':'302852',null,0);
    }
    // options.parts: {Wheels:false,...} hides a part. options.paint: key of paints or a hex.
    function draw(g,place,options={}){
        const start=g.opaqueCount(), to=transform(place);
        const paint=paints[options.paint]??options.paint??paints.yellow;
        g.place(1,0);   // never mirror: the plate and the right-hand exhaust must stay put
        if(options.shadow!==false) shadow(g,place);
        for(const name of parts){
            if(options.parts?.[name]===false) continue;
            const part=model.parts[name], {points,faces}=geometry.readMesh(part);
            const verts=points.map(pt=>{const v=to(pt.xyz);v[3]=pt.light;return v;});
            for(const [a,b,c] of faces){
                const [role,color]=part.materials[points[a].slot];
                g.face(verts[a],verts[b],verts[c],null,role==='Paint'?paint:color,null,0);
            }
        }
        return (g.opaqueCount()-start)/3;
    }
    // Game footprint (see road-assets.md): 0.80 x 1.50, judged 0.30 shorter at each end.
    function hitbox(lane,near,kind='scooter'){
        const {width,length,jumpTrim,jumpFeet,riderFeet}=model.meta;
        return {x0:lane-width/2,x1:lane+width/2,z0:near+jumpTrim,z1:near+length-jumpTrim,
            near,far:near+length,feet:kind==='rider'?riderFeet:jumpFeet};
    }
    return {model,paints,parts,placeAt,transform,anchor,draw,hitbox};
})();
if(typeof module!=='undefined') module.exports=NightScooter;
