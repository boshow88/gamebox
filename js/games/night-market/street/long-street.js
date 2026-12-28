// G1. Coordinates are absolute row numbers. Only the renderer converts to
// camera-relative metres. No clocks or calls to the game's RNG in this file.
const LongStreet=(()=>{
    const version=1, span=6, section=40, ahead=14, behind=44;
    const shops=['squid','corn','tofu','rings','tea','fruit','cutlet-shop'];
    const quiet=['home','shutter','alley','garage','garden'];
    const names={'cutlet-shop':'雞排',squid:'烤魷魚',corn:'烤玉米',tofu:'豆花',rings:'套圈圈',tea:'茶飲',fruit:'水果',
        home:'住宅',shutter:'鐵捲門',alley:'巷口',garage:'停車棚',garden:'花台'};
    const family=id=>id==='squid'||id==='corn'?'grill':id;
    const pairKey=ids=>ids.map(family).sort().join('/');
    function hash(seed,index,salt){
        let x=(seed^Math.imul(index,0x9e3779b1)^Math.imul(salt,0x85ebca6b))>>>0;
        x=Math.imul(x^(x>>>16),0x7feb352d);
        x=Math.imul(x^(x>>>15),0x846ca68b);
        return (x^(x>>>16))>>>0;
    }
    const gate=(route,part)=>section*part+20+hash(route,part,1)%5;
    // A fixed test course, not a replacement for fillCourse. Each 240 m
    // section has a clear stretch on both sides of the arch.
    function course(route,i){
        const part=Math.floor(i/section), local=i-part*section, offset=i-gate(route,part);
        let event=null;
        for(const [j,base] of [5,12,31,38].entries()){
            if(local!==base+hash(route,part,2+j)%2)continue;
            const lane=hash(route,i,9)%3-1;
            const safe=lane===0?(hash(route,i,10)%2?1:-1):0;
            event={z:i*span+2,lane,safe,kind:['scooter','sign','queue','cart'][hash(route,i,11)%4],
                food:['cutlet','tea','skewer','sausage'][hash(route,i,12)%4]};
        }
        return {event,arch:offset===0,approach:offset===-1||offset===-2,busy:offset>=-1 && offset<=3};
    }
    function follow(rows,z){
        for(const {event:e} of rows){
            if(!e?.safe)continue;
            const gap=e.z-z;
            if(gap>19||gap< -14)continue;
            const t=Math.min(1,(19-gap)/9,(gap+14)/9);
            return e.safe*t*t*(3-2*t);
        }
        return 0;
    }
    // archAt(i): I1 places arches where the game's checkpoints are, instead of the
    // fixed test course. Rows then carry no route events.
    function scheduled(archAt,i){
        return {event:null,arch:archAt(i),approach:archAt(i+1)||archAt(i+2),
            busy:[1,0,-1,-2,-3].some(d=>archAt(i+d))};
    }
    function planner({seed=25,route=42,decor=seed,available=shops,archAt=null,rest=false}={}){
        const list=shops.filter(id=>available.includes(id)).concat(quiet);
        const candidates=[];
        for(const a of list)for(const b of list){
            if(family(a)===family(b))continue;
            const ids=[a,b];
            const families=ids.map(family);
            const gateSafe=families.every(f=>f==='tofu'||f==='tea'||quiet.includes(f));
            candidates.push({ids,families,gateSafe,key:pairKey(ids),quiet:quiet.filter(id=>ids.includes(id)).length});
        }
        const recent=[], window=[];
        // rest: more quiet fronts, about three in ten. How many stalls stand in a row before the next one
        // is drawn anew each time, so the street keeps no beat. Without it there is one in five, but in
        // clumps, with eight stalls or more in a row between them.
        const rows=[1,1,2,2,2,2,3,3,4,5];
        let since=[0,1];
        let next=0;
        function generate(){
            const i=next++, plan=archAt?scheduled(archAt,i):course(route,i);
            const blocked=[new Set(),new Set()];
            for(const prev of recent.slice(-3))for(const side of [0,1])blocked[side].add(family(prev.ids[side]));
            const keys=new Set(recent.map(v=>v.key));
            let best=-Infinity, pick;
            const zone=Math.floor(i/8);
            const preferred=['grill','rings','tofu','fruit','tea','cutlet-shop'][hash(seed,zone,1)%6];
            for(const [idx,c] of candidates.entries()){
                if(plan.arch && !c.gateSafe)continue;
                if(blocked[0].has(c.families[0])||blocked[1].has(c.families[1]))continue;
                // Hard lane/footprint filters first, then an unordered pair
                // cooldown. The emergency pool always has five distinct shapes.
                let score=hash(seed,i,idx+17)/4294967296;
                if(keys.has(c.key))score-=20;
                if(c.quiet===2)score-=5;
                else if(c.quiet===1)score-=plan.busy ? .6:.10;
                if(rest)for(const side of [0,1]){
                    const due=since[side]>=rows[hash(seed,i-since[side],21+side)%rows.length];
                    if(quiet.includes(c.ids[side])!==due)score-=3;
                }
                if(c.families.includes(preferred))score+=.17;
                if(recent.at(-1)?.families.some(id=>c.families.includes(id)))score-=.5;
                if(score>best){pick=c;best=score;}
            }
            const fallback=keys.has(pick.key)?'pair':pick.quiet===2?'quiet':null;
            since=since.map((n,side)=>quiet.includes(pick.ids[side])?0:n+1);
            recent.push(pick);
            if(recent.length>8)recent.shift();
            const accent=hash(decor,i,5);
            return {i,z:i*span,...plan,ids:pick.ids,key:pick.key,fallback,
                facade:hash(decor,i,2)%8,accent:accent%2,lights:!plan.arch&&i%3===hash(decor,zone,6)%3,
                theme:hash(decor,zone,7)%3};
        }
        // Retain one section of history for scrubbing, plus a small lookahead.
        // Only explicit seeks outside history require a deterministic rewind.
        function at(index){
            const first=Math.max(0,index);
            if(window.length && first<window[0].i){recent.length=window.length=next=0;since=[0,1];}
            while(next<=first+ahead){
                window.push(generate());
                if(window.length>ahead+behind+1)window.shift();
            }
            return window.slice(first-window[0].i,first-window[0].i+ahead+1);
        }
        return {at,get size(){return window.length;},get generated(){return next;}};
    }
    return {version,span,section,ahead,behind,shops,quiet,names,family,pairKey,hash,gate,course,follow,planner};
})();
if(typeof module!=='undefined')module.exports=LongStreet;
