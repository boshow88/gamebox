'use strict';
// Main-thread cost of a hint away from the verified route in Continuous slide: two checkouts in
// alternating processes, each loading the scripts as the page does. The answer must be the same.
//   node tools/unshackle/perf.js [base] [next] [rounds]
const path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const ROOT=path.resolve(__dirname,'../..');
const CASES=[[12,0],[12,1],[18,1]];
async function child(root,size,seed){
    for(const f of ['js/games/unshackle/engine.js','js/generators/unshackle.js','js/games/unshackle/free.js'])require(path.join(root,f));
    const F=globalThis.UnshackleFree,puzzle=await F.generate(size,'easy',seed);
    // One legal drag of a single piece that leaves every verified route: a plain search is left.
    for(let k=0;k<size;k++)for(const d of [-.8,-.4,.4,.8]){
        const ps=puzzle.initial.slice();ps[k]+=d;
        if(!puzzle.model.canTravel(puzzle.initial,k,d))continue;
        const t=performance.now(),r=F.solve(puzzle,ps);
        if(r.status==='budget'||(r.visited||0)>20)return console.log(JSON.stringify({ms:performance.now()-t,answer:[k,d,r.status,r.solution]}));
    }
}
if(process.argv[2]==='child')child(process.argv[3],+process.argv[4],+process.argv[5]);
else{
    const [base=path.join(ROOT,'.cache/baseline'),next=ROOT]=process.argv.slice(2,4).map(p=>path.resolve(p)),rounds=Number(process.argv[4]||5);
    const median=v=>[...v].sort((a,b)=>a-b)[v.length>>1];
    for(const [size,seed] of CASES){
        const time={base:[],next:[]},answer={};
        for(let i=0;i<rounds;i++)for(const s of i%2?['next','base']:['base','next']){
            const r=JSON.parse(execFileSync('node',[__filename,'child',s==='base'?base:next,size,seed],{encoding:'utf8'}));
            time[s].push(r.ms);answer[s]=r.answer;
        }
        assert.deepEqual(answer.next,answer.base);
        console.log(JSON.stringify({pieces:size,seed,answer:answer.next.slice(0,3),baseMs:Math.round(median(time.base)),nextMs:Math.round(median(time.next)),times:+(median(time.base)/median(time.next)).toFixed(1),raw:time}));
    }
}
