'use strict';
const {withBrowser}=require('../traffic/light-page'),{play,sets}=require('./browser');
const assert=require('node:assert/strict');
const ready=async p=>{
 for(let i=0;i<220;i++){
    if(await p.run(`(()=>{
        document.getElementById('skip-taps')?.click();
        const shell=window.NightMarketDebug?.shell;
        if(!document.documentElement.classList.contains('nm-loading') && window.NightMarketView && window.NightMarketCourse?.lab?.live && shell?.state==='idle')shell.start();
        return shell?.state==='playing';
    })()`))return;
    await p.wait(50);
 }
 throw Error(JSON.stringify(p.take()));
};
withBrowser('/usr/bin/google-chrome',async p=>{
 const [,,option]=process.argv;
 const widths=option?[+option]:[360,390];
 for(const w of widths){
    for(const id of ['relay','rescue','waves']){
        const log=await play(p,w,id,...sets[id]);
        assert.equal(log.at(-1).hit,0);assert.equal(log.at(-1).n,({relay:17,rescue:11,waves:6})[id]);
    }
    const wide={300:'up',307:'right',341:'up',349:'right'};
    for(const [name,q] of [['stationary','truck=parked'],['natural','room=wide']]){
        await play(p,w,name,'E2&'+q,wide,[294,321,338,344,362,381,465],{hit:0,n:11});
    }
    const f=Object.fromEntries(Object.entries(sets.relay[1]).map(([k,v])=>[k,({left:'right',right:'left'})[v]||v]));
    await play(p,w,'mirror','E3&mirror=1&v=11',f,[281,316,325,339,368,517,552,577,589,654],{hit:0,n:17});
    const q=p.base+'/games/night-market.html?lab=E3&v=19';
    await p.open(q,w,844);await ready(p);
    const again=await p.run(`(()=>{
        const d=NightMarketDebug,g=d.G,first=JSON.stringify(g.obstacles);
        for(let i=0;i<965&&d.shell.state==='playing';i++)d.update(1/60);
        const a=[d.shell.state,g.snacksEaten,document.querySelector('.overlay-title').textContent,g.trial.boarded];document.querySelector('#overlay-btn').click();
        return a.concat([d.shell.state,g.t,g.snacksEaten,first===JSON.stringify(g.obstacles)])
    })()`);
    assert.deepEqual(again,['over',9,'從地面通過',false,'playing',0,0,true]);
    console.log('same road after finish',w);
    // Real numpad codes must work regardless of Num Lock, including 5 (Clear).
    for(const numLock of [true,false]){
        const pad={left:4,right:6,up:8,down:5},off={4:'ArrowLeft',6:'ArrowRight',8:'ArrowUp',5:'Clear'};
        let at=0;
        for(const [frame,key] of Object.entries(sets.relay[1])){
            await p.run('for(let i='+at+';i<'+frame+';i++)NightMarketDebug.update(1/60)');
            at=Number(frame);
            const n=pad[key],event={code:'Numpad'+n,key:numLock?String(n):off[n],location:3};
            await p.send('Input.dispatchKeyEvent',{type:'rawKeyDown',...event});
            await p.send('Input.dispatchKeyEvent',{type:'keyUp',...event});
        }
        const result=await p.run('(()=>{const d=NightMarketDebug;for(let f='+at+';f<750;f++)d.update(1/60);return [d.G.snacksEaten,d.G.stumbles,d.G.trial.transferred]})()');
        assert.deepEqual(result,[17,0,true]);
        await p.run("document.getElementById('restart-btn').click()");
        console.log('PASS numpad',w,numLock);
    }
 }
}).catch(e=>{console.error(e);process.exitCode=1});
