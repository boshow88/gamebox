'use strict';
// The same meeting slot can host different actors. Width and length are in metres.
// Keep this stream separate from the trail, street and challenge generators.
function marketCast(lively,factor=1){
    const shape=(w,len,speed,bike=false)=>({w,len,speed:speed*factor,bike,need:'around'});
    const bike=shape(1.14,1.5,lively?8:7,true),ox=shape(1.16,2,lively?3.5:3);
    const dog=shape(1.10,1.30,lively?2.9:2.5),walk=lively?1.8:1.5;
    const roles={bear:bike,boar:bike,cases:ox,greens:ox,solo:shape(.95,.86,walk),
        duo:shape(1.22,1.70,walk),pair:dog,trio:dog};
    let random,bag,previous,alternate;
    function reset(seed){
        random=window.GameBoxCore.rng.make(seed^0x599b);
        bag=[];previous=null;alternate=null;
    }
    function assign({world:w},start){
        for(let i=start;i<w.obstacles.length;i++){
            const o=w.obstacles[i];
            if(o.kind!=='rider')continue;
            if(!bag.length){
                // Every five meetings include both bikes and one of each pedestrian family.
                // A second shuffle uses the other costumes. Avoid repeating an identical profile at the seam.
                const {shuffle}=window.GameBoxCore.rng;
                if(!alternate)alternate=[['cases','greens'],['solo','duo'],['pair','trio']].map(pair=>shuffle(pair,random));
                bag=shuffle(['bear','boar',...alternate.map(pair=>pair.pop())],random);
                if(!alternate[0].length)alternate=null;
                if(previous && roles[previous]===roles[bag.at(-1)]){
                    const i=bag.findIndex(id=>roles[id]!==roles[previous]);
                    [bag[4],bag[i]]=[bag[i],bag[4]];
                }
            }
            const actor=bag.pop(),profile=roles[actor];
            previous=actor;
            o.actor=actor;
            o.approach=profile;
            o.bear=actor==='bear';
            o.len=profile.len;
            o.z=o.zMeet+profile.speed*(o.zMeet-w.dist)/Math.max(1,w.speed);
        }
    }
    return {reset,assign,roles};
}

// G and X share a rest-group limit and the last meeting time. Keep separate event
// records for the simulator and previews, releasing references as sections pass.
const NightTraffic={
    create({useG,useX,practice,greedy,alley,riders,alleyPlan,lively}){
        const gap=lively?.51:OncomingExit.RULES.gap;
        const greed=[];      // I5.9 G: each queue scooter whose snacks now run toward it
        // Why queue scooters were or were not given the line, for the tools. Reset every run.
        const trafficStats={};
        const oncomingExit=useX?{chunk:0,group:0,events:[],log:[],count:{},keep:64}:null;
        let lastTraffic=null,group=0,groupDone=true;
        // Keep physical meetings separate from the G/X cooldown. Even a
        // jumpable pillar or queue scooter counts for the spread comparison.
        const recent=[];
        let seed;
        const spaced=t=>alleyPlan!=='spread' ||
            (!recent.length || t-recent.at(-1)>=15) && (recent.length<2 || t-recent[0]>=30);
        function remember(event){
            if(riders==='bear')event.rider.bear=true;
            lastTraffic={t:event.t,group:event.group};
            if(oncomingExit){
                if(!event.chain){oncomingExit.sawExit=true;oncomingExit.lastExit=event.t;}
                oncomingExit.lastMeet=event.t;
                oncomingExit.lastGroup=event.group;
            }
        }
        function reset(routeSeed){
            seed=routeSeed;
            recent.length=0;
            if(oncomingExit){
                oncomingExit.events.length=oncomingExit.log.length=0;
                Object.assign(oncomingExit,{chunk:0,group:0,lastMeet:undefined,lastGroup:undefined,count:{},sawExit:false,lastExit:undefined,slots:{}});
            }
            greed.length=0;
            lastTraffic=null;
            group=0;
            groupDone=true;
            for(const k in trafficStats)delete trafficStats[k];
        }
        function drill(a,course){
            return practice==='exit'?OncomingExit.drill(a,oncomingExit.chunk,course):null;
        }
        function revise(a,o0,s0,block,{rec,entry,recoverySec}){
            // A rest resets rowsLeft: the next section starts a new group.
            if(groupDone)group++;
            groupDone=a.rowsLeft-block.rows<=0;
            while(greed.length && greed[0].end<a.world.dist)greed.shift();
            const {world}=a,t0=world.t+(a.z-world.dist)/Math.max(1,world.speed);
            // Try the original stall conversion first. Never run G over its scooter.
            if(oncomingExit){
                const state=oncomingExit;
                state.chunk++;
                state.group=group;
                while(state.events.length && state.events[0].end<world.dist-10)state.events.shift();
                if(rec)OncomingExit.revise(a,o0,s0,block,{rec,entry,state,variant:alley,gap,drill:practice==='exit',
                    cfg:a.config,recoverySec,onEvent:remember});
            }
            if(useG && !rec)queueTraffic(a,o0,s0,block,{entry,recoverySec,t0});
            if(alleyPlan==='spread'){
                for(let i=o0;i<world.obstacles.length;i++){
                    const o=world.obstacles[i];
                    if(o.kind!=='rider')continue;
                    recent.push(t0+(o.zMeet-a.z)/a.v);
                    if(recent.length>2)recent.shift();
                }
            }
        }
        function queueTraffic(a,o0,s0,block,{entry,recoverySec,t0}){
            // In spread mode, leave a close queue as a jumpable low scooter.
            // No rider is removed, even when this is the third in 30 seconds.
            const candidate=alleyPlan==='spread' && OncomingGreed.find(a.world.obstacles.slice(o0));
            if(candidate && !spaced(t0+(candidate.rider.zMeet-a.z)/a.v)){
                trafficStats.spread=(trafficStats.spread||0)+1;
                return;
            }
            const done=OncomingGreed.revise(a,o0,s0,{t0,last:lastTraffic,group,practice:!!practice,
                lead:greedy?OncomingGreed.RULES.lead+.04:OncomingGreed.RULES.lead});
            if(done){
                const why=done.why||'applied';
                trafficStats[why]=(trafficStats[why]||0)+1;
                if(!done.why){
                    done.end=block.end;
                    greed.push(done);
                    remember(done);
                }else if(alleyPlan && done.why==='apart'){
                    const state=oncomingExit;
                    const plan=AlleySlot.plan(a,o0,s0,block,{entry,state,seed,gap,queue:done,recoverySec,spaced,repeat:alleyPlan==='repeat'});
                    const reason=plan.why||'applied';
                    state.slots[reason]=(state.slots[reason]||0)+1;
                    if(plan.event){
                        const event=AlleySlot.apply(a,o0,plan);
                        state.events.push(event);
                        remember(event);
                    }
                }
            }
        }
        return {records:{oncomingExit,greedRecords:greed,trafficStats},reset,drill,revise,endGroup(){groupDone=true;}};
    }
};
