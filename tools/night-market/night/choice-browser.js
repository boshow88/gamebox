'use strict';
// An iPhone tab while the run is stopped. At the skill stop a swipe must neither skip the choice nor
// take a card. On no card may it scroll the page: that slides the browser's toolbars back in, and
// then "swipe up to run again" needs a second swipe.
//   node tools/night-market/night/choice-browser.js [chrome] [checkout]
const path=require('node:path'),fs=require('node:fs');
const {ROOT,serve,chrome,READY,IPHONE}=require('../perf/lib');
const args=process.argv.slice(2),binary=args.find(a=>fs.statSync(a).isFile()),checkout=args.find(a=>a!==binary);
if(binary)process.env.CHROME=binary;
(async()=>{
    const site=await serve(path.resolve(checkout||ROOT));
    let bad=0;
    await chrome(async p=>{
        const check=(name,ok,seen)=>{if(!ok)bad++;console.log((ok?'PASS ':'FAIL ')+name+(ok?'':'：'+JSON.stringify(seen)));};
        const size=(width,height)=>p.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
        const wait=ms=>new Promise(r=>setTimeout(r,ms));
        const flick=async(x,y,far)=>{
            await p.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
            for(let i=1;i<=8;i++){await p.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-far*i/8}]});await wait(16);}
            await p.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        };
        const swipe=async(...a)=>{await flick(...a);await wait(700);};   // screen.js goes on once the page has stood still for a while
        const look=()=>p.run(`(()=>{const D=NightMarketDebug,o=document.getElementById('overlay');return {state:D.shell.state,
            choices:D.G.choices?.length||0,build:D.G.build.length,page:Math.round(scrollY),card:Math.round(o.scrollTop),
            long:o.scrollHeight>o.clientHeight+1,hint:!document.getElementById('roll-hint').hidden,full:document.querySelector('.game-shell').classList.contains('expanded')};})()`);
        const stop=(build,choices)=>p.run(`(()=>{const {G,shell}=NightMarketDebug;if(shell.state==='over'||shell.state==='idle')shell.start();G.choices=null;
            if(shell.state==='paused')shell.resume();G.build=${JSON.stringify(build)};G.choices=${JSON.stringify(choices)};shell.pause();return 0;})()`);
        const middle=id=>p.run(`(()=>{const r=document.querySelector(${JSON.stringify(id)}).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];})()`);
        const held=(a,b)=>b.state==='paused'&&b.choices===a.choices&&b.page===a.page&&!b.hint;
        await p.send('Emulation.setUserAgentOverride',IPHONE);
        await p.send('Page.addScriptToEvaluateOnNewDocument',{source:"Object.defineProperty(navigator,'standalone',{value:false});Element.prototype.requestFullscreen=undefined;Element.prototype.webkitRequestFullscreen=undefined"});
        await p.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
        await p.open(site.base+'/games/night-market.html?lab=live&home=1&route=343');
        await p.until(READY);
        await size(393,651);       // with the toolbars
        await p.run('location.reload();0');
        await wait(500);
        await p.until(READY);

        await stop([],['air','rush']);
        let a=await look();
        await swipe(...await middle('#choices .choice'),120);
        let b=await look();
        check('小畫面：上滑不會略過選能力，也不會放大',held({...a,page:b.page},b)&&!b.full,[a,b]);

        await p.run("document.getElementById('screen-btn').click();0");
        await wait(700);
        a=await look();
        check('全螢幕：選能力時不出現「往上滑繼續」',a.full&&!a.hint&&a.choices===2,a);
        await size(393,735);       // the toolbars are gone
        await p.run('scrollTo(0,300);0');
        await stop(['air'],['guard','rush']);
        a=await look();
        for(const [name,x,y,far] of [['卡片上往上滑',...await middle('#choices .choice'),150],['卡片上往下滑',...await middle('#choices .choice'),-150],['卡片外往上滑',196,690,200]]){
            await swipe(x,y,far);
            b=await look();
            check('全螢幕：'+name+'，頁面不動、選項還在',held(a,b),[a,b]);
        }
        const [cx,cy]=await middle('#choices .choice');
        await flick(cx,cy+130,130);await flick(cx,cy+130,130);
        await wait(700);
        b=await look();
        check('連續兩次上滑停在卡片上，不算點了卡片',held(a,b)&&b.build===a.build,[a,b]);
        await p.run('NightMarketDebug.shell.resume();0');
        b=await look();
        check('還沒選就不能繼續',b.state==='paused'&&b.choices===2,b);
        const lit=()=>p.run("[...document.querySelectorAll('#choices .choice')].map(c=>+c.classList.contains('picked')).join('')");
        const tap=async id=>{const [x,y]=await middle(id);for(const type of ['mousePressed','mouseReleased'])await p.send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});};
        await tap('#choices .choice:nth-child(2)');
        await tap('#choices .choice:nth-child(1)');
        let on=await lit();
        b=await look();
        check('點第二張：先亮框，再點別張沒有作用',on==='01'&&b.state==='paused',[on,b]);
        if(process.env.SHOT){await wait(120);fs.writeFileSync(process.env.SHOT,Buffer.from((await p.send('Page.captureScreenshot',{format:'png'})).data,'base64'));}
        await wait(600);
        b=await look();
        check('接著拿到那個能力並繼續跑',b.state==='playing'&&await p.run("NightMarketDebug.G.build.join()")==='air,rush'&&!b.choices,b);
        await stop(['air'],['guard','rush']);
        await p.run("dispatchEvent(new KeyboardEvent('keydown',{code:'Digit1'}));0");
        on=await lit();
        await wait(600);
        b=await look();
        check('按數字鍵也會亮框再繼續',on==='10'&&b.state==='playing'&&await p.run("NightMarketDebug.G.build.join()")==='air,guard',[on,b]);

        // The card stays lit for 0.35 s. A swipe that starts in that time is meant for the run: it is
        // kept and done as the run goes on. A finger that wobbles, or was down before, is not a swipe.
        const send=(type,...at)=>p.send('Input.dispatchTouchEvent',{type,touchPoints:at.map(([x,y])=>({x,y}))});
        const drag=async(x,y,dx,dy,ms=60)=>{await send('touchStart',[x,y]);for(let i=1;i<=4;i++){await wait(ms/4);await send('touchMove',[x+dx*i/4,y+dy*i/4]);}await send('touchEnd');};
        const soon=async(name,want,then,{wobble=0}={})=>{
            await stop(['air'],['guard','rush']);
            // On the ground in the middle lane, nothing in the way; then the highest and the lane it went to.
            await p.run(`(()=>{const G=NightMarketDebug.G;G.lane=G.fromLane=G.px=G.y=G.vy=0;G.slideT=-1;G.buffered=null;G.obstacles.length=0;scrollTo(0,300);
                window.__top=0;window.__lane=0;window.__slid=false;clearInterval(window.__see);window.__see=setInterval(()=>{G.graceT=3;__top=Math.max(__top,G.y);if(G.lane)__lane=G.lane;if(G.slideT>=0)__slid=true;},4);})()`);
            await wait(120);
            const [x,y]=await middle('#choices .choice'),page=(await look()).page;
            await then(x,y,async()=>{await send('touchStart',[x,y]);if(wobble){await wait(20);await send('touchMove',[x+wobble,y-wobble]);}await wait(40);await send('touchEnd');});
            const lit1=await lit();
            await wait(900);
            const b=await look(),got=await p.run("({jump:__top>.2,lane:__lane,slide:__slid,build:NightMarketDebug.G.build.join()})");
            check('剛選完：'+name,b.state==='playing'&&b.page===page&&got.build==='air,guard'&&got.jump===!!want.jump&&got.lane===(want.lane||0)&&got.slide===!!want.slide,[lit1,b,got]);
        };
        await soon('黃框還亮著就往上滑，一開跑就跳',{jump:true},async(x,y,tap)=>{await tap();await wait(40);await drag(x,y,0,-80);});
        await soon('黃框還亮著就往下滑，一開跑就滑行',{slide:true},async(x,y,tap)=>{await tap();await wait(40);await drag(x,y,0,80);});
        await soon('連滑兩下，兩下都算',{jump:true,lane:-1},async(x,y,tap)=>{await tap();await wait(30);await drag(x,y,-80,0,40);await wait(20);await drag(x,y,0,-80,40);});
        await soon('卡片關掉時還在滑，也算',{lane:1},async(x,y,tap)=>{await tap();await wait(200);await send('touchStart',[x,y]);await wait(350);await send('touchMove',[x+80,y]);await send('touchEnd');});
        await soon('點卡片時手指晃了一下，不算滑動',{},async(x,y,tap)=>{await tap();},{wobble:7});
        await soon('選完又輕碰一下，不算滑動',{},async(x,y,tap)=>{await tap();await wait(60);await drag(x,y,6,-6,40);});
        await soon('選之前就放著的手指，移動不算',{},async(x,y)=>{await send('touchStart',[x,y+150]);await p.run("dispatchEvent(new KeyboardEvent('keydown',{code:'Digit1'}));0");await wait(60);await send('touchMove',[x,y+50]);await wait(20);await send('touchEnd');});
        await p.run('clearInterval(__see);0');

        await size(568,320);
        await wait(300);
        await stop(['air','guard'],['scoop','rush','keep']);
        await wait(300);
        a=await look();
        await swipe(...await middle('.overlay-card'),90);
        b=await look();
        // The arcade shell shrinks a card that is too tall (js/arcade.js, fitOverlay); one still too tall scrolls.
        const seen=await p.run("[...document.querySelectorAll('#choices .choice')].map(c=>{const r=c.getBoundingClientRect();return [Math.round(r.top),Math.round(r.bottom),Math.round(r.height)]})");
        if(process.env.SHOT_SHORT)fs.writeFileSync(process.env.SHOT_SHORT,Buffer.from((await p.send('Page.captureScreenshot',{format:'png'})).data,'base64'));
        check('矮螢幕：三個選項都看得到、按得到，或卡片能捲',(seen.every(([t,b,h])=>t>=0&&b<=320&&h>=28)||a.long&&b.card>a.card)&&held(a,b),[seen,a,b]);

        await size(393,735);
        await p.run("document.querySelector('#choices .choice').click();NightMarketDebug.shell.pause();scrollTo(0,300);0");
        await wait(700);
        a=await look();
        await swipe(...await middle('.overlay-card'),120);
        b=await look();
        check('暫停：在卡片上滑一次就繼續，頁面不動',a.state==='paused'&&!a.hint&&b.state==='playing'&&b.page===a.page,[a,b]);
        await p.run('NightMarketDebug.shell.pause();scrollTo(0,300);0');
        a=await look();
        await swipe(196,300,150);
        b=await look();
        check('暫停：在卡片外滑一次就繼續，頁面不動',b.state==='playing'&&b.page===a.page,[a,b]);
        for(const [name,x,y] of [['卡片上',null],['卡片外',196,150]]){
            await p.run("NightMarketDebug.shell.gameOver({score:5,meta:{m:5,reason:'caught'}});0");
            await p.run('scrollTo(0,300);0');
            await wait(700);
            a=await look();
            await swipe(...(x?[x,y,110]:[...await middle('.overlay-card'),150]));
            b=await look();
            check('結束：在'+name+'滑一次就再跑一次，頁面不動',a.state==='over'&&!a.hint&&b.state==='playing'&&b.page===a.page,[a,b]);
        }
    });
    site.server.close();
    process.exitCode=bad?1:0;
})().catch(e=>{console.error(e);process.exit(1);});
