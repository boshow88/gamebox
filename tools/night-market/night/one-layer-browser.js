'use strict';
// The street canvas paints the sky and the speed lines itself (render/one-layer.js). In every state of the page the
// picture must stay what the three stacked canvases gave, and the sky canvas must come back whenever it is needed.
//   node tools/night-market/night/one-layer-browser.js [chrome] [--shots dir]
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ROOT,serve,chrome,READY}=require('../perf/lib');
const args=process.argv.slice(2),at=args.indexOf('--shots'),shots=at<0?null:args.splice(at,2)[1];
if(args[0])process.env.CHROME=args[0];
const PAGE='/games/night-market.html?lab=live&home=1&check=1&route=343&seed=7';
const STEADY=['--disable-partial-raster','--num-raster-threads=1','--disable-checker-imaging','--force-color-profile=srgb','--disable-lcd-text','--disable-gpu-rasterization'];
const COMPARE=`async(a,b)=>{const read=async s=>{const i=await createImageBitmap(await (await fetch('data:image/png;base64,'+s)).blob()),c=new OffscreenCanvas(i.width,i.height).getContext('2d');c.drawImage(i,0,0);return c.getImageData(0,0,i.width,i.height).data;};
    const [p,q]=await Promise.all([read(a),read(b)]);let sum=0,n=0;for(let i=0;i<p.length;i++)if(i%4<3){sum+=(p[i]-q[i])**2;n++;}
    return sum?10*Math.log10(65025*n/sum):99;}`;
const SKY="document.getElementById('sky').style.display";
(async()=>{
    const site=await serve(ROOT);let bad=0;
    if(shots)fs.mkdirSync(shots,{recursive:true});
    const say=(ok,text)=>{if(!ok)bad++;console.log((ok?'PASS ':'FAIL ')+text);};
    await Promise.all([['手機',{width:393,height:735,dpr:3}],['小手機',{width:375,height:553,dpr:2}]].map(([name,view])=>chrome(async p=>{
        const shot=async()=>{let data='',again;for(let i=0;i<14;i++){again=data;({data}=await p.send('Page.captureScreenshot',{format:'png'}));if(data===again)break;await p.wait(60);}return data;};
        // Same frozen moment, painted both ways. The second three-layer picture proves that nothing else moved.
        async function same(what){
            const paint=on=>p.run('NightMarketView.setOneLayer('+on+');NightMarketDebug.render();0');
            await paint(false);assert.equal(await p.run(SKY),'');const three=await shot();
            await paint(true);assert.equal(await p.run(SKY),'none');const one=await shot();
            await paint(false);const again=await shot();await paint(true);
            const [close,still]=[await p.run('('+COMPARE+')('+JSON.stringify(three)+','+JSON.stringify(one)+')',true),await p.run('('+COMPARE+')('+JSON.stringify(three)+','+JSON.stringify(again)+')',true)];
            if(shots)for(const [k,v] of [['three',three],['one',one]])fs.writeFileSync(path.join(shots,name+'-'+what+'-'+k+'.png'),Buffer.from(v,'base64'));
            say(close>=43&&still===99,name+' '+what+'：一層和三層差 '+close.toFixed(1)+' dB'+(still===99?'':'，但三層重拍也不同（'+still.toFixed(1)+'）'));
        }
        await p.open(site.base+PAGE,view);await p.until(READY);
        await p.until("document.getElementById('street').dataset.runner&&document.getElementById('street').dataset.boss");
        say(await p.run('NightMarketView.oneLayer&&'+SKY+"==='none'"),name+' 預設就是一層，天空那層藏起來');
        // Freeze the page: only this test moves the run on.
        await p.run(`(()=>{const D=NightMarketDebug;window.requestAnimationFrame=()=>0;document.head.append(Object.assign(document.createElement('style'),{textContent:'*{animation:none!important;transition:none!important}'}));
            window.walk=t=>{const G=D.G;while(G.t<t){if(D.shell.state==='paused')document.querySelector('.choice').click();G.graceT=5;G.shake=0;G.chase=0;D.update(1/60);if(!(G.dash>0))G.dashExit=false;}G.graceT=0;G.popups.length=0;G.flash=0;G.shake=0;};})();0`);
        await same('標題');
        await p.run('NightMarketDebug.shell.start();NightMarketDebug.resetRun();walk(12);0');await same('遊玩，未放大');
        await p.run("document.getElementById('screen-btn').click();0");await p.wait(400);await same('遊玩，放大');
        await p.run('NightMarketDebug.shell.pause();0');await same('暫停');
        await p.send('Emulation.setDeviceMetricsOverride',{width:view.width-40,height:view.height-110,deviceScaleFactor:view.dpr,mobile:true});await p.wait(500);await same('改變大小');
        await p.run('NightMarketDebug.shell.resume();walk(300);0');await same('最高速，有速度線');
        // Phones may drop the graphics context: the sky must show meanwhile, and one layer must come back by itself.
        await p.run("window.ext=document.getElementById('street').getContext('webgl2').getExtension('WEBGL_lose_context');ext.loseContext();0");
        await p.until('!window.NightMarketView');say(await p.run(SKY)==='',name+' 繪圖中斷：天空那層換回來');
        await p.run('ext.restoreContext();0');await p.until('!!window.NightMarketView');await p.until("document.getElementById('fault').hidden");await p.wait(1200);
        await p.run('NightMarketDebug.render();0');say(await p.run('NightMarketView.oneLayer&&'+SKY+"==='none'"),name+' 恢復後又是一層');await same('恢復後');
        await p.run("NightMarketDebug.shell.gameOver({score:0,meta:{}});0");await p.wait(300);await same('結束');
        say(await p.run("document.getElementById('street').getContext('webgl2').getError()")===0&&!p.errors.length,name+' 沒有程式錯誤 '+p.errors.slice(0,2).join(' '));
        if(name!=='手機')return;
        for(const q of ['flat=0','fit=off','sky=legacy','sprites=2d','電腦螢幕']){
            await p.open(site.base+PAGE+(/=/.test(q)?'&'+q:''),/=/.test(q)?view:{width:900,height:760,dpr:1,mobile:false});await p.until(READY);await p.run('NightMarketDebug.render();0');
            say(await p.run('!NightMarketView.oneLayer&&'+SKY+"===''"),q+' 維持三層');
        }
    },{flags:STEADY})));
    site.server.close();process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
