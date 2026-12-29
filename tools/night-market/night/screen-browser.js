'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {withBrowser}=require('../traffic/light-page');
const {entryQuery}=require('./run');
const {IPHONE}=require('../perf/lib');
const out=require('./output')+'/shots';
withBrowser(process.argv[2]||'/usr/bin/google-chrome',async p=>{
    const {open,run,send}=p;
    const wait=expr=>p.until(expr);
    const base=p.base+'/games/night-market.html';
    const rect=id=>run('document.querySelector('+JSON.stringify(id)+').getBoundingClientRect().toJSON()');
    async function tap(id){
        const r=await rect(id),x=r.x+r.width/2,y=r.y+r.height/2;
        for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
    }
    const shot=async name=>fs.writeFileSync(out+'/'+name+'.jpg',Buffer.from((await send('Page.captureScreenshot',{format:'jpeg',quality:85})).data,'base64'));
    async function checkWarning(){
        const measure=()=>run(`(()=>{
            const {G,render}=NightMarketDebug, canvas=document.querySelector('#stage');
            const ctx=canvas.getContext('2d'), bounds=canvas.getBoundingClientRect();
            const bottom=Math.max(...Array.from(document.querySelectorAll('.hud,.control-row,#run-clock,#practice-tag'),
                el=>el.getBoundingClientRect().bottom));
            const saved={chase:G.chase,flash:G.flash,popups:G.popups};
            Object.assign(G,{chase:4,flash:0,popups:[]});
            render();
            const {height:h,width:w}=canvas;
            const alpha=y=>ctx.getImageData(0,y,1,1).data[3];
            const corners=[alpha(0),alpha(h-1)];
            const col=ctx.getImageData(w/2,0,1,h).data;
            let y=0;
            while(y<h && col[4*y+3]<240)y++;
            Object.assign(G,saved);render();
            return {corners,bar:bounds.top+y*bounds.height/h,bottom,top:bounds.top,height:bounds.height};
        })()`);
        // The game places the bar a frame after the row above it has moved.
        let result;
        await p.until(async()=>{
            result=await measure();
            return result.corners.every(a=>a>0) && result.bar>result.bottom && result.bar<result.bottom+20;
        },'the warning covers the corners and its bar sits just under the top row',{describe:()=>result});
    }
    const inFull="document.querySelector('.game-shell').classList.contains('expanded')";
    const home=base+'?lab=live&home=1';
    async function checkHome(route){
        assert(await run('nightEntry.home && NightMarketCourse.lab.live && !NightMarketCourse.lab.short'));
        assert.deepEqual(await run('Object.fromEntries(new URLSearchParams(NightPlayer.search))'),
            Object.fromEntries(new URLSearchParams(entryQuery(route))));
    }
    await open(home+'&route=343',390,844);
    // The full run waits for the player (no auto-start since 2026-12-21).
    await wait("!document.documentElement.classList.contains('nm-loading') && window.NightMarketDebug?.shell?.state==='idle'");
    await checkHome(343);
    await run("NightMarketDebug.shell.start();true");
    await wait("window.NightMarketDebug?.shell?.state==='playing'");
    await shot('before-full');
    await run("document.querySelector('.game-shell').requestFullscreen=()=>Promise.reject(new Error('not available'))");
    await tap('#screen-btn');await wait(inFull);
    assert(await run('!document.fullscreenElement'));
    for(const [width,height] of [[390,844],[320,568],[360,640],[393,721],[430,932],[768,1024],[844,390],[568,320],[1024,768]]){
        await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
        await p.wait(100);
        const r=await rect('#stage'),pad=await rect('#stage-pad');
        console.log(width,height,r.width,r.height,pad.height);
        await shot('full-'+width);
        await checkWarning();
        assert(Math.abs(pad.height-r.height)<1 && r.left>=-.1 && r.top>=-.1 && r.bottom<=height+.1);
        assert(Math.abs(r.width-Math.min(pad.height/1.5,pad.width))<1);
        for(const id of ['#screen-btn','#pause-btn','#sound-toggle']){
            const b=await rect(id);
            assert(b.width>=36 && b.height>=36 && b.left>=0 && b.right<=width && b.top>=0 && b.bottom<=height);
        }
        const x=pad.left+pad.width*.15,y=pad.top+pad.height*.75;
        for(const type of ['touchStart','touchMove','touchEnd'])await send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:y-(type==='touchMove'?60:0)}]});
        assert(await run('NightMarketDebug.G.vy>0 && scrollY===0'));
        await run("document.getElementById('restart-btn').click()");
    }
    await tap('#pause-btn');await wait("NightMarketDebug.shell.state==='paused'");
    await shot('paused-full');
    await tap('#screen-btn');await wait('!'+inFull);
    await open(base,390,844);
    await wait("!document.documentElement.classList.contains('nm-loading') && !!window.NightMarketDebug?.shell");
    await tap('#screen-btn');await wait(inFull);
    await wait('!!document.fullscreenElement');
    await run('document.exitFullscreen()');await wait('!'+inFull);
    const ready="!document.documentElement.classList.contains('nm-loading') && window.NightMarketDebug?.shell?.state==='idle'";
    await send('Emulation.setUserAgentOverride',IPHONE);
    const sim=await send('Page.addScriptToEvaluateOnNewDocument',{source:"Object.defineProperty(navigator,'standalone',{value:false});Element.prototype.requestFullscreen=undefined;Element.prototype.webkitRequestFullscreen=undefined"});
    await open(home,393,651);
    await wait(ready);
    await checkHome();
    assert(await run("nightEntry.params.get('cadence')==='steady' && nightEntry.params.get('route')==='random'"));
    // iPhone tab without a fullscreen API: the home entry opens in the small view and the start card
    // recommends full screen. Full screen there shows the swipe-up prompt (no skip button) and waits.
    assert(await run("!document.querySelector('.game-shell').classList.contains('expanded')"));
    assert(await run("document.getElementById('screen-btn').title==='全螢幕' && document.querySelector('.back-link').getAttribute('href')==='../index.html'"));
    const touchy=await run("matchMedia('(pointer: coarse)').matches||navigator.maxTouchPoints>0");
    if(touchy){
        assert(await run("document.getElementById('overlay-btn').textContent==='全螢幕開始' && !document.getElementById('start-small').hidden"));
        await tap('#overlay-btn');await wait(inFull);
        assert(await run("document.documentElement.classList.contains('nm-roll') && NightMarketDebug.shell.state==='idle'"));
        assert(await run("!document.getElementById('roll-hint').hidden && document.querySelector('#roll-hint p').textContent==='往上滑，開始逃跑！' && !document.querySelector('#roll-hint button')"));
        await tap('#screen-btn');await wait('!'+inFull);
        assert(await run("document.getElementById('screen-btn').title==='全螢幕' && document.getElementById('roll-hint').hidden && !document.getElementById('roll-space')"));
    }
    await shot('install');
    await tap('#screen-btn');await wait(inFull);
    assert(await run('!document.fullscreenElement'));
    await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:sim.identifier});
    const manifest=await send('Page.getAppManifest');
    assert.deepEqual(manifest.errors,[]);
    const info=JSON.parse(manifest.data);
    assert.equal(info.display,'standalone');
    const start=new URL(info.start_url,manifest.url).href;
    assert.equal(start,base);   // the plain address: it always opens today's defaults
    await send('Page.addScriptToEvaluateOnNewDocument',{source:"Object.defineProperty(navigator,'standalone',{value:true});Object.defineProperty(navigator,'maxTouchPoints',{value:5})"});
    await open(start,393,852);
    // From the Home Screen icon: the small view first, like every other game. No toolbars, so no swipe either.
    await wait(ready);
    assert(await run("!document.querySelector('.game-shell').classList.contains('expanded') && !document.querySelector('#start-small').hidden"));
    await send('Emulation.setSafeAreaInsetsOverride',{insets:{top:59,bottom:34,left:0,right:0}});
    await p.wait(150);
    assert((await rect('.game-topbar')).top>=59 && (await rect('#overlay-btn')).bottom<=852-34);
    await shot('standalone');
    await tap('#start-small');
    await wait("NightMarketDebug.shell.state==='playing' && !"+inFull);
    await open(start,393,852);
    await wait(ready);
    await tap('#overlay-btn');
    await wait("NightMarketDebug.shell.state==='playing' && "+inFull);
    assert(await run("document.querySelector('#roll-hint').hidden && !!document.querySelector('.control-actions #sound-toggle') && !document.fullscreenElement"));
    await p.wait(150);
    const header=await rect('#pause-btn'),pad=await rect('#stage-pad');
    assert(header.top>=59 && pad.bottom<=852-34 && pad.width===393);
    await checkWarning();
    await shot('standalone-run');
    await tap('#screen-btn');await wait('!'+inFull);
    await tap('#screen-btn');await wait(inFull);
    assert(await run('!document.fullscreenElement'));
    assert.deepEqual(p.take(),[]);
    console.log('PASS fullscreen, fit, swipes, pause, native exit, installation, simulated standalone and safe areas');
}).catch(e=>{console.error(e);process.exitCode=1;});
