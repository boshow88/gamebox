'use strict';
// Shared plumbing for the performance tools: a static server for any checkout and a
// headless Chrome driven over DevTools. Unlike traffic/light-page.js the animation
// clock is real unless `hold` is set, and the root is chosen by the caller, so the same
// tool measures the baseline copy and the working tree.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),zlib=require('node:zlib');
const {openChrome}=require('../chrome.js');
const ROOT=path.resolve(__dirname,'../../..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
    '.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.json':'application/json','.md':'text/markdown; charset=utf-8'};

// options.cache: let the browser keep files (warm start). options.gzip: as a static host would.
// options.link {rtt, mbps}: answer as a phone link would, one shared pipe.
// options.hook(req,res,url): handle a request first; return true when done.
function serve(root,{port=0,host='127.0.0.1',cache=false,gzip=false,link,hook,deny}={}){
    let pipe=0;   // when the shared link is free again
    root=path.resolve(root);
    const log=[];
    const server=http.createServer((q,r)=>{
        const url=new URL(q.url,'http://x');
        if(hook?.(q,r,url))return;
        let file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
        const rel=path.relative(root,file);
        const hidden=rel.split(path.sep).some(p=>p.startsWith('.'));
        if(rel.startsWith('..') || hidden || deny?.(rel) || !fs.existsSync(file)){r.writeHead(404);r.end();return;}
        if(fs.statSync(file).isDirectory()){
            if(!url.pathname.endsWith('/')){r.writeHead(301,{Location:url.pathname+'/'+url.search});r.end();return;}
            file=path.join(file,'index.html');
            if(!fs.existsSync(file)){r.writeHead(404);r.end();return;}
        }
        let body=fs.readFileSync(file);
        const headers={'Content-Type':TYPES[path.extname(file)]||'application/octet-stream',
            'Cache-Control':cache?'max-age=600':'no-store'};
        if(gzip && /text|json|svg/.test(headers['Content-Type'])){body=zlib.gzipSync(body);headers['Content-Encoding']='gzip';}
        log.push({file:path.relative(root,file),bytes:body.length});
        const send=()=>{r.writeHead(200,headers);r.end(body);};
        if(!link)return send();
        const now=performance.now();
        pipe=Math.max(pipe,now+link.rtt)+body.length*8/(link.mbps*1000);
        setTimeout(send,pipe-now);
    });
    return new Promise(ok=>server.listen(port,host,()=>ok({server,log,port:server.address().port,base:'http://127.0.0.1:'+server.address().port})));
}
const HOLD=`(()=>{let id=0;const held=new Map();
    window.requestAnimationFrame=f=>{held.set(++id,f);return id;};
    window.cancelAnimationFrame=i=>held.delete(i);
    window.releaseFrames=now=>{const list=[...held.values()];held.clear();for(const f of list)f(now);return list.length;};
    window.heldFrames=()=>held.size;
})();`;
const LANG=`try{localStorage.setItem('gamebox:lang','"zh"');}catch{}`;

// fn(page) with everything openChrome gives, plus until(expression) and open(url,{width,height,dpr,mobile}).
async function chrome(fn,{hold=false,flags=[],bin,scripts=[]}={}){
    const page=await openChrome({bin,scripts:[LANG,...(hold?[HOLD]:[]),...scripts],
        flags:['--js-flags=--expose-gc','--enable-precise-memory-info','--autoplay-policy=no-user-gesture-required',...flags]});
    const {send,run,wait,navigate,errors}=page;
    const until=async(expression,ms=20000)=>{
        const end=Date.now()+ms;
        while(Date.now()<end){if(await run(expression))return true;await wait(20);}
        throw Error('Timed out: '+expression+' '+errors.join('\n'));
    };
    const open=async(url,{width=393,height=852,dpr=3,mobile=true}={})=>{
        await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:dpr,mobile});
        await send('Emulation.setTouchEmulationEnabled',{enabled:mobile});
        await navigate(url);
    };
    try{return await fn({...page,open,until});}finally{await page.close();}
}
// A page that is only just reloading has no <html> yet: not ready, rather than an error.
const READY="!document.documentElement?.classList.contains('nm-loading') && !!window.NightMarketView && window.NightMarketDebug?.shell?.state==='idle'";
// What an iPhone tab tells the page (ui/device.js). For Emulation.setUserAgentOverride.
const IPHONE={userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',platform:'iPhone'};
const quantile=(list,q)=>{const a=[...list].sort((x,y)=>x-y);return a.length?a[Math.min(a.length-1,Math.floor(q*a.length))]:NaN;};
const median=list=>quantile(list,.5);
const round=(v,n=3)=>Math.round(v*10**n)/10**n;
module.exports={ROOT,serve,chrome,READY,IPHONE,quantile,median,round};
