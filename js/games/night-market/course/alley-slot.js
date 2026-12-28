'use strict';
// I5.9b. Only the ordinary queue with a rider and a free lane on opposite
// sides. Keep the original 2.5 s footprint, including its approach snacks.
// No lookahead edits: if the recovery road isn't known yet, pass this one up.
const AlleySlot=(()=>{
    function plan(a,o0,s0,block,{entry,state,seed,queue,recoverySec,spaced,repeat,gap=OncomingExit.RULES.gap}){
        const {world:w,z,v,config:C,kinds:KINDS}=a,R=OncomingExit.RULES;
        const no=why=>({why});
        if(state.chunk===1 || a.calm)return no('phase');
        if(state.sawExit && !repeat)return no('used');
        const made=w.obstacles.slice(o0),old=queue.rider;
        if(queue.queue!==0 || !made.includes(old) || made.some(o=>o!==old && (o.kind!=='queue'||o.lane!==0)))return no('shape');
        const end=block.rewardFrom??block.end;
        if(Math.abs(end-z-2.5*v)>1e-5 || block.rows!==3)return no('shape');

        // Full queue pieces. As in line(), the 0.2 m gaps are
        // narrower than the runner. Neither the route nor the street RNG advances.
        const random=window.GameBoxCore.rng.make(seed^Math.round(z*1000)^0x59b);
        const from=z+.16*v,len=KINDS.queue.len,step=len+.2;
        const n=Math.round((R.closedAim*v+.2)/step),tail=from+(n-1)*step+len;
        const closed=(tail-from)/v,release=tail+C.bodyHalfLen,meet=release+gap*v;
        if(closed<R.closedMin || closed>R.closedMax || meet>end)return no('geometry');
        const now=x=>w.t+(x-w.dist)/Math.max(1,w.speed),t=now(meet);
        if(now(z-.6*v)<R.warmup || z-.6*v-w.dist<=64)return no('warmup');
        if(repeat && t-state.lastExit<90)return no('cooldown');
        if(state.lastGroup===state.group || t-state.lastMeet<R.every || !spaced(t))return no('spacing');
        const next=OncomingExit.following(a,block,{end},C,recoverySec);
        // Reserve the full rider length (even ignoring its relative speed)
        // and allow for acceleration between generation and the next section.
        const recover=meet+old.len+C.bodyHalfLen+(C.speedTop||C.speedMax)*R.recover;
        if(next.kind==='unknown' || recover>next.to || (next.boba!=null && next.boba<recover))return no('follow');
        if([w.gate,next.menu].some(g=>g!=null && Math.abs(g-meet)<(C.speedTop||C.speedMax)*R.menu))return no('menu');
        for(let i=0;i<o0;i++){
            const o=w.obstacles[i];
            if(o.kind==='rider' && Math.abs(o.zMeet-meet)<R.traffic*v)return no('traffic');
            if((o.zMeet??o.z)+o.len>from-.9*v)return no('entry');
        }
        // Include the runner's current dash as well as a possible future pickup.
        const clear=C.dashGraceSec+.4;
        if(from-w.dist<(w.dash*C.dashMul+(w.dash?clear:w.graceT+.4))*(C.speedTop||C.speedMax))return no('dash');
        // A pending first rush pick starts at zero charge. A single gold
        // after that gate cannot trigger it, but five can. Never assume a miss.
        const hasRush=w.build.includes('rush');
        let charge=hasRush?w.charge:0,nearGold=false;
        for(let i=0;i<s0;i++){
            const p=w.snacks[i];
            if(p.z>z-.72*v)return no('entry');
            if(p.kind==='boba' && from-p.z<(C.dashSec*C.dashMul+clear)*(C.speedTop||C.speedMax))return no('dash');
            if(p.gold && !p.got && p.z>=w.dist-.6 && (hasRush || (w.gate!=null && p.z>=w.gate))){
                charge++;
                if(from-p.z<(2*C.dashMul+clear)*(C.speedTop||C.speedMax))nearGold=true;
            }
        }
        if(nearGold && charge>=5)return no('dash');
        // The old guide points to the outside of the centre queue. Reuse
        // exactly its food and the ordinary trail, never the reward or gold.
        const guide=entry?.groups.find(g=>g.type==='avoid' && made.includes(g.obstacle));
        const food=w.snacks.slice(s0).filter(p=>p.z<end);
        if(food.some(p=>!OncomingGreed.free(p) && !guide?.points.includes(p)) ||
            guide?.points.some(p=>!food.includes(p)))return no('food');
        const side=random()<.5?-1:1,moves=[];
        for(let pos=z-.6*v;pos<=release-R.blank*v;pos+=R.spacing*v)moves.push({lane:0,z:pos});
        if(food.length<=moves.length)return no('food');
        for(let pos=release+.42*v;moves.length<food.length;pos+=R.spacing*v){
            if(pos>end-.12*v)return no('food');
            moves.push({lane:side,z:pos});
        }
        const walls=[];
        // A stall on the snack side avoids two rows of queue signs. Both tails
        // align, with no gap wide enough for the runner between adjacent carts.
        for(const lane of [-1,1]){
            const kind=lane===side?'cart':'queue',length=KINDS[kind].len;
            const count=kind==='queue'?n:Math.ceil((tail-from+.4)/2);
            const pitch=(tail-from-length)/(count-1);
            if(pitch<length || pitch-length>=C.bodyHalfLen*2)return no('geometry');
            for(let i=0;i<count;i++){
                walls.push({kind,lane,z:from+i*pitch,len:length,variant:Math.floor(random()*1001),hit:false,row:i>0});
            }
        }
        const rider={...old,lane:0,zMeet:meet,z:meet+C.riderSpeed*(meet-w.dist)/Math.max(1,w.speed)};
        const slot={tails:[tail,tail],closed,release,meet,recover,side,next:next.kind};
        const event={group:state.group,from,end,recover,meet,release,t,variant:'slot',rider,moves:food,log:{slot}};
        return {event,walls,guide,entry,moves};
    }
    function apply(a,o0,{event,walls,guide,entry,moves}){
        const obs=a.world.obstacles;
        obs.splice(o0,obs.length-o0,...walls,event.rider);
        event.moves.forEach((p,i)=>{
            Object.assign(p,moves[i]);
            delete p.crossing;
            delete p.guide;
        });
        if(guide)entry.groups=entry.groups.filter(g=>g!==guide);
        return event;
    }
    return {plan,apply};
})();
