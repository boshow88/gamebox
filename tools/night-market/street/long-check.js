// node tools/night-market/street/long-check.js
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base='../../../js/games/night-market/street/';
const G=require(base+'long-street.js');
const close=(x,y)=>Math.abs(x-y)<1e-5;
function audit(options,count=1000){
    const p=G.planner(options),rows=[];
    let pairs=0,quiet=0,arch=0,events=0;
    for(let i=0;i<count;i++){
        const window=p.at(i),r=window[0];
        assert(p.size<=G.ahead+G.behind+1);
        assert.equal(r.z,i*6);
        assert.equal(window.length,G.ahead+1);
        assert.equal(window.at(-1).i,i+G.ahead);
        assert.notEqual(G.family(r.ids[0]),G.family(r.ids[1]));
        for(const side of [0,1]){
            const id=r.ids[side];
            assert(G.quiet.includes(id)||(options.available||G.shops).includes(id));
            for(const prev of rows.slice(-3))assert.notEqual(G.family(id),G.family(prev.ids[side]));
        }
        if(rows.slice(-8).some(v=>v.key===r.key)){
            assert.equal(r.fallback,'pair');
            pairs++;
        }
        if(r.ids.every(id=>G.quiet.includes(id)))quiet++;
        if(r.arch){
            assert(r.busy);
            assert(r.ids.every(id=>G.quiet.includes(id)||['tea','tofu'].includes(id)));
            arch++;
        }
        if(r.event){
            events++;
            assert(!r.busy);
            assert.notEqual(r.event.lane,r.event.safe);
            for(const d of [-4.8,-2.4,0,2.6]){
                assert.equal(G.follow(window,r.event.z+d),r.event.safe);
            }
        }
        rows.push(r);
    }
    assert.equal(arch,count/G.section);
    assert.equal(events,count/G.section*4);
    console.log('G1',options.available?.length??G.shops.length,'shops,',count,'pairs,',pairs,
        'pair relaxations,',quiet,'quiet pairs,',events,'events,',arch,'arches,',p.size,'retained');
    if(!options.available)assert.equal(pairs,0);
    for(const i of [count-20,42,41,0,478,942,930,2]){
        const a=p.at(i);
        assert.deepEqual(a,rows.slice(i,i+a.length));
    }
    return rows;
}
const rows=audit({seed:25,route:42});
for(const available of [G.shops.slice(0,3),G.shops.slice(0,2),[]])audit({available});
const change=G.planner({seed:7944}),decor=G.planner({decor:8});
let different=0;
for(const r of rows){
    const other=change.at(r.i)[0];
    assert.deepEqual(other.event,r.event);
    assert.equal(other.arch,r.arch);
    assert.equal(other.busy,r.busy);
    assert.deepEqual(decor.at(r.i)[0].ids,r.ids);
    if(other.key!==r.key)different++;
}
assert(different>800);
assert(rows.some(r=>JSON.stringify(r.event)!==JSON.stringify(G.course(99,r.i).event)));
for(const hz of [24,60,120]){
    const p=G.planner();
    for(let frame=0;frame<hz*45;frame++){
        const i=Math.floor(frame*43.5/hz/G.span);
        assert.deepEqual(p.at(i)[0],rows[i]);
    }
}
// Exercise the actual atlas layout, including all optional road and S1 tiles.
const ctx=new Proxy({},{get:(t,k)=>k==='createLinearGradient'||k==='createRadialGradient'?
    ()=>({addColorStop(){}}):()=>{}});
