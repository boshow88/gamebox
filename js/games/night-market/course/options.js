'use strict';
// I1 experiments for the 3D page, chosen in the address (see docs/night-market/research/runner-research.md):
//   pace=slow      15 → 29 m/s in 90 s becomes 11 → 19 m/s in 150 s
//   top=23         with pace=slow: after those 150 s, 19 → 23 m/s over another 120 s
//   course=chunks  shaped chunks: long stall rows, truck routes on every street,
//                  snack trails that show the way, longer rests
//   dodge=soft     with chunks only: a late dodge counts only at a gold-baited wall head,
//                  in a slightly wider window (0.30 s), for less heat; snack streaks give more heat
//   roofs=market  I5 market canopies on the three lanes (chunks only)
//   roofs=return  I5.1 second ramp on centre-start leaps
//   roofs=flow    I5.2 interleaved canopy routes
//   exits=open    I5.3 one of two stall rows ends early (roofs=flow and dodge=soft only)
//   exits=snack   the same gaps, and the snacks after them lead into the opened lane
//   pillars=mix   I5.4 weave becomes pillars in the middle lane, short side walls and
//                 now and then an oncoming scooter (roofs=flow and dodge=soft only)
//   pillars=static the same without scooters
//   hurdles=choice I5.5 rhythm rows give each lane its own answer: jump, slide or straight
//   hurdles=ahead  …and some end in a short canopy or a wall that rewards lining up early
//   hurdles=combo  …and some chain two or three moves in the gold lane (all need roofs=flow, dodge=soft)
//   trails=basic   I5.6 snack lines follow the real jump and slide, gold where the move is needed
//   trails=full    …plus turns in the air, canopy gaps and canopy hand-overs
//   trails=arc     trial: extend full arcs with ordinary snacks and a three-point landing
//   trails=rare    I5.6b C: evenly spaced guides with a single gold target
//   trails=glide   I5.6d: one midpoint per swipe, including approaches to real obstacles
//   trails=motion  I5.6c: C with higher jumps, eased lane changes and A/C snack paths
//   cut=close      I5.6e, with trails=glide only: the swipe around an obstacle sits closer to it
//   levels=choice  I5.7: a short street line into the next ramp beside an empty side canopy
//                  (needs trails=rare, motion or glide; see roof-returns.js)
//   traffic=greed  I5.9 G, with trails=glide only: a queue scooter's own snacks run toward it in
//                  its lane and wait in the empty lane beside (see oncoming-greed.js)
//   traffic=exit   I5.9 X, requires glide and exits. Short walls unless alley=long.
//   traffic=mix    G and X share the cooldown and a limit of one per rest group.
//   practice=exit  repeat X with traffic=exit. riders=bear makes only G/X lane-only.
//   greed=early    …with traffic=greed: the line ends 0.04 s earlier (0.34 s before the meeting
//                  point instead of 0.30 s), for a longer swipe after the last bite
//   practice=greed …with traffic=greed: a short repeat course of that encounter, mirrored in
//                  turn, marked as practice and never recorded as a score
//   rhythm=split  after the speed cap, place rewards between challenges (chunks only)
//   start=peak    start at the cap without skipping the first district (chunks only)
//   fun=patterns  the twenty sections (patterns.js). The home entry (lab=live&home=1) turns it on by
//                 itself, with canopy=stalls, leap=high, color=calm, look=festive, bear=light, quiet=more,
//                 view=high, forms=whole and exit=close; the same names with =old turn them off
//   forms=fixed   …with fun=patterns: the twenty sections exactly as written, without variations
//   forms=whole   …the twenty with their variations, but never the first half of one with the second of another
//   exit=close    …with fun=patterns: two walls, out through the middle and a visitor right behind the exit,
//                 about every two minutes; the ones the sections already have come as close
//   forms=A1 or A1C3   …only this one, or the first half of one and the second of another, to try it
// game.js reads window.NightMarketTuning and window.NightMarketCourse once, at load.
// Without them (the 2D page, the plain 3D page) the game is unchanged.
// Units: metres along the road from the runner's start, lanes -1, 0, 1.
const NightCourseOptions=(()=>{
    const params=new URLSearchParams(globalThis.NightPlayer?.search??location.search);
    const slow=params.get('pace')==='slow', chunks=params.get('course')==='chunks';
    const soft=chunks && params.get('dodge')==='soft';
    const split=params.get('rhythm')==='split', peakStart=params.get('start')==='peak';
    const flow=chunks && params.get('roofs')==='flow';
    const reentry=flow || (chunks && params.get('roofs')==='return');
    const market=chunks && (reentry || params.get('roofs')==='market')?MarketRoofs:null;
    const exits=flow && soft && ['open','snack'].includes(params.get('exits'))?params.get('exits'):null;
    const pillars=flow && soft && ['mix','static'].includes(params.get('pillars'))?params.get('pillars'):null;
    const hurdles=flow && soft && ['choice','ahead','combo'].includes(params.get('hurdles'))?params.get('hurdles'):null;
    const trails=flow && soft && ['basic','full','arc','rare','motion','glide'].includes(params.get('trails'))?params.get('trails'):null;
    const glide=trails==='glide',motion=trails==='motion'||glide,rare=trails==='rare'||motion;
    const cut=glide && params.get('cut')==='close'?'close':null;
    const levels=rare && params.get('levels')==='choice'?'choice':null;
    // Shared trials require an actual way out. Keep the standalone X lab independent.
    const exitLab=location.pathname?.endsWith('/night-market-i59-exit.html');
    const request=glide && !exitLab && params.get('traffic');
    const traffic=request==='greed' || (exits && ['exit','mix'].includes(request))?request:null;
    const useG=traffic==='greed'||traffic==='mix', useX=traffic==='exit'||traffic==='mix';
    const practice=traffic && traffic!=='mix' && params.get('practice')===traffic?traffic:null;
    const greedy=useG && params.get('greed')==='early'?'early':null;
    const alley=useX?(params.get('alley')==='long'?'long':'short'):null;
    const cast=chunks && !exitLab && params.get('art')==='review';
    // I5.9b follow-up. Older shared URLs retain their original pace and geometry.
    const lively=cast && slow && glide && !!traffic && params.get('lively')==='1';
    const riders=cast?'mixed':traffic && params.get('riders')==='bear'?'bear':null;
    // I5.9b only promotes an ordinary queue in the short, single-bear comparison.
    const plan=params.get('alleyPlan');
    const alleyPlan=slow && traffic==='mix' && riders && alley==='short' && ['slot','spread','repeat'].includes(plan)?plan:null;
    const center=pillars && glide && !practice && params.get('center')==='all'?'all':null;
    const fun=params.get('fun')==='patterns'?'patterns':null;
    const forms=fun==='patterns' && /^(fixed|whole|[A-G]\d([A-Ga-g]\d)?)$/.test(params.get('forms')||'')?params.get('forms'):null;
    const exit=fun==='patterns' && params.get('exit')==='close'?'close':null;
    // Plain snacks on a cream plate without the glow, gold ones as before. plate=old: the white plate.
    const plate=fun==='patterns' && params.get('plate')!=='old'?'cream':null;
    const tuning=[];
    // Keep the 0.31 s rise and leave the one-jump peak below the roof lip.
    if(motion)tuning.push(c=>Object.assign(c,{jumpPeak:1.84,laneEase:.16}));
    // leap=high|mid: the camera stays down, so a jump is seen at its full height; high also raises the
    // jump itself. Same .62 s in the air and same fall on a swipe down, so every road keeps its timing.
    const leap=motion?{high:2.2,mid:1.84}[params.get('leap')]||0:0;
    if(leap)tuning.push(c=>Object.assign(c,{jumpPeak:leap,camFollow:0,fastFallV:14*leap/1.84}));
    // Long enough to see the cat tumble once and sit up.
    if(motion)tuning.push(c=>Object.assign(c,{crashSec:1.05}));
    if(glide)tuning.push(c=>Object.assign(c,{laneChangeSec:.16,laneEase:.30}));
    if(market)tuning.push(c=>Object.assign(c,{roofH:market.height,rampLen:market.entryLength}));
    if(slow)tuning.push(c=>Object.assign(c,{speedStart:11,speedMax:19,speedCapSec:150}));
    const top=slow?Number(params.get('top'))||0:0;
    if(top>19 && top<=24)tuning.push(c=>Object.assign(c,{speedTop:top}));
    // A group holds two or three chunks, then a rest of 4.5 s instead of 2 s.
    if(chunks)tuning.push(c=>Object.assign(c,{restSec:4.5,groupMin:6,groupMax:9}));
    // The alley pass looks ahead to the next rest through this setting.
    if(soft)tuning.push(c=>Object.assign(c,{lateDareOnly:true,lateWindow:.3,lateHeat:.25,comboHeat:.4}));
    if(chunks && fun==='patterns' && params.get('lab')==='live')tuning.push(NightPatterns.tune);
    // Last: its own speeds, jump and slide.
    if(tuning.length)window.NightMarketTuning=c=>tuning.forEach(f=>f(c));
    // Best scores are kept per kind of course. Stable suffix order keeps single-trial scores and
    // separates combinations, so this text may never change for an address that has one.
    let scoreMode=peakStart?(split?'peak-split':'peak'):split?'split':'default';
    if(market)scoreMode=[[flow?'market-flow':reentry?'market-return':'market',
        ...flow?Object.entries({exits,pillars,hurdles,trails,cut,levels,traffic,greed:greedy,practice,alley,riders,alleyPlan,center}).filter(([,v])=>v).flat():[]].join('-'),
        peakStart?'peak':'normal',split?'split':'original'].join('-');
    return Object.freeze({scoreMode,slow,chunks,soft,split,peakStart,flow,reentry,market,exits,pillars,hurdles,trails,glide,motion,rare,
        cut,levels,exitLab,traffic,useG,useX,practice,greedy,alley,riders,alleyPlan,center,cast,lively,fun,forms,exit,leap,plate});
})();
