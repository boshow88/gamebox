'use strict';
// The running game drawn in the 3D street: NightGame3D.init() is called by night-view.js once the street
// is on the GPU, and sets window.NightMarketView. It reads window.NightMarketDebug (see the end of
// game.js) and never changes it. What it looks like is decided in street/night-look.js.
// Game coordinates: x across in lanes, z along the road from the runner. Here: metres ahead of the
// camera, which sits `back` metres behind the runner (camera.js; the ?cam= trial lenses sit further).

// How much warm light each vertex of a rider takes, 0 to .4: only where the body turns away from the
// camera on its outside, so the insides of the arms and knees stay dark. Worked out once per model.
function outerLight(verts,faces){
    const normals=new Map(), key=v=>v[0]+','+v[1]+','+v[2];
    for(const face of faces){
        const [p,q,r]=face.map(i=>verts[i]);
        const u=q.map((v,k)=>v-p[k]), w=r.map((v,k)=>v-p[k]);
        const out=[u[2]*w[1]-u[1]*w[2],u[0]*w[2]-u[2]*w[0],u[1]*w[0]-u[0]*w[1]];
        for(const v of [p,q,r]){
            const sum=normals.get(key(v))||[0,0,0];
            normals.set(key(v),sum.map((n,k)=>n+out[k]));
        }
    }
    const step=(from,to,v)=>{const t=Math.max(0,Math.min(1,(v-from)/(to-from)));return t*t*(3-2*t);};
    return verts.map(v=>{
        const n=normals.get(key(v))||[0,0,1], size=Math.hypot(...n)||1;
        const side=n[0]/size*Math.sign(v[0])*Math.min(1,Math.abs(v[0])/.16), top=v[1]>1.15?n[1]/size:0;
        // A wide, soft falloff: a thin bright one breaks into dots a few metres away.
        return .4*step(.15,.85,1-Math.abs(n[2])/size)*step(.1,.55,Math.max(side,top));
    });
}

// Decode the same Blender mesh once for the studio and the playable scooter.
// `light` is the colour of the light on the outside of the fur (outerLight), or nothing.
function appendTrafficModel(g,asset,narrow,mounted=asset===I59Bear,light=null){
    const place=NightScooter.placeAt(0,0,-1);
    const anchor=name=>NightScooter.anchor(name,place);
    if(mounted)for(const [key,p] of Object.entries(asset.anchors)){
        if(p.some((v,i)=>v!==NightScooter.model.anchors[key][i]))throw Error('請重新核對 B1 '+key);
    }
    const pivot=anchor('Rider');
    for(const [colors,data,triangles] of Object.values(asset.parts)){
        const {points,faces}=NightGeometry.readMesh({points:data,triangles});
        const verts=points.map(({xyz:[x,y,z],light:level,slot})=>{
            // The two truck sides slide inward 6 cm each. Keep small central details intact.
            const slide=colors[slot][2], inset=narrow ? .06*(slide===2?Math.sign(x):slide) : 0;
            return mounted?[pivot[0]-x,pivot[1]+y,pivot[2]-z,level]:[x-inset,y,z,level];
        });
        if(light)outerLight(verts,faces).forEach((amount,i)=>{
            const [name,color]=colors[points[i].slot];
            if(name!=='Fur' && name!=='Velvet')return;
            const mix=k=>Math.round(parseInt(color.slice(k,k+2),16)*(1-amount)+parseInt(light.slice(k,k+2),16)*amount);
            verts[i].tint=[0,2,4].map(k=>mix(k).toString(16).padStart(2,'0')).join('');
        });
        for(const [a,b,c] of faces)g.face(verts[a],verts[b],verts[c],null,colors[points[a].slot][1],null,0);
    }
}

