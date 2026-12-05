/** WIP page lifecycle. Reuses GameBox preferences/i18n, with no score or network shell. */
(function () {
    'use strict';
    const AC=window.ArcadeCommon,G=window.TangleGeometry,S=window.TangleSimulation;
    Object.assign(AC.i18n.STRINGS.en,{
        tgAdvanced:'Advanced settings',tgQuickMouse:'Drag a curve to play. Shift-click to pin; right-drag to orbit. Scroll to zoom, or hold a curve and scroll to move it in depth.',tgQuickTouch:'Grab with one or more fingers. Drag empty space to turn the view; pinch empty space to zoom.',
        tgSliding:'Reshape + Sliding',tgSlidingHelp:'Reshape with contact sliding assistance. Surfaces resist inward motion while allowing feasible sliding. WIP.',tgContacts:'Contact rows / corrections / residual',tgContactTime:'Contact solver ms',tgSlideSteps:'Sliding / contact steps',tgMode:'Interaction',tgLegacy:'Legacy',tgReshape:'Reshape · experiment',tgMove:'Move',tgMarkers:'Contact markers',
        tgLegacyHelp:'Original direct drag. Switch modes on the same shape, or Reset for the same starting shape.',
        tgReshapeHelp:'Drag to reshape with less whole-object motion. Contacts can resist or block motion; release and try another direction. Smart Grip is not implemented yet.',
        tgMoveHelp:'Drag to move and turn the whole tangle, preserving its shape. Empty-space gestures still control the camera.',
        tgBack:'GameBox',tgPrototype:'WIP · Prototype',tgTagline:'A little room to unwind.',tgCanvas:'Interactive three-dimensional Tangle',
        tgView:'View controls',tgZoomIn:'Zoom in',tgZoomOut:'Zoom out',tgFit:'Fit view',tgHint:'Grab a curve. Move it around.',
        tgReset:'Reset',tgPin:'Pin points',tgRelease:'Release all',tgSetup:'Configuration',tgTopology:'Shape',tgClosed:'Closed loop',tgOpen:'Open chain',
        tgSegments:'Segments',tgCountNote:'Closed loop: 18 segments. Open chain: 2–128.',tgApply:'New tangle',tgControls:'Controls',tgDiagnostics:'Diagnostics',
        tgTouchHelp:'Touch any curve to grab it. Each finger holds its own point. Drag empty space to orbit; pinch empty space to zoom.',
        tgMouseHelp:'Drag a curve to move it. Shift-click to pin or unpin a segment, then drag elsewhere. Scroll while holding to push or pull in depth. Right-drag to orbit.',
        tgReleaseHelp:'Pin points keeps a hold after release. Click that segment again to unpin. Escape or Release all clears every hold. Losing focus releases holds too.',
        tgKeys:'With the canvas focused: arrow keys orbit, + / − zoom, Home fits the view, R resets.',
        tgState:(n,topology)=>`${n} segments · ${topology}`,tgHolds:n=>`${n} held`,tgReady:'Free to play',
        tgNoLoop:'This generator has only validated an 18-segment loop. Choose an open chain for other counts; they are not proven impossible as loops.',
        tgInvalid:'Choose a whole number from 2 to 128.',tgWebGL:'The 3D view is unavailable. Enable WebGL or try another browser, then reload.',
        tgContextLost:'The 3D view was interrupted. Reload to continue.',tgFPS:'FPS',tgStep:'Simulation ms / step',tgError:'Joint position / axis error',
        tgClosure:'Loop closure error',tgPenetration:'Capsule penetration',tgIterations:'Closure iterations (last step)',tgBlocked:'Blocked steps / backtracks',tgCount:'Segments / joints / grabs'
    });
    Object.assign(AC.i18n.STRINGS.zh,{
        tgAdvanced:'進階設定',tgQuickMouse:'拖曳曲線開始把玩。Shift 點擊可固定抓點，右鍵拖曳旋轉視角。滾輪可縮放；抓住曲線時滾動可前後推拉。',tgQuickTouch:'用一根或多根手指抓住曲線。拖曳空白處旋轉視角，在空白處雙指縮放。',
        tgSliding:'Reshape + Sliding 滑移',tgSlidingHelp:'形變加上接觸滑移輔助。表面會阻擋向內擠壓，允許可行的滑動；仍為實驗功能。',
        tgContacts:'接觸列／修正次數／殘差',tgContactTime:'接觸求解毫秒',tgSlideSteps:'滑移／接觸步數',
        tgMode:'操作模式',tgLegacy:'Legacy 原版',tgReshape:'Reshape 形變實驗',tgMove:'Move 整體移動',tgMarkers:'顯示抓點',
        tgLegacyHelp:'原本的直接拖曳。可在同一造型切換模式比較，或重設回相同起始造型。',
        tgReshapeHelp:'拖曳優先改變造型，減少整體移動。接觸時可能受阻或卡住，請放開並換個方向。Smart Grip 尚未實作。',
        tgMoveHelp:'拖曳移動及轉動整件 Tangle，保留造型。空白處手勢仍用於控制視角。',
        tgBack:'GameBox',tgPrototype:'WIP · 開發中',tgTagline:'轉動曲線，放鬆一下。',tgCanvas:'可互動的立體Tangle',
        tgView:'視角控制',tgZoomIn:'放大',tgZoomOut:'縮小',tgFit:'置中',tgHint:'抓住曲線，隨手把玩。',
        tgReset:'重設',tgPin:'固定抓點',tgRelease:'全部放開',tgSetup:'構型設定',tgTopology:'結構',tgClosed:'封閉環',tgOpen:'開放鏈',
        tgSegments:'段數',tgCountNote:'封閉環支援18段；開放鏈支援2至128段。',tgApply:'建立新構型',tgControls:'操作方式',tgDiagnostics:'診斷資訊',
        tgTouchHelp:'碰觸曲線即可抓取，每根手指都能獨立操作。拖曳空白處旋轉視角，在空白處雙指縮放。',
        tgMouseHelp:'拖曳曲線來改變造型。按住Shift點擊可固定或放開該段，再拖曳其他位置。抓取時滾動滾輪可前後推拉；按住右鍵拖曳可旋轉視角。',
        tgReleaseHelp:'開啟「固定抓點」後，點擊的曲線會留在原位，再點一次即可放開。按Esc或「全部放開」可解除所有抓點；切換視窗也會放開。',
        tgKeys:'選取畫布後，可用方向鍵旋轉、＋／－縮放、Home置中、R重設。',
        tgState:(n,topology)=>`${n}段 · ${topology}`,tgHolds:n=>`${n}個抓點`,tgReady:'自由把玩',
        tgNoLoop:'目前只驗證了18段封閉環。其他段數請選擇開放鏈；這不代表它們不可能形成封閉環。',
        tgInvalid:'請選擇2至128之間的整數。',tgWebGL:'目前無法顯示立體模型。請開啟WebGL或換個瀏覽器，再重新載入。',
        tgContextLost:'立體畫面已中斷，請重新載入以繼續。',tgFPS:'每秒畫面數',tgStep:'每步模擬毫秒',tgError:'關節位置／軸向誤差',
        tgClosure:'閉環誤差',tgPenetration:'膠囊碰撞穿透量',tgIterations:'上一模擬步的閉環迭代數',tgBlocked:'受阻步數／縮步次數',tgCount:'段數／關節數／抓點數'
    });
    const t=(...args)=>AC.i18n.t(...args),el=id=>document.getElementById(id),canvas=el('tangle-canvas');
    let sim,view,input,raf=0,last=0,frameCount=0,frameTime=0,fps=0,stepTime=0,debugAt=0,disposed=false,contextLost=false;
    let errorKey='';
    function label(config){return t('tgState',config.count,t(config.topology==='closed'?'tgClosed':'tgOpen'));}
    function status(){
        if(!sim)return;el('configuration-label').textContent=label(sim.config);
        el('mode-help').textContent=t({legacy:'tgLegacyHelp',sliding:'tgSlidingHelp',reshape:'tgReshapeHelp',move:'tgMoveHelp'}[sim.mode]);
        el('grab-status').textContent=sim.grabs.size?t('tgHolds',sim.grabs.size):t('tgReady');
        el('release').disabled=!sim.grabs.size;
        const held=!!input&&[...input.pointers.values()].some(p=>p.kind==='grab');
        el('zoom-in').disabled=held||contextLost;el('zoom-out').disabled=held||contextLost;
        const staged={count:Number(el('segment-count').value),topology:el('topology').value};
        el('pending-configuration').textContent=label(sim.config)+(staged.count!==sim.config.count||staged.topology!==sim.config.topology?' → '+label(staged):'');
        el('setup-error').textContent=errorKey?t(errorKey):'';
    }
    function fatal(key){errorKey=key;el('fatal-error').hidden=false;el('fatal-error').textContent=t(key);}
    function setup(options){
        const next=S.create(options);
        next.setMode(el('interaction-mode').value);
        input?.dispose();view?.dispose();sim=next;view=window.TangleView.create(canvas,sim.config);
        view.fit(sim.bodies,true);input=window.TangleInput.create(canvas,sim,view,status);
        el('pin-mode').setAttribute('aria-pressed','false');errorKey='';last=0;status();
    }
    function reset(){input.clear();sim.reset();view.fit(sim.bodies,true);last=0;status();}
    function markers(){
        const root=el('grab-markers'),nodes=[];
        for(const g of sim.grabs.values()){
            const p=view.project(G.worldPoint(sim.bodies[g.segment],g.local)),q=view.project(g.target);
            const color=g.pinned?'#f0bd81':'#bef8e8';
            nodes.push(`<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" stroke="${color}" stroke-opacity=".6" stroke-dasharray="3 4"/><circle cx="${p.x}" cy="${p.y}" r="5" fill="${color}"/><circle cx="${q.x}" cy="${q.y}" r="${g.pinned?10:14}" fill="none" stroke="${color}" stroke-width="1.5"/>`);
        }
        root.innerHTML=nodes.join('');
    }
    function debug(){
        const d=sim.diagnostics(),f=x=>x.toExponential(2);
        el('diagnostics').textContent=[`${t('tgContacts')}: ${d.contactRows} / ${d.contactCorrections} / ${f(d.contactResidual)}`,`${t('tgContactTime')}: ${d.contactMs.toFixed(3)}`,`${t('tgSlideSteps')}: ${d.slidingSteps} / ${d.contactSteps}`,`${t('tgFPS')}: ${fps.toFixed(0)}`,`${t('tgStep')}: ${stepTime.toFixed(3)}`,
            `${t('tgCount')}: ${sim.config.count} / ${sim.config.topology==='closed'?sim.config.count:sim.config.count-1} / ${sim.grabs.size}`,
            `${t('tgError')}: ${f(d.positionError)} / ${f(d.axisError)}`,`${t('tgClosure')}: ${f(d.closureError)}`,
            `${t('tgPenetration')}: ${f(d.penetration)}`,`${t('tgIterations')}: ${d.iterations}`,`${t('tgBlocked')}: ${d.rejected} / ${d.backtracks}`].join('\n');
    }
    function frame(now){
        if(disposed||contextLost)return;
        const elapsed=last?(now-last)/1000:0;last=now;
        const start=performance.now(),steps=sim.advance(elapsed);
        if(steps)stepTime=stepTime*.9+(performance.now()-start)/steps*.1;
        view.draw(sim.bodies,sim.grabs);markers();frameCount++;frameTime+=elapsed;
        if(frameTime>=.5){fps=frameCount/frameTime;frameCount=0;frameTime=0;}
        if(now-debugAt>300&&el('debug').open){debug();debugAt=now;}
        raf=requestAnimationFrame(frame);
    }
    try{setup();raf=requestAnimationFrame(frame);}catch(error){console.error('[Tangle]',error);fatal('tgWebGL');return;}
    el('reset').addEventListener('click',reset);
    el('interaction-mode').addEventListener('change',()=>{input.clear();sim.setMode(el('interaction-mode').value);status();});
    el('show-markers').addEventListener('change',()=>{el('grab-markers').toggleAttribute('hidden',!el('show-markers').checked);});
    el('release').addEventListener('click',()=>input.clear());
    el('pin-mode').addEventListener('click',()=>{input.setPinMode(!input.pinMode);el('pin-mode').setAttribute('aria-pressed',String(input.pinMode));});
    el('fit-view').addEventListener('click',()=>{input.clear();view.fit(sim.bodies);});
    el('zoom-in').addEventListener('click',()=>view.zoom(1.2));el('zoom-out').addEventListener('click',()=>view.zoom(1/1.2));
    for(const id of ['topology','segment-count'])el(id).addEventListener('input',()=>{errorKey='';status();});
    el('setup-form').addEventListener('submit',e=>{
        e.preventDefault();const options={count:Number(el('segment-count').value),topology:el('topology').value};
        try{S.configuration(options);}catch(_){errorKey=options.topology==='closed'&&options.count!==18?'tgNoLoop':'tgInvalid';status();return;}
        setup(options);
    });
    canvas.addEventListener('keydown',e=>{
        const turns={ArrowLeft:[.12,0],ArrowRight:[-.12,0],ArrowUp:[0,.12],ArrowDown:[0,-.12]};
        if(turns[e.key]){e.preventDefault();if(!input.pointers.size)view.orbit(...turns[e.key]);}
        else if((e.key==='+'||e.key==='=')&&!input.pointers.size)view.zoom(1.2);
        else if(e.key==='-'&&!input.pointers.size)view.zoom(1/1.2);
        else if(e.key==='Home'){e.preventDefault();input.clear();view.fit(sim.bodies);}
        else if(e.key.toLowerCase()==='r')reset();
    });
    function visibility(){cancelAnimationFrame(raf);last=0;if(!document.hidden&&!disposed&&!contextLost)raf=requestAnimationFrame(frame);}
    document.addEventListener('visibilitychange',visibility);
    canvas.addEventListener('webglcontextlost',e=>{
        e.preventDefault();contextLost=true;input.dispose();cancelAnimationFrame(raf);canvas.inert=true;
        for(const id of ['reset','pin-mode','release','fit-view','zoom-in','zoom-out','interaction-mode'])el(id).disabled=true;
        for(const control of el('setup-form').elements)control.disabled=true;
        fatal('tgContextLost');
    });
    const unsubscribe=AC.i18n.subscribe(()=>{status();if(contextLost)fatal('tgContextLost');if(el('debug').open)debug();});
    window.addEventListener('pagehide',e=>{input.clear();cancelAnimationFrame(raf);last=0;if(!e.persisted){disposed=true;input.dispose();view.dispose();unsubscribe();document.removeEventListener('visibilitychange',visibility);}});
    window.addEventListener('pageshow',e=>{if(e.persisted)visibility();});
    // Read-only WIP inspection surface for local browser checks, without production URL flags.
    window.TanglePrototype=Object.freeze({snapshot:()=>sim.snapshot(),diagnostics:()=>({...sim.diagnostics(),mode:sim.mode,fps,stepTime,pointers:input.pointers.size}),
        project:(segment,angle=Math.PI/4)=>view.project(G.worldPoint(sim.bodies[segment],G.localPoint(angle,sim.config.radius))),
        pick:(x,y)=>view.pick(x,y,sim.bodies),camera:()=>view.camera});
})();
