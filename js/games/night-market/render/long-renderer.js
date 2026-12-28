// G1 reuses night-view's projection, depth buffer, material atlas and lighting.
// Upload a finite kit once. No buffer allocation or model construction on a seek.
const LongRenderer=({gl,canvas,uv,upload,view,lens,halfH,shift,lamps,baskets,glow,layer,district,calm,kind,review},useActor=true)=>{
    const {span,shops,quiet}=LongStreet;
    const {lane,camera}=NightStreet;
    const {catZ}=NightRoad;
    const actor=useActor?document.getElementById('actor'):null,ctx=actor?.getContext('2d'),art=useActor?window.createMarketArt():null;
    const stats={meshes:0,bytes:0,triangles:0,calls:0};
    function store(data,plain=false){
        const mesh={vao:gl.createVertexArray(),buffer:gl.createBuffer()},layout=[3,3,2,3];
        stats.meshes++;
        if(upload.indexed && !plain)stats.bytes+=upload.indexed(mesh,data,layout);
        else{
            upload(mesh,data,layout);
            stats.bytes+=data.vertices.byteLength;
        }
        return mesh;
    }
    function build(fn,far=false,lot=false){
        const g=NightGeometry(uv,true,far);
        fn(g);
        const data=g.finish(),mesh=store(data);
        if(!lot)return mesh;
        // The side of the lot facing the road, as [nearest |x|, farthest z] per slice of depth.
        const slices=Array.from({length:24},()=>[Infinity,-Infinity]);
        for(let i=0;i<data.vertices.length;i+=11){
            const z=data.vertices[i+2],s=slices[Math.max(0,Math.min(23,Math.floor(z/span*24)))];
            s[0]=Math.min(s[0],Math.abs(data.vertices[i]));
            s[1]=Math.max(s[1],z);
        }
        mesh.slices=slices.filter(s=>s[0]<Infinity);
        return mesh;
    }
    const bases=Array.from({length:8},(_,i)=>build(g=>LongModels.block(g,i)));
    const distantBases=Array.from({length:6},(_,i)=>build(g=>LongModels.block(g,i,true),true));
    const arch=build(g=>NightBlock.arch(g,3));
    const strand=build(g=>NightBlock.lights(g,2.4));
    const garlands=[0,1].map(i=>build(g=>LongModels.garland(g,i)));
    const lots={};
    const stands=review?.lots??{};
    for(const id of new Set([...shops,...quiet,...Object.keys(stands)])){
        const stall=stands[id]??((g,side,far)=>LongModels.lot(g,side,id,far,{plain:review?.festive}));
        const draw=calm?(g,side,far)=>{stall(g,side,far);LongModels.hang(g,side,id,far);}:stall;
        lots[id]=[-1,1].map(side=>{
            const near=build(g=>draw(g,side,false),false,true);
            const far=quiet.includes(id) && id!=='garden'?near:build(g=>draw(g,side,true),true,true);
            return {near,far};
        });
    }
    // Visitors are meshes of their own, so the stalls with and without one share their geometry.
    const guests={};
    for(const id of review?.guests??[])guests[id]=[-1,1].map(side=>({
        near:build(g=>review.drawGuest(g,side,id,false),false,true),
        far:build(g=>review.drawGuest(g,side,id,true),true,true)
    }));
    // color=calm: what a mesh is, for the shader. The far blocks light the same side as the near ones.
    if(calm){
        for(const list of [bases,distantBases])list.forEach((m,i)=>{m.kind=i%2?StreetKind.houses_b:StreetKind.houses_a;});
        for(const m of [arch,strand,...garlands])m.kind=StreetKind.overhead;
    }
    // Blender 攤主的遠景網格仍保有臉部輪廓，只提早切換有這些攤主的店面。
    // 用實際頂點（含燈暈）逐段求近端邊界，整攤在畫面外才略過。轉彎鏡頭從 20 公尺外才偏移，
    // 所以只判斷 z<7 的攤位。
    function outside(mesh,z,camera,focal){
        for(const [x,end] of mesh.slices)if((x-camera)*focal<=512*(z+end)+1)return false;
        return true;
    }
    function paintLot(lot,side,z,lod,camX,focal,eco,balanced){
        if(lot.vendor && z>=(eco?10:balanced?12:15))lod='far';
        const mesh=lot[lod];
        if(z<7 && outside(mesh,z,side?camX:-camX,focal))return;
        paint(mesh,z);
    }
    for(const id of ['squid','corn','tea','tofu'])for(const lot of lots[id])lot.vendor=true;
    // Where a stall's light comes from. The pinball stall only has one with color=calm.
    const lamp=id=>LongModels.lamp[id]||(calm && id==='pinball'?[3.1,2.4]:[5,3]);
    const props={};
    for(const [id,mesh] of Object.entries(RoadModels.build(uv,NightGeometry,NightScooter,review?.roads)))props[id]=store(mesh);
    const themes=[[1,.97,.99],[.94,.99,1.06],[1.04,.985,.92]];
    const glowList=[];
    // The last frame's camera, so I1 (game-view.js) can add props after draw().
    const last={camX:0,eye:camera.eye,width:canvas.width,focal:camera.focal,horizon:camera.horizon};
    function paint(m,z,halo=false){
        const start=halo?m.solid:0,count=halo?m.count-m.solid:m.solid;
        gl.uniform1f(shift,z);
        if(calm)gl.uniform1i(kind,m.kind||StreetKind.stall);
        gl.bindVertexArray(m.vao);
        if(m.index)gl.drawElements(gl.TRIANGLES,count,m.index,start*m.indexBytes);
        else gl.drawArrays(gl.TRIANGLES,start,count);
        stats.triangles+=count/3;stats.calls++;
        if(!halo && m.count>m.solid && z<39)glowList.push(m,z);
    }
    // track: 'auto', or a lane position (-1..1, fractions while changing lanes).
    // lift raises the camera above its usual eye height (game jumps and roofs).
    // focal: a longer lens for I1 camera trials (the caller moves the camera back to match).
    // ratio: height / width of the frame (1.5 = the original 2:3). dh shifts the horizon down
    // in the 1024-wide virtual frame, so extra height can go above, below or both (?fit=).
    function draw(rows,distance,{track='auto',showRoute=true,showCat=true,look='auto',eco=false,balanced=false,lift=0,focal=camera.focal,clearSky=null,cssWidth=canvas.clientWidth,ratio=1.5,dh=0}={}){
        // Preview pages and ?sprites=2d keep their separate actor canvas.
        const pixels=Math.max(2,Math.round(cssWidth*devicePixelRatio/2)*2);
        const width=Math.min(eco?420:balanced?540:720,pixels);
        const overlay=balanced?Math.min(720,pixels):width;
        const tall=Math.round(width*ratio), overlayTall=Math.round(overlay*ratio);
        if(width!==canvas.width || tall!==canvas.height){
            canvas.width=width;
            canvas.height=tall;
            gl.viewport(0,0,width,tall);
        }
        if(actor && (actor.width!==overlay || actor.height!==overlayTall)){
            actor.width=overlay;
            actor.height=overlayTall;
        }
        if(halfH && last.ratio!==ratio)gl.uniform1f(halfH,512*ratio);
        const zCat=distance+catZ;
        const player=lane*(track==='auto'?LongStreet.follow(rows,zCat):Number(track));
        const camX=player*camera.follow;
        stats.triangles=stats.calls=glowList.length=0;
        gl.clearColor(0,0,0,0);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        last.camX=camX;last.eye=camera.eye+lift;last.width=width;
        last.focal=focal;last.ratio=ratio;last.horizon=camera.horizon+dh;
        gl.uniform4f(lens,focal,last.horizon,last.eye,width/570);
        gl.uniform3f(view,camX,1,0);
        gl.uniform1i(layer,StreetLayer.street);
        gl.uniform1i(glow,0);
        for(const r of rows){
            // Subtract in JS double precision before passing metres to WebGL.
            const z=r.z-distance;
            if(z+span<=0 || z>=66)continue;
            const busy=look==='auto'?r.busy:look==='busy';
            let [a,b]=r.ids;
            if(review){a=review.shop(a,r.i);b=review.shop(b,r.i);}
            const l=lamp(a), h=lamp(b);
            gl.uniform4f(lamps,...l,...h);
            gl.uniform3fv(district,themes[r.theme]);
            gl.uniform2f(baskets,+(a==='tofu'),+(b==='tofu'));
            const lod=z>=(eco?14:balanced?16:24)?'far':'near';
            paint(lod==='far'?distantBases[r.facade%6]:bases[r.facade],z);
            if(z+span>2.45 && z<47){
                paintLot(lots[a][0],0,z,lod,camX,focal,eco,balanced);
                paintLot(lots[b][1],1,z,lod,camX,focal,eco,balanced);
                if(review?.guest(a,r))paintLot(guests[a][0],0,z,lod,camX,focal,eco,balanced);
                if(review?.guest(b,r))paintLot(guests[b][1],1,z,lod,camX,focal,eco,balanced);
            }
            if(r.arch)paint(arch,z);
            else if(!clearSky || !clearSky(z)){
                if(!r.approach && (r.lights || (busy && r.i%2===0)))paint(strand,z);
                if(!r.approach && busy && r.i%2===1)paint(garlands[r.accent],z);
            }
        }
        // Additive glows are depth-tested against all blocks, not just their own.
        if(!eco){
            gl.enable(gl.BLEND);
            gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE,gl.ZERO,gl.ONE);
            gl.depthMask(false);
            gl.uniform1i(glow,1);
            for(let i=0;i<glowList.length;i+=2)paint(glowList[i],glowList[i+1],true);
            gl.disable(gl.BLEND);
            gl.depthMask(true);
            gl.uniform1i(glow,0);
        }
        if(!actor)return stats;
        ctx.setTransform(overlay/1024,0,0,overlay/1024,0,0);
        ctx.clearRect(0,0,1024,1024*ratio);
        if(showRoute){
            gl.uniform1i(layer,StreetLayer.prop);
            for(const {event:e} of rows){
                if(!e)continue;
                const z=e.z-distance;
                if(z< -3||z>=64)continue;
                gl.uniform3f(view,camX-e.lane*lane,1,0);
                paint(props[e.kind],z);
                if(e.kind==='queue'||e.kind==='cart')paint(props.tape,z);
            }
            for(let i=rows.length-1;i>=0;i--){
                const e=rows[i].event;
                if(!e)continue;
                for(const delta of [0,-2.4,-4.8]){
                    const z=e.z+delta-distance;
                    if(z<=catZ||z>39)continue;
                    const [u,v]=NightStreet.project([e.safe*lane,.79,z],camera,0,player);
                    const size=.64*camera.focal/z;
                    ctx.globalAlpha=Math.min(1,(z-catZ)*1.8,(39-z)/12);
                    ctx.drawImage(art.food(e.food,false),u-size/2,v-size/2,size,size);
                }
            }
            ctx.globalAlpha=1;
        }
        if(showCat){
            const [u,v]=NightStreet.project([player,0,catZ],camera,0,player);
            ctx.fillStyle='#1e112960';ctx.beginPath();ctx.ellipse(u,v,111,29,0,0,2*Math.PI);ctx.fill();
            ctx.drawImage(art.cat(Math.floor(distance*1.5+2)%12),u-216,v-449,432,494);
        }
        return stats;
    }
    // A road prop at x metres across and z metres ahead of the camera, raised by base.
    // Which layer each prop is drawn on. The rest are plain props. Their meaning: StreetLayer, night-view.js.
    const {scooter,rider,sign,tape,queue,stand,truck,ramp}=StreetLayer;
    const layers={scooter,oncoming:rider,sign,tape,queue,cart:stand,truck,truckFront:truck,ramp};
    function prop(id,x,z,base=0){
        gl.uniform1i(layer,layers[id]||StreetLayer.prop);
        gl.uniform4f(lens,last.focal,last.horizon,last.eye-base,last.width/570);
        gl.uniform3f(view,last.camX-x,1,0);
        paint(props[id],z);
    }
    // Register an extra prop mesh, built once like the rest of the kit, optionally on its own layer.
    function mesh(id,fn,layer){props[id]=build(fn);if(layer)layers[id]=layer;}
    // Animate only the actor that is on screen. Reuse its vertex buffer and pose.
    const motions=new Map();
    function walking(id,make,walk,init){
        const g=NightGeometry(uv,true),parts=make(g),data=g.finish();
        const item={rest:data.vertices,pose:data.vertices.slice(),parts,walk,step:null};
        if(init)init(item,parts);
        // Location 0 gets a compact dynamic stream. Colours, UVs and edge data stay static.
        const mesh=props[id]=store(data,true);
        item.xyz=new Float32Array(data.vertices.length/11*3);
        item.buffer=gl.createBuffer();
        stats.bytes+=item.xyz.byteLength;
        gl.bindVertexArray(mesh.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER,item.buffer);
        gl.bufferData(gl.ARRAY_BUFFER,item.xyz.byteLength,gl.DYNAMIC_DRAW);
        gl.vertexAttribPointer(0,3,gl.FLOAT,false,12,0);
        layers[id]=StreetLayer.queue;
        motions.set(id,item);
    }
    function animate(id,distance,depth){
        const item=motions.get(id);
        if(!item)return;
        // Coarser footsteps in the distance. Phase is pinned to world movement, not wall time.
        const far=depth>25,step=Math.round(distance*(far?6:16));
        if(item.step===step && item.far===far)return;
        item.far=far;
        item.step=step;
        item.walk(item,item.parts,distance);
        const {pose,xyz,parts}=item;
        // A pushcart moves only its wheels and feet. Keep the preceding cargo untouched.
        const start=item.loaded?parts[0].start:0;
        const offset=start/11*3;
        for(let i=start,j=offset;i<pose.length;i+=11){
            xyz[j++]=pose[i];xyz[j++]=pose[i+1];xyz[j++]=pose[i+2];
        }
        gl.bindBuffer(gl.ARRAY_BUFFER,item.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER,offset*4,xyz,offset,xyz.length-offset);
        item.loaded=true;
    }
    return {draw,stats,prop,mesh,walking,animate,last};
};
