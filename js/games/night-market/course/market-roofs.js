// I5. Both the playable course and the isolated whitebox share the loading ramp and crates.
'use strict';
const MarketRoofs=(()=>{
    const iron='46445b', gold='ffca50';
    // Both entries are ten metres long. The truck is already level over its cab.
    const height=2.22, entryLength=10;
    function surface(entry,metres){
        if(entry==='truck')return height*Math.min(1,metres/5.7);
        return height*Math.min(7,Math.floor(metres/1.25+1e-6))/7;
    }
    // The line along the crates' front edges: what the eye follows up the stairs.
    function edgeLine(entry,metres){
        return entry==='truck'?surface(entry,metres):height*Math.min(1,metres/8.75);
    }

    // Each section starts with two adjacent lanes. In a crossover the
    // remaining street becomes a ramp, never a wall across all lanes.
    function generate(a,index,variant,reentry=false,flow=false,splitLong=false){
        const {rng,v}=a;
        const entry=index%2?'crates':'truck';
        const side=index===0?-1:rng.one([-1,1]);
        const crossing=variant==='cross', wave=variant==='wave', short=variant==='step';
        const central=crossing || wave || (flow && variant==='leap');
        const first=(index===0 || central || rng.float()<.5)?0:side;
        const other=side-first, street=-side;
        const start=a.z+entryLength, u=4*Math.ceil(.9*v/4);
        const gap=Math.max(4,.32*v);
        const decks=[];
        function deck(lane,from,to,turn=0,jump=false,access=null){
            const approach=decks.length?access:entry;
            const o=a.obstacle('roof',lane,start+from,{
                market:true,section:index,len:to-from,ramp:!!approach,entry:approach,
                ...(access?{reentry:true}:{}),
                turn,gap:jump,variantName:variant,overlap:u
            });
            decks.push(o);
            return o;
        }
        // Leave about a second on the street after dropping from the first
        // roof. The 12 m offset fits the 10 m ramp and keeps bays aligned.
        const back=3*u+12;
        if(crossing || wave){
            deck(0,0,2*u,side);
            if(crossing){
                // The third ramp opens just before or as the first side ends.
                // Its top overlaps the middle for at least one whole turn.
                const overlap=(index===0 || rng.float()<.5)?4*Math.floor(u/8):0;
                deck(side,u,back+u,-side);
                deck(0,back,back+2*u,street,false,'truck');
                deck(street,back+u-overlap,back+3*u,0,false,'truck');
            }else{
                // Jump the side gap or cut back via the central deck.
                // Both routes meet on the second side deck and can finish
                // up high. Staying in the middle gives two short drops.
                const last=2*back+u;
                deck(side,u,back+u,0,true);
                deck(0,back,back+3*u,side,false,'truck');
                deck(side,back+u+gap,last+u+gap,-side);
                deck(0,last,last+2*u,0,false,'truck');
            }
        }else if(short){
            deck(first,0,2*u,other-first);
            deck(other,u,3*u);
        }else if(variant==='fork'){
            deck(first,0,2*u,0,true);
            deck(other,u,4*u);
            deck(first,2*u+gap,4*u+gap);
        }else{
            deck(first,0,2*u,other-first);
            if(variant==='shelter'){
                deck(other,u,4*u,first-other);
                deck(first,3*u,5*u);
            }else{
                deck(other,u,3*u,0,true);
                const relay=variant==='relay';
                deck(other,3*u+gap,5*u+gap,relay?first-other:0);
                if(relay)deck(first,4*u+gap,6*u+gap);
            }
        }
        const finish=Math.max(...decks.map(o=>o.z+o.len));
        // Keep the entrance and painted arrows legible. Put gold beyond
        // each decision so a forward jump can land before the next pickup.
        for(const [i,o] of decks.entries()){
            const bypass=variant==='fork' && i===1;
            const stop=o.z+o.len-(o.turn ? 1.05*u : o.gap ? .7*u : .18*u);
            const begin=o.z+u*(o.ramp ? .17 : .54);
            const n=bypass || o.turn || variant==='shelter'?3:4;
            a.snacks(o.lane,begin,n,(stop-begin)/(n-1),()=>height+.75,!bypass,true);
        }
        // Vary the relative risk. Some stretches reward staying down to
        // jump or slide, others offer an easy low-scoring way past a gap.
        const busy=variant==='shelter'||variant==='relay';
        const hazards=wave?[2.3,back/u+1.5,back/u+3.3]:
            busy?[1.2,2.65,4.1]:variant==='fork'||short?[]:[2.3];
        const up=rng.float()<.5;
        for(const [i,t] of hazards.entries()){
            const z=start+t*u;
            const jump=up===(i%2===0);
            a.obstacle(jump?'scooter':'sign',street,z,{festival:a.zone===2});
            a.snacks(street,z,1,1,()=>jump?1.95:.52,busy);
        }
        // A crossover hands the street to a sloped entrance. End the
        // ground trail before its foot so pickups never sit inside it.
        const roadEnd=crossing?decks.at(-1).z-entryLength:finish;
        for(let z=a.z-2;z<roadEnd-1;z+=Math.max(3.8,v*.3)){
            if(hazards.every(t=>Math.abs(z-start-t*u)>v*.38))a.snacks(street,z,1,1);
        }
        // Only the centre start has the street beside it after the first drop.
        // A second ramp here lets ground runners rejoin after their jump/slide.
        // Keep the original finish, snack trails and random stream intact.
        if(reentry && variant==='leap' && first===0){
            const top=start+3*u+entryLength;
            a.obstacle('roof',first,top,{
                market:true,section:index,variantName:variant,variant:decks[0].variant,
                ramp:true,entry:'truck',reentry:true,len:4*Math.floor((finish-top)/4)
            });
        }
        // Split a long side deck on a bay seam. Keep the existing turn on the far lip
        // and reuse the variant, so this optional jump costs no layout random draws.
        if(splitLong && (crossing || wave)){
            const top=decks[crossing?1:3],cut=4*Math.floor(top.len/8);
            a.obstacle('roof',top.lane,top.z+cut+4,{
                market:true,section:index,variantName:variant,variant:top.variant,overlap:u,
                len:top.len-cut-4,turn:top.turn,ramp:false,entry:null,gap:false
            });
            Object.assign(top,{len:cut,gap:true,splitGap:true,turn:0});
        }
        // Let a falling runner land and see the next obstacle before a gate.
        const end=finish+v*1.25;
        return {end,rows:5,roofEnd:end};
    }

    function crate(g,x,y,z,w,h,l,c){
        g.box(x,y,z,w,h,l,c);
        g.box(x-.01,y+h-.052,z-.01,w+.02,.055,l+.02,'ffc67c');
        for(let i=0;i<4;i++)g.box(x+w*(.07+i*.235),y+h*.34,z-.012,w*.15,h*.29,.013,'513848');
    }
    function ramp(g,entry,H){
        if(entry===1){
            for(let i=1;i<=7;i++){
                const z=i*1.25;
                for(let k=0;k<i;k++)for(let j=0;j<2;j++)
                    crate(g,-.56+j*.57,k*H/7,z,.55,H/7,1.23,['c35438','318884','c57e2d'][(i+j+k)%3]);
                for(const s of [-1,1])g.box(s*.53-.055,i*H/7+.008,z,.11,.02,1.23,gold);
            }
            return;
        }
        const truck=entry===0, length=truck?5.7:10, w=truck?.445:.59;
        function plank(x1,x2,z1,z2,dy,color){
            const p=(x,z)=>[x,z*H/length+dy,z];
            g.face(p(x1,z1),p(x2,z1),p(x2,z2),p(x1,z2),color,null,.07);
        }
        plank(-w,w,0,length,0,truck?'bc744a':'73657e');
        for(let z=.34;z<length-.1;z+=.48)plank(-w,w,z,z+.06,.009,truck?'ffc480':'b6b6bf');
        for(const s of [-1,1]){
            const x=w*s;
            plank(x,x-s*.075,0,length,.02,gold);
            g.face([x,0,0],[x,H,length],[x,H-.16,length],[x,-.16,0],iron);
            for(let z=1.2;z<length;z+=1.55)g.box(s*.46-.045,0,z,.09,H*z/length,.09,iron);
        }
        if(!truck)return;
        // A compact blue delivery truck, loaded to the level of the canopy.
        g.box(-.62,.31,5.68,1.24,.46,4.23,'276194');
        g.box(-.63,.76,5.67,1.26,.12,2.9,'68a6bc');
        g.box(-.62,.77,8.58,1.24,H-.83,1.37,'367fbc');
        g.box(-.64,H-.08,8.5,1.28,.08,1.49,'93d4ec');
        g.box(-.55,.36,5.62,1.1,.1,.08,'e8e4c2');
        for(let i=0;i<3;i++)for(let j=0;j<2;j++)
            crate(g,-.6+j*.61,.89+i*(H-.89)/3,5.71,.59,(H-.89)/3,2.81,['357487','d57239','508786'][i]);
        for(const s of [-1,1]){
            for(const z of [6.34,9.19])g.stick([s*.46,.32,z],[s*.66,.32,z],.32,'282239',12);
            g.box(s*.56-.072,.49,5.62,.144,.19,.06,'ff5746');
            g.box(s*.72-.07,H-.47,8.55,.14,.25,.1,'334361');
            g.box(s*.62-.025,H-.55,8.68,.05,.39,1.01,'283856');
            g.box(s*.62-.02,.81,8.64,.04,.18,.87,'6299c7');
            for(const z of [6.34,9.19])g.stick([s*.65,.32,z],[s*.67,.32,z],.14,'cce1e4',10);
            g.box(s*.59-.04,.98,5.67,.08,H-.99,.06,'3475a9');
        }
    }
    // Four-metre bays, built once. Only the front bay needs a detailed counter.
    // The side facing another roof stays dark to separate the two rolled rims.
    function bay(g,outer,front){
        const H=height, color=outer?'365e8b':'367397', trim='ffdf9f';
        g.box(-.58,H-.16,0,1.16,.16,4,color,null,0);
        for(let i=0;i<5;i++){
            const x=-.5+i*.215;
            g.face([x,H+.004,0],[x+.14,H+.004,0],[x+.14,H+.004,4],[x,H+.004,4],
                outer?'5278a2':'5390ad',null,0);
        }
        for(const s of [-1,1]){
            g.box(s*.555-.022,H-.105,0,.044,.125,4,trim,null,0);
            g.box(s*.54-.03,0,.05,.06,H-.12,.07,iron,null,.18);
            const x=s*.549;
            for(let i=0;i<8;i++){
                const z=i*.5;
                g.face([x,H-.12,z],[x,H-.12,z+.5],[x,H-.31,z+.5],[x,H-.31,z],i%2?trim:color,null,0);
            }
        }
        g.box(-.49,.04,.1,.98,.8,3.89,'91503a',null,.14);
        g.box(-.51,.84,.08,1.02,.085,3.92,'ffc790',null,.1);
        if(!front)return;
        for(let i=0;i<8;i++){
            const x=-.58+i*.145;
            g.face([x,H,0],[x+.145,H,0],[x+.145,H-.31,0],[x,H-.31,0],i%2?trim:color,null,.1);
        }
        for(let i=0;i<3;i++)g.box(-.47+i*.325,.23,.075,.29,.42,.04,'dc8947',null,.15);
        for(let i=0;i<5;i++)g.ball(-.4+i*.2,1,.24,.1,.108,.135,i%2?'adc75d':'ff9337',6);
    }
    function kit(r,entries){
        r.mesh('truckEntry',entries?.truck??(g=>ramp(g,0,height)));
        r.mesh('cratesEntry',entries?.crates??(g=>ramp(g,1,height)));
        for(const outer of [0,1]){
            r.mesh('bay'+outer,g=>bay(g,outer,false));
            r.mesh('counter'+outer,g=>bay(g,outer,true));
        }
        for(const dir of [-1,1])r.mesh('cross'+dir,g=>{
            for(const offset of [0,-2.2]){
                const p=(x,z)=>[dir*x,height+.036,z+offset];
                for(const s of [-1,1])g.face(p(.46,0),p(-.06,.89*s),p(-.36,.89*s),p(.16,0),'8affdf',null,0);
            }
        });
        r.mesh('jumpEdge',g=>{
            const stripe=(z,w,color)=>g.face([-.52,height+.03,z],[.52,height+.03,z],
                [.52,height+.03,z+w],[-.52,height+.03,z+w],color,null,0);
            for(const z of [-.38,-1])stripe(z,.31,gold);
            for(const z of [-2.2,-3.5])for(const s of [-1,1]){
                const p=(x,d)=>[x*s,height+.035,z+d];
                g.face(p(0,.58),p(.45,-.18),p(.45,-.66),p(0,.10),gold,null,0);
            }
        });
    }
    function draw(r,o,x,z,reach){
        if(o.entry && z>0)r.prop(o.entry+'Entry',x,z-entryLength);
        const outer=Math.abs(o.lane);
        for(let offset=0;offset<o.len-.001 && z+offset<reach;offset+=4){
            const at=z+offset;
            if(at+4>0)r.prop((!offset && !o.entry?'counter':'bay')+outer,x,at);
        }
        const edge=z+o.len;
        if(edge<=0 || edge>reach+o.overlap)return;
        if(o.turn)r.prop('cross'+o.turn,x,edge-o.overlap*.37);
        if(o.gap)r.prop('jumpEdge',x,edge);
    }
    return {height,entryLength,surface,edgeLine,generate,kit,draw,ramp};
})();
