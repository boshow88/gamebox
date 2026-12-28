// I5.9 L. Headless Chrome for the i59-light tools: a no-store static server on the working
// tree, frames held (requestAnimationFrame never fires, so a run depends only on its inputs),
// and a DevTools socket. withBrowser(chrome, async page => …) cleans up whatever happens.
//   page.base               http://127.0.0.1:<port>
//   page.send(method,p)     a DevTools command
//   page.run(expr,await?)   evaluate in the page and return the value
//   page.open(url,w,h)      phone metrics (DPR 2, touch) and navigate; resolves on load
//   page.errors             exceptions and console errors since the last take()
'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {openChrome}=require('../chrome.js');
const root=path.resolve(__dirname,'../../..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.json':'application/json'};
const hold=`(()=>{let id=0;const held=new Map();
    window.requestAnimationFrame=f=>{held.set(++id,f);return id;};
    window.cancelAnimationFrame=i=>held.delete(i);
    try{localStorage.setItem('gamebox:lang','"zh"');}catch{}
})();`;

async function withBrowser(chrome,fn){
    const server=http.createServer((q,r)=>{
        const file=path.resolve(root,'.'+decodeURIComponent(new URL(q.url,'http://x').pathname));
        if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){r.writeHead(404);r.end();return;}
        r.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
        r.end(fs.readFileSync(file));
    });
    await new Promise(done=>server.listen(0,'127.0.0.1',done));
    const port=server.address().port;
    try{
        const page=await openChrome({bin:chrome,scripts:[hold],flags:['--explicitly-allowed-ports='+port]});
        const open=async(url,width,height)=>{
            await page.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:2,mobile:true});
            await page.navigate(url);
        };
        try{return await fn({...page,open,base:'http://127.0.0.1:'+port});}finally{await page.close();}
    }finally{server.close();}
}
// Lay out labelled frames on a blank page: rows of {label, cells:[{src, title, at, size}]}.
// zoom > 0 crops around `at` (CSS px of the frame of `size`) at that many times CSS scale.
function sheetScript(rows,cols,cell,zoom,left=70){
    return `(async()=>{
        const rows=${JSON.stringify(rows)},cols=${cols},cw=${cell[0]},ch=${cell[1]},zoom=${JSON.stringify(zoom)};
        const pad=4,head=18,left=${left};
        const cv=document.createElement('canvas');cv.width=left+cols*(cw+pad);cv.height=head+rows.length*(ch+pad);
        const g=cv.getContext('2d');g.fillStyle='#111';g.fillRect(0,0,cv.width,cv.height);
        g.font='13px sans-serif';
        const load=s=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=s;});
        for(let r=0;r<rows.length;r++){
            const row=rows[r],y=head+r*(ch+pad);
            g.fillStyle='#fff';
            for(const [i,line] of row.label.split('\\n').entries())g.fillText(line,4,y+16+i*15);
            for(let c=0;c<row.cells.length;c++){
                const cell=row.cells[c];if(!cell)continue;
                const x=left+c*(cw+pad);
                if(r===0){g.fillStyle='#fd8';g.fillText(cell.title,x+2,13);}
                const img=await load(cell.src);
                if(zoom&&cell.at){
                    const s=img.width/cell.size[0],w=cw/zoom*s,h=ch/zoom*s;
                    const sx=Math.max(0,Math.min(img.width-w,cell.at[0]*s-w/2)),sy=Math.max(0,Math.min(img.height-h,cell.at[1]*s-h*.62));
                    g.drawImage(img,sx,sy,w,h,x,y,cw,ch);
                }else g.drawImage(img,x,y,cw,ch);
            }
        }
        return cv.toDataURL('image/jpeg',.88);
    })()`;
}
module.exports={root,withBrowser,sheetScript};
