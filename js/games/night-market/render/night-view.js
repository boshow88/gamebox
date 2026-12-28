'use strict';
// Hand both shaders to the driver without asking how it went. Asking makes the page wait for the
// whole compilation (140-180 ms on a desktop GPU), so startNightView() asks only when it has
// nothing else left to prepare.
// What a mesh is, for the shader: it raises each sort of obstacle in its own way at a distance. A plain
// prop is only lit and fogged. grey and runner are for the study pages.
const StreetLayer=Object.freeze({street:0,prop:1,grey:2,runner:3,scooter:4,rider:5,sign:6,tape:7,queue:8,
    stand:9,truck:10,ramp:11,beam:12,halo:13});
// Within the street, for color=calm: stalls and visitors, two sorts of house block (a lit window on the
// left or on the right), and the lights and flags overhead.
const StreetKind=Object.freeze({stall:0,houses_a:1,overhead:2,houses_b:3});
const shaderNames=(prefix,table)=>Object.entries(table).map(([k,v])=>'#define '+prefix+'_'+k.toUpperCase()+' '+v+'\n').join('');
// Only the game's own renderer (game-view.js) knows how to colour a street calmly.
const calmStreet=()=>typeof NightGame3D!=='undefined' && NightLook.calm;
function streetProgram(canvas) {
    const gl=canvas.getContext('webgl2',{antialias:true,powerPreference:'low-power'});
    if(!gl)return {};
    const program=gl.createProgram();
    function shader(kind,source) {
        const s=gl.createShader(kind);
        gl.shaderSource(s,'#version 300 es\n'+shaderNames('LAYER',StreetLayer)+shaderNames('KIND',StreetKind)+(typeof NightGame3D!=='undefined'?'#define I1\n'+(calmStreet()?'#define CALM\n':'')+(NightLook.festive?'#define FESTIVE\n':''):'')+source); gl.compileShader(s);
        gl.attachShader(program,s);
    }
    shader(gl.VERTEX_SHADER,`
        layout(location=0) in vec3 point;
        layout(location=1) in vec3 paint;
        layout(location=2) in vec2 tex;
        layout(location=3) in vec3 edge;
        uniform vec4 lens;
        uniform float halfH;   // half the virtual canvas height: 768 for the 1024 x 1536 (2:3) frame
        uniform vec3 view;
        uniform float shift;
        #ifdef I1
        uniform vec3 bend;
        #endif
        out vec3 color;
        out vec3 pos;
        out vec3 stroke;
        out vec2 uv;
        void main() {
            float x=point.x-view.x, z=point.z+shift;
            float lateral=x*view.y-z*view.z;
            float depth=x*view.z+z*view.y;
            float height=point.y-lens.z;
            #ifdef I1
            // Match I1Camera.projection for all street and prop geometry.
            float t=max(0.,depth-bend.x);
            height-=bend.y*t*t;
            lateral+=bend.z*t*t;
            #endif
            gl_Position=vec4(lateral*lens.x/512.,
                (1.-lens.y/halfH)*depth+height*lens.x/halfH,
                (66.1*depth-13.2)/65.9,depth);
            color=paint; uv=tex; stroke=edge; pos=point;
            if(edge.z<0.) {
                vec3 normal=vec3(edge.xy,edge.z+2.);
                stroke.x=dot(normal,normalize(vec3(-x,lens.z-point.y,-z)));
            }
        }`);
    shader(gl.FRAGMENT_SHADER,`
        precision highp float;
        in vec3 color;
        in vec3 pos;
        in vec3 stroke;
        in vec2 uv;
        uniform sampler2D atlas;
        uniform vec4 lens;
        uniform vec4 lamps;
        uniform vec3 district;
        uniform vec2 baskets;
        uniform bool grey;
        uniform int layer;
        uniform int finish;
        uniform bool glow;
        #ifdef I1
        uniform bool readable;
        // Local mesh coordinates (metres), independent of the curved projection.
        // Raise broad colour blocks, preserving dark tyres and the sign opening.
        vec3 clarify(vec3 c){
            if(layer==LAYER_SCOOTER || layer==LAYER_RIDER){
                bool front=layer==LAYER_RIDER;
                vec2 lamp=front?vec2(.8,.34):vec2(.47,.07);
                vec2 offset=vec2(pos.x,pos.y-lamp.x)/vec2(.16,.10);
                float lit=(1.-smoothstep(.45,1.25,dot(offset,offset)))*(1.-smoothstep(lamp.y,lamp.y+.12,pos.z));
                vec3 body=front?vec3(1.,.26,.14):vec3(1.,.78,.18);
                float paint=smoothstep(.12,.32,c.r-c.b);
                c=mix(c,body,.55*paint);
                return mix(c,front?vec3(1.38,1.29,.87):vec3(1.26,.23,.11),lit);
            }
            if(layer==LAYER_SIGN){
                if(pos.y<1.04 || pos.y>2.06)return c;
                // Separate both chevrons from the teal background.
                return c.r>.65 ? c*1.24 : c*vec3(.82,1.14,1.18);
            }
            if(layer==LAYER_TAPE)return c*1.32; // reflective barrier tape
            if(layer==LAYER_QUEUE && pos.y>1.70)return c*1.27; // queue paddle
            if(layer==LAYER_STAND && pos.y>1.92)return c*1.22; // awning
            if(layer==LAYER_TRUCK && pos.y>1.2)return c*1.3; // roof lip
            if(layer==LAYER_RAMP)return c*1.16; // ramp
            return max(vec3(0.),(c-.32)*1.13+.35);
        }
        #endif
        #ifdef CALM
        uniform int kind;
        float luma(vec3 c){return dot(c,vec3(.3,.59,.11));}
        vec3 calm(vec3 c,float a,float d,float warmth){
            float y=luma(c),far=smoothstep(7.,26.,d);
            if(kind==KIND_STALL){
                // Stalls keep their light. Their teal turns indigo: teal means "you can run on this".
                #ifndef FESTIVE
                c=mix(c,y*vec3(.90,.95,1.34),.45*smoothstep(.02,.14,min(c.g,c.b)-c.r));
                #endif
                c=mix(vec3(luma(c)),c,mix(.97,.78,far));
                c=mix(vec3(.47,.31,.38),c,mix(1.,.80,far))*mix(vec3(1.08,1.06,1.03),vec3(1.06,1.03,1.),far);
                return c-max(c-.82,vec3(0.))*.45;
            }
            if(pos.y>.083){
                // The upper floor is lit from below: warm over a stall's lamp, darker and a little more
                // violet towards the roof. No stall underneath (its lamp is a stand-in at 5 m), no light.
                // Evenly violet walls looked haunted under this sky; pale sand looked like another picture.
                float up=smoothstep(3.4,6.7,pos.y);
                float lift=(pos.x<0.?lamps.x:lamps.z)<4.5?smoothstep(.10,.27,warmth):0.;
                vec3 wall=mix(c,y*mix(vec3(1.08,.92,1.02),vec3(.97,.87,1.19),up),.48)*mix(.80,.52,up);
                wall=mix(vec3(.37,.255,.365),wall+lift*(c+.10)*vec3(.56,.35,.15),mix(.965,.74,far));
                // One of the four windows in a block stays on, on the left or on the right.
                float z=kind==KIND_HOUSES_A?pos.z-.49:pos.z-3.53;
                bool lit=(kind==KIND_HOUSES_A)==(pos.x>0.) && a>4.5 && pos.y>4.36 && pos.y<5.85 && z>0. && z<1.85;
                return lit?mix(wall,c,mix(.60,.40,far)):wall;
            }
            if(a<1.95){
                // The road: the stalls light it too. Its painted lines keep their colour.
                c=mix(c,y*vec3(1.14,.95,1.18),.25*(1.-smoothstep(.25,.45,y)));
                return c+smoothstep(.1,1.95,a)*warmth*vec3(.26,.13,.045);
            }
            // Pavement, warmer in front of a stall.
            vec3 brick=mix(c,y*vec3(1.13,.96,.94),.34);
            #ifdef FESTIVE
            // The pink bricks, a little greyer and with softer joints. All grey-brown stone looked drab to the user.
            brick=mix(brick,mix(c,mix(.36,y,.62)*vec3(1.09,.99,.90),.72),.2);
            #endif
            c=brick;
            return c+smoothstep(2.1,3.6,a)*warmth*vec3(.26,.15,.05);
        }
        #endif
        out vec4 result;
        void main(){
            float d=1./gl_FragCoord.w;
            if(grey) {
                result=vec4(mix(color,vec3(.71,.78,.81),smoothstep(9.,48.,d)),1.);
                return;
            }
            vec4 texel=texture(atlas,uv);
            // The single-row study draws the runner at its true depth, so a
            // passed sign can occlude the sprite. The street keeps its own fog.
            if(layer==LAYER_RUNNER){ result=texel; return; }
            #ifdef I1
            if(layer==LAYER_BEAM || layer==LAYER_HALO){
                // I5.9 warn=beam: the vertex colour is the headlight, blended as premultiplied
                // light (rgb + road * (1 - a)). The beam on the road also covers part of the
                // violet tarmac, so dim amber reads warm rather than mauve; the lamp glow (above
                // the road) only adds. Dim with distance gently, not with the street fog. Up
                // close the glow steps back so the body reads; the wide halo (13) is for far sightings.
                float k=1.-.3*smoothstep(14.,60.,d);
                vec3 c=color*k;
                if(pos.y>.1){
                    c*=mix(.4,1.,smoothstep(4.,14.,d));
                    if(layer==LAYER_HALO)c*=smoothstep(14.,30.,d);
                    result=vec4(c,0.);
                }else result=vec4(c,.55*max(c.r,c.g));
                return;
            }
            #endif
            if(layer!=LAYER_STREET){
                vec3 prop=color*(uv.x<0. ? vec3(1.) : texel.rgb);
                if(layer==LAYER_GREY)prop=vec3(.86,.9,.95)*(.39+.69*dot(color,vec3(.3,.6,.1)));
                float fogStart=11.;
                #ifdef I1
                if(readable){
                    fogStart=23.;
                    if(d>12.)prop=mix(prop,clarify(prop),smoothstep(12.,25.,d));
                }
                #endif
                float haze=.48;
                #ifdef CALM
                prop=max(vec3(0.),mix(vec3(luma(prop)),prop,1.10))*vec3(1.07,1.,.96);
                haze=.45;
                #endif
                result=vec4(mix(prop,vec3(.49,.27,.43),haze*smoothstep(fogStart,58.,d)),1.);
                return;
            }
            float fog=smoothstep(11.,43.,d);
            if(glow) {
                result=vec4(texel.rgb,texel.a*(1.-fog)*.5);
                return;
            }
            vec3 col=color;
            if(uv.x>=0.)col*=texel.rgb;
            float a=abs(pos.x);
            // Local illumination is anchored to the stalls, not the camera.
            vec2 lamp=pos.x<0.?lamps.xy:lamps.zw;
            vec3 lampDelta=vec3(abs(pos.x)-lamp.x,pos.y-(lamp.x<3.5?2.13:2.03),pos.z-lamp.y);
            lampDelta.z=min(abs(lampDelta.z),30.-abs(lampDelta.z))*.64;
            float warmth=1./(1.+dot(lampDelta,lampDelta)*.64);
            float midnight=.8+.032*smoothstep(0.,2.8,pos.y);
            col*=vec3(midnight,midnight+.03,midnight+.135);
            col+=vec3(.022,.013,.055);
            if(finish>=2) {
                // Preserve local colour under the stall lights, including white fur.
                col+=warmth*vec3(.249,.154,.04)*(.085+col);
                col-=max(col-.86,vec3(0.))*.36;
            } else col+=warmth*vec3(.35,.233,.058)*(.14+col);
            if(pos.y<.081 && a<1.95) {
                float seam=abs(fract(pos.z*.5+.5)-.5);
                col*=.88+.12*smoothstep(.0,.009,seam);
                col+=vec3(.073,.052,.08)*smoothstep(4.,16.,d);
                col+=vec3(.13,.056,.038)*smoothstep(1.05,2.,a)*warmth;
            }
            if(pos.y<.083 && a>1.95) {
                col*=1.-.41*smoothstep(2.,3.8,a);
                if(lamp.x>3.5 && (finish!=3 || abs(lamp.x-3.94)<.01) && pos.z<2.6) {
                    float crate=length((vec2(a,pos.z)-vec2(3.16,1.54))*vec2(1.45,1.92));
                    float stool=length((vec2(a,pos.z)-vec2(2.68,.76))*2.28);
                    float basket=pos.x<0.?baskets.x:baskets.y;
                    col*=.61+.39*smoothstep(.48,1.,min(crate+1.-basket,stool));
                }
            }
            vec2 border=min(stroke.xy,1.-stroke.xy)/max(fwidth(stroke.xy),vec2(.000001));
            float width=max(0.,stroke.z)*lens.w*clamp(7./d,.18,1.15);
            float outline=(1.-smoothstep(max(0.,width-.45),width+.45,min(border.x,border.y)))*min(width*2.,1.);
            if(stroke.z<0.) outline=1.-smoothstep(.26,.5,abs(stroke.x));
            if(finish==0) {
                col=mix(col,vec3(.146,.064,.162),outline*.94);
            } else {
                // Avoid doubling up with painted tile, sign and wood joints.
                // Fade lines on tiny and distant objects before they fuse together.
                float strength=uv.x>=0. ? .08 : .35;
                if(stroke.z<0.) strength=.28;
                float fade=1.-smoothstep(5.,17.,d);
                vec3 tint=col*vec3(.46,.36,.49)+vec3(.055,.012,.049);
                col=mix(col,tint,strength*outline*fade);
            }
            if(finish==3 && a>1.95)col*=district;
            #ifdef CALM
            if(kind==KIND_STALL || (kind!=KIND_OVERHEAD && (a>1.95 || pos.y<.081)))col=calm(col,a,d,warmth);
            #endif
            col=mix(col,vec3(.49,.27,.43),fog*.96);
            result=vec4(col,1.);
        }`);
    gl.linkProgram(program);
    return {gl,program};
}
function startNightView(review,ready) {
    const $=id=>document.getElementById(id);
    const canvas=$('street'),{gl,program}=ready||streetProgram(canvas);
    function fail(message) {
        $('fault').hidden=false;
        $('fault').textContent=message;
        for (const el of document.querySelectorAll('button,input')) el.disabled=true;
        if(typeof NightLoading!=='undefined')NightLoading?.done();   // nothing more is coming; a run still cannot start
    }
    if(!gl)return fail('請使用支援 WebGL 2 的瀏覽器，並開啟硬體加速。');
    const {camera,lane,visibleCopies}=NightStreet;
    const road=typeof NightRoadPreview!=='undefined';
    // I1 (games/night-market.html) reuses the G1 setup with the game's own simulation.
    const game3d=typeof NightGame3D!=='undefined';
    if(playable())recoverContext(canvas,review);   // study pages build their own controls once and keep asking for a reload
    else canvas.addEventListener('webglcontextlost',()=>fail('3D 畫面已中斷，請重新整理。'));
    const longStreet=typeof NightLongPreview!=='undefined'||game3d;
    const materials=NightMaterials.atlas(road||longStreet,longStreet);
    if(longStreet){
        NightRings.atlas(materials);
        NightCutlet.atlas(materials);
        review?.lettering(materials);
    }
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))
        throw Error(gl.getProgramInfoLog(program)||(gl.getAttachedShaders(program)||[]).map(s=>gl.getShaderInfoLog(s)).join('\n'));
    gl.useProgram(program);
    const uniform=name=>gl.getUniformLocation(program,name);
    const lens=uniform('lens'),view=uniform('view'),shift=uniform('shift'),grey=uniform('grey'),glow=uniform('glow');
    const halfH=uniform('halfH');
    gl.uniform1f(halfH,768);
    gl.enable(gl.DEPTH_TEST);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,materials.canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,3);
    const finish=uniform('finish'), lamps=uniform('lamps'), baskets=uniform('baskets');
    const studio=typeof NightStudio!=='undefined';
    gl.uniform2f(baskets,1,1);
    gl.uniform4f(lamps,3.1,2.62,3.94,1.9);
    // Same picture from fewer vertices: each quad arrives as two triangles that repeat two
    // corners bit for bit, so keep four and index them in the original order. Study pages wrap
    // upload() to read or splice plain triangles, and by wrapping it they opt out of this.
    upload.indexed=(mesh,data,attributes)=>{
        const words=new Uint32Array(data.vertices.buffer),width=attributes.reduce((n,v)=>n+v,0);
        const same=(a,b)=>{
            for(let i=0;i<width;i++)if(words[a*width+i]!==words[b*width+i])return false;
            return true;
        };
        const kept=new Uint32Array(words.length),order=new Uint32Array(data.count);
        let used=0,to=0;
        const keep=v=>{for(let from=v*width,end=from+width;from<end;)kept[to++]=words[from++];return used++;};
        for(let i=0;i<data.count;i+=3){
            order[i]=keep(i);order[i+1]=keep(i+1);order[i+2]=keep(i+2);
            if(i+5<data.count && same(i,i+3) && same(i+2,i+4)){
                order[i+3]=order[i];order[i+4]=order[i+2];order[i+5]=keep(i+5);
                i+=3;
            }
        }
        upload(mesh,{...data,vertices:new Float32Array(kept.buffer,0,to)},attributes);
        const index=used>65535?order:new Uint16Array(order);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,index,gl.STATIC_DRAW);
        mesh.index=used>65535?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT;
        mesh.indexBytes=index.BYTES_PER_ELEMENT;
        return to*4+index.byteLength;
    };
    if(longStreet){
        const sky=$('sky'), extend=game3d && !!NightLook.sky;
        sky.classList.toggle('extended',extend);
        NightMaterials.sky(sky,extend?NightLook.sky:null);
        gl.uniform1i(finish,3);
        return (game3d?NightGame3D:NightLongPreview).init({gl,canvas,sky:extend?sky:null,uv:materials.uv,upload,view,lens,halfH,shift,lamps,baskets,glow,
            layer:uniform('layer'),district:uniform('district'),bend:uniform('bend'),readable:uniform('readable'),calm:calmStreet(),kind:uniform('kind'),review});
    }
    let illustrated=true, zoom=false;
    const market=NightBlock.pair(NightStreet,NightShops,[1,1]);
    const setups=[
        {vao:gl.createVertexArray(),buffer:gl.createBuffer()},
        {vao:gl.createVertexArray(),buffer:gl.createBuffer()}
    ];
    function upload(mesh,data,attributes) {
        gl.bindVertexArray(mesh.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);
        gl.bufferData(gl.ARRAY_BUFFER,data.vertices,gl.STATIC_DRAW);
        const stride=attributes.reduce((n,v)=>n+v,0);
        let start=0;
        attributes.forEach((n,i)=>{
            gl.enableVertexAttribArray(i);
            gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride*4,start*4);
            start+=n;
        });
        mesh.detailStart=data.detailStart;
        mesh.solid=data.solid??data.split;
        mesh.count=data.count??data.split;
    }
    function paint() {
        upload(setups[0],NightBlock.painted(NightStreet,market,materials.uv,illustrated),[3,3,2,3]);
    }
    function build() {
        paint();
        upload(setups[1],market.pack(),[3,3]);
    }
    if(!studio && !road) build();
    const span=market.rows.length*6;
    NightMaterials.sky($('sky'));
    const sprites=window.createMarketArt().cat,actor=$('actor'),ctx=actor.getContext('2d');
    const start=6.65;
    let travel=-start, player=0, target=0, cameraMode=0, white=false, speed=2, moving=false;
    let frame=0,last=0,phase=2;
    function draw() {
        const width=Math.max(2,Math.min(720,Math.round(canvas.clientWidth*devicePixelRatio/2)*2));
        if(width!==canvas.width) {
            canvas.width=width;canvas.height=width*1.5;
            actor.width=width;actor.height=width*1.5;
            gl.viewport(0,0,width,width*1.5);
        }
        const left=cameraMode<0;
        const grill=market.lots[left?0:1].id==='squid';
        const camX=cameraMode ? -cameraMode*(grill ? .88:.72) : player*camera.follow;
        const yaw=cameraMode*(zoom ? (grill ? .664:.804) : (grill ? .707:.809));
        const eye=cameraMode ? 2.21 : camera.eye;
        const focal=zoom ? 3540 : cameraMode ? 1104 : camera.focal;
        const horizon=zoom ? 405 : cameraMode ? 662 : camera.horizon;
        const baseZ=cameraMode ? -2.67 : travel;
        if(white) gl.clearColor(.71,.78,.81,1);
        else gl.clearColor(0,0,0,0);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.uniform4f(lens,focal,horizon,eye,width/570);
        gl.uniform3f(view,camX,Math.cos(yaw),Math.sin(yaw));
        gl.uniform1i(grey,white);
        const mesh=setups[+white];
        gl.bindVertexArray(mesh.vao);
        const copies=visibleCopies(baseZ,span);
        function pass(offset,n) {
            for(const dz of copies) {
                if(cameraMode && (dz>15 || dz+span<-5))continue;
                gl.uniform1f(shift,dz);
                // Skip the detailed pair once it has passed the camera.
                const past=!cameraMode && dz+6<0 && !white && offset===0;
                gl.drawArrays(gl.TRIANGLES,offset,past ? mesh.detailStart : n);
            }
        }
        gl.uniform1i(glow,0);
        pass(0,mesh.solid);
        if(!white) {
            gl.enable(gl.BLEND);
            gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE,gl.ZERO,gl.ONE);
            gl.depthMask(false);
            gl.uniform1i(glow,1);
            pass(mesh.solid,mesh.count-mesh.solid);
            gl.disable(gl.BLEND);
            gl.depthMask(true);
        }
        ctx.setTransform(width/1024,0,0,width/1024,0,0);
        ctx.clearRect(0,0,1024,1536);
        if(road) return;
        if(!cameraMode && $('cat').checked) {
            // Same animated character as the playable Canvas version, on both sides of A/B.
            const [u,v]=NightStreet.project([player,0,3.47],camera,0,player);
            ctx.fillStyle='#1e112960';ctx.beginPath();ctx.ellipse(u,v,111,29,0,0,2*Math.PI);ctx.fill();
            ctx.drawImage(sprites(Math.floor(phase)%12),u-216,v-449,432,494);
        }
        const d=-travel;
        $('distance').value=d;
        $('meters').textContent=(d<0?'已過 ':'距兩店 ')+Math.abs(d).toFixed(2)+' m';
    }
    // R1 owns its playback clock and obstacle meshes. Reuse the exact street
    // pass and camera without inheriting the studio's controls or 30 m wrap.
    if(road){
        const scene=NightBlock.studio(NightStreet,market,materials.uv);
        NightCatalog.defaults().forEach((s,i)=>scene.replace(i,NightCatalog.resolve(s)));
        const pavement=NightGeometry(materials.uv,true);
        NightBlock.ground(pavement,NightStreet,span);
        const layouts=[scene.pack(),pavement.finish()];
        layouts[1].detailStart=layouts[1].solid;
        let current;
        const layer=uniform('layer');
        gl.uniform1i(finish,2);
        function street(z,x,bare){
            if(current!==bare){
                current=bare;
                upload(setups[0],layouts[+bare],[3,3,2,3]);
            }
            travel=z; player=x;
            gl.uniform1i(layer,StreetLayer.street);
            draw();
            gl.uniform1i(glow,0);
        }
        return NightRoadPreview.init({gl,street,ctx,canvas,sprites,uv:materials.uv,upload,layer,lens,view,shift});
    }
    function render(){ if(!frame)frame=requestAnimationFrame(tick); }
    function tick(now){
        frame=0;
        const dt=last?Math.min((now-last)/1000,.08):0;
        if(moving) {
            travel+=dt*speed;
            if(travel>2) travel-=span;
            phase=(phase+dt*(speed>3?24:15))%12;
        }
        player+=Math.sign(target-player)*Math.min(dt*5.2,Math.abs(target-player));
        draw();
        last=now;
        if(moving || target!==player) render();else last=0;
    }
    function mark(key,value){
        for(const b of document.querySelectorAll('[data-'+key+']'))
            b.setAttribute('aria-pressed',b.dataset[key]===String(value));
    }
    function run(flag){
        moving=flag;
        $('play').textContent=flag?'Ⅱ　暫停':speed===2?'▶　往前走':'▶　往前跑';
        render();
    }
    function mode(n){
        cameraMode=n;
        run(false);
        mark('view',n);
        $('motion').hidden=!!n;
        $('closeup').hidden=!n;
        setZoom(false);
        $('lines').disabled=!!n;
        $('cat').disabled=!!n;
        $('guides').hidden=!!n || !$('lines').checked;
        if(n) reference('');
        if(studio) NightStudio.focus(n);
    }
    function reference(name){
        mark('ref',name);
        $('ref').hidden=!name;
        $('opacity').disabled=!name;
        if(name){
            mode(0);
            $('ref').src='../docs/night-market/art/concepts/'+name+'.png';
        }
    }
    function move(n){
        target=n*lane;
        mark('lane',n);render();
    }
    function jump(d) {
        mode(0);
        travel=-d;
        phase=2;
    }
    function setZoom(flag){
        zoom=flag;
        $('zoom').textContent=flag?'看整間店':'放大看攤主';
        render();
    }
    function style(value) {
        white=value==='white';
        if(!white) {
            const next=value==='color';
            if(next!==illustrated) {
                illustrated=next;
                paint();
            }
            gl.uniform1i(finish,illustrated?2:value==='soft'?1:0);
        }
        mark('look',value);
        render();
    }
    function buttons(key,fn) {
        for(const b of document.querySelectorAll('[data-'+key+']')) b.onclick=()=>fn(b.dataset[key]);
    }
    buttons('view',v=>mode(+v));
    buttons('look',style);
    $('zoom').onclick=()=>setZoom(!zoom);
    buttons('speed',v=>{speed=+v;mark('speed',v);run(moving);});
    buttons('lane',v=>move(+v));
    buttons('ref',reference);
    buttons('dist',v=>jump(+v));
    if(studio){
        const scene=NightBlock.studio(NightStreet,market,materials.uv);
        NightStudio.init(scene,(data,stores)=>{
            gl.uniform2f(baskets,+stores[0].decor,+stores[1].decor);
            run(false);
            const light=lot=>lot.id==='squid'?[3.1,2.62]:[3.94,1.9];
            gl.uniform4f(lamps,...light(market.lots[0]),...light(market.lots[1]));
            upload(setups[0],data,[3,3,2,3]);
        },mode,setZoom);
    } else for(const [i,key] of ['squid','tofu'].entries()){
        buttons(key,v=>{
            run(false);
            if(market.lots[i].size===+v) return;
            market.change(i,key,+v);
            mark(key,v);
            build();
        });
        mark(key,1);
    }
    $('play').onclick=()=>{if(!moving)reference('');run(!moving);};
    $('home').onclick=()=>{reference('');jump(start);move(0);};
    $('return').onclick=()=>mode(0);
    $('lines').onchange=()=>$('guides').hidden=!$('lines').checked;
    $('cat').onchange=render;
    $('distance').oninput=e=>jump(+e.target.value);
    $('opacity').oninput=e=>$('ref').style.opacity=e.target.value/100;
    const shiftLane=d=>move(Math.max(-1,Math.min(1,target/lane+d)));
    let touch;
    $('scene').onpointerdown=e=>{touch=e.clientX;e.currentTarget.setPointerCapture(e.pointerId);};
    $('scene').onpointerup=e=>{if(!cameraMode && Math.abs(e.clientX-touch)>24)shiftLane(Math.sign(e.clientX-touch));};
    document.addEventListener('keydown',e=>{
        if(cameraMode || e.target.matches('input,summary') || e.ctrlKey || e.metaKey || e.altKey)return;
        if(e.key==='ArrowLeft'||e.key==='ArrowRight')shiftLane(e.key==='ArrowLeft'?-1:1);
        else if(e.code==='Space')$('play').click();else return;
        e.preventDefault();
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden)run(false);});
    new ResizeObserver(render).observe(canvas);
    mark('speed',speed);move(0);style('color');reference('');mode(0);
    // Share the two inspection views without depending on a host or saved state.
    function openDetail(){
        if(location.hash==='#squid' || location.hash==='#tofu'){
            mode(location.hash==='#squid'?-1:1);
            setZoom(true);
        } else mode(0);
    }
    window.addEventListener('hashchange',openDetail);
    if(studio) NightStudio.start(); else openDetail();
}

