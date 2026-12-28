'use strict';
// A sideways swipe must never leave the game: Chrome turns a horizontal overscroll into Back.
//   node tools/night-market/night/backswipe-browser.js [chrome] [checkout]
const path=require('node:path');
const {ROOT,serve,chrome,READY}=require('../perf/lib');
// Arguments in any order: a Chrome binary (the CI runner passes one) and a checkout to test.
const fsx=require('node:fs'),args=process.argv.slice(2),binary=args.find(a=>fsx.statSync(a).isFile()),checkout=args.find(a=>a!==binary);
if(binary)process.env.CHROME=binary;
(async()=>{
    const site=await serve(path.resolve(checkout||ROOT));let bad=0;
    for(const [name,setup,y] of [['主畫面','0',480],['遊玩中','NightMarketDebug.shell.start()',480],['遊玩中，滑在畫面下方','NightMarketDebug.shell.start()',800],
        ['暫停','NightMarketDebug.shell.start();NightMarketDebug.shell.pause()',480],['結算','NightMarketDebug.shell.start();NightMarketDebug.shell.gameOver({score:1,meta:{}})',480]])
        await chrome(async p=>{
            await p.open(site.base+'/index.html');
            await p.open(site.base+'/games/night-market.html?lab=live&home=1&route=343');
            await p.until(READY);
            await p.run(setup+';0');await p.wait(300);
            const touch=(type,x)=>p.send('Input.dispatchTouchEvent',{type,touchPoints:x===undefined?[]:[{id:0,x,y}]});
            const from=60;
            await touch('touchStart',from);
            for(let i=1;i<=14;i++){await touch('touchMove',from+i*20);await p.wait(12);}
            await touch('touchEnd');await p.wait(700);
            const ok=await p.run('!!window.NightMarketDebug').catch(()=>false);
            if(!ok)bad++;
            console.log((ok?'PASS ':'FAIL ')+name+' 往右滑'+(ok?'':'：離開了遊戲'));
        });
    site.server.close();
    process.exitCode=bad?1:0;
})().catch(e=>{console.error(e);process.exit(1);});
