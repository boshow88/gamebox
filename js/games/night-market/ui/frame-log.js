'use strict';
// Optional, local-only diagnostics. Time real game draws, not a second RAF
// loop. Attribute the interval to the scene submitted at its start. No GPU
// readback, storage, network or DOM updates in the sampling path.
(()=>{
    const params=new URLSearchParams(globalThis.NightPlayer?.search??location.search),panel=document.getElementById('frame-log');
    if(!panel || params.get('log')!=='1')return;
    const study=window.NightStudy,recording=!!study?.record;
    const button=panel.querySelector('button'),status=panel.querySelector('span'),field=panel.querySelector('textarea');
    const groups=[],slow=[],recent=[],prev={};
    // Count intervals, not callbacks: on a high-refresh screen an unused
    // callback between two normal 60 Hz game draws can be routine.
    const gaps=new Uint32Array(3),withSkip=new Uint32Array(3),multiStep=new Uint32Array(3);
    // The browser timestamp drives the accumulator. Actual callback entry
    // can drift independently. Keep the largest single gap between draws.
    const metric=()=>({bins:new Uint32Array(501),n:0,max:0});
    const draw=metric(),stamp=metric(),arrival=metric(),work=metric(),update=metric(),
        street=metric(),props=metric(),actors=metric(),overlay=metric();
    const metrics=[draw,stamp,arrival,work,update,street,props,actors,overlay];
    function sample(m,ms){
        m.n++;
        m.bins[Math.min(500,Math.max(0,Math.round(ms)))]++;
        m.max=Math.max(m.max,ms);
    }
    let entry,rafTime,stampGap,entryGap,remaining,insideDraw,inFrame;
    let streak,longest;
    const late={stamp:0,arrival:0,skipOnly:0,near:0,prior:0,update:0};
    const examples=new Map();
    // Baselines matter: a frequent event will also occur around many hitches.
    const contexts=['前幀補路','本幀補路','前幀換街景','前幀吃小吃','前幀震動']
        .map(name=>({name,n:0,late:0}));
    function count(ctx,ms){
        ctx.n++;
        if(ms>=25)ctx.late++;
    }
    function resetGap(){
        stampGap=entryGap=0;
        remaining=null;
    }
    function cut(){
        study?.cut();
        last=entry=rafTime=null;
        insideDraw=inFrame=false;
        streak=0;
        resetGap();
        if(extra)probe.cut();
    }
    // Compare decisions on the same RAF stream. Replay the original
    // accumulator only, with no second world, draw or animation callback.
    const compare=['grace','steady'].includes(params.get('cadence'));
    const extra=!!study || (compare && params.get('layout')==='cache');
    const detailed=!!study || (extra && ['probe','passive'].includes(params.get('input')));
    const baseline={},trial={};
    let balance,borrowed,deferred;
    function tick(c,now){
        if(c.last!==null){
            const ms=now-c.last;
            c.n++;
            if(ms>=25)c.late++;
            if(ms>=40)c.slow++;
        }
        c.last=now;
    }
    // Count callback intervals, including those that never draw. An input
    // flag indicates overlap, not causation. No coordinates or action history.
    function inputProbe(){
        const events=['down','swipe','up','recent','quiet','clock'];
        const counts=Object.fromEntries(events.map(name=>[name,{n:0,late:0}]));
        const wait=metric();
        const delivery=metric(),handler=metric(),before=metric(),after=metric();
        let pressStart,pressEnd,paired,skippedNext,follow,downInDraw,pressLate,pressSlow;
        function press(stamp,entered,ended){
            gesture('down');
            // Some browsers use a different event time origin. Ignore those samples.
            if(stamp>0 && stamp<=entered && entered-stamp<60000)sample(delivery,entered-stamp);
            sample(handler,ended-entered);
            pressStart=entered;
            pressEnd=ended;
            downInDraw=true;
        }
        let pending,age,swipeTime,lastGap,late,shortBefore,shortAfter,skipAfter;
        function cut(){
            pending={down:false,swipe:false,up:false};
            age=3;
            swipeTime=lastGap=null;
            follow=downInDraw=false;
        }
        function start(){
            for(const k of events)counts[k].n=counts[k].late=0;
            late=shortBefore=shortAfter=skipAfter=0;
            paired=skippedNext=pressLate=pressSlow=0;
            for(const m of [wait,delivery,handler,before,after]){
                m.n=m.max=0;
                m.bins.fill(0);
            }
        }
        function gesture(kind){
            pending[kind]=true;
            age=0;
            if(kind==='swipe' && swipeTime===null)swipeTime=performance.now();
        }
        function callback(ms,advanced,now){
            if(ms!==null){
                if(detailed){
                    if(follow && ms<12.5){paired++;if(!advanced)skippedNext++;}
                    follow=pending.down && ms>=25;
                    if(follow){
                        sample(before,pressStart-entry);
                        sample(after,now-pressEnd);
                    }
                }
                if(pending.down)count(counts.down,ms);
                if(pending.swipe)count(counts.swipe,ms);
                if(pending.up)count(counts.up,ms);
                count(age<3?counts.recent:counts.quiet,ms);
                if(ms>=25){
                    late++;
                    if(lastGap!==null && lastGap<12.5)shortBefore++;
                }
                if(lastGap>=25){
                    if(ms<12.5)shortAfter++;
                    if(!advanced)skipAfter++;
                }
            }
            lastGap=ms;
            pending.down=pending.swipe=pending.up=false;
            age++;
        }
        function draw(start,t){
            if(downInDraw && last!==null && t>prev.t){
                if(start-last>=25)pressLate++;
                if(start-last>=40)pressSlow++;
            }
            downInDraw=false;
            if(swipeTime!==null){sample(wait,start-swipeTime);swipeTime=null;}
            if(last!==null && t>prev.t && prev.clock)count(counts.clock,start-last);
            prev.clock=last!==null && Math.floor(prev.t*10+1e-7)!==Math.floor(t*10+1e-7);
        }
        const pair=c=>c.late+'/'+c.n;
        function lines(){
            return ['回呼進入（≥25ms次數/樣本）按下 '+pair(counts.down)+' 滑動 '+pair(counts.swipe)+
                    ' 放開 '+pair(counts.up)+' 事件當次及後兩次 '+pair(counts.recent)+' 其餘 '+pair(counts.quiet),
                '回呼≥25ms 共'+late+'次 前次<12.5ms '+shortBefore+' 後次<12.5ms '+shortAfter+' 後次無更新 '+skipAfter,
                ...(detailed?[
                    '按下事件到處理 '+delivery.n+'筆 中位/P95/P99/最長ms '+stats(delivery)+' 處理本身 '+stats(handler),
                    '按下且回呼≥25ms '+before.n+'筆 前回呼到處理 '+stats(before)+' 處理完到下次回呼 '+stats(after),
                    '其中後次<12.5ms '+paired+' 後次短且無更新 '+skippedNext+' 含按下的繪製間隔≥25/≥40ms '+pressLate+'/'+pressSlow
                ]:[]),
                '滑動判定至下次繪製 '+wait.n+'筆 中位/P95/P99/最長ms '+stats(wait)+
                    ' 換秒數後繪製≥25ms/樣本 '+pair(counts.clock)];
        }
        return {start,cut,gesture,press,callback,draw,lines};
    }
    const probe=extra?inputProbe():null;
    function begin(time,delta,step,due,early,defer){
        const now=performance.now();
        study?.begin(time,delta,now,due||early);
        if(compare){
            balance+=delta;
            if(balance>=step){
                tick(baseline,now);
                while(balance>=step)balance-=step;
            }
            if(early)borrowed++;
            if(defer)deferred++;
            if(due||early)tick(trial,now);
        }
        if(extra)probe.callback(rafTime===null?null:now-entry,due||early,now);
        if(rafTime!==null){
            const dt=time-rafTime,actual=now-entry;
            sample(stamp,dt);
            sample(arrival,actual);
            stampGap=Math.max(stampGap,dt);
            entryGap=Math.max(entryGap,actual);
        }
        inFrame=true;
        rafTime=time;
        entry=now;
    }
    function skip(alpha){
        // Time still missing to advance one fixed step on the last unused RAF.
        inFrame=false;
        remaining=(1-alpha)*1000/60;
    }
    let last=null,total=0,elapsed=0,worst=0,width=0;
    const group=()=>({n:0,late:0,slow:0,time:0,triangles:0,objects:0,submit:0});
    function add(g,ms){
        g.n++;
        g.time+=ms;
        g.triangles+=prev.triangles;
        g.objects+=prev.objects;
        g.submit+=prev.submit;
        if(ms>=40)g.slow++;
        else if(ms>=25)g.late++;
    }
    // Attribute each interval to the last drawn scene. Only the logging
    // address collects these counters, with no full replay or network calls.
    const live=params.get('lab')==='live';
    const scenes={C:'連攤',waves:'連波',E1:'下棚',E3:'接力',stalls:'連攤跳滑',split:'上下分路',climb:'連閃上棚',road:'其他路段'};
    const byScene={};
    function record(ms,steps,pre,generated,row){
        const skipped=remaining!==null;
        const bucket=ms<25?0:ms<40?1:2;
        gaps[bucket]++;
        if(skipped)withSkip[bucket]++;
        if(steps>1)multiStep[bucket]++;
        total++;
        elapsed+=ms;
        worst=Math.max(worst,ms);
        sample(draw,ms);
        add(groups[prev.objects<5?0:prev.objects<12?1:2],ms);
        if(live)add(byScene[prev.scene],ms);
        const minute=Math.floor(prev.t/60);
        if(recent.at(-1)?.minute!==minute){
            if(recent.length===6)recent.shift();
            recent.push({...group(),minute});
        }
        add(recent.at(-1),ms);
        if(prev.generated)count(contexts[0],ms);
        if(generated)count(contexts[1],ms);
        if(prev.row)count(contexts[2],ms);
        if(prev.ate)count(contexts[3],ms);
        if(prev.shake)count(contexts[4],ms);
        if(ms<25){streak=0;return;}
        longest=Math.max(longest,++streak);
        if(stampGap>=25)late.stamp++;
        if(entryGap>=25)late.arrival++;
        if(skipped && stampGap<25 && entryGap<25){
            late.skipOnly++;
            if(remaining<=1)late.near++;
        }
        if(prev.work>=8)late.prior++;
        if(pre>=8)late.update++;
        // Keep worst outliers and a few examples of shorter hitches. The
        // common 33 ms case would otherwise disappear behind long stalls.
        const kind=skipped?'略過':entryGap>=25?'回呼':'更新';
        const short=ms<40 && !examples.has(kind);
        const worstEight=ms>=40 && (slow.length<8 || ms>slow.at(-1).ms);
        if(!short && !worstEight)return;
        const event={...prev,ms,steps,remaining,stampGap,entryGap,pre,generatedNow:generated,rowNow:row};
        if(short)examples.set(kind,event);
        else{
            slow.push(event);
            slow.sort((a,b)=>b.ms-a.ms);
            if(slow.length>8)slow.pop();
        }
    }
    function frame(start,G,renderer,objects,food,roofs,riders,posts,streetEnd,propsEnd,row){
        // A resize or live camera adjustment may redraw outside the game loop.
        if(document.hidden || (rafTime!==null && !inFrame)){cut();return;}
        const drawn=performance.now();
        if(extra)probe.draw(start,G.t);
        study?.draw(start,last===null?1:Math.round((G.t-prev.t)*60),G);
        const pre=entry===null?0:start-entry;
        const generated=last!==null && prev.nextRow!==G.nextRowZ;
        if(last!==null && G.t>prev.t)record(start-last,Math.round((G.t-prev.t)*60),pre,generated,row);
        resetGap();
        prev.ate=last!==null && G.snacksEaten>prev.snacks;
        prev.snacks=G.snacksEaten;
        prev.shake=G.shake>0;
        last=start;
        insideDraw=true;
        if(live){
            prev.scene='road';
            for(const o of G.obstacles){
                const e=o.event;
                if(e && G.dist>=e.from-1.5*e.v && G.dist<e.end){prev.scene=e.id;break;}
            }
        }
        prev.nextRow=G.nextRowZ;
        prev.generated=generated;
        prev.row=row;
        prev.update=pre;
        prev.street=streetEnd-start;
        prev.props=propsEnd-streetEnd;
        prev.actors=drawn-propsEnd;
        prev.drawn=drawn;
        sample(update,pre);
        sample(street,prev.street);
        sample(props,prev.props);
        sample(actors,prev.actors);
        width=renderer.last.width;
        prev.t=G.t;
        prev.z=G.dist;
        prev.dash=G.dash>0;
        prev.objects=objects;prev.food=food;prev.roofs=roofs;prev.riders=riders;prev.posts=posts;
        prev.triangles=renderer.stats.triangles;
        prev.calls=renderer.stats.calls;
        prev.submit=drawn-start;
    }
    function end(){
        if(!insideDraw)return;
        insideDraw=inFrame=false;
        const now=performance.now();
        prev.overlay=now-prev.drawn;
        prev.work=now-(entry??last);
        sample(overlay,prev.overlay);
        sample(work,prev.work);
        study?.end(now);
    }
    const round=Math.round;
    function percentile(m,q){
        if(!m.n)return '-';
        let left=Math.ceil(m.n*q);
        for(let i=0;i<m.bins.length;i++)if((left-=m.bins[i])<=0)return i===500?'≥500':i;
    }
    const stats=m=>[percentile(m,.5),percentile(m,.95),percentile(m,.99),round(m.max)].join('/');
    const marks=(generated,row)=>(generated?'路':'')+(row?'街':'')||'-';
    function detail(s){
        return [s.t.toFixed(2)+'/'+round(s.z),round(s.ms),round(s.stampGap)+'/'+round(s.entryGap),
            s.remaining===null?'-':s.remaining.toFixed(2),s.steps,
            [s.update,s.street,s.props,s.actors,s.overlay].map(v=>v.toFixed(1)).join('/'),s.pre.toFixed(1),
            marks(s.generated,s.row)+'→'+marks(s.generatedNow,s.rowNow),
            [s.objects,s.food,s.roofs,s.posts,s.riders].join('/'),s.calls+'/'+s.triangles,
            s.dash?'衝刺':''].join(' ').trim();
    }
    function report(){
        const current=new URLSearchParams(globalThis.NightPlayer?.search??location.search);
        const setting=['route','seed','start','alleyPlan','center','cadence','layout','art','lively','quality','eco','cam','bend','read',
            'lab','preview','lineup','input','control','v','mirror','room','truck','faster','parking','visitors','after','density','bite','beats','waves','second','bait','meet']
            .filter(k=>current.has(k)).map(k=>k+'='+current.get(k)).join(' ');
        const cadence=c=>[c.n,c.late,c.slow].join('/');
        const line=(name,g)=>g.n?
            name+' '+g.n+'幀 '+(g.time/g.n).toFixed(1)+'ms 25–<40ms '+g.late+'次 ≥40ms '+g.slow+'次 平均物件'+(g.objects/g.n).toFixed(1)+
            ' 三角形'+round(g.triangles/g.n)+' 繪圖提交'+(g.submit/g.n).toFixed(1)+'ms':name+' 無樣本';
        return ['夜市逃亡 I5.9b · '+(recording?'log8':study?'log7':detailed?'log6':extra?'log5':compare?'log4':'log3')+' · '+setting,
            '街景 '+width+'×'+width*1.5+' · '+total+' 個繪製間隔 · '+(total*1000/elapsed).toFixed(1)+' fps',
            '間隔 ms 中位 '+percentile(draw,.5)+' P95 '+percentile(draw,.95)+' P99 '+percentile(draw,.99)+' 最長 '+round(worst),
            compare?'同一批回呼推算更新間隔（總數/≥25ms/≥40ms）原版 '+cadence(baseline)+
                ' 試驗版 '+cadence(trial)+' 提前一步 '+borrowed+'次 延後補步 '+deferred+'次':'',
            '間隔分組 ms（<25／25–<40／≥40）總數 '+gaps.join('/')+
                ' 其中略過繪製 '+withSkip.join('/')+' 其中推進多步 '+multiStep.join('/'),
            '≥25ms 共'+(gaps[1]+gaps[2])+'次 最長連續'+longest+'次（下列可重疊）',
            '回呼時間戳間隔≥25 '+late.stamp+' 進入間隔≥25 '+late.arrival+
                ' 兩者均<25且略過 '+late.skipOnly+' 其中差≤1ms '+late.near+
                ' 前幀工作≥8 '+late.prior+' 本幀更新≥8 '+late.update,
            ...(extra?probe.lines():[]),
            '事件（≥25ms次數/樣本）'+contexts.map(c=>c.name+' '+c.late+'/'+c.n).join(' '),
            '耗時 ms 中位/P95/P99/最長（四捨五入）',
            '回呼時間戳間隔 '+stats(stamp)+' 進入間隔 '+stats(arrival)+' 單幀工作 '+stats(work),
            '更新 '+stats(update)+' 街景 '+stats(street)+' 物件 '+stats(props)+' 角色小吃 '+stats(actors)+' 收尾 '+stats(overlay),
            ...groups.map((g,i)=>line(['障礙<5','障礙5–11','障礙≥12'][i],g)),
            ...(live?Object.keys(scenes).map(k=>line(scenes[k],byScene[k])):[]),
            ...recent.map(g=>line('第'+(g.minute+1)+'分',g)),
            '秒/公尺 間隔ms 回呼戳/進入 略過差ms 步數 前幀更新/街景/物件/角色/收尾 本幀更新 生成前→本 障礙/小吃/棚/柱/車 呼叫/三角形',
            slow.length?'≥40ms 最長八筆':'未量到 ≥40ms',
            ...slow.map(detail),
            examples.size?'25–<40ms 各類首例':'',
            ...Array.from(examples.values(),detail),...(study?.report()||[])].filter(Boolean).join('\n');
    }
    function play(){
        cut();
        balance=0;
        baseline.last=trial.last=null;
        field.hidden=true;
        button.disabled=true;
        panel.classList.add('busy');
        status.textContent='暫停或結束後可複製';
    }
    function start(){
        if(extra)probe.start();
        total=elapsed=worst=borrowed=deferred=0;
        for(const c of [baseline,trial])c.n=c.late=c.slow=0;
        slow.length=recent.length=0;
        for(const m of metrics){m.bins.fill(0);m.n=m.max=0;}
        for(const k of Object.keys(late))late[k]=0;
        for(const c of contexts)c.n=c.late=0;
        longest=0;
        examples.clear();
        gaps.fill(0);withSkip.fill(0);multiStep.fill(0);
        for(let i=0;i<3;i++)groups[i]=group();
        if(live)for(const key of Object.keys(scenes))byScene[key]=group();
        play();
    }
    // Serialize only when play has stopped. Repeated pauses replace the same
    // run. Keep one earlier run even after the player restarts or reloads.
    const key='night-market:log8';
    let previous='',current='',active=false,olderButton;
    if(recording){
        try{
            const saved=JSON.parse(localStorage.getItem(key));
            if(Array.isArray(saved)&&typeof saved[0]==='string'){
                current=saved[0];
                if(typeof saved[1]==='string')previous=saved[1];
            }
        }catch{/* Private browsing can deny storage. */}
        panel.classList.add('record');
        olderButton=document.createElement('button');
        olderButton.type='button';olderButton.className='btn';olderButton.id='log-previous';
        olderButton.textContent='複製上局';
        olderButton.addEventListener('click',()=>copy(previous));
        olderButton.hidden=!previous;
        button.after(olderButton);
    }
    function save(){
        if(!recording || !total)return;
        current=report();
        const history=previous?[current,previous]:[current];
        try{
            localStorage.setItem(key,JSON.stringify(history));
            status.textContent='log8 已存於此裝置，保留最近兩局';
        }catch{status.textContent='log8 僅暫存於本頁，離開前請複製';}
    }
    function stop(){
        if(recording && !active)return;
        active=false;
        study?.stop();
        cut();
        status.textContent=total?'僅本機，重開會清空':'尚無紀錄';
        // Capture the playing size before the export panel takes space.
        save();
        panel.classList.remove('busy');
        button.disabled=!total;
    }
    button.addEventListener('click',()=>{if(current||total)copy(current||report());});
    async function copy(text){
        if(!text)return;
        try{
            await navigator.clipboard.writeText(text);
            status.textContent='已複製，可貼到對話';
        }catch{
            // Plain HTTP on a phone may not expose the Clipboard API.
            field.value=text;
            field.hidden=false;
            field.focus();
            field.select();
            field.setSelectionRange(0,text.length);
            status.textContent='請長按下方文字並複製';
            if(recording){
                try{
                    if(document.execCommand('copy')){
                        status.textContent='已複製，可貼到對話';field.hidden=true;
                    }
                }catch{/* Keep manual selection available. */}
            }
        }
    }
    document.addEventListener('visibilitychange',cut);
    if(recording)window.addEventListener('pagehide',()=>{if(active)window.NightMarketDebug?.shell.pause();});
    panel.hidden=false;
    start();
    if(recording){
        panel.classList.remove('busy');
        button.hidden=button.disabled=!current;
        button.textContent='複製最近一局';
        status.textContent='log8 會自動記錄，暫停後可複製';
    }
    function newRun(){
        // A direct restart may not pass through the pause or over panel.
        if(recording){
            if(active)stop();
            if(current)previous=current;
            current='';
            olderButton.hidden=!previous;
            button.hidden=false;
            button.textContent='複製本局紀錄';
        }
        start();study?.start();active=true;
    }
    const hooks={onFrameStart:begin,onStart:newRun,onPause:stop,onResume(){play();study?.play();active=true;}};
    window.NightFrameLog={frame,end,stop,skip,press:detailed?probe.press:null,gesture:probe?.gesture,hooks};
})();
