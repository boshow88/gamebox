'use strict';
// Real multi-touch events: a second finger must not make the first finger's swipe disappear.
//   node tools/night-market/night/multitouch-browser.js [chrome] [checkout]
const path=require('node:path');
const {ROOT,serve,chrome,READY}=require('../perf/lib');
// Arguments in any order: a Chrome binary (the CI runner passes one) and a checkout to test.
const fsx=require('node:fs'),args=process.argv.slice(2),binary=args.find(a=>fsx.statSync(a).isFile()),checkout=args.find(a=>a!==binary);
if(binary)process.env.CHROME=binary;
(async()=>{
    const site=await serve(path.resolve(checkout||ROOT));
    let bad=0;
    await chrome(async p=>{
        await p.open(site.base+'/games/night-market.html?lab=live&home=1&route=343');
        await p.until(READY);
        const pt=(id,x,y=500)=>({id,x,y}),touch=(type,...touchPoints)=>p.send('Input.dispatchTouchEvent',{type,touchPoints});
        async function check(name,want,steps){
            // G is a fresh object after each run, so count the actions the game accepted instead.
            await p.run("NightMarketDebug.shell.start();NightMarketDebug.resetRun();NightMarketDebug.G.obstacles.length=0;0");
            for(const s of steps)await touch(...s);
            const got=await p.run('NightMarketDebug.G.lane');
            if(got!==want)bad++;
            console.log((got===want?'PASS ':'FAIL ')+name+'：車道 '+got+'，應為 '+want);
            await p.run("NightMarketDebug.shell.gameOver({score:0,meta:{}});0");
        }
        await check('單指左滑',-1,[['touchStart',pt(0,200)],['touchMove',pt(0,120)],['touchEnd']]);
        await check('第二指停在畫面上，第一指左滑',-1,[['touchStart',pt(0,200)],['touchStart',pt(0,200),pt(1,320,600)],['touchMove',pt(0,120),pt(1,320,600)],['touchEnd']]);
        await check('第二指輕點離開後，第一指左滑',-1,[['touchStart',pt(0,200)],['touchStart',pt(0,200),pt(1,320,600)],['touchMove',pt(0,200)],['touchMove',pt(0,120)],['touchEnd']]);
        await check('第一指不動，第二指左滑',-1,[['touchStart',pt(0,200)],['touchStart',pt(0,200),pt(1,320,600)],['touchMove',pt(0,200),pt(1,240,600)],['touchEnd']]);
        await check('同一指滑很遠只算一次',-1,[['touchStart',pt(0,300)],['touchMove',pt(0,220)],['touchMove',pt(0,120)],['touchMove',pt(0,40)],['touchEnd']]);
    });
    site.server.close();
    process.exitCode=bad?1:0;
})().catch(e=>{console.error(e);process.exit(1);});
