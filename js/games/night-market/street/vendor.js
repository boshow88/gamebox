// I1 vendor: the ring-toss stall's own shopkeeper, a Formosan black bear in a short apron.
// A drop-in for the shiba in night-rings.js: same mount (NightRings.layout().vendor), same
// local frame (u right, h up, d forward; origin at the head centre). Colour and light are
// in the vertices, so it needs no tile in the shared atlas.
//   NightRings.draw(g, F, B, {parts:{vendor:false}});
//   I1Vendor.draw(g, NightRings.layout(F, B));
// Editable source: docs/night-market/models/i1-vendor-bear.blend (branch night-market-i1) (i1-vendor-export.py).
const I1Vendor=(()=>{
    // Materials a shop may recolour. Everything else belongs to the bear.
    const outfits={
        teal:{Apron:'2f8577',Trim:'f3e2b6',Strap:'4fa58f'},
        plum:{Apron:'7a4a7e',Trim:'f6dcc0',Strap:'a06d9c'},
        indigo:{Apron:'3f5590',Trim:'f3e2b6',Strap:'6a80b8'}
    };
    const lighting=(typeof NightLook!=='undefined'?NightLook:require('./night-look.js')).shopLight;
    // yaw follows the shopkeeper convention in night-shops.js: forward is (-sin, -cos).
    function frame({x,y,z,yaw}){
        const co=Math.cos(yaw), si=Math.sin(yaw);
        return (u,h,d)=>[x+co*u-si*d,y+h,z-si*u-co*d];
    }
    function part(g,p,name,clothes={},light=lighting){
        const mesh=I1VendorBear.parts[name], {points,faces}=NightGeometry.readMesh(mesh);
        const levels=['clear','legacy'].includes(light)&&mesh[light]?NightGeometry.bytes(mesh[light]):null;
        const verts=points.map((v,i)=>{const q=p(...v.xyz);q[3]=levels?levels[i]/200:v.light;return q;});
        for(const [a,b,c] of faces){
            const [role,color]=mesh.materials[points[a].slot];
            g.face(verts[a],verts[b],verts[c],null,clothes[role]??color,null,0);
        }
    }
    // Soft contact shadows on the cashier top, clipped to its edges. The counter itself stays
    // as drawn by night-rings.js; tint and 1.09 are its own colour and top-face light.
    const waist={u:0,d:0,ru:.405,rd:.29,spread:.15,dark:.5,lift:.0025};
    function contact(g,p,area,{u,d,ru,rd,spread,dark,lift},under,tint='ffca82'){
        const n=20;
        const at=(i,k,shade)=>{
            const a=2*Math.PI*i/n, lu=u+(ru+k)*Math.sin(a), ld=d+(rd+k)*Math.cos(a), [x,,z]=p(lu,0,ld);
            return [Math.min(area.x1,Math.max(area.x0,x)),area.top+lift,Math.min(area.z1,Math.max(area.z0,z)),
                1.09*shade*(under?fall(under,lu,ld):1)];
        };
        for(let i=0;i<n;i++)
            g.face(at(i,0,dark),at(i+1,0,dark),at(i+1,spread,1),at(i,spread,1),tint,null,0);
    }
    // Shade of one contact at a point, so an overlapping one can darken it instead of hiding it.
    function fall({u,d,ru,rd,spread,dark},lu,ld){
        const r=Math.hypot((lu-u)/ru,(ld-d)/rd), away=(r-1)*(ru+rd)/2/spread;
        return dark+(1-dark)*Math.min(1,Math.max(0,away));
    }
    // layout: NightRings.layout(front, back). Options: outfit (name or {Apron,Trim,Strap}),
    // basket (false leaves the hand free for another prop), far (one light figure).
    function draw(g,layout,{outfit='teal',basket=true,far=false,light=lighting}={}){
        const p=frame(layout.vendor), clothes=typeof outfit==='string'?outfits[outfit]:outfit;
        const start=g.opaqueCount();
        if(far) part(g,p,'Far',clothes);
        else {
            const c=layout.cashier;
            const area={x0:c.x0-.05,x1:c.x1,z0:c.z0-.05,z1:c.z1,top:c.top+.05};
            contact(g,p,area,waist);
            part(g,p,'Body',clothes,light);
            part(g,p,'Arms',clothes);
            if(basket){
                const [u,,d]=I1VendorBear.anchors.Basket;
                contact(g,p,area,{u,d,ru:.128,rd:.128,spread:.085,dark:.5,lift:.004},waist);
                part(g,p,'Basket',clothes);
            }
        }
        return (g.opaqueCount()-start)/3;
    }
    return {outfits,frame,draw,anchors:I1VendorBear.anchors,meta:I1VendorBear.meta};
})();
if(typeof module!=='undefined') module.exports=I1Vendor;
