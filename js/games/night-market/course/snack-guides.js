'use strict';
// I5.6 snack guides (see docs/night-market/stages/i1.md). Loaded by the 3D page only.
// Each section places its snacks as before; this pass then moves them so the line itself
// says when to jump, slide, turn or land. Obstacles, canopies, speeds and the random stream
// stay exactly as they were. New guide points copy the kinds of the section's own snacks.
//   trails=basic  jump arcs that follow the real jump, low lines through signs, gold only
//                 where the move itself is needed, long plain runs broken into short groups
//   trails=full   also a landing point in the next lane where the gold turns in the air,
//                 arcs over canopy gaps, and a cue where a canopy hands over to the one beside
//   trails=rare   C: even spacing with a single bonus on a skill line
//   trails=arc    full with taller, denser arcs and a short reward in the destination lane
// A drop from a canopy end back to the next ramp was tried and left out: its ground snacks
// pulled runners off the roof, which is the up-or-down balance kept for I5.7.
// Units: metres along the road, seconds at the section's predicted speed, lanes -1, 0, 1.
const SnackGuides=(()=>{
    const RULES={
        lift:1,           // guide points sit this far above the feet on the ideal path (m):
                          // a runner on the ground reaches 2.0 m, so airborne points need the jump
        arcFrom:[0,.16,.31,.46,.62], // flight times of the five arc points (s)
        turnDown:.42,     // collect the last gold before sliding sideways to the next lane
        wallGap:.25,      // leave time for a sideways swipe before a solid row (s)
        slideFrom:-.32,   // low line: first point, relative to reaching the sign (s)…
        slideTo:.3,       // …and the last, still inside the 0.66 s slide
        group:5,          // plain run: five in a row, then one left out
        runGap:.32,       // snacks closer than this (s) belong to the same run
        clear:.12,        // plain snacks this close to a guide point give way to it (s)
        turnFrom:1.25,    // full: next gold obstacle in the lane beside, at least this far…
        turnTo:1.75       // …and at most this far after a jump (s)
    };
    // config: the running game's numbers. The study pages have no game and use its original jump.
    const physics=(c={jumpPeak:1.5,jumpUpSec:.31})=>{
        const g=2*c.jumpPeak/(c.jumpUpSec*c.jumpUpSec), v0=g*c.jumpUpSec;
        return {g,v0,up:c.jumpUpSec,feet:t=>Math.max(0,v0*t-g*t*t/2)};
    };
    const isScooter=o=>o.kind==='scooter', isSign=o=>o.kind==='sign';

    // Measure the parabola in metres (forward + vertical), then sample equal
    // lengths. This runs only when a new section is generated, never per frame.
    function arcTimes(v,feet,end,n,scale){
        const steps=32, lengths=[0], dt=end/steps;
        for(let i=1;i<=steps;i++){
            const dy=scale*(feet(i*dt)-feet((i-1)*dt));
            lengths.push(lengths[i-1]+Math.hypot(v*dt,dy));
        }
        let j=1;
        return Array.from({length:n},(_,i)=>{
            const target=lengths[steps]*i/(n-1);
            while(j<steps && lengths[j]<target)j++;
            return dt*(j-1+(target-lengths[j-1])/(lengths[j]-lengths[j-1]));
        });
    }

    // I5.6b C. Use full's validated entrances and exits but space each
    // continuous action as a whole. A change of lane starts a new line.
    function rareGuides(groups,P,made,cartAtLanding,fresh,motion){
        for(const g of groups){
            const {points,type,lane,v}=g,kind=points[0].kind;
            let bonus;
            if(type==='cue'){
                bonus=points.at(-1);
            }else if(type==='line'){
                // The closest cart sets the last safe pickup in the old line.
                const end=points.at(-1).z;
                const n=Math.round((end-g.at)/v/.15)+3;
                while(points.length<n)points.push(fresh(lane,g.at,.5,false));
                points.forEach((p,i)=>p.z=g.at+(i-2)*.15*v);
                bonus=points[2];
            }else{
                const roof=type==='gap',turn=type==='turn';
                const wall=!roof && cartAtLanding(lane,g.at,g.take);
                const end=turn?RULES.turnDown:wall?.46:2*P.up;
                const n=turn||wall?5:7;
                const scale=motion?1:1.4, times=arcTimes(v,P.feet,end,n,scale);
                const base=roof?MarketRoofs.height:0;
                if(turn){
                    // The last point already belongs to the destination lane.
                    points.splice(-1,0,fresh(lane,g.take,1,false));
                    for(const t of [.8,.98]){
                        const z=g.take+t*v;
                        if(made.some(o=>o.lane===g.to && o.z<z+RULES.wallGap*v && o.z+o.len>z-1))break;
                        points.push(fresh(g.to,z,.82,false));
                    }
                    points[n].y=.82;
                    bonus=points[n+1]||points[n];
                }else{
                    while(points.length<n)points.push(fresh(lane,g.take,1,false,roof));
                    bonus=points[3];
                }
                times.forEach((t,i)=>{
                    points[i].z=g.take+t*v;
                    points[i].y=base+.82+scale*P.feet(t);
                });
            }
            for(const p of points){
                p.kind=kind;
                p.gold=p===bonus;
            }
        }
    }

    // Lead-ins can begin inside the preceding chunk. Only shorten the end
    // of a plain run here, keeping authored cues and prizes intact.
    function joinRare(snacks,s0,v){
        const cut=new Map();
        for(let i=s0;i<snacks.length;i++){
            const p=snacks[i];
            if(!p.roof)cut.set(p.lane,Math.min(cut.get(p.lane)??Infinity,p.z));
        }
        const margin=Math.max(1.5,.125*v);
        let dropped=0;
        for(let i=s0-1;i>=0;i--){
            const p=snacks[i];
            if(!p.roof && !p.gold && !p.guide && p.kind!=='boba' && p.z>cut.get(p.lane)-margin){
                snacks.splice(i,1);
                dropped++;
            }
        }
        return dropped;
    }

    // A straight run keeps its endpoints. Never interpolate through a turn,
    // exit, gap, pillar, or obstacle. Preserve intentional late-dodge bait.
    function rareRuns(food,made,v){
        for(const lane of [-1,0,1]){
            const line=food.filter(s=>s.kind!=='boba' && s.lane===lane).sort((a,b)=>a.z-b.z);
            let start=0;
            while(start<line.length){
                const first=line[start];
                if(first.guide){start++;continue;}
                let end=start;
                while(end+1<line.length){
                    const p=line[end+1];
                    if(p.guide || p.y!==first.y || p.roof!==first.roof || p.exitTail!==first.exitTail ||
                       p.z-line[end].z>Math.max(3.8,RULES.runGap*v))break;
                    end++;
                }
                const last=line[end];
                const clear=!first.roof && !first.exitTail && !made.some(o=>o.lane===lane &&
                    o.z<last.z+1 && o.z+o.len>first.z-1);
                for(let i=start;i<=end;i++){
                    const p=line[i];
                    p.kind=first.kind;
                    p.gold=p.gold && made.some(o=>o.dare && o.lane===lane && o.z>p.z && o.z-p.z<.25*v);
                    if(clear && start<i && i<end)p.z=first.z+(last.z-first.z)*(i-start)/(end-start);
                }
                start=end+1;
            }
        }
    }

    // A single sideways sweep or an out-and-back on the empty reward stretch.
    // Use the lanes already drawn by reward(), including all its RNG calls.
    function bend(food,from,to,v,restLane,glide=false){
        const lane=food[0].lane, next=restLane??food.find(s=>s.lane!==lane)?.lane;
        if(next===undefined || Math.abs(next-lane)!==1)return null;
        const back=food.at(-1).lane===lane && to-from>=3*v && (restLane===undefined || lane===0);
        const points=[],swipes=[],kind=food[0].kind;
        // Three steps along each lane. The centre of each diagonal is the
        // midpoint of the swipe. Leave room on both ends for adjoining chunks.
        const step=.18*v, slope=.08*v;
        const span=(back?6:4)*step+(back?8:4)*slope;
        // Finish before the next pillar approach starts.
        let z=Math.min((from+to-span)/2,to-1.23*v-span);
        if(z<from+.25*v)return null;
        const put=l=>points.push({lane:l,z,y:.75,kind,got:false,gold:false,roof:false,guide:true});
        const along=l=>{put(l);z+=step;put(l);z+=step;put(l);};
        const cross=(a,b)=>{
            swipes.push({z:z+2*slope,dir:b-a});
            if(glide){
                z+=2*slope;put((a+b)/2);
                points.at(-1).crossing=v*.1;
                z+=2*slope;
                return;
            }
            for(let i=1;i<4;i++){
                z+=slope;put(a+(b-a)*i/4);
                if(i===2)points.at(-1).crossing=v*.1;
            }
            z+=slope;
        };
        along(lane);cross(lane,next);along(next);
        if(back){cross(next,lane);along(lane);}
        return {type:back?'returnBend':'bend',lane,at:points[0].z,swipes,points,v};
    }

    // Keep ordinary street runs short. Reserve breathing room before and
    // after the action itself, without cutting a guide, exit, or special prize.
    function shortRuns(food,v,remove){
        const drop=[];
        for(const lane of [-1,0,1]){
            const line=food.filter(p=>p.lane===lane && !p.roof).sort((a,b)=>a.z-b.z);
            const cues=line.filter(p=>p.guide);
            let run=[];
            const finish=()=>{
                if(run.length>6){
                    const n=run.length>=10?4:5;
                    drop.push(...run.slice(n,run.length>=10?-3:undefined));
                }
                run=[];
            };
            for(const p of line){
                if(p.guide || p.gold || p.exitTail || p.kind==='boba'){finish();continue;}
                if(cues.some(c=>Math.abs(c.z-p.z)<.56*v)){drop.push(p);continue;}
                if(run.length && p.z-run.at(-1).z>Math.max(3.8,RULES.runGap*v)+.01)finish();
                run.push(p);
            }
            finish();
        }
        remove(drop);
    }

    // Where a detour's first swipe sits, in seconds from the obstacle front: the
    // approach in its lane, the midpoint, then the side line from side to reach
    // (around: to back past the obstacle's tail). I5.6e cut=close moves the swipe
    // nearer (docs/night-market/stages/i56e.md). Its approach still starts .90 s out,
    // evenly spaced near .17 s, and the side line still starts .16 s after the
    // midpoint and ends where I5.6d ends it. The return is not changed.
    const nearCut=mid=>{
        const n=Math.round((.90-mid)/.17);
        return {lead:Array.from({length:n},(_,i)=>-.90+i*(.90-mid)/n),mid:-mid,side:.16-mid,reach:.16+mid,back:.06+mid};
    };
    const CUTS={glide:{lead:[-.90,-.72,-.54],mid:-.38,side:-.22,reach:.54,back:.44},close:nearCut(.24)};

    // A single cue at the head of a queue or pillar run. Only draw a
    // return when the generator already put food in the gap behind it.
    // The next opening decides which side is safe even if the runner
    // ignores the return. Neither the obstacles nor the RNG are touched.
    function detour(a,made,s0,head,cut=CUTS.glide){
        const {v,world:{snacks,obstacles}}=a;
        const lane=head.lane, at=head.z, pillar=head.pillar===0;
        const next=made.find(o=>o.pillar===1);
        const back=pillar && snacks.slice(s0).some(p=>p.exitTail===head && p.z<next.z);
        const start=at-.90*v, end=at+(back?head.len+.72*v:.32*v);
        const clear=(l,from,to)=>!obstacles.some(o=>{
            const z=o.zMeet??o.z;
            return o.lane===l && z+o.len>from && z-(o.ramp?a.rampLen:0)<to;
        });
        if(!clear(lane,start-.22*v,at) || (back && next.z<end+.32*v))return;
        const side=(head.variant%2?[-1,1]:[1,-1]).map(d=>lane+d).find(l=>
            Math.abs(l)<=1 && clear(l,start-.2*v,pillar?next.z+next.len:at+1.5*v));
        if(side===undefined)return;

        // Do not cut into another action, a prize or a previous section.
        const replace=[];
        for(let i=0;i<snacks.length;i++){
            const p=snacks[i];
            // Replace the whole gap, including the old last bite nearest
            // the next pillar. Keep the end of the return easy to see.
            if(p.lane!==lane && p.lane!==side)continue;
            if(p.z<start-.16*v || (p.z>end+.16*v && p.exitTail!==head))continue;
            if(i<s0 || p.guide || p.gold || p.roof || p.kind==='boba')return;
            replace.push(p);
        }
        if(!replace.length)return;
        const points=[],swipes=[],kind=replace[0].kind;
        const put=(l,t)=>{
            const p={lane:l,z:at+t*v,y:.75,kind,got:false,gold:false,roof:false,guide:true};
            if(!Number.isInteger(l)){
                p.crossing=v*.1;
                swipes.push({z:p.z,dir:swipes.length?lane-side:side-lane});
            }else if(l===lane && t>0)p.exitTail=head;
            points.push(p);
        };
        for(const t of cut.lead)put(lane,t);
        put((lane+side)/2,cut.mid);
        const tail=head.len/v;
        const span=back?tail+cut.back:cut.reach, steps=Math.round(span/.18);
        for(let i=0;i<=steps;i++)put(side,cut.side+i*span/steps);
        if(back){
            put((lane+side)/2,tail+.38);
            put(lane,tail+.54);
            put(lane,tail+.72);
        }
        for(const p of replace)snacks.splice(snacks.indexOf(p),1);
        snacks.push(...points);
        return {type:back?'around':'avoid',lane,at:start,v,points,swipes,obstacle:head,next,dropped:replace.length};
    }

    function revise(a,o0,s0,{full=false,continuous=false,rare=false,motion=false,glide=false,cut=null,leap=0}={}){
        const {obstacles,snacks}=a.world,v=a.v,P=physics(a.config),shape=CUTS[cut]??CUTS.glide;
        const made=obstacles.slice(o0), mine=snacks.slice(s0);
        if(!mine.length)return null;
        // Pillar runs (I5.4) and I5.3 exits already place their snacks with care.
        if(made.some(o=>o.pillar!==undefined)){
            if(glide){
                const g=detour(a,made,s0,made.find(o=>o.pillar===0),shape);
                if(g){
                    rareRuns(snacks.slice(s0),made,v);
                    return {groups:[g],added:g.points.length,dropped:g.dropped+joinRare(snacks,s0,v)};
                }
            }
            if(rare){rareRuns(mine,made,v);joinRare(snacks,s0,v);}
            return null;
        }
        const kinds=mine.map(s=>s.kind);
        let k=0;
        const fresh=(lane,z,y,gold,roof=false)=>{
            const s={lane,z,y,kind:kinds[k++%kinds.length],got:false,gold,roof,guide:true};
            snacks.push(s);
            return s;
        };
        const report={arcs:0,lines:0,dropped:0,added:0,moved:0,turns:0,gaps:0,returns:0,cues:0};
        const groups=[];   // what each guide is for, so tools can test it
        // Still in the world, not on a roof, not an I5.3 exit snack, not already a guide.
        const free=s=>!s.roof && !s.exitTail && !s.guide && s.kind!=='boba' && snacks.includes(s);
        const take=(list,pred)=>list.filter(s=>free(s) && pred(s));
        const remove=list=>{
            for(const s of list){const i=snacks.indexOf(s);if(i>=0){snacks.splice(i,1);report.dropped++;}}
        };
        const guides=[];
        // Jump arcs. The points follow the feet of a jump that peaks over the scooter. Gold
        // goes where only a jump reaches (above 2.0 m), plain marks take-off and landing.
        const cartAtLanding=(lane,at,take)=>made.some(o=>o.kind==='cart' && o.lane===lane &&
            o.z>at && o.z<take+(RULES.arcFrom.at(-1)+RULES.wallGap)*v);
        const arcs=[];
        for(const o of made.filter(isScooter)){
            const near=take(mine,s=>s.lane===o.lane && s.z>=o.z-2.6 && s.z<=o.z+3.2 && s.y>=1.2);
            if(!near.length)continue;
            const gold=near.filter(s=>s.gold).length, n=Math.min(5,near.length+2);
            let times=n===5?RULES.arcFrom:RULES.arcFrom.slice(1,4);
            const take0=o.z+.75-P.up*v;
            // A cart closing this lane calls for an airborne exit. Keep the gold,
            // but don't suggest landing on the ground in front of the wall.
            if(n===5 && cartAtLanding(o.lane,o.z,take0))times=times.slice(0,-1);
            // Highest points first get the gold: those are the ones a jump has to earn.
            const order=times.map((t,i)=>i).sort((x,y)=>P.feet(times[y])-P.feet(times[x]));
            const points=times.map(t=>({z:take0+t*v,y:P.feet(t)+RULES.lift,t}));
            remove(near);
            const placed=points.map((p,i)=>fresh(o.lane,p.z,p.y,order.indexOf(i)<gold));
            const group={type:'arc',lane:o.lane,at:o.z,take:take0,v,points:placed};
            arcs.push({o,points:placed,gold,group});
            groups.push(group);
            guides.push(...placed);
            report.arcs++;
            report.added+=placed.length;
        }
        // Low lines. One point before the board, then through and out of the slide. Gold
        // stays under the board, the one place a runner on foot cannot stand.
        for(const o of made.filter(isSign)){
            const near=take(mine,s=>s.lane===o.lane && s.z>=o.z-.4*v && s.z<=o.z+.35*v && s.y<=.8);
            if(!near.length)continue;
            const gold=near.filter(s=>s.gold).length;
            const times=near.length>=2?[RULES.slideFrom,0,.15,RULES.slideTo]:[RULES.slideFrom,0,RULES.slideTo];
            // Without a wall behind, the line may run on; with one close, it stops at the board.
            // An approaching actor may currently project into this later section.
            // Check where it meets the runner, independent of its walking speed.
            const wall=obstacles.find(w=>w.lane===o.lane && w!==o && (w.zMeet??w.z)>o.z && (w.zMeet??w.z)<o.z+.6*v);
            const keep=times.filter(t=>!wall || o.z+t*v<(wall.zMeet??wall.z)-RULES.wallGap*v);
            remove(near);
            const placed=keep.map(t=>fresh(o.lane,o.z+t*v,.5,false));
            // Gold under and just behind the board.
            const under=placed.slice().sort((x,y)=>Math.abs(x.z-o.z)-Math.abs(y.z-o.z));
            for(const s of under.slice(0,gold))s.gold=true;
            guides.push(...placed);
            groups.push({type:'line',lane:o.lane,at:o.z,v,points:placed});
            report.lines++;
            report.added+=placed.length;
        }
        // Plain runs: five, then a gap of one, and no plain snack crowding a guide point.
        const plain=take(mine,s=>!s.gold && s.y<1.2 && snacks.includes(s));
        const crowd=plain.filter(s=>guides.some(g=>g.lane===s.lane && Math.abs(g.z-s.z)<RULES.clear*v));
        remove(crowd);
        if(!rare)for(const lane of [-1,0,1]){
            const line=plain.filter(s=>s.lane===lane && snacks.includes(s)).sort((x,y)=>x.z-y.z);
            let run=0;
            for(let i=0;i<line.length;i++){
                run=i && line[i].z-line[i-1].z<=RULES.runGap*v?run+1:0;
                if(run===RULES.group){remove([line[i]]);run=-1;}
            }
        }
        if(full){
            // A jump whose gold continues in the lane beside: land there.
            for(const arc of arcs){
                if(!arc.gold || arc.points.length<5)continue;
                const next=arcs.find(b=>b!==arc && Math.abs(b.o.lane-arc.o.lane)===1 && b.gold &&
                    b.o.z>arc.o.z+RULES.turnFrom*v && b.o.z<arc.o.z+RULES.turnTo*v);
                const sign=made.find(o=>isSign(o) && Math.abs(o.lane-arc.o.lane)===1 && o.z>arc.o.z+RULES.turnFrom*v &&
                    o.z<arc.o.z+RULES.turnTo*v && snacks.some(s=>s.gold && s.lane===o.lane && Math.abs(s.z-o.z)<1));
                const to=next?.o.lane??sign?.lane;
                if(to===undefined)continue;
                // Only once the scooter is behind, and only if that lane is clear there.
                const land=arc.points.at(-1);
                if(obstacles.some(o=>o.lane===to && o.kind!=='roof' && (o.zMeet??o.z)<land.z+1 && (o.zMeet??o.z)+o.len>land.z-1.5))continue;
                // The swipe starts just past the scooter. At peak speed .46 s was
                // already outside the pickup width of the take-off lane.
                const down=arc.points.at(-2);
                down.z=arc.group.take+RULES.turnDown*v;
                down.y=P.feet(RULES.turnDown)+RULES.lift;
                land.lane=to;
                land.turn=true;
                Object.assign(arc.group,{type:'turn',to});
                report.turns++;
            }
            // Canopy snacks are moved, not added. Roof lines belong to the deck they lie on.
            const H=MarketRoofs.height;
            const decks=made.filter(o=>o.kind==='roof' && o.market);
            const roofLine=d=>snacks.filter(s=>s.roof && !s.guide && s.lane===d.lane && s.z>=d.z && s.z<=d.z+d.len).sort((x,y)=>x.z-y.z);
            for(const o of decks){
                const edge=o.z+o.len;
                if(o.splitGap){
                    // Preserve the adjacent transfer cues. rareGuides expands the seed to
                    // a seven-point arc using the actual take-off speed and jump height.
                    const lift=edge-.12*v;
                    remove(snacks.slice(s0).filter(s=>s.roof && !s.guide && s.lane===o.lane &&
                        s.z>=lift-.15*v && s.z<=lift+.78*v));
                    groups.push({type:'gap',lane:o.lane,at:edge,take:lift,v,points:[fresh(o.lane,lift,H+.82,false,true)]});
                    report.gaps++;
                    report.added++;
                    continue;
                }
                if(o.gap){
                    // Over the gap: the last snack of this roof and the first two of the next
                    // trace the jump from the yellow edge, so the landing reads before the take-off.
                    const next=decks.find(d=>d.lane===o.lane && d.z>edge && d.z<edge+.6*v);
                    if(!next)continue;
                    const pick=[roofLine(o).at(-1),...roofLine(next).slice(0,2)].filter(Boolean);
                    if(pick.length<3)continue;
                    const lift=edge-.12*v;
                    [.16,.31,.46].forEach((t,i)=>Object.assign(pick[i],{z:lift+t*v,y:H+P.feet(t)+RULES.lift*.8,guide:true}));
                    groups.push({type:'gap',lane:o.lane,at:edge,take:lift,v,points:pick});
                    report.gaps++;
                    report.moved+=3;
                    continue;
                }
                if(o.turn){
                    // Where the arrows point to the roof beside, its first snacks wait right there.
                    const to=o.lane+o.turn,at=edge-o.overlap*.37;
                    const beside=decks.find(d=>d.lane===to && d.z<=at && d.z+d.len>at+.3*v);
                    if(beside){
                        const pick=roofLine(beside).filter(s=>s.z>=at-.05*v).slice(0,2);
                        if(leap){
                            // Two straight lines side by side and nothing between them. The new one starts at the
                            // arrows, its last snack lies where a jump comes down. The old one runs up to the arrows.
                            const ends=beside.z+beside.len-(beside.gap||beside.splitGap?.25:.11)*v;
                            const own=snacks.filter(s=>s.roof && s.lane===o.lane && s.z>=o.z && s.z<edge);
                            const plain=(lane,z,like)=>Object.assign(fresh(lane,z,H+.75,false,true),{kind:like.kind});
                            const like=pick[0]??own.at(-1);
                            if(!like)continue;
                            const times=[.1,.28,.46,.64].filter(t=>at+t*v<ends), was=snacks.length;
                            remove(roofLine(beside).filter(s=>s.z>at && s.z<at+(times.at(-1)+RULES.clear)*v));
                            const line=times.map(t=>plain(to,at+t*v,like));
                            for(let z=at-.08*v,n=0;n<4 && z>o.z+.4*v && !own.some(s=>s.z>z-.2*v);z-=.28*v,n++)plain(o.lane,z,own.at(-1)??like);
                            if(pick.length){groups.push({type:'cue',lane:to,from:o.lane,at,v,points:line});report.cues++;}
                            report.added+=snacks.length-was;
                            continue;
                        }
                        // A tenth of a second past the arrows, so a slightly late swipe still lands on it.
                        pick.forEach((s,i)=>Object.assign(s,{z:at+(.1+i*.18)*v,guide:true}));
                        if(pick.length){groups.push({type:'cue',lane:to,from:o.lane,at,v,points:pick});report.cues++;report.moved+=pick.length;}
                    }
                }
            }
        }
        if(rare){
            const before=snacks.length;
            rareGuides(groups,P,made,cartAtLanding,fresh,motion);
            report.added+=snacks.length-before;
            const points=groups.flatMap(g=>g.points);
            remove(take(mine,s=>!s.gold && s.y<1.2 && points.some(p=>!p.roof && p.lane===s.lane && Math.abs(p.z-s.z)<RULES.clear*v)));
            // A long queue with a rider in the adjacent lane has only
            // one escape. Skip it if that would need a two-lane swipe.
            if(glide && made[0]?.kind==='queue' && made.some(o=>o.kind==='rider') &&
                made.every(o=>o.kind==='queue'||o.kind==='rider')){
                const g=detour(a,made,s0,made[0],shape);
                if(g){
                    groups.push(g);
                    report.added+=g.points.length;
                    report.dropped+=g.dropped;
                }
            }
            if(motion)shortRuns(snacks.slice(s0),v,remove);
            rareRuns(snacks.slice(s0),made,v);
            report.dropped+=joinRare(snacks,s0,v);
            report.groups=groups;
            return report;
        }
        // Offset extra guide points with spare plain snacks when available.
        let surplus=report.added-report.dropped;
        if(surplus>0){
            const spare=take(mine,s=>!s.gold && s.y<1.2).sort((x,y)=>x.z-y.z);
            for(const lane of [-1,0,1]){
                const line=spare.filter(s=>s.lane===lane);
                for(let i=2;i<line.length-1 && surplus>0;i+=3){remove([line[i]]);surplus--;}
            }
            for(const s of spare)if(surplus>0 && snacks.includes(s)){remove([s]);surplus--;}
        }
        // Optional trial, after the full version has finished balancing. Only add
        // ordinary points. Preserve take-off and landing times and the number of gold snacks.
        if(continuous)for(const g of groups){
            if(!['arc','turn','gap'].includes(g.type))continue;
            const roof=g.type==='gap', base=roof?MarketRoofs.height:0;
            const height=t=>base+.82+P.feet(t)*1.40;
            const points=g.points;
            // Foreshortening hides part of the descent. Keep the ascent legible,
            // using a single food icon from this arc and smaller gold discs.
            const kind=points.find(p=>p.gold)?.kind??points[0].kind;
            const short=points.length===3;
            const rising=points[short?0:1];
            rising.z=g.take+.125*v;
            for(const p of points){
                p.y=height((p.z-g.take)/v);
                p.kind=kind;
                p.arcGold=!!p.gold;
            }
            const add=(t,lane=g.lane)=>{
                const z=g.take+t*v;
                if(snacks.some(s=>s.lane===lane && !s.guide && Math.abs(z-s.z)<.065*v))return;
                const p=fresh(lane,z,height(t),false,roof);
                p.kind=kind;
                p.arcExtra=true;
                points.push(p);
                report.added++;
            };
            if(short)add(0);
            add(.052);
            if(g.type==='turn'){
                // The next gold obstacle is at least 1.25 seconds after this one.
                // End the landing run before its approach, even at the slowest speed.
                for(const t of [.80,.98]){
                    const z=g.take+t*v;
                    if(made.some(o=>o.lane===g.to && o.z<z+.25*v && o.z+o.len>z-1))break;
                    add(t,g.to);
                }
            }else if(roof || !cartAtLanding(g.lane,g.at,g.take)){
                add(.54);
                if(short)add(.62);
            }
            points.sort((a,b)=>a.z-b.z);
        }
        report.groups=groups;
        return report;
    }
    return {RULES,revise,physics,bend};
})();
