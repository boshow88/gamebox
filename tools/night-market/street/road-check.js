// node tools/night-market/street/road-check.js
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../..');
const src=path.join(root,'js/games/night-market/street');
const game=fs.readFileSync(path.join(root,'js/games/night-market/game.js'),'utf8');
const {row,pose,box,touches,kinds,runner}=require(path.join(src,'night-road.js'));
const {lane}=require(path.join(src,'whitebox.js'));
const models=require(path.join(src,'road-models.js'));
const geometry=require(path.join(src,'night-geometry.js'));
const bike=require(path.join(src,'night-scooter.js'));
function prop(source,key){
    const match=new RegExp('\\b'+key+':\\s*([.0-9]+)').exec(source);
    assert(match,'Missing gameplay field '+key);
    return +match[1];
}
for(const [key,value] of Object.entries({...runner,laneX:lane}))assert.equal(prop(game,key),value,key);
for(const [key,kind] of Object.entries(kinds)){
    const line=game.split('const KINDS = {')[1].split('\n').find(s=>s.trimStart().startsWith(key+':'));
    for(const [field,value] of Object.entries(kind)){
        if(field==='trim')assert.equal(+game.match(/const trim = k.need === 'jump' \? ([\d.]+)/)[1],value);
        else assert.equal(prop(line,field),value,key+'.'+field);
    }
}
const uv={line:[0,0,1,1],snack:[0,0,1,1]};
const meshes=models.build(uv,geometry,bike);
for(const [key,m] of Object.entries(meshes)){
    assert(m.vertices.every(Number.isFinite));
    assert(m.count>0 && m.count%3===0 && m.count*11===m.vertices.length);
    for(let i=0;i<m.vertices.length;i+=11){
        const [x,y,z]=m.vertices.subarray(i,i+3);
        if(key==='sign' && y>4)continue; // overhead suspension cable
        assert(Math.abs(x)<lane/2,key+' leaks into another lane');
        assert(y>=-1e-4,key+' below ground');
        if(key==='sign' && y>.02)assert(y>=1.05-1e-5,'Blocked slide clearance');
        if(key!=='sign')assert(z>=-.01 && z<=(kinds[key]?.len??.05)+.01,key+' outside length '+z);
    }
}
let trials=0;
for(const block of ['queue','cart']){
    const seen=new Set();
    for(const mirror of [false,true])for(let rotation=0;rotation<3;rotation++){
        const order=row(block,rotation,mirror);
        seen.add(order.join(','));
        for(const [i,id] of order.entries())for(const speed of [15,29,43.5])for(const action of ['run','jump','slide']){
            const x=(i-1)*lane;
            const clear=(id==='sign'&&action==='slide')||(id==='scooter'&&action==='jump');
            let hit=false;
            for(let step=12;step>=-65;step--){
                const gap=step/20,p=pose(action,gap,speed);
                for(const [j,kind] of order.entries()){
                    if(!touches(box(kind,(j-1)*lane,gap),x,p))continue;
                    assert.equal(j,i,'incorrect adjacent hit');
                    hit=true;
                }
            }
            assert.equal(hit,!clear,id+' '+action+' '+speed);
            trials++;
        }
    }
    assert.equal(seen.size,6);
}
const probe=(id,y,head,gap=0)=>touches(box(id,0,gap),0,{y,head});
assert(!probe('scooter',.85,2) && probe('scooter',.849,2));
assert(!probe('scooter',0,1.7,.001) && !probe('scooter',0,1.7,-1.501));
assert(!probe('sign',0,1.05) && probe('sign',0,1.051));
for(const id of ['queue','cart'])assert(probe(id,4,5));
console.log('PASS R1',trials,'trajectories; triangles',Object.fromEntries(Object.entries(meshes).map(([k,m])=>[k,m.count/3])));
