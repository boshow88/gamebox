'use strict';
// iPhone 把 3D 畫面當影片播（ui/video-out.js）的電腦驗證：誰會用、暫停與恢復、每一種退路、看到的畫面對不對。
// 電腦的 Chrome 沒有 iPhone 的按下問題，不驗耗電與手感，也不能代表 iPhone。
//   node tools/night-market/night/video-out-browser.js [chrome]            開關與退路
//   node tools/night-market/night/video-out-browser.js [chrome] --shared   CI 跑這份：機器忙、時快時慢，不考「判斷畫面趕不上」那三項
//   node tools/night-market/night/video-out-browser.js --timing            準不準時。電腦要閒，才不會誤判
const fs=require('node:fs');const {execFileSync}=require('node:child_process');const {ROOT,serve,chrome,IPHONE}=require('../perf/lib');
const args=process.argv.slice(2),timing=args.includes('--timing'),shared=args.includes('--shared'),binary=args.find(a=>!a.startsWith('--')&&fs.existsSync(a));if(binary)process.env.CHROME=binary;
let bad=0;const check=(ok,text)=>{if(!ok)bad++;console.log((ok?'PASS ':'FAIL ')+text);};
// 用編號 0–63 的顏色代替街景：畫得快，也讀得出是第幾張
const COLOUR=`(()=>{let v;Object.defineProperty(window,'NightMarketView',{configurable:true,get:()=>v,set(x){v=x;if(!x)return;const gl=document.getElementById('street').getContext('webgl2');let n=0;
    x.draw=()=>{n++;window.at?.push(performance.now());if(window.slow&&n%3===0){const u=performance.now();while(performance.now()-u<slow);}gl.clearColor((n%4)/3,((n>>2)%4)/3,((n>>4)%4)/3,1);gl.clear(gl.COLOR_BUFFER_BIT);};}});})();`;
// 按下後，瀏覽器這一格不通知網頁，15 ms 後才補（iPhone 量到的樣子）
const STALL=`(()=>{const raw=window.requestAnimationFrame.bind(window);let hold=false;addEventListener('pointerdown',()=>{hold=true;},true);
    window.requestAnimationFrame=f=>raw(t=>{if(hold){hold=false;window.held=(window.held||0)+1;return setTimeout(()=>raw(f),15);}f(t);});})();`;
const HALF=`(()=>{const raw=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>raw(()=>raw(f));})();`;
// 模仿 iPhone：圖要 9–12 ms 才畫好，太早取就會占住網頁，瀏覽器的通知也跟著晚聽到。truth 是真正的換圖時刻
const BUSY=`(()=>{const raw=window.requestAnimationFrame.bind(window),V=window.VideoFrame;window.truth=[];window.lag=[];window.at=[];
    window.requestAnimationFrame=f=>raw(t=>{truth.push(t);if(truth.length>400)truth.shift();const u=performance.now();lag.push(u-t);f(u);});
    window.VideoFrame=function(src,o){if(src.id==='street'){const n=performance.now(),end=Math.max(n+1,(at.at(-1)??n)+9+Math.random()*3);while(performance.now()<end);}return new V(src,o);};})();`;
// 真的街景程式，但不真的畫：大小照遊戲自己的規則變，又不會慢到誤判。sizes 是每張影片畫面的尺寸
const SIZES=`(()=>{window.NATIVE=window.requestAnimationFrame.bind(window);const G=WebGL2RenderingContext.prototype,V=window.VideoFrame;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'])G[k]=()=>{};
    const paint=G.clearColor;G.clearColor=function(){paint.call(this,1,.6,.2,1);};   // 全黑會被當成取不到畫面
    window.sizes=[];window.VideoFrame=function(src,o){const f=new V(src,o);if(src.id==='street'){const size=f.codedWidth+'x'+f.codedHeight;if(size!==sizes.at(-1))window.sizedAt=performance.now();sizes.push(size);}return f;};})();`;
