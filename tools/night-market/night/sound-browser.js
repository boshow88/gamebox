// node tools/night-market/night/sound-browser.js [chrome] [checkout]
// Sound on an iPhone tab, from the first tap to the next runs. iOS lets a page start its sound engine
// only in a tap; a swipe does not count. Here the engine follows that rule (a stand-in: once started it
// may be woken by anything. Whether the real phone agrees has to be tried on one).
'use strict';
const fs=require('node:fs'),path=require('node:path'),{ROOT,serve,chrome,IPHONE}=require('../perf/lib');
const args=process.argv.slice(2),binary=args.find(a=>fs.statSync(a).isFile()),checkout=args.find(a=>a!==binary);
if(binary)process.env.CHROME=binary;
let bad=0;
const check=(name,ok,info)=>{if(!ok)bad++;console.log((ok?'PASS ':'FAIL ')+name+(ok?'':'：'+JSON.stringify(info)));};
(async()=>{const site=await serve(path.resolve(checkout||ROOT));await chrome(async p=>{
    await p.send('Emulation.setUserAgentOverride',IPHONE);
    await p.send('Page.addScriptToEvaluateOnNewDocument',{source:`Object.defineProperty(navigator,'standalone',{value:false});
        Element.prototype.requestFullscreen=undefined;Element.prototype.webkitRequestFullscreen=undefined;
        for(const k of ['drawElements','drawArrays'])WebGL2RenderingContext.prototype[k]=()=>{};
        {const A=AudioContext,start=AudioScheduledSourceNode.prototype.start;
        window.__heard=[];window.__open=false;window.__ctx=null;
        let at=null,tap=false;
        addEventListener('touchstart',e=>{at=[e.touches[0].clientX,e.touches[0].clientY];},true);
        addEventListener('touchend',e=>{const t=e.changedTouches[0];tap=Math.hypot(t.clientX-at[0],t.clientY-at[1])<10;setTimeout(()=>{tap=false;},60);},true);
        window.AudioContext=function(...a){const c=window.__ctx=new A(...a),resume=c.resume.bind(c);
            if(tap)window.__open=true;else c.suspend();
            c.resume=()=>{if(tap)window.__open=true;return window.__open?resume():Promise.reject(new DOMException('no tap','NotAllowedError'));};return c;};
        AudioScheduledSourceNode.prototype.start=function(...a){window.__heard.push(this.context.state);return start.apply(this,a);};}`});
    const size=height=>p.send('Emulation.setDeviceMetricsOverride',{width:393,height,deviceScaleFactor:1,mobile:true});
    const send=(type,...at)=>p.send('Input.dispatchTouchEvent',{type,touchPoints:at.map(([x,y])=>({x,y}))});
    const tap=async id=>{const [x,y]=await p.run(`(()=>{const r=document.querySelector('${id}').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];})()`);await send('touchStart',[x,y]);await p.wait(40);await send('touchEnd');};
    const swipe=async()=>{await send('touchStart',[196,500]);for(let i=1;i<=8;i++){await send('touchMove',[196,500-25*i]);await p.wait(16);}await send('touchEnd');};
    const until=(state,ms=2500)=>p.until(`NightMarketDebug.shell.state==='${state}'`,ms).then(()=>true,()=>false);
    const look=()=>p.run("({state:NightMarketDebug.shell.state,sound:window.__ctx?.state||'none',line:document.getElementById('swipe-line').hidden?'':document.getElementById('swipe-line').textContent,prompt:!document.getElementById('roll-hint').hidden,choices:NightMarketDebug.G.choices?.length||0})");
    const die=async()=>{await p.run("NightMarketDebug.shell.gameOver({score:5,meta:{m:5,reason:'caught'}});0");await p.wait(1900);};   // the engine rests 1.5 s after a run
    const heard=async()=>{await p.run("__heard.length=0;ArcadeCommon.audio.tone(440,.05);0");await p.wait(200);return p.run("__heard.length>0&&__heard.every(h=>h==='running')");};

    const open=async()=>{
        await p.open(site.base+'/games/night-market.html?lab=live&home=1&check=1&route=343',{dpr:1});
        await size(695);
        await p.until("window.NightMarketDebug?.shell?.state==='idle'&&!!window.NightMarketView",30000);
    };
    await open();
    // Sounds asked for before any tap are not kept for later.
    await p.run("for(let i=0;i<5;i++)ArcadeCommon.audio.tone(440,.05);0");
    await p.wait(400);   // a sound may still play if the engine starts within 0.3 s
    let a=await look();
    check('首頁不寫「也可以直接往上滑」',a.state==='idle'&&!a.line,a);
    if(process.env.SHOT)fs.writeFileSync(process.env.SHOT,Buffer.from((await p.send('Page.captureScreenshot',{format:'png'})).data,'base64'));
    await tap('#overlay-btn');await p.wait(500);
    a=await look();
    check('點「全螢幕開始」：聲音打開，接著請你上滑',a.sound==='running'&&a.prompt&&a.state==='idle',a);
    check('點之前的音效沒有排隊到這時一次播出',await p.run('__heard.length===0'),await p.run('__heard'));
    await size(735);                                      // the toolbars are gone
    await swipe();
    check('上滑開跑，一開始就有聲音',await until('playing')&&await heard(),await look());
    await die();
    a=await look();
    check('死掉後聲音引擎休息',a.state==='over'&&a.sound==='suspended',a);
    await swipe();
    check('死掉後上滑一次就再跑，有聲音',await until('playing')&&await heard(),await look());
    await die();
    await tap('#overlay-btn');
    check('死掉後點按鈕再跑，有聲音',await until('playing')&&await heard(),await look());
    await p.run('NightMarketDebug.shell.pause();0');await p.wait(1900);
    await swipe();
    check('暫停後上滑繼續，有聲音',await until('playing')&&await heard(),await look());
    await p.run("NightMarketDebug.G.choices=['guard','rush'];NightMarketDebug.shell.pause();0");await p.wait(1900);
    await tap('#choices .choice');
    check('選完技能，有聲音',await until('playing')&&await heard(),await look());
    await die();
    await size(695);await p.wait(700);                    // the toolbars came back
    a=await look();
    await swipe();await p.wait(400);await size(735);
    check('死掉後工具列跑回來：提示上滑，滑了就再跑，有聲音',a.prompt&&(await until('playing')||(await swipe(),await until('playing')))&&await heard(),[a,await look()]);

    await open();
    await swipe();await p.wait(900);
    a=await look();
    check('首頁直接上滑不會開跑，一定要先點',a.state==='idle'&&!a.prompt,a);
});site.server.close();process.exit(bad?1:0);})().catch(e=>{console.error(e);process.exit(1);});
