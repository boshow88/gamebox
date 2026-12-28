'use strict';
// The orange lines along the road must not blink. Each time a street block passed the camera, the road used to
// cover them for a frame in both bottom corners (night-block.js, ground). Walks an empty road
// and counts the orange pixels of the left line, in 7 mm steps for the 70 cm after a block's joint has passed
// the camera (where it happened) and in larger ones after the joints within the block.
//   node tools/night-market/street/edge-line-browser.js [chrome]
const assert=require('node:assert/strict'),path=require('node:path');
const {serve,chrome,READY}=require('../perf/lib.js');
(async()=>{
    const site=await serve(path.resolve(__dirname,'../../..'));
    try{
        await chrome(async page=>{
            await page.send('Emulation.setDeviceMetricsOverride',{width:393,height:852,deviceScaleFactor:1,mobile:true});
            await page.navigate(site.base+'/games/night-market.html');
            await page.until(READY);
            await page.run('NightMarketDebug.shell.start()');
            const orange=await page.run(`(()=>{
                const {G,render}=NightMarketDebug,street=document.getElementById('street');
                G.obstacles.length=G.snacks.length=0;
                const small=document.createElement('canvas');small.width=90;small.height=100;
                const pen=small.getContext('2d',{willReadFrequently:true}),seen=[];
                const spots=[];
                for(let i=0;i<100;i++)spots.push(66+i*.007);
                for(const joint of [68,70])for(let i=0;i<20;i++)spots.push(joint+i*.035);
                for(const at of spots){
                    G.dist=at;render();
                    // From beside the cat down to where the line leaves the picture.
                    pen.drawImage(street,0,street.height*.6,street.width*.3,street.height*.18,0,0,90,100);
                    const px=pen.getImageData(0,0,90,100).data;let n=0;
                    for(let i=0;i<px.length;i+=4)if(px[i]>215 && px[i+1]>130 && px[i+1]<200 && px[i+2]<130)n++;
                    seen.push([at,n]);
                }
                return seen;
            })()`);
            const counts=orange.map(([,n])=>n),usual=[...counts].sort((a,b)=>a-b)[counts.length>>1];
            assert(usual>300,'The line is in the picture: '+usual);
            const lost=orange.filter(([,n])=>n<usual*.8).map(([at,n])=>[at.toFixed(3),n]);
            assert.equal(lost.length,0,'The line blinks, [metres run, orange pixels of '+usual+']: '+JSON.stringify(lost.slice(0,12)));
            assert.deepEqual(page.errors,[]);
            console.log('PASS: the road edge line stays whole over a street block ('+Math.min(...counts)+' to '+Math.max(...counts)+' orange pixels).');
        },{hold:true,bin:process.argv[2]});
    }finally{site.server.close();}
})().catch(e=>{console.error(e.message||e);process.exitCode=1;});