// 每一格要顯示之前（排版都做完了）檢查看得到的那一層。iPhone 換尺寸後約 0.3 秒內影片還照舊尺寸擺，所以換完尺寸要過一陣子影片才能蓋上來。看時間不看張數：機器慢時會先退回畫布 5 秒，中間沒有新的一張
const EVERY=`(()=>{window.seen=0;window.odd=[];const probe=document.body.appendChild(document.createElement('i'));probe.style.cssText='position:fixed;left:0;top:0;height:1px;width:1px;visibility:hidden';
    new ResizeObserver(()=>{seen++;if(NightMarketDebug.shell.state!=='playing')return;const s=document.getElementById('street'),v=NightVideoOut.video,b=document.getElementById('view3d'),w=document.querySelector('.stage-wrap'),video=s.style.visibility==='hidden';
        if(b.offsetLeft>1||b.offsetTop>1||b.offsetLeft+b.offsetWidth<w.clientWidth-1||b.offsetTop+b.offsetHeight<w.clientHeight-1)odd.push((video?'影片':'畫布')+'沒鋪滿');
        const [x,y]=video?(sizes.at(-1)||'0x0').split('x'):[s.width,s.height];if(Math.abs(y/x-b.offsetHeight/b.offsetWidth)>.012)odd.push((video?'影片':'畫布')+'比例不對');
        if(video){if(getComputedStyle(v).objectFit!=='fill')odd.push('影片不是拉滿');if(performance.now()-sizedAt<350)odd.push('影片換尺寸時看得到');}}).observe(probe);
    const raw=NATIVE;(function next(){probe.style.width=(probe.offsetWidth===1?2:1)+'px';raw(next);})();})()`;
