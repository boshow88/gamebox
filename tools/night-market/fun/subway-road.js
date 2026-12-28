// Lays out roads by the rules of the web version of Subway Surfers, for measuring only: where walls,
// barriers, ramps, roofs and coins stand. Our own model of the rules, written from reading the game
// (docs/night-market/research/study-subway-road.md). Its layout file is not in this repository.
//   const roads=require('./subway-road').open('chunks-full.json','chunks-basic.json');
//   roads.lay(seed,seconds) -> {things:[{kind,lane,from,to}], coins, chunks, time, speedAt, end}
//   kind: wall (train, can be stood on)  shut (wall of any height)  jump  slide  either  ramp
// Lengths are the game's own units: a lane is 20 wide, a wagon 60 long, a block 90.
'use strict';
const fs=require('node:fs');
const BLOCK=90,SIGHT=1000,LANE=20,WAGON=60,TOP=180;
const speedAt=t=>110+110*Math.min(1,t/TOP);
// Metres run at time t, and the time at which a point is reached.
const distAt=t=>t<=TOP?110*t+55*t*t/TOP:110*TOP+55*TOP+220*(t-TOP);
const time=d=>{const all=distAt(TOP);return d<=0?d/110:d<=all?(-110+Math.sqrt(12100+4*55/TOP*d))/(2*55/TOP):TOP+(d-all)/220;};
function random(seed){let a=seed>>>0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
// Section names per level. A level adds its own to those before it; none is ever taken away.
const EASY=['train_tops_2','s-s','b-s-b','s-b-s-b','s-s-s-s','tunnel_notrain','choice','train_tops_1'];
const NORMAL=['train_tops_moving','epic','train_tops_moving_multiple','2_tracks','ramp_1','tunnel','train_tops_moving_combined','1_track'];
const HARD=['4_units_3_tracks_choice','4_units_3_tracks_s-b-s-b','4_units_3_tracks_b-s-b','4_units_3_tracks_s-s','4_units_3_tracks_s-s-s-s','bonus_short','bonus_long','pogostick_start'];
const EXPERT=['short_train_tops_moving_multiple','short_2_tracks','short_train_tops_moving','ramp_2','short_train_tops_moving_combined','short_1_track'];
const LEVELS=[EASY,NORMAL,HARD,EXPERT];
const PARTS={'2_tracks':['2_tracks_start',['2_tracks_mid_var_1','2_tracks_mid_var_2'],'2_tracks_end'],
    'short_2_tracks':['short_2_tracks_start',['short_2_tracks_mid_var_1','short_2_tracks_mid_var_2'],'short_2_tracks_end'],
    '1_track':['short_1_track']};
function open(...files){
    const chunks={};
    const find=o=>{
        if(!o||typeof o!=='object')return;
        if(o.components?.RouteChunk){chunks[o.components.RouteChunk._reportedName||o.name]=o;return;}
        for(const v of Object.values(o.children||o))find(v);
    };
    for(const f of files)find(JSON.parse(fs.readFileSync(f,'utf8')));
    const chunk=n=>chunks['default_'+n]||chunks[n];
    const kids=n=>Object.values(n.children||{});
    const speedOf=n=>n.components?.MovingTrainPlaceholder?._speed||0;
    const moves=n=>kids(n).some(k=>speedOf(k)>0||moves(k));
    function lay(seed,seconds){
        const rng=random(seed),pick=a=>a[Math.floor(rng()*a.length)];
        const things=[],coins=[],used=[],picked={tunnel:1,tunnel_notrain:1};
        let pool=EASY.slice(),level=0,next=0,line=[],first=true;
        const add=(kind,x,from,to,more)=>things.push({kind,lane:Math.round(x/LANE),from,to,...more});
        function put(node,at,how){
            const c=node.components||{},p=c.Transform?.position||{x:0,y:0,z:0};
            how={...how};
            if(c.Randomizer&&kids(node).length){put(pick(kids(node)),at,how);return;}
            if(c.RandomizeOffset){
                const r=c.RandomizeOffset.randomOffsets||{},to=[r.left&&-LANE,r.mid&&0,r.right&&LANE].filter(v=>typeof v==='number');
                if(to.length)how.x=pick(to);
            }
            if(c.Mirror)how.flip=rng()<.5;
            const n=node.name,z=at+(p.z||0);
            // Barriers, ramps and coins ignore a drawn middle lane (0 reads as "none"); trains do not.
            const loose=(how.x||p.x||0)*(how.flip?-1:1),firm=(how.x??p.x??0)*(how.flip?-1:1);
            let m;
            if(/Coin \(|Coins \(/.test(n)){
                const y=p.y||0;
                if(y<=50){
                    if(/Line/.test(n))for(let i=0;i<5;i++)coins.push({x:loose,y,z:z+i*30});
                    else if(/Jump/.test(n)){
                        const len=speedAt(time(z))/60*50,k=Math.floor(len/14),off=c.CoinCurve?._curveOffset??.5;
                        for(let i=0;i<k;i++)coins.push({x:loose,y:y+Math.sin(Math.PI*i/k)*22,z:z+i*len/k-len*off,arc:true});
                    }else coins.push({x:loose,y,z});
                }
            }else if(/blocker/.test(n)){
                const kind=/jump/.test(n)?'jump':/roll/.test(n)?'slide':pick(['jump','slide','either','either']);
                add(kind,loose,z,z+10);
                if(/w_coins/.test(n))coins.push({x:loose,y:kind==='jump'?22:0,z,arc:kind==='jump'});
            }else if((m=/gates_(mid|left|right|sides)_group/.exec(n))){
                const shut={mid:[-1,1],left:[0,1],right:[-1,0],sides:[0]}[m[1]];
                for(const l of shut)add('shut',l*LANE,z+126,z+234);
            }else if(/obstacle_group/.test(n))add('jump',loose,z,z+1);
            else if(/pillar_group_place/.test(n))add('shut',loose,z-4,z+5);
            else if((m=/trains_(\d)_|train_sub_(\d)_/.exec(n))){
                const k=+(m[1]||m[2]),len=k*WAGON-2,s=speedOf(node);
                // A moving train comes at the runner: it stands at z when he is at z + 24 k - 90.
                const from=s?(z+s*(z+24*k-90))/(1+s):z,to=s?from+len/(1+s):z+len;
                add('wall',firm,from,to,s?{moving:s}:undefined);
            }else if(/train_ramp/.test(n))add('ramp',loose,z-41,z+31);
            for(const k of kids(node))put(k,at,how);
        }
        const place=name=>{
            const node=chunk(name);
            if(!node)throw Error('no chunk '+name);
            const len=(node.components.RouteChunk._blockCount||0)*BLOCK;
            put(node,next,{});used.push({name,from:next,to:next+len});next+=len;
        };
        next=BLOCK;                                       // the opening scene
        const goal=distAt(seconds)+SIGHT;
        while(next<goal){
            if(!line.length){
                const seen=Math.max(0,next-SIGHT),now=Math.min(3,Math.floor(time(seen)/20));
                let name;
                if(first){name='pogostick_start';first=false;}
                else{
                    while(level<now)pool=[...new Set([...pool,...LEVELS[++level]])];
                    for(const k in picked)if(seen>picked[k])delete picked[k];
                    const left=pool.filter(n=>!picked[n]);
                    name=pick(left.length?left:pool);
                    if(/^tunnel/.test(name))picked.tunnel=picked.tunnel_notrain=seen+2025;else picked[name]=seen+2700;
                }
                for(const part of PARTS[name]||[name]){
                    const id=Array.isArray(part)?pick(part):part;
                    line.push(id);
                    // A short empty piece follows every chunk with a moving train in it.
                    if(moves(chunk(id)))line.push('fallback');
                }
            }
            place(line.shift());
        }
        return {things,coins,chunks:used,time,speedAt,distAt,end:goal-SIGHT,seconds};
    }
    return {lay,chunks};
}
module.exports={open,speedAt,time,distAt,LANE};
