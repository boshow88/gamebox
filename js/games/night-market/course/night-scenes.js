'use strict';
// The hand-made scenes of the night run and how each is built, in metres: a line of posts with
// visitors between them, waves of oncoming visitors, a relay over a moving truck, a fork with a way
// over the roofs, and stalls to weave through. One geometry for both callers: the drills
// (night-drills.js) and the long run's timetable (night-lab.js). Neither decides here when or why.
//   NightScenes(params, profiles) → {
//     scene(G, z, v, side, live, hurdleKind) → {put, relay, waves, fork, stalls}: each adds its
//         obstacles and snacks to G, z(t) being where the runner is t seconds in
//     posts(…), pillars(…), approach(…)      the pieces a drill also uses on their own
//     truckStyles, reset(seed)
//   }
// Who comes, in which lane and in what paint are streams of their own, so none of them moves the road.
const NightScenes=(params,profiles)=>{
    const get=k=>params.get(k), mode=get('lab'), live=mode==='live';
    function approach(G,lane,zMeet,actor,extra={},speed=G.speed){
        const shape=profiles[actor];
        const o={kind:'rider',lane,zMeet,z:zMeet+shape.speed*(zMeet-G.dist)/speed,
            actor,approach:shape,len:shape.len,bear:actor==='bear',...extra};
        G.obstacles.push(o);
        return o;
    }
    function pillars(G,start,v,spacing,n,seed,mirror,put,lead,lag,missing){
        const random=GameBoxCore.rng.make(seed^0x52a6a6);
        // Draw visitors independently so changing the cast cannot telegraph the safe lane.
        const draw=GameBoxCore.rng.make(seed^0x7c31);
        const shuffle=list=>GameBoxCore.rng.shuffle(list,draw);
        const bikes=shuffle(['bear','boar']);
        const people=shuffle([['cases','greens'],['solo','duo'],['pair','trio']].map(pair=>shuffle(pair)[0]));
        const actors=shuffle([bikes[0],people[0],people[1],bikes[1],people[2]].slice(0,n));
        const skip=missing?1+Math.floor(GameBoxCore.rng.make(seed^0x8015)()*n):0;
        let previous;
        for(let i=0;i<=n;i++){
            const z=start+i*spacing*v;
            const post={kind:'cart',len:1.6,lane:0,z,pillar:i,variant:i%3,night:true};
            G.obstacles.push(post);
            if(!i){previous=post;continue;}
            const lane=random()<.5?mirror:-mirror;
            if(i!==skip && !(mode==='C' && get('density')==='0')){
                const role=get('visitors')==='bikes'?(i%2?'bear':'boar'):actors[i-1];
                approach(G,lane,z-lag*v,role,{night:i,pillarRider:i},v);
            }
            for(const offset of [.38,.19,0]){
                put(0,z-v*(lead+offset),.75,false,i);
                // The snack canvas sits above WebGL. Clip each row behind its own stall.
                G.snacks.at(-1).exitTail=previous;
            }
            previous=post;
        }
    }
    // Separate streams keep the roadmap and the openings stable when art changes.
    const fixed=get('lineup')==='fixed'||(!live && get('second')==='single');
    const lanes=[-1,0,1],roles=Object.keys(profiles);
    let castDraw,laneDraw,lastFront;
    const dropPairs=roles.flatMap(a=>roles.filter(b=>b!==a && (!profiles[a].bike || profiles[b].bike)).map(b=>[a,b]));
    const pick=(list,random)=>list[Math.floor(random()*list.length)];
    function dropPair(){
        if(fixed)return ['solo','bear'];
        // A fast bike leading a walker in the same lane would pass through
        // the walker on approach. Keep that order out, even at low speed.
        const pair=pick(dropPairs.filter(([a])=>a!==lastFront),castDraw);
        lastFront=pair[0];
        return pair;
    }
    const overtake=!fixed&&get('lineup')!=='legacy';
    // Use the same bike overtake in the standalone drill and live four-wave sections.
    function waveRows(){
        const delays=[0,.6,.35,.15];
        if(fixed)return [[[1,'solo',0],[-1,'bear',0]],[[1,'boar',0],[-1,'trio',.6]],
            [[0,'duo',0],[1,'bear',.35]], [[-1,'cases',0],[1,'pair',.15]]];
        const cast=GameBoxCore.rng.shuffle(roles.slice(),castDraw);
        const bikes=cast.filter(id=>profiles[id].bike);
        const walkers=cast.filter(id=>!profiles[id].bike);
        const openings=[];
        const rows=delays.map((delay,i)=>{
            // Each wave leaves one clear lane. No third consecutive free pass.
            const choices=i>=2 && openings[i-1]===openings[i-2]?lanes.filter(k=>k!==openings[i-1]):lanes;
            const clear=pick(choices,laneDraw);
            openings.push(clear);
            // The last gold skewer must be one swipe away from safety.
            const first=clear && i!==2?0:pick(lanes.filter(k=>k!==clear),laneDraw);
            if(overtake){
                // Keep the first arrival tied to the skewer timing, on either lane.
                const other=-clear-first, bike=bikes[i%bikes.length];
                return castDraw()<.5 ? [[first,bike,0],[other,walkers[i],.18]] :
                    [[first,walkers[i],.18],[other,bike,0]];
            }
            return [[first,cast[2*i],0],[-clear-first,cast[2*i+1],delay]];
        });
        if(overtake)return rows;
        // At 11 m/s a bike at the back of wave 2 can otherwise cross
        // the next walker near the horizon. Exchange roles, never lanes.
        for(const a of rows[1])for(const b of rows[2]){
            if(a[0]===b[0] && a[2] && profiles[a[1]].bike && !profiles[b[1]].bike)
                [a[1],b[1]]=[b[1],a[1]];
        }
        return rows;
    }
    // Paint rolls never advance the lane or obstacle streams.
    let truckDraw,trucks,lastTruck;
    const styles=['cobalt','ivory','legacy'];
    const fixedTruck=styles.includes(get('relay'))?get('relay'):live?null:'cobalt';
    const truckStyles=fixedTruck?[fixedTruck]:styles;
    function nextTruck(){
        if(fixedTruck)return fixedTruck;
        if(!trucks.length){
            trucks=GameBoxCore.rng.shuffle([...styles],truckDraw);
            if(trucks[0]===lastTruck)[trucks[0],trucks[1]]=[trucks[1],trucks[0]];
        }
        return lastTruck=trucks.shift();
    }
    // The same geometry and rewards drive drills and generated sections.
    // hurdle (some road styles): the lane the waves leave open asks for a jump or a slide too.
    function scene(G,z,v,sign,live=false,hurdleKind=null){
        const easy=!live&&get('room')==='wide';
        // Heights over a roof gap are written for a jump of 1.84 m; a higher one (leap=high) lifts them along.
        const peak=NightCourseOptions.leap, lifted=y=>y>3&&peak>1.84?2.97+(y-2.97)*peak/1.84:y;
        const put=(lane,z,y=.75,gold=false,tag='',roof=y>2)=>G.snacks.push({lane,z,y:lifted(y),roof,gold,tag,kind:'skewer',got:false});
        const actor=(lane,t,id,extra)=>approach(G,lane*sign,z(t),id,extra,v);
        const deck=(lane,z,len,extra)=>G.obstacles.push({kind:'roof',market:true,lane,z,len,overlap:12,entry:null,...extra});
        function relay(id,jump){
            const ride=id!=='E1',crowd=id!=='E2',side=sign*(ride?-1:1);
            const gap=jump+(ride?4:0);
            if(!live){
                G.nightFinish=id==='E3'?15:8.8;
                Object.assign(G,{lane:side,px:side,fromLane:side,y:2.22,launchY:2.22,camLift:2.22});
            }
            const firstEnd=z(ride?jump+.085:gap+1.35);
            const span=end=>4*Math.ceil((end+8)/4);
            const len=live?4*Math.ceil(v*(ride?1.92:3.18)/4):span(firstEnd);
            deck(side,firstEnd-len,len,{gap:ride,...(live?{ramp:true,entry:'truck'}:{})});
            // Put the final bite at the marked lip. Launching earlier is still safe
            // but loses this bite. No gesture detection or special landing rules.
            const tight=ride&&!easy&&(live||!['classic','parked'].includes(get('truck')));
            for(let i=5;i>=1;i--){
                if(i===1 && tight)put(side,z(jump+.025),2.78,false,'lip');
                else put(side,z(jump-i*.32),2.97);
            }
            if(ride){
                // 5.28 m is the painted deck itself. Static comparison freezes the
                // nose at takeoff, or at spawn for the absolute-position control.
                const tail=easy?.79:tight?.535:.58, truckSpeed=tight?7.5:5;
                const nose=z(jump+tail)+truckSpeed*tail-5.28;
                const parked=!live&&['parked','spawn'].includes(get('truck'));
                const origin=nose+(get('truck')==='parked'?0:jump*truckSpeed);
                const tailMeet=z(jump+tail);
                const at=live?tailMeet-5.28+truckSpeed*(tailMeet-G.dist)/v:origin;
                deck(0,at,5.28,{supply:true,style:nextTruck(),origin,velocity:parked?0:truckSpeed,tailMeet:live?tailMeet:null});
                const far=z(jump+.94);
                deck(sign,far,4*Math.ceil((z(gap+1.5)-far)/4));
                // leap: a plain line on the far roof, from where the jump off the truck comes down.
                if(NightCourseOptions.leap)put(sign,z(jump+1.16),2.97,true,'arc');
                else put(sign,z(jump+.94),4.36,true,'arc');
                for(let i=0;i<5;i++)put(sign,z(jump+1.34+i*.29),2.97,false,'high');
            }
            if(crowd){
                const b=gap+(easy?1.31:1.05);
                const [front,back]=dropPair();
                actor(0,gap+.17,front,{drop:1});
                actor(0,b,back,{drop:2});
                put(0,z(gap+(easy?.64:.55)),.75,true,'gold');
                put(0,z(gap+(easy?.84:.74)),.75,false,'second');
                for(let i=0;i<4;i++)put(-sign,z(b+.1+i*.21));
            }
        }
        function waves(first){
            const rows=waveRows();
            if(!live && get('second')==='single')rows[1].pop();
            const lead=live||get('bait')==='late'?.26:.42;
            const count=live?4:({2:2,3:3})[Number(get('waves'))]||4;
            if(!live)G.nightFinish=6.4+(count-1)*2.25;
            rows.slice(0,count).forEach((row,i)=>{
                const t=first+i*2.25;
                for(const [lane,id,delay] of row){
                    const o=actor(lane,t+delay,id,{wave:i});
                    // 慢速練習第一波可能兩位都在遠景內，縮短快組的登場距離。
                    if(overtake && o.approach.bike)o.showAt=46;
                }
                if(hurdleKind && row.length===2 && i%3)hurdle(-sign*(row[0][0]+row[1][0]),z(t+.12),hurdleKind());
                if((live||get('bait')!=='none')&&i!==2){
                    const lane=sign*row[0][0];
                    put(lane,z(t-lead-.22));
                    put(lane,z(t-lead),.75,true,i+1);
                }
            });
            if(live){
                const [a,b]=rows[count-1];
                return -sign*(a[0]+b[0]);
            }
        }
        // Both ways through a fork run from the same ramp foot to the same exit.
        // Roof modules are four metres long. The gap fits a single jump at any speed.
        function fork(foot,upper,street,gaps){
            const span=4*Math.ceil(v*1.25/4), gap=.32*v;
            let top=z(foot)+10;
            put(upper,z(foot-.42));
            put(upper,z(foot-.19));
            for(let i=0;i<=gaps;i++){
                deck(upper,top,span,{ramp:i===0,entry:i===0?'truck':null,gap:i<gaps});
                for(const part of [.32,.56,.8])put(upper,top+part*span,2.97,false,'deck');
                if(i<gaps){
                    put(upper,top+span+gap*.60,4.38,true,'jump');
                    top+=span+gap;
                }
            }
            const end=top+span;
            if(gaps===2){
                // The middle line rewards jumping, sliding, then jumping again.
                for(let i=0;i<3;i++)hurdle(street,z(foot)+(end-z(foot))*(i+1)/4,i===1);
            }else{
                // Holding the fourth opening stays safe, even if the ramp is skipped.
                for(let i=0;i<5;i++)put(street,z(foot+.38+i*.36));
            }
            return end+v;
        }
        function hurdle(lane,at,slide){
            // slide: yes or no, or the name of what stands there (fun=patterns)
            const kind=typeof slide==='string'?slide:slide?'sign':'scooter';
            slide=kind==='sign';
            G.obstacles.push({kind,lane,z:at,len:kind==='scooter' ? 1.5 : .3,variant:1,festival:true});
            for(const step of [-1,0,1]){
                const y=slide ? .48 : step ? 1.72 : 2.55;
                put(lane,at+step*.21*v,y,!step,'hurdle',false);
            }
        }
        function stalls(){
            // Alternate the way through the centre while the two flanks change.
            const roles=GameBoxCore.rng.shuffle(['bear','greens','solo','boar','pair'],castDraw);
            const start=1.35, beat=1.32;
            let previous;
            for(let i=0;i<=5;i++){
                const t=start+i*beat;
                if(i)actor(i===1||i===4?1:-1,t,roles[i-1],{});
                if(i===2||i===4){
                    hurdle(0,z(t),i===4);
                    previous=null;
                    continue;
                }
                if(i)for(const lead of [.72,.51,.30]){
                    put(0,z(t-lead));
                    if(previous)G.snacks.at(-1).exitTail=previous;
                }
                previous={kind:'cart',lane:0,z:z(t),len:1.6,variant:i%3,pillar:i};
                G.obstacles.push(previous);
            }
            return z(start+beat*5+1);
        }
        return {put,actor,relay,waves,fork,stalls};
    }
    function posts(G,z,v,count,seed,side,put){
        const lead=count===5?.26:.31,lag=count===5?-.02:.03;
        pillars(G,z,v,1.14,count,seed,side,put,lead,lag,false);
    }
    function reset(seed){
        castDraw=GameBoxCore.rng.make(seed^0x414d1);
        laneDraw=GameBoxCore.rng.make(seed^0x75c92);
        lastFront=null;
        trucks=[];lastTruck=null;truckDraw=GameBoxCore.rng.make(seed^0x5842a);
    }
    return {scene,posts,pillars,approach,truckStyles,reset};
};
