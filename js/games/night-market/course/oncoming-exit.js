'use strict';
// I5.9 X: an oncoming scooter where a stall row ends (see docs/night-market/stages/i59-exit.md).
// Shared chunk pass calls revise directly. install is for the separate X lab and tools.
//
// I5.3 leaves some stallRow sections whole: two walls, the middle lane open, a parked scooter
// or a sign inside. Here such a section keeps its entrance, wall heads and gold bait, loses
// that scooter or sign, and gets an oncoming scooter in the middle lane instead. It can be
// seen down the alley well before the walls end, it can only be dodged once they do, left and
// right both work, and nothing needs a move for a second after it passes.
//   long   both walls stay whole; the meeting borrows the empty road after the section
//   short  both walls lose their last pieces alike, so the meeting fits inside the section
// Only what the replaced obstacle owned changes: the obstacle itself, the snacks of its jump
// or slide cue and middle-lane snacks past the read gap (moved, never added or dropped), and
// with short the last pieces of both walls. Section length, the next section, the I5.3
// history (sections) and the random stream stay exactly as in the original.
// Units: metres along the road, seconds at the section's predicted speed, lanes -1, 0, 1.
const OncomingExit=(()=>{
    const RULES={
        gap:.60,          // release (runner's back past the later wall tail) to the meeting (s)
        gapMin:.50,       // the comparison may try .50 .70 .80, never less than this
        recover:1,        // after the meeting no move is needed for at least this long (s)
        closedMin:.60,    // short: both walls stand this long from their shared head…
        closedMax:.90,    // …and no longer than this (s)
        closedAim:.75,    // short: among equal tails, the closure nearest this wins (s)
        tailDiff:.10,     // short: the two tails at most this far apart (s)
        entrance:.60,     // from the baited wall head to the release, at least (s)
        blank:.40,        // middle-lane snacks stop this long before the release (s)
        sideFrom:.25,     // snacks that do not fit before the fork start this long after it…
        spacing:.17,      // …and every moved snack stands this far from the next (s)
        warmup:15,        // natural runs: no meeting in the first 15 s of the game clock
        every:12,         // at least this long between two meetings (s)
        traffic:1.5,      // no other oncoming scooter within this long of the meeting (s)
        menu:2,           // no skill stop within this long of the meeting (s)
        gateMargin:2,     // a skill stop predicted this close to its threshold counts as unknown (s)
        reach:58,         // the 3D view draws obstacles about this far ahead of the runner (m)
        body:.3,          // CONFIG.bodyHalfLen and…
        riderSpeed:7,     // …CONFIG.riderSpeed when the game does not say
        keep:64           // plain log entries kept per run (older ones only count)
    };
    // The order reasons are checked in. Each candidate stops at its first failing layer.
    const LAYERS=['opened','side','hazard','festival','walls','first','calm','geometry','warmup','group','every',
        'traffic','follow','menu','snacks'];
    const end=o=>o.z+o.len;
    const isWall=o=>o.kind==='cart'||o.kind==='queue';
    const isHazard=o=>o.kind==='scooter'||o.kind==='sign';
    const FLAGS=['guide','crossing','exitTail','turn','arcGold','arcExtra'];

    // The stallRow as placed: its I5.3 record, walls per lane in road order, the obstacle
    // inside the open lane and the snacks this chunk left in the world.
    function describe(rec,made,food){
        const walls=new Map();
        for(const o of made)if(isWall(o)){
            if(!walls.has(o.lane))walls.set(o.lane,[]);
            walls.get(o.lane).push(o);
        }
        for(const row of walls.values())row.sort((x,y)=>x.z-y.z);
        const hazard=made.find(o=>isHazard(o) && o.lane===rec.open && rec.hazard && Math.abs(o.z-rec.hazard.z)<1e-6)||null;
        return {rec,open:rec.open,from:rec.from,end:rec.end,bait:rec.bait,walls,hazard,made,food,
            tails:new Map([...walls].map(([l,row])=>[l,end(row.at(-1))]))};
    }

    // Structure only, the same for both versions.
    function screen(s,{chunk=2,calm=false}={}){
        const no=(layer,reason)=>({ok:false,layer,reason});
        if(s.rec.type!=='full')return no('opened','I5.3 opened one row ('+s.rec.type+')');
        if(s.open!==0)return no('side','open lane at the side');
        if(!s.hazard)return no('hazard','no scooter or sign inside');
        if(s.hazard.festival)return no('festival','counts for the jump / slide task');
        for(const l of [-1,1]){
            const row=s.walls.get(l);
            if(!row || Math.abs(row[0].z-s.from)>1e-6)return no('walls','no wall from the shared head in lane '+l);
            // A gap the runner fits through would already be an exit.
            for(let i=1;i<row.length;i++)if(row[i].z-end(row[i-1])>=2*RULES.body)return no('walls','gap in lane '+l);
        }
        if(chunk<=1)return no('first','first challenge of the run');
        if(calm)return no('calm','calm phase');
        return {ok:true};
    }

    // short: keep the first i pieces on the left and j on the right.
    function trims(s,v){
        const L=s.walls.get(-1),R=s.walls.get(1),options=[];
        for(let i=1;i<=L.length;i++)for(let j=1;j<=R.length;j++){
            if(i===L.length && j===R.length)continue;   // nothing removed: that is long
            const tails=[end(L[i-1]),end(R[j-1])],closed=tails.map(z=>(z-s.from)/v),diff=Math.abs(tails[0]-tails[1])/v;
            if(Math.min(...closed)<RULES.closedMin-1e-9 || Math.max(...closed)>RULES.closedMax+1e-9 || diff>RULES.tailDiff+1e-9)continue;
            options.push({keep:[i,j],tails,closed,diff,cut:[...L.slice(i),...R.slice(j)]});
        }
        // Equal tails first (in 0.02 s steps), then the closure nearest the aim.
        const rank=o=>Math.round(o.diff*50)*10+Math.abs((o.closed[0]+o.closed[1])/2-RULES.closedAim);
        options.sort((x,y)=>rank(x)-rank(y));
        return options;
    }

    // Where the walls let go and where the scooter meets the runner.
    function timing(s,v,variant,gap,cfg={}){
        const body=cfg.bodyHalfLen??RULES.body;
        let tails=[s.tails.get(-1),s.tails.get(1)],trim=null,options=null;
        if(variant==='short'){
            options=trims(s,v);
            trim=options[0]||null;
            if(!trim)return {fail:'no symmetric trim of 0.60–0.90 s within 0.10 s',options};
            tails=trim.tails;
        }
        const release=Math.max(...tails)+body, meet=release+gap*v;
        return {tails,release,meet,recover:meet+RULES.recover*v,trim,options,
            closed:tails.map(z=>(z-s.from)/v),entrance:(release-(s.from-.17*v))/v};
    }

    // What comes after the section, as far as it is known when the section is made: the
    // bonus reward of the same chunk, the next challenge at once, or (when the group ends here)
    // the rest or skill stop the game adds next, predicted from its own rule in game.js.
    function following(a,block,rec,cfg,recoverySec){
        const v=a.v;
        if(block.rewardFrom!=null && Math.abs(block.rewardFrom-rec.end)<1e-6)return {kind:'reward',from:rec.end,to:block.end};
        if(block.end>rec.end+1e-6)return {kind:'unknown',from:rec.end,to:rec.end,why:'more road in the same chunk'};
        if(a.rowsLeft-block.rows>0)return {kind:'challenge',from:rec.end,to:rec.end};
        const G=a.world;
        if(!cfg || cfg.districtSec===undefined)return {kind:'unknown',from:rec.end,to:rec.end,why:'no game settings'};
        const z=Math.max(block.end,G.roofEnd??-Infinity),tAt=G.t+(z-G.dist)/Math.max(1,G.speed);
        const len=(a.split && recoverySec?recoverySec():cfg.restSec)*v,[near,all]=window.NightMarketCourse?.style.gate??[1,3.4],
            gate={kind:'gate',from:z,to:z+all*v,menu:z+near*v};
        if(G.gate===null || G.gate===undefined){
            // The game decides with the runner's speed at that moment, which a dash or a stumble
            // may change. Near the threshold assume the worse of both: a skill stop, the shorter road.
            const left=tAt-G.zoneStart-(cfg.districtSec-3);
            if(Math.abs(left)<RULES.gateMargin)return {...gate,kind:'gate?',to:z+Math.min(len,all*v),boba:z+len*.5};
            if(left>=0)return gate;
        }
        return {kind:'rest',from:z,to:z+len,boba:tAt>=G.nextDashT?z+len*.5:null};
    }

    // The snacks that belong to the replaced obstacle: its I5.6 cue if there is one, or the gold
    // over (scooter) or under (sign) it.
    function owned(s,entry){
        const h=s.hazard;
        const group=entry?.groups?.find(g=>['arc','turn','line'].includes(g.type) && g.lane===h.lane && Math.abs(g.at-h.z)<1e-6)||null;
        const points=group?group.points.filter(p=>s.food.includes(p)):
            s.food.filter(p=>p.lane===h.lane && p.gold && !p.roof && p.kind!=='boba' && p.z>=h.z-2.6 && p.z<=end(h)+3.2);
        return {group,points};
    }

    // Move, never add or drop: first into the middle lane before the read gap, then past the
    // fork in one side lane, beside the passing scooter. Order (and so the gold's place) kept.
    function relocate(s,t,v,entry,side){
        const {group,points:own}=owned(s,entry);
        const stop=t.release-RULES.blank*v, step=RULES.spacing*v;
        const inside=p=>p.z>=s.from-1e-6 && p.z<s.end-1e-6 && !p.roof && p.kind!=='boba';
        const late=s.food.filter(p=>p.lane===s.open && inside(p) && p.z>stop && !own.includes(p));
        const moving=[...own,...late].sort((x,y)=>x.z-y.z);
        const kept=s.food.filter(p=>p.lane===s.open && inside(p) && !moving.includes(p));
        const slots=[];
        for(let z=Math.max(s.from,...kept.map(p=>p.z+step));z<=stop+1e-6 && slots.length<moving.length;z+=step)slots.push({lane:s.open,z});
        const before=slots.length;
        // The side lanes past the tails are empty in a stallRow; check anyway.
        const busy=(lane,z)=>s.made.some(o=>o.lane===lane && !t.trim?.cut.includes(o) && o.z<z+1 && end(o)>z-1) ||
            s.food.some(p=>p.lane===lane && !moving.includes(p) && Math.abs(p.z-z)<.1*v);
        for(let z=t.release+RULES.sideFrom*v;slots.length<moving.length;z+=step){
            if(z>s.end-.1*v)return {fail:'moved snacks do not fit before the section ends',group,count:moving.length,before};
            if(busy(side,z))return {fail:'side lane busy at '+z.toFixed(1),group,count:moving.length,before};
            slots.push({lane:side,z});
        }
        return {group,moves:moving.map((p,i)=>({snack:p,lane:slots[i].lane,z:slots[i].z})),
            count:moving.length,before,after:moving.length-before,gold:moving.filter(p=>p.gold).length};
    }

    // Everything one version needs, without changing anything. ctx: {variant, gap, cfg, state,
    // block, entry, recoverySec, now(z)}. Returns {ok, layer, reason, …numbers…, plan}.
    function fit(a,s,ctx){
        const {variant,gap=RULES.gap,cfg={},state={events:[]},block,entry,recoverySec,drill=false}=ctx;
        const v=a.v,no=(layer,reason,extra={})=>({ok:false,layer,reason,variant,...extra});
        const t=timing(s,v,variant,Math.max(RULES.gapMin,gap),cfg);
        if(t.fail)return no('geometry',t.fail,{options:t.options?.length||0});
        const info={variant,gap,release:t.release,meet:t.meet,recover:t.recover,tails:t.tails,closed:t.closed,entrance:t.entrance,
            trim:t.trim&&{keep:t.trim.keep,removed:t.trim.cut.length,diff:t.trim.diff},options:t.options?.length};
        if(variant==='long' && t.meet>s.end+1e-6)return no('geometry','meets after the section ends',info);
        if(t.entrance<RULES.entrance-1e-9)return no('geometry','entrance to release under 0.60 s',info);
        const G=a.world,now=ctx.now||(z=>G.t+(z-G.dist)/Math.max(1,G.speed)),tMeet=now(t.meet);
        info.t=tMeet;
        if(!drill){
            if(tMeet<RULES.warmup)return no('warmup','meeting in the first 15 s',info);
            if(state.lastGroup===state.group || state.events.some(e=>e.group===state.group))return no('group','already one in this group',info);
            const last=state.lastMeet;
            if(last!==undefined && tMeet-last<RULES.every)return no('every','under 12 s after the last',info);
        }
        const near=G.obstacles.find(o=>o.kind==='rider' && Math.abs((o.zMeet??o.z)-t.meet)<RULES.traffic*v);
        if(near)return no('traffic','another oncoming scooter within 1.5 s',info);
        const next=following(a,block,s.rec,cfg,recoverySec);
        info.next={kind:next.kind,from:next.from,to:next.to,menu:next.menu,boba:next.boba};
        if(next.kind==='unknown')return no('follow','road after the section unknown: '+next.why,info);
        // Nothing else of this chunk may stand in the way between the meeting and the recovery.
        const block2=s.made.find(o=>o!==s.hazard && !isWall(o) && o.z<t.recover && end(o)>t.release);
        if(block2)return no('follow','another obstacle before the runner recovers',info);
        const room=Math.max(s.end,next.to);
        info.room=(room-t.meet)/v;
        if(t.recover>room+1e-6)return no('follow','under 1 s of empty road after the meeting',info);
        if(next.menu!==undefined && Math.abs(next.menu-t.meet)<RULES.menu*v)return no('menu',(next.kind==='gate?'?'possible ':'')+'skill stop within 2 s',info);
        if(G.gate!==null && G.gate!==undefined && Math.abs(G.gate-t.meet)<RULES.menu*v)return no('menu','skill stop within 2 s',info);
        if(next.boba!=null && next.boba<t.recover)return no('follow','bubble tea before the runner recovers',info);
        const side=s.bait??(state.events.length%2?1:-1);
        const r=relocate(s,t,v,entry,side);
        info.snacks={count:r.count,before:r.before,after:r.after,gold:r.gold,side,group:r.group?.type||null};
        if(r.fail)return no('snacks',r.fail,info);
        return {ok:true,...info,plan:{hazard:s.hazard,open:s.open,meet:t.meet,cut:t.trim?.cut||[],moves:r.moves,group:r.group,entry}};
    }

    // Change the world in one go. If any piece is gone, change nothing.
    function apply(a,p){
        const {obstacles,snacks}=a.world;
        if(!obstacles.includes(p.hazard) || p.cut.some(o=>!obstacles.includes(o)) || p.moves.some(m=>!snacks.includes(m.snack)))return null;
        // Same look as the obstacle it replaces, and no draw from the random stream.
        const rider=a.obstacle('rider',p.open,p.meet,{variant:p.hazard.variant});
        if(obstacles.at(-1)!==rider)return null;
        obstacles.pop();
        const cut=new Set(p.cut);
        let n=0;
        for(const o of obstacles)if(o===p.hazard)obstacles[n++]=rider;else if(!cut.has(o))obstacles[n++]=o;
        obstacles.length=n;
        for(const m of p.moves){
            const k=m.snack;
            k.lane=m.lane;k.z=m.z;k.y=.75;
            for(const f of FLAGS)delete k[f];
        }
        // The cue went with its obstacle: no guide record may describe a jump or slide that is gone.
        if(p.group && p.entry)p.entry.groups=p.entry.groups.filter(g=>g!==p.group);
        return rider;
    }

    // The integration hook. Call once per chunk after the section's own passes (StallExits,
    // SnackGuides, RoofReturns), with the StallExits record this chunk pushed (or null).
    // Reads the record and never edits it or the history it belongs to.
    function revise(a,o0,s0,block,ctx){
        const {rec,state}=ctx;
        if(!rec)return null;
        const s=describe(rec,a.world.obstacles.slice(o0),a.world.snacks.slice(s0));
        const entryLog={chunk:state.chunk,group:state.group,zone:a.zone,d:a.d,from:rec.from,end:rec.end,v:a.v,type:rec.type,open:rec.open,
            hazard:rec.hazard?.kind||null,festival:!!s.hazard?.festival,applied:null};
        const sc=screen(s,{chunk:ctx.drill?2:state.chunk,calm:!ctx.drill && a.calm});
        entryLog.screen=sc.ok?'ok':sc.layer;
        if(!sc.ok)entryLog.reason=sc.reason;
        else{
            // Both versions first, without changing anything, then only the chosen one.
            const results={};
            for(const variant of ['long','short']){
                results[variant]=fit(a,s,{...ctx,block,variant});
                const {plan,...plain}=results[variant];
                entryLog[variant]=plain;
            }
            const r=results[ctx.variant];
            if(r?.ok){
                const rider=apply(a,r.plan);
                if(!rider)entryLog[ctx.variant]={...entryLog[ctx.variant],ok:false,layer:'snacks',reason:'apply refused'};
                else{
                    entryLog.applied=ctx.variant;
                    const event={group:state.group,from:rec.from,end:Math.max(rec.end,r.recover),meet:r.meet,release:r.release,t:r.t,
                        variant:ctx.variant,rider,moves:r.plan.moves.map(m=>m.snack),cut:r.plan.cut.length,log:entryLog};
                    state.events.push(event);
                    state.lastMeet=r.t;
                    ctx.onEvent?.(event,s,r);
                }
            }
        }
        const layer=entryLog.screen!=='ok'?entryLog.screen:ctx.variant?(entryLog[ctx.variant].ok?'applied':entryLog[ctx.variant].layer):'off';
        state.count[layer]=(state.count[layer]||0)+1;
        state.log.push(entryLog);
        if(state.log.length>state.keep)state.log.shift();
        return entryLog;
    }

    // --- short practice segment ------------------------------------------------------------
    // A stallRow like the one in course-chunks.js (dodge=soft, middle lane open), so the same
    // revise() works on it, in a fixed cycle of lengths, wall kinds, sides and obstacles.
    const DRILL=[
        {len:1.9,walls:['cart','cart'],bait:-1,hazard:'sign',at:.5},
        {len:2.3,walls:['queue','cart'],bait:1,hazard:'scooter',at:.45},
        {len:1.7,walls:['cart','queue'],bait:1,hazard:'sign',at:.55},
        {len:2.5,walls:['queue','queue'],bait:-1,hazard:'scooter',at:.6}
    ];
    function line(a,kind,lane,z,length,head={}){
        const step=kind==='cart'?2:2.8,len=kind==='cart'?1.6:2.6;
        let n=0;
        for(let at=z;at+len<=z+length+.01;at+=step)a.obstacle(kind,lane,at,n++?{row:true}:head);
    }
    function trail(a,lane,from,to,{gap=3.4,gold=false,skip=[]}={}){
        for(let z=from;z<=to;z+=gap){
            if(skip.some(s=>Math.abs(z-s)<3.2))continue;
            a.snacks(lane,z,1,1,null,gold);
        }
    }
    function drill(a,n,course){
        const v=a.v,sec=s=>v*s,c=DRILL[n%DRILL.length],o0=a.world.obstacles.length,s0=a.world.snacks.length;
        const len=sec(c.len),z0=a.z+sec(.8);
        [-1,1].forEach((l,i)=>line(a,c.walls[i],l,z0,len,l===c.bait?{dare:true}:{}));
        const at=z0+len*c.at;
        a.obstacle(c.hazard,0,at,{});
        if(c.hazard==='scooter')a.snacks(0,at-1.2,3,1.4,i=>[1.6,2.2,1.6][i],true);
        else a.snacks(0,at,1,1,()=>.5,true);
        trail(a,c.bait,a.z-sec(.3),z0-v*.17-2.4,{gap:2.6});
        a.snacks(c.bait,z0-v*.17,1,1,null,true);
        trail(a,0,z0,z0+len,{skip:[at]});
        const stop=z0+len+sec(1-.35*a.d);
        const food=a.world.snacks.slice(s0);
        const rec={...StallExits.read(a.world.obstacles.slice(o0),food),type:'full',reason:'practice',end:stop,drill:true};
        rec.hazard={kind:c.hazard,z:at,len:a.world.obstacles.find(o=>o.z===at && o.lane===0).len};
        delete rec.walls;delete rec.trail;
        // A short reward that never asks for a move: the bait side, the middle, the other side.
        const rest=(course.recoverySec?.()??3.25)*v,third=rest/3;
        [c.bait,0,-c.bait].forEach((l,i)=>trail(a,l,stop+i*third+2,stop+(i+1)*third-2,{gap:3,gold:i===2}));
        const block={end:stop+rest,rows:3,rewardFrom:stop};
        let entry=null;
        if(course.options.trails && typeof SnackGuides!=='undefined'){
            const g=course.guides;
            while(g.length && g[0].end<a.world.dist)g.shift();
            const done=SnackGuides.revise(a,o0,s0,{full:course.options.trails!=='basic',continuous:course.options.trails==='arc',
                rare:course.options.rare,motion:course.options.motion,glide:course.options.glide,cut:course.options.cut});
            if(done){entry={from:a.z,end:block.end,...done,groups:done.groups||[]};g.push(entry);}
        }
        return {block,rec,entry};
    }

    // --- wrapping a course ---------------------------------------------------------------
    // For the trial page and the tools: wrap NightMarketCourse.chunk and reset in place (the
    // game reads course.chunk on every call, so a restart applies it). The integrator calls
    // revise() from course-chunks.js instead and drops this wrapper.
    //   variant   'long' | 'short' | null (original road, candidates still logged)
    //   drill     replace every chunk with the practice segment
    //   gap       release to meeting (s)
    //   config    () => the game's CONFIG (for the rest / skill stop prediction)
    function install(course,{variant=null,drill:practice=false,gap=RULES.gap,keep=RULES.keep,onEvent=null}={}){
        if(course.oncomingExit)throw Error('OncomingExit already installed');
        const state={variant,drill:practice,gap,keep,chunk:0,group:0,rowsAfter:null,events:[],log:[],count:{},lastMeet:undefined};
        const chunk=course.chunk,reset=course.reset;
        course.reset=function(){
            reset.call(this);
            Object.assign(state,{chunk:0,group:0,rowsAfter:null,lastMeet:undefined,count:{}});
            state.events.length=0;state.log.length=0;
        };
        course.chunk=function(a){
            state.chunk++;
            if(a.rowsLeft!==state.rowsAfter)state.group++;
            // Records keep references to live objects: drop those of sections already behind.
            while(state.events.length && state.events[0].end<a.world.dist-10)state.events.shift();
            const n=course.sections.length,o0=a.world.obstacles.length,s0=a.world.snacks.length;
            let block,rec=null,entry=null;
            if(practice)({block,rec,entry}=drill(a,state.chunk-1,course));
            else{
                block=chunk.call(this,a);
                if(course.sections.length>n)rec=course.sections.at(-1);
                const last=course.guides?.at(-1);
                if(last && last.from===a.z)entry=last;
            }
            state.rowsAfter=a.rowsLeft-block.rows;
            if(rec)revise(a,o0,s0,block,{rec,entry,state,variant,gap,drill:practice,cfg:a.config,
                recoverySec:course.recoverySec,onEvent});
            return block;
        };
        course.oncomingExit=state;
        return state;
    }

    return {RULES,LAYERS,describe,screen,trims,timing,following,owned,relocate,fit,apply,revise,drill,DRILL,install};
})();
