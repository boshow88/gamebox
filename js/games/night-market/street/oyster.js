// I1 蚵仔煎 (oyster omelette shop), ID oyster. A ground-floor shop that spills out under a
// canvas awning: a tiled cooking counter with a big round griddle on the pavement, a few
// seats and the customers' way in behind it. Same tools and local frame as night-cutlet.js:
// metres, +x from the road into the lot, +z along the street, y up, z in [0,6].
// Front plane and depths come from shop-modules.js (oyster: 2.66 m, 4.4 / 5.0 / 5.6 m).
//   I1Oyster.atlas(materials);                  // once, after the ring toss and cutlet tiles
//   I1Oyster.lot(g, side, {far});               // places the shop on that side of the road
// This file is the editable source: TEXT for every word on the signs, SPEC for sizes and
// mounts, the functions in `draw` for shape. Notes: docs/night-market/art/shops/i1-oyster.md.
const I1Oyster=(()=>{
    const TEXT={
        sign:'蚵仔煎',                                           // one round lightbox per character (2–4)
        menu:[['蚵仔煎','80元'],['蝦仁煎','80元'],['蛋煎','60元'],['蚵仔湯','50元']],
        seat:'內用請進',
        tray:'餐盤放這裡',
        wall:['蚵仔煎','蝦仁煎','蚵仔湯','燙青菜']
    };
    const COLORS={brim:'3d5fa6',brimDark:'345298',canvas:'f4d4b0',canvasDark:'e6bf98',pipe:'6d4a52',
        steel:'bdb5bb',steelTop:'d3cbcc',iron:'3d343f'};
    const SPEC={
        id:'oyster', name:'蚵仔煎', front:2.66, depths:[4.4,5,5.6], facade:4.47,
        awning:{z0:.16,z1:5.84,over:.20,lip:2.86,fold:[.35,3.12],back:[4.43,3.37],drop:.21},
        counter:{top:.98,slab:.06,z0:.52,z1:3.72,depth:.60,stove:1.20,stoveEnd:1.80},
        griddle:{x:.60,z:1.16,r:.57,top:1.03,rim:.05},        // centre from the front plane, cooking surface
        vendor:{x:1.52,y:1.826,z:1.62,yaw:1.06},               // head centre, same height as the other cooks
        spatula:{hand:[-.274,-.401,.465],tip:[-.07,-.782,.76],blade:.16},  // vendor frame: right, up, forward
        tray:{x0:.04,x1:.56,z0:3.80,z1:4.22,top:.80},         // 收盤區, beside the way in
        entry:{z0:4.36,z1:5.50},
        sign:{z:.10,y:3.70,r:.27,x:.12,step:.58,deep:.07}
    };
    const PARTS={sign:'招牌',griddle:'鐵板與煎鏟',vendor:'攤主',goods:'蛋盒、醬壺與食材',tray:'收盤區',
        seats:'內用座位',notice:'價目與告示',lights:'燈',steam:'蒸氣'};
    // What stays beyond the near/far switch: awning, signs, griddle, counter, light.
    const FAR={goods:false,tray:false,seats:false,notice:false,steam:false};

    // Everything a preview, a test or another shopkeeper needs to know about one placement.
    function layout(F=SPEC.front,B=SPEC.front+SPEC.depths[1]){
        const {counter,griddle,vendor,spatula,tray,entry,awning}=SPEC;
        const co=Math.cos(vendor.yaw), si=Math.sin(vendor.yaw);
        const mount={x:F+vendor.x,y:vendor.y,z:vendor.z,yaw:vendor.yaw};
        const local=([u,h,d])=>[mount.x+co*u-si*d,mount.y+h,mount.z-si*u-co*d];
        const tip=local(spatula.tip);
        tip[1]=griddle.top+.02;
        return {front:F,back:B,facade:SPEC.facade,counterTop:counter.top,
            stove:{x0:F,x1:F+counter.stove,z0:counter.z0,z1:counter.stoveEnd},
            counter:{x0:F,x1:F+counter.depth,z0:counter.stoveEnd,z1:counter.z1},
            griddle:{x:F+griddle.x,z:griddle.z,r:griddle.r,top:griddle.top,rim:griddle.top+griddle.rim},
            vendor:mount, hand:local(spatula.hand), tip,
            tray:{x0:F+tray.x0,x1:F+tray.x1,z0:tray.z0,z1:tray.z1,top:tray.top},
            entry:{...entry,x:SPEC.facade},
            awning:{x0:F-awning.over,fold:[F+awning.fold[0],awning.fold[1]],back:awning.back,
                lip:awning.lip,hem:awning.lip-awning.drop,z0:awning.z0,z1:awning.z1},
            tables:[[5.36,3.10],[B-1.05,1.62]]};
    }

    const ramp=(a,b,t)=>a+(b-a)*t;
    function draw(g,side,L,{far=false,parts:shown={},vendor='shiba',outfit='teal',guides=false,street=false}={}){
        const {box,face,stick,drum,ball,lathe,wall,panel,contact}=g;
        const F=L.front, B=L.back, X=L.facade, C=COLORS;
        const on={...Object.fromEntries(Object.keys(PARTS).map(k=>[k,true])),...(far?FAR:{}),...shown};
        const marks={};
        g.oyster={layout:L,parts:marks};
        const mark=(name,fn)=>{const a=g.opaqueCount();fn();marks[name]=[a,g.opaqueCount()];};
        const top=L.counterTop, slab=SPEC.counter.slab;
        const rest=(x,z,rx,rz)=>{if(!far)contact(x,top+.002,z,rx,rz,C.steelTop,1.09);};

        // The shop's own room: floor, end walls, back wall, kitchen door. Like the 豆花 shop,
        // the near end wall is set back so the seats can be seen past the corner.
        if(on.room!==false) mark('room',()=>{
            box(F-.03,.083,.20,X-F+.03,.012,5.62,'7d5560');
            box(X,.081,.05,B-X,.018,5.9,'b57e69');
            box(B-.10,.09,.05,.10,3.29,5.9,'ffd9ae','ceramic');
            box(X,3.12,.05,B-X,.23,5.9,'b9755a');
            box(B-1.30,.09,.05,1.30,3.1,.15,'e8b795','ceramic');
            box(X+.29,.09,5.80,B-X-.3,3.1,.15,'ffcf9c','ceramic');
            box(X,.09,5.56,.30,3.11,.22,'a9624a');
            box(X+.02,.09,.10,.20,3.11,.20,'a9624a');
            box(X-.02,2.92,.1,.24,.40,5.8,'7d4650');
            if(far) return;
            box(B-.125,.099,.2,.03,1.02,5.6,'9aa3b4');
            box(B-.135,1.11,.2,.05,.05,5.6,'f1dcc0');
            // Kitchen door with a split blue curtain, on the line of the way in.
            box(B-.13,.099,4.46,.04,2.06,.94,'6a3f45');
            box(B-.14,.12,4.52,.02,1.96,.82,'36243a');
            for(const [z,drop] of [[4.49,.80],[4.96,.76]]){
                box(B-.17,2.03-drop,z,.02,drop,.42,C.brim);
                box(B-.174,2.03-drop,z,.004,.06,.42,C.canvas,null,0);
            }
            stick([B-.16,2.05,4.46],[B-.16,2.05,5.40],.016,'d9b48a',5);
            wall(B-.106,1.46,2.86,1.22,.86,'oysterSlips');
        });
        // Tiled cooking counter: a wide block for the griddle, then a serving counter along the
        // road. Its far end and the return trolley leave the entrance clear.
        mark('counter',()=>{
            const {stove:S,counter:K}=L, h=top-slab-.10;
            box(S.x0,.10,S.z0,S.x1-S.x0,h,S.z1-S.z0,'c9d2de');
            box(K.x0,.10,K.z0,K.x1-K.x0,h,K.z1-K.z0,'c9d2de');
            const n=5, l=(K.z1-S.z0)/n;
            for(let i=0;i<n;i++) wall(F-.004,.10,S.z0+i*l,l,h,'oysterTile','ebe2dd',0);
            for(let i=0;i<2;i++) panel(F+i*.6,.10,S.z0-.004,.6,h,'oysterTile','ebe2dd',0);
            box(F-.02,.084,S.z0-.02,S.x1-S.x0+.03,.07,S.z1-S.z0+.02,'594a5c');
            box(F-.02,.084,S.z1,K.x1-K.x0+.02,.07,K.z1-S.z1,'594a5c');
            box(F-.05,top-slab,S.z0-.04,S.x1-S.x0+.08,slab,S.z1-S.z0+.06,C.steelTop);
            box(F-.05,top-slab,S.z1+.02,K.x1-K.x0+.08,slab,K.z1-S.z1,C.steelTop);
        });
        // Canvas awning over a pipe frame: a shallow cream top, a steep blue brim and a
        // straight hem. No stripes or scallops, unlike the carts on the same street.
        mark('awning',()=>{
            const A=L.awning, n=far?4:8, [fx,fy]=A.fold, [bx,by]=A.back;
            for(let i=0;i<n;i++){
                const a=ramp(A.z0,A.z1,i/n), b=ramp(A.z0,A.z1,(i+1)/n);
                const edge=i===0||i===n-1, dim=i%2?1:.965;
                face([bx,by,a],[bx,by,b],[fx,fy,b],[fx,fy,a],edge&&!far?C.brim:i%2?C.canvas:C.canvasDark,null,.3,.98);
                face([fx,fy,a],[fx,fy,b],[A.x0,A.lip,b],[A.x0,A.lip,a],C.brim,null,.3,dim*1.02);
                face([A.x0,A.lip,a],[A.x0,A.lip,b],[A.x0,A.hem,b],[A.x0,A.hem,a],C.brimDark,null,.25,dim);
            }
            box(A.x0-.012,A.hem-.005,A.z0,.016,.045,A.z1-A.z0,C.canvas,null,0);
            // Near end: closed gable with its own hem, then the far end.
            for(const [z,tone] of [[A.z0,.86],[A.z1,.7]]){
                face([bx,by,z],[fx,fy,z],[fx,A.lip,z],[bx,A.lip,z],C.canvas,null,.3,tone);
                face([fx,fy,z],[A.x0,A.lip,z],[fx,A.lip,z],null,C.brim,null,.3,tone);
                face([A.x0,A.lip,z],[bx,A.lip,z],[bx,A.hem+.04,z],[A.x0,A.hem,z],C.brimDark,null,.3,tone+.08);
            }
            const pipe=(a,b,r=.022)=>stick(a,b,r,C.pipe,6);
            // Posts only beside the way in. The near end hangs from the wall on a diagonal brace,
            // so no pole ever crosses the griddle or the cook.
            for(const z of [4.30,5.62]) pipe([F+.03,.09,z],[F+.03,A.lip+.06,z],.03);
            if(on.room===false){
                for(const z of [A.z0+.10,A.z1-.10]) pipe([X+.04,.09,z],[X+.04,by,z],.035);
            }
            pipe([X+.04,2.02,A.z0+.10],[F+.72,A.lip+.02,A.z0+.10],.026);
            if(far) return;
            for(const z of [A.z0+.10,4.30,5.62]) pipe([F+.03,A.lip-.02,z],[bx-.02,A.lip+.06,z]);
            pipe([F+.03,A.lip-.02,A.z0+.05],[F+.03,A.lip-.02,A.z1-.05]);
            pipe([F+.03,2.50,4.30],[F+.45,A.lip+.02,4.30],.016);
            pipe([F+.03,2.50,5.62],[F+.45,A.lip+.02,5.62],.016);
        });
        if(on.sign) mark('sign',()=>{
            // Three characters set the width. A fourth shrinks the row, so it stays clear of the
            // balcony and the neighbour.
            const n=[...TEXT.sign].length, k=Math.min(1,3/n), A=L.awning, base=SPEC.sign;
            const s={...base,r:base.r*k,step:base.step*k,x:base.x-base.r*(1-k),y:base.y-base.r*(1-k)};
            const at=k=>F+s.x+k*s.step, low=s.y-s.r-.03;
            // The rail is one oversized spatula: wooden grip by the wall, steel blade over the kerb.
            const x1=at(n-1)+s.r, blade=F-.30;
            stick([blade+.28,low,s.z+.05],[x1-.34,low,s.z+.05],.026,C.steel,6);
            stick([x1-.36,low,s.z+.05],[x1+.04,low,s.z+.05],.042,'a5603c',8);
            const b=[[blade+.28,low+.06],[blade,low+.17],[blade,low-.17],[blade+.28,low-.06]];
            for(const [z,tone] of [[s.z+.035,1],[s.z+.065,.7]])
                face(...b.map(([x,y])=>[x,y,z]),C.steelTop,null,.5,tone);
            face([blade,low+.17,s.z+.035],[blade,low+.17,s.z+.065],[blade,low-.17,s.z+.065],[blade,low-.17,s.z+.035],C.steel,null,0,.9);
            if(!far) for(const dy of [-.07,0,.07])
                box(blade+.05,low+dy-.011,s.z+.031,.15,.022,.003,'6b5d68',null,0);
            // Standards down to the pipe frame, through the awning's near end.
            for(const x of [F+.42,x1-.42]) stick([x,A.lip-.03,A.z0-.026],[x,low,A.z0-.026],.02,C.pipe,5);
            // Read left to right from the road, whichever side the shop stands on.
            for(let k=0;k<n;k++) disc(g,side,at(k),s.y,s.z,s.r,s.deep,side>0?k:n-1-k,n,far?12:22);
        });
        if(on.griddle) mark('griddle',()=>{
            const p=L.griddle;
            // Seasoned iron dish on a low ring. Only the rolled rim catches the light.
            if(!far) contact(p.x,top+.002,p.z,p.r+.02,p.r+.02,C.steelTop,1.09);
            lathe(p.x,0,p.z,1,1,1,[[top,p.r-.12,'2c2530',.8],[p.top-.005,p.r-.02,C.iron,.9],[p.rim,p.r,'a0969c',1.06],
                [p.rim,p.r-.022,'4a3f49',.96],[p.top+.004,p.r-.06,'41363f',1.02],[p.top+.002,p.r*.62,'4d4047',1.04],
                [p.top,p.r*.3,'57484c',1.05],[p.top,0]],C.iron,far?10:street?20:32);
            // Three stages: just poured, egg and greens set, ready to lift.
            omelette(g,p.x-.20,p.top,p.z-.22,.205,{seed:1,far});
            omelette(g,p.x+.24,p.top,p.z-.20,.185,{seed:4,far,tint:'ffeccb'});
            if(!far&&!street) raw(g,p.x-.10,p.top,p.z+.25,.17);
            else omelette(g,p.x-.04,p.top,p.z+.24,.17,{seed:2,far});
            if(far) return;
            // The spatula in use sits at the cook's hand anchor. Without a cook it rests on the rim.
            const used=on.vendor&&vendor?{hand:L.hand,tip:L.tip}
                :{hand:[p.x+.72,p.rim+.10,p.z+.30],tip:[p.x+.20,p.top+.02,p.z+.12]};
            spatula(g,used.hand,used.tip,SPEC.spatula.blade);
            spatula(g,[p.x-.10,p.rim+.06,p.z+.80],[p.x+.06,p.top+.02,p.z+.40],.12);
        });
        if(on.vendor&&vendor) mark('vendor',()=>{
            const v=L.vendor;
            // Trousers behind the counter, so a cook that ends at the waist never floats.
            lathe(v.x,.10,v.z,.23,.86,.20,[[0,.8,null,.6],[.8,1,null,.8],[1,.95]],'343250',far?6:10);
            if(typeof vendor==='function') vendor(g,v,L);
            else shiba(g,v,outfit,far);
        });
        if(on.goods) mark('goods',()=>street?streetGoods(g,L):goods(g,L,rest));
        if(on.tray) mark('tray',()=>returns(g,L));
        if(on.seats) mark('seats',()=>{
            for(const [i,[x,z]] of L.tables.entries()) table(g,x,z,street?1:i);
            box(X-.36,.095,4.50,.62,.012,.90,'8a4148');
            box(X-.32,.107,4.54,.54,.002,.82,'a95550',null,0);
        });
        if(on.notice) mark('notice',()=>{
            // Prices along the counter, 內用 board hung at the way in. Both face the customer.
            box(F-.034,.33,1.98,.02,.40,1.62,'6a3f45');
            wall(F-.038,.35,2.00,1.58,.36,'oysterMenu','ffffff',.3);
            const z=L.entry.z0-.02, x=F+.12;
            box(x-.02,1.60,z,.30,.80,.03,'6a3f45');
            panel(x,1.62,z-.004,.26,.76,'oysterSeat','ffffff',.3);
            for(const dx of [.03,.23]) stick([x+dx,2.40,z+.015],[x+dx,2.90,z+.015],.007,C.pipe,4);
        });
        if(on.lights) mark('lights',()=>{
            box(F+.52,2.66,.95,.10,.07,1.90,'8c6660');
            box(F+.535,2.62,.98,.07,.045,1.84,'ffefae',null,.2);
            if(on.room!==false) box(6.0,3.04,1.5,.08,.06,2.4,'ffe9ae',null,.2);
            if(!far) g.halo(F+.57,2.64,.92,.26);
        });
        if(on.steam&&!far) steam(g,L.griddle.x-.04,L.griddle.top+.05,L.griddle.z+.04);
        if(guides) drawGuides(g,L);
    }

    // One round lightbox facing the runner: lettering from a cell of the sign tile on the
    // front, a plain band around the edge.
    function disc(g,side,x,y,z,r,deep,cell,cells,n){
        const at=(i,zz,shade=1)=>{const a=2*Math.PI*i/n;return [x+r*Math.cos(a),y+r*Math.sin(a),zz,shade];};
        const art=p=>{
            p.uv=[(cell+.5+(p[0]-x)/r*.5*side)/cells,.5-(p[1]-y)/r*.5];
            return p;
        };
        for(let i=0;i<n;i++){
            g.face(art([x,y,z,1]),art(at(i,z)),art(at(i+1,z)),null,'ffffff','oysterSign',0);
            const lit=.82+.2*Math.sin(2*Math.PI*(i+.5)/n);
            g.face(at(i,z,lit),at(i+1,z,lit),at(i+1,z+deep,lit*.8),at(i,z+deep,lit*.8),'e9c98f',null,0);
        }
    }
    const wobble=(t,seed)=>1+.06*Math.sin(3*t+seed)+.04*Math.sin(5*t+2*seed);
    // Thin, uneven omelette lying on y. The tile holds egg, starch and greens; the oysters
    // are real bumps so they keep their shape at the griddle's shallow viewing angle.
    function omelette(g,x,y,z,r,{seed=0,far=false,tint='ffffff',sauce=false}={}){
        const n=far?8:16, h=.018, at=(t,k,yy,shade)=>[x+r*k*wobble(t,seed)*Math.cos(t),yy,z+r*k*wobble(t,seed)*Math.sin(t),shade];
        for(let i=0;i<n;i++){
            const t0=2*Math.PI*i/n, t1=2*Math.PI*(i+1)/n;
            const art=p=>{p.uv=[.5+(p[0]-x)/r*.44,.5+(p[2]-z)/r*.44];return p;};
            g.face(art([x,y+h*1.25,z,1.1]),art(at(t0,.96,y+h,1.04)),art(at(t1,.96,y+h,1.04)),null,tint,'oysterOmelette',0);
            g.face(at(t0,.96,y+h,1),at(t1,.96,y+h,1),at(t1,1.03,y+.002,.8),at(t0,1.03,y+.002,.8),'e0a652',null,0);
        }
        if(far) return;
        for(let i=0;i<5;i++){
            const t=seed+i*2.1, k=.28+.14*(i%3);
            g.ball(x+r*k*Math.cos(t),y+h+.008,z+r*k*Math.sin(t),.030,.017,.022,i%2?'cfc2b0':'b3a79c',7);
        }
        if(!sauce) return;
        // Sweet-savoury sauce ladled over the middle.
        for(let i=0;i<10;i++){
            const t0=2*Math.PI*i/10, t1=2*Math.PI*(i+1)/10;
            const p=t=>[x+r*.60*wobble(t,seed+3)*Math.cos(t),y+h+.013,z+r*.52*wobble(t,seed+3)*Math.sin(t),.95];
            g.face([x,y+h+.026,z,1.08],p(t0),p(t1),null,'d2573a',null,0);
        }
    }
    // Starch batter and oysters, just poured: pale, flat and irregular.
    function raw(g,x,y,z,r){
        for(let i=0;i<14;i++){
            const t0=2*Math.PI*i/14, t1=2*Math.PI*(i+1)/14;
            const p=t=>[x+r*wobble(t,2.4)*1.1*Math.cos(t),y+.005,z+r*wobble(t,2.4)*Math.sin(t),.93];
            g.face([x,y+.010,z,1.04],p(t0),p(t1),null,'d9cfc0',null,0);
        }
        for(let i=0;i<7;i++){
            const t=i*2.4, k=.2+.1*(i%6);
            g.ball(x+r*k*Math.cos(t),y+.016,z+r*k*Math.sin(t),.032,.02,.024,i%3?'a89d97':'c9bcae',7);
        }
    }
    // Flat steel spatula from a wooden grip at `hand` to a wide blade lying at `tip`.
    function spatula(g,hand,tip,w){
        const dx=tip[0]-hand[0], dz=tip[2]-hand[2], l=Math.hypot(dx,dz), u=[dx/l,dz/l], s=[-u[1],u[0]];
        const neck=[tip[0]-u[0]*.10,tip[1]+.035,tip[2]-u[1]*.10];
        const mid=[0,1,2].map(i=>ramp(hand[i],neck[i],.42));
        g.stick(hand.map((v,i)=>v-(neck[i]-v)*.12),mid,.021,'a5603c',7);
        g.stick(mid,neck,.011,COLORS.steel,6);
        const at=(k,half,y,shade)=>[tip[0]+u[0]*k+s[0]*half,y,tip[2]+u[1]*k+s[1]*half,shade];
        const a=[at(-.11,-w*.32,neck[1],1.02),at(-.11,w*.32,neck[1],1.02),at(.07,w/2,tip[1]-.006,1.12),at(.07,-w/2,tip[1]-.006,1.12)];
        g.face(...a,COLORS.steelTop,null,.4);
        g.face(...a.map(([x,y,z])=>[x,y-.006,z,.62]),COLORS.steel,null,0);
    }
    // Along the serving counter, in working order: eggs by the cook, oysters and greens,
    // sauce, a finished plate, clean plates.
    // At running distance the eggs form one small patch. Keep the tray, bowls,
    // sauce bottles and plate stack, but don't render individual pieces of garnish.
    function streetGoods(g,L){
        const x=L.front, y=L.counterTop;
        g.box(x+.06,y,1.9,.34,.13,.40,'b7a88f');
        for(let j=0;j<3;j++)g.box(x+.08,y+.13,1.92+j*.128,.3,.044,.10,'f2c79b');
        for(const [u,z,tint] of [[.44,2.46,'b49383'],[.15,2.5,'719556'],[.38,2.84,'be533e']]){
            g.lathe(x+u,y,z,.126,.12,.126,[[0,.68],[1,1],[1,.79,tint],[.87,0]],'b7b5b5',8);
        }
        for(const u of [.11,.22]){
            g.drum(x+u,y,3,.044,.14,u>.2?'c34b38':'90432e',6);
            g.drum(x+u,y+.14,3,.023,.056,'ffe4ac',5);
        }
        plate(g,x+.3,y,3.24,.155,9);
        g.drum(x+.3,y+.017,3.24,.118,.015,'e39b40',8);
        g.drum(x+.3,y,3.55,.13,.114,'eee5d8',9);
    }
    function goods(g,L,rest){
        const {box,ball,drum,lathe,stick}=g, F=L.front, y=L.counterTop;
        const egg={x:F+.06,z:1.90};
        rest(egg.x+.17,egg.z+.20,.25,.27);
        for(let i=0;i<3;i++) box(egg.x+(i%2)*.012,y+i*.048,egg.z+(i%2)*.014,.34,.042,.40,i%2?'b7a88f':'c8b99e');
        const ey=y+.138;
        for(let i=0;i<4;i++) for(let j=0;j<5;j++){
            if(i===3&&j<3) continue;                            // already cracked into the pan
            ball(egg.x+.05+i*.08,ey+.030,egg.z+.045+j*.077,.032,.040,.032,(i*2+j)%3?'f2c79b':'e8b183',7);
        }
        const bowl=(x,z,r,h,tint,inside)=>{
            rest(x,z,r*1.15,r*1.15);
            lathe(x,y,z,r,h,r,[[0,.66,null,.72],[.82,.97],[1,1.04,'efe4da'],[1,.92,tint,.7],[.72,.84,inside],[.74,0]],tint,14);
        };
        // Shucked oysters in a steel basin, greens in a blue colander.
        bowl(F+.44,2.46,.13,.11,COLORS.steel,'c4bdba');
        for(let i=0;i<9;i++){const a=i*2.4,k=.088*Math.sqrt(i/9);ball(F+.44+k*Math.cos(a),y+.088,2.46+k*Math.sin(a),.034,.02,.026,i%3?'a99e98':'d2c5b6',7);}
        bowl(F+.15,2.50,.13,.11,'4a74b4','2e4c7d');
        for(let i=0;i<8;i++){const a=i*2.4,k=.085*Math.sqrt(i/8);ball(F+.15+k*Math.cos(a),y+.108+.012*(i%2),2.50+k*Math.sin(a),.046,.026,.036,['6fa850','4f8c42','93bf62'][i%3],7);}
        // Sauce pot with its ladle, the spouted kettle and two squeeze bottles.
        bowl(F+.38,2.84,.145,.17,COLORS.steel,'c94f35');
        stick([F+.36,y+.14,2.86],[F+.50,y+.40,2.96],.012,COLORS.steel,6);
        ball(F+.36,y+.135,2.86,.05,.022,.05,'d8653f',8);
        const kx=F+.13, kz=2.80;
        rest(kx,kz,.11,.11);
        lathe(kx,y,kz,.078,.17,.078,[[0,.95,null,.75],[.45,1.05],[.8,.82],[.86,.70,'efe4da'],[1,.2],[1.08,.2,'6a3f45'],[1.12,0]],'a9a0a7',14);
        stick([kx-.06,y+.06,kz-.03],[kx-.165,y+.165,kz-.07],.013,'a9a0a7',6);
        stick([kx+.06,y+.135,kz+.03],[kx+.13,y+.10,kz+.06],.010,'6a3f45',5);
        stick([kx+.13,y+.10,kz+.06],[kx+.07,y+.04,kz+.03],.010,'6a3f45',5);
        for(const [i,tint] of ['8a3a2d','cf4a35'].entries()){
            const x=F+.11+i*.11, z=3.04;
            rest(x,z,.055,.055);
            drum(x,y,z,.037,.13,tint,9);
            lathe(x,y+.13,z,.037,.07,.037,[[0,1],[.35,.45],[1,.14],[1,0]],'f1dcc0',8);
        }
        // Ready for a table: a plate with sauce on top, then the stack of clean ones.
        rest(F+.30,3.24,.18,.18);
        plate(g,F+.30,y,3.24,.165);
        omelette(g,F+.30,y+.018,3.24,.125,{seed:3,sauce:true});
        rest(F+.30,3.55,.15,.15);
        for(let i=0;i<5;i++) plate(g,F+.30,y+i*.022,3.55,.135,10);
    }
    function plate(g,x,y,z,r,n=16){
        g.lathe(x,y,z,r,.03,r,[[0,.6,null,.75],[.8,1,'6f8fc2',1.02],[.95,.96,'fff0d8'],[.45,.70,null,.97],[.45,0]],'fff0d8',n);
    }
    // 收盤區: a small trolley with a basin of used plates and a chopstick tin.
    function returns(g,L){
        const {box,drum,stick}=g, t=L.tray, w=t.x1-t.x0, l=t.z1-t.z0;
        for(const x of [t.x0+.02,t.x1-.05]) for(const z of [t.z0+.02,t.z1-.05]) box(x,.084,z,.03,t.top-.084,.03,'8d848d');
        for(const y of [.34,t.top-.03]) box(t.x0,y,t.z0,w,.03,l,COLORS.steel);
        box(t.x0+.06,.37,t.z0+.05,w-.14,.20,l-.10,'3f64a0');
        g.contact(t.x0+.22,t.top+.002,t.z0+l/2,.24,.21,COLORS.steel,1.09);
        // Open basin: four walls, so the plates inside show from the road.
        const a={x:t.x0+.04,z:t.z0+.04,w:.36,l:l-.08}, h=.11, rim='6f93c9', body='4a74b4';
        box(a.x,t.top,a.z,a.w,.012,a.l,'35568c');
        for(const [x,z,bw,bl] of [[a.x,a.z,.02,a.l],[a.x+a.w-.02,a.z,.02,a.l],[a.x,a.z,a.w,.02],[a.x,a.z+a.l-.02,a.w,.02]]){
            box(x,t.top,z,bw,h,bl,body,null,.3);
            box(x-.004,t.top+h,z-.004,bw+.008,.012,bl+.008,rim,null,0);
        }
        for(let i=0;i<4;i++) plate(g,a.x+.18+(i%2)*.02,t.top+.02+i*.024,a.z+.17-(i%2)*.016,.125,10);
        drum(t.x1-.065,t.top,t.z0+.10,.042,.12,'b7aeb4',8);
        for(let i=0;i<4;i++) stick([t.x1-.065+(i-1.5)*.014,t.top+.05,t.z0+.10],[t.x1-.065+(i-1.5)*.030,t.top+.23,t.z0+.09+(i%2)*.03],.006,'d89a5c',4);
        // Card on a wire at the near edge, above the counter's height.
        for(const x of [t.x0+.06,t.x0+.34]) stick([x,t.top,t.z1-.03],[x,t.top+.44,t.z1-.03],.008,'8d848d',4);
        box(t.x0,t.top+.28,t.z1-.045,.40,.17,.012,'6a3f45');
        g.panel(t.x0+.01,t.top+.29,t.z1-.049,.38,.15,'oysterTray','ffffff',.3);
    }
    // 內用: a steel-topped table with two red plastic stools, sized as in the whitebox.
    function table(g,x,z,i){
        const {box,drum,lathe,stick}=g;
        box(x-.35,.74,z-.35,.70,.035,.70,COLORS.steelTop);
        box(x-.33,.70,z-.33,.66,.04,.66,'8d848d',null,.3);
        for(const a of [-.30,.26]) for(const b of [-.30,.26]) box(x+a,.099,z+b,.04,.60,.04,'8d848d');
        for(const dz of [-.60,.60]) stool(g,x,z+dz);
        g.contact(x+.20,.777,z-.16,.09,.09,COLORS.steelTop,1.09);
        drum(x+.20,.775,z-.16,.045,.13,i?'cf4a35':'4a74b4',9);
        for(let k=0;k<4;k++) stick([x+.20+(k-1.5)*.014,.84,z-.16],[x+.20+(k-1.5)*.030,1.03,z-.16+(k%2)*.02],.006,'d89a5c',4);
        if(i) return;
        // Someone has just started on this one.
        g.contact(x-.08,.777,z+.06,.17,.17,COLORS.steelTop,1.09);
        plate(g,x-.08,.775,z+.06,.15);
        omelette(g,x-.08,.792,z+.06,.11,{seed:5,sauce:true});
        for(const d of [0,.02]) stick([x+.10+d,.786,z-.04],[x+.12+d,.786,z+.20],.005,'d89a5c',4);
    }
    function stool(g,x,z){
        const tint='d8483e';
        g.box(x-.15,.46,z-.15,.30,.045,.30,tint);
        g.box(x-.03,.506,z-.03,.06,.003,.06,'7c2a32',null,0);
        for(const a of [-1,1]) for(const b of [-1,1]) g.box(x+a*.135-.025,.099,z+b*.135-.025,.05,.361,.05,tint);
        for(const a of [-1,1]) g.box(x+a*.135-.012,.24,z-.12,.024,.04,.24,'b93a38',null,0);
    }
    // Stand-in cook: the street's Blender shiba in the Grill pose. Any function (g, mount,
    // layout) can replace it; mount is {x,y,z,yaw} with the origin at the head centre.
    function shiba(g,{x,y,z,yaw},outfit,far){
        if(typeof NightCatalog==='undefined') return;
        const clothes=NightCatalog.outfits[outfit]??NightCatalog.outfits.teal;
        if(far) return NightShopArt.vendor(g,x,y,z,false,{distant:true,clothes});
        if(typeof NightShiba==='undefined') return;
        const co=Math.cos(yaw), si=Math.sin(yaw);
        const model=NightCatalog.resolve({...NightCatalog.preset('squid'),actor:'blender'}).model;
        model(g,(u,h,d)=>[x+co*u-si*d,y+h,z-si*u-co*d],'Grill',clothes);
    }
    // Two thin wisps in the additive pass. That pass only accepts the halo tile by name, so the
    // corners carry UVs that land on the steam tile instead.
    let tiles=null;
    function steam(g,x,y,z){
        const h=tiles?.halo, s=tiles?.oysterSteam;
        if(!h||!s) return;
        const corner=(px,py,pz,u,v)=>{
            const p=[px,py,pz,1];
            p.uv=[(ramp(s[0],s[2],u)-h[0])/(h[2]-h[0]),(ramp(s[1],s[3],v)-h[1])/(h[3]-h[1])];
            return p;
        };
        for(const [dx,dz,w,t] of [[-.14,-.12,.34,.56],[.16,.10,.30,.46]]){
            const a=x+dx-w/2, b=x+dx+w/2, d=z+dz;
            g.face(corner(a,y+t,d,0,0),corner(b,y+t,d,1,0),corner(b,y,d,1,1),corner(a,y,d,0,1),'ffffff','halo',0);
        }
    }
    // Mounts and clearances: griddle, hand to tip, cook's axes, the way in.
    function drawGuides(g,L){
        const line=(a,b,hex,r=.012)=>g.stick(a,b,r,hex,4), v=L.vendor;
        for(let i=0;i<24;i++){
            const p=k=>[L.griddle.x+L.griddle.r*Math.cos(k*Math.PI/12),L.griddle.rim+.01,L.griddle.z+L.griddle.r*Math.sin(k*Math.PI/12)];
            line(p(i),p(i+1),'3ff0ff');
        }
        line(L.hand,L.tip,'ff5fa2');
        line([v.x,v.y,v.z],[v.x-.7*Math.sin(v.yaw),v.y,v.z-.7*Math.cos(v.yaw)],'ff5fa2');
        line([v.x,.1,v.z],[v.x,v.y+.5,v.z],'ffffff');
        for(const z of [L.entry.z0,L.entry.z1]) line([L.front,.12,z],[L.back-.2,.12,z],'a6ff7a');
    }

    // Public entry. Places the geometry itself, because round lettering needs to know the side.
    // Returns the triangle count of the opaque pass.
    function lot(g,side,options={}){
        const F=SPEC.front, B=F+SPEC.depths[options.size??1], from=g.opaqueCount();
        g.place(side,options.z??0);
        draw(g,side,layout(F,B),options);
        return (g.opaqueCount()-from)/3;
    }

    // Tiles live in a strip of their own under the shared 1024² atlas, whose last gaps are too
    // small. `atlas` returns the same object with a taller canvas and every UV rescaled, so it
    // has to run after the other atlas functions (they assume a square canvas).
    const STRIP=200;
    const TILES={oysterSign:[0,0,336,108],oysterMenu:[0,116,336,76],oysterTile:[344,0,128,192],oysterOmelette:[480,0,120,120],
        oysterSteam:[608,0,72,120],oysterSeat:[688,0,64,188],oysterSlips:[760,0,156,116],oysterTray:[760,124,156,60]};
    // Separate running layout. Keep the sign legible, scale micro-details using
    // their original paint coordinates and keep four pixels of bleed on all sides.
    const STREET_TILES={oysterSign:[0,0,264,88],oysterMenu:[272,0,256,56],
        oysterTile:[536,0,56,88],oysterOmelette:[600,0,88,88],oysterSteam:[696,0,48,80],
        oysterSeat:[752,0,32,88],oysterSlips:[792,0,112,84],oysterTray:[912,0,104,40]};
    function atlas(materials,{street=false}={}){
        const old=materials.canvas, uv=materials.uv, w=old.width, h=old.height+(street?96:STRIP);
        const canvas=document.createElement('canvas');
        canvas.width=w; canvas.height=h;
        const c=canvas.getContext('2d');
        c.drawImage(old,0,0);
        for(const key of Object.keys(uv)) uv[key]=[uv[key][0],uv[key][1]*old.height/h,uv[key][2],uv[key][3]*old.height/h];
        for(const [name,[x,y,tw,th]] of Object.entries(street?STREET_TILES:TILES)){
            c.save();c.translate(x+4,old.height+y+4);c.beginPath();c.rect(0,0,tw,th);c.clip();
            const [,,pw,ph]=TILES[name];
            c.scale(tw/pw,th/ph);
            paint[name](c,pw,ph);c.restore();
            // Repeat the border into the 4 px gutter, so distant mip levels do not darken seams.
            const l=x+4, t=old.height+y+4;
            c.drawImage(canvas,l+1,t,1,th,l-4,t,4,th);c.drawImage(canvas,l+tw-2,t,1,th,l+tw,t,4,th);
            c.drawImage(canvas,l-4,t+1,tw+8,1,l-4,t-4,tw+8,4);c.drawImage(canvas,l-4,t+th-2,tw+8,1,l-4,t+th,tw+8,4);
            uv[name]=[(x+5)/w,(old.height+y+5)/h,(x+tw+3)/w,(old.height+y+th+3)/h];
        }
        materials.canvas=canvas;
        tiles=uv;
        return materials;
    }
    const ink='#3a1f32', paper='#fff0bb', red='#b8343c';
    function type(c,text,x,y,size,color,max){
        c.font='900 '+size+'px "Noto Serif CJK TC","Songti TC","DFKai-SB",serif';
        c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.fillText(text,x,y,max);
    }
    function oval(c,x,y,rx,ry,color,angle=0){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,angle,0,Math.PI*2);c.fill();}
    const paint={
        // Blue with paper lettering. Cream discs would look like the snacks on the route.
        oysterSign(c,w,h){
            const letters=[...TEXT.sign], cell=w/letters.length;
            c.fillStyle='#2c4684';c.fillRect(0,0,w,h);
            letters.forEach((ch,i)=>{
                const x=cell*(i+.5);
                c.save();c.translate(x,h/2);c.scale(cell/h,1);
                const g=c.createRadialGradient(0,-h*.12,4,0,0,h/2);
                g.addColorStop(0,'#4468b4');g.addColorStop(1,'#2c4684');
                oval(c,0,0,h/2,h/2,g);
                c.strokeStyle='#f4d4b0';c.lineWidth=5;c.beginPath();c.arc(0,0,h*.44,0,Math.PI*2);c.stroke();
                type(c,ch,2,5,h*.64,'#1f2c5a');
                type(c,ch,0,2,h*.64,paper);
                c.restore();
            });
        },
        oysterMenu(c,w,h){
            c.fillStyle=paper;c.fillRect(0,0,w,h);
            const cell=w/TEXT.menu.length;
            TEXT.menu.forEach(([name,price],i)=>{
                if(!i){c.fillStyle=red;c.fillRect(0,0,cell,h);}
                else {c.fillStyle='#b8644277';c.fillRect(cell*i-1,10,2,h-20);}
                type(c,name,cell*(i+.5),h*.36,25,i?ink:paper,cell-8);
                type(c,price,cell*(i+.5),h*.74,20,i?red:'#ffcf77',cell-12);
            });
        },
        // Small glazed tiles, full counter height: one cobalt course near the top.
        oysterTile(c,w,h){
            const nx=6, ny=9, a=w/nx, b=h/ny;
            c.fillStyle='#8d93ad';c.fillRect(0,0,w,h);
            for(let j=0;j<ny;j++) for(let i=0;i<nx;i++){
                const band=j===1, k=(i*i+j*3+i*j)%4;
                c.fillStyle=band?['#3d5fa6','#4468b0'][i%2]:['#e3dcd9','#ebe2db','#dcd7da','#e8dfdb'][k];
                c.fillRect(i*a+1,j*b+1,a-2,b-2);
                c.fillStyle=band?'#6a8acb':'#f3ece4';c.fillRect(i*a+2,j*b+2,a-4,1.5);
            }
        },
        // Egg over translucent starch, browned at the edge, with chopped greens.
        oysterOmelette(c,w,h){
            const g=c.createRadialGradient(w/2,h/2,8,w/2,h/2,w/2);
            g.addColorStop(0,'#f6d27c');g.addColorStop(.62,'#f0b94f');g.addColorStop(.9,'#d8913a');g.addColorStop(1,'#b96f2c');
            c.fillStyle=g;c.fillRect(0,0,w,h);
            for(let i=0;i<16;i++) oval(c,16+i*37%(w-30),14+i*53%(h-28),11+i%4*2,6+i%3*2,['#fff2cfcc','#fbe2a0','#f7cf6d'][i%3],i);
            for(let i=0;i<9;i++) oval(c,20+i*47%(w-38),18+i*29%(h-34),8,4,'#e2c9a3cc',i*1.7);
            for(let i=0;i<26;i++){
                const x=15+i*41%(w-28), y=13+i*67%(h-26);
                oval(c,x,y,7,2.8,['#5c9647','#3f7a3a','#86b257'][i%3],i*1.3);
            }
            for(let i=0;i<14;i++) oval(c,10+i*31%(w-18),9+i*59%(h-18),2.4,1.6,'#a8632caa',i);
        },
        oysterSteam(c,w,h){
            for(const [x,y,rx,ry,a] of [[.5,.78,.26,.18,.34],[.42,.56,.22,.2,.26],[.58,.36,.2,.2,.18],[.48,.18,.16,.15,.10]]){
                c.save();c.translate(w*x,h*y);c.scale(1,ry*h/(rx*w));
                const g=c.createRadialGradient(0,0,0,0,0,rx*w);
                g.addColorStop(0,`rgba(255,236,214,${a})`);g.addColorStop(1,'rgba(255,236,214,0)');
                c.fillStyle=g;c.fillRect(-w,-h,w*2,h*2);c.restore();
            }
        },
        oysterSeat(c,w,h){
            c.fillStyle='#2c4684';c.fillRect(0,0,w,h);
            c.strokeStyle='#f4d4b0';c.lineWidth=3;c.strokeRect(5,5,w-10,h-10);
            const letters=[...TEXT.seat], step=(h-24)/letters.length;
            letters.forEach((ch,i)=>type(c,ch,w/2,12+step*(i+.5)+1,Math.min(38,step*.9),paper));
        },
        // Red paper slips on the dining-room wall, one dish each, with a little wall between.
        oysterSlips(c,w,h){
            c.fillStyle='#f1c79e';c.fillRect(0,0,w,h);
            const step=w/TEXT.wall.length;
            TEXT.wall.forEach((text,i)=>{
                const x=step*i+4, y=3+(i%2)*4, sw=step-8, sh=h-12;
                c.fillStyle=i%2?'#c23b36':red;c.fillRect(x,y,sw,sh);
                const k=sh/[...text].length;
                [...text].forEach((ch,j)=>type(c,ch,x+sw/2,y+k*(j+.5)+1,Math.min(27,k*.9),paper));
            });
        },
        oysterTray(c,w,h){
            c.fillStyle=paper;c.fillRect(0,0,w,h);
            c.strokeStyle='#4a74b4';c.lineWidth=4;c.strokeRect(5,5,w-10,h-10);
            type(c,TEXT.tray,w/2,h/2+2,27,ink,w-20);
        }
    };
    // The shader's warm pool for each side: [distance from the road centre, z].
    const lamp=[3.35,1.9];
    return {TEXT,COLORS,SPEC,PARTS,TILES,STRIP,layout,lot,atlas,lamp};
})();
if(typeof module!=='undefined') module.exports=I1Oyster;
