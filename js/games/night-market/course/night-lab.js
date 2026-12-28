'use strict';
// ?lab=…: what stands in the road besides the ordinary sections. lab=live is the long run's timetable of
// night-scenes.js, which every home run uses; the short modes are drills (night-drills.js); mix and
// posts only replace a late row of posts.
function nightLab(params, profiles){
    const mode=params.get('lab'), get=k=>params.get(k);
    const live=mode==='live';
    // An opening preview uses the same course event as the optional late rotation.
    const preview=live && get('home')==='1' ? get('preview') : null;
    const opening=['stalls','split','climb'].includes(preview);
    const short=NightDrills.modes.includes(mode);
    const scenes=NightScenes(params,profiles), {scene,posts,pillars,truckStyles}=scenes;
    let lastEnd,route,lastTea;
    let draw,bag,nextAt,previous,round,postCount;
    function reset(seed){
        lastEnd=lastTea=-Infinity;
        route=seed;
        scenes.reset(seed);
        if(!live)return;
        draw=GameBoxCore.rng.make(seed^0x721c91);
        bag=[];nextAt=opening?0:15;previous=null;round=postCount=0;
    }
    function refill(kinds=['C','waves','E3']){
        // A relay in every rotation. Fit the occasional short roof
        // between two ground events, never adjacent to another roof.
        bag=GameBoxCore.rng.shuffle([...kinds],draw);
        if(bag[0]===previous || (bag[0]==='E3' && previous==='E1'))
            [bag[0],bag[1]]=[bag[1],bag[0]];
        if(round++%3===1){
            const gap=bag.findIndex((id,i)=>i>0 && id!=='E3' && bag[i-1]!=='E3');
            bag.splice(gap<0?bag.length:gap,0,'E1');
        }
    }
    // Reserve an entire challenge slot before the ordinary generator consumes
    // any randomness. The normal end-of-group logic supplies rest, tea and gates.
    // house: what the road style says about them (road-style.js).
    function schedule(a,lastMeeting,house){
        const {world:w,z:from,v}=a;
        const at=w.t+(from-w.dist)/v;
        if(at<nextAt || a.calm || w.dash>0 || w.graceT>0 || w.slowT>0 ||
            from<w.roofEnd || from-lastMeeting<1.4*v || from-lastTea<7.5*v ||
            (w.gate!==null && from-w.gate<2*v))return;
        const demo=opening && previous===null;
        if(!demo && !bag.length){
            refill(house.kinds);
        }
        const slot=demo?preview:bag.shift();
        // Keep every moving supply truck. From 90 s, vary only the corresponding
        // stall, crowd-only and wave slots, behind the normal recovery checks.
        const late=preview==='late' && w.t>=90;
        if(slot==='C')postCount++;
        const advanced=slot==='C' && postCount%2===0 && preview!=='late';
        const id=late?({C:'stalls',E1:'split',waves:'climb'}[slot]||slot):advanced?'stalls':slot;
        const side=demo?1:draw()<.5?1:-1;
        const pace=['stalls','climb','C','waves'].includes(id)?house.pace(v,id):1;
        const z=t=>from+t*v*pace;
        const stage=scene(w,z,v,side,true,house.hurdle);
        const o0=w.obstacles.length,s0=w.snacks.length;
        let end,beats=0;
        if(id==='stalls'){
            end=stage.stalls();
        }else if(id==='split'){
            end=stage.fork(1.45,-side,0,2);
        }else if(id==='climb'){
            const clear=stage.waves(1.6);
            end=stage.fork(9.65,clear===0?side:0,clear,1);
        }else if(id==='C'){
            beats=postCount===1?4:draw()<.62?5:4;
            // Keep the last snack tempting. Leave the lane occupied for
            // late changes, without penalising a normal swipe at pickup.
            posts(w,z(1.25),v*pace,beats,route^Math.round(from*100),side,stage.put);
            end=z(1.25+beats*1.14+1.1);
        }else if(id==='waves'){
            stage.waves(1.6);
            end=z(1.6+3*2.25+1.35);
        }else{
            stage.relay(id,3.65);
            end=z(3.65+(id==='E3'?4:0)+2.55);
        }
        const event={id,from,end,side,beats,v};
        for(let i=o0;i<w.obstacles.length;i++)w.obstacles[i].event=event;
        for(let i=s0;i<w.snacks.length;i++)w.snacks[i].event=event;
        previous=slot;
        const [least,more]=house.apart(a.squeeze);
        nextAt=at+(end-from)/v+(least+draw()*more);
        return {end,rows:a.rowsLeft,event};
    }
    // Legacy mix keeps section boundaries and only replaces a late pillar segment.
    function revise(a,o0,s0,b,run,guides){
        const {world:w,v}=a;
        if(mode!=='mix' && mode!=='posts')return;
        const start=w.obstacles[o0];
        if(w.obstacles.slice(o0).some(o=>o.parking))return;
        if(!start || start.pillar!==0 || run?.from!==a.z || a.calm || run.d<.35)return;
        const end=b.rewardFrom??b.end;
        if(w.t<15 || (start.z-lastEnd)/v<35 || (start.z-lastTea)/v<9 || w.dash>0 || w.graceT>0)return;
        if(w.gate!==null && (start.z-w.gate)/v<2)return;
        if(a.rowsLeft<=b.rows && (end-start.z)/v<4.32 && w.t+(end-w.dist)/v-w.zoneStart>38)return;
        if(w.obstacles.slice(0,o0).some(o=>o.actor && start.z-o.zMeet<1.5*v))return;
        if((!a.split && a.rowsLeft>b.rows) || (end-start.z)/v<4.08 || w.snacks.slice(s0).some(s=>s.z<end&&(s.gold||s.kind==='boba')))return;
        // Every replaced block ends at a reward or a group boundary. The last
        // meeting has at least .8 s to the boundary, before that recovery.
        const local=w.snacks.splice(s0);
        w.obstacles.length=o0;
        const pool=local.filter(s=>s.z<end);
        const put=(lane,z,y,gold,night)=>w.snacks.push(Object.assign(
            {kind:pool.pop()?.kind||'skewer',got:false},{lane,z,y,gold,night}));
        pillars(w,start.z,v,1.1,3,route^Math.round(a.z*100),1,put,.37,NightDrills.meetingLead(params),false);
        w.snacks.push(...local.filter(s=>s.z>=end));
        const guide=guides.at(-1);
        if(guide?.from===a.z)guide.groups=guide.groups.filter(g=>g===b.bend);
        lastEnd=end;
    }
    function tea(z){lastTea=z;}
    return {mode,live,short,truckStyles,reset,revise,tea,schedule,
        ...(short?NightDrills(params,profiles,scenes):null),
        curb:get('parking')==='street'||(live&&!get('parking'))};
}
