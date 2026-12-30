/** Small local WebGL renderer. Analytic arc geometry also supplies exact surface picking. */
(function (global) {
    'use strict';
    const G=global.TangleGeometry,{add,sub,mul,dot,cross,length,unit,rotate}=G;
    const ROWS=32,SIDES=48,SURFACE_VERTICES=ROWS*SIDES*6;
    function mesh(config) {
        const vertices=[],rings=[],rows=ROWS,sides=SIDES,r=config.radius,tube=config.tube;
        for(let i=0;i<=rows;i++){
            const t=i/rows*Math.PI/2,c=G.localPoint(t,r),radial=[Math.sin(t),-Math.cos(t),0];
            rings.push(Array.from({length:sides},(_,j)=>{
                const a=j/sides*Math.PI*2,n=add(mul(radial,Math.cos(a)),[0,0,Math.sin(a)]);
                return [...add(c,mul(n,tube)),...n];
            }));
        }
        for(let i=0;i<rows;i++)for(let j=0;j<sides;j++){
            const k=(j+1)%sides;
            vertices.push(...rings[i][j],...rings[i+1][j],...rings[i+1][k],...rings[i][j],...rings[i+1][k],...rings[i][k]);
        }
        for(const i of [0,rows])for(let j=0;j<sides;j++){
            const n=i===0?[-1,0,0]:[0,1,0],c=G.localPoint(i/rows*Math.PI/2,r);
            const pair=i===0?[j,(j+1)%sides]:[(j+1)%sides,j];
            vertices.push(...c,...n,...rings[i][pair[0]].slice(0,3),...n,...rings[i][pair[1]].slice(0,3),...n);
        }
        return new Float32Array(vertices);
    }
    // changed(): the next picture would differ (camera, size, colours, thickness).
    function create(canvas,config,changed=()=>{}){
        // Use identical single-sample coverage in the canvas and peel target.
        // MSAA sample positions otherwise differ and leak the front layer into
        // the rear layer. Modest supersampling below restores smooth silhouettes.
        const gl=canvas.getContext('webgl',{antialias:false,alpha:false});
        if(!gl)throw new Error('WebGL unavailable');
        let disposed=false;
        const vertex=`attribute vec3 position, normal;
            uniform mat3 body, camera; uniform vec3 origin, center; uniform vec2 scale;uniform float depthSpan;
            varying vec3 vNormal; varying vec3 vLocal;
            void main(){vec3 p=camera*(body*position+origin-center);vNormal=camera*body*normal;vLocal=position;
                gl_Position=vec4(p.xy*scale,-p.z/depthSpan,1.0);}`;
        const fragment=`precision highp float;varying vec3 vNormal;varying vec3 vLocal;uniform vec3 color,previousColor,nextColor;uniform float selected;
            uniform vec4 material;uniform vec3 mapping;uniform float smoothColor,debugView,pass,tube;
            uniform sampler2D frontDepth;uniform vec2 resolution;
            void main(){vec3 n=normalize(vNormal),light=normalize(vec3(-.4,.8,1.3));
                if(pass==1.){vec3 encodedDepth=fract(gl_FragCoord.z*vec3(1.,255.,65025.));encodedDepth-=encodedDepth.yzz*vec3(1./255.,1./255.,0.);gl_FragColor=vec4(encodedDepth,1.);return;}
                if(pass==2.){float nearest=dot(texture2D(frontDepth,gl_FragCoord.xy/resolution).rgb,vec3(1.,1./255.,1./65025.));if(gl_FragCoord.z<=nearest+.0000002)discard;}
                float diffuse=max(dot(n,light),0.),spec=pow(max(dot(n,normalize(light+vec3(0.,0.,1.))),0.),material.x);
                float edge=pow(1.-abs(n.z),3.);vec3 base=color;
                if(smoothColor>.5){float arc=clamp(atan(vLocal.x,mapping.z-vLocal.y)/1.57079633,0.,1.);
                    base=arc<.5?mix(previousColor,color,smoothstep(0.,1.,arc+.5)):mix(color,nextColor,smoothstep(0.,1.,arc-.5));}
                vec3 c=base*(.4+.6*diffuse)+vec3(material.y)*spec;
                if(material.z>0.){vec3 reflection=reflect(vec3(0.,0.,-1.),n);float band=exp(-12.*pow(reflection.y-.35,2.));
                    vec3 environment=mix(vec3(.07,.11,.17),vec3(.85,.91,1.),smoothstep(-.4,.6,reflection.y))+band*.7;
                    vec3 metal=base*(.3+.7*environment)+environment*(.25+.4*edge)+spec*.5;
                    c=mix(c,metal/(.65+metal)*1.05,material.z);}
                if(material.w>2.5&&material.w<3.5)c=base*(.38+.45*diffuse+.32*pow(max(0.,-dot(n,light)),2.))+base*edge*.3+spec*.65+edge*.12;
                if(material.w>3.5&&material.w<4.5)c=mix(c,c*(.85+.3*cos(12.*abs(n.z)+vec3(0.,2.,4.))),.65)+edge*.12;
                c+=selected*.13;
                if(debugView==1.)c=base;if(debugView==2.)c=n*.5+.5;if(debugView==3.)c=vec3(1.);
                float opacity=pass==3.?clamp(.79+tube*.18+edge*.1,.8,.97):1.;
                gl_FragColor=vec4(c,opacity);}`;
        function compile(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
            if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const error=gl.getShaderInfoLog(s);gl.deleteShader(s);throw new Error(error);}return s;}
        const program=gl.createProgram(),shaders=[compile(gl.VERTEX_SHADER,vertex),compile(gl.FRAGMENT_SHADER,fragment)];
        shaders.forEach(s=>gl.attachShader(program,s));gl.linkProgram(program);shaders.forEach(s=>gl.deleteShader(s));
        if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
        const loc={};for(const n of ['body','camera','origin','center','scale','depthSpan','color','previousColor','nextColor','selected','material','mapping','smoothColor','debugView','pass','tube','frontDepth','resolution'])loc[n]=gl.getUniformLocation(program,n);
        const position=gl.getAttribLocation(program,'position'),normal=gl.getAttribLocation(program,'normal');
        let vertices=mesh(config);
        const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
        // One reusable nearest-depth target. Peeling a second front surface avoids
        // segment-center sorting errors; the small transmission is deliberately
        // limited to two layers, with no refraction or transparent back walls.
        const depthTexture=gl.createTexture(),depthBuffer=gl.createRenderbuffer(),depthTarget=gl.createFramebuffer();
        let targetWidth=0,targetHeight=0;
        gl.bindTexture(gl.TEXTURE_2D,depthTexture);
        for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.NEAREST);
        for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
        let right=[1,0,0],up=[0,1,0],forward=[0,0,1],center=[0,0,0],span=8,zoom=1,rect,unitPixels=1;
        const palette=['#52bcb0','#52bcb0','#ea9e61','#ea9e61','#df7c72','#df7c72','#799cd5','#799cd5','#d9cfad'];
        const colors=palette.map(c=>c.slice(1).match(/../g).map(x=>parseInt(x,16)/255));
        let appearance=global.TangleAppearance?.get();
        function resize(){
            rect=canvas.getBoundingClientRect();const dpr=Math.min(Math.max(global.devicePixelRatio||1,1.25),1.75);
            const w=Math.max(1,Math.round(rect.width*dpr)),h=Math.max(1,Math.round(rect.height*dpr));
            if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
            if(targetWidth!==w||targetHeight!==h){
                targetWidth=w;targetHeight=h;gl.bindTexture(gl.TEXTURE_2D,depthTexture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
                gl.bindRenderbuffer(gl.RENDERBUFFER,depthBuffer);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);
                gl.bindFramebuffer(gl.FRAMEBUFFER,depthTarget);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,depthTexture,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depthBuffer);
                if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('Jelly render target unavailable');gl.bindFramebuffer(gl.FRAMEBUFFER,null);
            }
            unitPixels=Math.min(rect.width,rect.height)*zoom/span;
        }
        function fit(bodies,resetRotation=false,outlineView=false){
            center=mul(bodies.reduce((s,b)=>add(s,G.worldPoint(b,G.localPoint(Math.PI/4,config.radius))),[0,0,0]),1/bodies.length);
            if(resetRotation){right=[1,0,0];up=[0,1,0];forward=[0,0,1];orbit(-.35,.35);}
            if(resetRotation&&outlineView){
                // Face a generated Extended outline, whose plane need not match the
                // first segment's local plane. This changes only the camera.
                const q=bodies.map(b=>sub(G.worldPoint(b,G.localPoint(Math.PI/4,config.radius)),center));
                right=unit(q.reduce((a,b)=>length(a)>length(b)?a:b));
                const transverse=q.map(p=>sub(p,mul(right,dot(p,right))));
                up=unit(transverse.reduce((a,b)=>length(a)>length(b)?a:b));forward=unit(cross(right,up));
                orbit(-.12,.12);
            }
            resize();
            const points=bodies.flatMap(b=>[b.p,b.end,G.worldPoint(b,G.localPoint(Math.PI/4,config.radius))]);
            const extentX=Math.max(...points.map(p=>Math.abs(dot(sub(p,center),right))))+config.tube;
            const extentY=Math.max(...points.map(p=>Math.abs(dot(sub(p,center),up))))+config.tube;
            const fitPixels=Math.min(Math.max(100,rect.width-64)/(2*extentX),Math.max(100,rect.height-Math.min(112,rect.height*.2))/(2*extentY));
            span=Math.min(rect.width,rect.height)/fitPixels;zoom=1;
            resize();
        }
        function orbit(dx,dy){
            right=rotate(right,up,dx);forward=rotate(forward,up,dx);
            up=unit(rotate(up,right,dy));forward=unit(cross(right,up));right=unit(cross(up,forward));
        }
        function project(point){const d=sub(point,center);return {x:rect.width/2+dot(d,right)*unitPixels,y:rect.height/2-dot(d,up)*unitPixels,depth:dot(d,forward)};}
        function plane(x,y,depth){return add(center,add(add(mul(right,(x-rect.width/2)/unitPixels),mul(up,(rect.height/2-y)/unitPixels)),mul(forward,depth)));}
        function rayTriangle(origin,dir,a,b,c){
            const e1=sub(b,a),e2=sub(c,a),h=cross(dir,e2),det=dot(e1,h);if(Math.abs(det)<1e-10)return Infinity;
            const s=sub(origin,a),u=dot(s,h)/det;if(u<0||u>1)return Infinity;
            const q=cross(s,e1),v=dot(dir,q)/det;if(v<0||u+v>1)return Infinity;
            const t=dot(e2,q)/det;return t>=0?t:Infinity;
        }
        function pick(x,y,bodies){
            const origin=plane(x,y,500),direction=mul(forward,-1);let best=Infinity,hit=null;
            bodies.forEach((b,segment)=>{
                const o=G.toLocal(b,origin),d=[dot(direction,b.u),dot(direction,b.v),dot(direction,b.w)];
                // Bounding sphere rejects most bodies before triangle tests.
                const c=G.localPoint(Math.PI/4,config.radius),to=sub(c,o),t=Math.max(0,dot(to,d));
                if(length(sub(add(o,mul(d,t)),c))>config.radius+config.tube)return;
                for(let i=0;i<vertices.length;i+=18){
                    const t=rayTriangle(o,d,vertices.slice(i,i+3),vertices.slice(i+6,i+9),vertices.slice(i+12,i+15));
                    if(t<best){best=t;const local=add(o,mul(d,t));hit={segment,local,point:G.worldPoint(b,local)};}
                }
            });return hit;
        }
        function draw(bodies,grabs,options={}){
            if(disposed||gl.isContextLost())return;
            resize();gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.047,.071,.102,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
            gl.enable(gl.DEPTH_TEST);gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
            gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,3,gl.FLOAT,false,24,0);
            gl.enableVertexAttribArray(normal);gl.vertexAttribPointer(normal,3,gl.FLOAT,false,24,12);
            gl.uniformMatrix3fv(loc.camera,false,[right[0],up[0],forward[0],right[1],up[1],forward[1],right[2],up[2],forward[2]]);
            gl.uniform3fv(loc.center,center);gl.uniform2f(loc.scale,unitPixels*2/rect.width,unitPixels*2/rect.height);
            gl.uniform1f(loc.depthSpan,Math.max(...bodies.map(b=>Math.abs(dot(sub(b.p,center),forward))))+2*config.radius+config.tube+1);
            const selected=new Set([...grabs.values()].map(g=>g.segment));
            gl.uniform4fv(loc.material,options.colors?[50,.42,0,0]:appearance?.material||[50,.42,0,0]);
            gl.uniform1f(loc.smoothColor,!options.colors&&appearance?.mapping==='smooth'?1:0);
            gl.uniform1f(loc.debugView,{color:1,normal:2,silhouette:3}[options.debug]||0);gl.uniform1f(loc.tube,config.tube);
            gl.uniform2f(loc.resolution,canvas.width,canvas.height);gl.uniform1i(loc.frontDepth,0);
            function scene(pass){gl.uniform1f(loc.pass,pass);bodies.forEach((b,i)=>{gl.uniformMatrix3fv(loc.body,false,[...b.u,...b.v,...b.w]);gl.uniform3fv(loc.origin,b.p);
                gl.uniform3f(loc.mapping,i,bodies.length,config.radius);
                const anchor=appearance?global.TangleAppearance.anchors(appearance,i,bodies.length,config.topology==='closed'):null;
                gl.uniform3fv(loc.color,options.colors?.[i]||anchor?.[1]||colors[i%colors.length]);
                gl.uniform3fv(loc.previousColor,anchor?.[0]||colors[i%colors.length]);gl.uniform3fv(loc.nextColor,anchor?.[2]||colors[i%colors.length]);
                gl.uniform1f(loc.selected,selected.has(i)?1:0);gl.drawArrays(gl.TRIANGLES,0,SURFACE_VERTICES);
                // Internal joint caps are not exposed surfaces. Keeping them out
                // also prevents coincident opaque discs in transparent rendering.
                if(config.topology==='open'&&i===0)gl.drawArrays(gl.TRIANGLES,SURFACE_VERTICES,SIDES*3);
                if(config.topology==='open'&&i===bodies.length-1)gl.drawArrays(gl.TRIANGLES,SURFACE_VERTICES+SIDES*3,SIDES*3);
            });}
            gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.disable(gl.BLEND);gl.depthMask(true);gl.depthFunc(gl.LESS);
            const jelly=appearance?.name==='jelly'&&!options.debug&&!options.colors&&!options.opaque;
            if(jelly){
                gl.disable(gl.DITHER);gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,depthTarget);gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);scene(1);
                gl.enable(gl.DITHER);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,depthTexture);scene(2);
                // Clearing depth ensures only the nearest front surface is blended.
                // First prefill its depth, then blend once with an equality test.
                gl.clear(gl.DEPTH_BUFFER_BIT);gl.colorMask(false,false,false,false);scene(0);gl.colorMask(true,true,true,true);
                gl.depthFunc(gl.EQUAL);gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);scene(3);
                gl.disable(gl.BLEND);gl.depthMask(true);gl.depthFunc(gl.LESS);
            }else scene(0);
            gl.disable(gl.CULL_FACE);
        }
        resize();
        const act=fn=>(...args)=>{fn(...args);changed();};
        return {draw,fit:act(fit),resize:act(resize),orbit:act(orbit),project,plane,pick,setAppearance:act((name,variant=0)=>{appearance=global.TangleAppearance.get(name,variant);}),
            // Explicit orthographic frame for equal-scale diagnostic comparisons.
            // Normal gameplay continues to use fit/orbit/zoom unchanged.
            setCamera:act(frame=>{
                right=unit(frame.right);up=unit(frame.up);forward=unit(cross(right,up));
                center=frame.center.slice();span=frame.span;zoom=1;resize();
            }),setTube:act((tube,topology=config.topology)=>{
                if(disposed||gl.isContextLost())throw new Error('View unavailable');
                const next={...config,tube,topology},updated=mesh(next);
                gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,updated,gl.STATIC_DRAW);
                config=next;vertices=updated;
            }),zoom:act(factor=>{zoom=G.clamp(zoom*factor,.25,5);resize();}),
            get camera(){return {right:right.slice(),up:up.slice(),forward:forward.slice(),zoom,span};},
            dispose(){disposed=true;gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.deleteTexture(depthTexture);gl.deleteRenderbuffer(depthBuffer);gl.deleteFramebuffer(depthTarget);}};
    }
    global.TangleView={create,mesh,ROWS,SIDES,SURFACE_VERTICES};
})(window);
