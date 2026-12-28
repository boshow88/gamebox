'use strict';
// Beside this script, so the page may live in any folder.
const bossFolder=new URL('../assets/models/boss/',document.currentScript.src).href;
// The stall owner who chases the cat, drawn with the cat's skinnedModel (orange-runner.js) on
// texture unit 3. Made by tools/night-market/art/export-boss.py.
let bossFiles;
const BOSS={run:0,fast:1,angry:2,pounce:3,dive:4},DIVE_SEC=1.27,BOSS_SIZE=1.28;
// A little lighter than the cat's coat: he is nearer the lens and wears dark red.
const bossLook={vivid:.86,light:1.04,night:.35};
// Where he is and what he does. He treads where the cat trod, a moment later: the same lane, the
// same jumps, the same roofs. So whatever the cat got past, he gets past too. He comes in and goes
// out over the bottom edge of the picture and never fades. Drawing only: the rules know nothing of it.
// ahead: metres in front of the cat; negative is behind it, nearer to us.
const OWNER={gap:-1.3,out:-3.1,tall:1.36,half:.42,deep:.3};
// How high the way up to a roof is at this spot, or 0 where there is none. Close enough for drawing.
function rampAt(G,c,across,ahead){
    let high=0;
    for(const o of G.obstacles){
        const left=o.z-G.dist-ahead;
        if(o.kind==='roof'&&o.ramp&&Math.abs(o.lane-across)<.5&&left>0&&left<c.rampLen)high=c.roofH*(1-left/c.rampLen);
    }
    return high;
}
// Out in the air: the rules have already stopped by then, so the cat comes down here, or it would tumble
// on the spot up there. Caught by the owner it is thrown back into the lane it had left, or it would hang
// half inside a stall. Off anything else it drops where it is, off the end of a roof down to the street.
function caughtCat(G,D){
    const c=D.CONFIG,y=G.y+(G.stairs||0),why=G.deathReason;
    if(!why||why==='home')return {px:G.px,y,floor:null};
    const lane=why==='caught'?G.lane:G.px;
    const t=c.crashSec-Math.max(0,G.caught),k=Math.min(1,t/.26);
    const roof=why!=='roof'&&G.y>c.roofH-.3&&G.obstacles.some(o=>o.kind==='roof'&&Math.abs(o.lane-lane)<.5&&o.z<=G.dist&&o.z+o.len>=G.dist);
    const ground=why==='roof'?0:D.groundAt(lane)+(G.stairs||0);
    const floor=roof?c.roofH:Math.min(y,Math.max(ground,rampAt(G,c,lane,0)));
    return {px:G.px+(lane-G.px)*k*(2-k),y:Math.max(floor,y-15*t*t),floor};
}
function stallOwner(){
    const smooth=k=>(k=Math.min(1,Math.max(0,k)),k*k*(3-2*k)),mix=(a,b,k)=>a+(b-a)*k;
    let steps=[],last={dist:0,clock:0},now=null,duck=0,hop=0,spot=null;
    // The cat's footsteps, one every 10 cm, for as far back as he can be.
    function tread(G,ground,feet){
        const end=steps.at(-1);
        if(end&&G.dist-end[0]<.1)return;
        steps.push([G.dist,G.px,feet,ground,G.slideT>=0?1:0]);
        if(steps.length>90)steps.splice(0,45);
    }
    function step(dist){
        let i=steps.length-1;
        while(i>0&&steps[i][0]>dist)i--;
        const a=steps[i],b=steps[i+1]||a,k=b===a?0:Math.min(1,Math.max(0,(dist-a[0])/(b[0]-a[0])));
        return a.map((v,n)=>mix(v,b[n],k));
    }
    // Room for him at this place, among everything but the thing the cat has just tripped over?
    function free(G,D,x,ahead,y,lane){
        for(const o of G.obstacles){
            const z=o.z-G.dist,shape=D.obstacleShape(o),base=o.base||0;
            if(o.hit||o.kind==='sign'||z>ahead+OWNER.deep||z+(o.len||shape.len)<ahead-OWNER.deep)continue;
            if(Math.abs(D.lanePos(o)*lane-x)>shape.w/2+OWNER.half)continue;
            if(o.kind==='roof'?y<D.CONFIG.roofH-.3:y<base+(shape.h||2)&&y+OWNER.tall>base)return false;
        }
        return true;
    }
    function floor(G,D,x,ahead,y,lane){
        const c=D.CONFIG;
        return y>c.roofH-1&&G.obstacles.some(o=>o.kind==='roof'&&Math.abs(D.lanePos(o)*lane-x)<.8
            &&o.z-G.dist<ahead&&o.z-G.dist+o.len>ahead)?c.roofH:rampAt(G,c,x/lane,ahead)+(Math.abs(x-G.lane*lane)<.1&&rampAt(G,c,G.lane,ahead)?y-rampAt(G,c,G.lane,0):0);
    }
    // Caught: in front of the cat, facing us, where both can be seen; else in a free lane beside it.
    function place(G,D,lane){
        const x=G.lane*lane,y=caughtCat(G,D).floor,half=1.02*lane;
        const spots=[[x,1.15,Math.PI*.95]];
        for(const side of G.lane>0?[-1,1]:[1,-1])if(Math.abs(x+side*1.1)<=half)spots.push([x+side*1.1,-.35,side*2.35]);
        const found=spots.map(([x,ahead,turn])=>({x,ahead,turn,y:floor(G,D,x,ahead,y,lane)}));
        return found.find(s=>free(G,D,s.x,s.ahead,s.y,lane))||found[0];
    }
    return function owner(G,D,lane){
        const c=D.CONFIG,caught=G.deathReason==='caught',clock=G.t+(G.deathReason?c.crashSec-Math.max(0,G.caught):0);
        const dt=clock-last.clock;
        if(G.dist<last.dist||dt<0||dt>1){steps=[];now=null;duck=hop=0;}   // a new run, or a jump in time
        last={dist:G.dist,clock};
        const feet=G.y+(G.stairs||0);
        tread(G,D.groundAt(G.px)+(G.stairs||0),feet);
        if(!caught)spot=null;
        const intro=!G.chase&&G.introChase>0;
        if(caught&&G.chase>0){
            // He leaps over the cat and turns round on it.
            const t=c.crashSec-Math.max(0,G.caught),from=spot?.from||(now?.ahead>-2.6?now:{x:G.lane*lane,y:caughtCat(G,D).floor,ahead:-2.6});
            spot||={...place(G,D,lane),from};
            const k=Math.min(1,t/.42),way=k*(1.6-.6*k);
            return now={act:k<.86?'pounce':'angry',t:k<.86?.15+.7*k:(t-.36)/(c.crashSec-.36),clock,duck:0,
                x:mix(from.x,spot.x,way),ahead:mix(from.ahead,spot.ahead,way),
                y:mix(from.y,spot.y,k)+4*1.15*k*(1-k),ground:k<.5?from.y:spot.y,turn:spot.turn*smooth((k-.35)/.65),still:true};
        }
        let ahead,act='run',t=0;
        if((G.chase||intro)&&!G.deathReason){
            const left=intro?G.introChase:G.chase,since=(intro?2.6:c.chaseSec)-left;
            // Rushes in and stays at the cat's heels, near enough to show who he is. When his time is
            // nearly up he tires and drops back, throws himself at the cat, once, lands on his belly,
            // and the road carries him off.
            const leapAt=intro?1.3:1.6,leap=leapAt-left;
            ahead=mix(OWNER.out,OWNER.gap,intro?1:smooth(since/.4))+.08*Math.sin(since*2.6)
                -.45*smooth(leap/(intro?.45:1)+1);
            // While the cat is up in the air at the start he runs right below it, seen from head to heel.
            if(intro)ahead+=.4*(1-smooth((since-.3)/.6))+1.5*Math.sin(Math.PI*Math.min(1,since/.75));
            if(leap>0){
                act='dive';t=Math.min(1,leap/DIVE_SEC);
                ahead+=.65*smooth(leap/.52)-7*Math.max(0,leap-.58)**2;
            }else if(since<3)act='fast';
        }else{
            // A dash, or the cat ran into something: he drops back out of the picture.
            if(!now||now.still)return now=null;
            ahead=now.ahead-Math.max(0,dt)*3.4;
            if(ahead<OWNER.out)return now=null;
            if(now.act==='dive'){act='dive';t=now.t;}
        }
        // A hop so near the lens would hide the cat: he jumps half as high and hangs back a little.
        const air=Math.min(1.5,Math.max(0,step(G.dist+ahead)[2]-step(G.dist+ahead)[3]))*.5;
        hop+=(air-hop)*(1-Math.exp(-Math.max(0,dt)*14));
        ahead-=.9*hop;
        // Still up on a roof the cat has left: stay out of the picture until he is down as well.
        if(now)ahead-=1.3*Math.max(0,now.y-feet-.1);
        const [,px,y,ground]=step(G.dist+ahead),low=step(G.dist+ahead+.45)[4];
        duck+=((low>.5?1:0)-duck)*(1-Math.exp(-Math.max(0,dt)*18));
        const want=intro?0:ground+.5*Math.min(1.5,Math.max(0,y-ground));      // the cat's opening leap is its own
        const high=now?Math.min(now.y+14*Math.max(0,dt),Math.max(now.y-9*Math.max(0,dt),want)):want;
        if(act!=='dive'&&high-ground>.2){act='pounce';t=.36;}
        return now={act,t,clock,x:px*lane,ahead,y:high,ground:intro?0:ground,duck,turn:0};
    };
}
function bossDownload(){
    const base=bossFolder;
    return bossFiles??=NightLoading.retry(async()=>{
        const coat=new Image();
        coat.src=base+'coat.jpg?v=4';
        const [bytes]=await Promise.all([fetch(base+'boss.bin?v=16').then(r=>{
            if(!r.ok)throw Error('老闆模型 '+r.status);
            return r.arrayBuffer();
        }),coat.decode()]);
        return [bytes,coat];
    }).catch(error=>{bossFiles=null;throw error;});
}
async function loadBossRunner(gl){
    const [bytes,coat]=await bossDownload(),stride=26*16;
    const [vertices,count,kinds]=new Uint32Array(bytes,0,3),lengths=new Uint32Array(bytes,12,kinds);
    let at=12+4*kinds+26*12;                 // past the joints' resting places
    const mesh=new Uint8Array(bytes,at,24*vertices);
    at+=24*vertices;
    const index=new Uint16Array(bytes,at,count);
    at+=2*(count+count%2);
    const clips=[...lengths].map(n=>{
        const clip=new Float32Array(bytes,at,n*stride);
        at+=clip.byteLength;
        return clip;
    });
    if(at!==bytes.byteLength||kinds!==5)throw Error('老闆動畫長度不符');
    const paint=skinnedModel(gl,{bones:26,vertices:mesh,index,image:coat,unit:3});
    const pose=new Float32Array(stride),from=new Float32Array(stride),shown=new Float32Array(stride);
    const state={act:'',clock:-1,changed:-1};
    return function draw(G,now,u,v,z,focal,halfH,horizon){
        const id=BOSS[now.act],clip=clips[id],last=lengths[id]-1;
        // Heavier than the cat: fewer, longer steps, never in time with it.
        const at=now.act==='angry'?Math.min(1,Math.max(0,now.t))*last:now.act==='pounce'||now.act==='dive'?now.t*last
            :(G.runPhase*.86/(2*Math.PI)+.31)%1*last;
        const clock=now.clock;
        if(clock<state.clock||clock-state.clock>.3)state.act='';
        state.clock=clock;
        if(state.act!==now.act){
            from.set(pose);
            state.changed=state.act?clock:-1;
            state.act=now.act;
        }
        const i=Math.min(last-1,Math.floor(at)),t=at-i,a=i*stride,mix=Math.min(1,(clock-state.changed)/.13);
        for(let k=0;k<stride;k++){
            const p=clip[a+k]+(clip[a+k+stride]-clip[a+k])*t;
            pose[k]=mix<1?from[k]+(p-from[k])*mix:p;
        }
        // Caught it: he turns round, so his face can be seen. Under a low sign he squeezes down.
        const turn=now.turn,c=Math.cos(turn),s=Math.sin(turn);
        const wide=1+.12*now.duck,tall=1-.32*now.duck;
        for(let k=0;k<stride;k+=4){
            const x=pose[k]*wide,y=pose[k+1]*wide;
            shown[k]=c*x-s*y;
            shown[k+1]=s*x+c*y;
            shown[k+2]=pose[k+2]*tall;
            shown[k+3]=pose[k+3];
        }
        paint(shown,u,v,z,focal,halfH,horizon,BOSS_SIZE,0,1,bossLook);
    };
}
