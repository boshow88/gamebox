// node tools/night-market/course/road-style-check.js
// The seam between the shared street and one kind of road (js/games/night-market/course/road-style.js):
// what a style may change, that a run leaves nothing behind for the next one, and that neither the
// course nor the game asks which style it is.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ROOT}=require('../page.js'),{load}=require('../pace/load.js'),{survey}=require('../pace/sim.js'),{entryQuery}=require('../night/run.js');
const FUNS=['old','patterns'];
const open=(fun,route=343)=>load(entryQuery(route,false,'&fun='+fun));
const plain=v=>JSON.stringify(v,(k,x)=>k==='event'||k==='approach'||k==='exitTail'?x&&(x.id??x.z??true):x);

// Only the long run has styles: a drill and the plain course keep the usual road.
for(const q of [entryQuery(343).replace('lab=live','lab=E1'),entryQuery(343).replace('lab=live&',''),'course=chunks&route=343&fun=patterns'])
    assert.equal(load(q).course.style.name,null,q);
const roads=new Map();
for(const fun of FUNS){
    const sim=open(fun), road=()=>{const s=survey(sim,60);return plain([s.obstacles,s.snacks,s.rests,s.gates]);};
    assert.equal(sim.course.style.name,fun==='old'?null:fun,fun);
    assert(Object.isFrozen(sim.course.style),fun+' can be changed from outside');
    const first=road();
    assert.equal(road(),first,fun+': the second run is not the first one again');
    assert.notEqual(plain(survey(open(fun,12),60).obstacles),plain(survey(open(fun),60).obstacles),fun+': every route is the same');
    roads.set(first,[...(roads.get(first)??[]),fun]);
}
assert.equal(roads.size,FUNS.length,'styles that lay the same road: '+[...roads.values()].filter(l=>l.length>1).join(' | '));
for(const f of ['js/games/night-market/game.js','js/games/night-market/course/course-chunks.js','js/games/night-market/course/night-lab.js','js/games/night-market/course/night-scenes.js'])
    for(const l of fs.readFileSync(path.join(ROOT,f),'utf8').split('\n')){
        const code=l.replace(/\/\/.*/,'');
        assert(!/\b(NightPatterns)\b|\bfun\s*[=!]==?|style\.name/.test(code),f+' asks for a style by name: '+l.trim());
    }
console.log('路面玩法：'+FUNS.length+' 種各自不同，重開一局完全一樣，課程和遊戲都不認名字');
