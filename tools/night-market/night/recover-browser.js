'use strict';
// A run must never go on unseen. Covers: keys, buttons and swipes while the art is still
// loading or has failed, and a GPU context lost while playing, choosing a skill, paused or
// over. After it comes back the same moment is drawn, pixel for pixel, and the run continues.
//   node tools/night-market/night/recover-browser.js [chrome] [checkout]
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ROOT,serve,chrome,READY}=require('../perf/lib');
// Arguments in any order: a Chrome binary (the CI runner passes one) and a checkout to test.
const fsx=require('node:fs'),args=process.argv.slice(2),binary=args.find(a=>fsx.statSync(a).isFile()),checkout=args.find(a=>a!==binary);
if(binary)process.env.CHROME=binary;
const root=path.resolve(checkout||ROOT);
const PAGE='/games/night-market.html?lab=live&home=1&route=343';
const HELD='assets/models/guests/model.js';
const state=p=>p.run(`(()=>{const D=window.NightMarketDebug,f=document.getElementById('fault');
    return {state:D?.shell?.state,t:D?.G.t,fault:f.hidden?'':f.textContent};})()`);
async function key(p,code,k){
    for(const type of ['keyDown','keyUp'])await p.send('Input.dispatchKeyEvent',{type,key:k,code,windowsVirtualKeyCode:code==='Space'?32:13});
}
async function loading(mode){
    let release;
    const site=await serve(root,{hook(q,r,url){
        if(!url.pathname.endsWith(HELD))return false;
        if(mode==='missing'){r.writeHead(503);r.end();}
        else release=()=>{r.writeHead(200,{'Content-Type':'text/javascript'});r.end(fs.readFileSync(path.join(root,url.pathname)));};
        return true;
    }});
    await chrome(async p=>{
        p.send('Page.navigate',{url:site.base+PAGE});
        await p.until("window.NightMarketDebug?.shell?.state==='idle'");
        if(mode==='missing')await p.until("!document.getElementById('fault').hidden");
        await key(p,'Space',' ');await key(p,'Enter','Enter');
        await p.run("document.getElementById('start-small')?.click()");
        await p.wait(300);
        const s=await state(p);
        assert.equal(s.state,'idle',mode+': the run started without a picture');
        assert.equal(s.t,0);
        if(mode==='slow'){
            release();
            await p.until(READY);
            await key(p,'Space',' ');
            await p.until("NightMarketDebug.shell.state==='playing' && NightMarketDebug.G.t>0");
            assert.equal((await state(p)).fault,'');
        }else assert.match(s.fault,/載入失敗/);
    });
    site.server.close();
    console.log('PASS 美術'+(mode==='slow'?'載入中':'載入失敗')+'時不會開局');
}
// Hash the street exactly as drawn. Shake and random street seeds are fixed by the route page.
const PICTURE=`(()=>{NightMarketDebug.render();const c=document.getElementById('street'),gl=c.getContext('webgl2');
    const d=new Uint8Array(c.width*c.height*4);gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,d);
    let h=2166136261;for(let i=0;i<d.length;i++)h=Math.imul(h^d[i],16777619);return [h>>>0,c.width,c.height,d.some(v=>v)].join();})()`;
