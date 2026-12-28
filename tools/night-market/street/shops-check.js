// Run with node tools/night-market/street/shops-check.js
'use strict';
const assert=require('node:assert/strict');
const street=require('../../../js/games/night-market/street/whitebox.js');
const shops=require('../../../js/games/night-market/street/shop-modules.js');
const market=shops.create(street);
const span=market.rows.length*6;
const original=market.pack();
const slots=market.lots.slice();
const kinds=slots.map(l=>shops.types[l.id].kind);
assert.deepEqual(['獨立攤販','實體店面','店面延伸','留白'].map(k=>kinds.filter(v=>v===k).length),[4,3,2,1]);
assert.deepEqual(market.rows.slice(0,2),[['烤魷魚','套圈圈'],['蚵仔煎','豆花店']]);
const hash=mesh=>require('node:crypto').createHash('sha256').update(mesh.vertices).digest('hex');
// Original reference geometry, before extracting the shared primitives.
assert.equal(hash(street.build()),'0c27cb2b55d27ad399b8472b147a79b34d1b0c5e77d0fa56a51a86d7800ade7b');

for (let t=-3*span;t<=3*span;t+=.25) {
    const offsets=street.visibleCopies(t,span);
    assert(offsets[0]<=0 && offsets.at(-1)+span>=48);
    for (let i=1;i<offsets.length;i++) assert.equal(offsets[i]-offsets[i-1],span);
    assert.deepEqual(offsets,street.visibleCopies(t+span,span));
}
let swaps=0,projections=0;
for (const [i,saved] of slots.entries()) {
    assert.notEqual(saved.id,slots[(i+2)%slots.length].id, "Repeat across adjacent lots");
    const z0=6*Math.floor(i/2);
    for (const [id,model] of Object.entries(shops.types)) {
        const variants=new Set();
        for (const size of model.depths.length ? [0,1,2] : [1]) {
            market.change(i,id,size);
            const lot=market.lots[i];
            const v=lot.vertices;
            assert.equal(lot.side,saved.side);
            assert.equal(market.rows[Math.floor(i/2)][i%2],model.name);
            assert.equal(v.length%18,0);
            assert(v.every(Number.isFinite));
            variants.add(hash(lot));
            let back=false;
            for (let n=0;n<v.length;n+=6) {
                const x=v[n]*lot.side,z=v[n+2]-z0;
                assert(x>street.curb && x<=9 && z>=0 && z<=6, id+' crosses its lot');
                if (z+z0>=16.66 && z+z0<=17.12) assert(x>2.61,'Gate overlap');
                if (Math.abs(x-lot.front-lot.depth)<1e-5) back=true;
            }
            if (lot.depth) assert(back,'Missing back wall at configured depth');
            for (const {a,b} of lot.edges) {
                assert(a[0]===b[0] && a[1]===b[1] && b[2]>a[2]);
                for (const player of [-street.lane,0,street.lane]) for (const d of [4,6.65,12]) {
                    const [u,v]=street.project(a,street.camera,z0-d,player);
                    const [x,y]=street.project(b,street.camera,z0-d,player);
                    assert(Math.abs(v+(512-u)*(y-v)/(x-u)-street.camera.horizon)<1e-6);
                    projections++;
                }
            }
            if (id==='rings') {
                assert.equal(lot.toys.length,15);
                for (const [x,y,z] of lot.toys) assert(lot.edges.some(e=>e.tag==='shelf' &&
                    e.a[1]===y && e.a[2]<z && e.b[2]>z && Math.abs(Math.abs(e.a[0]-x)-.239)<1e-6));
            }
            slots.forEach((other,j)=>{if (j!==i) assert.equal(other,market.lots[j]);});
            swaps++;
        }
        assert.equal(variants.size,model.depths.length || 1);
    }
    market.change(i,market.defaults[i]);
}
assert.deepEqual(market.pack(),original);
console.log({swaps,projections,period:span,triangles:original.vertices.length/18});
