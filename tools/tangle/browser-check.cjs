// node tools/tangle/browser-check.cjs ? real Chrome/CDP, local files only.
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const devtoolsPort=require('../helpers/devtools-port.js');
const assert = require('node:assert/strict'), {spawn} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const root = path.resolve(__dirname, '..', '..'), pause = ms => new Promise(r => setTimeout(r, ms));
const missing = [], errors = [], external = [], reports = [];
function connect(url) {
    return new Promise((resolve,reject) => {
        const ws = new WebSocket(url), pending = new Map(), listeners = new Map(); let serial = 0;
        const opened = setTimeout(() => { ws.close(); reject(new Error('CDP connection timeout')); }, 10000);
        ws.addEventListener('error', reject);
        ws.addEventListener('message', e => {
            const msg = JSON.parse(String(e.data));
            if (msg.id) {
                const p = pending.get(msg.id); if (!p) return;
                pending.delete(msg.id); clearTimeout(p.timer);
                if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result);
            } else for (const fn of listeners.get(msg.method) || []) fn(msg.params);
        });
        ws.addEventListener('open', () => {
            clearTimeout(opened);
            resolve({send(method,params={}) { return new Promise((res,rej) => {
                const id = ++serial;
                // Name what was running, so a CI timeout says where it stuck.
                const timer = setTimeout(() => {pending.delete(id); rej(new Error('CDP timeout: '+method+(params.expression?' — '+String(params.expression).slice(0,160):'')));},15000);
                pending.set(id,{resolve:res,reject:rej,timer}); ws.send(JSON.stringify({id,method,params}));
            }); }, on(method,fn) {if(!listeners.has(method)) listeners.set(method,[]); listeners.get(method).push(fn);},
            close() { for(const p of pending.values()) {clearTimeout(p.timer);p.reject(new Error('CDP closed'));} pending.clear(); ws.close(); }});
        }, {once:true});
    });
}
(async () => {
    const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
    const live = process.argv.includes('--live');
    const server=http.createServer((req,res)=>{
        const pathname = new URL(req.url,'http://localhost').pathname;
        const file = pathname.replace(/^\/gamebox\//, '');
        const type = types[path.extname(file)];
        const allowed = file === 'favicon.svg' || /^(?:games|css|js|tools\/tangle)\/[\w./-]+$/.test(file);
        const asset = path.join(root, file);
        if (!allowed || !type || !fs.statSync(asset, { throwIfNoEntry: false })?.isFile()) {
            missing.push(pathname); res.writeHead(404); res.end(); return;
        }
        res.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(fs.readFileSync(asset));
    });
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    const base=live?'https://boshow88.github.io/gamebox/':`http://127.0.0.1:${server.address().port}/gamebox/`;
    const profile=fs.mkdtempSync(path.join(root,'.cache','tangle-restore-browser-'));
    let browser,cdp;
    try {
        browser=spawn(process.argv.slice(2).find(a=>!a.startsWith('--'))||'C:/Program Files/Google/Chrome/Application/chrome.exe',[
            '--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking',
            ...(process.argv.includes('--hardware')?[]:['--use-angle=swiftshader','--enable-unsafe-swiftshader']),'--remote-debugging-port=0',
            '--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'about:blank'],{windowsHide:true});
        let launchError; browser.on('error',e=>{launchError=e;});
        let stderr=''; browser.stderr.on('data',d=>{stderr=(stderr+d).slice(-2000);});
        const portFile=path.join(profile,'DevToolsActivePort'), deadline=Date.now()+20000;
        while(!devtoolsPort(portFile)&&Date.now()<deadline&&!launchError) await pause(50);
        if(launchError) throw launchError;
        assert.ok(devtoolsPort(portFile),'Chrome startup: '+stderr);
        const port=devtoolsPort(portFile)[0];
        const targets=await(await fetch(`http://127.0.0.1:${port}/json/list`,{signal:AbortSignal.timeout(5000)})).json();
        cdp=await connect(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
        await cdp.send('Page.addScriptToEvaluateOnNewDocument',{source: `window.glResources={buffers:0,programs:0,textures:0,framebuffers:0,renderbuffers:0};for(const [name,key,delta] of [['createBuffer','buffers',1],['deleteBuffer','buffers',-1],['createProgram','programs',1],['deleteProgram','programs',-1],['createTexture','textures',1],['deleteTexture','textures',-1],['createFramebuffer','framebuffers',1],['deleteFramebuffer','framebuffers',-1],['createRenderbuffer','renderbuffers',1],['deleteRenderbuffer','renderbuffers',-1]]){const fn=WebGLRenderingContext.prototype[name];WebGLRenderingContext.prototype[name]=function(...args){const result=fn.apply(this,args);if(delta<0?args[0]:result)glResources[key]+=delta;return result;};}`});
        await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Network.enable');
        // Local pages keep the real collector (disabled on localhost). For a live
        // smoke check, skip its startup so synthetic runs don't write production stats.
        if (live) {
            await cdp.send('Fetch.enable', { patterns: [{ urlPattern: base + 'js/site-analytics.js', requestStage: 'Request' }] });
            cdp.on('Fetch.requestPaused', p => {
                cdp.send('Fetch.fulfillRequest', {
                    requestId: p.requestId, responseCode: 200,
                    responseHeaders: [{ name: 'Content-Type', value: 'text/javascript' }],
                    body: Buffer.from('/* Analytics disabled during the smoke check. */').toString('base64'),
                }).catch(error => errors.push(error.message));
            });
        }
        cdp.on('Runtime.exceptionThrown',p=>errors.push(p.exceptionDetails.exception?.description||p.exceptionDetails.text));
        cdp.on('Runtime.consoleAPICalled',p=>{if(p.type==='error')errors.push(p.args.map(a=>a.value||a.description).join(' '));});
        cdp.on('Network.requestWillBeSent',p=>{if(/^https?:/.test(p.request.url)&&!p.request.url.startsWith(base))external.push(p.request.url);});
        const evaluate=async expression=>{
            const r=await cdp.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
            if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
            return r.result.value;
        };
        const wait=async expression=>{const end=Date.now()+10000;while(Date.now()<end){if(await evaluate(expression))return;await pause(50);}throw new Error('Wait failed: '+expression);};
        const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
        const resize=async(width,height,mobile=false)=>{
            await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
            await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:10});
        };
        const open=async url=>{
            await cdp.send('Page.navigate',{url});
            try{await wait('!!window.TanglePrototype && TanglePrototype.diagnostics().steps > 2');}catch(error){throw new Error(error.message+' '+JSON.stringify(errors));}
            assert.equal(await evaluate('document.getElementById("fatal-error").hidden'),true);
        };
        const layout=async()=>{
            const l=await evaluate(`(()=>{const c=document.querySelector('canvas'),r=c.getBoundingClientRect(),m=document.querySelector('#grab-markers').getBoundingClientRect();return {overflow:document.documentElement.scrollWidth-innerWidth,width:r.width,height:r.height,aligned:r.x===m.x&&r.y===m.y&&r.width===m.width&&r.height===m.height,touch:getComputedStyle(c).touchAction};})()`);
            assert.ok(l.overflow<=1,JSON.stringify(l));assert.ok(l.width>=300&&l.height>=280,JSON.stringify(l));assert.equal(l.aligned,true);assert.equal(l.touch,'none');
        };
        const shot=async name=>fs.writeFileSync(path.join(root,'.cache',`tangle-experiment-${name}.png`),Buffer.from((await cdp.send('Page.captureScreenshot',{format:'png'})).data,'base64'));
        const pickPoints=async count=>{
            const pts=await evaluate(`(()=>{const out=[],used=new Set(),r=document.querySelector('canvas').getBoundingClientRect();for(const angle of [4,2,6,1,3,5,7].map(x=>Math.PI*x/16))for(let i=0;i<18;i++){if(used.has(i))continue;const p=TanglePrototype.project(i,angle),h=TanglePrototype.pick(p.x,p.y);if(h&&h.segment===i&&p.x>10&&p.x<r.width-10&&p.y>70&&p.y<r.height-60&&out.every(q=>Math.hypot(q.x-r.left-p.x,q.y-r.top-p.y)>12)){out.push({x:r.left+p.x,y:r.top+p.y});used.add(i);}}return out;})()`);
            assert.ok(pts.length>=count,'Visible grab points '+pts.length);return pts.slice(0,count);
        };
        if(process.argv.includes('--visual-review')){
            await require('./appearance-review.cjs')({assert,evaluate,resize,open,base,shot,errors,missing});return;
        }
        if(process.argv.includes('--render-cost')){
            await resize(1280,900);await open(base+'games/tangle.html');
            await require('./render-cost.cjs')(evaluate);return;
        }
        if(process.argv.includes('--appearance')){
            await require('./appearance-browser.cjs')({assert,evaluate,resize,open,base,layout,click,shot,pickPoints,cdp,pause,errors,missing,external});return;
        }
        if(!process.argv.includes('--coiled-preview')&&!process.argv.includes('--legacy-ui')){
            await require('./release-browser.cjs')({assert,evaluate,resize,open,base,layout,click,shot,pickPoints,cdp,pause,errors,missing,external});return;
        }
        if(process.argv.includes('--coiled-preview')){
            await resize(1280,900);await cdp.send('Page.navigate',{url:base+'tools/tangle/coiled-preview.html'});await wait('window.coiledReviewReady');
            if(process.argv.includes('--research')){
                const entries=JSON.parse(fs.readFileSync(path.join(root,'.cache/coiled-polished.json'),'utf8')).output.map(x=>({...x,id:'trial-'+x.seedTrial,label:'Polished '+x.seedTrial+' · '+x.coilSegments+' + '+(18-x.coilSegments)}));
                await evaluate('renderCoiledReview('+JSON.stringify(entries)+')');
            }
            if(process.argv.includes('--constructive-research')){
                const closed=JSON.parse(fs.readFileSync(path.join(root,'.cache/constructive-preserved.json'),'utf8')).output;
                const entries=closed.map(x=>({id:'constructive-'+x.coil+'-'+x.level,label:'Constructive '+x.coil+' + '+(18-x.coil)+' / '+x.level+' (research)',coilSegments:x.coil,angles:x.state.angles,changedJoints:x.quality.changedJoints}));
                await evaluate('renderCoiledReview('+JSON.stringify(entries)+')');
            }
            if(process.argv.includes('--reference')){
                // Optional locally downloaded official photo. It is never a runtime
                // dependency and never committed; photo scale is explicitly unknown.
                const data='data:image/png;base64,'+fs.readFileSync(path.join(root,'.cache/tangle-reference-0.png')).toString('base64');
                await evaluate(`(async()=>{const section=document.createElement('section');section.className='row';section.id='reference-comparison';section.innerHTML='<h2>Official reference vs candidates / 官方照片與候選</h2><p>Photo: Tangle Creations Classic Jr. · Uncalibrated camera and scale. Simulator panels all retain 46.875 px/R. This is a silhouette comparison, not metrology. / 照片比例未校準；模型比例相同，僅比較輪廓。</p>';const views=document.createElement('div');views.className='views';const f=document.createElement('figure');f.className='view';const caption=document.createElement('figcaption');caption.textContent='Official Classic Jr. / 官方照片';const img=new Image();img.width=300;img.height=300;img.style.objectFit='contain';const loaded=new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;});img.src=${JSON.stringify(data)};f.append(caption,img);views.append(f);for(const [id,label] of [['existing','13 + 5'],['return3','15 + 3'],['return4','14 + 4']]){const figure=document.querySelector('#'+id+' .view').cloneNode(true);figure.querySelector('figcaption').textContent=label+' · front';views.append(figure);}section.append(views);document.querySelector('#gallery').prepend(section);await loaded;})()`);
            }
            const dimensions=await evaluate('({height:document.documentElement.scrollHeight,rows:[...document.querySelectorAll(".row")].map(x=>({id:x.id,y:x.getBoundingClientRect().y,height:x.getBoundingClientRect().height}))})');
            for(const row of dimensions.rows){const screenshot=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:row.y,width:1280,height:Math.ceil(row.height),scale:1}});fs.writeFileSync(path.join(root,'.cache','coiled-'+row.id+'.png'),Buffer.from(screenshot.data,'base64'));}
            await resize(1280,dimensions.height);await shot('coiled-comparison');
            assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);assert.deepEqual(external,[]);
            fs.writeFileSync(path.join(root,'.cache/coiled-preview-report.json'),JSON.stringify(await evaluate('coiledReviewReport'),null,2));
            const fullGeometry=await evaluate('JSON.stringify(coiledReviewReport)');
            for(const part of ['helix','return']){
                await evaluate(`document.querySelector('#view-part').value='${part}';document.querySelector('#view-part').dispatchEvent(new Event('change'))`);
                assert.equal(await evaluate('JSON.stringify(coiledReviewReport)'),fullGeometry);
                const rows=await evaluate(`[...document.querySelectorAll('.row')].filter(x=>['existing','return3','constructive13','constructive14'].includes(x.id)).map(x=>({id:x.id,y:x.getBoundingClientRect().y,height:x.getBoundingClientRect().height}))`);
                for(const row of rows){const screenshot=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:row.y,width:1280,height:Math.ceil(row.height),scale:1}});fs.writeFileSync(path.join(root,'.cache','coiled-'+row.id+'-'+part+'.png'),Buffer.from(screenshot.data,'base64'));}
            }
            await evaluate(`document.querySelector('#view-part').value='full';renderCoiledReview()`);
            for(const percent of [60,150,175]){
                const report=await evaluate(`document.querySelector('#thickness').value=${percent};renderCoiledReview();coiledReviewReport`);
                for(const id of ['return3','return4','constructive13','constructive14','open-13','open-14','open-15','open-16'])assert.equal(report.find(x=>x.id===id).valid,percent===60);
            }
            await cdp.send('Page.navigate',{url:pathToFileURL(path.join(root,'tools/tangle/coiled-preview.html')).href});await wait('window.coiledReviewReady');
            assert.equal(await evaluate('coiledReviewReport.filter(x=>x.valid).length'),await evaluate('3+Object.keys(TangleShapeTemplates.coiledCandidates).length+TangleConstructiveResearch.open.length'));
            assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);assert.deepEqual(external,[]);
            console.log(JSON.stringify({passed:true,rows:dimensions.rows.map(x=>x.id),errors,missing,external}));return;
        }
        await resize(1280,900);await open(base+'games/tangle.html');await layout();
        assert.equal(await evaluate('TanglePrototype.diagnostics().dragResponse'),'adaptive');
        assert.equal(await evaluate(`(()=>{const before=JSON.stringify(TanglePrototype.snapshot());for(const value of ['baseline','adaptive']){document.querySelector('#drag-response').value=value;document.querySelector('#drag-response').dispatchEvent(new Event('change'));if(TanglePrototype.diagnostics().dragResponse!==value)throw Error('Response mismatch');}return before===JSON.stringify(TanglePrototype.snapshot());})()`),true);
        const generate=async(category,seed=0,count=18)=>{
            await evaluate(`document.querySelector('#shape-category').value='${category}';document.querySelector('#shape-seed').value=${seed};document.querySelector('#segment-count').value=${count};document.querySelector('#topology').value='closed';document.querySelector('#setup-form').requestSubmit()`);
            await evaluate(`new Promise((resolve,reject)=>{let n=0;function poll(){if(!TanglePrototype.diagnostics().generating)return resolve();if(++n>300)return reject(Error('Generation timeout'));setTimeout(poll,20);}poll();})`);
            assert.equal(await evaluate('document.querySelector("#shape-status").textContent'),'');
            assert.equal(await evaluate('TanglePrototype.snapshot().config.count'),count);
        };
        const resources=await evaluate('JSON.stringify(glResources)');
        for(const [category,seed] of [['coiled',0],['coiled',1],['extended',0],['extended',1],['freeform',5],['surprise',27]]){
            await generate(category,seed);await shot('generator-'+category+'-'+seed);
            const saved=await evaluate('JSON.stringify(TanglePrototype.snapshot())');await click('#reset');assert.equal(await evaluate('JSON.stringify(TanglePrototype.snapshot())'),saved);
            await generate(category,seed);assert.equal(await evaluate('JSON.stringify(TanglePrototype.snapshot())'),saved);
        }
        await generate('freeform',5);const freeform=await evaluate('JSON.stringify(TanglePrototype.snapshot())');
        await click('#shuffle-shape');await evaluate(`new Promise(resolve=>{function poll(){if(!TanglePrototype.diagnostics().generating)resolve();else setTimeout(poll,20);}poll();})`);
        assert.notEqual(await evaluate('JSON.stringify(TanglePrototype.snapshot())'),freeform);
        const beforeCancel=await evaluate('JSON.stringify(TanglePrototype.snapshot())');
        await evaluate(`document.querySelector('#shuffle-shape').click();document.querySelector('#cancel-shape').click()`);await pause(100);
        assert.equal(await evaluate('JSON.stringify(TanglePrototype.snapshot())'),beforeCancel);
        await evaluate(`document.querySelector('#segment-count').value=10;document.querySelector('#setup-form').requestSubmit()`);
        assert.equal(await evaluate('JSON.stringify(TanglePrototype.snapshot())'),beforeCancel);assert.ok(await evaluate('document.querySelector("#shape-status").textContent.length>0'));
        for(const count of [4,8,12,16,20,24,32])await generate('extended',0,count);
        assert.equal(await evaluate('JSON.stringify(glResources)'),resources);
        await resize(390,844,true);await generate('coiled',0);await layout();
        assert.equal(await evaluate('document.querySelector("#shuffle-shape").disabled'),true);
        const thinCoil=await evaluate('JSON.stringify(TanglePrototype.snapshot())');
        await evaluate(`document.querySelector('#tube-thickness').value=175;document.querySelector('#tube-thickness').dispatchEvent(new Event('change'))`);
        assert.equal(await evaluate('JSON.stringify(TanglePrototype.snapshot())'),thinCoil);
        assert.ok(await evaluate('document.querySelector("#thickness-error").textContent.length>0'));
        await generate('baseline',0);
        await evaluate(`document.querySelector('#tube-thickness').value=175;document.querySelector('#tube-thickness').dispatchEvent(new Event('change'))`);
        await generate('coiled',0);
        assert.equal(await evaluate('TanglePrototype.snapshot().config.tube'),.315);
        const generatedTouches=(await pickPoints(5)).map((p,i)=>({...p,id:i+1,radiusX:3,radiusY:3,force:1}));
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:generatedTouches});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:generatedTouches.map(p=>({...p,x:p.x+6,y:p.y+5}))});await pause(100);
        assert.equal(await evaluate('TanglePrototype.diagnostics().activeGrabs'),5);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await click('#reset');
        assert.equal(await evaluate('JSON.stringify(TanglePrototype.snapshot().state)===JSON.stringify(TanglePrototype.shape().state)'),true);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:generatedTouches});
        await generate('extended',1);assert.equal(await evaluate('TanglePrototype.diagnostics().pointers'),0);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await evaluate(`document.querySelector('#topology').value='open';document.querySelector('#segment-count').value=18;document.querySelector('#setup-form').requestSubmit()`);
        assert.equal(await evaluate('TanglePrototype.snapshot().config.topology'),'open');
        await generate('freeform',5);assert.equal(await evaluate('TanglePrototype.snapshot().config.topology'),'closed');
        reports.push('Generator: categories, previews, seeds, Shuffle/Reset, cancel/failure atomicity, all supported counts, stable GPU objects, native five-touch coiled input');
        await evaluate(`document.querySelector('#tube-thickness').value=100;document.querySelector('#tube-thickness').dispatchEvent(new Event('change'))`);
        for(const candidate of ['return3','return4','constructive13','constructive14']){
            await evaluate(`document.querySelector('#coiled-candidate').value='${candidate}'`);await generate('coiled');
            assert.equal(await evaluate('TanglePrototype.shape().details.candidate'),candidate);
            for(const [lang,fragment] of [['en',candidate.startsWith('constructive')?'Constructive':'Previous'],['zh',candidate.startsWith('constructive')?'構造式候選':'前期候選']]){
                await click('[data-lang="'+lang+'"]');
                assert.ok(await evaluate(`document.querySelector('#coiled-candidate').selectedOptions[0].textContent.includes('${fragment}')`));
                assert.ok(await evaluate(`document.querySelector('#shape-current').textContent.includes('${fragment}')`));
            }
            const seed=await evaluate('JSON.stringify(TanglePrototype.snapshot())');
            for(const [width,height] of [[320,640],[390,844],[844,390],[768,1024]]){
                await resize(width,height,true);await evaluate(`document.querySelector('.settings').open=true;window.scrollTo(0,0)`);await layout();
            }
            await resize(390,844,true);await evaluate(`document.querySelector('.settings').open=false;window.scrollTo(0,0)`);await layout();
            // The unchanged default camera looks partly down the coil. Orbit via
            // the existing control to expose five distinct surfaces, like a player.
            await evaluate(`for(let i=0;i<8;i++)document.querySelector('canvas').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp'}))`);
            await shot('candidate-'+candidate+'-touch');
            for(const response of ['baseline','adaptive']){
                await evaluate(`document.querySelector('#drag-response').value='${response}';document.querySelector('#drag-response').dispatchEvent(new Event('change'))`);
                assert.equal(await evaluate('TanglePrototype.diagnostics().dragResponse'),response);
                const touches=(await pickPoints(5)).map((p,i)=>({...p,id:i+1,radiusX:3,radiusY:3,force:1}));
                await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:touches});
                assert.equal(await evaluate('TanglePrototype.diagnostics().activeGrabs'),5);
                for(let k=1;k<=5;k++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:touches.map((p,i)=>({...p,x:p.x+(i%2?-1:1)*k*3,y:p.y+k}))});await pause(30);}
                assert.notEqual(await evaluate('JSON.stringify(TanglePrototype.snapshot())'),seed);
                await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await click('#reset');
                assert.equal(await evaluate('JSON.stringify(TanglePrototype.snapshot())'),seed);
            }
            for(const value of [60,100])await evaluate(`document.querySelector('#tube-thickness').value=${value};document.querySelector('#tube-thickness').dispatchEvent(new Event('change'))`);
            assert.equal(await evaluate('JSON.stringify(TanglePrototype.snapshot())'),seed);
            await evaluate(`document.querySelector('#tube-thickness').value=150;document.querySelector('#tube-thickness').dispatchEvent(new Event('change'))`);
            assert.equal(await evaluate('JSON.stringify(TanglePrototype.snapshot())'),seed);
            assert.ok(await evaluate('document.querySelector("#thickness-error").textContent.length>0'));
            const held=(await pickPoints(1)).map(p=>({...p,id:1,radiusX:3,radiusY:3,force:1}));
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:held});assert.equal(await evaluate('TanglePrototype.diagnostics().activeGrabs'),1);await generate('coiled');
            assert.equal(await evaluate('TanglePrototype.diagnostics().pointers'),0);
            await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        }
        await generate('baseline');await evaluate(`document.querySelector('#tube-thickness').value=175;document.querySelector('#tube-thickness').dispatchEvent(new Event('change'))`);
        assert.equal(await evaluate(`document.querySelector('#coiled-candidate').value`),'existing');
        assert.equal(await evaluate(`[...document.querySelector('#coiled-candidate').options].filter(o=>!o.hidden&&!o.disabled).map(o=>o.value).join()`),'existing');
        assert.equal(await evaluate('JSON.stringify(glResources)'),resources);
        reports.push('Four Coiled research candidates: EN/zh labels, five native moving touches with Standard/Responsive drag, switch clears holds, exact Reset, 60/100 transitions, 150 rejection, 175 hides invalid choices, expanded-panel layouts at 320/390/844/768 widths, stable GPU resources');
        await resize(1280,900);await open(base+'games/tangle.html');await layout();
        assert.equal(await evaluate('TanglePrototype.diagnostics().mode'),'sliding');
        assert.equal(await evaluate('document.querySelector("#debug").open'),false);
        assert.equal(await evaluate('document.querySelector(".settings").open'),false);
        const feelChange=await evaluate(`(()=>{const before=JSON.stringify(TanglePrototype.snapshot());document.querySelector('#feel-preset').value='inspired';document.querySelector('#feel-preset').dispatchEvent(new Event('change'));const inspired=TanglePrototype.feel();document.querySelector('#feel-preset').value='comfort';document.querySelector('#feel-preset').dispatchEvent(new Event('change'));const comfort=TanglePrototype.feel();document.querySelector('#feel-preset').value='relaxed';document.querySelector('#feel-preset').dispatchEvent(new Event('change'));return {same:before===JSON.stringify(TanglePrototype.snapshot()),inspired,comfort,relaxed:TanglePrototype.feel()};})()`);
        assert.equal(feelChange.same,true);assert.deepEqual(feelChange.comfort,{resistance:.05,locality:.7,friction:.15});assert.deepEqual(feelChange.inspired,{resistance:.35,locality:.7,friction:.25});assert.deepEqual(feelChange.relaxed,{resistance:0,locality:0,friction:0});
        const thickness=await evaluate(`(()=>{const before=JSON.stringify(TanglePrototype.snapshot().state),camera=JSON.stringify(TanglePrototype.camera()),resources=JSON.stringify(glResources);for(let i=0;i<30;i++){const input=document.querySelector('#tube-thickness');input.value=[60,135,150,175,100][i%5];input.dispatchEvent(new Event('change'));if(Math.abs(TanglePrototype.snapshot().config.tube-.18*Number(input.value)/100)>1e-12)throw Error('Thickness mismatch');}return {samePose:before===JSON.stringify(TanglePrototype.snapshot().state),sameCamera:camera===JSON.stringify(TanglePrototype.camera()),stableResources:resources===JSON.stringify(glResources)};})()`);
        assert.deepEqual(thickness,{samePose:true,sameCamera:true,stableResources:true});
        const [p]=await pickPoints(1),before=await evaluate('JSON.stringify(TanglePrototype.snapshot().state)');
        await cdp.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...p});
        assert.equal(await evaluate('TanglePrototype.diagnostics().activeGrabs'),1);
        for(let i=1;i<=8;i++){await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,x:p.x+i*4,y:p.y+i*2});await pause(30);}
        await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,x:p.x+32,y:p.y+16});
        assert.equal(await evaluate('TanglePrototype.diagnostics().activeGrabs'),0);
        assert.notEqual(await evaluate('JSON.stringify(TanglePrototype.snapshot().state)'),before);
        await click('#reset');const [pin]=await pickPoints(1);
        await cdp.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,modifiers:8,...pin});
        await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,modifiers:8,...pin});
        assert.equal(await evaluate('TanglePrototype.diagnostics().activeGrabs'),1);await click('#release');
        assert.equal(await evaluate('TanglePrototype.diagnostics().activeGrabs'),0);
        const zoom=await evaluate('TanglePrototype.camera().zoom');await click('#zoom-in');assert.ok(await evaluate('TanglePrototype.camera().zoom')>zoom);await click('#fit-view');
        await click('[data-lang="zh"]');assert.equal(await evaluate('document.querySelector("#reset").textContent'),'重設');
        await click('[data-lang="en"]');assert.equal(await evaluate('document.querySelector("#reset").textContent'),'Reset');
        await shot('desktop');reports.push('Desktop: HTTP subpath, mouse drag, shift pin, release, zoom, EN/zh');
        await click('#reset');const [strongPoint]=await pickPoints(1);
        await cdp.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...strongPoint});
        await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,x:strongPoint.x+300,y:strongPoint.y+100});await pause(200);
        assert.ok(await evaluate('TanglePrototype.diagnostics().extraSteps>0'));
        assert.equal(await evaluate(`(()=>{const before=JSON.stringify(TanglePrototype.snapshot());document.querySelector('#drag-response').value='baseline';document.querySelector('#drag-response').dispatchEvent(new Event('change'));return before===JSON.stringify(TanglePrototype.snapshot())&&TanglePrototype.diagnostics().activeGrabs===0&&TanglePrototype.diagnostics().pointers===0;})()`),true);
        await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,...strongPoint});
        reports.push('Responsive drag: native large mouse target adds bounded solver steps; response switching preserves pose and clears pointers');
        for(const mode of ['legacy','reshape','move','sliding'])for(const [width,height] of [[390,844],[320,640],[844,390],[768,1024]]) {
            await resize(width,height,true);await open(base+'games/tangle.html');await layout();
            const same=await evaluate('JSON.stringify(TanglePrototype.snapshot())');
            await evaluate(`document.querySelector('#interaction-mode').value='${mode}';document.querySelector('#interaction-mode').dispatchEvent(new Event('change'))`);
            assert.equal(await evaluate('JSON.stringify(TanglePrototype.snapshot())'),same);
            assert.equal(await evaluate('TanglePrototype.diagnostics().mode'),mode);
            if(mode==='sliding')await evaluate(`document.querySelector('#feel-preset').value='comfort';document.querySelector('#feel-preset').dispatchEvent(new Event('change'));const input=document.querySelector('#tube-thickness');input.value=${width===320?150:175};input.dispatchEvent(new Event('change'));`);
            const points=(await pickPoints(5)).map((p,i)=>({...p,id:i+1,radiusX:3,radiusY:3,force:1}));
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
            assert.equal(await evaluate('TanglePrototype.diagnostics().activeGrabs'),5);
            await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points.map(p=>({...p,x:p.x+8,y:p.y+6}))});await pause(150);
            if(width===390){
                const timing=await evaluate(`new Promise(resolve=>{const times=[];let last;function frame(t){if(last)times.push(t-last);last=t;if(times.length<70)requestAnimationFrame(frame);else{const sorted=times.slice(10).sort((a,b)=>a-b);resolve({median:sorted[30],p95:sorted[57],stepMs:TanglePrototype.diagnostics().stepTime});}}requestAnimationFrame(frame);})`);
                reports.push(mode+' software WebGL frame timing: '+JSON.stringify(timing));
            }
            await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            assert.equal(await evaluate('TanglePrototype.diagnostics().activeGrabs'),0);
            if(width===390){
                const ten=points.concat(points.map(p=>({...p,id:p.id+5,x:p.x+1,y:p.y+1})));
                await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:ten});
                assert.equal(await evaluate('TanglePrototype.diagnostics().activeGrabs'),10);
                const heldShape=await evaluate('JSON.stringify(TanglePrototype.snapshot())');
                // Switching while held releases every pointer and preserves the exact pose.
                assert.equal(await evaluate(`(()=>{const before=JSON.stringify(TanglePrototype.snapshot());document.querySelector('#interaction-mode').dispatchEvent(new Event('change'));return JSON.stringify(TanglePrototype.snapshot())===before&&TanglePrototype.diagnostics().activeGrabs===0&&TanglePrototype.diagnostics().pointers===0;})()`),true);
                await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            }
            const d=await evaluate('TanglePrototype.diagnostics()');assert.ok(d.positionError<1e-6&&d.axisError<1e-6&&d.penetration<=1e-9);
            if(width===390)await shot('mobile-'+mode);
            await click('[data-lang="zh"]');
            assert.deepEqual(await evaluate("Object.keys(ArcadeCommon.i18n.STRINGS.en).filter(k=>k.startsWith('tg')&&!(k in ArcadeCommon.i18n.STRINGS.zh))"),[]);
            await evaluate(`document.querySelector('#help').open=true;document.querySelector('.settings').open=true;document.querySelector('#debug').open=true`);
            await layout();reports.push(`${mode} ${width}x${height}: five native CDP touches, release, layout, expanded panels in zh`);
        }
        await evaluate(`document.querySelector('#topology').value='open';document.querySelector('#segment-count').value='36';document.querySelector('#setup-form').requestSubmit()`);
        assert.equal(await evaluate('TanglePrototype.snapshot().config.count'),36);
        await evaluate(`document.querySelector('#topology').value='closed';document.querySelector('#setup-form').requestSubmit()`);
        assert.equal(await evaluate('TanglePrototype.snapshot().config.topology'),'open');
        assert.ok(await evaluate('document.querySelector("#shape-status").textContent.length>0'));
        await click('#show-markers');assert.equal(await evaluate('document.querySelector("#grab-markers").hasAttribute("hidden")'),true);
        await click('#show-markers');
        await evaluate(`document.querySelector('#interaction-mode').value='sliding';document.querySelector('#interaction-mode').dispatchEvent(new Event('change'));`);
        await resize(390,844,true);await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
        for(const action of ['cancel','blur','escape','reset','pagehide']){
            await open(base+'games/tangle.html');
            await evaluate(`document.querySelector('#interaction-mode').value='sliding';document.querySelector('#interaction-mode').dispatchEvent(new Event('change'));`);
            await click('#reset');const [point]=await pickPoints(1);
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:1,radiusX:3,radiusY:3,force:1}]});
            await pause(30);
            assert.equal(await evaluate('TanglePrototype.diagnostics().activeGrabs'),1,action+' '+JSON.stringify({point,details:await evaluate(`({hit:document.elementFromPoint(${point.x},${point.y})?.outerHTML.slice(0,200),inner:[innerWidth,innerHeight],scroll:scrollY,diag:TanglePrototype.diagnostics()})`)}));
            if(action==='cancel')await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
            if(action==='blur')await evaluate('window.dispatchEvent(new Event("blur"))');
            if(action==='escape')await evaluate('window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))');
            if(action==='reset')await click('#reset');
            if(action==='pagehide')await evaluate('window.dispatchEvent(new PageTransitionEvent("pagehide",{persisted:true}));window.dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true}))');
            assert.equal(await evaluate('TanglePrototype.diagnostics().activeGrabs'),0);
            assert.equal(await evaluate('TanglePrototype.diagnostics().pointers'),0);
            if(action!=='cancel')await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        }
        reports.push('Sliding pointer cleanup: native cancel; synthetic blur, Escape, persisted pagehide/pageshow; Reset');
        await resize(1280,900);await open(pathToFileURL(path.join(root,'games/tangle.html')).href);await layout();
        assert.equal(await evaluate('TanglePrototype.snapshot().config.count'),18);
        reports.push('36-segment configuration, unsupported loop rejection, direct file:// load');
        const contactCPU=await evaluate(`(()=>{const reports=[];for(const mode of ['relaxed','inspired']){const s=TangleSimulation.create();s.setMode('sliding');s.setFeel(TangleSimulation.FEEL_PRESETS[mode]);const G=TangleGeometry,local=G.localPoint(Math.PI/4),p=G.worldPoint(s.bodies[5],local);s.grab(0,5,local,p);let ms=0;for(let k=0;k<1200;k++){s.target(0,G.add(p,[Math.sin(k*.015),(1-Math.cos(k*.015))*.5,0]));const start=performance.now();s.tick();ms+=performance.now()-start;}reports.push({mode,msPerStep:ms/1200,diagnostics:s.diagnostics()});}return reports;})()`);
        assert.ok(contactCPU[1].diagnostics.slidingSteps>100);
        for(const r of contactCPU)assert.ok(r.diagnostics.positionError<1e-6&&r.diagnostics.penetration<=1e-9);
        reports.push('Chrome isolated contact workload CPU: '+JSON.stringify(contactCPU));
        assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);assert.deepEqual(external,[]);
        const result={passed:true,reports,errors,missing,external};
        fs.writeFileSync(path.join(root,'.cache','tangle-experiment-results.json'),JSON.stringify(result,null,2));
        console.log(JSON.stringify(result,null,2));
    } finally {
        if(cdp){try{await cdp.send('Browser.close');}catch(_){}cdp.close();}
        if(browser&&browser.exitCode===null)browser.kill();
        await new Promise(r=>server.close(r));
    }
})().catch(e=>{console.error(e);process.exitCode=1;});
