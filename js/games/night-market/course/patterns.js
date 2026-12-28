'use strict';
// fun=patterns, the road of the home entry since 2026-12-27 (fun=old: the one before). 3D page only.
// The street, the visitors, the stalls, the canopies and the big scenes stay as they are. What
// changes is how much of them there is and how close together (docs/night-market/planning/
// 2026-12-26-new-patterns.html, docs/night-market/research/study-subway-road.md):
//   twenty   hand-made sections of things the street already has, between the usual ones
//   metres   a section keeps its length in metres and the run goes from 11 to 22 m/s in 180 s,
//            so the time to react shrinks by itself. The usual sections stop shrinking at `floor`.
//   rests    next to none. Bubble tea and the gates stay, without the long clear road round them.
//   canopies the street beside them is no longer the easy way
//   head-on  running straight into anything ends the run, catching an edge is a stumble
// The cones with a rod (jump or slide, either will do) are new on the street.
//
// A player who comes back should not know the next section by heart, so none of the twenty is laid
// down as it is written (forms=fixed does that, for comparing):
//   parts    which thing to jump or slide, how long the walls and the gaps are, queue or stalls,
//            end to start, left to right
//   halves   the first half of one and the second half of another (forms=whole leaves these out: a
//            section is made as a set-up and what follows, and a trade often breaks the two apart)
// Every form has a number, and tools/night-market/fun/pattern-forms.js goes through all of them: each
// has a way through for a player who is a little late.
//
// One character is 3 m. Three lanes, left to right, then the line of snacks:
//   Q  queue   C  stalls   R  an oncoming visitor   =  a canopy to run on, // the ramp to it
//   j  scooter (jump)   s  sign (slide)   e  the cones (either)   x  one of the three by lot (1/4, 1/4, 1/2)
//   snacks: a b c  the street of a lane,  A B C  its canopies,  1 2  between two lanes
const NightPatterns=(()=>{
    const CELL=3;
    const RULES={
        speedStart:11, speedMax:22, speedCapSec:180,    // evenly faster, then level
        floor:.6,       // the usual sections never get less than this much of their usual time
        after:.7,       // seconds from the end of a stall row to the next section, at the least
        share:.7,       // of the ordinary sections, how many are one of the twenty
        opens:[0,15,35],// seconds from which the easy, the middling and the hard ones may come
        apart:[10,.7],  // clear road from the last thing of a section to the next section: metres, and seconds, at the least
        rest:.8,        // a rest with only snacks in it…
        rows:[12,18],   // …after this many rows, in place of 6 to 9
        tea:2.4,        // a rest with bubble tea in it
        gate:[.7,2.4],  // seconds from the start of a gate's rest to the gate, and to its end
        events:[8,4],   // seconds between two big scenes, at least and at random on top, before shrinking
        scene:.8,       // the big scenes made of beats, how much of their usual time at the start…
        least:{C:.66,other:.5},  // …and at the least: the posts have the shortest beat
        roofs:[2,3],    // ordinary sections between two canopies, in place of 1 or 2
        bag:['C','waves','C','waves','E3'],   // big scenes, in place of one each: riding the truck takes long and asks little
        street:15,      // metres between two things to jump or slide beside a canopy
        hop:.21,        // seconds between the three snacks over a scooter
        halves:.35,     // how often a section that comes up trades its second half with another one of the bag
        forms:64, mixes:8,       // numbered forms of one of the twenty, and of a pair of halves
        joint:4,        // cells of clear road between two halves
        // exit=close. In seconds, so that it is as tight at the start as at full speed: how long both
        // walls stand, from the runner's back leaving them (body, metres) to the visitor, which gaps count
        // as too easy and are closed up, when the first one comes and how long until the next.
        exit:{walls:1.05,gap:.51,body:.3,loose:[.6,1.5],shut:.35,first:[20,45],every:[110,150]},
        long:8          // a queue of up to this many cells may be stalls instead
    };
    // level: 0 easy, 1 middling, 2 hard, by the slack that is left at full speed
    // cut: where the first half ends and where the second begins (0: has none)
    const ALL=[
        // Walls that change side
        {id:'A1',level:1,cut:[9,9],rows:[
            'QQQQQQ..............QQQQQ..',
            'QQQQQQ......QQQQQ..........',
            '............QQQQQ...QQQQQ..',
            'cccccccc21aaaaaaaa1bbbbbbbb']},
        {id:'A2',level:2,cut:[10,14],rows:[
            '..QQQQQQQ................x..',
            '..QQQQQQQ......QQQQQQQQQQQ..',
            '......x........QQQQQQQQQQQ..',
            'cccccccccc2b1aaaaaaaaaaaaaaa']},
        {id:'A3',level:1,cut:[14,14],rows:[
            '..CCCCCCCCCCCCCCCCCCCCCCCC..',
            '....x......x......x......x..',
            '..CCCCCCCCCCCCCCCCCCCCCCCC..',
            'bbbbbbbbbbbbbbbbbbbbbbbbbbbb']},
        {id:'A4',level:2,cut:[10,10],rows:[
            'CCC...CCC.........CCC...CCC..',
            'CCC.........CCC.........CCC..',
            '......CCC...CCC...CCC........',
            'cccc2bbbbb1aaaaa1bbbbb2cccccc']},
        {id:'A5',level:0,cut:[14,14],rows:[
            'QQQQQQQQ........QQQQQQQQQ..',
            '.........CCCC..............',
            '....x..............CCC.....',
            'bbbbbb2ccccccc2bbbbbbbbbbbb']},
        {id:'A6',level:1,cut:[0,13],rows:[
            '....QQQQQQQQQQQQQQQQQQ..',
            '...........CCCCCCCCCCC..',
            '.............e......x...',
            'bbbbbb2ccccccccccccccccc']},
        // Canopies
        {id:'B1',level:0,cut:[8,0],rows:[
            '..//====......====......',
            '.........====...........',
            'QQQQQQQQQQQQQQQQQQQQ....',
            '....AAAA1BBBB1AAAA.aaaaa']},
        {id:'B2',level:1,cut:[14,17],rows:[
            '..//=========.....R.......R...',
            '..QQQQQQQQQQQ.........R.......',
            '....j.................R...R...',
            '....AAAAAAAAA.a1bbbb1aaa1bbbbb']},
        {id:'B3',level:0,cut:[13,14],rows:[
            '..//======.......e............',
            'QQQQQQQQQQQQ.......//======...',
            'QQQQQQQQQQQQQQQQQQQQQQQQQQQ...',
            '....AAAAAA.aa1bbb....BBBBBB.bb']},
        // A canopy or bays beside oncoming visitors
        {id:'C1',level:2,cut:[11,11],rows:[
            'CCCC.......CCCCCCCCCCC.......',
            '.......R........R........R...',
            'CCCCCCCCCCCCC.......CCCCCCCCC',
            'bbbbb1aaa1bbbb2ccc2bbbb1aaaaa']},
        {id:'C2',level:0,cut:[14,14],rows:[
            '..//==========..........e...',
            '......R....R....R....R......',
            '......e.......QQQQQQQ.......',
            '....AAAAAAAAAA.aaaaaaaaaaaaa']},
        {id:'C3',level:1,cut:[14,15],rows:[
            '..QQQQQQQQQQQQQQQQQQQQQQQ..',
            '......RR.........RR........',
            '...........RR.........RR...',
            'ccccccccc2bbbb2ccccc2bbbbbb']},
        // Posts
        {id:'D1',level:2,cut:[9,11],rows:[
            '.......C...........C.......',
            '.C...........C...........C.',
            '.......C...........C.......',
            'aaaa1bbbbb2ccccc2bbbbb1aaaa']},
        {id:'D2',level:1,cut:[14,14],rows:[
            '...j......e......s......e..',
            '...e......s......j......s..',
            '...s......j......e......j..',
            'bbbbbbbbbbbbbbbbbbbbbbbbbbb']},
        // Oncoming visitors in the middle
        {id:'E1',level:1,cut:[9,12],rows:[
            '............QQQQQQQQQQQ...',
            '...RR...R.......RR...RR...',
            'QQQQQQQQ..................',
            'aaaaaaaaa1b2cccccccccccccc']},
        {id:'E2',level:1,cut:[10,10],rows:[
            '......j.........e.......s..',
            '....RRR......RRR......RRR..',
            '......e.........s.......e..',
            'aaaaaaaaaaaaaaaaaaaaaaaaaaa']},
        // Waves
        {id:'F1',level:2,cut:[18,12],rows:[
            '....R...........x.......R...',
            '....R...........R...........',
            '................R.......R...',
            'cccccccc2b1aaaaaaaaa1bbbbbbb']},
        {id:'F2',level:0,cut:[13,13],rows:[
            '....R.................R.....',
            '.......R...........R........',
            '..........R.....R...........',
            'cccccccc2bbbbbbbb2cccccccccc']},
        // Doors
        {id:'G1',level:2,cut:[12,8],rows:[
            '.........CC...........CC..',
            '..CC.....CC...........x...',
            '..CC..................CC..',
            'aaaaa1b2ccccc2bbbbbbbbbbbb']},
        {id:'G2',level:0,cut:[13,13],rows:[
            '...CCC...........CCC........',
            '..........R......CCC........',
            '...CCC..................R...',
            'bbbbbbb2cccccccccccccc2bbbbb']},
    ];
    for(const s of ALL)if(s.rows.length!==4||s.rows.some(r=>r.length!==s.rows[0].length))throw Error('patterns.js: '+s.id);
    const ACROSS={1:-.5,2:.5}, LANE={a:-1,b:0,c:1};
    const BY=Object.fromEntries(ALL.map(s=>[s.id,s]));
    // --- one section, many forms --------------------------------------------------------------
    // key: 'A1', or 'A1C3' for the first half of A1 and the second of C3, 'A1c3' with that one mirrored.
    const SWAP={a:'c',c:'a',A:'C',C:'A',1:'2',2:'1'};
    const mirror=r=>[r[2],r[1],r[0],r[3].replace(/[acAC12]/g,c=>SWAP[c])];
    const open=(r,i)=>r[0][i]==='.'&&r[1][i]==='.'&&r[2][i]==='.';
    const cutRows=(r,a,b)=>r.map(x=>x.slice(a,b));
    function join(key){
        const p=BY[key.slice(0,2)], back=key.slice(2), q=BY[back.toUpperCase()];
        let f=cutRows(p.rows,0,p.cut[0]), b=cutRows(q.rows,q.cut[1]);
        if(back!==back.toUpperCase())b=mirror(b);
        let n=f[0].length, k=0;
        while(open(f,n-1))n--;
        while(open(b,k))k++;
        f=cutRows(f,0,n);b=cutRows(b,k);
        // The snacks lead from the lane where one half ends to the lane where the other begins.
        const at=c=>'abc'.indexOf(c.toLowerCase()), x=at(f[3].match(/[abc](?=[^abc]*$)/i)[0]), y=at(b[3].match(/[abc]/i)[0]);
        let line='abc'[x];
        for(let l=x;l!==y;l+=Math.sign(y-x))line+=Math.min(l,l+Math.sign(y-x))?'2':'1';
        const gap=['','',''].map(()=>'.'.repeat(RULES.joint));
        if(/[ABC]$/.test(f[3]))line='.'+line.slice(1);     // a canopy may end a metre later than written
        const from=f[0].length+RULES.joint;
        return [...gap.map((g,i)=>f[i]+g+b[i]),f[3]+line.padEnd(RULES.joint,'abc'[y])+b[3],'1'.repeat(from)+'2'.repeat(b[0].length)];
    }
    // Where nothing begins or ends, a stretch of road may be a cell shorter or a cell or two longer.
    function stretch(r,draw,hard){
        const same=(i,j)=>r.every(x=>x[i]===x[j]), plain=i=>/^[.QC=]{3}$/.test(r[0][i]+r[1][i]+r[2][i]);
        const out=r.map(()=>'');
        for(let i=0,j;i<r[0].length;i=j){
            for(j=i+1;j<r[0].length&&same(i,j);)j++;
            let n=j-i;
            if(n>1&&plain(i)){
                const d=draw();
                n+=d<.4?(hard&&n<4?0:-1):d<.65?0:d<.9?1:2;
            }
            for(const k in out)out[k]+=r[k][i].repeat(n);
        }
        return out;
    }
    // Form number n of a section. Always the same for the same number. A pair has a fifth row that
    // tells the halves apart, for the catalog.
    function form(key,n,make){
        const both=key.length>2, p=BY[key.slice(0,2)];
        let h=n+1;
        for(const c of key)h=Math.imul(h^c.charCodeAt(0),0x01000193)>>>0;
        const draw=make(h);
        let r=both?join(key):p.rows;
        if(!both&&n%2&&TURN.has(key))r=r.map(x=>[...x].reverse().join(''));
        r=stretch(r,draw,levelOf(key)>1);
        // Any of the three will do wherever there is one, and so will either wall.
        return r.map((x,i)=>i<3?x.replace(/[jsex]|Q+|C+/g,m=>{
            const d=draw();
            if(m[0]==='C')return d<.4?m.replace(/C/g,'Q'):m;
            if(m[0]==='Q')return d<.4&&m.length<=RULES.long?m.replace(/Q/g,'C'):m;
            return d<.25?'j':d<.5?'s':'e';
        }):x);
    }
    const levelOf=key=>Math.max(BY[key.slice(0,2)].level,key.length>2?BY[key.slice(2).toUpperCase()].level:0);
    // Those that also work from the end to the start.
    const TURN=new Set(['A1','A2','A4','C1','C3','D1','D2','E1','E2','F1','F2','G1','G2']);
    // Any first half goes with the second half of any other, mirrored (small letter) or not, except
    // these: they ask for too little (pattern-forms.js dull).
    const DULL='A1E1 A2E1 A4B3 A4a5 A4b3 A5B3 A5E1 A5a1 A5b3 A5c2 A5e1 B1A1 B1A5 B1B3 B1E1 B1F2 B1a5 B1b3 B1e1 B1f2 B2A1 '+
        'B2A2 B2A5 B2B3 B2C2 B2E1 B2F2 B2a5 B2b3 B2c3 B2e1 B2g2 B3A1 B3A2 B3A5 B3C2 B3F2 B3a5 B3c3 B3e1 B3g2 C1e1 '+
        'C2A1 C2A2 C2A5 C2B3 C2D1 C2E1 C2F2 C2a5 C2b3 C2c3 C2d1 C2e1 C2g2 C3A5 C3B3 C3a5 C3b3 D1A5 D1B3 D1a5 D1b3 '+
        'E1A1 E1A2 E1B3 E1b3 F2A5 F2B3 F2b3 F2e1 G2E1 G2e1';
    const pairs=(p,q)=>p!==q&&BY[p].cut[0]&&BY[q].cut[1]?[p+q,p+q.toLowerCase()].filter(k=>!DULL.includes(k)):[];
    // How much of its usual time a section still gets: its metres stay, down to `floor`.
    const scale=v=>Math.max(RULES.floor,Math.min(1,RULES.speedStart/v));
    const depth=t=>Math.min(.95,.5+.45*t/60);

    // forms: 'fixed' for the twenty as written, 'whole' without halves, a key for that one only, or nothing.
    function create({rng,height,forms,exit,leap=0}){
        // Snacks over a jump: the outer two and the top one. leap: the height the jump is raised to.
        const side=1.72+(leap?(leap-1.84)*.54:0), peak=2.55+(leap?leap-1.84:0);
        const fixed=forms==='fixed', whole=forms==='whole', only=!fixed&&!whole&&forms&&(BY[forms]||BY[forms.slice(2).toUpperCase()]&&pairs(forms.slice(0,2),forms.slice(2).toUpperCase()).includes(forms))?forms:null;
        const log=[];           // what came up and where, for the tools
        let draw,bag,open,last,exitAt;
        const one=a=>a[Math.floor(draw()*a.length)];
        function reset(seed){
            draw=rng.make(seed^0x2b6d1);
            bag=[];open=0;last=[];log.length=0;
            exitAt=exit?between(RULES.exit.first):Infinity;
        }
        const between=([a,b])=>a+draw()*(b-a);
        // Two walls as long as they take at this speed, nothing in the middle, then the visitor.
        function alley(v){
            const n=Math.ceil(RULES.exit.walls*v/CELL), out=Math.ceil((RULES.exit.gap*v+3)/CELL)+1;
            const wall=()=>'..'+(draw()<.5?'Q':'C').repeat(n)+'.'.repeat(out);
            return {id:'X1',n:0,rows:[wall(),'.'.repeat(2+n+out-2)+'R.',wall(),'b'.repeat(2+n)+'2'+'c'.repeat(out-1)]};
        }
        // Where both side lanes are walls and end together, the first visitor in the middle meets the
        // runner `gap` after the exit. Only ever closer to the walls, so nothing behind gets tighter.
        function close(w,o0,s0,v){
            const E=RULES.exit, made=w.obstacles.slice(o0), end=o=>o.z+o.len;
            const run=(lane,at)=>{
                const list=made.filter(o=>(o.kind==='queue'||o.kind==='cart')&&o.lane===lane&&end(o)<=at).sort((p,q)=>q.z-p.z);
                if(!list.length)return null;
                let from=list[0].z;
                for(const o of list){if(from-end(o)>1)break;from=o.z;}
                return [from,end(list[0])];
            };
            for(const o of made.filter(o=>o.kind==='rider'&&o.lane===0).sort((p,q)=>p.zMeet-q.zMeet)){
                const l=run(-1,o.zMeet), r=run(1,o.zMeet);
                if(!l||!r)continue;
                const tail=Math.max(l[1],r[1]), gap=(o.zMeet-tail-E.body)/v;
                if((Math.min(l[1],r[1])-Math.max(l[0],r[0]))/v<E.shut || gap<E.loose[0] || gap>E.loose[1])continue;
                if(made.some(q=>q!==o&&q.lane===0&&(q.zMeet??q.z)>tail-1&&(q.zMeet??q.z)<o.zMeet))continue;
                const was=o.zMeet, to=tail+E.body+E.gap*v;
                o.zMeet=to;o.z-=was-to;
                // Snacks that would now wait behind the visitor go to the lane the line leads to.
                const food=w.snacks.slice(s0), side=food.find(s=>s.z>tail&&Math.abs(s.lane)===1)?.lane??1;
                for(const s of food)if(s.lane===0&&!s.roof&&s.z>to-.25*v&&s.z<was+3)s.lane=side;
            }
        }
        // Every one of them once before any comes back. A new level joins what is left of the bag.
        function pick(t,v){
            if(t>=exitAt){exitAt=t+between(RULES.exit.every);return alley(v);}
            while(open<RULES.opens.length && t>=RULES.opens[open]){
                const fresh=ALL.filter(s=>s.level===open);
                bag=rng.shuffle([...bag,...fresh],draw);
                open++;
            }
            if(!bag.length)bag=rng.shuffle(ALL.filter(s=>s.level<open),draw);
            const at=Math.max(0,bag.findIndex(s=>!last.includes(s.id)));
            const s=bag.splice(at,1)[0];
            last=[s.id,...last].slice(0,4);
            return fixed?s:vary(only?{id:only}:s);
        }
        // Another form of it. Two that trade their second halves still show each half once in a bag.
        function vary(s){
            let key=s.id;
            if(s.rows && !whole && draw()<RULES.halves){
                const with_=bag.map((q,i)=>({i,a:q.rows?pairs(s.id,q.id):[],b:q.rows?pairs(q.id,s.id):[]})).filter(m=>m.a.length&&m.b.length);
                if(with_.length){
                    const m=one(with_);
                    key=one(m.a);
                    bag[m.i]={id:one(m.b)};
                }
            }
            const n=Math.floor(draw()*(key.length>2?RULES.mixes:RULES.forms));
            return {id:key,n,rows:form(key,n,rng.make)};
        }
        const due=()=>draw()<RULES.share;
        const hurdle=()=>{const r=draw();return r<.25?'scooter':r<.5?'sign':'bar';};
        // A scooter stands half a metre further back, so its middle is where the others are.
        function low(a,kind,lane,z){
            return a.obstacle(kind,lane,kind==='scooter'?z-.6:z,a.zone===2?{festival:true}:{});
        }
        function place(a,s){
            const {world:w,v}=a, flip=draw()<.5?-1:1, from=a.z, at=i=>from+i*CELL;
            const o0=w.obstacles.length, s0=w.snacks.length, end=at(s.rows[0].length), hurdles=[], decks=[];
            const row=(kind,lane,z,n)=>{
                const step=kind==='cart'?2:2.8, len=kind==='cart'?1.6:2.6;
                for(let k=0;k*step+len<=n*CELL+.01;k++)a.obstacle(kind,lane,z+k*step,k?{row:true}:{});
            };
            s.rows.slice(0,3).forEach((line,i)=>{
                const lane=(i-1)*flip;
                for(const m of line.matchAll(/=+|Q+|C+|[Rjsex]/g)){
                    const c=m[0][0], z=at(m.index), n=m[0].length;
                    if(c==='=')decks.push({lane,z,len:4*Math.round(n*CELL/4),ramp:line[m.index-1]==='/'});
                    else if(c==='Q')row('queue',lane,z,n);
                    else if(c==='C')row('cart',lane,z,n);
                    else if(c==='R')a.obstacle('rider',lane,z,{});
                    else{
                        const kind={j:'scooter',s:'sign',e:'bar'}[c]||hurdle();
                        low(a,kind,lane,z);
                        hurdles.push({lane,z,over:kind==='scooter'||kind==='bar'&&draw()<.6});
                    }
                }
            });
            decks.sort((p,q)=>p.z-q.z).forEach((d,i)=>{
                const next=decks[i+1], hop=next && next.z-d.z-d.len<2*CELL;
                a.obstacle('roof',d.lane,d.z,{market:true,section:1,variantName:'pattern',overlap:hop?4:12,len:d.len,
                    ramp:d.ramp,entry:d.ramp?'truck':null,turn:hop?next.lane-d.lane:0,gap:!!hop});
            });
            snacks(w,s,flip,at,v,hurdles);
            if(exit)close(w,o0,s0,v);
            for(const o of w.obstacles.slice(o0))o.piece=s.id;
            log.push({id:s.id,n:s.n,z:a.z,end,flip,rows:s.rows});
            // combo: made as a whole, so no other pass rearranges it.
            return {end,rows:4,combo:true,...(decks.length?{roofEnd:end}:{})};
        }
        const FOOD=['cutlet','tea','skewer','sausage'];
        function snacks(w,s,flip,at,v,hurdles){
            const path=s.rows[3], kind=one(FOOD), apart=RULES.hop*v;
            const put=(lane,z,y,more)=>w.snacks.push({lane,z,y,kind,got:false,gold:false,roof:false,...more});
            for(let i=0,run=0;i<path.length;i++){
                const c=path[i];
                run=c===path[i-1]?run+1:0;
                if(c==='.')continue;
                const z=at(i);
                if(ACROSS[c]){
                    const up=/[ABC]/.test(path[i-1]||'')&&/[ABC]/.test(path[i+1]||'');
                    // leap: no snack between two roofs. Their lines run side by side as far as both roofs go.
                    if(leap && up){
                        const mid=z+CELL/2;
                        for(const side of [path[i-1],path[i+1]]){
                            const lane=LANE[side.toLowerCase()]*flip;
                            if(w.obstacles.some(o=>o.kind==='roof' && o.lane===lane && o.z<mid-.3 && o.z+o.len>mid+.3))put(lane,mid,height+.75,{roof:true});
                        }
                        continue;
                    }
                    put(ACROSS[c]*flip,z+(up?CELL/2:0),up?height+1.2:.75,{crossing:1.8,roof:up});
                    continue;
                }
                const lane=LANE[c.toLowerCase()]*flip;
                if(c!==c.toLowerCase()){put(lane,z+CELL/2,height+.75,{roof:true});continue;}
                // Up over what you jump and down under what you slide. The rest of the line keeps clear of it.
                const h=hurdles.find(h=>h.lane===lane && Math.abs(h.z-z)<(h.over?1.6*apart:2.2));
                if(!h){if(run%7<5)put(lane,z,.75);}
                else if(!h.done){
                    h.done=true;
                    if(!h.over)put(lane,h.z+.15,.48,{gold:true});
                    else for(const k of [-1,0,1])put(lane,h.z+.15+k*apart,k?side:peak,{gold:!k});
                }
            }
        }
        // Beside a canopy of the usual sections every open lane gets something to jump or slide each
        // `street` metres, side by side, so staying down is no way out.
        function busy(a,o0,s0){
            const w=a.world, made=w.obstacles.slice(o0), roofs=made.filter(o=>o.kind==='roof');
            if(!roofs.length)return;
            const a0=Math.min(...roofs.map(o=>o.z)), a1=Math.max(...roofs.map(o=>o.z+o.len));
            const apart=RULES.hop*a.v, land=Math.max(9,.75*a.v);     // time to drop off a canopy first
            const clear=(lane,z)=>!roofs.some(o=>o.lane===lane && z>o.z-(o.ramp?18:9) && z<o.z+o.len+land) &&
                !w.obstacles.some(o=>o.lane===lane && o.kind!=='roof' && Math.abs((o.zMeet??o.z)-z)<RULES.street-4);
            for(let z=a0+4;z<a1-2;z+=RULES.street)for(const lane of [-1,0,1]){
                if(!clear(lane,z))continue;
                const kind=hurdle(), over=kind==='scooter'||kind==='bar'&&draw()<.6;
                low(a,kind,lane,z).piece='street';
                let n=s0;
                const near=over?1.6*apart:2.2;
                for(let i=s0;i<w.snacks.length;i++){
                    const s=w.snacks[i];
                    if(s.lane!==lane||s.roof||Math.abs(s.z-z)>near)w.snacks[n++]=s;
                }
                w.snacks.length=n;
                const put=(at,y,gold)=>w.snacks.push({lane,z:at,y,kind:'skewer',got:false,gold,roof:false});
                if(!over)put(z+.15,.48,true);
                else for(const k of [-1,0,1])put(z+.15+k*apart,k?side:peak,!k);
            }
        }
        // Where the next section may begin.
        function after(w,o0,v,end){
            let last=-Infinity;
            for(let i=o0;i<w.obstacles.length;i++){
                const o=w.obstacles[i];
                last=Math.max(last,(o.zMeet??o.tailMeet??o.z)+(o.supply?0:o.len));
            }
            return Math.max(end,last+Math.max(RULES.apart[0],RULES.apart[1]*v));
        }
        // Two visitors in one lane: the slower one comes first, or the other would walk through them.
        function order(w,o0){
            for(const lane of [-1,0,1]){
                const list=w.obstacles.slice(o0).filter(o=>o.kind==='rider'&&o.lane===lane&&o.actor&&!o.event).sort((p,q)=>p.zMeet-q.zMeet);
                const roles=list.map(({actor,approach,bear,len})=>({actor,approach,bear,len})).sort((p,q)=>p.approach.speed-q.approach.speed);
                list.forEach((o,i)=>Object.assign(o,roles[i]));
            }
        }
        // A visitor comes from no further off than the next thing that stands in the lane. Until the
        // runner is near enough they wait there, instead of walking through it.
        function hold(w){
            for(const lane of [-1,0,1]){
                const list=w.obstacles.filter(o=>o.lane===lane&&o.kind!=='sign').sort((p,q)=>(q.zMeet??q.z)-(p.zMeet??p.z));
                let next=null;
                for(const o of list){
                    if(o.supply){next=null;continue;}
                    if(o.kind==='rider'&&next){
                        const front=next.kind==='rider'?next.zMeet:next.z-(next.ramp?10:0), room=front-o.zMeet-o.len-.4;
                        const along=next.kind==='rider'&&(next.approach?.speed??0)>=(o.approach?.speed??0);
                        o.hold=Math.max(0,along?room+(next.hold??Infinity):room);
                    }
                    next=o;
                }
            }
        }
        // After every other pass. A scene has seen to its own street, except the split.
        function finish(a,o0,s0,block){
            const {world:w}=a;
            if(block.event?block.event.id==='split':!block.combo)busy(a,o0,s0);
            order(w,o0);
            block.end=after(w,o0,a.v,block.end);
            hold(w);
        }
        // The parts of road-style.js it changes.
        return {name:'patterns',log,reset,words:WORDS,firstSnacks:[6,4],lesson:false,opening:2,
            // No calm spells, and everything opens up within a minute and a half.
            begin(a){a.calm=false;a.d=depth(a.world.t+(a.z-a.world.dist)/a.v);},
            squeeze:scale,packed:true,after:RULES.after,roofs:RULES.roofs,
            section:a=>due()?place(a,pick(a.world.t+(a.z-a.world.dist)/a.v,a.v)):null,
            // The scenes made of beats keep their metres, like the rest of the road.
            scenes:{kinds:RULES.bag,apart:k=>RULES.events.map(s=>s*k),hurdle,
                pace:(v,id)=>Math.max(RULES.least[id]??RULES.least.other,RULES.scene*Math.min(1,RULES.speedStart/v))},
            finish,rest:RULES.rest,tea:RULES.tea,gate:RULES.gate,restSnacks:false};
    }
    const WORDS={
        zh:{nmIntro:'路上更擠了，正面撞上就結束，擦到邊只會絆一下。',nmStartHintHtml:'三角錐：跳過或滑過都行'},
        en:{nmIntro:'A busier street. Running straight into anything ends the run.',nmStartHintHtml:'Traffic cones: jump or slide.'}
    };
    // What the page's settings become.
    const tune=c=>Object.assign(c,{speedStart:RULES.speedStart,speedMax:RULES.speedMax,speedCapSec:RULES.speedCapSec,speedTop:0,speedLinear:true,
        warmupSec:1.6,restSec:RULES.rest,groupMin:RULES.rows[0],groupMax:RULES.rows[1],headOn:true});
    return {RULES,ALL,CELL,pairs,form,create,tune};
})();