const NightGame3D=(()=>{
    const params=new URLSearchParams(globalThis.NightPlayer?.search??location.search);
    // Kept outside init: a view rebuilt after a lost GPU context goes on with the same street
    // and camera, and first removes what the previous one added to the page.
    let plan=null, rows=null, visible=-1, lastRunner=Infinity, lastDist=0;
    const arches=new Set();
    let cameraChoice=I1Camera.settings(params);
    const cleanup=[];
    function truckKit(renderer){
        const roofH=1.25, rampLen=6;
        renderer.mesh('truck',g=>{
            // Two metres of food-truck body. A truck repeats it along its length.
            g.box(-.56,.17,0,1.12,.12,2,'3b2a44',null,0);
            g.box(-.575,.29,0,1.15,.92,2,'c9472f',null,0);
            g.box(-.575,.29,0,1.15,.05,2,'7d2a2c',null,0);
            for(const s of [-1,1])g.box(s*.578-.004,.55,.4,.008,.48,1.2,'ffd08a',null,0);
            g.box(-.575,1.21,0,1.15,.04,2,'328890',null,0);
            g.box(-.575,1.212,.2,1.15,.04,.28,'60cbbb',null,0);
            for(const x of [-.575,.53])g.box(x,1.215,0,.045,.04,2,'a0fff5',null,0);
            for(const s of [-1,1])g.drum(s*.5,0,.7,.17,.17,'231b2e',8);
        });
        renderer.mesh('truckFront',g=>{
            g.box(-.575,.17,0,1.15,1.08,.06,'a8392a');
            g.box(-.47,.74,-.004,.94,.36,.02,'3a5a78');
            for(const s of [-1,1])g.ball(s*.36,.45,-.01,.08,.08,.03,'ffe38a',8);
        });
        renderer.mesh('ramp',g=>{
            const w=.49, steps=6;
            g.face([-w,0,-rampLen],[w,0,-rampLen],[w,roofH,0],[-w,roofH,0],'f69c40',null,.5);
            for(let j=1;j<steps;j++){
                const z=-rampLen+rampLen*j/steps, y=roofH*j/steps+.004;
                g.face([-w,y,z],[w,y,z],[w,y+.025,z+.12],[-w,y+.025,z+.12],'ffeb82',null,0);
            }
            for(const s of [-1,1])g.face([s*w,0,-rampLen],[s*w,roofH,0],[s*w,0,0],null,'b8652e',null,0);
        });
    }
    function init(resources){
        for(const undo of cleanup.splice(0))undo();
        const {review}=resources;
        const useActor=params.get('sprites')==='2d' || typeof NightBillboards==='undefined';
        const renderer=LongRenderer(resources,useActor);
        review?.register(renderer);
        const {span}=LongStreet, {lane,camera}=NightStreet, {catZ}=NightRoad;
        const art=window.createMarketArt();
        const actor=document.getElementById('actor'), ctx=useActor?actor.getContext('2d'):null;
        if(!useActor)actor.style.display='none';
        const foodArt=review?.snacks??art;
        let batch,aura,orange,owner,follow,drawModel,drawOwner,waiting=false;
        const runMode=params.get('runner')||'auto';
        // The game is played with the 3D cat and owner or not at all: no run starts before both are here
        // (view.ready). The flat ones are only for ?runner=old and ?boss=2d.
        const cast=[];
        if(!useActor && runMode!=='old' && typeof loadOrangeRunner==='function'){
            waiting=true;   // until then the title pose stays empty
            cast.push(loadOrangeRunner(resources.gl,runMode).then(draw=>{
                orange=draw;
                waiting=false;
                resources.canvas.dataset.runner=runMode;
                window.NightMarketDebug?.render();
            }));
        }
        // ?boss=2d keeps the drawn stall owner.
        if(!useActor && params.get('boss')!=='2d' && typeof loadBossRunner==='function')
            cast.push(loadBossRunner(resources.gl).then(draw=>{owner=draw;follow=stallOwner();resources.canvas.dataset.boss='3d';}));
        const layers=document.getElementById('view3d');
        const clock=document.getElementById('run-clock');
        let shownTenths=0;
        const eco=params.get('eco')==='true';
        const balanced=!eco && params.get('quality')==='balanced';
        const log=window.NightFrameLog,study=window.NightStudy;
        // A clientWidth read after a HUD write can force synchronous layout.
        // Keep DPR live in draw().
        let cssWidth,cssHeight;
        // Expanded view on a screen taller than 2:3: fill it. The lanes keep their width; the
        // extra height goes above the old frame by default (up: more sky and upper storeys).
        // ?fit=mid|down put it half each / below the cat, ?fit=off keeps the 2:3 frame.
        const {fit,vanish}=NightLook;
        if(fit)document.documentElement.classList.add('nm-fit','nm-fit-'+fit);
        const fitFrame={ratio:1.5,dh:0};
        // vanish: with a higher vanishing point the camera goes up by as much as keeps the cat where it
        // was, so the road ahead takes the room of the empty sky.
        const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
        let up=0;
        function framing(){
            if(!fit)return fitFrame;
            const w=cssWidth??resources.canvas.clientWidth, h=cssHeight??resources.canvas.clientHeight;
            const ratio=w>0?Math.max(1.5,Math.min(2.4,h/w)):1.5;
            if(Math.abs(ratio-fitFrame.ratio)<.002)return fitFrame;
            const extra=1024*ratio-1536;
            fitFrame.ratio=ratio;
            fitFrame.dh=fit==='up'?extra:fit==='mid'?extra/2:0;
            return fitFrame;
        }
        const measure=()=>{cssWidth=resources.canvas.clientWidth;cssHeight=resources.canvas.clientHeight;};
        // A size change (rotation, full screen, toolbars sliding in or out) would leave the last frame
        // stretched to the new box, so repaint before this one is shown. While the picture plays as a
        // video (iPhone), ui/video-out.js decides: keep() holds the old size, swap() repaints behind it.
        const resized=()=>{
            const video=window.NightVideoOut;
            if(video?.keep(cssWidth,cssHeight))return;
            const width=cssWidth, height=cssHeight;
            measure();
            if(width===cssWidth && height===cssHeight)return;
            if(!video?.swap() && window.NightMarketDebug?.shell)window.NightMarketDebug.render();
        };
        const cached=params.get('layout')==='cache' && typeof ResizeObserver!=='undefined';
        if(cached){
            measure();
            const observer=new ResizeObserver(resized);
            observer.observe(layers?.contains(resources.canvas)?layers.parentElement:resources.canvas);
            window.addEventListener('resize',resized);
            cleanup.push(()=>{observer.disconnect();window.removeEventListener('resize',resized);});
        }
        // The runner is drawn at 70 %, about a lane wide (1.17 m instead of 1.67 m); ?cat=big
        // restores the 2D size. Use ?collision=legacy for the original hitbox.
        const catScale=params.get('cat')==='big'?1:.7;
        const far=64;
        let lens, F, B, reach, projection;
        function setCamera(options){
            cameraChoice=options;
            lens=I1Camera.build(options,camera,catZ);
            projection=I1Camera.projection(lens,camera,0,0);
            F=lens.focal;
            B=lens.back;
            reach=far-catZ+B;
            resources.gl.uniform3f(resources.bend,lens.start,lens.drop,lens.side);
            resources.gl.uniform1i(resources.readable,lens.read?1:0);
        }
        setCamera(cameraChoice);
        const market=window.NightMarketCourse?.options.market;
        const uniform=window.NightMarketCourse?.options.rare;
        const lab=window.NightMarketCourse?.lab;
        const truckId=style=>lab.truckStyles.length===1 || style==='cobalt'?'supply':'supply-'+style;
        if(['E2','E3','live'].includes(lab?.mode)){
            for(const style of lab.truckStyles)renderer.mesh(truckId(style),g=>truckModel(g,style),StreetLayer.stand);
        }
        // canopy=stalls (drawing only): umbrella stalls and food trucks to run on, see stall-roofs.js.
        const canopies=market && NightLook.stallRoofs?NightStallRoofs:market;
        const ramps=review?.ramps,{calm,festive}=NightLook;
        canopies?.kit(renderer,calm && ramps?{...ramps,truck:g=>ramps.truck(g,true)}:ramps,calm,festive);
        const roofH=1.25;

        // I5.9 L, ?warn=beam (drawing only): a moving scooter carries a warm-white lamp and an
        // amber beam on its own lane, so the threat and its lane read before the body does.
        // Parked scooters stay dark. Built once. The light is one extra blended draw per moving
        // scooter in view (two while it is far), depth-tested against the street: no per-frame
        // lights, post-processing, particles or screen-wide overlays. Without the switch the
        // picture is unchanged.
        const warn=NightLook.beam;
        const headLight=NightScooter.anchor('HeadLight',NightScooter.placeAt(0,0,-1));
        const shade=(a,b,f)=>[0,2,4].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-f)+parseInt(b.slice(i,i+2),16)*f)
            .toString(16).padStart(2,'0')).join('');
        // Light in mesh metres: the scooter faces the runner and its nose sits near z=0, so
        // the beam runs toward -z along the lane. Vertex colour is the light laid over the road,
        // kept low in blue: on the violet tarmac more blue turns amber into lavender.
        function beam(g,length){
            const [x,y,z]=headLight;
            // A whole row every half metre keeps the strip on the bent road; 3 cm above the
            // tarmac clears the 2 cm sag of a 6 m road quad under the crest bend.
            const lift=.03, step=.5, rows=Math.ceil(length/step);
            const across=[-1,-.48,0,.48,1], fall=[0,.68,1,.68,0];
            let prev=null;
            for(let i=0;i<=rows;i++){
                const s=Math.min(length,i*step), f=s/length;
                const half=.17+.25*Math.sqrt(f);   // 0.34 m wide at the tyre, 0.84 m at the end
                const strength=Math.min(1,(s+.3)/1.1)*(1-f)**1.25*.8;
                const tint=shade('ffa412','ff7000',Math.min(1,f*1.5));
                const row=across.map((a,j)=>Object.assign([x+a*half,lift,z-.2-s,strength*fall[j]],{tint}));
                if(prev)for(let j=0;j<4;j++)g.face(prev[j],prev[j+1],row[j+1],row[j],tint,null,0);
                prev=row;
            }
            disc(g,.26,1,'fff4dc','ffc874');
        }
        // A soft disc of light facing the runner, in front of the lens.
        function disc(g,r,strength,core,rim){
            const [x,y,z]=headLight;
            const edge=t=>Object.assign([x+r*Math.cos(t),y+r*.8*Math.sin(t),z-.2,0],{tint:rim});
            for(let i=0;i<16;i++)
                g.face(Object.assign([x,y,z-.21,strength],{tint:core}),edge(i*Math.PI/8),edge((i+1)*Math.PI/8),null,core,null,0);
        }
        // Far away only (the shader fades it in from 14 to 30 m): a wider, fainter halo so the
        // first sighting is a light, not a dark red speck in the haze.
        const halo=g=>disc(g,1.15,.55,'fff1d6','ffb35c');
        if(warn){
            renderer.mesh('oncomingBeam',g=>beam(g,warn.length),StreetLayer.beam);
            renderer.mesh('oncomingHalo',halo,StreetLayer.halo);
        }

        // Meshes the R1 kit does not have yet. Placeholders until B1 rider and a truck model exist.
        // The studio needs just B1, excluding the ground shadow and either lamp kit.
        let scooterEnd;
        function scooter(g,paint='red'){
            const place=NightScooter.placeAt(0,0,-1);
            scooterEnd=NightScooter.draw(g,place,{paint});
            if(warn){
                // A larger warm-white lens than I5.4 and a dark contact under each tyre.
                const [x,y,z]=headLight;
                const lens=t=>[x+.19*Math.cos(t),y+.11*Math.sin(t),z-.12];
                for(let i=0;i<12;i++)g.face([x,y,z-.13],lens(i*Math.PI/6),lens((i+1)*Math.PI/6),null,'fffbec',null,0);
                for(const name of ['WheelFront','WheelRear']){
                    const [wx,,wz]=NightScooter.anchor(name,place);
                    g.contact(wx,.008,wz,.17,.3,'302852');
                }
                return;
            }
            if(!window.NightMarketCourse?.options.pillars)return;
            // I5.4: bake the lamp and its pool into the moving mesh once. No
            // sprites over the walls, extra draw calls or per-frame lighting.
            const [x,y,z]=NightScooter.anchor('HeadLight',place);
            const lens=t=>[x+.166*Math.cos(t),y+.09*Math.sin(t),z-.12];
            const light=t=>Object.assign([x+.64*Math.cos(t),.014,-1.13+1.21*Math.sin(t)],{tint:'312954'});
            for(let i=0;i<12;i++){
                const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
                g.face([x,y,z-.13],lens(a),lens(b),null,'fff5bb',null,0);
                g.face([x,.014,-.56,1.12],light(b),light(a),null,'ffc37c',null,0);
            }
        }
        if(review)renderer.mesh('boar',g=>{
            scooter(g,review.rider.paint);
            appendTrafficModel(g,review.rider,false,true);
        },StreetLayer.rider);
        else renderer.mesh('oncoming',scooter);
        if(review?.courier)renderer.mesh('otter',g=>{
            scooter(g,review.courier.paint);
            appendTrafficModel(g,review.courier,false,true);
        },StreetLayer.rider);
        if(review || window.NightMarketCourse?.options.riders==='bear')renderer.mesh('oncomingBear',g=>{
            scooter(g);
            // bear=light: a warm edge on the outside of the dark fur, so the black bear stands off the road.
            appendTrafficModel(g,I59Bear,false,true,NightLook.bearRim);
        });
        if(!market)truckKit(renderer);

        const seed=Number(params.get('seed'))||0;
        // Arches stand where the game pauses for a skill choice (G.gate), six metres past the
        // runner, instead of every 240 m. The game fixes a gate about 120 m ahead and the
        // street plans rows at most about 70 m ahead, so a row knows in time.
        const archAt=i=>arches.has(i);
        // quiet=more: more quiet fronts (long-street.js) and fewer small things on two stalls (art-review.js).
        const rest=NightLook.quiet;
        function street(G){
            const dist=G.dist+catZ-B;   // camera position on the street; the runner stays at G.dist + catZ
            // A new run starts a new street, unless a seed is pinned in the address.
            if(!plan || G.dist<lastRunner-1){
                arches.clear();
                plan=LongStreet.planner({seed:params.has('seed')?seed:Math.floor(Math.random()*1e6),route:42,archAt,rest});
                visible=NaN;   // not -1: a camera behind the start line is in row -1
                review?.otter?.reset();
            }
            if(G.gate!==null && G.gate!==undefined)arches.add(Math.round((G.gate+catZ+6-3)/span));
            lastRunner=G.dist;
            lastDist=dist;
            const index=Math.floor(dist/span);
            if(index!==visible){rows=plan.at(Math.max(index-2,0));visible=index;}
            return rows;
        }

        // Overhead bunting sits below the raised camera. Leave the sky open
        // over the platforms, including take-off and landing.
        const skySpans=[];
        function overMarket(z){
            for(let i=0;i<skySpans.length;i+=2){
                if(z+span>=skySpans[i] && z<=skySpans[i+1])return true;
            }
            return false;
        }
        const frame={showRoute:false,showCat:false,eco,balanced,clearSky:market?overMarket:null};
        // 天空與速度線併進這張畫布（one-layer.js）。只用在天空貼齊底部的正式畫面，其他頁面維持三層。
        // 一般解析度的電腦螢幕也維持三層：畫布太窄，天空縮小後星星會變淡，而且電腦不需要省這點電。
        const {sky}=resources,canFlatten=!useActor && !!sky && typeof NightOneLayer!=='undefined';
        let oneLayer=canFlatten && params.get('flat')!=='0' && devicePixelRatio>=2, paintSky=null;
        if(sky)sky.style.display='';   // 第一張畫好才藏，重建畫面時天空不會消失
        const point=[0,0];
        // Stable far-to-near insertion. Keep references to the simulation objects
        // only until painted. A null object marks the take-off edge.
        const items=[],depths=[],positions=[];
        let count=0;
        function enqueue(item,z,x=0){
            let i=count++;
            while(i>0 && depths[i-1]<z){
                depths[i]=depths[i-1];items[i]=items[i-1];positions[i]=positions[i-1];
                i--;
            }
            depths[i]=z;items[i]=item;positions[i]=x;
        }
        const debug=params.get('hitbox')==='1'?layers.appendChild(document.createElement('canvas')).getContext('2d'):null;
        if(debug)cleanup.push(()=>debug.canvas.remove());
        function boxes(D,ratio){
            const {G,CONFIG:c}=D;
            debug.canvas.width=1024;
            debug.canvas.height=Math.round(1024*ratio);
            debug.lineWidth=3;
            function box(x,y,z,w,h,len,color){
                if(z+len<.2 || z>reach)return;
                debug.strokeStyle=color;
                debug.beginPath();
                for(let i=0;i<8;i++){
                    const corner=j=>projection.project(x+(j&1?w:-w)/2,y+(j&2?h:0),Math.max(.2,z+(j&4?len:0)));
                    for(const bit of [1,2,4])if(!(i&bit)){
                        debug.moveTo(...corner(i));
                        debug.lineTo(...corner(i|bit));
                    }
                }
                debug.stroke();
            }
            box(G.px*lane,G.y,B-c.bodyHalfLen,2*c.bodyHalfW,G.slideT>=0?c.slideH:c.standH,2*c.bodyHalfLen,'#54ffef');
            for(const o of G.obstacles){
                if(o.hit||o.passed||(o.showAt&&o.z-G.dist>o.showAt))continue;
                const k=D.obstacleShape(o),trim=k.need==='jump'?.3:(k.trim??0);
                const base=(o.base||0)+(k.bottom||0);
                // 無高度上限的障礙以虛擬框頂標示。
                box(D.lanePos(o)*lane,base,B+o.z-G.dist+trim,k.w,
                    o.kind==='roof'?c.roofH-.3:k.h??(k.bottom?.5:3.6),o.len-2*trim,k.h?'#ffc827':'#ff578d');
            }
        }
        function draw(state){
            const D=window.NightMarketDebug, G=D&&D.G;
            if(!G || G.dist===undefined)return;
            if(!useActor && !batch){
                batch=NightBillboards(resources.gl,art,foodArt,D.foodKinds,paintArrow,paintGap);
                aura=NightAura.create(batch);
            }
            if(log && state==='over')log.stop();
            const start=log?performance.now():0;
            let objects=0,food=0,roofs=0,riders=0,posts=0;
            // Same elapsed seconds as the route replays. Pauses and skill menus freeze G.t.
            const tenths=Math.floor(G.t*10+1e-7);
            if(tenths!==shownTenths){
                shownTenths=tenths;
                clock.textContent=(tenths/10).toFixed(1);
            }
            const idle=state==='idle';
            const lift=lab?.short||lab?.live?Math.min(G.camLift,(owner?caughtCat(G,D).y:G.y+(G.stairs||0))+.44):G.camLift||0;
            const player=G.px*lane;
            const oldRow=visible;
            const rows=street(G);
            if(market){
                skySpans.length=0;
                for(const o of G.obstacles)if(o.market){
                    const z=o.z-G.dist+B;
                    skySpans.push(z-(o.entry?market.entryLength+4:5),z+o.len+5);
                }
            }
            study?.gpuBegin(resources.gl);
            const {ratio,dh:base}=framing();
            // Eased in as the run starts: the title pose keeps the camera it was placed for.
            up=vanish && !idle?Math.max(0,camera.horizon+base-vanish*1024*ratio)*ease(G.t/.6):0;
            const dh=base-up, raise=Math.min(.8,up*B/F);
            frame.track=G.px;frame.cssWidth=cssWidth;frame.lift=lift+raise;
            frame.focal=F;frame.ratio=ratio;frame.dh=dh;
            renderer.draw(rows,lastDist,frame);
            const streetEnd=log?performance.now():0;
            const shake=G.shake>0?G.shake*(cssWidth??resources.canvas.clientWidth)/600:0;
            layers.style.transform=shake?`translate(${(Math.random()-.5)*shake}px,${(Math.random()-.5)*shake}px)`:'';
            projection.update(player,lift+raise,dh);
            const {project}=projection;
            const fallen=owner&&G.deathReason==='caught'&&caughtCat(G,D).floor===0;
            count=0;
            if(!idle){
                for(const o of G.obstacles){
                    if(o.hit && o.knockT>.5)continue;
                    if(o.showAt && o.z-G.dist>o.showAt)continue;
                    const z=o.z-G.dist+B;
                    if(z>reach+(o.entry?market.entryLength:0) || z+o.len< -1)continue;
                    // Caught just past the end of a roof: that roof would stand between us and the two of them.
                    if(fallen&&o.kind==='roof'&&Math.abs(o.lane-G.lane)<.5&&z+o.len<=B+.1)continue;
                    if(log){
                        study?.model(o.actor||(o.supply?'supply':o.kind));
                        objects++;
                        if(o.market)roofs++;
                        if(o.kind==='rider')riders++;
                        if(o.pillar!==undefined)posts++;
                    }
                    let x=D.lanePos(o)*lane;
                    // Keep struck actors inside their lane while they pass.
                    // The run stands still when the owner has the cat: what tripped it flies off, to make room.
                    const flung=owner&&o.hit&&!o.knockT&&G.deathReason==='caught'?D.CONFIG.crashSec-Math.max(0,G.caught):0;
                    if(flung>.5)continue;
                    if(flung)x+=(o.knockDir||1)*flung*5;
                    if(o.hit && o.knockT)x+=(o.knockDir||1)*(o.bear || o.actor?Math.min(.07,o.knockT*5):o.knockT*5);
                    if(o.supply){renderer.prop(truckId(o.style),x,z);continue;}
                    if(o.market){canopies.draw(renderer,o,x,z,reach);continue;}
                    if(o.kind==='roof'){truck(o,x,z);continue;}
                    if(o.actor && !o.approach.bike)renderer.animate(o.actor,o.zMeet-o.z+(o.phase||0),z);
                    let id=o.kind;
                    if(id==='rider'){
                        id=o.bear?'oncomingBear':(o.actor||'oncoming');
                        if(review?.otter?.(o))id='otter';
                    }
                    if(id==='shifter')id='cart';
                    renderer.prop(review?review.prop(id,o,G.obstacles,o.z-G.dist):id,x,z,o.base||0);
                    if(warn && o.kind==='rider' && !o.hit && (!o.approach || o.approach.bike))light(x,z,o.base||0);
                    if(!o.row && !(o.parking && lab?.curb) && (o.kind==='cart'||o.kind==='queue'||o.kind==='shifter'))renderer.prop('tape',x,z);
                    if(o.kind==='shifter' && o.z-G.dist>D.CONFIG.shiftNear)enqueue(o,z,x);
                }
                for(const s of G.snacks){
                    if(s.got)continue;
                    const z=s.z-G.dist+B;
                    if(z<B-.5 || z>reach)continue;
                    if(log)food++;
                    enqueue(s,z);
                }
            }
            const propsEnd=log?performance.now():0;
            for(let i=0;i<count;i++){
                const obj=items[i],z=depths[i];
                if(!obj)gap(positions[i],z,project);
                else if(obj.kind==='shifter')arrow(obj,positions[i],z,project);
                else snack(obj,z,G);
                items[i]=null;
                if(batch?.sceneFull())batch.flush(ratio);
            }
            drawModel=drawOwner=null;
            const solid=batch&&owner&&!idle;
            if(solid)boss(G,D,project);
            runner(G,D,project,idle,state==='over');
            batch?.endRunner();
            aura?.front(G);
            if(!idle&&!solid)chaser(G,D,project);
            batch?.flush(ratio,drawModel,drawOwner);
            if(oneLayer){
                paintSky??=NightOneLayer(resources.gl,sky);
                paintSky(G,D.CONFIG,!idle && state!=='over',resources.canvas.height/resources.canvas.width,up/1024);
                if(sky.style.display!=='none')sky.style.display='none';
            }else if(vanish && sky)sky.style.transform=up?`translateY(${-up/1024*(cssWidth??resources.canvas.clientWidth)}px)`:'';
            if(debug)boxes(D,ratio);
            study?.gpuEnd();
            if(log && state==='playing')log.frame(start,G,renderer,objects,food,roofs,riders,posts,streetEnd,propsEnd,oldRow!==visible);
        }

        // Light the beam and lamp glow onto what is already drawn (premultiplied: the shader's
        // alpha says how much of the road the beam covers). Depth-tested, never written, so a
        // queue, cart or canopy in front hides it whichever is drawn first.
        function light(x,z,base){
            const gl=resources.gl;
            gl.enable(gl.BLEND);
            gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);
            gl.depthMask(false);
            renderer.prop('oncomingBeam',x,z,base);
            if(z>14)renderer.prop('oncomingHalo',x,z,base);
            gl.depthMask(true);
            gl.disable(gl.BLEND);
        }

        function truck(o,x,z){
            if(o.ramp && z>-1)renderer.prop('ramp',x,z);
            if(z>-1)renderer.prop('truckFront',x,z);
            for(let s=Math.max(0,Math.floor((-1-z)/2)*2);s<o.len;s+=2){
                const at=z+Math.min(s,o.len-2);
                if(at>reach)break;
                renderer.prop('truck',x,at);
            }
            const end=z+o.len;
            // Mark the take-off edge of a gap, as in the 2D version.
            if(o.gap && end>B && end<reach)enqueue(null,end,x);
        }

        function paintGap(c){
            c.lineJoin='round';c.beginPath();
            for(let i=0;i<2;i++){
                const y=i ? .08 : -.2;
                c.moveTo(-.38,y);c.lineTo(0,y-.24);c.lineTo(.38,y);
            }
            c.lineWidth=.21;c.strokeStyle='#5c2743';c.stroke();
            c.lineWidth=.12;c.strokeStyle='#fff083';c.stroke();
        }
        function gap(x,z,project){
            const [u,v]=project(x,roofH+.45,z,point),s=F/z;
            if(batch)return batch.quad(batch.tiles.gap,z,u,v,-s/2,-.625*s,s,s);
            ctx.save();ctx.translate(u,v);ctx.scale(s,s);
            paintGap(ctx);
            ctx.restore();
        }

        function snack(s,z,G){
            let x=s.lane,y=uniform?s.y:s.y+Math.sin(G.t*4+s.z)*.05,near=1;
            if(s.pull){
                // Drawn in by a dash or the magnet: swing over to the cat and shrink into its mouth.
                const p=Math.max(0,Math.min(1,1-(s.z-G.dist)/s.pull)),e=p*p*(3-2*p);
                x+=(G.px-x)*e;
                y+=(G.y+.62-y)*e+.35*Math.sin(p*Math.PI);
                near=1-.45*p*p*p;
            }
            const [u,v]=projection.project(x*lane,y,z,point);
            const width=near*(s.kind==='boba'?1.1:uniform?.68:s.arcGold?.66:s.gold?.8:s.arcExtra?.52:.64), size=width*F/z;
            // Keep the original smooth fade above the crest.
            const clear=projection.hidden(z);
            const fade=clear>0?Math.max(0,(y-width*.5-clear)/.22):1;
            const alpha=Math.max(0,Math.min(1,(reach-z)/12,fade));
            if(batch)return batch.quad(batch.tiles.snacks[s.gold?1:0][s.kind],z,u,v,-size/2,-size/2,size,size,0,alpha);
            // Only the reference canvas needs a hand-estimated cart/queue silhouette.
            const exit=s.exitTail?projection.exitVisible(s.exitTail,G.dist,z,y,width):1;
            if(!exit)return;
            const image=foodArt.food(s.kind,!!s.gold);
            ctx.globalAlpha=alpha;
            if(exit<1)ctx.drawImage(image,0,0,image.width,image.height*exit,u-size/2,v-size/2,size,size*exit);
            else ctx.drawImage(image,u-size/2,v-size/2,size,size);
            ctx.globalAlpha=1;
        }

        function paintArrow(c,x,y,s,dir,line){
            c.fillStyle='#ffd400';c.strokeStyle='#3a2a00';c.lineWidth=line;
            c.beginPath();
            const w=dir*s;
            c.moveTo(x-.3*w,y-.12*s);c.lineTo(x+.05*w,y-.12*s);c.lineTo(x+.05*w,y-.25*s);
            c.lineTo(x+.32*w,y);c.lineTo(x+.05*w,y+.25*s);c.lineTo(x+.05*w,y+.12*s);
            c.lineTo(x-.3*w,y+.12*s);
            c.closePath();c.fill();c.stroke();
        }
        function arrow(o,x,z,project){
            const [px,py]=project(x,2.65,z,point),s=F/z,dir=Math.sign(o.lane-o.from)||1;
            const line=Math.max(1,.03*s);
            if(!batch)return paintArrow(ctx,px,py,s,dir,line);
            const tiles=batch.tiles.arrows;   // stroke widths .030 to .075 m; clamp for other lenses
            const tile=tiles[Math.max(0,Math.min(tiles.length-1,Math.round((line/s-.03)/.005)))];
            batch.quad(tile,z,px,py,-dir*s/2,-s/2,dir*s,s);
        }

        // How deep a flat picture at the feet lies (a shadow, the glow round the cat): as near as its
        // lowest edge, half below v, so that the road or roof under it never cuts it, while whatever
        // comes between it and the camera still hides it.
        function lying(z,v,half){
            const down=v-camera.horizon-fitFrame.dh+up;
            return z*down/(down+half)-.05;
        }

        function runner(G,D,project,idle,over){
            if(idle){
                batch?.beginRunner();
                // The 2D title pose, scaled from 600 x 900 to the 1024 x 1536 actor canvas.
                if(batch){
                    if(!waiting)batch.quad(batch.tiles.idleShadow,1,512,(orange?1060:1133)+fitFrame.dh,-239,-36,478,72);
                    if(orange){
                        drawModel=()=>orange(G,D.CONFIG,null,true,512,1060+fitFrame.dh,B,F,
                            512*fitFrame.ratio,635+fitFrame.dh,1.96,0,1);
                        return;
                    }
                    if(waiting)return;
                    batch.quad(batch.tiles.cats.hello,1,167,415+fitFrame.dh,0,0,690,788);
                    return;
                }
                ctx.save();ctx.translate(0,fitFrame.dh);
                ctx.fillStyle='#140e2f66';ctx.beginPath();ctx.ellipse(512,1133,239,36,0,0,2*Math.PI);ctx.fill();
                ctx.drawImage(art.cat('hello'),167,415,690,788);
                ctx.restore();
                return;
            }
            // Up the crates along a steady line, with a light spring in each stride.
            const held=orange&&owner&&G.deathReason&&G.deathReason!=='home'?caughtCat(G,D):null;
            const x=(held?held.px:G.px)*lane, stairs=G.stairs||0, on=G.onStairs||0;   // study pages pose the cat without them
            const ground=held?held.floor:D.groundAt(G.px)+stairs;
            const feet=held?held.y:G.y+stairs+.05*on*on*(3-2*on)*(1-Math.cos(2*G.runPhase));
            // The camera tracks every metre of travel. Let the stride show
            // through in the pose without changing road speed or hit timing.
            const glide=window.NightMarketCourse?.options.glide;
            // Thrown back off whatever it hit, or the 3D cat would tumble inside it.
            const thrown=orange&&G.deathReason?Math.min(1,(D.CONFIG.crashSec-Math.max(0,G.caught))/.18):0;
            const depth=B+(glide ? .38*G.bank*G.bank:0)-.32*thrown*(2-thrown);
            const [gu,gv]=project(x,ground,depth,point);
            const k0=(1-Math.min(1,(feet-ground)/5))*catScale*(B/depth);
            if(batch)batch.quad(batch.tiles.runShadow,lying(depth,gv,29*k0),gu,gv,-111*k0,-29*k0,222*k0,58*k0);
            else {ctx.fillStyle='#1e112960';ctx.beginPath();ctx.ellipse(gu,gv,111*k0,29*k0,0,0,2*Math.PI);ctx.fill();}
            const [u,v]=project(x,feet,depth,point);
            const frame=G.slideT>=0?'slide':!held&&G.y+stairs>ground+.03?'air':Math.round(G.runPhase*6/Math.PI)%12;
            const k=F/depth/(frame==='air'?153:134.5)*catScale;
            let angle=0;
            // The 3D cat acts these out; the drawn one tips and shakes.
            if(!orange&&(G.caught>0||over&&G.deathReason&&G.deathReason!=='home'))angle=-.5*(1-Math.max(0,G.caught)/D.CONFIG.crashSec);
            // After a hit the cat blinks; after a dash the milk tea does (aura.js).
            const alpha=G.graceT>0 && !(aura&&G.dashExit) && Math.floor(G.t*12)%2 ? .6 : 1;
            if(!orange&&G.slowT>0)angle+=Math.sin(G.slowT*40)*.08;
            angle+=glide ? .21*G.bank : Math.max(-.24,Math.min(.24,(G.lane-G.px)*.29));
            if(batch){
                const size=F/depth/134.5*catScale;
                aura.back(G,u,v,depth,lying(depth,v,75*size),size,angle);
                batch.beginRunner();
                if(orange){
                    drawModel=()=>orange(G,D.CONFIG,frame,false,u,v,depth,F,512*fitFrame.ratio,
                        camera.horizon+fitFrame.dh-up,catScale/.7,angle,alpha);
                    return;
                }
                batch.quad(batch.tiles.cats[frame],depth,u,v,-112*k,-228*k,224*k,256*k,angle,alpha);
                return;
            }
            ctx.save();ctx.translate(u,v);ctx.globalAlpha=alpha;ctx.rotate(angle);ctx.scale(k,k);
            if(G.shield||G.dash>0){
                ctx.strokeStyle=G.dash>0?'#ffe377':'#7affec';ctx.lineWidth=4;
                ctx.beginPath();ctx.ellipse(0,-112,99,123,0,0,Math.PI*2);ctx.stroke();
            }
            ctx.drawImage(art.cat(frame),-112,-228);
            ctx.restore();
        }

        // The 3D owner (boss-runner.js). Only his shadow goes in the batch.
        function boss(G,D,project){
            const at=follow(G,D,lane);
            if(!at)return;
            const z=B+at.ahead;
            if(z<.4)return;
            const k=B/z*(1-Math.min(.8,Math.max(0,at.y-at.ground)/3)),[gu,gv]=project(at.x,at.ground,z,point);
            batch.quad(batch.tiles.runShadow,lying(z,gv,27*k),gu,gv,-105*k,-27*k,210*k,54*k);
            const [u,v]=project(at.x,at.y,z,point);
            drawOwner=()=>owner(G,at,u,v,z,F,512*fitFrame.ratio,camera.horizon+fitFrame.dh-up);
        }

        // The stall owner runs just behind and beside you, falling back as the chase ends.
        function chaser(G,D,project){
            // The opening escape (G.introChase, visual only) uses the same pose: close behind, then falling back.
            const intro=!G.chase && G.introChase>0;
            if(!(G.chase||intro) || (G.caught && G.deathReason!=='caught'))return;
            // The opening chase starts right behind the cat (fully in view), then falls back.
            const f=intro?Math.min(1,G.introChase/2.6):G.chase/D.CONFIG.chaseSec;
            const z=intro?B-1.05+.8*f:B-1.6+.6*f;
            const [u,v]=project(G.px*lane+(G.px>.2?-.8:.8),0,z,point);
            const k=F/z/134,top=v-8*Math.sin(G.runPhase*2),angle=Math.sin(G.runPhase)*.09;
            const alpha=Math.min(1,intro?G.introChase*1.5:G.chase);
            if(batch)return batch.quad(batch.tiles.chef,z,u,top,-80*k,-250*k,160*k,256*k,angle,alpha);
            ctx.save();
            ctx.globalAlpha=alpha;
            ctx.translate(u,top);
            ctx.rotate(angle);
            ctx.drawImage(art.obstacle('chef'),-80*k,-250*k,160*k,256*k);
            ctx.restore();
        }

        // I5.9 L: switch the scooter lights on or off beside the other trial toggles, keeping
        // every other address parameter (route, start, seed, camera) for a same-screen comparison.
        const toggles=document.getElementById('toggles');
        if(toggles){
            const link=new URL(location.href);
            if(warn)link.searchParams.delete('warn');else link.searchParams.set('warn','beam');
            const a=Object.assign(document.createElement('a'),{href:link.href,textContent:(warn?'✓ ':'')+'來車燈光'});
            if(warn)a.setAttribute('aria-current','true');
            toggles.append(a);
            cleanup.push(()=>a.remove());
        }

        // ?fps=1: frame rate and the slowest frame of each second, for phone tests.
        if(params.get('fps')==='1'){
            const box=document.body.appendChild(Object.assign(document.createElement('div'),{style:'position:fixed;top:4px;left:4px;z-index:99;padding:2px 6px;font:12px monospace;color:#fff;background:#000a;pointer-events:none'}));
            let n=0,start=null,prev=null,worst=0;
            cleanup.push(()=>box.remove());
            (function count(now){
                if(!box.isConnected)return;
                if(prev!==null && now-prev>500){n=0;start=null;worst=0;}
                else if(prev!==null)worst=Math.max(worst,now-prev);
                prev=now;n++;
                if(start===null)start=now;
                if(now-start>=1000){box.textContent=(n*1000/(now-start)).toFixed(0)+' fps · 最慢 '+worst.toFixed(0)+' ms';n=0;start=now;worst=0;}
                requestAnimationFrame(count);
            })(performance.now());
        }

        const view=window.NightMarketView={draw,ready:!cast.length,resized:cached?resized:()=>{},
        // game.js 據此決定要不要自己畫速度線。測試工具用 setOneLayer 在同一頁切換比較。
        get oneLayer(){return oneLayer;},
        setOneLayer(on){
            oneLayer=canFlatten && !!on;
            if(sky && !oneLayer)sky.style.display='';
        },
        changeCamera(options){
            setCamera(options);
            // Also refresh when paused or waiting for a skill selection.
            window.NightMarketDebug?.render();
        },
        // For tools (i59-light-*): the shared renderer, and the beam settings. setBeam
        // rebuilds the beam mesh at another length for side-by-side tests only.
        renderer,warn,setBeam(length){
            if(!warn)return false;
            warn.length=length;
            renderer.mesh('oncomingBeam',g=>beam(g,length),StreetLayer.beam);
            return true;
        },
        // The light's vertices [x, y, z, brightness] in mesh metres, for i59-light-browser-check.
        lightGeometry(length=warn?.length??6){
            const record=list=>({face(...p){for(const v of p)if(Array.isArray(v))list.push([v[0],v[1],v[2],v[3]??1]);}});
            const out={beam:[],halo:[]};
            beam(record(out.beam),length);
            halo(record(out.halo));
            return out;
        }};
        // A view whose GPU context went meanwhile has been replaced, or will be: it has no say any more.
        const current=()=>window.NightMarketView===view && !resources.gl.isContextLost();
        Promise.all(cast).then(()=>{view.ready=true;if(current())NightLoading?.done();},
            error=>{if(current())NightLoading?.failed(error);});
        return {draw,renderer,scooterEnd};
    }
    return {init,truckKit};
})();
