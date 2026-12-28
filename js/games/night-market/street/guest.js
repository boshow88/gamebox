// I1 guests: two visitors for the pavement, decoration only. A lop-eared dog takes a paper
// bag over a counter; a hare bends over the ring-toss prizes. They have no collision box, no
// tape and no glow, and every vertex and shadow stays outside the kerb (1.95 m).
//   g.place(side,0);                                   // the same side as the stall
//   I1Guest.draw(g, I1Guest.mount('rings'));           // or any {who,x,z,turn,front}
// Colour and light are in the vertices. The shadow reuses the pavement's own 'tiles' tile, so
// nothing is added to the shared atlas.
// Editable source: docs/night-market/models/i1-guest-pair.blend (branch night-market-i1) (i1-guest-export.py).
const I1Guest=(()=>{
    const KERB=1.95, PAVEMENT=.081, TILE=2.98;
    // One wardrobe for both. Muted cloth: gold, teal glow and barrier red belong to the game.
    const outfits={
        olive:{Coat:'7f8a5e',Sleeve:'7f8a5e',Hem:'646d4a',Pants:'3c3d5e',Scarf:'d8b49a',Tote:'d8c9b0',ToteTrim:'8a7690'},
        mauve:{Coat:'a487a2',Sleeve:'a487a2',Hem:'856a86',Pants:'3d4567',Scarf:'ecd2ae',Tote:'d2bf9f',ToteTrim:'6d7a78'},
        denim:{Coat:'566c94',Sleeve:'566c94',Hem:'43557a',Pants:'54475a',Scarf:'b39aa9',Tote:'d8c9b0',ToteTrim:'7c6a74'},
        vest:{Coat:'7c6068',Sleeve:'d3c2ad',Hem:'644b55',Pants:'43506a',Scarf:'8fa095',Tote:'b9aebd',ToteTrim:'6b5a70'}
    };
    const necks=['hood','scarf','none'];
    const wear={dog:{outfit:'olive',neck:'hood',tote:false},hare:{outfit:'mauve',neck:'scarf',tote:true}};
    // Where each stands. x is measured from the stall's front line (NightShops type.front),
    // z along the 6 m frontage. turn: 0 faces the stall squarely, positive turns the face
    // towards the oncoming runner, so the pose is read from the side while approaching.
    const mounts={
        'cutlet-shop':{who:'dog',back:.30,z:2.45,turn:.30},
        rings:{who:'hare',back:.30,z:1.62,turn:.46}
    };
    const fronts={'cutlet-shop':'squid',rings:'rings'};
    function mount(shop,front=NightShops.types[fronts[shop]].front){
        const {who,back,z,turn}=mounts[shop];
        return {who,x:front-back,z,turn,front};
    }
    // Local u right, h up, d forward. d runs into the stall (+x), -u is the runner's side (-z).
    function frame({x,z,turn=0}){
        const co=Math.cos(turn), si=Math.sin(turn);
        return (u,h,d)=>[x+co*d+si*u,PAVEMENT+h,z+co*u-si*d];
    }
    // Names of the mesh parts one guest is drawn from.
    function parts({who,neck,tote,far}){
        if(far) return tote?['Far','FarTote']:['Far'];
        return ['Base',...(who==='dog'?['Bag']:[]),...(neck==='hood'?['Hood']:neck==='scarf'?['Scarf']:[]),...(tote?['Tote']:[])];
    }
    function dress(who,options){return {who,far:false,shadow:true,...wear[who],...options};}
    // The pavement again, darker round the soles. A grid so it can stop at the kerb and at the
    // stall, and break where the tile picture repeats (every 2 m).
    function shade(g,p,at,who,far){
        const feet=['FootL','FootR'].map(k=>p(...I1GuestPair.guests[who].anchors[k]));
        const cx=(feet[0][0]+feet[1][0])/2, cz=(feet[0][2]+feet[1][2])/2;
        const x0=KERB+.01, x1=Math.min(cx+.42,(at.front??9)-.04), z0=cz-.44, z1=cz+.44, nx=far?3:8, nz=far?4:12;
        const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
        const dark=(x,z)=>{
            let s=1-.34*(1-ease((Math.hypot((x-cx-.05)/.34,(z-cz)/.40)-.25)/.72));
            for(const [fx,,fz] of feet) s*=1-.40*(1-ease((Math.hypot((x-fx)/.17,(z-fz)/.13)-.45)/.75));
            return 1-(1-s)*ease((x-KERB-.015)/.10);       // gone before the kerb
        };
        const zs=Array.from({length:nz+1},(_,i)=>z0+(z1-z0)*i/nz);
        for(let cut=Math.ceil(z0/2)*2;cut<z1;cut+=2) if(!zs.includes(cut)) zs.push(cut);
        zs.sort((a,b)=>a-b);
        for(let j=0;j<zs.length-1;j++){
            const row=Math.floor((zs[j]+zs[j+1])/4)*2;
            const at=(i,z)=>{
                const x=x0+(x1-x0)*i/nx, v=[x,PAVEMENT+.0015,z,dark(x,z)];
                v.uv=[(x-KERB)/TILE,(z-row)/2];
                return v;
            };
            for(let i=0;i<nx;i++) g.face(at(i,zs[j]),at(i+1,zs[j]),at(i+1,zs[j+1]),at(i,zs[j+1]),'ecc1b9','tiles',0);
        }
    }
    // at: {who,x,z,turn,front}. Options: outfit (name or roles), neck, tote, far, shadow.
    function draw(g,at,options={}){
        const look=dress(at.who,options), p=frame(at), start=g.opaqueCount();
        const clothes=typeof look.outfit==='string'?outfits[look.outfit]:look.outfit;
        if(look.shadow) shade(g,p,at,at.who,look.far);
        for(const name of parts(look)){
            const mesh=I1GuestPair.guests[at.who].parts[name], {points,faces}=NightGeometry.readMesh(mesh);
            const verts=points.map(v=>{const q=p(...v.xyz);q[3]=v.light;return q;});
            for(const [a,b,c] of faces){
                const [role,color]=mesh.materials[points[a].slot];
                g.face(verts[a],verts[b],verts[c],null,clothes[role]??color,null,0);
            }
        }
        return (g.opaqueCount()-start)/3;
    }
    return {KERB,outfits,necks,wear,mounts,mount,frame,parts,dress,draw,guests:I1GuestPair.guests,meta:I1GuestPair.meta};
})();
if(typeof module!=='undefined') module.exports=I1Guest;
