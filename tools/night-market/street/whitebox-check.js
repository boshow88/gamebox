// Run with node tools/night-market/street/whitebox-check.js. No WebGL or DOM required.
'use strict';
const assert = require('node:assert/strict');
const {build, camera, lane, period, rows, curb, project, visibleCopies} =
    require('../../../js/games/night-market/street/whitebox.js');
const {vertices, edges, split, stalls} = build();
const near = (actual, expected, eps=1e-7) =>
    assert(Math.abs(actual-expected)<eps, actual+' != '+expected);
assert(vertices.every(Number.isFinite));
assert.equal(vertices.length%18,0);
assert.equal(split%3,0);
assert.equal(stalls.length,rows.length*2);
assert.equal(period,6*rows.length);
const key = p=>p.map(Math.fround).join('/');
const points = new Set();
for (let i=0;i<split*6;i+=6) points.add(key([...vertices.slice(i,i+3)]));
const lenses=[camera, {focal:680, horizon:300, eye:2.7, follow:0},
    {focal:1150, horizon:520, eye:4.1, follow:1}];
let checks=0;
for (const tag of ['counter','curb','awning','shelf','facade','roofline','stripe']) {
    assert(edges.some(e=>e.tag===tag));
}
for (const {a,b} of edges) {
    assert(points.has(key(a)) && points.has(key(b)));
    assert(b[2]>a[2]);
    near(a[0],b[0]);
    near(a[1],b[1]);
    for (const c of lenses) for (const player of [-lane,-.65,0,.65,lane]) {
        for (const d of [4,5.45,8,16,30]) {
            const [u,v]=project(a,c,a[2]-d,player);
            const [x,y]=project(b,c,a[2]-d,player);
            near(v+(512-u)*(y-v)/(x-u),c.horizon);
            checks++;
        }
    }
}
for (const side of [-1,1]) {
    const line=stalls.filter(s=>s.side===side);
    for (const [i,s] of line.entries()) {
        assert(s.x-.19>curb);
        const next = i+1===line.length ? line[0].start+period : line[i+1].start;
        assert(next-s.end>.2,'Overlapping awnings');
        if (s.name!=='套圈圈') continue;
        assert.equal(s.toys.length,15);
        for (const {anchor:[x,y,z]} of s.toys) {
            // Test a bottom vertex of the actual doll and the actual shelf top.
            assert(points.has(key([x,y,z])));
            const shelf=edges.find(e=>e.tag==='shelf' && Math.abs(e.a[1]-y)<1e-6 &&
                e.a[2]<z && e.b[2]>z && Math.abs(e.a[0]-x)<.61);
            assert(shelf);
            for (const player of [-lane,0,lane]) for (const d of [4,8,16]) {
                const [u,v]=project([x,y,z],camera,s.start-d,player);
                const depth=camera.focal*(camera.eye-shelf.a[1])/(v-camera.horizon);
                near((u-512)*depth/camera.focal+player*camera.follow,x);
                near(depth+s.start-d,z);
            }
        }
    }
}
// Visibility changes must only add/remove invisible copies, even in reverse.
for (let k=-4;k<=4;k++) {
    const seam=period*k+.5;
    const before=visibleCopies(seam-.001), after=visibleCopies(seam+.001);
    assert(before[0]+period-.002<.1);
    for (const dz of before.slice(1)) assert(after.some(z=>Math.abs(z-dz+.002)<1e-7));
    for (const t of [seam-12,seam, seam+20]) {
        const copies=visibleCopies(t);
        assert(copies[0]<=0 && copies.at(-1)+period>48);
        for (let i=1;i<copies.length;i++) near(copies[i]-copies[i-1],period);
        near(visibleCopies(t+period)[0],copies[0]);
    }
}
// Preserve the previous aligned-demo failure as a measurable counterexample.
const w=3.70*602/1144, front=2.83+.07*w, x=2.83-.5*w, q=front/(.68*x+.32*front);
near(925*(front-x*q)/(7.2*(q-1)),179.335,.001);
console.log({stalls:stalls.length, edges:edges.length, checks, triangles:vertices.length/18});
