/** Overdamped reduced-coordinate simulation. No DOM, renderer, timers or dependencies. */
(function (global) {
    'use strict';
    const G = global.TangleGeometry;
    const {add, sub, mul, dot, cross, length, unit, clamp, finite, rotate} = G;
    const STEP = 1/120;
    const FEEL_PRESETS=Object.freeze({relaxed:Object.freeze({resistance:0,locality:0,friction:0}),
        comfort:Object.freeze({resistance:.05,locality:.7,friction:.15}),
        inspired:Object.freeze({resistance:.35,locality:.7,friction:.25})});
    const POSITION_TOLERANCE = 1e-6, AXIS_TOLERANCE = 1e-6;
    // A closed orthogonal tangent walk: sum(tangent)=0, consecutive tangents perpendicular.
    // Each entry is the axial twist in quarter-turns, not a guessed body transform.
    const LOOP18 = [0,1,-1,0,-1,-1,0,-1,2,0,1,2,1,-1,1,2,1];
    function configuration(options = {}) {
        const config = {count:18, topology:'closed', radius:1, tube:0.18, ...options};
        if (!Number.isInteger(config.count) || config.count < 2 || config.count > 128) throw new RangeError('Segment count must be an integer from 2 to 128.');
        if (!['closed','open'].includes(config.topology)) throw new RangeError('Unknown topology.');
        if (!Number.isFinite(config.radius) || config.radius < 0.25 || config.radius > 4 ||
            !Number.isFinite(config.tube) || config.tube < config.radius*0.08 || config.tube > .18*config.radius*250/100)
            throw new RangeError('Bend radius must be 0.25–4; tube radius must be 8–45% of bend radius.');
        return Object.freeze(config);
    }
    function initial(config) {
        if(config.topology==='closed'&&config.count!==18)throw new RangeError('A validated initial state is required for this closed-loop count.');
        const state = {p:[0,0,0], u:[1,0,0], v:[0,1,0], angles:config.topology === 'closed'
            ? LOOP18.map(a => a*Math.PI/2) : Array(config.count-1).fill(Math.PI)};
        const bodies = G.forward(state, config), c = center(bodies, config);
        state.p = sub(state.p,c);
        const m = G.metrics(G.forward(state,config),config);
        if (m.positionError > POSITION_TOLERANCE*config.radius || m.axisError > AXIS_TOLERANCE || m.penetration > 1e-9)
            throw new Error('Initial configuration failed geometry validation.');
        return state;
    }
    function center(bodies, config) {
        return mul(bodies.reduce((s,b) => add(s,G.worldPoint(b,G.localPoint(Math.PI/4,config.radius))),[0,0,0]),1/bodies.length);
    }
    const copy = state => ({p:state.p.slice(),u:state.u.slice(),v:state.v.slice(),angles:state.angles.slice()});
    function validateState(state,config){
        if(!state||!finite(state.p)||!finite(state.u)||!finite(state.v)||!Array.isArray(state.angles)||
            state.angles.length!==config.count-1||!state.angles.every(Number.isFinite)||
            Math.abs(length(state.u)-1)>1e-10||Math.abs(length(state.v)-1)>1e-10||Math.abs(dot(state.u,state.v))>1e-10)
            throw new RangeError('Invalid rigid-chain state.');
        const metrics=G.metrics(G.forward(state,config),config);
        if(!Object.values(metrics).every(Number.isFinite)||metrics.positionError>POSITION_TOLERANCE*config.radius||
            metrics.axisError>AXIS_TOLERANCE||metrics.rigidityError>1e-10||metrics.penetration>1e-9)
            throw new RangeError('Configuration failed independent geometry/collision validation.');
        return metrics;
    }
    // Generation-only projection on a detached state. Never accepts collision or
    // changes an interactive simulation; the caller must validate the final result.
    function projectClosedState(source,config,mobility=Array(config.count-1).fill(1)){
        const state=copy(source),result=correctLoop(state,config,mobility);
        return {state,ok:result.ok};
    }

    // Six-row damped normal solve. The tangent residual has rank two; damping makes
    // the redundant row and singular configurations safe without removing the free twist.
    function solve6(matrix, rhs) {
        const a = matrix.map((row,i) => [...row,rhs[i]]);
        for (let k=0;k<6;k++) {
            let pivot=k;for(let i=k+1;i<6;i++)if(Math.abs(a[i][k])>Math.abs(a[pivot][k]))pivot=i;
            [a[k],a[pivot]]=[a[pivot],a[k]];
            const d=a[k][k];if(!Number.isFinite(d)||Math.abs(d)<1e-18)return Array(6).fill(0);
            for(let j=k;j<=6;j++)a[k][j]/=d;
            for(let i=0;i<6;i++)if(i!==k){const s=a[i][k];for(let j=k;j<=6;j++)a[i][j]-=s*a[k][j];}
        }
        return a.map(row=>row[6]);
    }
    function closure(bodies, config, mobility) {
        const first=bodies[0],last=bodies.at(-1),r=config.radius;
        const residual=[...mul(sub(last.end,first.p),1/r),...sub(last.v,first.u)];
        const columns=bodies.slice(0,-1).map(b => [...mul(cross(b.v,sub(last.end,b.end)),1/r),...cross(b.v,last.v)]);
        const matrix=Array.from({length:6},(_,i)=>Array.from({length:6},(_,j)=>
            columns.reduce((s,c,k)=>s+c[i]*c[j]*mobility[k],0)+(i===j?1e-9:0)));
        return {residual, columns, matrix};
    }
    function correctLoop(state, config, mobility) {
        let bodies=G.forward(state,config),iterations=0;
        if(config.topology==='open')return {bodies,iterations,ok:true};
        for(;iterations<10;iterations++){
            const c=closure(bodies,config,mobility);
            if(length(c.residual.slice(0,3))<1e-8 && length(c.residual.slice(3))<1e-8)return {bodies,iterations,ok:true};
            const lambda=solve6(c.matrix,c.residual);
            const delta=c.columns.map((col,k)=>-mobility[k]*col.reduce((s,x,j)=>s+x*lambda[j],0));
            const scale=Math.min(1,.08/Math.max(1e-20,...delta.map(Math.abs)));
            state.angles=state.angles.map((a,k)=>a+delta[k]*scale);
            bodies=G.forward(state,config);
        }
        const c=closure(bodies,config,mobility);
        return {bodies,iterations,ok:length(c.residual.slice(0,3))<POSITION_TOLERANCE && length(c.residual.slice(3))<AXIS_TOLERANCE};
    }
    function projectContactVelocity(velocity,rows,stats,r,trackImpulse=false) {
        // Sequential half-space projections in the closure tangent space. No
        // tangential friction force: only approaching normal motion is removed.
        for(let sweep=0;sweep<12;sweep++){
            let violation=0;
            for(const constraint of rows){
                const {row,direction,denom,bound}=constraint;
                const missing=bound-row.reduce((s,x,k)=>s+x*velocity[k+6],0);
                violation=Math.max(violation,missing);
                if(missing>1e-8*r&&denom>1e-12){
                    const scale=missing/denom;
                    if(trackImpulse)constraint.impulse=(constraint.impulse||0)+scale;
                    direction.forEach((x,k)=>velocity[k+6]+=x*scale);stats.contactCorrections++;
                }
            }
            stats.contactSweeps=sweep+1;if(violation<1e-8*r)break;
        }
        stats.contactResidual=Math.max(0,...rows.map(({row,bound})=>bound-row.reduce((s,x,k)=>s+x*velocity[k+6],0)));
    }
    // changed(): something was done to the shape from outside, so it may move again.
    function create(options = {}, initialState, changed = () => {}) {
        let config=configuration(options);
        let mode='legacy';
        let feel=FEEL_PRESETS.relaxed;
        let dragResponse='baseline',effortCredit=0;
        const seed=initialState?copy(initialState):null;
        if(seed)validateState(seed,config);
        let state=seed?copy(seed):initial(config),bodies=G.forward(state,config),velocity=Array(config.count+5).fill(0),accumulator=0,quiet=0;
        const grabs=new Map();
        const stats={steps:0,clockTicks:0,extraSteps:0,forceLimited:0,speedLimited:0,accepted:0,rejected:0,backtracks:0,iterations:0,maxMotion:0,droppedTime:0,
            closureRejected:0,motionRejected:0,collisionRejected:0,midpointRejected:0,
            frictionCorrections:0,contactTruncated:0,contactRows:0,contactCorrections:0,contactSweeps:0,contactResidual:0,contactMs:0,contactSteps:0,slidingSteps:0,tangentTravel:0};
        function reset(){state=seed?copy(seed):initial(config);bodies=G.forward(state,config);grabs.clear();velocity.fill(0);accumulator=0;effortCredit=0;for(const k in stats)stats[k]=0;}
        function grab(id,segment,local,target,pinned=false){
            if(!Number.isInteger(segment)||segment<0||segment>=config.count||!finite(local)||!finite(target))return false;
            // Only accept points on or near this segment's bounding volume.
            if(length(local)>config.radius*2+config.tube)return false;
            grabs.set(id,{id,segment,local:local.slice(),target:target.slice(),pinned:!!pinned});return true;
        }
        function target(id,point){const g=grabs.get(id);if(!g||!finite(point))return false;g.target=point.map(x=>clamp(x,-1e4*config.radius,1e4*config.radius));return true;}
        function release(id){return grabs.delete(id);}
        function releaseAll(){grabs.clear();velocity.fill(0);accumulator=0;effortCredit=0;}
        function setDragResponse(value){
            if(!['baseline','adaptive'].includes(value))throw new RangeError('Unknown drag response.');
            releaseAll();dragResponse=value;
        }
        function setThickness(percent){
            if(!Number.isFinite(percent)||percent<50||percent>250)throw new RangeError('Thickness must be 50–250%.');
            const next=configuration({...config,tube:.18*config.radius*percent/100});
            if(G.collision(bodies,next,true).penetration>1e-9)throw new RangeError('Thickness intersects the current shape. Reset before increasing it.');
            if(seed)validateState(seed,next);else initial(next); // Reset must also remain valid.
            config=next;releaseAll();return config;
        }
        function setMode(value){
            if(!['legacy','reshape','move','sliding'].includes(value))throw new RangeError('Unknown interaction mode.');
            releaseAll();mode=value;
        }
        function setFeel(options){
            const next={...feel,...options};
            if(Object.keys(next).some(k=>!['resistance','locality','friction'].includes(k))||
                Object.values(next).some(x=>!Number.isFinite(x)||x<0||x>1))throw new RangeError('Feel parameters must be 0–1.');
            releaseAll();feel=Object.freeze(next);
        }
        function solveStep(){
            stats.steps++;stats.iterations=0;stats.maxMotion=0;
            if(!grabs.size && Math.max(...velocity.map(Math.abs))<1e-7){velocity.fill(0);return;}
            const r=config.radius,c=center(bodies,config),mid=bodies.map(b=>G.worldPoint(b,G.localPoint(Math.PI/4,r)));
            const inertia=mid.reduce((s,p)=>s+dot(sub(p,c),sub(p,c))+r*r*.2,0);
            const mobility=bodies.slice(0,-1).map((b,k)=>1/mid.slice(k+1).reduce((s,p)=>s+dot(cross(b.v,sub(p,b.end)),cross(b.v,sub(p,b.end)))+r*r*.2,0));
            // Remove the best-fit infinitesimal rigid motion from every internal column.
            // A point on body zero can now respond to shape changes without choosing a new root.
            const balanced=mode==='reshape'||mode==='sliding';
            const tensor=balanced?Array.from({length:6},(_,i)=>Array.from({length:6},(_,j)=>i<3&&j<3
                ? mid.reduce((s,p)=>{const d=sub(p,c);return s+(i===j?dot(d,d):0)-d[i]*d[j];},0)+(i===j?1e-9:0)
                : (i===j?1:0))):null;
            const columns=balanced?bodies.slice(0,-1).map((b,k)=>{
                const raw=mid.map((p,i)=>i>k?cross(b.v,sub(p,b.end)):[0,0,0]);
                const mean=mul(raw.reduce(add,[0,0,0]),1/config.count);
                const torque=mid.reduce((s,p,i)=>add(s,cross(sub(p,c),sub(raw[i],mean))),[0,0,0]);
                const omega=solve6(tensor,[...torque,0,0,0]).slice(0,3);
                const field=(point,segment)=>sub(sub(segment>k?cross(b.v,sub(point,b.end)):[0,0,0],mean),cross(omega,sub(point,c)));
                mobility[k]=1/(mid.reduce((s,p,i)=>s+dot(field(p,i),field(p,i)),0)+r*r*.2);
                return {mean,omega,field};
            }):null;
            if(balanced&&(feel.resistance||feel.locality)){
                // Weighted kinematic resistance, not measured torque or physical friction.
                // Distance is to either endpoint of the joint on the chain graph.
                const distance=(a,b)=>{const d=Math.abs(a-b);return config.topology==='closed'?Math.min(d,config.count-d):d;};
                for(let k=0;k<mobility.length;k++){
                    let d=config.count;for(const g of grabs.values())d=Math.min(d,distance(k,g.segment),distance(k+1,g.segment));
                    const localWeight=Math.max(.15,1/(1+feel.locality*(d/3)**2));
                    mobility[k]*=localWeight/(1+2*feel.resistance);
                }
            }
            const force=Array(config.count+5).fill(0),countScale=1/Math.max(1,grabs.size/2);
            for(const g of grabs.values()){
                const point=G.worldPoint(bodies[g.segment],g.local),error=sub(g.target,point);
                if(length(error)>1.5*r)stats.forceLimited++;
                const f=mul(error,32*countScale*Math.min(1,1.5*r/(length(error)||1)));
                const torque=cross(sub(point,c),f);
                const rigidWeight=balanced ? .04 : 1;
                for(let k=0;k<3;k++){force[k]+=rigidWeight*f[k]/config.count;force[k+3]+=rigidWeight*torque[k]/inertia;}
                if(balanced)columns.forEach((col,k)=>force[k+6]+=dot(col.field(point,g.segment),f)*mobility[k]);
                else if(mode!=='move')for(let k=0;k<g.segment;k++)force[k+6]+=dot(cross(bodies[k].v,sub(point,bodies[k].end)),f)*mobility[k];
            }
            // First-order damped response: no gravity, no stored spring energy after a blocked move.
            const follow=1-Math.exp(-24*STEP);
            velocity=velocity.map((v,k)=>v+(force[k]-v)*follow);
            if(config.topology==='closed'){
                const cl=closure(bodies,config,mobility),rhs=Array(6).fill(0);
                cl.columns.forEach((col,k)=>col.forEach((x,j)=>rhs[j]+=x*velocity[k+6]));
                const lambda=solve6(cl.matrix,rhs);
                cl.columns.forEach((col,k)=>velocity[k+6]-=mobility[k]*col.reduce((s,x,j)=>s+x*lambda[j],0));
            }
            let activeContacts=[];
            if(mode==='sliding'){
                const started=(global.performance?.now()??0);
                activeContacts=G.contacts(bodies,config).sort((a,b)=>a.gap-b.gap);stats.contactTruncated=Math.max(0,activeContacts.length-256);activeContacts=activeContacts.slice(0,256);
                const cl=config.topology==='closed'?closure(bodies,config,mobility):null;
                const rows=activeContacts.map(contact=>{
                    const {i,j,a,b,normal,gap}=contact;
                    const row=bodies.slice(0,-1).map((body,k)=>dot(normal,sub(
                        i>k?cross(body.v,sub(a,body.end)):[0,0,0],j>k?cross(body.v,sub(b,body.end)):[0,0,0])));
                    let direction=row.map((x,k)=>x*mobility[k]);
                    if(cl){
                        const rhs=Array(6).fill(0);cl.columns.forEach((col,k)=>col.forEach((x,l)=>rhs[l]+=x*direction[k]));
                        const lambda=solve6(cl.matrix,rhs);
                        direction=direction.map((x,k)=>x-mobility[k]*cl.columns[k].reduce((s,v,l)=>s+v*lambda[l],0));
                    }
                    return {contact,row,direction,denom:row.reduce((s,x,k)=>s+x*direction[k],0),bound:(2e-5*r-gap)/STEP};
                });
                stats.contactRows=rows.length;stats.contactResidual=0;stats.contactSweeps=0;
                projectContactVelocity(velocity,rows,stats,r,feel.friction>0);
                if(feel.friction){
                    // Coulomb-inspired *kinematic* budget from normal velocity correction,
                    // not physical force. No persistent static friction or contact history.
                    const colliderRadius=config.tube+r*(1-Math.cos(Math.PI/(4*G.SLICES)));
                    for(const constraint of rows){
                        if(constraint.contact.gap>.002*r)continue; // Friction only at near contact, not throughout the predictive band.
                        const budget=feel.friction*(constraint.impulse||0);if(budget<=0)continue;
                        const {i,j,a,b,normal}=constraint.contact;
                        const pa=sub(a,mul(normal,colliderRadius)),pb=add(b,mul(normal,colliderRadius));
                        const t1=unit(cross(normal,Math.abs(normal[0])<.8?[1,0,0]:[0,1,0])),t2=cross(normal,t1);
                        const tangents=[t1,t2].map(t=>{
                            const row=columns.map(col=>dot(t,sub(col.field(pa,i),col.field(pb,j))));
                            let direction=row.map((x,k)=>x*mobility[k]);
                            if(cl){const rhs=Array(6).fill(0);cl.columns.forEach((col,k)=>col.forEach((x,l)=>rhs[l]+=x*direction[k]));
                                const lambda=solve6(cl.matrix,rhs);direction=direction.map((x,k)=>x-mobility[k]*cl.columns[k].reduce((s,v,l)=>s+v*lambda[l],0));}
                            return {row,direction,speed:row.reduce((s,x,k)=>s+x*velocity[k+6],0)};
                        });
                        const [x,y]=tangents,product=(a,b)=>a.reduce((s,v,k)=>s+v*b[k],0);
                        const aa=product(x.row,x.direction)+1e-10,bb=product(x.row,y.direction),cc=product(y.row,y.direction)+1e-10,det=aa*cc-bb*bb;
                        if(det<=1e-18)continue;
                        let u=(-cc*x.speed+bb*y.speed)/det,v=(bb*x.speed-aa*y.speed)/det;
                        const scale=Math.min(1,budget/(Math.hypot(u,v)||1));u*=scale;v*=scale;
                        x.direction.forEach((d,k)=>velocity[k+6]+=d*u+y.direction[k]*v);stats.frictionCorrections++;
                    }
                    // Tangent corrections can approach another contact. Restore the normal
                    // inequalities; nonlinear closure/collision checks still decide acceptance.
                    projectContactVelocity(velocity,rows,stats,r);
                }
                stats.contactMs=(global.performance?.now()??0)-started;
            }
            const speed=Math.max(length(velocity.slice(0,3))/(3*r),length(velocity.slice(3,6))/2,
                ...velocity.slice(6).map(v=>Math.abs(v)/2),1);
            if(speed>1)stats.speedLimited++;
            velocity=velocity.map(v=>v/speed);
            const base=copy(state),oldBodies=bodies;
            let accepted=false;
            for(let attempt=0;attempt<8;attempt++){
                const dt=STEP*2**(-attempt),candidate=copy(base),rotation=mul(velocity.slice(3,6),dt),angle=length(rotation);
                candidate.angles=candidate.angles.map((a,k)=>a+velocity[k+6]*dt);
                const axis=unit(rotation);
                candidate.p=add(add(c,rotate(sub(base.p,c),axis,angle)),mul(velocity.slice(0,3),dt));
                candidate.u=unit(rotate(base.u,axis,angle));
                candidate.v=unit(sub(rotate(base.v,axis,angle),mul(candidate.u,dot(rotate(base.v,axis,angle),candidate.u))));
                const solved=correctLoop(candidate,config,mobility);stats.iterations+=solved.iterations;
                if(balanced){
                    // Account for loop correction as well as requested articulation. Rigid
                    // compensation preserves all joints; collision validation still follows.
                    const spin=columns.reduce((s,col,k)=>add(s,mul(col.omega,candidate.angles[k]-base.angles[k])),[0,0,0]);
                    const spinAngle=-length(spin),spinAxis=unit(spin),nextCenter=center(solved.bodies,config);
                    candidate.p=add(add(c,mul(velocity.slice(0,3),dt)),rotate(sub(candidate.p,nextCenter),spinAxis,spinAngle));
                    candidate.u=unit(rotate(candidate.u,spinAxis,spinAngle));candidate.v=unit(rotate(candidate.v,spinAxis,spinAngle));
                    solved.bodies=G.forward(candidate,config);
                }
                let motion=0;
                for(let i=0;i<config.count;i++)for(const a of [0,Math.PI/4,Math.PI/2])
                    motion=Math.max(motion,length(sub(G.worldPoint(solved.bodies[i],G.localPoint(a,r)),G.worldPoint(oldBodies[i],G.localPoint(a,r)))));
                // Small bounded motion plus an intermediate collision sample mitigates tunnelling.
                // Rejection is transactional: invalid trial transforms never reach the renderer.
                let ok=solved.ok && Number.isFinite(motion) && motion<config.tube*.2;
                if(!solved.ok)stats.closureRejected++;
                else if(!ok)stats.motionRejected++;
                if(ok){ok=G.collision(solved.bodies,config,true).penetration<=1e-9;if(!ok)stats.collisionRejected++;}
                if(ok){
                    const middle=copy(base);middle.p=mul(add(base.p,candidate.p),.5);
                    middle.u=unit(add(base.u,candidate.u));middle.v=unit(sub(add(base.v,candidate.v),mul(middle.u,dot(add(base.v,candidate.v),middle.u))));
                    middle.angles=base.angles.map((a,k)=>(a+candidate.angles[k])*.5);
                    ok=G.collision(G.forward(middle,config),config,true).penetration<=1e-9;
                    if(!ok)stats.midpointRejected++;
                }
                if(ok){
                    let tangent=0,near=false;
                    for(const contact of activeContacts){
                        if(contact.gap>.002*r)continue;near=true;
                        // Track old material witnesses in body i's frame, removing any
                        // whole-object rotation/translation from the sliding measurement.
                        const local=G.toLocal(oldBodies[contact.j],contact.b);
                        const before=G.toLocal(oldBodies[contact.i],contact.b);
                        const after=G.toLocal(solved.bodies[contact.i],G.worldPoint(solved.bodies[contact.j],local));
                        const n=[dot(contact.normal,oldBodies[contact.i].u),dot(contact.normal,oldBodies[contact.i].v),dot(contact.normal,oldBodies[contact.i].w)];
                        const delta=sub(after,before);tangent=Math.max(tangent,length(sub(delta,mul(n,dot(delta,n)))));
                    }
                    if(near){stats.contactSteps++;if(tangent>1e-6*r)stats.slidingSteps++;stats.tangentTravel+=tangent;}
                    state=candidate;bodies=solved.bodies;stats.accepted++;stats.maxMotion=motion;accepted=true;
                    if(attempt)velocity=velocity.map(v=>v*2**(-attempt));break;}
                stats.backtracks++;
            }
            if(!accepted){stats.rejected++;velocity.fill(0);}
        }
        function tick(){
            stats.clockTicks++;
            let error=0;for(const g of grabs.values())error=Math.max(error,length(sub(g.target,G.worldPoint(bodies[g.segment],g.local)))/config.radius);
            // Bounded extra relaxation work, not a larger unsafe integration step.
            // Every effort step retains closure, motion, endpoint and midpoint tests.
            // <=0.5R follows exactly the baseline arithmetic; at >=3R, at most 3
            // solver steps per fixed clock tick. This is kinematic response, not force.
            if(dragResponse==='adaptive'&&error>.5)effortCredit+=2*clamp((error-.5)/2.5,0,1);else effortCredit=0;
            const extra=Math.min(2,Math.floor(effortCredit+1e-12));effortCredit-=extra;
            solveStep();
            for(let i=0;i<extra;i++){solveStep();stats.extraSteps++;}
            // A held piece closes in on the finger by ever smaller steps. Below this one, all the
            // way that is left comes to less than half a pixel at the closest zoom.
            quiet=stats.maxMotion<5e-6*config.radius?quiet+1:0;
        }
        function advance(seconds){
            if(!Number.isFinite(seconds)||seconds<0)return 0;
            const time=Math.min(seconds,STEP*8);stats.droppedTime+=seconds-time;accumulator+=time;
            let steps=0;while(accumulator+1e-12>=STEP){tick();accumulator-=STEP;steps++;}
            return steps;
        }
        function snapshot(){return {version:1,config:{...config},state:copy(state)};}
        const act=fn=>(...args)=>{const result=fn(...args);quiet=0;changed();return result;};
        return {get config(){return config;},get feel(){return feel;},get dragResponse(){return dragResponse;},
            // For a tenth of a second nothing has moved, and nothing will by itself: no step or
            // picture is needed until changed().
            get resting(){return quiet*STEP>=.1;},
            setDragResponse:act(setDragResponse),setFeel:act(setFeel),setThickness:act(setThickness),setMode:act(setMode),
            grab:act(grab),target:act(target),release:act(release),releaseAll:act(releaseAll),reset:act(reset),
            grabs,stats,tick,advance,snapshot,get mode(){return mode;},
            get bodies(){return bodies;},get state(){return copy(state);},
            diagnostics:()=>({...G.metrics(bodies,config),...stats,activeGrabs:grabs.size,maxSpeed:Math.max(...velocity.map(Math.abs))})};
    }
    global.TangleSimulation={FEEL_PRESETS,projectContactVelocity,create,configuration,initial,validateState,projectClosedState,STEP,POSITION_TOLERANCE,AXIS_TOLERANCE};
})(typeof window === 'undefined' ? globalThis : window);
