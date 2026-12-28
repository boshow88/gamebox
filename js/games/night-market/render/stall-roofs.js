'use strict';
// canopy=stalls: another look for the canopies you run on. Umbrella stalls in the side lanes and
// small food trucks in the middle lane, in place of one long blue canopy. Drawing only: height,
// length, ramps, gaps and what you bump into stay those of MarketRoofs, so the road is the same.
//
// The rule for all of them: low below, open in the middle, thin on top, one piece at a time.
//   side lanes   one kind of stall to a row, one quiet colour to a kind: fruit green, tea blue,
//                grill mustard. The tables in a grill row follow the grill, never lead: seen from
//                the front a row starts with something solid. (A brick-red umbrella disappears
//                against the red pavement.)
//   middle lane  trucks with a flat, plain roof
// Everything is four metres to a piece, like the bays of MarketRoofs. A plain version of each is
// used further away. Made with the user on 2026-12-27, see docs/night-market/research/study-subway-road.md.
const NightStallRoofs=(()=>{
    const H=MarketRoofs.height, PIECE=4, FAR=15;
    const ink='2a2140', gold='ffca50', cream='f3e3c0', paper='fff6d8';
    const ROWS=['fruit','grill','tea'];
    const CLOTH={fruit:['4f9187','5b9d93'],tea:['5a83aa','668fb5'],grill:['d09a3e','dba84e'],seats:['c99a4a','d2a558']};
    // color=calm: mustard is the cat's own orange, so those umbrellas turn lilac.
    const CALM=['8f86c9','9d95d4'];
    // look=festive: coral pink, picked by the user out of eight. Not redder or more orange: the cat is close
    // enough to it already. Deep red looked drab and sank into the street. The fruit keeps its teal: leaf
    // green was the green of the fruit stall's own umbrella on the pavement, which nobody can run on.
    const FESTIVE={grill:['d8797a','e08a88'],seats:['d8797a','e08a88']};
    // What stands under an umbrella is drawn in full size and shrunk: 85 % leaves room between two stalls.
    const SIZE=.85;

    // A box nobody sees from below, and a leg nobody sees the top of.
    function slab(g,x,y,z,w,h,l,c,line=0,texture=null){
        leg(g,x,y,z,w,h,l,c,line,texture);
        g.face([x,y+h,z+l],[x+w,y+h,z+l],[x+w,y+h,z],[x,y+h,z],c,null,line,1.09);
    }
    function leg(g,x,y,z,w,h,l,c,line=0,texture=null){
        const X=x+w,Y=y+h,Z=z+l;
        g.face([x,Y,z],[X,Y,z],[X,y,z],[x,y,z],c,texture,line,.96);
        g.face([x,Y,z],[x,Y,Z],[x,y,Z],[x,y,z],c,texture,line,.89);
        g.face([X,Y,z],[X,Y,Z],[X,y,Z],[X,y,z],c,texture,line,.78);
    }
    const flat=(g,x,y,z,w,l,c,texture=null)=>g.face([x,y,z+l],[x+w,y,z+l],[x+w,y,z],[x,y,z],c,texture,0);
    function wheel(g,s,x,y,z,r){
        g.stick([s*(x-.09),y,z],[s*x,y,z],r,'1f1832',10);
        const disc=(k,out,c,n)=>{for(let i=0;i<n;i++){
            const p=a=>[s*(x+out),y+k*Math.cos(a*2*Math.PI/n),z+k*Math.sin(a*2*Math.PI/n)];
            g.face([s*(x+out),y,z],p(i),p(i+1),null,c,null,0);
        }};
        disc(r,0,'2f2745',10);disc(r*.5,.004,'c9b7a0',6);
    }
    // The same tools, seen through a reducing glass that stands on the road at z.
    function shrink(g,k,z){
        const p=q=>q&&[q[0]*k,q[1]*k,z+(q[2]-z)*k,...q.slice(3)];
        const sized=(f,n)=>(x,y,c,...r)=>g[f](...p([x,y,c]),...r.map((v,i)=>i<n?v*k:v));
        return {...g,box:sized('box',3),ball:sized('ball',3),lathe:sized('lathe',3),drum:sized('drum',2),panel:sized('panel',2),
            contact:(x,y,c,rx,rz,...r)=>g.contact(x*k,y,z+(c-z)*k,rx*k,rz*k,...r),
            stick:(a,b,r,...m)=>g.stick(p(a),p(b),r*k,...m),face:(a,b,c,d,...r)=>g.face(p(a),p(b),p(c),p(d),...r)};
    }

    const RX=.64,RZ=.9,RIB=10,MID=Math.cos(Math.PI/RIB);
    function umbrella(g,[dark,light],z,far){
        const at=(i,drop=0,out=1)=>{const a=i*2*Math.PI/RIB;return [Math.cos(a)*RX*out,H-.16-drop,z+Math.sin(a)*RZ*out];};
        const top=[0,H+.07,z];
        for(let i=0;i<RIB;i++){
            // Lit from the left, like the street.
            const tone=1-.07*Math.cos((i+.5)*2*Math.PI/RIB);
            g.face(at(i),at(i+1),top,null,i%2?dark:light,null,far?0:.16,tone);
            if(far){g.face(at(i),at(i+1),at(i+1,.075),at(i,.075),cream,null,0,tone);continue;}
            const m=at(i+.5,0,MID),low=at(i+.5,.085,MID);
            g.face(at(i),m,low,at(i,.055),cream,null,0,tone);
            g.face(m,at(i+1),at(i+1,.055),low,cream,null,0,tone*.97);
        }
        g.stick([0,.04,z],[0,H,z],.03,'cfc8dc',far?3:6);
        if(far)return;
        g.lathe(0,H+.05,z,.055,.085,.055,[[0,1],[.5,.75],[1,0]],cream,6);
        // One warm bulb under the cloth.
        g.stick([0,1.92,z],[0,1.92,z-.16],.012,ink,3);
        g.ball(0,1.84,z-.16,.075,.09,.075,'fff0b8',6);
    }

    // Wheels, body, counter. a: near end of the body, L: its length.
    const L=1.48, BODY={fruit:['b8683a','8f4a2c'],tea:['e6dcc4','2f6f8c'],grill:['a8483c','6f3036']};
    function cart(g,kind,z,far){
        const a=z-L/2,[body,foot]=BODY[kind],wood=kind==='fruit'?'wood':null;
        if(far)leg(g,-.4,.04,a+.12,.8,.24,L-.24,'1f1832');
        else{
            g.contact(0,.006,z,.56,.92,'302852');
            for(const s of [-1,1])for(const e of [-.44,.44])wheel(g,s,.45,.2,z+e,.2);
        }
        leg(g,-.4,.26,a,.8,.6,L,body,far?0:.14,wood);
        leg(g,-.405,.26,a-.005,.81,.09,L+.01,foot);
        slab(g,-.45,.86,a-.04,.9,.06,L+.08,'ffd99a');
        if(far||kind==='fruit')return a;
        // A framed panel on each long side, the part you run past.
        for(const s of [-1,1]){
            const side=(z0,z1,y0,y1,out,c)=>g.face([s*out,y1,z0],[s*out,y1,z1],[s*out,y0,z1],[s*out,y0,z0],c,null,0);
            side(a+.09,a+L-.09,.41,.8,.404,foot);
            side(a+.13,a+L-.13,.45,.76,.408,body);
        }
        return a;
    }
    function fruit(g,z,far){
        const a=cart(g,'fruit',z,far);
        ['e2553c','8fbf52','f2b63c'].forEach((c,k)=>{
            const u=a+.02+k*.49;
            // One tray, one fruit: big blocks of a single colour.
            if(far){
                g.face([-.41,.93,u],[.41,.93,u],[.24,1.27,u+.2],[-.24,1.27,u+.2],c,null,0);
                flat(g,-.24,1.27,u+.2,.48,.18,c);
                for(const s of [-1,1])g.face([s*.41,.93,u],[s*.41,.93,u+.46],[s*.24,1.27,u+.38],[s*.24,1.27,u+.2],c,null,0,s<0?.92:.8);
                return;
            }
            slab(g,-.43,.92,u,.86,.1,.46,'9a5636',.08);
            const piece=(x,y,w,stem)=>{
                g.lathe(x,y-.07,w,.135,.2,.125,[[0,.88,null,.8],[.5,.95],[1,0]],c,6);
                if(stem)g.stick([x,y+.12,w],[x+.02,y+.165,w+.01],.012,k===1?'5f8f3e':'7a5a34',3);
            };
            for(let i=0;i<6;i++)piece(-.27+(i%3)*.27,1.06,u+.13+(i>2?.22:0));
            for(let i=0;i<2;i++)piece(-.13+i*.27,1.21,u+.24,true);
        });
        if(!far)slab(g,-.485,.29,a-.075,.35,.76,.035,'633548');
        g.panel(-.47,.3,a-.084,.32,.74,'fruitShop');
    }
    function tea(g,z,far){
        const a=cart(g,'tea',z,far);
        // Three steel urns with a tap on each side, and cups.
        ['c98a3a','4f9a62','8a4f3a'].forEach((band,k)=>{
            const u=a+.28+k*.46;
            if(far){
                g.lathe(0,.92,u,.2,.5,.2,[[0,1],[.28,1.02,band],[.6,1],[1,1,'eef2f8'],[1,0]],'c3cad8',6);
                return;
            }
            g.lathe(0,.92,u,.2,.5,.2,[[0,1],[.28,1.025,band],[.6,1.025],[.62,1],[.92,1.06,'eef2f8'],[1,1.04,'eef2f8'],[1.05,0]],'ccd3e0',10,'metal');
            g.ball(0,1.47,u,.045,.04,.045,ink,5);
            for(const s of [-1,1]){
                g.box(s*.235-.035,1.0,u-.02,.07,.04,.04,'e8b64a',null,0);
                leg(g,s*.26-.015,.95,u-.015,.03,.06,.03,'c98f2e');
            }
        });
        if(!far){
            for(const s of [-1,1])for(let k=0;k<2;k++){
                const u=a+.51+k*.46;
                g.lathe(s*.34,.92,u,.06,.3,.06,[[0,.75],[1,1.04,'e4d6bd'],[1,0]],'fff6e4',6);
            }
            slab(g,-.205,.285,a-.025,.41,.55,.03,'195150');
        }
        g.panel(-.19,.3,a-.034,.38,.52,'teaShop');
    }
    function grill(g,z,far){
        const a=cart(g,'grill',z,far);
        // A trough of glowing coal with sausages across it.
        slab(g,-.36,.92,a+.06,.72,.16,L-.12,'4a4058',far?0:.1);
        flat(g,-.31,1.084,a+.1,.62,L-.2,far?'c8502a':'ffc890',far?null:'charcoal');
        const count=far?4:7,step=1.26/count;
        for(let k=0;k<count;k++){
            const u=a+.2+k*step,c=k%3===1?'d98a3a':'b5442c';
            if(far){flat(g,-.27,1.13,u-.09,.54,.18,c);continue;}
            g.stick([-.4,1.13,u],[.4,1.13,u],.014,'f0c98a',4);
            g.ball(0,1.145,u,.285,.062,.064,c,8);
            // Where it lay on the grid.
            for(const x of [-.15,-.02,.11])g.face([x,1.209,u-.02],[x+.04,1.209,u-.02],[x+.04,1.203,u+.025],[x,1.203,u+.025],k%3===1?'a35f24':'7c2a1e',null,0);
        }
        if(!far)slab(g,-.375,.345,a-.025,.75,.43,.03,'6f2430');
        g.panel(-.36,.36,a-.034,.72,.4,'coal');
    }
    // A folding table and red plastic stools, just as the user chose them. Nothing on or around them.
    function seats(g,z,far){
        slab(g,-.36,.72,z-.42,.72,.05,.84,'d9dde6',far?0:.1);
        for(const s of [-1,1])for(const e of [-1,1])leg(g,s*.3-.02,0,z+e*.34-.02,.04,.72,.04,'8d848d');
        for(const e of [-1,1]){
            g.lathe(0,.77,z+e*.22,.13,.1,.13,far?[[0,.5],[1,1,'ffdf9a'],[1,0]]:[[0,.5],[1,1,'e0573f'],[1,.8,'ffdf9a'],[.8,0,'ffdf9a']],'f3ede0',far?6:10);
            if(!far)g.stick([.1,.88,z+e*.22],[.27,.93,z+e*.3],.012,'c98a55',4);
        }
        if(!far)g.drum(-.22,.77,z,.05,.16,'2f8f7c',7);
        for(const [x,d] of [[-.42,-.3],[.42,-.3],[-.42,.42],[.42,.42],[0,-.68]]){
            slab(g,x-.15,.42,z+d-.15,.3,.05,.3,'d8433a',far?0:.1);
            if(far){for(const s of [-1,1])g.face([x+s*.12-.02,.42,z+d-.12],[x+s*.12+.02,.42,z+d-.12],[x+s*.12+.02,0,z+d-.12],[x+s*.12-.02,0,z+d-.12],'b8332f',null,0);continue;}
            for(const u of [-1,1])for(const v of [-1,1])leg(g,x+u*.12-.02,0,z+d+v*.12-.02,.04,.42,.04,'b8332f');
        }
    }

    // A food truck with its back to you: steamers and a soup pot on the bed, a thin roof on posts.
    // .4 m of air to the next one.
    function truck(g,far){
        const z0=.2,len=3.6,bed=2.5,floor=.42,W=.43,body='ead9b8',low='c9654a';
        const rail=(s,y0,y1,a,b,c,out=.004)=>g.face([s*(W+out),y1,a],[s*(W+out),y1,b],[s*(W+out),y0,b],[s*(W+out),y0,a],c,null,0);
        leg(g,-.4,far?.04:.28,z0+.05,.8,far?.4:.16,len-.1,'1f1832');
        if(!far){
            g.contact(0,.006,z0+len/2,.58,1.95,'302852');
            for(const s of [-1,1])for(const z of [.75,2.9])wheel(g,s,.445,.28,z0+z,.28);
        }
        leg(g,-W,floor,z0,2*W,.5,bed,body,far?0:.14);
        slab(g,-.48,floor+.5,z0-.03,.96,.05,bed+.06,'ffd99a');
        g.face([-W,floor+.1,z0-.005],[W,floor+.1,z0-.005],[W,floor,z0-.005],[-W,floor,z0-.005],low,null,0);
        for(const s of [-1,1])rail(s,floor,floor+.1,z0,z0+len,low);
        // Bamboo steamers: one turned shape to a stack.
        const stack=(x,z,n)=>{
            const rings=far?[[0,1],[1,1,'ecca8c'],[1.1,0]]:[];
            if(!far){
                for(let k=0;k<n;k++)rings.push([k/n,1.03,'96632f'],[(k+.2)/n,1,'dcae68']);
                rings.push([1,1,'ecca8c'],[1+.35/n,.62,'f3d79c'],[1+.45/n,0]);
            }
            g.lathe(x,floor+.55,z0+z,.19,.13*n,.19,rings,'dcae68',far?6:12);
            if(!far)g.ball(x,floor+.61+.13*n,z0+z,.03,.03,.03,'96632f',5);
        };
        stack(-.2,.3,3);stack(.2,.36,2);stack(.2,1.2,3);stack(-.2,1.24,2);
        g.lathe(0,floor+.55,z0+1.95,.24,.34,.24,far?[[0,1],[1,1,'e2a557'],[1,0]]:[[0,1],[.84,1],[.84,1.07,'eef2f8'],[.96,1.07,'eef2f8'],[1,.9,'eef2f8'],[.86,.88,'c98a3a'],[.86,0,'e2a557']],'ccd3e0',far?6:12,far?null:'metal');
        if(!far){
            g.stick([.05,1.2,z0+1.95],[.2,1.5,z0+1.8],.016,'eef2f8',5);
            for(const z of [.75,1.7])g.ball(0,1.84,z0+z,.075,.085,.075,'fff0b8',6);
            slab(g,-.32,.485,z0-.03,.64,.37,.03,'8b2732');
            slab(g,-.13,.31,z0-.02,.26,.1,.02,'f6f1e0');
        }
        g.panel(-.3,.5,z0-.039,.6,.34,'snack');
        for(const s of [-1,1])g.face([s*.38-.03,.6,z0-.03],[s*.38+.03,.6,z0-.03],[s*.38+.03,.48,z0-.03],[s*.38-.03,.48,z0-.03],'ff5746',null,0);
        // The cab, at the far end.
        const cab=z0+bed+.06;
        slab(g,-W,floor,cab,2*W,1.2,1,body,far?0:.14);
        g.face([-.34,1.5,cab-.006],[.34,1.5,cab-.006],[.34,1.14,cab-.006],[-.34,1.14,cab-.006],'2b3a5c',null,0);
        for(const s of [-1,1]){
            rail(s,1.12,1.52,cab+.16,cab+.76,'2b3a5c');
            if(far)continue;
            rail(s,1.2,1.48,cab+.2,cab+.42,'5f7fa8',.007);
            rail(s,.62,1.06,cab+.14,cab+.155,'b9a47f');rail(s,.62,1.06,cab+.8,cab+.815,'b9a47f');rail(s,.93,.97,cab+.2,cab+.34,ink);
            slab(g,s*.5-.035,1.2,cab+.84,.07,.2,.06,ink);
        }
        // Posts and the roof you run on.
        for(const s of [-1,1])for(const z of [.04,2.46,3.5]){const y=z>3?1.6:floor+.55;leg(g,s*.4-.018,y,z0+z,.036,H-.07-y,.036,'5a5674');}
        slab(g,-.465,H-.075,z0,.93,.075,len,'3d8783');
        flat(g,-.4,H+.006,z0+.06,.8,len-.12,'509a94');
        for(const s of [-1,1])slab(g,s*.456-.022,H-.08,z0,.044,.1,len,gold);
    }

    // Signs to follow. On an umbrella they lie on the cloth, one to an umbrella.
    // The cloth is ten flat ribs, not a round cone: measured along the middle of the rib, 3 cm above it.
    function cloth(x,z){
        const u=x/RX,v=z/RZ,rib=2*Math.PI/RIB,middle=(Math.floor(Math.atan2(v,u)/rib)+.5)*rib;
        return [x,H+.1-.23*(u*Math.cos(middle)+v*Math.sin(middle))/MID,z];
    }
    function drape(g,dir,color){
        // dir -1/1: into that lane, 0: jump straight on. On the half that faces the runner.
        const at=(u,o,s)=>dir?cloth(dir*(.38-o-.42*u),-.27+s*.45*u):cloth(s*.42*u,.3-o*1.5-.62*u);
        for(const s of [-1,1])for(let k=0;k<6;k++){
            const a=k/6,b=(k+1)/6;
            g.face(at(a,0,s),at(b,0,s),at(b,.2,s),at(a,.2,s),color,null,0);
        }
    }
    const onRoof=(g,color,list)=>{for(const q of list)g.face(...q.map(([x,z])=>[x,H+.03,z]),color,null,0);};

    function kit(r,entries,calm=false,festive=false){
        const dye=festive?{...CLOTH,...FESTIVE}:calm?{...CLOTH,grill:CALM,seats:CALM}:CLOTH;
        MarketRoofs.kit({mesh:(id,build)=>{if(id.endsWith('Entry'))r.mesh(id,build);}},entries);
        for(const far of [false,true]){
            for(const [id,build] of Object.entries({fruit,tea,grill,seats}))r.mesh('stall-'+id+far,g=>{
                for(const z of [1,3]){umbrella(g,dye[id],z,far);build(shrink(g,SIZE,z),z,far);}
            });
            r.mesh('stall-truck'+far,g=>truck(g,far));
        }
        // Dark on mustard, lilac and coral, light on green and blue.
        for(const dir of [-1,0,1])for(const id of ROWS)r.mesh('drape-'+id+dir,g=>drape(g,dir,id==='grill'?'3a2a5c':paper));
        for(const dir of [-1,1])r.mesh('roof-turn'+dir,g=>{
            for(const z of [.88,-.88])for(const s of [-1,1])
                onRoof(g,paper,[[[dir*.38,z],[dir*-.05,z+.8*s],[dir*-.3,z+.8*s],[dir*.13,z]]]);
        });
        r.mesh('roof-jump',g=>{
            for(const z of [-.56,-1.2])onRoof(g,'ffd45c',[[[-.4,z],[.4,z],[.4,z+.31],[-.4,z+.31]]]);
            for(const z of [-2.1,-3.2])for(const s of [-1,1])
                onRoof(g,'ffd45c',[[[0,z+.58],[s*.36,z-.06],[s*.36,z-.5],[0,z+.14]]]);
        });
    }
    function draw(r,o,x,z,reach){
        if(o.entry && z>0)r.prop(o.entry+'Entry',x,z-MarketRoofs.entryLength);
        const row=o.lane?ROWS[(Math.round(o.z/7)+(o.lane>0?1:0))%ROWS.length]:'truck';
        for(let k=0;k*PIECE<o.len-.001;k++){
            const at=z+k*PIECE;
            if(at>=reach)break;
            if(at+PIECE>0)r.prop('stall-'+(row==='grill' && k%2?'seats':row)+(at>FAR),x,at);
        }
        const edge=z+o.len;
        if(edge<=0 || edge>reach+o.overlap)return;
        if(row==='truck'){
            // On the last truck but one. The last is for the jump.
            if(o.turn)r.prop('roof-turn'+o.turn,x,edge-1.5*PIECE);
            if(o.gap)r.prop('roof-jump',x,edge);
            return;
        }
        // Umbrellas stand 1, 3, 5 … m before the edge. The long lead of a wide overlap starts earlier.
        const first=o.overlap>16?7:5;
        if(o.turn)for(const d of [first,first+2])if(d<o.len)r.prop('drape-'+row+o.turn,x,edge-d);
        if(o.gap)for(const d of [1,3])r.prop('drape-'+row+0,x,edge-d);
    }
    return {kit,draw};
})();