global.document={createElement:()=>({getContext:()=>ctx})};
global.Path2D=function(){};
for(const [key,file] of Object.entries({NightStreet:'whitebox',NightShops:'shop-modules',NightShopArt:'night-shops',
    NightBlock:'night-block',NightShiba:'../assets/models/shiba',NightGeometry:'night-geometry',
    NightCatalog:'night-catalog',NightScooter:'night-scooter',NightRings:'night-rings',NightCutlet:'night-cutlet'})){
    global[key]=require(base+file);
}
global.LongStreet=G;
const M=require(base+'long-models');
const materials=eval(fs.readFileSync(require.resolve(base+'night-materials.js'),'utf8')+';NightMaterials');
const {uv}=NightCutlet.atlas(NightRings.atlas(materials.atlas(true,true)));
const taken=[];
for(const [key,rect] of Object.entries(uv)){
    const [x,y,X,Y]=rect.map(v=>v*1024);
    assert(x>=5&&y>=5&&X<=1019&&Y<=1019,key);
    for(const [id,l,t,r,b] of taken)assert(X+10<=l||x>=r+10||Y+10<=t||y>=b+10,key+' overlaps '+id);
    taken.push([key,x,y,X,Y]);
}
function points(g,check){
    const {vertices:v}=g.finish();
    assert(v.length && v.every(Number.isFinite));
    for(let i=0;i<v.length;i+=11)check(v[i],v[i+1],v[i+2]);
}
const nearVendors=new Map();
for(const far of [false,true]){
    for(const id of [...G.shops,...G.quiet])for(const side of [-1,1]){
        const g=NightGeometry(uv,true,far);
        M.lot(g,side,id,far);
        if(['squid','corn','tofu','tea','rings','cutlet-shop'].includes(id)){
            const range=(g.cutlet||g.rings)?.parts.vendor;
            const cost=range?(range[1]-range[0])/3:g.actorTriangles;
            assert(cost>0,id+' missing vendor');
            if(far)assert(cost<nearVendors.get(id+side),id+' did not simplify vendor');
            else nearVendors.set(id+side,cost);
        }
        points(g,(x,y,z)=>{
            assert(side*x>NightStreet.curb,id+' crosses curb');
            assert(z>=0&&z<=G.span,id+' outside lot');
            if((G.quiet.includes(id)||id==='tofu'||id==='tea')&&Math.abs(z-3)<.28)
                assert(side*x>2.61,id+' near gate post');
        });
    }
    for(let variant=0;variant<8;variant++){
        const g=NightGeometry(uv,true,far),edges=[new Set(),new Set()];
        M.block(g,variant,far);
        points(g,(x,y,z)=>{
            assert(z>=0&&z<=G.span);
            if(close(y,0)&&close(Math.abs(x),NightStreet.curb)&&(z===0||z===G.span))
                edges[+(z>0)].add(Math.sign(x));
        });
        assert.deepEqual(edges,[new Set([-1,1]),new Set([-1,1])]);
    }
}
// ?quiet=more: about three quiet fronts in ten, never two facing each other, and no steady beat:
// from one stall to five in a row, each of them often enough to be noticed.
{
    let quiet=0,total=0;
    const runs={};
    for(let seed=1;seed<=40;seed++){
        const plan=G.planner({seed,route:42,archAt:i=>i>5&&i%45===20,rest:true}),since=[0,0];
        for(let i=0;i<300;i+=15)for(const row of plan.at(i).slice(0,15)){
            const still=row.ids.map(id=>G.quiet.includes(id));
            assert(!(still[0]&&still[1]),'two quiet fronts face each other');
            still.forEach((yes,side)=>{
                total++;quiet+=yes;
                if(yes)runs[since[side]]=(runs[since[side]]||0)+1;
                since[side]=yes?0:since[side]+1;
                assert(since[side]<=8,`seed ${seed} row ${row.i}: ${since[side]} stalls without a rest`);
            });
        }
    }
    assert(quiet/total>.25&&quiet/total<.31,'quiet share '+quiet/total);
    for(const n of [1,2,3,4,5])assert(runs[n]/quiet>.07&&runs[n]/quiet<.45,n+' stalls in a row: '+runs[n]/quiet);
}
console.log('PASS G1',different,'changed pairs, identical route;',taken.length,'atlas rectangles; 48 lot views, 16 blocks');
