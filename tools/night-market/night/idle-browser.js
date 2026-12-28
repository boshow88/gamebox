'use strict';
// Paused or over, nothing moves: the page must not wake up every frame and the audio engine must
// rest, then sound must work again after resuming. Desktop and an iPhone user agent (which turns
// cpu-boost on). Counts wake-ups only; it does not measure battery.
//   node tools/night-market/night/idle-browser.js [chrome] [checkout]
const path=require('node:path');
const {ROOT,serve,chrome,READY,IPHONE}=require('../perf/lib');
// Arguments in any order: a Chrome binary (the CI runner passes one) and a checkout to test.
const fsx=require('node:fs'),args=process.argv.slice(2),binary=args.find(a=>fsx.statSync(a).isFile()),checkout=args.find(a=>a!==binary);
if(binary)process.env.CHROME=binary;
const SPY=`(()=>{const n=window.awake={raf:0,timer:0};
    const raf=requestAnimationFrame;window.requestAnimationFrame=f=>raf(t=>{n.raf++;f(t);});
    const every=setInterval;window.setInterval=(f,ms,...a)=>every(()=>{n.timer++;f(...a);},ms);
    const once=setTimeout;window.setTimeout=(f,ms,...a)=>once(()=>{n.timer++;f(...a);},ms);
    const A=AudioContext;window.AudioContext=function(...a){return window.sound=new A(...a);};})();`;
(async()=>{
    const site=await serve(path.resolve(checkout||ROOT));let bad=0;
    const session=phone=>chrome(async p=>{
        const name=phone?'iPhone UA ':'桌面 ',check=(ok,text)=>{if(!ok)bad++;console.log((ok?'PASS ':'FAIL ')+name+text);};
        if(phone)await p.send('Emulation.setUserAgentOverride',IPHONE);
        await p.open(site.base+'/games/night-market.html?lab=live&home=1&route=343');
        await p.until(READY);
        const resting=async state=>{
            await p.wait(2200);   // the last sound may finish first
            const a=await p.run('awake.raf');await p.wait(1500);const b=await p.run('({raf:awake.raf,audio:window.sound?.state,game:NightMarketDebug.shell.state})');
            check(b.game===state&&b.raf-a<=2&&b.audio==='suspended',state+'：1.5 秒內畫面回呼 '+(b.raf-a)+' 次，音訊 '+b.audio);
        };
        await p.run("NightMarketDebug.shell.start();ArcadeCommon.audio.unlock();ArcadeCommon.audio.tone(400,.1);0");
        await p.wait(500);
        await p.run('NightMarketDebug.shell.pause();0');
        await resting('paused');
        await p.run('NightMarketDebug.shell.resume();ArcadeCommon.audio.tone(400,.1);0');
        await p.wait(500);
        const audio=await p.run('window.sound?.state');
        check(audio==='running','繼續後音訊 '+audio);
        await p.run('NightMarketDebug.shell.gameOver({score:1,meta:{}});0');
        await resting('over');
    },{scripts:[SPY]});
    await Promise.all([session(false),session(true)]);
    site.server.close();
    process.exitCode=bad?1:0;
})().catch(e=>{console.error(e);process.exit(1);});