const playable=()=>!!document.getElementById('stage')?.hasAttribute('data-view-3d');

// Phones drop the GPU context under memory pressure, mostly while in the background. Pause the
// run where it is, then rebuild every GPU resource on the same canvas when it comes back.
function recoverContext(canvas,review){
    const fault=document.getElementById('fault');
    const say=text=>{fault.textContent=text;fault.hidden=!text;};
    canvas.addEventListener('webglcontextlost',lost=>{
        lost.preventDefault();   // otherwise the browser never restores it
        window.NightMarketView=null;
        document.getElementById('sky').style.display='';   // 平常由 3D 畫布代畫，中斷時換回來
        window.NightMarketDebug?.shell?.pause();
        say('3D 畫面暫時中斷，遊戲已暫停，正在恢復。');
        const late=setTimeout(()=>say('3D 畫面無法恢復，請重新整理。'),8000);
        canvas.addEventListener('webglcontextrestored',()=>{
            clearTimeout(late);
            try{startNightView(review);}
            catch(error){console.error(error);return say('3D 畫面無法恢復，請重新整理。');}
            say('');
            window.NightMarketDebug?.render();
        },{once:true});
    },{once:true});
}

// The context can also go while the art downloads, before there is a picture to rebuild. Returns
// a function that waits until it is usable and tells whether the early program was lost with it.
function watchContext(canvas){
    const fault=document.getElementById('fault'),keep=e=>{e.preventDefault();lost=true;};
    let lost=false;
    canvas.addEventListener('webglcontextlost',keep);
    return async gl=>{
        if(gl?.isContextLost()){
            fault.hidden=false;
            fault.textContent='3D 畫面暫時中斷，正在恢復。';
            const late=setTimeout(()=>{fault.textContent='3D 畫面無法恢復，請重新整理。';},8000);
            await new Promise(ok=>canvas.addEventListener('webglcontextrestored',ok,{once:true}));
            clearTimeout(late);
            fault.hidden=true;
        }
        canvas.removeEventListener('webglcontextlost',keep);
        return lost;
    };
}

// Only the playable page opts in. Keep the original synchronous boot on every other URL.
if(document.currentScript?.hasAttribute('data-art-review') && NightCourseOptions.cast){
    const asked=new URLSearchParams(location.search),quiet=()=>{};   // whoever waits for the files reports a failure
    if(asked.get('runner')!=='old')orangeDownload(asked.get('runner')||'auto').catch(quiet);
    if(asked.get('boss')!=='2d')bossDownload().catch(quiet);
    const canvas=document.getElementById('street'),lost=watchContext(canvas);
    const ready=streetProgram(canvas);   // compiles while the art downloads
    import('./art-review.js?v=load1').then(m=>m.loadArtReview()).then(async review=>{
        startNightView(review,await lost(ready.gl)?undefined:ready);
        window.NightMarketDebug?.render();
    }).catch(error=>NightLoading.failed(error));
}else startNightView();
