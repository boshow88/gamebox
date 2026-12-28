// S1 雞排 (fried chicken cutlet stall), ID cutlet-shop. A procedural shop for the painted street,
// drawn with the same NightGeometry tools and local frame as night-shops.js: metres, +x from the
// road into the lot, +z along the street, y up. Mirrored to the left side by NightGeometry.place.
// It stands in the charcoal grill's footprint (shop-modules.js: squid, front 2.59 m, depths
// 1.5 / 1.7 / 1.9 m), as the art spec asks. Counter, fryer, hood, drain rack, warming case, bags
// and signs hang off the front plane; the back wall and prep bench hang off the back plane.
// The roadside stall is cutlet-shop; the run's collectible snack keeps the separate ID cutlet,
// its gold ring and star. Nothing here uses those.
// This file is the editable source: change SPEC for sizes, the draw functions for shape.
const NightCutlet=(()=>{
    const SPEC={
        id:'cutlet-shop', name:'雞排', start:.42, length:3.90,       // along the street, as the grill cart
        counter:{height:.93, top:.07, depth:.56},                    // stainless top at 1.00 m
        fryer:{x0:.06, x1:.54, z0:1.02, z1:1.86, rim:.10, oil:.035}, // sunk into the counter, rim 1.10 m
        hood:{y0:2.48, y1:2.72, chimney:{x:.36, r:.065, top:3.92}},  // exhaust over the fryer, pipe through the awning
        rack:{x0:.08, x1:.50, z0:1.94, z1:2.44, top:1.075},          // 瀝油架 beside the fryer, under the tongs
        glass:{x0:.05, x1:.53, z0:2.86, z1:3.92, top:1.66, shelf:1.33},  // 保溫櫃 on the counter
        bags:{z0:3.98, z1:4.24},
        awning:{lip:2.98, rise:.64, over:.22, drop:.22, end:.15},     // quarter-round, front lip at front − 0.22
        sign:{x:-.12, w:1.20, y0:3.50, y1:4.04, z:.21, legs:[.18,.52]},  // crest lightbox facing the runner
        vendor:{x:.918, y:1.826, z:2.62, yaw:.87},                   // same head height as the grill cook
        cutlet:{rx:.13, rz:.095, h:.022}
    };
    const PARTS={sign:'招牌',vendor:'攤主',fryer:'油鍋與排煙罩',rack:'瀝油架與夾子',glass:'保溫櫃',bags:'紙袋與調味',notice:'告示與價目',lights:'燈',decor:'盆栽與九層塔'};
    const steel='d6d0d3', dark='452537';

    // Everything the tests and the preview need to know about one placement.
    function layout(F,B){
        const {counter,fryer,hood,rack,glass,bags,sign,vendor,awning,start,length}=SPEC;
        const top=counter.height+counter.top;
        const ax0=F-awning.over, ax1=B+.02;
        // Tongs: the Grill pose holds them from the right paw; the tip is where the cutlet hangs.
        const co=Math.cos(vendor.yaw), si=Math.sin(vendor.yaw);
        const head=[F+vendor.x,vendor.y,vendor.z];
        const local=(u,h,d)=>[head[0]+co*u-si*d,head[1]+h,head[2]-si*u-co*d];
        return {front:F,back:B,depth:B-F,counterTop:top,start,end:start+length,
            fryer:{x0:F+fryer.x0,x1:F+fryer.x1,z0:fryer.z0,z1:fryer.z1,rim:top+fryer.rim,oil:top+fryer.rim-fryer.oil},
            hood:{x0:F+.01,x1:F+.63,z0:fryer.z0-.05,z1:fryer.z1+.05,y0:hood.y0,y1:hood.y1,
                chimney:[F+hood.chimney.x,(fryer.z0+fryer.z1)/2],chimneyTop:hood.chimney.top},
            rack:{x0:F+rack.x0,x1:F+rack.x1,z0:rack.z0,z1:rack.z1,top:rack.top},
            glass:{x0:F+glass.x0,x1:F+glass.x1,z0:glass.z0,z1:glass.z1,top:glass.top,shelf:glass.shelf,base:top+.04},
            bags:{x0:F+.08,x1:F+.50,z0:bags.z0,z1:bags.z1},
            awning:{x0:ax0,x1:ax1,lip:awning.lip,crown:awning.lip+awning.rise,z0:start-awning.end,z1:start+length+awning.end,
                y:x=>awning.lip+awning.rise*Math.sin(Math.acos(Math.min(1,Math.max(0,(ax1-x)/(ax1-ax0)))))},
            sign:{x0:F+sign.x,x1:F+sign.x+sign.w,y0:sign.y0,y1:sign.y1,z:sign.z},
            vendor:{x:head[0],y:head[1],z:head[2],yaw:vendor.yaw},
            hand:local(-.274,-.401,.465), tip:local(.048,-.518,.773)};
    }

    // A grey pass uses the same geometry, so the silhouette is checked before colour.
    function grey(hex){
        const [r,g,b]=[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255);
        const v=.5+.42*(.299*r+.587*g+.114*b);
        return [v*.97,v*.99,v*1.04].map(c=>Math.round(Math.min(1,c)*255).toString(16).padStart(2,'0')).join('');
    }
    function blocky(g){
        const C=grey;
        return {...g,
            box:(x,y,z,w,h,l,hex,tex,line)=>g.box(x,y,z,w,h,l,C(hex),null,line),
            face:(a,b,c,d,hex,tex,line,shade,flip)=>tex==='halo'?undefined:g.face(a,b,c,d,C(hex),null,line,shade,flip),
            panel:(x,y,z,w,h,tex,tint='ffffff')=>g.panel(x,y,z,w,h,null,C(tint)),
            wall:(x,y,z,w,h,tex,tint='ffffff')=>g.wall(x,y,z,w,h,null,C(tint)),
            ball:(x,y,z,rx,ry,rz,hex,n)=>g.ball(x,y,z,rx,ry,rz,C(hex),n),
            drum:(x,y,z,r,h,hex,n)=>g.drum(x,y,z,r,h,C(hex),n),
            stick:(a,b,r,hex,n)=>g.stick(a,b,r,C(hex),n),
            lathe:(x,y,z,rx,ry,rz,profile,hex,n,tex)=>g.lathe(x,y,z,rx,ry,rz,
                profile.map(([h,r,c,l])=>[h,r,c&&C(c),l]),C(hex),n,tex==='lamp'?null:tex),
            contact:(x,y,z,rx,rz,tint,edge)=>g.contact(x,y,z,rx,rz,C(tint),edge),
            halo(){}, lantern(){}, grey:true};
    }
    // The approved whitebox it stands in for (shop-modules.js squid), drawn as the "before".
    function original(g,F,B){
        const hex=t=>[t*1.07-.05,t*1.01,t*.91+.088].map(c=>Math.round(Math.max(0,Math.min(1,c))*255)
            .toString(16).padStart(2,'0')).join('');
        // The cart's own roller shutter duplicates the backdrop drawn by NightBlock.
        const shutter=x=>x>=5.2 || x===4.52;
        const w={point:(x,y,z)=>[x,y,z],
            face:(a,b,c,d,t)=>g.face(a,b,c,d,hex(t),null,.7),
            box:(x,y,z,ww,h,l,t=.85)=>{if(!shutter(x)) g.box(x,y,z,ww,h,l,hex(t),null,.7);},
            ball:(x,y,z,rx,ry,rz,t,n=8)=>g.ball(x,y,z,rx,ry,rz,hex(t),n>=8?10:8)};
        // whitebox.js roof(): the sloped awning, eight panels with a hem.
        w.roof=(x,z,length,top,depth=1.86)=>{
            const eave=top-.46;
            for(let i=0;i<8;i++){
                const z0=z+i*length/8, z1=z+(i+1)*length/8, tone=i%2?.97:.79;
                const a=[x,eave,z0], b=[x+depth,top,z0], c=[x+depth,top,z1], d=[x,eave,z1];
                w.face(a,b,c,d,tone);
                w.face(a,[x,eave-.12,z0],[x,eave-.12,z1],d,tone*.68);
                w.face([x,eave-.12,z0],[x,eave-.12,z1],[x,eave-.21,(z0+z1)/2],null,tone*.68);
                if(!i) w.face(a,b,[x+depth,eave,z0],null,.83);
            }
            w.box(x,eave-.03,z,.09,.03,length,.8);
        };
        NightShops.types.squid.draw(w,F,B);
    }

    // One fried cutlet: a thin, lumpy slab. c is the centre, U and V span the slab, the
    // normal points to the crumb side. The crumb tile wraps the top; edges are darker.
    function cutlet(G,c,U,V,seed=0,s=1){
        const {rx,rz,h}=SPEC.cutlet, n=12;
        const N=[U[1]*V[2]-U[2]*V[1],U[2]*V[0]-U[0]*V[2],U[0]*V[1]-U[1]*V[0]];
        const at=(t,k,lift)=>{
            const r=(1+.07*Math.sin(3*t+seed)+.04*Math.sin(5*t+2*seed))*k;
            return [0,1,2].map(i=>c[i]+N[i]*lift+U[i]*rx*s*r*Math.cos(t)+V[i]*rz*s*r*Math.sin(t));
        };
        const top=[], bottom=[];
        for(let i=0;i<=n;i++){
            const t=2*Math.PI*i/n, r=1+.07*Math.sin(3*t+seed)+.04*Math.sin(5*t+2*seed);
            const p=[...at(t,1,h*s/2),1.04];
            p.uv=[.5+.46*r*Math.cos(t)/1.11,.5+.46*r*Math.sin(t)/1.11];
            top.push(p);
            bottom.push([...at(t,.93,-h*s/2),.8]);
        }
        const mid=[...c.map((v,i)=>v+N[i]*h*s*.62),1.1]; mid.uv=[.5,.5];
        const crumb=G.grey?'d8963a':'ffffff';
        for(let i=0;i<n;i++){
            G.face(mid,top[i],top[i+1],null,crumb,G.grey?null:'cutletCrumb',0);
            G.face(top[i],top[i+1],bottom[i+1],bottom[i],'c06c1e',null,0,.9);
            G.face([...c.map((v,k)=>v-N[k]*h*s/2),.7],bottom[i+1],bottom[i],null,'a65a1c',null,0);
        }
    }
    const unit=v=>{const l=Math.hypot(...v);return v.map(a=>a/l);};
    // A cutlet lying on a support at height y, turned by a about the vertical, tipped by b.
    function lying(G,x,y,z,a,b=0,seed=0){
        const U=unit([Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b)]);
        const V=[Math.sin(a),0,-Math.cos(a)];
        const N=[U[1]*V[2]-U[2]*V[1],U[2]*V[0]-U[0]*V[2],U[0]*V[1]-U[1]*V[0]];
        // Lift so the lowest point of this outline (same formula as cutlet()) touches the support.
        const {rx,rz,h}=SPEC.cutlet;
        let low=Infinity;
        for(let i=0;i<12;i++){
            const t=2*Math.PI*i/12, r=1+.07*Math.sin(3*t+seed)+.04*Math.sin(5*t+2*seed);
            for(const [k,lift] of [[1,h/2],[.93,-h/2]])
                low=Math.min(low,N[1]*lift+U[1]*rx*r*k*Math.cos(t)+V[1]*rz*r*k*Math.sin(t));
        }
        cutlet(G,[x,y-low,z],U,V,seed);
    }

    // Quarter-round (Dutch) awning: the profile rises from the front lip to the back wall.
    function awning(G,A,stripes){
        const segs=7, panels=12, P=(k,z)=>{
            const t=Math.PI/2*k/segs;
            return [A.x1-(A.x1-A.x0)*Math.cos(t),A.lip+(A.crown-A.lip)*Math.sin(t),z,.78+.3*Math.sin(t)];
        };
        for(let i=0;i<panels;i++){
            const a=A.z0+(A.z1-A.z0)*i/panels, b=A.z0+(A.z1-A.z0)*(i+1)/panels;
            for(let k=0;k<segs;k++) G.face(P(k,a),P(k,b),P(k+1,b),P(k+1,a),stripes[i%2],null,.35);
        }
        // Closed quarter-round ends, as on a shop awning, then the scalloped hem.
        for(const z of [A.z0,A.z1]) for(let k=0;k<segs;k++)
            G.face([A.x1,A.lip,z,.82],P(k,z),P(k+1,z),null,stripes[0],null,.3,.86);
        valance(G,'z',A.x0,A.z0,A.z1,A.lip,stripes);
        valance(G,'x',A.z0,A.x0,A.x1,A.lip,stripes);
    }
    // Scalloped cloth hanging from an edge. along 'z' runs on the road side, 'x' on the near end.
    function valance(G,along,fixed,a0,a1,top,stripes){
        const n=along==='z'?12:5, base=top-SPEC.awning.drop;
        const at=(t,y)=>along==='z'?[fixed,y,t]:[t,y,fixed];
        for(let i=0;i<n;i++){
            const a=a0+(a1-a0)*i/n, b=a0+(a1-a0)*(i+1)/n, tint=stripes[i%2];
            G.face(at(a,top),at(b,top),at(b,base),at(a,base),tint,null,.35,along==='z'?1:.86);
            const mid=(a+b)/2;
            for(let k=0;k<6;k++){
                const t0=Math.PI*k/6, t1=Math.PI*(k+1)/6;
                const p=t=>at(mid-(b-a)/2*Math.cos(t),base-.07*Math.sin(t));
                G.face(at(mid,base),p(t0),p(t1),null,tint,null,0,.8);
            }
        }
        G.box(...(along==='z'?[fixed-.012,top-.02,a0,.024,.03,a1-a0]:[a0,top-.02,fixed-.012,a1-a0,.03,.024]),'7a2d27');
    }
    // Glass reads as a faint warm sheen in the additive pass; the grey pass leaves it out.
    function glassPane(G,a,b,c,d){
        if(G.grey) return;
        const pts=[a,b,c,d].map(p=>{const v=[...p,1];v.uv=[.5,.2];return v;});
        G.face(...pts,'ffffff','halo',0);
    }

    function draw(g,F,B,recipe={}){
        const look=recipe.look??'paint';
        const parts={...Object.fromEntries(Object.keys(PARTS).map(k=>[k,true])),...recipe.parts};
        const L=layout(F,B), marks={};
        g.cutlet={layout:L,parts:marks};
        const mark=(name,fn)=>{const a=g.opaqueCount();fn();marks[name]=[a,g.opaqueCount()];};
        if(look==='original'){ mark('original',()=>original(g,F,B)); if(recipe.guides) guides(g,L); return; }
        const G=look==='block'?blocky(g):g;
        const {start,length,counter}=SPEC, end=start+length, top=L.counterTop;
        const stripes=recipe.stripes??['ac3742','ffdcaa'];
        // Front-anchored structure: mat, counter, posts and the awning.
        mark('structure',()=>{
            G.box(F-.025,.085,start-.04,B-F+.025,.012,length+.08,'5d3345');
            // Red-painted counter with cream rails, stainless top. Vertical boards like E.
            G.box(F,.095,start,counter.depth,counter.height-.095,length,'d8675c','wood');
            for(const y of [.13,counter.height-.07]) G.box(F-.019,y,start,.043,.055,length,'ffe6ac');
            for(let i=0;i<9;i++) G.box(F-.012,.19,start+.08+i*.43,.02,counter.height-.33,.035,'8f2f36');
            G.box(F-.065,counter.height,start,counter.depth+.13,counter.top,length,'d9d0cc');
            G.box(F-.07,counter.height-.012,start,.012,counter.top+.012,length,'b9b1b4');
            // Posts: front pair to the awning lip, back pair to the crown.
            const A=L.awning;
            for(const z of [start+.03,end-.10]){
                G.box(F+.04,top,z,.07,A.y(F+.075)-top,.07,'733530');
                G.box(B-.17,.10,z,.07,A.y(B-.135)-.10,.07,'733530');
            }
            if(parts.awning!==false) awning(G,A,stripes);
        });
        // Back-anchored: tiled wall, prep bench with marinated cutlets, oil tin and batter.
        mark('back',()=>{
            G.box(B-.10,.10,start,.10,L.awning.crown-.12,length,'f2dccb','ceramic');
            G.box(B-.47,.10,start+.13,.39,.87,length-.26,'995653','wood');
            G.box(B-.53,.97,start+.12,.49,.06,length-.24,'cdbfb8');
            G.box(B-.44,1.03,.78,.30,.05,.42,'e2dcd9');
            G.box(B-.43,1.08,.80,.28,.004,.38,'f3e2b8',null,0);
            for(let i=0;i<3;i++) G.ball(B-.29,1.05,1.25+i*.15,.07,.02,.055,'e8a9a0',8);
            G.box(B-.40,1.03,3.30,.26,.36,.26,'d8b04a');
            G.box(B-.30,1.39,3.38,.06,.04,.06,'c93628');
            G.box(B-.09,1.62,.62,.03,.03,length-.4,'733530');
        });
        if(parts.fryer) mark('fryer',()=>{
            fryer();
            hood();
        });
        function fryer(){
            const f=L.fryer;
            if(recipe.distant){
                G.box(f.x0,top,f.z0,f.x1-f.x0,f.rim-top,f.z1-f.z0,'bdb6b9');
                G.box(f.x0+.03,f.rim,f.z0+.04,.4,.01,.75,'cf8a2c');
                G.stick([f.x1-.10,f.rim+.12,f.z1-.21],[f.x1+.24,f.rim+.27,f.z1-.21],.025,dark,4);
                return;
            }
            // Stainless well set into the counter, oil below the rim, two baskets.
            // Hollow well: four walls with a rolled rim, so the oil shows from the road.
            const wall=.025, h=f.rim-top+.02;
            for(const [x,z,w,l] of [[f.x0,f.z0,wall,f.z1-f.z0],[f.x1-wall,f.z0,wall,f.z1-f.z0],
                [f.x0,f.z0,f.x1-f.x0,wall],[f.x0,f.z1-wall,f.x1-f.x0,wall]]){
                G.box(x,top-.02,z,w,h,l,'bdb6b9');
                G.box(x-.006,f.rim-.008,z-.006,w+.012,.012,l+.012,'efeae8',null,.3);
            }
            G.face([f.x0+wall,f.oil,f.z0+wall],[f.x1-wall,f.oil,f.z0+wall],[f.x1-wall,f.oil,f.z1-wall],[f.x0+wall,f.oil,f.z1-wall],'cf8a2c',null,0,1.08);
            for(const [dx,dz,r] of [[.14,.22,.03],[.3,.5,.022],[.2,.66,.026],[.36,.3,.018],[.1,.45,.02],[.27,.12,.024]])
                G.ball(f.x0+dx,f.oil,f.z0+dz,r,.006,r,'f6cf72',7);
            const zm=(f.z0+f.z1)/2;
            // Submerged basket: rim and handle toward the cook.
            G.box(f.x0+.06,f.oil-.005,f.z0+.06,f.x1-f.x0-.12,.02,zm-f.z0-.09,'59545c',null,.4);
            G.stick([f.x1-.06,f.oil+.01,(f.z0+zm)/2],[f.x1+.22,f.rim+.13,(f.z0+zm)/2],.012,'8c8790',5);
            G.stick([f.x1+.14,f.rim+.09,(f.z0+zm)/2],[f.x1+.25,f.rim+.145,(f.z0+zm)/2],.022,'2c2630',6);
            // Lifted basket hooked on the back rim, draining one cutlet back into the oil.
            const bx0=f.x0+.08, bx1=f.x1-.10, by=f.rim+.05, bz0=zm+.04, bz1=f.z1-.05;
            // Wire basket: a mesh floor, corner posts and a top rim.
            G.box(bx0,by,bz0,bx1-bx0,.008,bz1-bz0,'6e6a70',null,.4);
            const bt=by+.08, corners=[[bx0,bz0],[bx1,bz0],[bx1,bz1],[bx0,bz1]];
            corners.forEach(([x,z],k)=>{
                const [nx,nz]=corners[(k+1)%4];
                G.stick([x,by,z],[x,bt,z],.005,'8c8790',4);
                G.stick([x,bt,z],[nx,bt,nz],.006,'b8b2b5',4);
                G.stick([x,by+.04,z],[nx,by+.04,nz],.003,'8c8790',4);
            });
            G.stick([bx1,bt,(bz0+bz1)/2],[f.x1+.04,f.rim+.005,(bz0+bz1)/2],.01,'8c8790',5);
            G.stick([bx1,by+.10,(bz0+bz1)/2],[bx1+.30,by+.22,(bz0+bz1)/2],.012,'8c8790',5);
            G.stick([bx1+.2,by+.18,(bz0+bz1)/2],[bx1+.31,by+.225,(bz0+bz1)/2],.022,'2c2630',6);
            mark('fryer.cutlet',()=>lying(G,(bx0+bx1)/2,by+.008,(bz0+bz1)/2,.15,0,2.1));
        }
        // 同一組排煙罩和煙管，避免遠近切換時屋頂輪廓改變。
        function hood(){
            const H=L.hood, [cx,cz]=H.chimney, inset=.16;
            const lo=[[H.x0,H.y0,H.z0],[H.x1,H.y0,H.z0],[H.x1,H.y0,H.z1],[H.x0,H.y0,H.z1]];
            const hi=[[H.x0+inset,H.y1,H.z0+inset],[H.x1-.05,H.y1,H.z0+inset],[H.x1-.05,H.y1,H.z1-inset],[H.x0+inset,H.y1,H.z1-inset]];
            const shades=[.86,.66,.8,1.02];
            for(let k=0;k<4;k++) G.face(hi[k],hi[(k+1)%4],lo[(k+1)%4],lo[k],steel,null,.5,shades[k]);
            G.face(...hi,steel,null,.5,1.12);
            G.box(H.x0-.01,H.y0-.04,H.z0-.01,H.x1-H.x0+.02,.04,H.z1-H.z0+.02,'b9b1b4');
            G.box(H.x0+.06,H.y0-.05,H.z0+.06,.06,.012,H.z1-H.z0-.12,'fff5a6',null,.2);
            G.drum(cx,H.y1,cz,SPEC.hood.chimney.r,H.chimneyTop-H.y1,'b9b1b4',10);
            G.lathe(cx,H.chimneyTop,cz,.16,.11,.16,[[0,.45],[.2,1],[.55,.95],[1,0]],'8c8790',10);
        }
        if(parts.rack) mark('rack',()=>{
            const r=L.rack;
            if(recipe.distant){
                G.box(r.x0,top,r.z0,r.x1-r.x0,r.top-top,r.z1-r.z0,'c9c2c4');
                G.box(r.x0+.02,r.top,r.z0+.03,.35,.05,.42,'da852d');
                if(parts.held!==false){
                    G.stick(L.hand,L.tip,.016,'b8b2b5',4);
                    G.ball(L.tip[0],L.tip[1]-.06,L.tip[2],.08,.12,.08,'da852d',5);
                }
                return;
            }
            // Draining tray, wire rack on short feet, two cutlets resting, a third in the tongs.
            G.box(r.x0,top,r.z0,r.x1-r.x0,.03,r.z1-r.z0,'c9c2c4');
            G.box(r.x0+.01,top+.03,r.z0+.01,r.x1-r.x0-.02,.004,r.z1-r.z0-.02,'b98a3a',null,0);
            for(const x of [r.x0+.02,r.x1-.02]) for(const z of [r.z0+.02,r.z1-.02])
                G.stick([x,top+.03,z],[x,r.top-.006,z],.006,'8c8790',4);
            for(let i=0;i<6;i++){
                const x=r.x0+.03+i*(r.x1-r.x0-.06)/5;
                G.stick([x,r.top-.003,r.z0+.01],[x,r.top-.003,r.z1-.01],.003,'efeae8',4);
            }
            for(const z of [r.z0+.012,r.z1-.012]) G.stick([r.x0+.02,r.top-.003,z],[r.x1-.02,r.top-.003,z],.004,'efeae8',4);
            mark('rack.cutlet0',()=>lying(G,r.x0+.14,r.top,r.z0+.15,.9,0,0));
            mark('rack.cutlet1',()=>lying(G,r.x0+.27,r.top,r.z0+.33,-.5,0,4));
            if(parts.held!==false){
                // Tongs from the paw to the tip; the cutlet hangs edge-down from the jaws.
                const {hand,tip}=L;
                for(const s of [-1,1]) G.stick(hand,[tip[0],tip[1],tip[2]+s*.016],.009,'b8b2b5',5);
                const jaw=.06;   // gripped near its upper edge, hanging clear of the rack
                mark('rack.held',()=>cutlet(G,[tip[0],tip[1]-jaw,tip[2]],[0,-1,0],unit([-.6,0,.8]),1.3,.92));
            }
            // Seasoning shakers between the rack and the case: pepper salt and plum powder.
            mark('rack.shakers',()=>['f3ba38','c93628'].forEach((tint,i)=>{
                const z=2.56+i*.13;
                G.drum(F+.18,top,z,.042,.15,tint,10);
                G.lathe(F+.18,top+.15,z,.042,.045,.042,[[0,1],[.6,.9],[1,0]],'fff0bb',10);
            }));
        });
        if(parts.glass) mark('glass',()=>{
            const c=L.glass;
            // Warming case: base tray, corner posts, red lamp cap, one wire shelf.
            G.box(c.x0,top,c.z0,c.x1-c.x0,.04,c.z1-c.z0,'b9b1b4');
            for(const x of [c.x0,c.x1-.025]) for(const z of [c.z0,c.z1-.025])
                G.box(x,c.base,z,.025,c.top-c.base,.025,'e6e0e2');
            G.box(c.x0-.02,c.top,c.z0-.02,c.x1-c.x0+.04,.08,c.z1-c.z0+.04,'b8343c');
            G.box(c.x0+.03,c.top-.02,c.z0+.05,.04,.02,c.z1-c.z0-.1,'fff5a6',null,.2);
            G.box(c.x0+.01,c.shelf-.012,c.z0+.02,c.x1-c.x0-.02,.012,c.z1-c.z0-.04,'cfc8cb',null,.3);
            // Stacked cutlets, leaning on each other toward the runner, then one row on the shelf.
            for(let i=0;i<4;i++) mark('glass.tray'+i,()=>lying(G,c.x0+.2+(i%2)*.04,c.base,c.z0+.17+i*.24,.2+i*.35,i?-.28:0,i*1.7));
            for(let i=0;i<3;i++) mark('glass.shelf'+i,()=>lying(G,c.x0+.22,c.shelf,c.z0+.22+i*.31,1.2+i*.4,0,i*2.3+1));
            // Glass: front, both ends and the top, as a faint warm sheen.
            const y0=c.base, y1=c.top;
            glassPane(G,[c.x0,y1,c.z0],[c.x0,y1,c.z1],[c.x0,y0,c.z1],[c.x0,y0,c.z0]);
            for(const z of [c.z0,c.z1]) glassPane(G,[c.x0,y1,z],[c.x1,y1,z],[c.x1,y0,z],[c.x0,y0,z]);
            G.halo((c.x0+c.x1)/2,(c.shelf+c.top)/2,c.z0-.03,.32);
        });
        if(parts.bags) mark('bags',()=>{
            const b=L.bags;
            // Flat stack of printed paper bags and one open, ready for the next order.
            G.box(b.x0,top,b.z0,.24,.07,b.z1-b.z0,'d8a868');
            G.box(b.x0-.002,top+.025,b.z0-.002,.244,.02,b.z1-b.z0+.004,'c0392f');
            G.box(b.x0+.29,top,b.z0+.04,.13,.24,.18,'dcae72');
            G.box(b.x0+.30,top+.236,b.z0+.05,.11,.004,.16,'8a5a2c',null,0);
            G.box(b.x0+.287,top+.09,b.z0+.038,.134,.035,.184,'c0392f');
        });
        if(parts.notice) mark('notice',()=>{
            // Menu along the counter front and the house rule card, both facing the road.
            G.box(F-.03,.34,.62,.012,.40,1.74,'5d2d32');
            G.wall(F-.036,.36,.64,1.70,.36,'cutletMenu');
            G.box(F-.03,.56,3.02,.012,.30,.36,'fff0bb');
            G.wall(F-.036,.57,3.04,.32,.26,'cutletNote');
            for(const z of [3.06,3.34]) G.stick([F-.032,.86,z],[F-.06,counter.height,z],.004,'5d2d32',4);
        });
        if(parts.decor) mark('decor',()=>{
            if(typeof NightShopArt!=='undefined' && NightShopArt.pot){
                G.contact(F+.15,top+.001,.62,.14,.15,'d9d0cc',1.05);
                NightShopArt.pot(G,F+.15,top+.003,.62,.105,recipe.distant);
            }
            if(recipe.distant){
                G.drum(F+.38,top,.87,.12,.09,'d2403a',5);
                return;
            }
            // Red colander of basil (九層塔), fried with the cutlets.
            G.lathe(F+.38,top,.87,.12,.09,.12,[[0,.62,null,.7],[.75,.95],[1,1,'e25147'],[1,.9,'7d1f22',.6],[.35,.6,'5b8f3a']],'d2403a',12);
            for(let i=0;i<5;i++) G.ball(F+.38+.05*Math.cos(i*1.3),top+.085,.87+.05*Math.sin(i*1.3),.04,.018,.03,i%2?'3f8a3c':'5aa04a',7);
        });
        if(parts.sign) mark('sign',()=>{
            const s=L.sign, A=L.awning;
            // Crest lightbox above the awning's near end, square to the runner.
            G.box(s.x0,s.y0,s.z,s.x1-s.x0,s.y1-s.y0,.09,'763633');
            G.panel(s.x0,s.y0,s.z-.005,s.x1-s.x0,s.y1-s.y0,'cutletSign');
            G.halo((s.x0+s.x1)/2,(s.y0+s.y1)/2,s.z-.02,.5);
        });
        // Two legs stand on the road half of the awning, where its curve is lower than the board;
        // the inner half of the board is clamped in front of the awning's end. The legs follow
        // the curve, which follows the depth; the board does not.
        if(parts.sign) mark('signPosts',()=>{
            const s=L.sign, A=L.awning;
            for(const dx of SPEC.sign.legs){
                const x=s.x0+dx;
                G.box(x-.02,A.y(x)-.05,s.z+.03,.04,s.y0-A.y(x)+.05,.04,'562d32');
            }
        });
        if(parts.lights) mark('lights',()=>{
            G.box(F+.36,2.72,2.0,.115,.09,1.9,'ad5839');
            G.box(F+.33,2.68,2.03,.08,.09,1.84,'fff5a6',null,.24);
            G.halo(F+.36,2.7,1.94,.41);
            G.lantern(F-.08,2.55,end-.04,.19,.6);
        });
        if(parts.vendor) mark('vendor',()=>vendor(G,L.vendor,recipe.outfit,recipe.distant));
        if(recipe.guides) guides(g,L);
    }
    // The vendor is the Blender shiba (Grill pose, tongs) from the studio. The tongs and the
    // cutlet in them are drawn with the rack, so hiding the vendor keeps the work visible.
    function vendor(G,{x,y,z,yaw},outfit='navy',distant=false){
        if(typeof NightCatalog==='undefined' || typeof NightShiba==='undefined') return;
        const co=Math.cos(yaw), si=Math.sin(yaw);
        const p=(u,h,d)=>[x+co*u-si*d,y+h,z-si*u-co*d];
        const shiba=NightCatalog.resolve({...NightCatalog.preset('squid'),actor:'blender'});
        if(distant&&!shiba.far)return;
        shiba.model(G,p,'Grill',NightCatalog.outfits[outfit]??NightCatalog.outfits.navy,distant);
    }
    // Guides: counter front, the fryer well and hood, the rack and the case outline, the tongs.
    function guides(g,L){
        const r=.012;
        g.stick([L.front-.065,L.counterTop+.005,L.start],[L.front-.065,L.counterTop+.005,L.end],r,'ffffff',4);
        const outline=(x0,x1,y,z0,z1,hex)=>{
            for(const [a,b] of [[[x0,y,z0],[x1,y,z0]],[[x1,y,z0],[x1,y,z1]],[[x1,y,z1],[x0,y,z1]],[[x0,y,z1],[x0,y,z0]]])
                g.stick(a,b,r,hex,4);
        };
        outline(L.fryer.x0,L.fryer.x1,L.fryer.rim+.005,L.fryer.z0,L.fryer.z1,'3ff0ff');
        outline(L.hood.x0,L.hood.x1,L.hood.y0,L.hood.z0,L.hood.z1,'3ff0ff');
        outline(L.rack.x0,L.rack.x1,L.rack.top+.005,L.rack.z0,L.rack.z1,'ff5fa2');
        outline(L.glass.x0,L.glass.x1,L.glass.top+.085,L.glass.z0,L.glass.z1,'ff5fa2');
        g.stick(L.tip,[L.tip[0],L.rack.top,L.tip[2]],r*.8,'ff5fa2',4);
    }

    // Tiles for the shared 1024² atlas, placed in the free gaps of its first row (under the
    // 夜市 gate sign, under the 烤魷魚 sign, beside and under the halo). They do not touch
    // the existing tiles, the R1 queue sign or the S1 ring toss tiles; cutlet-check verifies it.
    const TILES={cutletSign:[472,106,176,84],cutletMenu:[120,144,340,68],
        cutletNote:[800,138,100,76],cutletCrumb:[936,2,80,80]};
    function atlas(materials){
        const {canvas,uv}=materials, size=canvas.width, c=canvas.getContext('2d');
        const font=s=>'900 '+s+'px "Noto Serif CJK TC","Songti TC","DFKai-SB",serif';
        const type=(text,x,y,s,color)=>{c.font=font(s);c.fillStyle=color;c.fillText(text,x,y);};
        const round=(x,y,w,h,r,color)=>{c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();};
        const draw={
            cutletSign(w,h){
                // Same make as the other signs: ink border, gold rim, paper letters with a shadow.
                round(0,0,w,h,8,'#3a1f32');
                const grad=c.createLinearGradient(0,0,0,h);
                grad.addColorStop(0,'#c23b36');grad.addColorStop(1,'#7c1f2c');
                c.fillStyle=grad;c.strokeStyle='#ffcf77';c.lineWidth=4;
                c.beginPath();c.roundRect(5,5,w-10,h-10,9);c.fill();c.stroke();
                c.textAlign='center';c.textBaseline='middle';
                [...'雞排'].forEach((ch,i)=>{
                    const x=w*(.3+.4*i);
                    type(ch,x+2,h/2+5,58,'#3a1f32');
                    type(ch,x,h/2+2,58,'#fff0bb');
                });
            },
            cutletMenu(w,h){
                round(0,0,w,h,6,'#fff0bb');
                c.fillStyle='#b8343c';c.fillRect(0,0,92,h);
                c.textAlign='center';c.textBaseline='middle';
                type('香雞排',46,h*.38,24,'#fff0bb');
                type('80元',46,h*.76,20,'#ffcf77');
                const items=['加辣','胡椒','梅粉','外帶'];
                items.forEach((t,i)=>{
                    const x=92+(w-92)*(i+.5)/items.length;
                    type(t,x,h/2+2,30,i?'#3a1f32':'#b8343c');
                    if(i) {c.fillStyle='#b8644299';c.fillRect(92+(w-92)*i/items.length-1,12,2,h-24);}
                });
            },
            cutletNote(w,h){
                round(0,0,w,h,4,'#fff0bb');
                c.strokeStyle='#b8643e';c.lineWidth=2;c.strokeRect(5,5,w-10,h-10);
                c.textAlign='center';c.textBaseline='middle';
                type('雞排',w/2,h*.3,22,'#70332d');
                type('不切',w/2,h*.68,34,'#be3524');
            },
            cutletCrumb(w,h){
                // Golden crumb: warm base, raised flakes, a few darker fried edges.
                const grad=c.createRadialGradient(w/2,h/2,4,w/2,h/2,w/2);
                grad.addColorStop(0,'#f3b54f');grad.addColorStop(1,'#c9772a');
                c.fillStyle=grad;c.fillRect(0,0,w,h);
                for(let i=0;i<150;i++){
                    const x=(i*37%w)+(i%3), y=(i*53%h)+(i%5)*.5, r=1.4+(i*7%5)*.5;
                    c.fillStyle=i%7===0?'#9d5420':i%3?'#ffd57a':'#e19a3c';
                    c.beginPath();c.ellipse(x,y,r*1.3,r,i,0,Math.PI*2);c.fill();
                }
            }
        };
        for(const [name,[x,y,w,h]] of Object.entries(TILES)){
            c.save();c.translate(x+4,y+4);c.beginPath();c.rect(0,0,w,h);c.clip();
            draw[name](w,h);c.restore();
            uv[name]=[(x+5)/size,(y+5)/size,(x+w+3)/size,(y+h+3)/size];
        }
        return materials;
    }
    // The shader's warm pool for each side: [distance from the road centre, z].
    const lamp=[3.0,2.4];
    return {SPEC,PARTS,TILES,layout,draw,atlas,lamp,grey,cutlet};
})();
if(typeof module!=='undefined') module.exports=NightCutlet;
