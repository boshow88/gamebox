// S1 套圈圈 (ring toss). A procedural shop for the painted street, drawn with the same
// NightGeometry tools and local frame as night-shops.js: metres, +x from the road into
// the lot, +z along the street, y up. Mirrored to the left side by NightGeometry.place.
// The counter, throwing line, sign, front-row prizes and cashier corner hang off the
// front plane; the stepped prize shelves hang off the back wall, so a depth change moves
// only the shelves (see shop-modules.js: rings depths 2.0 / 2.3 / 2.6 m).
// This file is the editable source: change SPEC for sizes, the draw functions for shape.
const NightRings=(()=>{
    const SPEC={
        id:'rings', name:'套圈圈', start:.38, length:4.02,      // along the street, as the whitebox cart
        counter:{height:.68, depth:.50, rail:.073, end:3.70},  // low barrier customers lean over
        throwLine:{offset:.41, width:.05, z0:.56, z1:4.24},     // on the pavement, metres in front of the counter
        platform:{inset:.50, top:.485, z0:.45, z1:3.66},        // 低台 for the front-row prizes
        tiers:{tops:[.93,1.495,2.06], first:1.10, step:.29, wall:.10},
        cashier:{z0:3.70, z1:4.40, height:1.0, reach:1.35},     // L-shaped corner hides the vendor's waist
        canopy:{y:3.12, thick:.10, drop:.28},
        sign:{x:.12, w:.40, y0:1.80, y1:2.80, z:.36},            // hanging board, faces the runner
        heroes:[{kind:'bear',z:1.05},{kind:'bunny',z:2.0},{kind:'chick',z:2.95}],
        heroX:.74, heroYaw:.97, pedestal:{r:.07, h:.09},
        ring:{R:.10, r:.015, colors:['e5484d','3f6fd8','3bb273','ff7eb6','8a5fd6']}
    };
    const PARTS={sign:'招牌',vendor:'攤主',heroes:'前排獎品',tiers:'後排獎品',rings:'圈圈',lights:'燈',line:'投擲線',decor:'盆栽與籃子'};
    const FUR={bear:'b8743f',bunny:'f6b3c8',chick:'ffd23f'};
    const LIGHT=(()=>{const v=[-.45,.8,-.4],n=Math.hypot(...v);return v.map(c=>c/n);})();
    const shadeOf=n=>.70+.38*Math.max(0,n[0]*LIGHT[0]+n[1]*LIGHT[1]+n[2]*LIGHT[2]);

    // Everything the tests and the preview need to know about one placement.
    function layout(F,B){
        const {tiers,platform,throwLine,heroes,heroX,pedestal,counter,cashier,sign}=SPEC;
        const rows=tiers.tops.map((top,j)=>({top,x0:B-tiers.first+tiers.step*j,x1:B-tiers.wall}));
        rows.forEach((row,j)=>row.centre=j<rows.length-1 ? (row.x0+rows[j+1].x0)/2 : (row.x0+row.x1)/2);
        return {front:F,back:B,depth:B-F,rows,
            counterTop:counter.height+counter.rail, counterBack:F+counter.depth,
            line:{x:F-throwLine.offset,width:throwLine.width,z0:throwLine.z0,z1:throwLine.z1},
            platform:{x0:F+platform.inset,x1:B-tiers.wall,top:platform.top,z0:platform.z0,z1:platform.z1},
            heroes:heroes.map(h=>({...h,x:F+heroX,y:platform.top+pedestal.h})),
            cashier:{x0:F,x1:F+cashier.reach,z0:cashier.z0,z1:cashier.z1,top:cashier.height},
            vendor:{x:F+.95,y:1.78,z:4.06,yaw:.95},
            sign:{x0:F+sign.x,x1:F+sign.x+sign.w,y0:sign.y0,y1:sign.y1,z:sign.z}};
    }

    // A grey pass uses the same geometry: the shelf, line and parallax are checked before colour.
    function grey(hex){
        const [r,g,b]=[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255);
        const v=.5+.42*(.299*r+.587*g+.114*b);
        return [v*.97,v*.99,v*1.04].map(c=>Math.round(Math.min(1,c)*255).toString(16).padStart(2,'0')).join('');
    }
    function blocky(g){
        const C=grey;
        return {...g,
            box:(x,y,z,w,h,l,hex,tex,line)=>g.box(x,y,z,w,h,l,C(hex),null,line),
            face:(a,b,c,d,hex,tex,line,shade,flip)=>g.face(a,b,c,d,C(hex),null,line,shade,flip),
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
    // The approved whitebox module (shop-modules.js) drawn with this renderer, as the "before".
    function original(g,F,B){
        const hex=t=>[t*1.07-.05,t*1.01,t*.91+.088].map(c=>Math.round(Math.max(0,Math.min(1,c))*255)
            .toString(16).padStart(2,'0')).join('');
        // The cart's own roller shutter duplicates the backdrop drawn by NightBlock.
        const shutter=x=>x>=5.2 || x===4.52;
        NightShops.types.rings.draw({toys:[],point:(x,y,z)=>[x,y,z],
            box:(x,y,z,w,h,l,t=.85)=>{if(!shutter(x)) g.box(x,y,z,w,h,l,hex(t),null,.7);},
            ball:(x,y,z,rx,ry,rz,t,n=8)=>g.ball(x,y,z,rx,ry,rz,hex(t),n>=8?10:8)},F,B);
    }

    // Rings of any orientation. axis is the normal of the ring's plane.
    function torus(G,c,axis,R,r,hex,n=12,m=5){
        const len=Math.hypot(...axis), w=axis.map(v=>v/len);
        const t=Math.abs(w[1])<.9?[0,1,0]:[1,0,0];
        const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
        let u=cross(t,w); const ul=Math.hypot(...u); u=u.map(v=>v/ul);
        const v=cross(w,u);
        const point=(i,j)=>{
            const a=2*Math.PI*i/n, b=2*Math.PI*j/m, ca=Math.cos(a), sa=Math.sin(a), cb=Math.cos(b), sb=Math.sin(b);
            const dir=[0,1,2].map(k=>u[k]*ca+v[k]*sa);
            const normal=[0,1,2].map(k=>dir[k]*cb+w[k]*sb);
            return [...[0,1,2].map(k=>c[k]+dir[k]*(R+r*cb)+w[k]*r*sb),shadeOf(normal),...normal];
        };
        for(let i=0;i<n;i++) for(let j=0;j<m;j++)
            G.face(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),hex,null,-1);
    }
    // One head per plush. The front window carries the face tile, so eyes and muzzle sit on
    // the curved surface instead of being separate beads. The rest keeps the silhouette line.
    function head(G,P,frame,centre,R,ry,tile,fur){
        const I=16, J=8, window=3, [hu,hh,hd]=centre;
        const vertex=(i,j)=>{
            const th=-Math.PI+2*Math.PI*i/I, ph=-Math.PI/2+Math.PI*j/J;
            const lu=Math.sin(th)*Math.cos(ph), lh=Math.sin(ph), ld=Math.cos(th)*Math.cos(ph);
            const p=P(hu+R*lu,hh+ry*lh,hd+R*ld);
            const n=frame(lu,lh*R/ry,ld), k=Math.hypot(...n);
            p.push(shadeOf(n.map(c=>c/k)),...n.map(c=>c/k));
            return {p,th,ph};
        };
        const lim=Math.PI*2*window/I;
        for(let i=0;i<I;i++) for(let j=0;j<J;j++){
            const q=[vertex(i,j),vertex(i+1,j),vertex(i+1,j+1),vertex(i,j+1)];
            const inside=q.every(v=>Math.abs(v.th)<=lim+1e-9 && Math.abs(v.ph)<=Math.PI/4+1e-9);
            if(inside && tile && !G.grey){
                const pts=q.map(({p,th,ph})=>{const v=p.slice(0,4);v.uv=[(th+lim)/(2*lim),(Math.PI/4-ph)/(Math.PI/2)];return v;});
                G.face(...pts,'ffffff',tile,0);
            } else G.face(...q.map(v=>v.p),fur,null,-1);
        }
    }
    // Plushies sit on their support at y, facing the road and turned toward the runner.
    // yaw follows the shopkeeper convention in night-shops.js: forward is (-sin, -cos).
    function plush(G,kind,[x,y,z],yaw,s=1){
        const co=Math.cos(yaw), si=Math.sin(yaw);
        const P=(u,h,d)=>[x+(co*u-si*d)*s,y+h*s,z+(-si*u-co*d)*s];
        const frame=(u,h,d)=>[co*u-si*d,h,-si*u-co*d];
        const B=(u,h,d,rx,ry,rz,hex,n=10)=>G.ball(...P(u,h,d),rx*s,ry*s,rz*s,hex,n);
        const fur=FUR[kind], tile={bear:'ringBear',bunny:'ringBunny',chick:'ringChick'}[kind];
        if(kind==='chick'){
            B(0,.15,0,.16,.15,.16,fur,12);
            for(const k of [-1,1]){
                B(k*.15,.17,-.01,.045,.08,.06,'f2b72a');
                B(k*.06,.012,.08,.045,.012,.05,'f08a24',8);
            }
            head(G,P,frame,[0,.33,.01],.115,.11,tile,fur);
            B(0,.315,.118,.036,.022,.036,'f08a24',8);
            B(0,.45,-.005,.022,.028,.022,fur,8);
            return;
        }
        const light=kind==='bear'?'f3d2a2':'fff1e4';
        B(0,.16,0,.15,.16,.14,fur,12);
        B(0,.15,.07,.095,.105,.07,light,10);
        for(const k of [-1,1]){
            B(k*.09,.055,.10,.065,.055,.075,fur,10);
            B(k*.15,.19,.035,.055,.08,.055,fur,10);
        }
        if(kind==='bear'){
            head(G,P,frame,[0,.37,.01],.135,.125,tile,fur);
            for(const k of [-1,1]){
                B(k*.10,.48,-.01,.052,.05,.035,fur,10);
                B(k*.10,.48,.01,.03,.03,.02,'f3c18e',8);
                B(k*.04,.262,.115,.042,.03,.025,'d9443c',8);
            }
            B(0,.262,.125,.02,.02,.02,'b72f30',8);
        } else {
            head(G,P,frame,[0,.36,.01],.125,.115,tile,fur);
            for(const k of [-1,1]){
                B(k*.055,.53,-.015,.042,.13,.04,fur,10);
                B(k*.055,.53,.012,.025,.1,.018,'ff8fb1',8);
            }
        }
    }
    function basket(G,x,y,z,w,h,l,hex,rings=3){
        G.box(x,y,z,w,.02,l,hex);
        for(const [dx,dz,ww,ll] of [[0,0,w,.015],[0,l-.015,w,.015],[0,0,.015,l],[w-.015,0,.015,l]])
            G.box(x+dx,y,z+dz,ww,h,ll,hex);
        G.box(x-.004,y+h-.025,z-.004,w+.008,.025,l+.008,'6f9ae8');
        for(let i=0;i<rings;i++) torus(G,[x+w/2+(i%2)*.012,y+h-.03+i*.03,z+l/2-(i%2)*.01],[0,1,0],
            Math.min(w,l)*.38,SPEC.ring.r,SPEC.ring.colors[i%5],12,4);
    }
    // Scalloped cloth on one edge of a flat canopy. along: 'z' runs on the road side,
    // 'x' on the end the runner sees first.
    function valance(G,along,fixed,a0,a1,top,stripes){
        const n=along==='z'?10:5, base=top-SPEC.canopy.drop;
        const at=(t,y)=>along==='z'?[fixed,y,t]:[t,y,fixed];
        for(let i=0;i<n;i++){
            const a=a0+(a1-a0)*i/n, b=a0+(a1-a0)*(i+1)/n, tint=stripes[i%2];
            G.face(at(a,top),at(b,top),at(b,base),at(a,base),tint,null,.35,along==='z'?1:.86);
            const mid=(a+b)/2, drop=base-.07;
            for(let k=0;k<6;k++){
                const t0=Math.PI*k/6, t1=Math.PI*(k+1)/6;
                const p=t=>at(mid-(b-a)/2*Math.cos(t),base-(base-drop)*Math.sin(t));
                G.face(at(mid,base),p(t0),p(t1),null,tint,null,0,.8);
            }
        }
        G.box(...(along==='z'?[fixed-.012,top-.02,a0,.024,.03,a1-a0]:[a0,top-.02,fixed-.012,a1-a0,.03,.024]),'7a2d27');
    }

    function draw(g,F,B,recipe={}){
        const look=recipe.look??'paint';
        const parts={...Object.fromEntries(Object.keys(PARTS).map(k=>[k,true])),...recipe.parts};
        const L=layout(F,B), marks={};
        g.rings={layout:L,parts:marks};
        const mark=(name,fn)=>{const a=g.opaqueCount();fn();marks[name]=[a,g.opaqueCount()];};
        if(look==='original'){ mark('original',()=>original(g,F,B)); if(recipe.guides) guides(g,L); return; }
        const G=look==='block'?blocky(g):g;
        const {start,length,counter,canopy}=SPEC, end=start+length;
        const stripes=['d66e1d','ffe6ac'];
        mark('structure',()=>{
            G.box(F-.03,.082,start-.02,B-F+.03,.012,length+.04,'5d3345');
            G.box(B-.10,.10,start+.04,.10,3.02,length-.08,'c98a6a','wood');
            // Counter: a low striped barrier the length of the play area, then the cashier corner.
            const cz=counter.end-start-.02;
            G.box(F,.095,start+.02,counter.depth,counter.height-.095,cz,'ffcdad','wood');
            G.box(F-.065,counter.height,start+.02,counter.depth+.13,counter.rail,cz,'ffca82');
            G.box(F-.03,counter.height-.06,start+.02,.03,.05,cz,'b8343c');
            for(let i=0;i<8;i++) G.box(F-.02,.15,start+.06+i*.405,.025,.45,.37,i%2?'c8413a':'ffe6ac');
            G.wall(F-.045,.24,1.62,.85,.34,'games');
            const c=L.cashier;
            // A solid corner cabinet: the vendor's upper-body model ends at the waist inside it.
            G.box(F,.095,c.z0,counter.depth,c.top-.095,c.z1-c.z0,'e6a073','wood');
            G.box(F+counter.depth,.095,c.z0-.04,c.x1-F-counter.depth,c.top-.095,c.z1-c.z0+.04,'e6a073','wood');
            G.box(F-.05,c.top,c.z0-.05,c.x1-F+.05,.05,c.z1-c.z0+.05,'ffca82');
            // Low platform, then three steps fixed to the back wall.
            const p=L.platform;
            G.box(p.x0,.095,p.z0,p.x1-p.x0,p.top-.125,p.z1-p.z0,'9a4a3a');
            G.box(p.x0-.02,p.top-.03,p.z0-.02,p.x1-p.x0+.02,.03,p.z1-p.z0+.04,'e9b27a','wood');
            for(const row of L.rows){
                G.box(row.x0,p.top,p.z0,row.x1-row.x0,row.top-.03-p.top,p.z1-p.z0,'50407a');
                G.box(row.x0-.02,row.top-.03,p.z0-.02,row.x1-row.x0+.02,.03,p.z1-p.z0+.04,'f2c38c','wood');
                G.box(row.x0-.026,row.top-.085,p.z0-.02,.008,.04,p.z1-p.z0+.04,'ffe6ac');
            }
            // Posts and a flat canopy: square against the sloped squid awning.
            for(const z of [start+.04,end-.09]){
                G.box(F+.05,z<2?counter.height+counter.rail:c.top+.05,z,.07,canopy.y-(z<2?.753:1.05),.07,'733530');
                G.box(B-.17,.10,z,.07,canopy.y-.10,.07,'733530');
            }
            G.box(F-.20,canopy.y,start-.08,B-F+.20,canopy.thick,length+.16,'c85a24');
            valance(G,'z',F-.205,start-.08,end+.08,canopy.y+canopy.thick,stripes);
            valance(G,'x',start-.085,F-.20,B,canopy.y+canopy.thick,stripes);
            // Bunting along the back wall above the top step.
            G.stick([B-.115,3.0,start+.1],[B-.115,3.0,end-.1],.008,'5a2d32',4);
            for(let i=0;i<11;i++){
                const a=start+.12+i*.345, b=a+.27;
                G.face([B-.115,3.0,a],[B-.115,3.0,b],[B-.115,2.81,(a+b)/2],null,['d9443c','3f6fd8','ffe6ac','3bb273'][i%4],null,.3);
            }
        });
        if(parts.line) mark('line',()=>{
            const {x,width,z0,z1}=L.line;
            G.box(x,.082,z0,width,.006,z1-z0,'f4e9d8',null,0);
            for(let z=z0+.08;z<z1-.1;z+=.36) G.box(x-.002,.0885,z,width+.004,.002,.14,'d9443c',null,0);
        });
        if(parts.heroes) L.heroes.forEach((h,i)=>{
            mark('pedestal'+i,()=>{
                G.drum(h.x,SPEC.platform.top,h.z,SPEC.pedestal.r,SPEC.pedestal.h,'e9d6b0',12);
                G.contact(h.x,SPEC.platform.top+.001,h.z,.11,.11,'e9b27a',1.05);
            });
            mark('hero'+i,()=>plush(G,h.kind,[h.x,h.y,h.z],SPEC.heroYaw));
        });
        if(parts.tiers) mark('tiers',()=>{
            const [r0,r1,r2]=L.rows, few=recipe.less;   // less: room between the small prizes
            if(recipe.distant){
                // 遠處保留獎品的色塊和高度。三隻大獎的位置與近景相同。
                for(let i=0;i<8;i+=few?3:1)G.box(r0.centre-.06,r0.top,.57+i*.4,.12,.19,.14,
                    i%2?['3f6fd8','ff7eb6','8a5fd6','3bb273'][i>>1]:'2e8b57');
                for(let i=0;i<7;i+=few?2:1)G.box(r1.centre-.09,r1.top,.59+i*.47,.18,.22,.18,
                    ['fff1e4','f6b3c8','b8743f','8fc6f0'][i%4]);
                for(let i=0;i<3;i++)G.ball(r2.centre,r2.top+.22,.95+i*1.1,.18,.26,.18,
                    i===1?FUR.bear:FUR.bunny,5);
                return;
            }
            for(let i=0;i<8;i+=few?3:1){
                const z=.64+i*.4, x=r0.centre, y=r0.top;
                if(i%2){
                    G.box(x-.07,y,z-.08,.14,.17,.16,['3f6fd8','ff7eb6','8a5fd6','3bb273'][i>>1]);
                    G.box(x-.073,y+.06,z-.082,.146,.04,.164,'fff0bb');
                } else for(const dz of [-.05,.05]){
                    G.drum(x,y,z+dz,.04,.22,i%4?'2e8b57':'8a4b2a',8);
                    G.drum(x,y+.07,z+dz,.042,.07,'fff0bb',8);
                    G.drum(x,y+.22,z+dz,.022,.035,'d9443c',6);
                }
            }
            const heads=['fff1e4','f6b3c8','b8743f','8fc6f0'];
            // Merged back row: one bead per head, ears only, no face tiles.
            for(let i=0;i<7;i+=few?2:1){
                const z=.68+i*.47, x=r1.centre, y=r1.top, tint=heads[i%4];
                G.ball(x,y+.105,z,.105,.105,.105,tint,8);
                for(const k of [-1,1]) G.ball(x-.01,y+.2,z+k*.065,.035,i%2?.07:.035,.035,tint,7);
            }
            ['bunny','bear','bunny'].forEach((kind,i)=>plush(G,kind,[r2.centre,r2.top,.95+i*1.1],SPEC.heroYaw,.92));
        });
        if(parts.rings) mark('rings',()=>{
            const {R,r,colors}=SPEC.ring, top=SPEC.platform.top;
            // Pegs between the front-row prizes; two throws landed, one missed, one won the bunny.
            for(const [i,z] of [[0,1.52],[1,2.48]]){
                const x=F+SPEC.heroX-.02;
                G.stick([x,top,z],[x,top+.22,z],.018,'b9814f',6);
                for(let k=0;k<=i;k++) torus(G,[x,top+r+k*2*r,z],[0,1,0],R*.8,r,colors[k+i*2]);
            }
            torus(G,[L.heroes[1].x,top+r,L.heroes[1].z],[0,1,0],R,r,colors[3]);
            torus(G,[F+SPEC.heroX+.12,top+r,3.38],[0,1,0],R,r,colors[1]);
            // Spare rings on a hook at the near post, facing the runner.
            const hx=F+.085, hz=start+.03;
            G.stick([hx,1.52,hz+.04],[hx,1.52,hz-.03],.008,'8b8b9a',4);
            for(let k=0;k<3;k++) torus(G,[hx+(k-1)*.012,1.52-R*.9,hz-.025-k*.012],[0,0,1],R*.9,r,colors[k]);
        });
        if(parts.decor) mark('decor',()=>{
            const c=L.cashier;
            if(recipe.distant){
                G.box(F+.12,c.top+.05,3.96,.30,.13,.34,'3d6fd0');
                G.box(F+.06,c.top+.05,c.z0-.035,.40,.19,.02,'fff0bb');
                G.box(F-.40,.082,4.5,.36,.30,.40,'33547d');
                if(typeof NightShopArt!=='undefined' && NightShopArt.pot)NightShopArt.pot(G,F+.22,L.counterTop+.003,3.42,.105,true);
                return;
            }
            G.contact(F+.27,c.top+.051,4.12,.18,.2,'ffca82',1.05);
            basket(G,F+.12,c.top+.05,3.96,.30,.13,.34,'3d6fd0',parts.rings?4:0);
            // Price card on the corner, square to the runner like the hanging board.
            G.box(F+.06,c.top+.05,c.z0-.035,.40,.19,.02,'fff0bb');
            G.panel(F+.06,c.top+.05,c.z0-.04,.40,.19,'ringsPrice');
            // A crate of spare rings on the pavement beside the corner, clear of the lanes.
            if(!recipe.less){
            G.box(F-.40,.082,4.5,.36,.30,.40,'33547d');
            for(const y of [.12,.34]) G.box(F-.412,y,4.488,.384,.04,.424,'4d87bc');
            G.contact(F-.22,.083,4.7,.25,.27,'79505d',1);
            if(parts.rings) for(let k=0;k<2;k++) torus(G,[F-.22+k*.02,.39+k*.02,4.7-k*.03],[.15*k,1,.2],SPEC.ring.R,SPEC.ring.r,SPEC.ring.colors[k+2]);
            }
            if(typeof NightShopArt!=='undefined' && NightShopArt.pot){
                // At the far end of the counter, behind the prizes as the runner sees them.
                G.contact(F+.22,L.counterTop+.001,3.42,.13,.14,'ffca82',1.05);
                NightShopArt.pot(G,F+.22,L.counterTop+.003,3.42,.105);
            }
        });
        if(parts.sign) mark('sign',()=>{
            const {x0,x1,y0,y1,z}=L.sign;
            G.box(x0,y0,z,x1-x0,y1-y0,.04,'8a5236');
            G.panel(x0,y0,z-.005,x1-x0,y1-y0,'ringsBoard');
            for(const x of [x0+.07,x1-.07]) G.stick([x,y1,z+.02],[x,canopy.y,z+.02],.009,'c9a46a',4);
        });
        if(parts.lights) mark('lights',()=>{
            G.box(F+.28,2.97,1.0,.115,.09,2.3,'ad5839');
            G.box(F+.25,2.93,1.03,.08,.09,2.24,'fff5a6',null,.24);
            G.halo(F+.28,2.95,.94,.45);
            G.lantern(F-.09,2.50,end-.05,.19,.6);
        });
        if(parts.vendor) mark('vendor',()=>vendor(G,L.vendor,recipe.distant));
        if(recipe.guides) guides(g,L);
    }
    // The vendor is the Blender shiba (Serve pose) from the studio, holding a basket of rings.
    function vendor(G,{x,y,z,yaw},distant){
        if(typeof NightCatalog==='undefined' || typeof NightShiba==='undefined') return;
        const co=Math.cos(yaw), si=Math.sin(yaw);
        const p=(u,h,d)=>[x+co*u-si*d,y+h,z-si*u-co*d];
        const shiba=NightCatalog.resolve({...NightCatalog.preset('tofu'),actor:'blender'});
        if(distant&&!shiba.far)return;
        shiba.model(G,p,'Serve',NightCatalog.outfits.red,distant);
        if(distant){
            G.lathe(...p(0,-.56,.50),.18,.11,.18,[[0,.75],[1,1],[1,0,'e5484d']],'3d6fd0',6);
            return;
        }
        G.lathe(...p(0,-.56,.50),.18,.11,.18,[[0,.75,null,.75],[.85,.98],[1,1,'6f9ae8'],[1,.9],[.3,.9]],'3d6fd0',12);
        for(let k=0;k<2;k++) torus(G,p(.02*k,-.44+k*.025,.50),[0,1,0],.10,SPEC.ring.r,SPEC.ring.colors[k*2],12,4);
    }
    // Parallax markers: the throwing line, platform edge and each step's front edge.
    function guides(g,L){
        const r=.012, {z0,z1}=SPEC.platform;
        g.stick([L.line.x,.1,L.line.z0],[L.line.x,.1,L.line.z1],r,'3ff0ff',4);
        g.stick([L.front-.065,L.counterTop+.005,z0],[L.front-.065,L.counterTop+.005,z1],r,'ffffff',4);
        g.stick([L.platform.x0,L.platform.top+.005,z0],[L.platform.x0,L.platform.top+.005,z1],r,'3ff0ff',4);
        for(const row of L.rows) g.stick([row.x0-.02,row.top+.005,z0],[row.x0-.02,row.top+.005,z1],r,'ff5fa2',4);
        for(const h of L.heroes) g.stick([h.x,h.y,h.z],[h.x,h.y+.7,h.z],r*.8,'ff5fa2',4);
    }

    // Tiles for the shared 1024² atlas, placed in the free block under the corn sign
    // (x ≥ 785, y ≥ 798 in NightMaterials.atlas()). rings-check verifies there is no overlap.
    const TILES={ringsBoard:[786,800,76,208],ringsPrice:[870,800,140,60],
        ringBear:[870,868,64,56],ringBunny:[942,868,64,56],ringChick:[870,932,64,56]};
    function atlas(materials){
        const {canvas,uv}=materials, size=canvas.width, c=canvas.getContext('2d');
        const font=s=>'900 '+s+'px "Noto Serif CJK TC","Songti TC","DFKai-SB",serif';
        const ellipse=(x,y,w,h,color)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();};
        const draw={
            ringsBoard(w,h){
                const grad=c.createLinearGradient(0,0,w,0);
                grad.addColorStop(0,'#c9894f');grad.addColorStop(.5,'#ecb877');grad.addColorStop(1,'#c58049');
                c.fillStyle='#5a2d22';c.fillRect(0,0,w,h);
                c.fillStyle=grad;c.fillRect(4,4,w-8,h-8);
                c.strokeStyle='#a8683d88';c.lineWidth=1.5;
                for(let i=0;i<5;i++){c.beginPath();c.moveTo(10+i*13,6);c.bezierCurveTo(16+i*13,70,4+i*13,130,12+i*13,h-6);c.stroke();}
                for(const y of [14,h-14]) ellipse(w/2,y,4,4,'#5a2d22');
                c.textAlign='center';c.textBaseline='middle';c.font=font(50);
                [...'套圈圈'].forEach((ch,i)=>{
                    c.fillStyle='#fff0bb88';c.fillText(ch,w/2+1.5,46+i*58+2);
                    c.fillStyle='#3a1f32';c.fillText(ch,w/2,46+i*58);
                });
            },
            ringsPrice(w,h){
                c.fillStyle='#b8343c';c.beginPath();c.roundRect(0,0,w,h,6);c.fill();
                c.fillStyle='#fff0bb';c.beginPath();c.roundRect(4,4,w-8,h-8,5);c.fill();
                c.textAlign='center';c.textBaseline='middle';
                c.font=font(30);c.fillStyle='#b8343c';c.fillText('10圈',w*.3,h/2+1);
                c.font=font(30);c.fillStyle='#3a1f32';c.fillText('50元',w*.72,h/2+1);
            },
            ringBear:(w,h)=>face(w,h,'#'+FUR.bear,'bear'),
            ringBunny:(w,h)=>face(w,h,'#'+FUR.bunny,'bunny'),
            ringChick:(w,h)=>face(w,h,'#'+FUR.chick,'chick')
        };
        function face(w,h,fur,kind){
            c.fillStyle=fur;c.fillRect(0,0,w,h);
            const ink='#3a1f32';
            if(kind==='bear') ellipse(w/2,h*.66,12,9,'#f3d2a2');
            for(const k of [-1,1]){
                ellipse(w/2+k*12,h*.42,3.3,4,ink);
                ellipse(w/2+k*12-1,h*.42-1.5,1.1,1.1,'#fff7dc');
                ellipse(w/2+k*19,h*.6,4.5,2.6,kind==='chick'?'#ff9d5c':'#f2798f');
            }
            c.strokeStyle=ink;c.lineWidth=1.8;c.lineCap='round';
            if(kind==='bear'){
                ellipse(w/2,h*.58,4.5,3,ink);
                c.beginPath();c.moveTo(w/2-4,h*.72);c.quadraticCurveTo(w/2,h*.77,w/2,h*.66);c.quadraticCurveTo(w/2,h*.77,w/2+4,h*.72);c.stroke();
            } else if(kind==='bunny'){
                ellipse(w/2,h*.57,2.6,2,'#d2566e');
                c.beginPath();c.moveTo(w/2-3.5,h*.66);c.quadraticCurveTo(w/2,h*.7,w/2,h*.6);c.quadraticCurveTo(w/2,h*.7,w/2+3.5,h*.66);c.stroke();
            }
        }
        for(const [name,[x,y,w,h]] of Object.entries(TILES)){
            c.save();c.translate(x+4,y+4);c.beginPath();c.rect(0,0,w,h);c.clip();
            draw[name](w,h);c.restore();
            uv[name]=[(x+5)/size,(y+5)/size,(x+w+3)/size,(y+h+3)/size];
        }
        return materials;
    }
    // The shader's warm pool for each side: [distance from the road centre, z].
    const lamp=[3.0,2.2];
    return {SPEC,PARTS,TILES,layout,draw,atlas,lamp,grey,torus};
})();
if(typeof module!=='undefined') module.exports=NightRings;