async function contexts(){
    const site=await serve(root);
    await chrome(async p=>{
        await p.open(site.base+PAGE);
        await p.until(READY);
        await p.run(`window.lose=()=>{window.ext=document.getElementById('street').getContext('webgl2').getExtension('WEBGL_lose_context');ext.loseContext();};
            window.step=(n,safe)=>{const D=NightMarketDebug;for(let i=0;i<n;i++){if(safe)D.G.graceT=5;D.update(1/60);}};0`);
        const links=await p.run("document.querySelectorAll('#toggles a').length");
        async function cycle(name,expected){
            const before=await p.run(PICTURE),t=(await state(p)).t;
            await p.run('lose()');
            await p.until("!document.getElementById('fault').hidden");
            let s=await state(p);
            assert.equal(s.state,expected,name);
            // Nothing may start or continue it while there is no picture.
            await key(p,'Space',' ');
            await p.run("NightMarketDebug.shell.resume();NightMarketDebug.shell.start();document.querySelector('.choice')?.click()");
            await p.wait(150);
            s=await state(p);
            assert.equal(s.state,expected,name+' while lost');
            assert.equal(s.t,t,name+' clock moved');
            await p.run('ext.restoreContext()');
            await p.until("!!window.NightMarketView && document.getElementById('fault').hidden");
            assert.equal(await p.run(PICTURE),before,name+' picture after recovery');
            assert.equal((await state(p)).state,expected,name+' after recovery');
            assert.equal(await p.run("document.querySelectorAll('#toggles a').length"),links);
            console.log('PASS WebGL 中斷並恢復：'+name);
        }
        await p.run("NightMarketDebug.shell.start();step(600,true);NightMarketDebug.G.shake=0;0");
        // Playing first pauses, so compare from the paused picture.
        await p.run('lose()');
        await p.until("!document.getElementById('fault').hidden");
        assert.equal((await state(p)).state,'paused','a lost picture must pause the run');
        const t=(await state(p)).t;
        await p.run('ext.restoreContext()');
        await p.until("!!window.NightMarketView && document.getElementById('fault').hidden");
        await p.run('NightMarketDebug.shell.resume()');
        await p.until('NightMarketDebug.G.t>'+t);
        console.log('PASS WebGL 中斷並恢復：遊玩中先暫停，恢復後可繼續');
        await p.run('NightMarketDebug.shell.pause()');
        await cycle('暫停中','paused');
        await p.run("NightMarketDebug.shell.resume();for(let i=0;i<6000 && !NightMarketDebug.G.choices;i++)step(1,true);NightMarketDebug.G.shake=0;0");
        assert(await p.run('!!NightMarketDebug.G.choices'),'reached a gate');
        await cycle('選能力時','paused');
        await p.run("document.querySelector('.choice').click()");
        assert.equal((await state(p)).state,'playing');
        await p.run("NightMarketDebug.shell.gameOver({score:1,meta:{}});0");
        await cycle('結算畫面','over');
        await p.run('NightMarketDebug.shell.start()');
        await p.until("NightMarketDebug.shell.state==='playing' && NightMarketDebug.G.t>0");
        assert.deepEqual(p.take(),[]);
    });
    site.server.close();
}
// Lost while the art is still downloading, back before or only after it has arrived.
async function early(back){
    let release;
    const site=await serve(root,{hook(q,r,url){
        if(!url.pathname.endsWith(HELD))return false;
        release=()=>{r.writeHead(200,{'Content-Type':'text/javascript'});r.end(fs.readFileSync(path.join(root,url.pathname)));};
        return true;
    }});
    await chrome(async p=>{
        p.send('Page.navigate',{url:site.base+PAGE});
        await p.until("window.NightMarketDebug?.shell?.state==='idle'");
        while(!release)await p.wait(20);
        await p.run("window.ext=document.getElementById('street').getContext('webgl2').getExtension('WEBGL_lose_context');ext.loseContext();0");
        await p.wait(200);
        if(back==='before'){await p.run('ext.restoreContext()');await p.wait(200);}
        release();
        if(back==='after'){
            await p.until("!document.getElementById('fault').hidden");
            assert.match((await state(p)).fault,/正在恢復/);
            await p.run('ext.restoreContext()');
        }
        await p.until(READY);
        assert.equal((await state(p)).fault,'');
        assert.equal(await p.run("document.getElementById('overlay-btn').disabled"),false);
        assert((await p.run(PICTURE)).endsWith('true'),'an empty picture');
        // The usual recovery must be in place afterwards too.
        await p.run('ext.loseContext()');await p.until("!document.getElementById('fault').hidden");
        await p.run('ext.restoreContext()');await p.until("!!window.NightMarketView && document.getElementById('fault').hidden");
        assert.deepEqual(p.take(),[]);
    });
    site.server.close();
    console.log('PASS 下載美術時中斷，'+(back==='before'?'下載完之前':'下載完之後')+'恢復');
}
(async()=>{
    await loading('slow');
    await loading('missing');
    await contexts();
    await early('before');
    await early('after');
})().catch(e=>{console.error(e);process.exit(1);});
