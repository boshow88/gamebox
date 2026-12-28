'use strict';
// Beside this script, so the page may live in any folder.
const orangeFolder=new URL('../assets/models/orange/',document.currentScript.src).href;
// Skin the Blender rig in the street's WebGL2 context. Unit 0 belongs to the
// street, 1 to the sprites. Physics owns all displacement, including jumps.
// Files and the running pose outlive the WebGL context, so a recovered picture matches the lost one.
let orangeFiles;
let orangeShown=null;   // the runs on screen; labs/orange-demo.js replaces them while tuning
const orangePose={now:new Float32Array(29*16),from:new Float32Array(29*16),last:-1,changed:-1,clock:-1,
    ease:.085,stumbles:0,hurt:0,vy:0,air:false,landed:-9,slideT:-1,leapt:false,rise:0,riseFrom:0,
    jump:{kind:0,at:null},slide:{kind:0,at:null},again:false};
// Order of the clips: three runs, jump and slide in runs.bin, then moves.bin.
const ORANGE={sprint:2,jump:3,slide:4,flip:5,trip:6,hitRight:7,hitLeft:8,crash:9,land:10,hello:11,somersault:12,star:13,
    roll:14,slideBelly:15,stepRight:16,stepLeft:17};
// The clips that turn over do so round the feet and would hang lower than the plain jump. How far to
// lift them (m), in equal steps through the clip; from tools/night-market/art/orange-rise.js.
const ORANGE_RISE={
    12:[0,.03,.09,.16,.3,.47,.55,.51,.43,.33,.18,.05,0,0,0,0,0],
    5:[0,.07,.1,.1,.1,.14,.22,.27,.26,.24,.17,.05,0,0,0,0,0]};
const ORANGE_JUMPS=[ORANGE.jump,ORANGE.somersault,ORANGE.star];
const ORANGE_SLIDES=[ORANGE.slide,ORANGE.roll,ORANGE.slideBelly];
// How often a jump or slide looks like the last one: nearly always within SOON seconds of it.
const ORANGE_SOON=2,ORANGE_SAME=.82;
// How the coat sits in the street: colour strength, brightness, and how much violet night it takes.
// orange-tune.html draws with the same shade and starts from these numbers.
const orangeLook={vivid:.8,light:1,night:.35};
const ORANGE_SHADE=`
        vec3 orangeShade(vec3 coat,vec3 normal,float tall,vec3 look){
            vec3 albedo=pow(coat,vec3(.86));
            albedo=mix(vec3(dot(albedo,vec3(.3,.59,.11))),albedo,look.x)*vec3(1.,1.05,1.);
            float key=smoothstep(-.55,.75,dot(normal,normalize(vec3(-.35,.85,.4))));
            vec3 lit=albedo*mix(vec3(.66,.63,.76),vec3(1.04,1.01,.95),key);
            lit+=vec3(.012,.008,.03)+pow(1.-abs(normal.z),3.)*vec3(.088,.053,.018);
            return lit*mix(vec3(1.),vec3(.8,.7,1.),look.z)*look.y*mix(.84,1.,smoothstep(0.,.3,tall));
        }`;
