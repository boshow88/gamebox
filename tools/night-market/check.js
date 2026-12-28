'use strict';
// The checks to run after changing Night Market. Nothing here belongs to another game.
//   node tools/night-market/check.js                    quick ones, then real pages in Chrome
//   node tools/night-market/check.js --quick            only the quick ones, a few seconds
//   node tools/night-market/check.js --list             what would run, without running it
// Chrome: CHROME=/path/to/chrome, otherwise /usr/bin/google-chrome. The other games' checks run on GitHub
// after a push to main (tools/ci/checks.mjs); run them here only after changing js/arcade.js or js/shell-core.js.
const path=require('node:path'),{spawn}=require('node:child_process');
const ROOT=path.resolve(__dirname,'../..'),HERE='tools/night-market/',CHROME=process.env.CHROME||'/usr/bin/google-chrome';

// Pages as players use them.
const PAGES=['night/video-out-browser.js','night/screen-browser.js','night/recover-browser.js','night/loading-browser.js','night/one-layer-browser.js','night/idle-browser.js',
    'night/choice-browser.js','night/sound-browser.js','night/multitouch-browser.js','night/backswipe-browser.js',['night/final-browser.js','390'],'night/launch-browser.js','street/edge-line-browser.js'];
const args=process.argv.slice(2);
const page=item=>{
    const [file,first]=[].concat(item);
    return [HERE+file,first??CHROME];
};
function run(cmd){
    return new Promise(done=>{
        const from=Date.now(),child=spawn('node',cmd,{cwd:ROOT,stdio:['ignore','pipe','pipe']});let said='';
        const limit=setTimeout(()=>{said+='\n超過 4 分鐘';child.kill();},240000);
        for(const s of [child.stdout,child.stderr])s.on('data',d=>said+=d);
        child.on('close',code=>{clearTimeout(limit);done({cmd,ok:code===0,said,seconds:(Date.now()-from)/1000});});
    });
}
async function all(cmds,lanes){
    const left=cmds.slice(),bad=[];
    await Promise.all(Array.from({length:lanes},async()=>{
        while(left.length){
            const r=await run(left.shift());
            console.log((r.ok?'過  ':'沒過')+' '+r.seconds.toFixed(0).padStart(3)+' 秒  '+r.cmd[0].slice(HERE.length));
            if(!r.ok)bad.push(r);
        }
    }));
    return bad;
}
(async()=>{
    const {CHECKS}=await import('../ci/checks.mjs');
    const quick=CHECKS.filter(c=>c.group==='node'&&c.cmd[0].startsWith(HERE)).map(c=>c.cmd);
    const pages=args.includes('--quick')?[]:PAGES.map(page);
    if(args.includes('--list')){for(const cmd of [...quick,...pages])console.log(cmd.join(' '));console.log(quick.length+pages.length+' 項');return;}
    // Three pages at a time: more of them and the timing-sensitive ones fail for lack of processor.
    const from=Date.now(),bad=[...await all(quick,6),...await all(pages,3)];
    for(const r of bad)console.log('\n──── '+r.cmd.join(' ')+'\n'+r.said.trim().split('\n').slice(-25).join('\n'));
    console.log('\n'+(quick.length+pages.length)+' 項，'+(bad.length?bad.length+' 項沒過':'全過')+'，'+((Date.now()-from)/1000).toFixed(0)+' 秒');
    process.exitCode=bad.length?1:0;
})();
