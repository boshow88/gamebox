'use strict';
// No run starts before the street, the 3D cat and the stall owner are all there, and never with flat stand-ins:
// slow downloads, a connection that drops for a moment, files that never come.
//   node tools/night-market/night/loading-browser.js [chrome]
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
if(process.argv[2])process.env.CHROME=process.argv[2];
const {ROOT:root,serve,chrome,READY}=require('../perf/lib');
const PAGE='/games/night-market.html?lab=live&home=1&route=343';
const HELD='assets/models/guests/model.js',CAT='orange/runs.bin',OWNER='boss/boss.bin';
const state=p=>p.run(`(()=>{const D=window.NightMarketDebug,f=document.getElementById('fault');
    return {state:D?.shell?.state,t:D?.G.t,fault:f.hidden?'':f.textContent};})()`);
async function key(p,code,k){
    for(const type of ['keyDown','keyUp'])await p.send('Input.dispatchKeyEvent',{type,key:k,code,windowsVirtualKeyCode:code==='Space'?32:13});
}
// Building the street keeps the page busy, on GitHub's machines for up to 20 s when the whole page went
// through the software GPU: as long as the card waits before it says the connection is slow. So the pages
// here use the light graphics mode, and those 20 s end when the check says so: window.late().
const GRAPHICS='basic';
const LATE=`{const real=setTimeout;window.setTimeout=(f,ms,...rest)=>ms===20000?(window.late=f,0):real(f,ms,...rest);}`;
// Hold back or break one file: a model of the street, the cat or the stall owner. 'slow' lets it through
// later, 'twice' fails two times and then works, 'missing' never works.
async function loading(name,file,mode){
    let release,asked=0;
    const site=await serve(root,{hook(q,r,url){
        if(!url.pathname.endsWith(file))return false;
        asked++;
        const broken=()=>{r.writeHead(503);r.end();};
        if(mode==='twice'&&asked<3||mode==='missing'&&(file===HELD||asked>1)){broken();return true;}
        if(mode==='twice')return false;
        // A character fails only once the street is there and waits for it. Failing sooner, it is rightly asked for again.
        release=mode==='missing'?broken:()=>{r.writeHead(200,{'Content-Type':file.endsWith('.js')?'text/javascript':'application/octet-stream'});r.end(fs.readFileSync(path.join(root,url.pathname)));};
        return true;
    }});
    const note=p=>p.run(`(()=>{const seen=e=>!!e&&e.getClientRects().length>0,q=i=>document.getElementById(i);
        return {text:seen(q('load-note'))?q('load-note').innerText:'',again:seen(document.querySelector('#load-note button')),start:seen(q('overlay-btn'))||seen(q('start-small'))};})()`);
    await chrome(async p=>{
        p.send('Page.navigate',{url:site.base+PAGE}).catch(()=>{});
        await p.until("window.NightMarketDebug?.shell?.state==='idle'");
        if(mode!=='twice'){
            const says=async(text,again)=>{
                const shown=await note(p);
                assert.deepEqual([shown.again,shown.start],[again,false],name+JSON.stringify(shown));
                assert.match(shown.text,text);
            };
            if(file!==HELD||mode==='slow'){
                await p.until(()=>!!release);
                if(file!==HELD)await p.until('!!window.NightMarketView');   // the street is there, the character is not
                await says(/載入中/,false);
            }
            if(mode==='missing'){
                release?.();
                await p.until("document.querySelector('#load-note button')?.hidden===false");
                await says(/載入失敗/,true);
            }else{
                await p.run('late();0');
                await says(/網路有點慢/,true);
            }
            await key(p,'Space',' ');await key(p,'Enter','Enter');
            await p.run("document.getElementById('start-small')?.click();document.getElementById('overlay-btn').click();NightMarketDebug.shell.start();0");
            await p.wait(300);
            const s=await state(p);
            assert.equal(s.state,'idle',name+' '+mode+': the run started before everything was there');
            assert.equal(s.t,0);
        }
        if(mode==='missing'){
            assert.equal(asked,3,name+' was asked for '+asked+' times');
            return;
        }
        release?.();
        await p.until(READY);
        assert.deepEqual(await note(p),{text:'',again:false,start:true});
        assert.deepEqual(await p.run("[!!document.getElementById('street').dataset.runner,document.getElementById('street').dataset.boss]"),[true,'3d']);
        await key(p,'Space',' ');
        await p.until("NightMarketDebug.shell.state==='playing' && NightMarketDebug.G.t>0");
        assert.equal((await state(p)).fault,'');
    },{graphics:GRAPHICS,scripts:[LATE]});
    site.server.close();
    console.log('PASS '+name+({slow:'還在下載時不能開始，太久會說網路慢，到了才能跑',twice:'斷線兩次會自己重試',missing:'載不到時不開局，出現重新載入'})[mode]);
}
// Without WebGL 2 the page says so. It does not claim to be loading, and nothing starts.
async function unsupported(){
    const site=await serve(root);
    await chrome(async p=>{
        p.send('Page.navigate',{url:site.base+PAGE}).catch(()=>{});
        await p.until("window.NightMarketDebug?.shell?.state==='idle'&&!document.getElementById('fault').hidden");
        assert.match((await state(p)).fault,/WebGL 2/);
        assert.equal(await p.run("document.getElementById('load-note').getClientRects().length"),0);
        await key(p,'Space',' ');await p.run("document.getElementById('overlay-btn').click();NightMarketDebug.shell.start();0");await p.wait(200);
        assert.equal((await state(p)).state,'idle');
    },{graphics:GRAPHICS,flags:['--disable-3d-apis']});
    site.server.close();
    console.log('PASS 不支援 3D 的瀏覽器會說明原因，不會一直顯示載入中');
}
(async()=>{
    // Three pages at a time, as check.js does.
    const jobs=[['街景',HELD,'slow'],['貓',CAT,'slow'],['老闆',OWNER,'slow'],['街景',HELD,'missing'],['貓',CAT,'missing'],['老闆',OWNER,'missing'],['貓',CAT,'twice']];
    await Promise.all([0,1,2].map(async()=>{while(jobs.length)await loading(...jobs.shift());}));
    await unsupported();
})().catch(e=>{console.error(e);process.exit(1);});
