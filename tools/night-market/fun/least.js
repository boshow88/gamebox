// The fewest swipes a road can be survived with, and what each lane asks for. One solver and one
// ruler for our road and for the Subway Surfers road of subway-road.js, so the two can be compared
// without a player: nobody's skill, taste for snacks or reaction time is in these numbers.
//   node tools/night-market/fun/least.js ours [routes] [seconds] [extra query, e.g. '&fun=patterns']
//   node tools/night-market/fun/least.js subway <chunks-full.json> <chunks-basic.json> [routes] [seconds]
// The runner of the solver is simplified: a lane, a height (street or roof) and the timing of each
// game's own jump, slide and lane change. It sees everything ahead and never makes a mistake.
'use strict';
const HZ=30,LANES=[-1,0,1];
const OPEN=0,WALL=1,SHUT=2,JUMP=3,SLIDE=4,EITHER=5,RAMP=6;
const CODE={wall:WALL,shut:SHUT,jump:JUMP,slide:SLIDE,either:EITHER,ramp:RAMP};
// Seconds. clear: from when to when a jump is high enough. keep: how long a drop can still be caught by the next roof.
const OURS={change:()=>.16,air:.62,clear:[.09,.53],slide:.66,fall:.34,keep:.12};
const SUBWAY={change:t=>.3-.1*Math.min(1,t/180),air:.86,clear:[.12,.74],slide:.5,fall:.54,keep:.2};
// things: [{kind,lane,t0,t1}] in seconds -> what stands in every lane at every tick
function grid(things,seconds){
    const T=Math.round(seconds*HZ),street=LANES.map(()=>new Uint8Array(T+HZ*6)),roof=LANES.map(()=>new Uint8Array(T+HZ*6));
    const rank=[0,6,7,4,3,2,1];
    for(const o of things){
        const l=o.lane+1,a=Math.max(0,Math.round(o.t0*HZ)),b=Math.min(T+HZ*6,Math.max(Math.round(o.t1*HZ),Math.round(o.t0*HZ)+1)),c=CODE[o.kind];
        for(let i=a;i<b;i++){if(rank[c]>rank[street[l][i]])street[l][i]=c;if(c===WALL)roof[l][i]=1;}
    }
    return {T,street,roof};
}
function solve(g,P,start=1){
    const {T,street,roof}=g,tick=s=>Math.max(1,Math.round(s*HZ));
    const AIR=tick(P.air),FALL=tick(P.fall),KEEP=tick(P.keep),ROLL=tick(P.slide),C0=Math.round(P.clear[0]*HZ),C1=Math.round(P.clear[1]*HZ),CM=tick(P.change(0));
    // heights: 0 street, 1 roof, then jump from the street, jump from a roof, falling, sliding
    const J=2,K=J+AIR,F=K+AIR,S=F+FALL,H=S+ROLL;
    // lanes: 0-2 standing, then four changes with their ticks
    const CH=[[0,1],[1,0],[1,2],[2,1]],L=3+4*CM,N=L*H;
    let cost=new Uint16Array(N).fill(65535),next=new Uint16Array(N);
    const from=[],did=[];
    cost[start*H]=0;
    let end=T;
    for(let i=0;i<T;i++){
        next.fill(65535);
        const pf=new Uint16Array(N),pa=new Uint8Array(N),dur=tick(P.change(i/HZ));
        let alive=0;
        const go=(l,h,c,s,a)=>{                       // arrive at tick i+1 in lane state l at height h, if that is safe
            const t=i+1;let x=l,y=-1,at=l,into=false;
            if(l>=3){
                const k=l-3,ch=CH[k/CM|0],ph=k%CM;
                const f=ph<dur*.6,to=ph>=dur*.4;
                x=f?ch[0]:ch[1];y=f&&to?ch[1]:-1;at=ph<dur*.5?ch[0]:ch[1];into=true;
            }
            if(h===1&&!roof[at][t])h=F;
            else if(h>=K&&h<F&&h===F-1)h=roof[at][t]?1:F;
            else if(h>=F&&h<S){
                if(roof[at][t]&&h-F<KEEP)h=1;
                else if(h===S-1)h=0;
            }
            for(let n=0;n<2;n++){
                const lane=n?y:x;if(lane<0)continue;
                const w=street[lane][t];
                if(w===OPEN)continue;
                if(w===SHUT)return;
                if(h===1||h>=K&&h<F||h>=F&&h<S&&h-F<KEEP)continue;      // above everything but a full wall
                if(w===WALL){
                    if(!into&&h===0&&street[lane][t-1]===RAMP){h=1;continue;}
                    return;
                }
                if(w===RAMP){if(into&&!(t<3||street[lane][t-3]!==RAMP))return;if(h!==0)return;continue;}
                if(h>=F&&h<S)continue;
                const up=h>=J&&h<K?h-J:-1,low=h>=S;
                if(w===JUMP&&!(up>=C0&&up<=C1))return;
                if(w===SLIDE&&!low)return;
                if(w===EITHER&&!(low||up>=C0&&up<=C1))return;
            }
            const n=l*H+h;
            if(c<next[n]){next[n]=c;pf[n]=s;pa[n]=a;alive++;}
        };
        for(let s=0;s<N;s++){
            const c=cost[s];if(c===65535)continue;
            const l=s/H|0,h=s%H;
            // one tick on
            let nl=l;if(l>=3){const k=l-3,ph=k%CM;nl=ph+1>=dur?CH[k/CM|0][1]:l+1;}
            let nh=h;
            if(h>=J&&h<K)nh=h+1<K?h+1:0;
            else if(h>=K&&h<F)nh=h+1<F?h+1:h;
            else if(h>=F&&h<S)nh=h+1<S?h+1:h;
            else if(h>=S)nh=h+1<H?h+1:0;
            go(nl,nh,c,s,0);
            if(l<3){if(l>0)go(3+(l===1?1:3)*CM,nh,c+1,s,1);if(l<2)go(3+(l===0?0:2)*CM,nh,c+1,s,2);}
            if(h===0||h>=S)go(nl,J,c+1,s,3);
            if(h===1)go(nl,K,c+1,s,3);
            if(h===0||h>=J&&h<K)go(nl,S,c+1,s,4);
            if(h>=K&&h<F)go(nl,1,c+1,s,4);
        }
        from.push(pf);did.push(pa);
        [cost,next]=[next,cost];
        if(!alive){end=i;break;}
    }
    if(end<T)return {ok:false,dead:end/HZ};
    let s=0;for(let i=1;i<N;i++)if(cost[i]<cost[s])s=i;
    const acts=[];let up=0;
    for(let i=T-1;i>=0;i--){const h=s%H;if(h===1||h>=K&&h<F)up++;const a=did[i][s];if(a)acts.push([(i+1)/HZ,'.lrud'[a]]);s=from[i][s];}
    return {ok:true,acts:acts.reverse(),roof:up/T};
}
const pct=(a,b)=>b?a/b:0;
// What the road itself asks, second by second.
function ruler(g,things){
    const {T,street}=g,bad=c=>c!==OPEN&&c!==RAMP,wall=c=>c===WALL||c===SHUT;
    // Seconds until something stands in this lane.
    const left=street.map(s=>{const a=new Float32Array(s.length);let n=9*HZ;for(let i=s.length-1;i>=0;i--){n=bad(s[i])?0:Math.min(9*HZ,n+1);a[i]=n/HZ;}return a;});
    const out={walls:[0,0,0,0],free2:[0,0,0,0],stand:[0,0,0,0]};
    let n=0;
    for(let i=0;i<T;i++){
        out.walls[street.filter(s=>wall(s[i])).length]++;
        out.free2[left.filter(a=>a[i]>=2).length]++;
        for(const a of left)if(a[i]>0){n++;const x=a[i];out.stand[x>=3?3:x>=2?2:x>=1?1:0]++;}
    }
    out.walls=out.walls.map(x=>x/T);out.free2=out.free2.map(x=>x/T);out.stand=out.stand.map(x=>x/n);
    // Barriers, and those in the only lane that is not walled off: no side step, it has to be done.
    let hurdle=0,must=0,mixed=0;
    const seen=new Set();
    street.forEach((s,l)=>{for(let i=1;i<T;i++){
        if(s[i]===s[i-1]||s[i]<JUMP||s[i]>EITHER)continue;
        hurdle++;
        const others=[0,1,2].filter(x=>x!==l),near=x=>{for(let k=Math.max(0,i-4);k<=i+4;k++)if(wall(street[x][k]))return true;return false;};
        if(others.every(near))must++;
    }});
    out.hurdle=hurdle/T*HZ*60;out.must=must/T*HZ*60;
    // How long a wall lasts once it is there.
    const len=[];street.forEach(s=>{let a=-1;for(let i=0;i<=T;i++){const w=i<T&&wall(s[i]);if(w&&a<0)a=i;if(!w&&a>=0){let k=i;while(k<i+4&&k<T&&!wall(s[k]))k++;if(k<i+4&&k<T){i=k;continue;}len.push((i-a)/HZ);a=-1;}}});
    out.wallLen=len;
    // Moments when a new thing arrives in any lane.
    return out;
}
const median=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?s[s.length>>1]:0;};
function ours(route,seconds,extra=''){
    const {load,homeQuery}=require('../night/run'),S=require('../pace/sim');
    const sim=load(homeQuery(route,false)+extra),road=S.survey(sim,seconds+6),things=[];
    const {rampLen,speedStart}=sim.CONFIG,t=road.time;
    for(const o of road.obstacles){
        const v=sim.speedAt(Math.min(t(o.zMeet??o.z),seconds+6));
        const put=(kind,a,b)=>{const t0=t(a);if(t0<seconds+6)things.push({kind,lane:o.lane,t0,t1:Math.min(t(b),seconds+6),from:o.kind,event:o.event?.id});};
        if(o.kind==='roof'){
            if(o.supply){const r=o.len/(v+7.5);put('wall',o.tailMeet-v*r,o.tailMeet);continue;}
            if(o.ramp)put('ramp',o.z-rampLen,o.z+.5);
            put('wall',o.z,o.z+o.len);
        }else if(o.kind==='rider')put('shut',o.zMeet,o.zMeet+o.len*v/(v+(o.approach?.speed??7)));
        else if(o.kind==='scooter')put('jump',o.z+.1,o.z+o.len-.1);
        else if(o.kind==='sign')put('slide',o.z,o.z+o.len);
        else if(o.kind==='bar')put('either',o.z,o.z+o.len);
        else put('shut',o.z,o.z+o.len);
    }
    return {things,road,sim,rests:road.rests.map(([a,b])=>[t(a),t(b)]),params:OURS};
}
function subway(roads,seed,seconds){
    const r=roads.lay(seed,seconds+6);
    return {road:r,params:SUBWAY,things:r.things.map(o=>({kind:o.kind,lane:o.lane,t0:r.time(o.from),t1:r.time(o.to),moving:o.moving}))};
}
const PARTS=[[0,20],[20,40],[40,60],[60,120],[120,180],[180,240]];
function study(list,seconds){
    const rows=[];
    for(const make of list){
        const m=make(),g=grid(m.things,seconds),s=solve(g,m.params),r=ruler(g,m.things);
        rows.push({s,r,m});
    }
    const ok=rows.filter(x=>x.s.ok),per=(a,b)=>ok.map(x=>x.s.acts.filter(k=>k[0]>=a&&k[0]<b).length/(b-a)*60),mean=a=>a.reduce((n,x)=>n+x,0)/a.length;
    const col=f=>mean(rows.map(f)),p=x=>Math.round(x*100)+'%';
    const out={'有解的路':ok.length+'/'+rows.length,'卡死的時間點':rows.filter(x=>!x.s.ok).map(x=>x.s.dead.toFixed(1)).join(' ')||'—',
        '最少要滑幾次／分':mean(per(0,seconds)).toFixed(1)};
    for(const [a,b] of PARTS)if(b<=seconds)out['　第 '+a+'～'+b+' 秒']=mean(per(a,b)).toFixed(1);
    const all=ok.flatMap(x=>x.s.acts.slice(1).map((k,i)=>[k[0]-x.s.acts[i][0],(k[1]==='l'||k[1]==='r'?'s':k[1])!==(x.s.acts[i][1]==='l'||x.s.acts[i][1]==='r'?'s':x.s.acts[i][1])]));
    out['　其中跳或滑行']=p(pct(ok.flatMap(x=>x.s.acts).filter(k=>'ud'.includes(k[1])).length,ok.flatMap(x=>x.s.acts).length));
    out['　0.8 秒內接不同招／分']=(all.filter(k=>k[0]<=.8&&k[1]).length/ok.length/seconds*60).toFixed(1);
    out['最懶走法：最久不用動（秒，中位數）']=median(ok.map(x=>Math.max(...[0,...x.s.acts.map(k=>k[0]),seconds].map((t,i,a)=>i?t-a[i-1]:0)))).toFixed(1);
    out['　在頂上的時間']=p(mean(ok.map(x=>x.s.roof)));
    out['被牆擋住的車道：0 道']=p(col(x=>x.r.walls[0]));out['　1 道']=p(col(x=>x.r.walls[1]));out['　2 道']=p(col(x=>x.r.walls[2]));out['　3 道']=p(col(x=>x.r.walls[3]));
    out['能站著 2 秒不動的車道：0 道']=p(col(x=>x.r.free2[0]));out['　 1 道']=p(col(x=>x.r.free2[1]));out['　 2 道']=p(col(x=>x.r.free2[2]));out['　 3 道']=p(col(x=>x.r.free2[3]));
    out['站在空道，3 秒以上才有東西']=p(col(x=>x.r.stand[3]));out['　1 秒內就有東西']=p(col(x=>x.r.stand[0]));
    out['要跳滑的障礙／分']=col(x=>x.r.hurdle).toFixed(1);out['　兩旁都是牆，只能照做／分']=col(x=>x.r.must).toFixed(1);
    if(rows[0].m.rests)out['安排好的休息占路面']=p(col(x=>x.m.rests.reduce((n,[a,b])=>n+Math.max(0,Math.min(b,seconds)-Math.max(0,a)),0)/seconds));
    out['一道牆多長（秒，中位數）']=median(rows.flatMap(x=>x.r.wallLen)).toFixed(2);
    return {out,rows};
}
module.exports={grid,solve,ruler,ours,subway,study,OURS,SUBWAY,HZ,PARTS,median};
if(require.main===module){
    const [what,...a]=process.argv.slice(2);
    let list,seconds;
    if(what==='subway'){
        const roads=require('./subway-road').open(a[0],a[1]);seconds=+(a[3]||240);
        list=Array.from({length:+(a[2]||12)},(_,i)=>()=>subway(roads,i+1,seconds));
    }else{seconds=+(a[1]||240);list=Array.from({length:+(a[0]||6)},(_,i)=>()=>ours(i+1,seconds,a[2]||''));}
    console.table(study(list,seconds).out);
}
