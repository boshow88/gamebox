/** Versioned initial-shape generation. Detached states; no DOM or active simulation. */
(function(global){
    'use strict';
    const G=global.TangleGeometry,S=global.TangleSimulation,VERSION=2;
    const clone=x=>JSON.parse(JSON.stringify(x));
    function random(seed){let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
    function validate(record){
        if(!record||![1,VERSION].includes(record.generatorVersion)||!Number.isInteger(record.seed)||record.seed<0||record.seed>0xffffffff||
            !['baseline','coiled','extended','freeform'].includes(record.category))throw new RangeError('Unsupported shape record.');
        const config=S.configuration(record.config),geometry=S.validateState(record.state,config);
        return {config,geometry};
    }
    function quality(state,config){
        const bodies=G.forward(state,config),points=bodies.map(b=>G.worldPoint(b,G.localPoint(Math.PI/4,config.radius)));
        const center=G.mul(points.reduce(G.add,[0,0,0]),1/points.length),q=points.map(p=>G.sub(p,center));
        const matrix=[0,1,2].map(i=>[0,1,2].map(j=>q.reduce((sum,p)=>sum+p[i]*p[j],0)/q.length));
        for(let sweep=0;sweep<12;sweep++)for(const [i,j] of [[0,1],[0,2],[1,2]]){
            const a=.5*Math.atan2(2*matrix[i][j],matrix[j][j]-matrix[i][i]),c=Math.cos(a),s=Math.sin(a);
            for(let k=0;k<3;k++){const x=matrix[k][i],y=matrix[k][j];matrix[k][i]=c*x-s*y;matrix[k][j]=s*x+c*y;}
            for(let k=0;k<3;k++){const x=matrix[i][k],y=matrix[j][k];matrix[i][k]=c*x-s*y;matrix[j][k]=s*x+c*y;}
        }
        const eigenvalues=[0,1,2].map(i=>Math.max(0,matrix[i][i])).sort((a,b)=>b-a),caps=G.capsules(bodies,config);
        let clearance=Infinity;
        for(let i=0;i<caps.length;i++)for(let j=i+2;j<caps.length;j++){
            if(config.topology==='closed'&&i===0&&j===caps.length-1)continue;
            for(let x=0;x<G.SLICES;x++)for(let y=0;y<G.SLICES;y++)clearance=Math.min(clearance,
                Math.sqrt(G.segmentDistance2(caps[i].points[x],caps[i].points[x+1],caps[j].points[y],caps[j].points[y+1]))-caps[i].r-caps[j].r);
        }
        return {clearance,spread:Math.sqrt(eigenvalues.reduce((a,b)=>a+b,0)),elongation:Math.sqrt(eigenvalues[0]/Math.max(1e-15,eigenvalues[1])),planarity:eigenvalues[2]/Math.max(1e-15,eigenvalues[0]),eigenvalues};
    }
    function record(config,state,category,seed,details={}){
        const result={generatorVersion:VERSION,seed,category,config:{...config},state:clone(state),details};
        validate(result);result.quality=quality(state,config);return result;
    }
    function reindex(source,root){
        validate(source);const n=source.config.count;if(source.config.topology!=='closed'||!Number.isInteger(root)||root<0||root>=n)throw new RangeError('Invalid closed-loop root.');
        const bodies=G.forward(source.state,source.config),ordered=Array.from({length:n},(_,i)=>bodies[(i+root)%n]),b=ordered[0];
        const state={p:b.p.slice(),u:b.u.slice(),v:b.v.slice(),angles:ordered.slice(0,-1).map((b,i)=>Math.atan2(G.dot(b.w,ordered[i+1].v),-G.dot(b.u,ordered[i+1].v)))};
        return record(source.config,state,source.category,source.seed,{...source.details,reindexedRoot:root});
    }
    function template(config,entry){
        const state={p:[0,0,0],u:[1,0,0],v:[0,1,0],angles:entry.angles.slice()};
        const bodies=G.forward(state,config),center=G.mul(bodies.reduce((sum,b)=>G.add(sum,G.worldPoint(b,G.localPoint(Math.PI/4,config.radius))),[0,0,0]),1/config.count);
        state.p=G.mul(center,-1);S.validateState(state,config);return state;
    }
    function coilQuality(state,config,segments){
        const bodies=G.forward(state,config),b=bodies[0],angle=state.angles.slice(0,segments-1).reduce((a,b)=>a+b,0)/(segments-1);
        const axis=G.unit(G.add(G.add(b.u,b.v),G.mul(b.w,1/Math.tan(angle/2)))),right=G.unit(G.cross(axis,b.u)),up=G.cross(axis,right);
        const points=Array.from({length:segments*8+1},(_,i)=>G.worldPoint(bodies[Math.min(segments-1,Math.floor(i/8))],G.localPoint(i===segments*8?Math.PI/2:(i%8)*Math.PI/16,config.radius)));
        const center=G.mul(points.reduce(G.add,[0,0,0]),1/points.length),q=points.map(p=>G.sub(p,center));
        const radii=q.map(p=>Math.hypot(G.dot(p,right),G.dot(p,up))),mean=radii.reduce((a,b)=>a+b,0)/radii.length;
        const phases=q.map(p=>Math.atan2(G.dot(p,up),G.dot(p,right))),axial=q.map(p=>G.dot(p,axis));
        let rotation=0;for(let i=1;i<phases.length;i++)rotation+=Math.atan2(Math.sin(phases[i]-phases[i-1]),Math.cos(phases[i]-phases[i-1]));
        const turns=Math.abs(rotation)/(2*Math.PI),height=Math.max(...axial)-Math.min(...axial);
        return {axis,turns,height,pitch:height/turns,meanRadius:mean,radialCV:Math.sqrt(radii.reduce((s,r)=>s+(r-mean)**2,0)/radii.length)/mean};
    }
    function base(options={}){
        const {category='baseline',seed=0,count=18,percent=100}=options;
        if(!Number.isInteger(seed)||seed<0||seed>0xffffffff||!Number.isFinite(percent)||percent<50||percent>250)throw new RangeError('Invalid seed or thickness.');
        const config=S.configuration({count,topology:'closed',tube:.18*percent/100});
        if(category==='baseline')return record(config,S.initial(config),category,seed);
        if(category==='extended'){
            const entries=global.TangleShapeTemplates.extended[count];if(!entries)throw new RangeError('No validated Extended template for this count.');
            const index=seed%entries.length,entry=entries[index];return record(config,template(config,entry),category,seed,{template:index,variant:entry.label});
        }
        if(category!=='coiled'||count!==18)throw new RangeError('This category/count is not supported by the generator.');
        // Explicit experimental opt-in only. Existing Coiled, Surprise and all
        // frozen Freeform seeds retain their previous template selection.
        if(options.candidate&&options.candidate!=='existing'){
            const entry=global.TangleShapeTemplates.coiledCandidates[options.candidate];
            if(!entry)throw new RangeError('Unknown Coiled candidate.');
            return record(config,template(config,entry),category,seed,{candidate:options.candidate,coilSegments:entry.coilSegments,returnSegments:count-entry.coilSegments});
        }
        // Keep version-1 walk starting points for Freeform reproducibility. Public
        // Coiled uses one deterministic strategy per thickness, never seed parity.
        const entries=options.legacyCoiled?global.TangleShapeTemplates.coiled:global.TangleShapeTemplates.coiledRefined;
        const index=options.legacyCoiled?seed%entries.length:entries.findIndex(x=>percent<=x.maxPercent),entry=entries[index];
        const result=record(config,template(config,entry),category,seed,{template:index,coilSegments:entry.coilSegments,returnSegments:count-entry.coilSegments,nominalTwist:entry.twist});
        result.quality.coil=coilQuality(result.state,config,entry.coilSegments);return result;
    }
    const COUNTS=Object.freeze([4,8,12,16,18,20,24,32]);
    function categories(count){return count===18?['coiled','extended','freeform']:COUNTS.includes(count)?count===4?['extended']:['extended','freeform']:[];}
    function* steps(options={}){
        if(options.generatorVersion!==undefined&&options.generatorVersion!==VERSION)throw new RangeError('Unsupported generator version.');
        const {seed=0,count=18,percent=100}=options;let {category='baseline'}=options;
        if(!Number.isInteger(seed)||seed<0||seed>0xffffffff||!Number.isFinite(percent)||percent<50||percent>250)throw new RangeError('Invalid seed or thickness.');
        const rng=random(seed);
        for(let i=0;i<4;i++)rng(); // Decorrelate the first choice for consecutive UI seeds.
        if(category==='surprise'){const choices=categories(count);if(!choices.length)throw new RangeError('Unsupported loop count.');category=choices[Math.floor(rng()*choices.length)];}
        if(category!=='freeform')return base({count,percent,seed,category,candidate:options.category==='coiled'?options.candidate:undefined});
        if(!categories(count).includes(category))throw new RangeError('Freeform is not supported for this count.');
        const startCategory=count===18&&rng()<.5&&percent<=175?'coiled':'extended',start=base({count,percent,seed,category:startCategory,legacyCoiled:true});
        let state=start.state,accepted=0;
        for(let attempt=0;attempt<160;attempt++){
            const proposal=clone(state);
            for(let j=0;j<3;j++)proposal.angles[Math.floor(rng()*proposal.angles.length)]+=(rng()-.5)*1.2;
            const projected=S.projectClosedState(proposal,start.config);
            if(projected.ok){try{S.validateState(projected.state,start.config);state=projected.state;accepted++;}catch(_){/* bounded rejection; keep the last valid state */}}
            if(attempt%4===3)yield {attempts:attempt+1,accepted};
        }
        if(accepted<8)throw new RangeError('Generation budget exhausted without enough valid moves.');
        return record(start.config,state,category,seed,{attempts:160,accepted,startCategory,startTemplate:start.details.template});
    }
    function generate(options){const iterator=steps(options);let next;do{next=iterator.next();}while(!next.done);return next.value;}
    function candidates(percent=100){
        return Object.keys(global.TangleShapeTemplates.coiledCandidates).filter(candidate=>{
            try{base({category:'coiled',percent,candidate});return true;}catch(_){return false;}
        });
    }
    function initialDefault(){const result=clone(global.TangleShapeTemplates.defaultFreeform);validate(result);return result;}
    global.TangleGenerator={VERSION,COUNTS,random,validate,quality,record,reindex,categories,steps,generate,coilQuality,candidates,initialDefault};
})(typeof window==='undefined'?globalThis:window);
