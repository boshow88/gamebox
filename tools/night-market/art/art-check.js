// Run with node tools/night-market/art/art-check.js
'use strict';
const assert = require('node:assert/strict');
const base = '../../../js/games/night-market/street/';
const street = require(base + 'whitebox.js');
const shops = require(base + 'shop-modules.js');
global.NightGeometry = require(base + 'night-geometry.js');
global.NightShopArt = require(base + 'night-shops.js');
const block = require(base + 'night-block.js');

// Distinct UV ranges let us find each sign on the actual triangles without a DOM.
const uv = {cook:[.55,0,.7,1], host:[.75,0,.9,1], squid:[1,0,2,1], bean:[3,0,4,1]};
const tiles = new Proxy(uv, {get: (map,key) => map[key] ?? [0,0,.5,1]});
const market = block.pair(street,shops,[1,1]);
assert.deepEqual(market.rows.slice(0,2), [['烤魷魚','豆花店'],['蚵仔煎','套圈圈']]);
const baseline = [];
for (const illustrated of [false,true])
for (const left of [0,1,2]) for (const right of [0,1,2]) {
    market.change(0,'squid',left);
    market.change(1,'tofu',right);
    const {vertices,solid,count,detailStart} = block.painted(street,market,tiles,illustrated);
    assert(detailStart < solid && solid < count);
    for (const n of [detailStart,solid,count]) assert.equal(n%3,0);
    assert.equal(vertices.length,count*11);
    assert(vertices.every(Number.isFinite));
    const portraits = [new Set(),new Set()];
    const back = [0,0], signs = [[],[]];
    for (let i=detailStart*11; i<solid*11; i+=11) {
        const x=vertices[i], z=vertices[i+2], u=vertices[i+6], side=+(x>0);
        assert(z>=0 && z<=6 && Math.abs(x)>street.curb,'Detailed geometry crosses the lot');
        back[side]=Math.max(back[side],Math.abs(x));
        if(u>.51 && u<.95) {
            assert.equal(side,+(u>.72),'Wrong portrait on this side of the road');
            assert(vertices[i+7]>=0 && vertices[i+7]<=1);
            portraits[side].add(u);
        }
        if (u>=1) signs[side].push([x,vertices[i+1],z,u]);
    }
    for (const [side,sign] of signs.entries()) {
        assert(illustrated ? portraits[side].size>6 : portraits[side].size===0,
            'Expected wrapped portraits only on the new models');
        const lot = market.lots[side];
        assert(Math.abs(back[side]-lot.front-lot.depth)<.02,'Back wall does not follow depth');
        assert.equal(sign.length,6);
        if (!baseline[side]) baseline[side]=sign;
        assert.deepEqual(sign,baseline[side],'Sign moved when adjusting depth');
        const [a,b]=sign;
        assert((a[0]-b[0])*(a[3]-b[3])>0,'Mirrored lettering');
        for (const lane of [-street.lane,0,street.lane]) {
            let last=0;
            for (const distance of [14,8,6.65,4.5]) {
                const project=p=>street.project(p,street.camera,-distance,lane)[0];
                const w=Math.abs(project(a)-project(b));
                assert(w>last,'Sign width should increase on approach');
                if (distance>=6.65) for (const corner of [a,b])
                    assert(project(corner)>0 && project(corner)<1024,'Clipped at starting distance');
                last=w;
            }
        }
    }
}
console.log('PASS Night Market art: 2 model sets, 9 depth pairs, portrait UVs, lot boundaries, signs in all 3 lanes');
