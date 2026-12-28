'use strict';
const {withBrowser}=require('../traffic/light-page'),{ride,drop,relay}=require('./run');
const fs=require('node:fs'),assert=require('node:assert/strict');
const out=require('./output')+'/shots/';
function setup(){
    const D=NightMarketDebug,{G}=D,r=NightMarketView.renderer;
    const gl=document.querySelector('#street').getContext('webgl2');
    const upload=gl.bufferSubData.bind(gl),paint=r.prop,animate=r.animate;
    let bytes=0,props=[],poses=[],f=0;
    gl.bufferSubData=(target,offset,data,...rest)=>{
        bytes+=(rest[1]||data.length)*data.BYTES_PER_ELEMENT;
        upload(target,offset,data,...rest);
    };
    r.prop=(id,x,z,...more)=>{props.push([id,x,+z.toFixed(2)]);paint(id,x,z,...more)};
    r.animate=(id,phase,z)=>{poses.push([id,phase,z]);animate(id,phase,z)};
    const composite=document.createElement('canvas'),ctx=composite.getContext('2d');
    composite.width=innerWidth;composite.height=innerWidth*1.5;
    const layers=['sky','street','actor'].map(id=>document.getElementById(id));
    window.stepTo=(end,shot)=>{
        while(f<end && !G.caught && D.shell.state==='playing'){D.update(1/60);f++}
        const status={f,x:G.px,y:G.y,slide:G.slideT,n:G.snacksEaten,hit:G.stumbles,caught:G.caught,state:D.shell.state};
        if(!shot)return status;
        bytes=0;props=[];poses=[];
        const t=performance.now();D.render();const draw=performance.now()-t;
        for(const layer of layers)ctx.drawImage(layer,0,0,composite.width,composite.height);
        return {...status,stats:{...r.stats},draw,bytes,props,poses,err:gl.getError(),image:composite.toDataURL('image/jpeg',.94).split(',')[1]};
    };
    const {x,y,width,height}=document.querySelector('#stage-pad').getBoundingClientRect();
    return {x:x+width/2,y:y+height*.64,state:D.shell.state,overflow:document.documentElement.scrollWidth-innerWidth};
}
async function play(page,w,id,lab,keys,frames,expected={}){
    const {send,run}=page;
    await page.open(page.base+'/games/night-market.html?lab='+lab,w,w===360?800:844);
    for(let i=0;i<130 && !await run("window.NightMarketDebug?.shell?.state==='playing'");i++)await page.wait(40);
    assert.deepEqual(page.take(),[]);
    let point=await run('('+setup.toString()+')()');
    assert.equal(point.state,'playing');assert.equal(point.overflow,0);
    const {x,y}=point;
    const tap=(type,dx=0,dy=0)=>send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+dx,y:y+dy}]});
    const log=[];
    for(const f of [...new Set([...Object.keys(keys).map(Number),...frames])].sort((a,b)=>a-b)){
        const shot=frames.includes(f),s=await run('stepTo('+f+','+shot+')');
        if(shot){
            assert.equal(s.err,0);
            fs.writeFileSync(out+w+'-'+id+'-'+String(f).padStart(3,'0')+'.jpg',Buffer.from(s.image,'base64'));delete s.image;
        }
        log.push(s);
        if(keys[f]){
            await tap('touchStart');await tap('touchMove',...({left:[-60,0],right:[60,0],up:[0,-60],down:[0,60]})[keys[f]]);await tap('touchEnd');
        }
    }
    fs.writeFileSync(require('./output')+'/results/'+w+'-'+id+'.json',JSON.stringify({lab,w,keys,log}));
    const s=log.at(-1);
    console.log(w,id,s.f,s.n,s.hit,s.caught,s.y,log.filter(a=>a.bytes).length);
    for(const [k,v] of Object.entries(expected))assert.equal(s[k],v,k);
    assert.deepEqual(page.take(),[]);
    const again=await run(`(()=>{
        const d=NightMarketDebug;
        document.querySelector('#pause-btn').click();
        const pause=d.shell.state;
        document.querySelector('#pause-btn').click();
        document.querySelector('#restart-btn').click();
        return [pause,d.shell.state,d.G.t,d.G.snacksEaten,d.G.stumbles]
    })()`);
    assert.deepEqual(again,['paused','playing',0,0,0]);
    return log;
}
const sets={
 relay:['E3&v=19',relay,[235,270,290,300,311,317,324,330,340,355,370,415,496,530,545,552,558,566,574,582,589,595,605,640,735],{hit:0,n:17}],
 early:['E1',{303:'left',326:'down',349:'left'},[300,303,309,315,324,350],{hit:1}],   // two frames later is clean since the smaller bodies of 2026-12-22
 late:['E1',{318:'left',326:'down',361:'left'},[318,331,344,351,360,364,378],{hit:1}],
 fall:['E1',{318:'left',349:'left'},[309,318,326,334,342,350,365,405],{n:10,hit:0}],
 fast:['E1',drop,[290,308,318,326,334,342,350,365,405],{n:11,hit:0}],
 miss:['E2',{300:'up',307:'right'},[302,315,324,332,338,352,368,425],{n:5,hit:0}],
 rescue:['E2',ride,[290,300,307,317,324,331,338,349,365,378,461],{n:11,hit:0}],
 park:['park&parking=street',{80:'right',132:'up',216:'left'},[112,148,198,229,246,258,270,285,298,317,348]],
 waves:['waves&bait=late&route=24&faster=10',{172:'left',227:'right',362:'left',442:'right',456:'right',577:'left',591:'left',632:'right'},[145,198,229,241,270,300,344,360,375,397,429,458,477,490,510,530,590,620,636,645,674,712]],
 C:['C&v=19',{150:'left',191:'right',221:'left',260:'right',292:'right',329:'left',360:'right',397:'left',428:'left',466:'right',497:'right'},[137,159,183,195,201,208,216,223,235,242,248,260,273,292,310,323,342,370,391,405,427,448,470,497,515,545],{hit:0,n:15}],
 wrong:['C&v=19',{150:'left',191:'right',221:'right'},[202,223,230,235,238,242,244,246],{hit:1,n:3}],
 alley:['alley&faster=20&parking=street',{359:'left'},[160,187,220,250,260,280,300,314,327,335,343,349,354,360,369,382,393]],
};
if(require.main===module)withBrowser('/usr/bin/google-chrome',async page=>{
 const args=process.argv.slice(2);
 for(const w of process.env.NIGHT_WIDTH?[+process.env.NIGHT_WIDTH]:[390,360])for(const id of args.length?args:Object.keys(sets))await play(page,w,id,...sets[id]);
}).catch(e=>{console.error(e);process.exitCode=1});
module.exports={play,sets,setup};
