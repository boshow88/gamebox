'use strict';
// Local timing study. No touch coordinates, account IDs or network.
// Only frame-log persists completed samples for the live trial. Reuse the game's RAF, never force WebGL to finish.
(()=>{
    const q=new URLSearchParams(globalThis.NightPlayer?.search??location.search);
    const record=q.get('input')==='record';
    // log8 recording only. The input=study A/B listener comparison was retired:
    // listener type does not affect the iPhone hitch (docs/night-market/engineering/iphone-touch-hitch.md).
    if(q.get('log')!=='1'||!record)return;
    const now=()=>performance.now(), round=Math.round;
    const hist=()=>({n:0,b:new Uint32Array(501),max:0});
    function add(m,x){
        if(!Number.isFinite(x)||x<0)return;
        m.b[Math.min(500,round(x))]++;m.n++;m.max=Math.max(x,m.max);
    }
    function stats(m){
        if(!m.n)return '無樣本';
        const percentile=p=>{let n=Math.ceil(p*m.n);for(let i=0;i<501;i++)if((n-=m.b[i])<=0)return i;};
        return [percentile(.5),percentile(.95),percentile(.99),round(m.max)].join('/');
    }
    // The low 15 bits are the elapsed RAF time in tenths of a millisecond
    // modulo 32768. A high bit starts a fresh clock after start or resume.
    const trace=new Uint16Array(record?36000:14400);
    // A second clock: end of JS submission, not the time when pixels appear.
    // Keep the last few seconds (including normal frames) for a manual pause.
    const tail=record?new Float32Array(180*8):null;
    let endGap,downSubmit,swipeSubmit,prevEnd,pressStamp,swipeStamp,tailN,route,submittedFlags,
        submittedSteps,meters,lastDistance,shortPair,prevGap,screenStart,paintWait;
    let fence,checks,unready,failed,checkCost,checkedAt;
    function sampleFence(ctx){
        if(!record||ext||!ctx.fenceSync||failed)return;
        if(fence){
            const t=now(),result=ctx.clientWaitSync(fence,0,0);
            checkCost=Math.max(checkCost,now()-t);
            if(result===ctx.WAIT_FAILED || checkCost>=4)failed++;
            else{
                checks++;
                if(result===ctx.TIMEOUT_EXPIRED)unready++;
            }
            ctx.deleteSync(fence);fence=null;
        }
        // Only on devices with no timer queries. No flush, polling or readback.
        if(rafNo-checkedAt>=30){
            fence=ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE,0);
            checkedAt=rafNo;
            if(!fence)failed++;
        }
    }
    let used,running,resetClock,elapsed,epoch,prevAt,prevStamp,prevDraw,priorWork,prevFlags,flags,visits,marks,
        sampleDown,downAt,firstMove,swipeAt,pending,following,pressDraw,rows,observers,peaks,seen,clockStart,
        inputLag,firstLag,swipeLag,actCost,firstDraw,viewport,changed,events,contexts,contextFlags,skipped,rafNo,extraSteps;
    // Measure the same device without game updates, audio or canvas submissions.
    // Count before updating the label. End this RAF loop before play starts.
    let controlLine='開局靜態對照 未執行',closeControl;
    function control(){
        const overlay=document.getElementById('overlay');
        const panel=document.createElement('div');
        panel.id='study-control';
        panel.innerHTML='<div><strong>開始前，輕點 8 下</strong><p>先測靜止畫面的觸控。點完自動起跑，玩約 75 秒就可以暫停複製紀錄。</p><button type="button" id="tap-pad">點這裡 · 0 / 8</button><button type="button" id="skip-taps">略過，直接玩</button></div>';
        overlay.append(panel);
        const tap=panel.querySelector('#tap-pad');
        let id,last=null,press=null,total=0,late=0,quiet=0,quietLate=0,previous=false;
        const gaps=[];
        closeControl=()=>{
            cancelAnimationFrame(id);panel.remove();
            controlLine='開局靜態對照 按下≥25/總數 '+late+'/'+total+' 其餘 '+quietLate+'/'+quiet+' 按下間隔ms '+gaps.join(',');
            closeControl=null;
        };
        function launch(){
            if(!closeControl)return;
            closeControl();
            document.getElementById('overlay-btn').click();
        }
        function loop(){
            const t=now();
            if(!document.hidden && last!==null){
                const gap=t-last;
                if(press!==null){
                    total++;if(gap>=25)late++;
                    gaps.push(round(gap));
                    tap.textContent='點這裡 · '+total+' / 8';
                    if(total===8){setTimeout(launch,220);return;}
                }else if(!previous){
                    quiet++;if(gap>=25)quietLate++;
                }
            }
            previous=press!==null;press=null;last=t;
            id=requestAnimationFrame(loop);
        }
        tap.addEventListener('pointerdown',()=>{press=now();},{passive:true});
        panel.querySelector('#skip-taps').addEventListener('click',launch);
        last=now();
        id=requestAnimationFrame(loop);
    }
    let firstModels;
    let gl,ext,timer,measuring,gpu,gpuAt,disjoint;
    function gpuBegin(ctx){
        if(!running)return;
        if(gl!==ctx){
            gl=ctx;
            ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
        }
        if(!ext)return;
        if(timer && rafNo-gpuAt>=4 && gl.getQueryParameter(timer,gl.QUERY_RESULT_AVAILABLE)){
            if(gl.getParameter(ext.GPU_DISJOINT_EXT))disjoint++;
            else add(gpu,gl.getQueryParameter(timer,gl.QUERY_RESULT)/1e6);
            gl.deleteQuery(timer);timer=null;
        }
        if(!timer && rafNo%15===1){
            timer=gl.createQuery();
            if(timer){gpuAt=rafNo;gl.beginQuery(ext.TIME_ELAPSED_EXT,timer);measuring=true;}
        }
    }
    function gpuEnd(){
        if(running && gl)sampleFence(gl);
        if(measuring){gl.endQuery(ext.TIME_ELAPSED_EXT);measuring=false;}
    }
    function cut(){
        prevAt=prevStamp=prevDraw=downAt=swipeAt=pending=following=pressDraw=null;
        sampleDown=null;resetClock=true;
        flags=prevFlags=priorWork=contextFlags=0;
        if(timer){gpuEnd();gl.deleteQuery(timer);timer=null;}
        if(fence){gl.deleteSync(fence);fence=null;}
        prevEnd=prevGap=lastDistance=pressStamp=swipeStamp=null;
    }
    const groups=['按下','滑動','放開','取消','頁面捲動','視窗變化','全螢幕切換','首次物件','音效','略過','多步'];
    const bits={down:1,swipe:2,up:4,cancel:8,scroll:16,viewport:32,screen:64,model:128,audio:256,skip:512,multi:1024};
    function mark(k){
        if(!running)return;
        flags|=bits[k];
        marks[k]=(marks[k]||0)+1;
    }
    function model(k){
        if(running&&!seen.has(k)){
            seen.add(k);
            firstModels.push(k+'@'+round(now()-clockStart));
            mark('model');
        }
    }
    function dimensions(){
        const v=window.visualViewport;
        return innerWidth+'×'+innerHeight+' / '+(v?round(v.width)+'×'+round(v.height):'-');
    }
    function resize(){if(running){mark('viewport');changed=dimensions();}}
    window.addEventListener('resize',resize);
    window.visualViewport?.addEventListener('resize',resize);
    window.addEventListener('scroll',()=>mark('scroll'),{passive:true});
    window.visualViewport?.addEventListener('scroll',()=>mark('scroll'),{passive:true});
    function watch(type){
        if(!window.PerformanceObserver?.supportedEntryTypes?.includes(type))return;
        try{
            const obs=new PerformanceObserver(list=>collect(type,list.getEntries()));
            obs.observe(type==='event'?{type,durationThreshold:16}:{type});
            observers.set(type,obs);
            events[type].ok=true;
        }catch{/* Browser may expose a type without the requested options. */}
    }
    function collect(type,list){
        for(const e of list){
            if(e.startTime<epoch || !running)continue;
            if(type==='event' && e.name!=='pointerdown' && e.name!=='pointerup')continue;
            if(record && type==='event' && e.name==='pointerdown')
                add(paintWait,Math.max(0,e.startTime+e.duration-e.processingEnd));
            const v=events[type];
            v.n++;
            if(e.duration>=v.max){
                v.max=round(e.duration);v.at=round(e.startTime-clockStart);
                if(type==='event')v.extra=' '+e.name+' 等待/處理 '+round(e.processingStart-e.startTime)+'/'+round(e.processingEnd-e.processingStart);
                if(type==='long-animation-frame')v.extra=' 阻塞/強制排版 '+round(e.blockingDuration)+'/'+round((e.scripts||[]).reduce((s,a)=>s+a.forcedStyleAndLayoutDuration,0));
            }
        }
    }
    function play(){
        cut();epoch=now();running=true;
        for(const k of Object.keys(events))watch(k);
    }
    function stop(){
        for(const [type,o] of observers){collect(type,o.takeRecords());o.disconnect();}
        observers.clear();running=false;cut();
    }
    function start(){
        closeControl?.();
        if(running)stop();
        used=visits=rafNo=skipped=disjoint=extraSteps=0;
        clockStart=now();viewport=changed=dimensions();
        if(record){
            route=window.NightMarketDebug.G.routeSeed;
            screenStart=window.NightScreenInfo();
            endGap=hist();downSubmit=hist();swipeSubmit=hist();paintWait=hist();
            checks=unready=failed=checkedAt=checkCost=tailN=shortPair=0;
        }
        seen=new Set();firstModels=[];marks={};observers=new Map();peaks=[];
        inputLag=hist();firstLag=hist();swipeLag=hist();actCost=hist();firstDraw=hist();gpu=hist();
        contexts=groups.map(()=>({n:0,late:0,slow:0}));
        events=Object.fromEntries(['longtask','long-animation-frame','event'].map(k=>[k,{n:0,max:0,at:0,extra:'',ok:false}]));
        rows=['原觸控','被動'].map(name=>({name,n:0,late:0,short:0,lost:0,draw:0,slow:0,ms:hist(),press:hist(),wait:hist(),cancel:0}));
        play();
    }
    function down(passive,stamp,at,end){
        if(!running)return;
        mark('down');
        sampleDown=rows[+passive];pending=pressDraw=sampleDown;
        downAt=at;firstMove=true;
        if(record && stamp>0 && stamp<=at && at-stamp<60000)pressStamp=stamp;
        add(sampleDown.press,end-at);
        if(stamp>0 && at-stamp<60000)add(inputLag,at-stamp);
    }
    function move(stamp){
        if(!running||!firstMove||downAt===null)return;
        firstMove=false;
        add(firstLag,now()-downAt);
        if(stamp>0 && now()-stamp<60000)add(swipeLag,now()-stamp);
    }
    function swipe(at){
        if(!running)return;
        mark('swipe');swipeAt=at;
        if(record)swipeStamp=at;
        add(actCost,now()-at);
    }
    function up(cancel){
        if(!running)return;
        mark(cancel?'cancel':'up');
        if(cancel&&sampleDown)sampleDown.cancel++;
        visits++;
    }
    function begin(time,delta,at,due){
        if(!running)return;
        rafNo++;
        if(resetClock){
            elapsed=0;resetClock=false;
            if(used<trace.length)trace[used++]=32768|(round(delta*10000)&32767);
        }else{
            elapsed+=Math.min(250,time-prevStamp);
            if(used<trace.length)trace[used++]=round(elapsed*10)&32767;
        }
        if(prevAt!==null){
            const gap=at-prevAt;
            if(following && gap<12.5){following.short++;if(!due)following.lost++;}
            following=null;
            if(pending){
                const r=pending;
                r.n++;add(r.ms,gap);add(r.wait,at-downAt);
                if(gap>=25){r.late++;following=r;}
            }
            if(gap>=25 && (peaks.length<10 || gap>peaks.at(-1).gap)){
                peaks.push({gap,at:round(at-clockStart),stamp:round(time-prevStamp),idle:round(gap-priorWork),
                    work:round(priorWork),down:pending?round(downAt-prevAt):'-',flags:flags|prevFlags,after:[]});
                peaks.sort((a,b)=>b.gap-a.gap);
                if(peaks.length>10)peaks.pop();
            }
            for(const p of peaks)if(p.after.length<2 && p.at!==round(at-clockStart))p.after.push(round(gap)+(due?'':'*'));
        }
        pending=null;
        prevAt=at;prevStamp=time;priorWork=0;
        contextFlags|=flags;prevFlags=flags;flags=0;
        if(!due){skipped++;contextFlags|=bits.skip;}
    }
    function draw(start,steps,G){
        if(!running)return;
        if(record){
            submittedFlags=contextFlags|flags;
            submittedSteps=steps;
            meters=lastDistance===null?0:G.dist-lastDistance;
            lastDistance=G.dist;
        }
        if(steps>1){extraSteps+=steps-1;contextFlags|=bits.multi;}
        if(swipeAt!==null){add(firstDraw,start-swipeAt);swipeAt=null;}
        if(prevDraw!==null){
            const ms=start-prevDraw;
            if(pressDraw){pressDraw.draw++;if(ms>=25)pressDraw.slow++;}
            for(let i=0;i<groups.length;i++)if(contextFlags&(1<<i)){
                const c=contexts[i];c.n++;if(ms>=25)c.late++;if(ms>=40)c.slow++;
            }
        }
        pressDraw=null;prevDraw=start;contextFlags=0;
    }
    function end(t){
        if(prevAt===null||!running)return;
        priorWork=t-prevAt;
        if(!record)return;
        if(pressStamp!==null)add(downSubmit,t-pressStamp);
        if(swipeStamp!==null)add(swipeSubmit,t-swipeStamp);
        pressStamp=swipeStamp=null;
        const gap=prevEnd===null?0:t-prevEnd;
        if(prevEnd!==null)add(endGap,gap);
        if(prevGap>=25 && gap<12.5)shortPair++;
        prevGap=gap;prevEnd=t;
        const at=tailN++%180*8;
        tail[at]=t-clockStart;tail[at+1]=gap;tail[at+2]=priorWork;
        tail[at+3]=submittedSteps;tail[at+4]=meters*1000;tail[at+5]=submittedFlags;
        tail[at+6]=prevAt-prevStamp;tail[at+7]=rafNo;
    }
    function details(){
        const lines=['實際路線 '+route+' · '+screenStart+' → '+window.NightScreenInfo(),
            '送出間隔 '+stats(endGap)+' 長接短 '+shortPair+' 按下戳至送出 '+stats(downSubmit)+' 滑動判定至送出 '+stats(swipeSubmit),
            'Event Timing 按下處理完至下次呈現估計 '+paintWait.n+'筆 '+stats(paintWait),
            'WebGL 前次抽樣至下次繪製尚未完成/檢查 '+unready+'/'+checks+' 停用 '+failed+' 最長查詢ms '+round(checkCost),
            '暫停前各幀（回呼序號/毫秒/送出間隔/工作/步數/前進mm/事件位元/回呼進入減戳）',
            '位元由低到高 '+groups.join(' ')];
        for(let i=Math.max(0,tailN-180);i<tailN;i++){
            const k=i%180*8;
            lines.push([tail[k+7],round(tail[k]),round(tail[k+1]),round(tail[k+2]),tail[k+3],round(tail[k+4]),tail[k+5],round(tail[k+6])].join('/'));
        }
        return lines;
    }
    function report(){
        const ua=navigator.userAgent;
        const browser=ua.match(/(?:FxiOS|CriOS|EdgiOS|EdgA|Edg|Firefox)\/[\d.]+/)?.[0]||
            ua.match(/Chrome\/[\d.]+/)?.[0]||ua.match(/Version\/[\d.]+/)?.[0]?.replace('Version','Safari')||'未知';
        const os=ua.match(/(?:iPhone OS|CPU OS|Android|Windows NT|Mac OS X) [\d._]+/)?.[0]||'未知';
        const mode=document.fullscreenElement||document.webkitFullscreenElement?'原生全螢幕':
            document.documentElement.classList.contains('nm-standalone')?'主畫面獨立視窗':
            document.querySelector('.expanded')?'可視區放大':'一般';
        const fmt=(m)=>m.n+'筆 '+stats(m);
        const output=[
            controlLine,
            '裝置 '+os+' '+browser+' '+(ua.match(/AppleWebKit\/[\d.]+/)?.[0]||'')+' DPR '+devicePixelRatio+' '+mode+' '+viewport+' → '+changed,
            '回呼 '+rafNo+' 略過 '+skipped+' 補步 '+extraSteps+' 手勢 '+visits+' 取消 '+(marks.cancel||0)+' 捲動 '+(marks.scroll||0)+' 視窗變化 '+(marks.viewport||0)+' 切換 '+(marks.screen||0),
            (record?'固定被動觸控，按鈕區防雙擊。':'觸控每四次交替 A/B/B/A。')+'間隔單位 ms 中位/P95/P99/最長',
            ...rows.map(r=>r.name+' 按下回呼≥25/總數 '+r.late+'/'+r.n+' 後短/短且略過 '+r.short+'/'+r.lost+' 繪製≥25/總數 '+r.slow+'/'+r.draw+' 取消 '+r.cancel+' 回呼 '+stats(r.ms)+' 處理 '+stats(r.press)+' 等回呼 '+stats(r.wait)),
            '按下送達 '+fmt(inputLag)+' 到首移 '+fmt(firstLag)+' 首移送達 '+fmt(swipeLag)+' 動作執行 '+fmt(actCost)+' 判定至繪製 '+fmt(firstDraw),
            '繪製前事件 ≥25/≥40/總數 '+contexts.map((c,i)=>groups[i]+' '+[c.late,c.slow,c.n].join('/')).join(' '),
            '首次物件（開局後 ms） '+firstModels.join(' '),
            'GPU WebGL 抽樣 '+(ext?fmt(gpu)+' 無效 '+disjoint:'不支援')+' 音效 '+(marks.audio||0)+'次',
            ...Object.entries(events).map(([k,v])=>k+' '+(v.ok?v.n+'筆 最長 '+v.max+'ms @'+v.at+'ms'+v.extra:'不支援')),
            '回呼尖峰（開局後ms 間隔/戳 前工作/其餘 前回呼至按下 後兩次 *略過 前後事件）',
            ...peaks.map(p=>[p.at,round(p.gap)+'/'+p.stamp,p.work+'/'+p.idle,p.down,p.after.join('/'),groups.filter((_,i)=>p.flags&(1<<i)).join(',')].join(' '))
        ];
        if(record)output.push(...details());
        // Export only the animation clock. Pack explicitly little-endian.
        let binary='';
        for(let i=0;i<used;i++)binary+=String.fromCharCode(trace[i]&255,trace[i]>>8);
        output.push('RAF7 '+used+' '+btoa(binary));
        return output;
    }
    window.NightStudy={control,start,play,stop,cut,begin,draw,down,move,up,swipe,mark,model,report,gpuBegin,gpuEnd,
        record,end,
        passive:()=>true};
})();
