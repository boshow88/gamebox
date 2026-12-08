/** Small local WebGL renderer. Analytic arc geometry also supplies exact surface picking. */
(function (global) {
    'use strict';
    const G=global.TangleGeometry,{add,sub,mul,dot,cross,length,unit,rotate}=G;
    function mesh(config) {
        const vertices=[],rings=[],rows=24,sides=14,r=config.radius,tube=config.tube;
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
            vertices.push(...c,...n,...rings[i][j].slice(0,3),...n,...rings[i][(j+1)%sides].slice(0,3),...n);
        }
        return new Float32Array(vertices);
    }
    function create(canvas,config) {
        const gl=canvas.getContext('webgl',{antialias:true,alpha:false});
        if(!gl)throw new Error('WebGL unavailable');
        let disposed=false;
        const vertex=`attribute vec3 position, normal;
            uniform mat3 body, camera; uniform vec3 origin, center; uniform vec2 scale;
            varying vec3 vNormal; varying vec3 vLocal;
            void main(){vec3 p=camera*(body*position+origin-center);vNormal=camera*body*normal;vLocal=position;
                gl_Position=vec4(p.xy*scale,-p.z/512.0,1.0);}`;
        const fragment=`precision mediump float;varying vec3 vNormal;varying vec3 vLocal;uniform vec3 color;uniform float selected;
            uniform vec4 material;uniform vec3 mapping;
            void main(){vec3 n=normalize(vNormal),light=normalize(vec3(-.4,.8,1.3));
                float diffuse=max(dot(n,light),0.),spec=pow(max(dot(n,normalize(light+vec3(0.,0.,1.))),0.),material.x);
                float edge=pow(1.-abs(n.z),3.);vec3 base=color;
                if(material.w>4.5){float arc=clamp(atan(vLocal.x,mapping.z-vLocal.y)/1.57079633,0.,1.);
                    float phase=(mapping.x+arc)/mapping.y; base=.59+.27*cos(6.2831853*(phase+vec3(0.,.333,.667))+color.r);}
                vec3 c=base*(.4+.6*diffuse)+vec3(material.y)*spec;
                if(material.z>0.){vec3 reflection=reflect(vec3(0.,0.,-1.),n);float band=pow(max(0.,1.-abs(reflection.y-.35)),16.);
                    vec3 environment=mix(vec3(.07,.11,.17),vec3(.85,.91,1.),smoothstep(-.4,.6,reflection.y))+band*.7;
                    vec3 metal=base*(.3+.7*environment)+environment*(.25+.4*edge)+spec*.5;
                    c=mix(c,metal/(.65+metal)*1.05,material.z);}
                if(material.w>2.5&&material.w<3.5)c=base*(.38+.45*diffuse+.32*pow(max(0.,-dot(n,light)),2.))+base*edge*.3+spec*.65+edge*.12;
                if(material.w>3.5&&material.w<4.5)c=mix(c,c*(.85+.3*cos(12.*abs(n.z)+vec3(0.,2.,4.))),.65)+edge*.12;
                c+=selected*.13;
                gl_FragColor=vec4(c,1.);}`;
        function compile(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
            if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const error=gl.getShaderInfoLog(s);gl.deleteShader(s);throw new Error(error);}return s;}
        const program=gl.createProgram(),shaders=[compile(gl.VERTEX_SHADER,vertex),compile(gl.FRAGMENT_SHADER,fragment)];
        shaders.forEach(s=>gl.attachShader(program,s));gl.linkProgram(program);shaders.forEach(s=>gl.deleteShader(s));
        if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
        const loc={};for(const n of ['body','camera','origin','center','scale','color','selected','material','mapping'])loc[n]=gl.getUniformLocation(program,n);
        const position=gl.getAttribLocation(program,'position'),normal=gl.getAttribLocation(program,'normal');
        let vertices=mesh(config);
        const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
        let right=[1,0,0],up=[0,1,0],forward=[0,0,1],center=[0,0,0],span=8,zoom=1,rect,unitPixels=1;
        const palette=['#52bcb0','#52bcb0','#ea9e61','#ea9e61','#df7c72','#df7c72','#799cd5','#799cd5','#d9cfad'];
        const colors=palette.map(c=>c.slice(1).match(/../g).map(x=>parseInt(x,16)/255));
        let appearance=global.TangleAppearance?.get();
        function resize(){
            rect=canvas.getBoundingClientRect();const dpr=Math.min(global.devicePixelRatio||1,1.75);
            const w=Math.max(1,Math.round(rect.width*dpr)),h=Math.max(1,Math.round(rect.height*dpr));
            if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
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
            const selected=new Set([...grabs.values()].map(g=>g.segment));
            gl.uniform4fv(loc.material,options.colors?[50,.42,0,0]:appearance?.material||[50,.42,0,0]);
            bodies.forEach((b,i)=>{gl.uniformMatrix3fv(loc.body,false,[...b.u,...b.v,...b.w]);gl.uniform3fv(loc.origin,b.p);
                gl.uniform3f(loc.mapping,i,bodies.length,config.radius);
                gl.uniform3fv(loc.color,options.colors?.[i]||(appearance?global.TangleAppearance.color(appearance,i,bodies.length):colors[i%colors.length]));gl.uniform1f(loc.selected,selected.has(i)?1:0);gl.drawArrays(gl.TRIANGLES,0,vertices.length/6);});
        }
        resize();
        return {draw,fit,resize,orbit,project,plane,pick,setAppearance(name,variant=0){appearance=global.TangleAppearance.get(name,variant);},
            // Explicit orthographic frame for equal-scale diagnostic comparisons.
            // Normal gameplay continues to use fit/orbit/zoom unchanged.
            setCamera(frame){
                right=unit(frame.right);up=unit(frame.up);forward=unit(cross(right,up));
                center=frame.center.slice();span=frame.span;zoom=1;resize();
            },setTube(tube){
                if(disposed||gl.isContextLost())throw new Error('View unavailable');
                const next={...config,tube},updated=mesh(next);
                gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,updated,gl.STATIC_DRAW);
                config=next;vertices=updated;
            },zoom:factor=>{zoom=G.clamp(zoom*factor,.25,5);resize();},
            get camera(){return {right:right.slice(),up:up.slice(),forward:forward.slice(),zoom,span};},
            dispose(){disposed=true;gl.deleteBuffer(buffer);gl.deleteProgram(program);}};
    }
    global.TangleView={create,mesh};
})(window);
