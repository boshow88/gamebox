'use strict';
// One headless Chrome for every Night Market tool, driven over DevTools (no npm package needed).
//   const page=await openChrome({bin, flags, scripts}); try{ … }finally{ await page.close(); }
//   page.send(method,params)   a DevTools command          page.on(event,f)   listen to one
//   page.run(expr,await?)      evaluate in the page; an exception there is thrown here
//   page.value(expr)           the same, promises awaited, but undefined while the page cannot answer yet
//   page.navigate(url)         resolves on load            page.wait(ms)
//   page.errors                exceptions and console errors; page.take() empties the list
// close() leaves neither Chrome nor its profile behind, and neither does a stopped tool.
// Servers and the held animation clock: perf/lib.js (any checkout) and traffic/light-page.js.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process');
const devtoolsPort=require('../helpers/devtools-port.js');
const CHROME=process.env.CHROME||'/usr/bin/google-chrome';
const wait=ms=>new Promise(r=>setTimeout(r,ms));

async function openChrome({bin=CHROME,flags=[],scripts=[]}={}){
    const profile=fs.mkdtempSync(path.join(os.tmpdir(),'night-market-'));
    const browser=spawn(bin,['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking',
        '--use-angle=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars',
        '--user-data-dir='+profile,'--remote-debugging-port=0',...flags,'about:blank'],{stdio:['ignore','ignore','pipe']});
    let noise='',socket;
    const gone=new Promise(r=>{browser.once('exit',r);browser.once('error',e=>{noise+=e.message;r();});});
    browser.stderr.on('data',c=>noise+=c);
    const stop=()=>{browser.kill();fs.rmSync(profile,{recursive:true,force:true});process.exit(130);};
    process.once('SIGINT',stop);process.once('SIGTERM',stop);
    const close=async()=>{
        process.off('SIGINT',stop);process.off('SIGTERM',stop);
        socket?.close();
        browser.kill();await gone;
        fs.rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});
    };
    try{
        const file=path.join(profile,'DevToolsActivePort');
        for(let i=0;i<400 && !devtoolsPort(file);i++)await wait(50);
        if(!devtoolsPort(file))throw Error('Chrome did not start: '+noise.slice(-800));
        const list=await (await fetch('http://127.0.0.1:'+devtoolsPort(file)[0]+'/json/list')).json();
        socket=new WebSocket(list.find(t=>t.type==='page').webSocketDebuggerUrl);
        await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no;});
        let id=0;
        const pending=new Map(),listeners=new Map(),errors=[];
        const on=(name,f)=>{listeners.set(name,[...(listeners.get(name)||[]),f]);};
        const off=(name,f)=>{listeners.set(name,(listeners.get(name)||[]).filter(x=>x!==f));};
        socket.onmessage=e=>{
            const m=JSON.parse(e.data);
            if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
            if(m.method==='Runtime.consoleAPICalled' && m.params.type==='error')errors.push(m.params.args.map(a=>a.value??a.description).join(' '));
            if(m.method)for(const f of listeners.get(m.method)||[])f(m.params);
            const p=pending.get(m.id);
            if(p){pending.delete(m.id);m.error?p[1](Error(m.error.message)):p[0](m.result);}
        };
        const send=(method,params={})=>new Promise((ok,no)=>{pending.set(++id,[ok,no]);socket.send(JSON.stringify({id,method,params}));});
        const ask=(expression,awaitPromise)=>send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise});
        const run=async(expression,awaitPromise=false)=>{
            const r=await ask(expression,awaitPromise);
            if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
            return r.result.value;
        };
        const value=async expression=>{const r=await ask(expression,true);return r.exceptionDetails?undefined:r.result.value;};
        const navigate=async url=>{
            const loaded=new Promise(r=>{const f=()=>{off('Page.loadEventFired',f);r();};on('Page.loadEventFired',f);});
            await send('Page.navigate',{url});
            await loaded;
        };
        await send('Page.enable');await send('Runtime.enable');
        for(const source of scripts)await send('Page.addScriptToEvaluateOnNewDocument',{source});
        return {send,run,value,navigate,wait,on,errors,take:()=>errors.splice(0),pid:browser.pid,close};
    }catch(e){await close();throw e;}
}
module.exports={openChrome,CHROME};