// Firefox iPhone 版 161、162 在每個網頁塞的程式：新影片一律打開播放控制列
const FIREFOX=`(()=>{const make=document.createElement;document.createElement=function(tag){const e=make.call(this,tag);if(e.localName==='video'&&!e.hasAttribute('playsinline')){e.setAttribute('playsinline','');e.controls=true;window.forced=true;}return e;};})();`;
const NOINLINE=`(()=>{const ask=window.matchMedia;window.matchMedia=q=>q.includes('video-playable-inline')?{matches:q.startsWith('not')}:ask.call(window,q);})();`;
const DRIFT="(()=>{const T=1000/60,q=truth.slice(-120).map(t=>((t%T)+T)%T);let s=0,c=0;for(const v of q){s+=Math.sin(v/T*6.2832);c+=Math.cos(v/T*6.2832);}const zero=Math.atan2(s,c)/6.2832*T,l=at.slice(-150).map(t=>((((t-zero)%T)+T)%T)-T).sort((a,b)=>a-b);return l[l.length>>1];})()";
const VIDEO="window.NightVideoOut?.on&&document.getElementById('street').style.visibility==='hidden'&&!NightCpuBoost.active";
const SPIN="NightCpuBoost.active&&!window.NightVideoOut?.on&&document.getElementById('street').style.visibility!=='hidden'";
(async()=>{const site=await serve(ROOT);
    const open=async(p,query='',phone=true)=>{if(phone)await p.send('Emulation.setUserAgentOverride',IPHONE);
        await p.open(site.base+'/games/night-market.html?lab=live&home=1&check=1'+query,{width:393,height:735,dpr:2});await p.until("!!window.NightMarketView&&NightMarketDebug?.shell?.state==='idle'",20000);};
    const play=p=>p.run("document.getElementById('screen-btn').click();setInterval(()=>{NightMarketDebug.G.graceT=5;NightMarketDebug.G.chase=0;},50);NightMarketDebug.shell.start();0");
    const press=async(p,n)=>{for(let i=0;i<n;i++){await p.run("window.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,isPrimary:true,pointerId:9}));0");await p.wait(170);}};
    const soon=(p,what,ms=9000)=>p.until(what,shared?ms*3:ms).then(()=>true,()=>false);
    const why=p=>p.run('NightVideoOut.why+"，退回 "+NightVideoOut.falls+" 次"'),clean=(p,name)=>check(!p.errors.length,name+'沒有程式錯誤 '+p.errors.slice(0,2).join(' '));
    // 要準時的電腦才考得出來：畫面趕不上、按下漏格、螢幕只有 30 Hz
    const pace=[
        [async p=>{await open(p);await play(p);await soon(p,VIDEO);await p.run('window.slow=30;0');check(await soon(p,SPIN,25000)&&await p.run("NightVideoOut.why==='畫面常常趕不上'"),'每三張慢一張：換回空轉，'+await why(p));},COLOUR],
        [async p=>{await open(p);await play(p);await soon(p,VIDEO);await p.wait(1800);await p.run("addEventListener('pointerdown',()=>{const u=performance.now();while(performance.now()-u<45);});0");await press(p,8);check(await soon(p,SPIN,1500),'按下常常漏格：換回空轉，'+await why(p));},COLOUR],
        [async p=>{await open(p);check(await soon(p,'NightVideoOut.ok===false',14000),'螢幕只有 30 Hz：標題畫面就決定不用，'+await why(p));await play(p);check(await soon(p,SPIN),'30 Hz：用空轉');},COLOUR+HALF]];
    // 每組最多三個瀏覽器，太多會讓電腦忙到誤判
    const groups=timing?[[
        p=>open(p).then(async()=>{await play(p);await p.until(VIDEO,9000);await p.wait(500);
            const seen=[];p.on('Page.screencastFrame',f=>{seen.push(Buffer.from(f.data,'base64'));p.send('Page.screencastFrameAck',{sessionId:f.sessionId}).catch(()=>{});});
            await p.send('Page.startScreencast',{format:'png',maxWidth:60,maxHeight:110,everyNthFrame:1});await p.wait(2500);await p.send('Page.stopScreencast');
            const raw=execFileSync('ffmpeg',['-v','error','-f','image2pipe','-c:v','png','-i','-','-vf','crop=8:8:iw/2-4:ih*0.5,scale=1:1:flags=area,format=rgb24','-f','rawvideo','-'],{input:Buffer.concat(seen)}),ids=[];let off=0;
            for(let i=0;i<raw.length/3;i++){const v=[0,1,2].map(c=>raw[i*3+c]);off+=v.some(x=>Math.abs(x-Math.round(x/85)*85)>14)?1:0;ids.push(v.reduce((s,x,c)=>s+Math.round(x/85)*4**c,0));}
            let back=0,step=0;for(let i=1;i<ids.length;i++){const d=(ids[i]-ids[i-1]+64)%64;if(d>40)back++;else if(d)step++;}
            check(step>15&&back<=1&&off<=ids.length*.1,'影片播的是遊戲畫面：看到 '+ids.length+' 張，換了 '+step+' 次，倒退 '+back+'，顏色不對 '+off);}),COLOUR],[
        p=>open(p).then(async()=>{await play(p);await p.until(VIDEO,9000);await p.wait(1700);await p.run('window.at=[];window.held=0;0');await press(p,10);
            const r=await p.run('({held,long:at.slice(1).filter((t,i)=>t-at[i]>25).length,s:NightVideoOut.stats})'),all=Object.values(r.s.start).reduce((a,b)=>a+b,0),good=Object.entries(r.s.start).filter(([k])=>+k>=-13&&+k<=-6).reduce((a,[,b])=>a+b,0);
            check(r.held>=8&&r.long<=3,'瀏覽器晚通知 '+r.held+' 次，遊戲只漏 '+r.long+' 格');check(good>=all*.75,'每格提早 6–13 ms 開始：'+good+'／'+all);}),COLOUR+STALL],[
        p=>open(p).then(async()=>{await p.wait(1500);const zero=await p.run('lag.sort((a,b)=>a-b)[Math.floor(lag.length*.3)]');await play(p);await p.until(VIDEO,9000);await p.wait(500);const l=[];for(let i=0;i<4;i++){await p.wait(2500);l.push(Math.round((await p.run(DRIFT)-zero)*10)/10);}
            check(l.slice(1).every(v=>Math.abs(v+11)<=2),'圖畫得慢時，時鐘不會被拉晚：每 2.5 秒量一次，都在換圖前 11±2 ms 開始：'+l.join('、'));}),COLOUR+BUSY]].map(x=>[x]):[[
        [async p=>{await open(p,'',false);check(await p.run("!window.NightVideoOut&&!window.NightCpuBoost&&requestAnimationFrame.toString().includes('native code')"),'電腦：不用影片，也不空轉');}],
        [async p=>{await open(p,'&video=0');await play(p);check(await soon(p,SPIN)&&await p.run('!window.NightVideoOut'),'iPhone 加 video=0：只用空轉');},COLOUR],
        [async p=>{await open(p,'&boost=7');await play(p);check(await soon(p,SPIN)&&await p.run('!window.NightVideoOut&&NightCpuBoost.ms===7'),'iPhone 加 boost=7：只用空轉');},COLOUR]],[
        [async p=>{await open(p);await play(p);check(await soon(p,VIDEO),'iPhone 平常：影片在播，沒有空轉');await p.run('NightMarketDebug.shell.pause();0');await p.wait(400);
            check(await p.run('!NightVideoOut.on&&!NightCpuBoost.active&&document.getElementById("street").style.visibility===""'),'暫停：影片和空轉都停，換回原本的畫布');await p.run('NightMarketDebug.shell.resume();0');check(await soon(p,VIDEO),'繼續：又用影片');
            await p.run("Object.defineProperty(document,'hidden',{get:()=>window.away||false,configurable:true});window.away=true;document.dispatchEvent(new Event('visibilitychange'));0");await p.wait(400);check(await p.run('!NightVideoOut.on&&!NightCpuBoost.active'),'切到背景：影片和空轉都停');
            await p.run("window.away=false;document.dispatchEvent(new Event('visibilitychange'));if(NightMarketDebug.shell.state==='paused')NightMarketDebug.shell.resume();0");check(await soon(p,VIDEO),'回到遊戲：又用影片');
            await p.run("window.gl=document.getElementById('street').getContext('webgl2').getExtension('WEBGL_lose_context');gl.loseContext();setTimeout(()=>gl.restoreContext(),600);0");await p.wait(400);await p.until('!!window.NightMarketView',15000);await p.wait(300);await p.run('NightMarketDebug.shell.resume();0');
            const back=await soon(p,VIDEO),n=await p.run('NightVideoOut.stats.sent');check(back&&await soon(p,'NightVideoOut.stats.sent>'+(n+10),1000),'3D 畫面中斷再恢復：影片繼續收到新畫面');clean(p,'以上');},COLOUR],
        [async p=>{await open(p);await play(p);await soon(p,VIDEO);const stick=()=>p.run("Object.defineProperty(NightVideoOut.video,'currentTime',{get:()=>1,configurable:true});0");
            await stick();check(await soon(p,SPIN),'影片停住：換回畫布並空轉，'+await why(p));await p.run('delete NightVideoOut.video.currentTime;0');check(await soon(p,VIDEO,12000),'5 秒後影片正常，又用影片');
            await stick();await p.until('NightVideoOut.falls===3',20000).catch(()=>{});await p.run('delete NightVideoOut.video.currentTime;0');await p.wait(5600);check(await p.run('NightVideoOut.ok===false&&'+SPIN),'退回三次就不再用影片，'+await why(p));clean(p,'以上');},COLOUR]],pace,[
        [async p=>{await open(p);await play(p);check(await soon(p,SPIN)&&await p.run('NightVideoOut.ok===false'),'手機沒有這個功能：用空轉，'+await why(p));clean(p,'以上');},COLOUR+'delete window.VideoFrame;'],
        [async p=>{await open(p);await play(p);check(await soon(p,VIDEO)&&await p.run('forced===true&&!NightVideoOut.video.controls'),'Firefox 硬開播放控制列：關掉，不會跳出 Live Broadcast');clean(p,'以上');},COLOUR+FIREFOX],
        [async p=>{await open(p);await play(p);check(await soon(p,SPIN)&&await p.run("NightVideoOut.ok===false&&!NightVideoOut.video"),'影片不能在網頁裡播：不碰影片，用空轉，'+await why(p));},COLOUR+NOINLINE]],[
        [async p=>{await open(p);await p.run(EVERY+';0');await play(p);check(await soon(p,VIDEO),'畫面大小測試：影片在播');await p.wait(300);
            const tell=async(name,extra=()=>true)=>{await soon(p,'seen>=12');const r=await p.run("(()=>{const s=document.getElementById('street'),r={seen,odd:[...new Set(odd)],change:sizes.filter((v,i)=>i&&v!==sizes[i-1]).length,video:NightVideoOut.on&&s.style.visibility==='hidden',pinned:!!document.getElementById('view3d').style.height};seen=0;odd.length=0;sizes.splice(0,Math.max(0,sizes.length-25));return r;})()");
                check(r.seen>8&&!r.odd.length&&extra(r),name+'：看了 '+r.seen+' 格，尺寸換 '+r.change+' 次'+(r.odd.length?'，不對：'+r.odd.join('；'):'，每格都鋪滿、比例正確'));};
            await tell('剛開跑');
            const slide=async heights=>{for(const height of heights){await p.send('Emulation.setDeviceMetricsOverride',{width:393,height,deviceScaleFactor:2,mobile:true});await p.wait(18);}await p.wait(400);};
            const steps=(from,to)=>Array.from({length:14},(_,i)=>Math.round(from+(to-from)*(i+1)/14));
            await slide(steps(735,643));await tell('網址列滑出',r=>!r.change&&r.video&&r.pinned);
            await p.run('NightMarketDebug.shell.pause();0');await p.wait(300);await tell('暫停時重新對齊',r=>!r.pinned&&!r.video);
            await p.run('NightMarketDebug.shell.resume();0');await soon(p,VIDEO);await p.wait(200);await tell('繼續',r=>r.change===1&&r.video);
            await slide(steps(643,735));await soon(p,VIDEO);await tell('玩到一半畫面變高',r=>r.video);
            for(const name of ['按鈕退出全螢幕','按鈕回到全螢幕']){await p.run("document.getElementById('screen-btn').click();0");await p.wait(300);await soon(p,VIDEO);await tell(name,r=>r.change===1&&r.video);}
            await slide([600,735]);await p.send('Emulation.setDeviceMetricsOverride',{width:735,height:393,deviceScaleFactor:2,mobile:true});await p.wait(300);await soon(p,VIDEO);await tell('轉成橫的',r=>r.video);clean(p,'以上');},SIZES]]];
    if(shared&&!timing){groups.splice(groups.indexOf(pace),1);console.log('略過 每三張慢一張、按下常常漏格、螢幕只有 30 Hz：要在準時的電腦上跑');}
    for(const group of groups)await Promise.all(group.map(([run,script])=>chrome(run,{scripts:script?[script]:[]})));
    site.server.close();process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