// One skinned figure in the street, shared by the cat and the stall owner (boss-runner.js).
// Records of 24 bytes: place, normal, four joints, four weights, texture place.
function skinnedModel(gl,{bones,vertices,index,image,unit}){
    const program=gl.createProgram();
    function shader(type,code){
        const shader=gl.createShader(type);
        gl.shaderSource(shader,'#version 300 es\n'+code);
        gl.compileShader(shader);
        if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program,shader);
        gl.deleteShader(shader);
    }
    shader(gl.VERTEX_SHADER,`
        layout(location=0) in vec3 xyz;
        layout(location=1) in vec3 normal;
        layout(location=2) in vec4 joints;
        layout(location=3) in vec4 weights;
        layout(location=4) in vec2 tex;
        uniform mat4 pose[${bones}];
        uniform vec4 anchor; // virtual foot position, camera distance, focal length
        uniform vec4 view;   // half height, horizon, model scale, bank
        uniform float facing;
        out vec2 uv;
        out vec3 n;
        out float tall;
        void main(){
            ivec4 j=ivec4(joints);
            mat4 skin=pose[j.x]*weights.x+pose[j.y]*weights.y+
                      pose[j.z]*weights.z+pose[j.w]*weights.w;
            vec3 p=(skin*vec4(xyz/20000.,1.)).xyz;
            tall=p.z;
            float c=cos(view.w),s=sin(view.w);
            mat2 roll=mat2(c,-s,s,c);
            vec2 xy=roll*vec2(-p.x*facing,p.z)*view.z;
            float dz=-p.y*facing*view.z;
            float depth=anchor.z+dz;
            float x=(anchor.x-512.)*anchor.z+xy.x*anchor.w;
            float y=(view.x-anchor.y)*anchor.z+xy.y*anchor.w+(view.x-view.y)*dz;
            gl_Position=vec4(x/512.,y/view.x,(66.1*depth-13.2)/65.9,depth);
            vec3 a=mat3(skin)*normal;
            n=vec3(roll*vec2(-a.x*facing,a.z),a.y*facing);
            uv=tex;
        }`);
    shader(gl.FRAGMENT_SHADER,`
        precision highp float;
        in vec2 uv;
        in vec3 n;
        in float tall;
        uniform sampler2D coat;
        uniform float alpha;
        uniform vec3 look;
        out vec4 pixel;
        ${ORANGE_SHADE}
        void main(){
            pixel=vec4(orangeShade(texture(coat,uv).rgb,normalize(n),tall,look)*alpha,alpha);
        }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    const uniform=k=>gl.getUniformLocation(program,k);
    const loc={pose:uniform('pose[0]'),anchor:uniform('anchor'),view:uniform('view'),
        alpha:uniform('alpha'),coat:uniform('coat'),facing:uniform('facing'),look:uniform('look')};
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,index,gl.STATIC_DRAW);
    function attr(i,size,type,norm,start){
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i,size,type,norm,24,start);
    }
    attr(0,3,gl.SHORT,false,0);
    attr(1,3,gl.BYTE,true,6);
    attr(2,4,gl.UNSIGNED_BYTE,false,10);
    attr(3,4,gl.UNSIGNED_BYTE,true,14);
    attr(4,2,gl.UNSIGNED_SHORT,true,18);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    // Through a canvas, as the street's and the sprites' pictures go. Straight from the <img>, the
    // stall owner was once all black on an iPhone (2026-12-24). It never happened again, with or
    // without the canvas, so the cause is not known.
    const flat=document.createElement('canvas');
    flat.width=image.naturalWidth;
    flat.height=image.naturalHeight;
    flat.getContext('2d').drawImage(image,0,0);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,flat);
    flat.width=flat.height=1;
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0);
    return function paint(pose,u,v,z,focal,halfH,horizon,scale,angle,alpha,look,facing=1){
        gl.useProgram(program);
        gl.bindVertexArray(vao);
        gl.uniform1i(loc.coat,unit);
        gl.uniformMatrix4fv(loc.pose,false,pose);
        gl.uniform4f(loc.anchor,u,v,z,focal);
        gl.uniform4f(loc.view,halfH,horizon,scale,angle);
        gl.uniform3f(loc.look,look.vivid,look.light,look.night);
        gl.uniform1f(loc.alpha,alpha);
        gl.uniform1f(loc.facing,facing);
        gl.depthMask(true);
        if(alpha<1){
            // Depth first, or the face shows through the back of a see-through head.
            gl.colorMask(false,false,false,false);
            gl.drawElements(gl.TRIANGLES,index.length,gl.UNSIGNED_SHORT,0);
            gl.colorMask(true,true,true,true);
        }
        gl.drawElements(gl.TRIANGLES,index.length,gl.UNSIGNED_SHORT,0);
        gl.depthMask(false);
    };
}
// The page asks for the files early, beside the street's; the runner itself needs the WebGL context.
function orangeDownload(mode){
    const base=orangeFolder;
    return orangeFiles??=NightLoading.retry(async()=>{
        const coat=new Image();
        coat.src=base+'coat.jpg?v=2';
        const read=async r=>{
            if(!r?.ok)throw Error('橘貓模型 '+r?.status);
            return r.arrayBuffer();
        };
        const shipped=fetch(base+'runs.bin?v=chibi7').then(read);
        // runner=tune plays the runs that tools/night-market/art/orange-tune.html left in this
        // browser, and keeps the game's own beside them to compare.
        const tuned=mode==='tune'?caches.match('/orange-tune/runs.bin').then(read):null;
        if(tuned)await new Promise((ok,no)=>document.head.append(Object.assign(document.createElement('script'),
            {src:orangeFolder+'../../../labs/orange-compare.js?v=6',onload:ok,onerror:no})));
        const moves=fetch(base+'moves.bin?v=8').then(read);
        return Promise.all([tuned??shipped,coat.decode().then(()=>coat),tuned&&shipped,moves]);
    }).catch(error=>{orangeFiles=null;throw error;});
}
async function loadOrangeRunner(gl,mode){
    const [bytes,coat,shipped,extra]=await orangeDownload(mode);
    const stride=29*16;
    const [vertices,count]=new Uint32Array(bytes,0,2);
    function runs(bytes){
        const [vertices,count,...lengths]=new Uint32Array(bytes,0,7);
        let offset=28+vertices*24+count*2;
        const clips=lengths.map(n=>{
            const data=new Float32Array(bytes,offset,n*stride);
            offset+=data.byteLength;
            return data;
        });
        if(offset!==bytes.byteLength)throw Error('橘貓動畫長度不符');
        return {clips:[...clips,...moves.clips],lengths:[...lengths,...moves.lengths]};
    }
    const kinds=new Uint32Array(extra,0,1)[0],moves={clips:[],lengths:[...new Uint32Array(extra,4,kinds)]};
    const rest=new Float32Array(extra,4+4*kinds,29*3);
    let start=4+4*kinds+rest.byteLength;
    for(const n of moves.lengths){
        moves.clips.push(new Float32Array(extra,start,n*stride));
        start+=n*stride*4;
    }
    if(start!==extra.byteLength||kinds!==13)throw Error('橘貓其他動作長度不符');
    const own=runs(bytes),game=shipped&&runs(shipped);
    orangeShown=own;
    if(game)OrangeCompare.open();
    const paint=skinnedModel(gl,{bones:29,vertices:new Uint8Array(bytes,28,24*vertices),
        index:new Uint16Array(bytes,28+24*vertices,count),image:coat,unit:2});

    const state=orangePose,pose=state.now,previous=state.from;
    const target=new Float32Array(stride),legs=new Float32Array(stride);
    const tunedPace=game?Number(localStorage.getItem('orange-pace'))||1:1;
    const tunedLook=game?{...orangeLook,...JSON.parse(localStorage.getItem('orange-look')||'{}')}:orangeLook;
    let used=own;
    const fixed=['a','b','c'].indexOf(mode);
    // Averaging two far-apart turns shrinks a limb. Square each bone up again about its own joint.
    function square(p,first,last){
        for(let b=first;b<last;b++){
            const o=b*16,j=b*3,x=rest[j],y=rest[j+1],z=rest[j+2];
            // Turn this column from an offset into where the joint is, and back at the end.
            for(let i=0;i<3;i++)p[o+12+i]+=p[o+i]*x+p[o+4+i]*y+p[o+8+i]*z;
            let d=Math.hypot(p[o],p[o+1],p[o+2])||1;
            for(let i=0;i<3;i++)p[o+i]/=d;
            d=p[o]*p[o+4]+p[o+1]*p[o+5]+p[o+2]*p[o+6];
            for(let i=0;i<3;i++)p[o+4+i]-=d*p[o+i];
            d=Math.hypot(p[o+4],p[o+5],p[o+6])||1;
            for(let i=0;i<3;i++)p[o+4+i]/=d;
            p[o+8]=p[o+1]*p[o+6]-p[o+2]*p[o+5];
            p[o+9]=p[o+2]*p[o+4]-p[o]*p[o+6];
            p[o+10]=p[o]*p[o+5]-p[o+1]*p[o+4];
            for(let i=0;i<3;i++)p[o+12+i]-=p[o+i]*x+p[o+4+i]*y+p[o+8+i]*z;
        }
    }
    // Chance comes from the place on the road: the course's own dice stay untouched, and a
    // replay looks the same.
    function pick(style,kinds,G){
        const luck=n=>{const x=Math.sin(G.dist*12.9898+n*78.233)*43758.5453;return x-Math.floor(x);};
        const age=G.t-style.at,soon=style.at!==null&&age>=0&&age<ORANGE_SOON;   // age < 0: a new run
        if(!style.hold&&luck(0)>(soon?ORANGE_SAME:1/kinds.length))
            style.kind=(style.kind+1+Math.floor(luck(1)*(kinds.length-1)))%kinds.length;
        style.hold=false;      // set by labs/orange-demo.js to show one kind
        style.at=G.t;
        state.again=true;
    }
    // A stumble clip stands still, so only the body acts it. The legs keep the pace of the road.
    const hurtHips=.25;
    function runOn(run,at,much){
        const i=Math.min(run.length/stride-2,Math.floor(at)),t=at-i,a=i*stride;
        const g=legs,p=target;
        for(let k=0;k<stride;k++)g[k]=run[a+k]+(run[a+k+stride]-run[a+k])*t;
        const joint=(m,b,j,axis)=>m[b*16+axis]*rest[j*3]+m[b*16+4+axis]*rest[j*3+1]+m[b*16+8+axis]*rest[j*3+2]+m[b*16+12+axis];
        for(let axis=0;axis<3;axis++){
            // Both poses share the hips of the run, then the chest is set back on the turned hips.
            const shift=joint(g,0,0,axis)-joint(p,0,0,axis);
            for(let b=0;b<29;b++)p[b*16+12+axis]+=shift;
        }
        for(let b=1;b<29;b++){
            if(b>=14&&b<22)continue;
            for(let k=b*16;k<b*16+16;k++)p[k]=g[k]+(p[k]-g[k])*much;
        }
        for(let k=0;k<16;k++)p[k]=g[k]+(p[k]-g[k])*hurtHips;
        square(p,0,1);
        for(let axis=0;axis<3;axis++){
            const shift=joint(p,0,1,axis)-joint(p,1,1,axis);
            for(let b=1;b<29;b++)if(b<14||b>21)p[b*16+12+axis]+=shift;
        }
        // Legs: the hips' small extra turn on top of the run. hips * inverse(run hips) * leg
        const turn=[];
        for(let r=0;r<3;r++)for(let c=0;c<3;c++)turn[c*3+r]=p[r]*g[c]+p[4+r]*g[4+c]+p[8+r]*g[8+c];
        const from=[0,1,2].map(r=>g[12+r]);
        for(let b=14;b<22;b++)for(let c=0;c<4;c++){
            const o=b*16+c*4,x=g[o]-(c===3?from[0]:0),y=g[o+1]-(c===3?from[1]:0),z=g[o+2]-(c===3?from[2]:0);
            for(let r=0;r<3;r++)p[o+r]=turn[r]*x+turn[3+r]*y+turn[6+r]*z+(c===3?p[12+r]:0);
        }
    }
    // Reads the run and never writes to it: which move the cat is in, and how far along (0 to 1).
    function move(G,c,frame){
        const leap=2*c.jumpPeak/c.jumpUpSec;   // speed at take-off
        // Side clips leave the body between lanes; anything else is a trip over something ahead.
        if(G.stumbles>state.stumbles&&G.slowT>0){
            const off=G.px-G.lane;
            state.hurt=Math.abs(off)<.05?ORANGE.trip:off>0?ORANGE.hitRight:ORANGE.hitLeft;
        }
        // The player's next jump or slide always wins over the stumble.
        if(!(G.slowT>0)||G.slideT>=0||G.vy>state.vy+1)state.hurt=0;
        const air=frame==='air';
        if(!air)state.leapt=false;
        else if((!state.air||G.vy>state.vy+1)&&G.vy>0){
            state.leapt=true;
            if(!G.doubleUsed)pick(state.jump,ORANGE_JUMPS,G);
        }
        if(G.slideT>=0&&(state.slideT<0||G.slideT<state.slideT))pick(state.slide,ORANGE_SLIDES,G);
        state.slideT=G.slideT;
        if(state.air&&!air&&state.vy<-1.06*leap)state.landed=G.t;
        state.stumbles=G.stumbles;state.vy=G.vy;state.air=air;
        if(G.deathReason)return [ORANGE.crash,1-Math.max(0,G.caught)/c.crashSec];
        if(state.hurt)return [state.hurt,1-G.slowT/c.stumbleSlowSec];
        if(frame==='slide'){
            const id=ORANGE_SLIDES[state.slide.kind];
            return id===ORANGE.slide?null:[id,Math.min(1,G.slideT/c.slideSec)];
        }
        if(air){
            const turn=(1-G.vy/leap)/1.84;
            const id=G.doubleUsed?ORANGE.flip:state.leapt?ORANGE_JUMPS[state.jump.kind]:ORANGE.jump;
            return id!==ORANGE.jump&&turn<1?[id,Math.max(0,turn)]:null;
        }
        const down=(G.t-state.landed)/.3;
        return down>=0&&down<1?[ORANGE.land,down]:null;
    }
    function sample(G,c,frame,idle){
        if(idle){
            pose.set(own.clips[ORANGE.hello].subarray(0,stride));
            state.clock=state.last=-1;
            state.rise=0;
            return;
        }
        const wanted=game&&!OrangeCompare.mine?game:own,{clips,lengths}=wanted;
        const pace=wanted===own?tunedPace:1;
        if(wanted!==used){used=wanted;state.last=-1;}
        let id=fixed>=0?fixed:G.chase>0||G.dash>0?2:G.t<2.6?0:1;
        // The run's clock stops when the cat is caught; the fall carries on.
        const now=G.t+(G.deathReason?c.crashSec-Math.max(0,G.caught):0);
        const dt=now-state.clock;
        if(state.clock<0||dt<0||dt>.3){
            Object.assign(state,{last:-1,stumbles:G.stumbles,hurt:0,vy:G.vy,air:false,landed:-9,slideT:-1});
        }
        state.clock=now;
        // The game's own step count, which quickens with speed; every run shares it.
        const run=id,beat=G.runPhase*pace/(2*Math.PI)%1;
        let at=beat*(lengths[id]-1);
        const act=move(G,c,frame);
        if(act){
            id=act[0];
            at=act[1]*(lengths[id]-1);
        }else if(frame==='air'){
            id=ORANGE.jump;
            const speed=2*c.jumpPeak/c.jumpUpSec;
            at=22-16*Math.min(1,Math.max(-1,G.vy/speed));
        }else if(frame==='slide'){
            id=ORANGE.slide;
            at=(lengths[id]-1)*Math.min(1,G.slideT/c.slideSec);
        }
        if(game)OrangeCompare.show(id);
        // The same move started over blends from where the last one ended.
        if(state.last!==id||state.again){
            state.again=false;
            previous.set(pose);
            state.riseFrom=state.rise;
            state.changed=state.last<0?-1:now;
            state.ease=ORANGE_SLIDES.includes(id)?.045:state.last>ORANGE.slide&&id<ORANGE.jump?.16:.085;
            state.last=id;
        }
        const mix=Math.min(1,(now-state.changed)/state.ease);
        const m=clips[id],i=Math.min(lengths[id]-2,Math.floor(at)),a=stride*i,b=a+stride,t=at-i;
        const steps=act&&ORANGE_RISE[id];
        let rise=0;
        if(steps){
            const k=act[1]*(steps.length-1),n=Math.min(steps.length-2,Math.floor(k));
            rise=steps[n]+(steps[n+1]-steps[n])*(k-n);
        }
        state.rise=state.riseFrom+(rise-state.riseFrom)*mix;
        for(let k=0;k<stride;k++)target[k]=m[a+k]+(m[b+k]-m[a+k])*t;
        const hurt=id>=ORANGE.trip&&id<=ORANGE.hitLeft;
        if(hurt)runOn(clips[run],beat*(lengths[run]-1),id===ORANGE.trip?1:.72);
        // Changing lanes: reach out with a side step, as far as the body leans.
        const reach=id<ORANGE.jump?Math.min(1,Math.abs(G.bank||0)*1.1)*.85:0;
        if(reach>.02){
            const side=clips[G.bank>0?ORANGE.stepRight:ORANGE.stepLeft];
            for(let k=0;k<stride;k++)target[k]+=(side[k]-target[k])*reach;
        }
        for(let k=0;k<stride;k++)pose[k]=previous[k]+(target[k]-previous[k])*mix;
        if(mix<1||id>=ORANGE.slide||reach>.02)square(pose,0,29);
    }
    return function draw(G,c,frame,idle,u,v,z,focal,halfH,horizon,scale,angle,alpha){
        sample(G,c,frame,idle);
        paint(pose,u,v-state.rise*scale*focal/z,z,focal,halfH,horizon,scale,angle,alpha,used===own?tunedLook:orangeLook,idle?-1:1);
    };
}
