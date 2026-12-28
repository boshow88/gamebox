'use strict';
// A drill: one scene at a steady speed with a result of its own (?lab=E1, C, waves…, from
// prototypes/night-lab.html on branch night-market-i1). Never a score.
//   NightDrills(params, profiles, scenes) → {
//     tune(CONFIG)                 the speed asked for
//     start(G, seed, speedAt)      lays the whole drill; G.nightFinish is when it is over
//     landed(G), result(G, won)    what the run came to, in the player's words
//   }
const NightDrills=(params,profiles,{scene,pillars,posts,approach})=>{
    const get=k=>params.get(k), mode=get('lab'), sign=get('mirror')==='1'?-1:1, easy=get('room')==='wide';
    // Leave a beat after the switch, but keep even the shortest visitor in
    // the lane until it is too late to wait in front of the middle stall.
    const meetingLead=NightDrills.meetingLead(params);
    const rate=Number(get('v'));
    const tune=c=>{
        c.speedTop=0;
        if(get('v')!=='rise')c.speedStart=c.speedMax=[11,15,19].includes(rate)?rate:15;
    };
    function start(G,seed,speedAt){
        const z=t=>t*G.speed+(get('v')==='rise'?8*(t*t/150-t*t*t/67500):0);
        const {put,actor,relay,waves}=scene(G,z,G.speed,sign);
        const v=G.speed;
        G.nextRowZ=Infinity;
        G.nightFinish=({park:8,alley:8})[mode]||14;
        if(mode==='ramp'){
            const entry=get('entry')==='crates'?'crates':'truck';
            G.obstacles.push({kind:'roof',market:true,lane:sign,z:z(3)+10,len:24,overlap:12,ramp:true,entry});
            G.nightFinish=6.8;
        }else if(mode.startsWith('E')){
            relay(mode,5);
        }else if(mode==='C'){
            const n=Number(get('beats')),count=[3,4,5].includes(n)?n:5;
            const lag=({10:.15,15:.10,20:.05})[Number(get('after'))]??(get('bite')==='last'?.025:meetingLead);
            G.nightFinish=4.7+count*(easy?1.48:1.14);
            if(get('bite')==='live')posts(G,z(3),speedAt(5),count,seed,sign,put);
            else pillars(G,z(3),speedAt(5),easy?1.48:1.14,count,seed,sign,put,easy?.54:get('bite')==='last'?.26:.37,lag,get('density')==='80');
        }else if(mode==='waves'){
            waves(4);
        }else if(mode==='park'||mode==='alley'){
            const head=z(5);
            const roles=['head','red','cream','blue','red','end'];
            if(mode==='park')G.obstacles.push({kind:'scooter',lane:sign,z:z(2.5),len:1.5});
            for(const [i,parking] of roles.entries()){
                G.obstacles.push({kind:'cart',lane:sign,z:head+i*2,len:1.6,parking,row:i>0});
                if(mode==='alley')G.obstacles.push({kind:'cart',lane:-sign,z:head+i*2,len:1.6,row:i>0,variant:1});
            }
            if(mode==='alley')approach(G,0,head+11.9+speedAt(6)*(get('meet')==='early'?.41:.51),'boar');
        }else if(mode==='cast'){
            Object.keys(profiles).forEach((id,i)=>actor(0,5+5*i,id));
            G.nightFinish=44;
        }
        track(G);
    }
    // References survive normal cleanup of collected snacks and passed roofs.
    function track(G){
        G.trial={total:G.snacks.length,truck:G.obstacles.find(o=>o.supply),
            lip:G.snacks.find(s=>s.tag==='lip'),gold:G.snacks.find(s=>s.tag==='gold'),second:G.snacks.find(s=>s.tag==='second'),
            boarded:false,transferred:false};
    }
    function landed(G){
        const r=G.trial,o=r.truck;
        if(!o || G.stumbles)return;
        if(Math.abs(G.px)<=.5 && G.dist>=o.z && G.dist<=o.z+o.len)r.boarded=true;
        if(r.boarded && G.px*sign>.5)r.transferred=true;
    }
    function result(G,escaped){
        const r=G.trial,food=r.total?'小吃 '+G.snacksEaten+' / '+r.total+'　':'';
        let title='順利通過',hint='重試會遇到相同的路線';
        if(!escaped)title='撞上了';
        else if(G.stumbles)title='踉蹌過關';
        else if(r.truck&&!r.boarded)title='從地面通過';
        else if(r.truck&&!r.transferred)title='踩上車頂';
        else if(r.lip&&!r.lip.got)title='接上棚頂';
        else if(r.gold?.got&&r.second.got)title=mode==='E3'?'完整接力成功':'抓到空檔了';
        else if(r.gold && (r.gold.got||r.second.got))title='空檔吃到一串';
        else if(r.transferred)title=mode==='E3'?'接上棚頂，穩穩通過':'借車過街成功';
        else if(r.gold)title='安全通過';
        else if(r.total && r.total===G.snacksEaten)title='小吃全拿到了';
        if(r.truck&&!r.boarded)hint='從黃邊跳向中道，對準藍車頂下滑快落';
        else if(r.truck&&!r.transferred)hint='踩到車頂就再上滑，跳往'+(sign===1?'右':'左')+'棚';
        else if(r.lip&&!r.lip.got)hint='吃到黃邊前最後一串再起跳，向中道快落';
        else if(r.gold && (!r.gold.got||!r.second.got||G.stumbles))hint='第一組過後切進中道，快落吃兩串，再往'+(sign===1?'左':'右')+'閃下一組';
        else if(mode==='C' && (G.stumbles||!escaped||G.snacksEaten<r.total))hint='過攤回中吃串，每次都往沒來客的那側閃';
        return {title,message:food+'失誤 '+(G.stumbles+(escaped||G.deathReason==='caught'?0:1))+' 次',hint,
            badge:!escaped?'skull':G.stumbles||G.snacksEaten<r.total?'fast-forward':'trophy',button:'再試一次'};
    }
    return {tune,start,landed,result};
};
NightDrills.modes=['ramp','E1','E2','E3','C','waves','park','cast','alley'];
NightDrills.meetingLead=params=>params.get('collision')==='legacy'?.075:.05;
