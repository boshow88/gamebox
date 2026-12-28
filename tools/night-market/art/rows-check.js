// node tools/night-market/art/rows-check.js
// look=festive: the queue is one straight, evenly spaced file, the parked scooters stand straight, and
// both stay inside the space their obstacle takes. The loose rows of the default look are not touched.
// The curtain to slide under takes the sign's space: as wide, as low, open below between its two poles.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const base=path.resolve(__dirname,'../../../js/games/night-market')+'/';
const load=(file,name)=>new Function(fs.readFileSync(base+file,'utf8')+';return '+name)();
const Queue=load('assets/models/queue/model.js','I59Queue'),Parking=load('assets/models/stalls/parking.js','MarketParking');
const NightGeometry=require(base+'street/night-geometry.js');
const tiles=new Proxy({},{get:()=>[0,0,.05,1]});
const near=(a,b,why)=>assert(Math.abs(a-b)<1e-6,`${why}：${a}，應為 ${b}`);
// Guests are found by their round shadows, scooters by all their vertices.
function guests(role,neat,far=false){
    const g=NightGeometry(tiles,true),spots=[],contact=g.contact;
    g.contact=(x,y,z,...r)=>{spots.push([x,z]);return contact(x,y,z,...r);};
    Queue.build(g,role,far,true,neat);
    return {spots,mesh:g.finish()};
}
const box=mesh=>[0,2].map(k=>{let a=Infinity,b=-Infinity;for(let i=0;i<mesh.solid;i++){const v=mesh.vertices[i*11+k];a=Math.min(a,v);b=Math.max(b,v);}return [a,b];});
let count=0;
for(const far of [false,true]){
    const file=['head','middleA','middleB','tail'].flatMap((role,i)=>guests(role,true,far).spots.map(([x,z])=>[x,z+2.8*i]));
    file.forEach(([x,z],i)=>{near(x,0,'排隊的人沒對齊');if(i)assert(Math.abs(z-file[i-1][1]-.9333)<.002,'間隔不一樣');});
    for(const role of Queue.roles){
        const {mesh}=guests(role,true,far),[[x0,x1],[z0,z1]]=box(mesh);
        assert(x0>-.55 && x1<.55,'排隊超出車道');
        assert(z0>-.02 && z1<(role==='tail'||role==='single'?2.61:2.93),'排隊超出障礙範圍 '+role+' '+z1);
        // A backpack has a few more triangles than a shoulder bag: up to 4 % near, never more far away.
        assert(mesh.count<=(far?1:1.04)*guests(role,false,far).mesh.count,'整齊版變重 '+role);
        count++;
    }
}
for(const curb of [false,true])for(const role of ['head','red','blue','cream','end']){
    const build=lean=>{const g=NightGeometry(tiles,true);Parking(g,role,curb,lean);return g.finish();};
    const mesh=build(0),[[x0,x1],[z0,z1]]=box(mesh);
    near(x0,-x1,'機車沒有打直 '+role);
    assert(x1<.62 && z0>=0 && z1<=2.05,'機車超出障礙範圍 '+role);
    assert.equal(mesh.count,build(null).count);
    // park=slant: wider, still inside the lane.
    const slanted=box(build(.42));
    assert(slanted[0][0]>-.8 && slanted[0][1]<.8 && slanted[1][0]>=0 && slanted[1][1]<=2.05,'斜停超出障礙範圍 '+role+slanted);
    count++;
}
const Curtain=load('assets/models/sign/model.js','I59Curtain'),Sign=load('assets/models/sign/model.js','I59Sign');
const drawn=draw=>{const g=NightGeometry(tiles,true);draw(g);return g.finish();};
{
    const mesh=drawn(g=>Curtain(g)),[[x0,x1],[z0,z1]]=box(mesh);
    assert(x0>=-.6251 && x1<=.6251 && z0>=-.161 && z1<=.461,'布簾超出招牌的範圍 '+[x0,x1,z0,z1]);
    let low=Infinity,high=0;
    for(let i=0;i<mesh.solid;i++){
        const [x,y,z]=mesh.vertices.slice(i*11,i*11+3);
        if(y>.01 && Math.abs(x)<.50){low=Math.min(low,y);high=Math.max(high,y);assert(z>=0 && z<=.30,'布簾太厚');}
    }
    assert(low>=1.05 && low<1.08 && high>2.05,`布簾上下緣不對 ${low} ${high}`);
    assert(mesh.count<=1.5*drawn(g=>Sign(g,false)).count,'布簾變重');
}
assert(new Set(guests('head',false).spots.map(([x])=>x)).size>1,'預設版不該被改到');
console.log(`PASS 排隊與停車：整齊版 ${count} 段都對齊，沒有超出障礙範圍；布簾和招牌一樣大、下面是空的`);
