// I5.8a loader. Runs the 3D page's own generator and physics for any address, without
// WebGL, audio or a DOM. The gameplay scripts come from the page's <script> list of the
// working tree in which this tool runs, in page order, in one shared global scope (as in a
// browser). page.js loads the course folder in page order and rejects unknown folders.
//
// It also records which address parameters the loaded scripts actually read, and can test
// each one for effect by leaving it out (see audit()). Read only: nothing here edits the game.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {ROOT,PAGE,pageScripts}=require('../page.js');
const read=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
const sha=s=>crypto.createHash('sha1').update(s).digest('hex').slice(0,12);

// Address parameters that only change the picture (street seed, camera, colours, cat size, fps meter).
const RENDER_KEYS=new Set(['seed','eco','cat','fps','cam','bend','read','warn','canopy','color','look','bear','quiet','view','layout']);

let gitCache=null;
function version(){
    if(gitCache)return gitCache;
    const git=(...a)=>{try{return execFileSync('git',a,{cwd:ROOT,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{return null;}};
    const dirty=(git('status','--porcelain','--','games','js','tools/night-market')||'').split('\n').filter(Boolean);
    const scripts=pageScripts().filter(s=>s.role!=='render'&&s.role!=='stub');
    gitCache={commit:git('rev-parse','HEAD'),short:git('rev-parse','--short','HEAD'),branch:git('rev-parse','--abbrev-ref','HEAD'),
        dirty,root:ROOT,node:process.version,
        // The exact code that ran, even when uncommitted.
        gameplayHash:sha(scripts.map(s=>read(s.file)).join('\n')),
        scripts:scripts.map(s=>s.name+(s.tag?'@'+s.tag:''))};
    return gitCache;
}

// Parse a full page address, a bare query or 'a=1&b=2' into ordered [key,value] pairs.
function parseQuery(input){
    let q=String(input||'').trim();
    const i=q.indexOf('?');
    if(i>=0)q=q.slice(i+1);
    q=q.split('#')[0];
    return [...new URLSearchParams(q)];
}
const toQuery=pairs=>new URLSearchParams(pairs).toString();

const sourceCache=new Map();
function source(file){
    if(!sourceCache.has(file))sourceCache.set(file,read(file));
    return sourceCache.get(file);
}
// game.js keeps its internals private. Expose the few the tools need and replace the shell.
function gameSource(){
    let src=source('js/games/night-market/game.js');
    const hooks=[
        ['AC.whenParsed(init);',`
        shell={state:'playing',keyboard:{setEnabled(){}},pause(){},resume(){},isPlaying:()=>true,
            gameOver(r){window.onGameOver?.(r);}};
        window.probe={fillCourse,speedAt,phaseAt,checkpoint,addObstacle,addSnackLine,grounded};`,true],
        // Every eaten snack (and its value) for the pace log. Optional: older builds lack it.
        ['G.points += pts * G.heat;','window.onBite?.(s, magnet, pts * G.heat); $&',false],
    ];
    const missing=[];
    for(const [from,to,required] of hooks){
        if(!src.includes(from)){
            if(required)throw new Error('game.js changed: cannot find '+JSON.stringify(from));
            missing.push(from);continue;
        }
        src=src.replace(from,to);
    }
    return {src,missing};
}

// One fresh game. query: pairs or a string. Returns the debug handles plus load report.
function load(query){
    const pairs=Array.isArray(query)?query:parseQuery(query);
    const qs=toQuery(pairs);
    const reads=new Set();
    class WatchedParams extends URLSearchParams{
        get(k){reads.add(k);return super.get(k);}
        has(k){reads.add(k);return super.has(k);}
        getAll(k){reads.add(k);return super.getAll(k);}
    }
    const nodeStub={style:{},hasAttribute:()=>true,getContext:()=>({}),addEventListener(){},append(){},replaceChildren(){},
        querySelectorAll:()=>[],setAttribute(){},dataset:{},classList:{add(){},remove(){},toggle(){}}};
    const doc={
        // Option bars, camera tools and the trial row do not exist here, so no links are built.
        getElementById:id=>id==='stage'||id==='stage-pad'||['score','snacks','route','vouchers','build','overlay','choices'].includes(id)?{...nodeStub}:null,
        querySelectorAll:()=>[],querySelector:()=>null,createElement:()=>({...nodeStub}),body:{...nodeStub},
        addEventListener(){},documentElement:{...nodeStub}};
    // An ordinary global object: a contextified one makes every Math lookup ~20× slower.
    const sandbox=vm.createContext(vm.constants.DONT_CONTEXTIFY);
    Object.assign(sandbox,{
        document:doc,location:{search:qs?'?'+qs:'',href:'http://localhost/'+PAGE+(qs?'?'+qs:''),pathname:'/'+PAGE},
        URLSearchParams:WatchedParams,URL,matchMedia:()=>({matches:false,addEventListener(){}}),
        navigator:{maxTouchPoints:0},setTimeout:()=>0,clearTimeout(){},requestAnimationFrame:()=>0,
        getComputedStyle:()=>({getPropertyValue:()=>''}),console,devicePixelRatio:1,innerWidth:390,innerHeight:844,
        addEventListener(){},removeEventListener(){},
    });
    sandbox.window=sandbox;
    const ctx=sandbox;
    const scripts=pageScripts(),loaded=[],skipped=[],failed=[];
    const run=(code,file)=>vm.runInContext(code,ctx,{filename:file});
    for(const s of scripts){
        if(s.role==='render'){skipped.push(s.name);continue;}
        if(s.role==='stub'){
            if(s.file==='js/arcade.js'){
                const rng=sandbox.GameBoxCore.rng;
                sandbox.ArcadeCommon={audio:{isMuted:()=>true,unlock(){},tone(){},noise(){}},
                    i18n:{STRINGS:{en:{},zh:{}},t:()=>'',subscribe(){}},format:{score:String},rng,whenParsed(){}};
            }else sandbox.createMarketArt=()=>({});
            continue;
        }
        if(s.role==='game')continue;   // last, below
        try{run(source(s.file),s.file);loaded.push(s.name);}
        catch(e){
            if(s.role==='core')throw e;
            failed.push({name:s.name,error:String(e&&e.message||e)});
        }
    }
    const game=gameSource();
    run(game.src,'js/games/night-market/game.js');
    const D=sandbox.NightMarketDebug,P=sandbox.probe;
    if(!D||!P)throw new Error('game.js did not expose NightMarketDebug/probe');
    return {
        ...D,...P,G:D.G,CONFIG:D.CONFIG,course:sandbox.NightMarketCourse||null,window:sandbox,
        load:{query:qs,pairs,reads,loaded,skipped,failed,missingHooks:game.missing},
    };
}

// What the running game actually uses: tuned CONFIG and the course module's plain fields.
function effective(sim){
    const course={};
    const c=sim.course;
    if(c)for(const [k,v] of Object.entries(c.options))course[k]=k==='market'?!!v:v;
    return {config:JSON.parse(JSON.stringify(sim.CONFIG)),course:c?course:null};
}

// Lay out the road for `seconds` on the ideal clock (no runner, no dash or stumble) and
// return a hash, for telling two settings apart. Cheap: no physics.
function layoutHash(sim,seconds=90){
    const {G,CONFIG,resetRun,fillCourse,speedAt,checkpoint}=sim;
    resetRun();
    const obstacles=new Set(G.obstacles),snacks=new Set(G.snacks);
    for(let f=1;f<=seconds*60;f++){
        G.t+=1/60;G.speed=speedAt(G.t);G.dist+=G.speed/60;
        if(G.dist+CONFIG.drawFar>G.nextRowZ){fillCourse();G.obstacles.forEach(o=>obstacles.add(o));G.snacks.forEach(s=>snacks.add(s));}
        if(G.gate!==null&&G.dist>=G.gate){checkpoint();G.choices=null;}
    }
    const r=n=>Math.round(n*100)/100;
    return sha(JSON.stringify([[...obstacles].map(o=>[o.kind,o.lane,r(o.zMeet??o.z),r(o.len),o.ramp?1:0,o.gap?1:0]),
        [...snacks].map(s=>[s.lane,r(s.z),r(s.y),s.gold?1:0,s.kind==='boba'?1:0])]));
}

// For every parameter in the address: did a gameplay script read it, and does leaving it
// out change the tuned settings, the course fields or the first 90 s of road?
function audit(query,{seconds=90}={}){
    const pairs=Array.isArray(query)?query:parseQuery(query);
    const base=load(pairs);
    const eff=effective(base),hash=layoutHash(base,seconds);
    const sig=JSON.stringify(eff)+hash;
    const params=[];
    for(const [k,v] of pairs){
        const row={key:k,value:v};
        if(!base.load.reads.has(k))row.status=RENDER_KEYS.has(k)?'render-only':'unknown';
        else{
            const without=load(pairs.filter(([a])=>a!==k));
            const other=JSON.stringify(effective(without))+layoutHash(without,seconds);
            row.status=other===sig?'no-effect':'effective';
        }
        params.push(row);
    }
    const unread=[...base.load.reads].filter(k=>!pairs.some(([a])=>a===k)).sort();
    return {query:base.load.query,params,effective:eff,layout:hash,fingerprint:sha(sig),
        scripts:{loaded:base.load.loaded,failed:base.load.failed,skipped:base.load.skipped,missingHooks:base.load.missingHooks},
        defaultsUsed:unread};
}

module.exports={ROOT,PAGE,pageScripts,version,parseQuery,toQuery,load,effective,layoutHash,audit,RENDER_KEYS,sha};

if(require.main===module){
    const q=process.argv[2]||'pace=slow&course=chunks&dodge=soft&rhythm=split&roofs=flow&exits=snack&pillars=mix&hurdles=combo&trails=glide&seed=19&route=11';
    console.log(JSON.stringify({version:version(),audit:audit(q)},null,1));
}
