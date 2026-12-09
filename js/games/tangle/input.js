/** Independent Pointer Events grabs, persistent desktop pins and view gestures. */
(function (global) {
    'use strict';
    const G=global.TangleGeometry;
    function create(canvas,simulation,view,changed=()=>{},played=()=>{}) {
        const pointers=new Map(),listeners=[];
        let pinMode=false,pinSerial=0,lastTap=0,lastX=0,lastY=0,multiTouch=false,touchMoved=false;
        function on(target,type,fn,options){target.addEventListener(type,fn,options);listeners.push(()=>target.removeEventListener(type,fn,options));}
        function coords(e){const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
        const active=()=>[...pointers.values()].some(p=>p.kind==='grab');
        function end(e){const p=pointers.get(e.pointerId);if(!p)return;pointers.delete(e.pointerId);simulation.release(e.pointerId);
            if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);changed();}
        function clear(){for(const id of [...pointers.keys()])end({pointerId:id});simulation.releaseAll();changed();}
        function down(e){
            if(e.pointerType==='mouse'&&e.button!==0&&e.button!==2)return;
            e.preventDefault();if(e.pointerType==='mouse')canvas.focus({preventScroll:true});end(e);const p=coords(e);
            const hit=e.button===2?null:view.pick(p.x,p.y,simulation.bodies);
            if(hit&&(pinMode||e.shiftKey)){
                const previous=[...simulation.grabs.values()].find(g=>g.pinned&&g.segment===hit.segment);
                if(previous)simulation.release(previous.id);
                else simulation.grab('pin:'+ ++pinSerial,hit.segment,hit.local,hit.point,true);
                played();changed();return;
            }
            if(hit){const depth=view.project(hit.point).depth,offset=G.sub(hit.point,view.plane(p.x,p.y,depth));
                simulation.grab(e.pointerId,hit.segment,hit.local,hit.point);
                pointers.set(e.pointerId,{id:e.pointerId,kind:'grab',segment:hit.segment,local:hit.local,depth,offset,...p});
            }else pointers.set(e.pointerId,{id:e.pointerId,kind:'camera',...p});
            try{canvas.setPointerCapture(e.pointerId);}catch(_){end(e);}
            changed();
        }
        function move(e){
            const p=pointers.get(e.pointerId);if(!p)return;e.preventDefault();const q=coords(e);
            if(p.kind==='grab'){if(q.x!==p.x||q.y!==p.y)played();p.x=q.x;p.y=q.y;simulation.target(p.id,G.add(view.plane(p.x,p.y,p.depth),p.offset));}
            else{
                const cameras=[...pointers.values()].filter(p=>p.kind==='camera'),other=cameras.find(o=>o.id!==p.id);
                if(!active()){
                    if(other){const before=Math.hypot(p.x-other.x,p.y-other.y),after=Math.hypot(q.x-other.x,q.y-other.y);if(before>10&&after>10)view.zoom(after/before);}
                    else view.orbit((q.x-p.x)*-.007,(q.y-p.y)*-.007);
                }
                p.x=q.x;p.y=q.y;
            }
        }
        on(canvas,'pointerdown',down);on(canvas,'pointermove',move);
        for(const event of ['pointerup','pointercancel','lostpointercapture'])on(canvas,event,end);
        on(canvas,'contextmenu',e=>e.preventDefault());
        on(canvas,'wheel',e=>{
            e.preventDefault();
            if(active()){
                played();
                for(const p of pointers.values())if(p.kind==='grab'){
                    p.depth+=G.clamp(-e.deltaY*.006,-.3,.3)*simulation.config.radius;
                    simulation.target(p.id,G.add(view.plane(p.x,p.y,p.depth),p.offset));
                }
            }else view.zoom(Math.exp(G.clamp(-e.deltaY*.0015,-.2,.2)));
        },{passive:false});
        on(global,'blur',clear);on(global,'pagehide',clear);on(global,'orientationchange',clear);
        on(global,'resize',()=>{clear();view.resize();});
        on(document,'visibilitychange',()=>{if(document.hidden)clear();});
        on(global,'keydown',e=>{if(e.key==='Escape')clear();});
        // Same double-tap guard as the shared shells, scoped to the stage. Multi-touch
        // and drags never synthesize a click or become a browser zoom gesture.
        on(canvas,'touchstart',e=>{if(e.touches.length===1){multiTouch=false;touchMoved=false;}else multiTouch=true;},{passive:true});
        on(canvas,'touchmove',()=>{touchMoved=true;},{passive:true});
        on(canvas,'touchend',e=>{
            if(e.changedTouches.length!==1||multiTouch||touchMoved){lastTap=0;return;}
            const p=e.changedTouches[0],now=Date.now();
            if(now-lastTap<=350&&Math.abs(p.clientX-lastX)<40&&Math.abs(p.clientY-lastY)<40)e.preventDefault();
            lastTap=now;lastX=p.clientX;lastY=p.clientY;
        },{passive:false});
        return {pointers,clear,setPinMode(value){pinMode=!!value;},get pinMode(){return pinMode;},
            dispose(){clear();listeners.splice(0).forEach(remove=>remove());}};
    }
    global.TangleInput={create};
})(window);
