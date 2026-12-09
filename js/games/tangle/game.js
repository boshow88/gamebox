/** WIP page lifecycle. Reuses GameBox preferences/i18n, with no score or network shell. */
(function () {
    'use strict';
    const AC=window.ArcadeCommon,G=window.TangleGeometry,S=window.TangleSimulation,C=window.TangleGenerator;
    Object.assign(AC.i18n.STRINGS.en,{
        tgCoiledCandidate:'Coiled comparison',tgCoiledExisting:'Existing Coiled',tgCoiledReturn3:'Previous · 15 + 3',tgCoiledReturn4:'Previous · 14 + 4',tgCoiledConstructive13:'Constructive · 13 + 5',tgCoiledConstructive14:'Constructive · 14 + 4',
        tgCoiledCompare:'Fixed-scale front / side / top / debug comparison',tgCoiledNote:'Constructive candidates keep a tight central coil; their ends and returns still differ. Dense shapes can lock in Reshape; try Sliding or release a hold. Choose one, then New tangle. Only candidates legal at this thickness are listed. Existing Coiled remains the default.',tgCandidateCurrent:name=>`Coiled: ${name}`,
        tgDragResponse:'Drag response',tgResponsive:'Enhanced',tgStandardResponse:'Standard',tgResponseNote:'Small drags stay precise. Enhanced uses extra bounded work for large drags; blocked motion still respects geometry.',tgEffort:'Clock ticks / extra solver steps',
        tgInitialShape:'Initial shape',tgCategory:'Category',tgOriginal:'Original',tgCoiled:'Coiled',tgExtended:'Extended',tgFreeform:'Freeform',tgSurprise:'Surprise me',tgSeed:'Seed',tgShuffle:'Shuffle',tgCancel:'Cancel',tgGenerating:'Generating… You can cancel; your current shape is preserved.',tgGenerateFailed:'No shape for this combination. Coiled / Original: 18 only; Extended: 4, 8, 12, 16, 18, 20, 24, 32; Freeform: those counts except 4. Your current shape is preserved.',tgShapeCurrent:(category,seed)=>`Current: ${category} · Seed ${seed}`,
        tgGeneration:'Generator version / elapsed ms / accepted proposals',tgShapeQuality:'Initial clearance / spread / elongation / planarity',
        tgShapeVariants:'Existing Coiled has one shape per thickness range: compact up to 150%, original above 150%. Coiled choices do not use Shuffle. Other Extended counts have one variant; choose Freeform for more variation.',
        tgFeel:'Experimental feel',tgPreset:'Preset',tgCustom:'Custom',tgResistance:'Joint resistance',tgFriction:'Surface friction',tgLocality:'Local deformation preference',tgFeelNote:'Experimental kinematic controls, not validated physical friction. Applies to Reshape; surface friction requires Sliding. Controls influence each other.',
        tgThickness:'Thickness',tgStandard:'Reset thickness',tgThicknessBlocked:'That thickness overlaps the current or saved shape. Use a smaller value, or choose Original first, change thickness, then generate a new shape.',
        tgAdvanced:'Advanced settings',tgQuickMouse:'Drag a curve to play. Shift-click to pin; right-drag to orbit. Scroll to zoom, or hold a curve and scroll to move it in depth.',tgQuickTouch:'Grab with one or more fingers. Drag empty space to turn the view; pinch empty space to zoom.',
        tgSliding:'Reshape + Sliding',tgSlidingHelp:'Reshape with contact sliding assistance. Surfaces resist inward motion while allowing feasible sliding. WIP.',tgContacts:'Contact rows / corrections / residual',tgContactTime:'Contact solver ms',tgSlideSteps:'Sliding / contact steps',tgMode:'Interaction',tgLegacy:'Legacy',tgReshape:'Reshape · experiment',tgMove:'Move',tgMarkers:'Contact markers',
        tgLegacyHelp:'Original direct drag. Switch modes on the same shape, or Reset for the same starting shape.',
        tgReshapeHelp:'Drag to reshape with less whole-object motion. Contacts can resist or block motion; release and try another direction. Smart Grip is not implemented yet.',
        tgMoveHelp:'Drag to move and turn the whole tangle, preserving its shape. Empty-space gestures still control the camera.',
        tgBack:'GameBox',tgPrototype:'WIP · Prototype',tgTagline:'A little room to unwind.',tgCanvas:'Interactive three-dimensional Tangle',
        tgView:'View controls',tgZoomIn:'Zoom in',tgZoomOut:'Zoom out',tgFit:'Fit view',tgHint:'Grab a curve. Move it around.',
        tgReset:'Reset',tgPin:'Pin points',tgRelease:'Release all',tgSetup:'Configuration',tgTopology:'Shape',tgClosed:'Closed loop',tgOpen:'Open chain',
        tgSegments:'Segments',tgCountNote:'Closed: 4, 8, 12, 16, 18, 20, 24, 32 (category dependent). Open: 2–128.',tgApply:'New tangle',tgControls:'Controls',tgDiagnostics:'Diagnostics',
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
        tgCoiledCandidate:'盤繞候選比較',tgCoiledExisting:'既有盤繞造型',tgCoiledReturn3:'前期候選 · 15＋3',tgCoiledReturn4:'前期候選 · 14＋4',tgCoiledConstructive13:'構造式候選 · 13＋5',tgCoiledConstructive14:'構造式候選 · 14＋4',
        tgCoiledCompare:'固定比例：正面／側面／頂部／段落分界比較',tgCoiledNote:'構造式候選保留緊密的中央螺旋，兩端與返回路徑各有取捨。緊密構型在 Reshape 容易卡住，可改用 Sliding 或放開抓點。選擇後按「建立新構型」試玩；只列出目前粗度合法的候選。預設仍採用既有造型。',tgCandidateCurrent:name=>`盤繞：${name}`,
        tgDragResponse:'拖曳反應',tgResponsive:'加強反應',tgStandardResponse:'標準反應',tgResponseNote:'小幅拖曳維持精細，大幅拖曳增加有限次求解；幾何阻擋仍然有效。',tgEffort:'時鐘步數／額外求解步數',
        tgInitialShape:'起始造型',tgCategory:'類型',tgOriginal:'原始造型',tgCoiled:'盤繞型',tgExtended:'展開型',tgFreeform:'自由造型',tgSurprise:'隨機類型',tgSeed:'種子',tgShuffle:'換個造型',tgCancel:'取消',tgGenerating:'正在產生造型，可取消；目前造型會保留。',tgGenerateFailed:'此組合尚無可用造型。盤繞型／原始造型僅18段；展開型支援4、8、12、16、18、20、24、32段；自由造型不含4段。目前造型已保留。',tgShapeCurrent:(category,seed)=>`目前：${category} · 種子 ${seed}`,
        tgGeneration:'產生器版本／耗時毫秒／接受提案',tgShapeQuality:'起始間隙／分布半徑／長寬比／平面偏差',
        tgShapeVariants:'既有盤繞型依粗度固定造型：150%以下採緊密型，超過150%保留原型。所有盤繞選項均不使用隨機切換。非18段的展開型只有一種；想要更多變化，可選自由造型。',
        tgFeel:'實驗手感',tgPreset:'預設組合',tgCustom:'自訂',tgResistance:'關節轉動阻力',tgFriction:'接觸摩擦',tgLocality:'局部形變偏好',tgFeelNote:'這是運動學近似，並非已驗證的真實摩擦。適用於 Reshape；接觸摩擦需使用 Sliding。各項設定會相互影響。',
        tgThickness:'粗細',tgStandard:'恢復預設粗細',tgThicknessBlocked:'這個粗度會讓目前或保存的造型重疊。請降低粗度，或先選原始造型、調整粗度，再建立新造型。',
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
        tgSegments:'段數',tgCountNote:'封閉環：4、8、12、16、18、20、24、32段（依造型類型）；開放鏈：2至128段。',tgApply:'建立新構型',tgControls:'操作方式',tgDiagnostics:'診斷資訊',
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
    Object.assign(AC.i18n.STRINGS.en,{tgClosed:'Loop',tgOpen:'Chain',tgGenerateFailed:'Could not make this shape. Your previous tangle is still ready to play.',tgGenerating:'Making a shape…',tgThicknessBlocked:'Could not apply these settings. Your previous tangle is preserved.',tgShapeVariants:'Shuffle is available for Freeform and the two 18-segment Extended shapes.'});
    Object.assign(AC.i18n.STRINGS.zh,{tgClosed:'環形',tgOpen:'鏈形',tgGenerateFailed:'暫時無法建立此造型，原本的模型仍可繼續把玩。',tgGenerating:'正在建立造型…',tgThicknessBlocked:'無法套用這組設定，已保留原本模型。',tgShapeVariants:'自由型可換個造型；18 段展開型可切換圓形與長形。'});
    // Keep the existing accessible controls and diagnostics, but put only player
    // configuration in the primary form. Research data stays in offline tools.
    const settings=document.querySelector('.settings'),form=el('setup-form');
    settings.before(form);
    for(const node of [el('feel-controls'),el('drag-response').closest('label'),document.querySelector('[data-i18n="tgResponseNote"]'),el('shape-seed').closest('label')])settings.append(node);
    el('coiled-research').hidden=true;
    for(const id of ['shape-current','pending-configuration'])el(id).hidden=true;
    document.querySelector('[data-i18n="tgCountNote"]').hidden=true;
    form.querySelector('[type="submit"]').hidden=true;
    for(const value of ['baseline','surprise'])el('shape-category').querySelector(`[value="${value}"]`).remove();
    el('shape-category').value='freeform';
    const loopCount=document.createElement('select');loopCount.id='loop-count';loopCount.setAttribute('aria-label','Segments / 段數');
    el('segment-count').after(loopCount);
    function counts(){
        const open=el('topology').value==='open',category=el('shape-category').value;
        const allowed=category==='coiled'?[18]:C.COUNTS.filter(n=>category!=='freeform'||n!==4);
        const value=Number(el('segment-count').value),next=allowed.includes(value)?value:18;
        loopCount.replaceChildren(...allowed.map(n=>{const o=document.createElement('option');o.value=n;o.textContent=n;return o;}));loopCount.value=next;
        loopCount.hidden=open;el('segment-count').hidden=!open;if(!open)el('segment-count').value=next;
    }
    counts();
    const A=window.TangleAppearance;
    Object.assign(AC.i18n.STRINGS.en,{tgAppearance:'Appearance',tgPalette:'Palette'});
    Object.assign(AC.i18n.STRINGS.zh,{tgAppearance:'外觀',tgPalette:'配色'});
    for(const [name,preset] of Object.entries(A.presets)){
        const key='tgAppearance_'+name;AC.i18n.STRINGS.en[key]=preset.en;AC.i18n.STRINGS.zh[key]=preset.zh;
        preset.names.forEach(([en,zh],i)=>{AC.i18n.STRINGS.en[key+i]=en;AC.i18n.STRINGS.zh[key+i]=zh;});
        const option=document.createElement('option');option.value=name;option.dataset.i18n=key;option.textContent=preset.en;el('appearance').append(option);
    }
    el('appearance').value='classic';
    function appearanceControls(rebuild=false){
        const name=el('appearance').value,preset=A.presets[name];
        if(rebuild)el('appearance-palette').replaceChildren(...preset.palettes.map((colors,i)=>{const option=document.createElement('option');option.value=i;option.dataset.i18n='tgAppearance_'+name+i;option.textContent=t(option.dataset.i18n);return option;}));
        const variant=Number(el('appearance-palette').value);
        el('appearance-swatches').replaceChildren(...preset.palettes[variant].map(color=>{const swatch=document.createElement('span');swatch.style.cssText=`display:inline-block;width:24px;height:12px;border-radius:6px;margin:2px;background:${color}`;return swatch;}));
        if(view)view.setAppearance(name,variant);
    }
    AC.i18n.translateNode(document.body);
    let sim,view,input,raf=0,last=0,frameCount=0,frameTime=0,fps=0,stepTime=0,debugAt=0,disposed=false,contextLost=false;
    let errorKey='';
    let analyticsRun;
    function recordPlay() {
        analyticsRun ||= window.GameBoxAnalytics?.createRun();
        analyticsRun?.start();
    }
    let generation=0,busy=false,shapeRecord=null,generationMs=0,shapeMessage='';
    const categoryKey={baseline:'tgOriginal',coiled:'tgCoiled',extended:'tgExtended',freeform:'tgFreeform',surprise:'tgSurprise'};
    const candidateKey={existing:'tgCoiledExisting',return3:'tgCoiledReturn3',return4:'tgCoiledReturn4',constructive13:'tgCoiledConstructive13',constructive14:'tgCoiledConstructive14'};
    let candidateThickness=null,availableCandidates=[];
    function cancelGeneration(){generation++;busy=false;shapeMessage='';if(sim)status();}
    function label(config){return t('tgState',config.count,t(config.topology==='closed'?'tgClosed':'tgOpen'));}
    function status(){
        if(!sim)return;el('configuration-label').textContent=label(sim.config);
        const open=el('topology').value==='open';
        const candidate=el('coiled-candidate'),coiled=!open&&Number(el('segment-count').value)===18&&el('shape-category').value==='coiled';
        el('coiled-research').hidden=true;candidate.disabled=!coiled||contextLost;
        // Validate only when thickness changes, never in the animation/input loop.
        if(candidateThickness!==sim.config.tube){candidateThickness=sim.config.tube;availableCandidates=C.candidates(sim.config.tube/.18*100);}
        for(const option of candidate.options){const valid=option.value==='existing'||availableCandidates.includes(option.value);option.hidden=!valid;option.disabled=!valid;}
        if(candidate.selectedOptions[0]?.disabled)candidate.value='existing';
        el('coiled-candidate-note').textContent=t('tgCoiledNote');
        el('shape-category').disabled=open;el('shape-seed').disabled=open||el('shape-category').value==='coiled';el('shuffle-shape').disabled=open||contextLost||!(el('shape-category').value==='freeform'||el('shape-category').value==='extended'&&Number(el('segment-count').value)===18);
        el('cancel-shape').hidden=!busy;el('shape-status').textContent=shapeMessage?t(shapeMessage):'';
        el('shape-current').textContent=shapeRecord?t('tgShapeCurrent',t(categoryKey[shapeRecord.category]),shapeRecord.seed):'';
        if(shapeRecord?.category==='coiled')el('shape-current').textContent+=' · '+t('tgCandidateCurrent',t(candidateKey[shapeRecord.details.candidate||'existing']));
        el('feel-controls').disabled=contextLost||!['reshape','sliding'].includes(sim.mode);
        el('feel-friction').disabled=sim.mode!=='sliding';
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
    function setup(options,record=null){
        const next=S.create(options,record?.state);
        next.setDragResponse(el('drag-response').value);
        next.setFeel(sim?.feel||S.FEEL_PRESETS.comfort);
        next.setMode(el('interaction-mode').value);
        const nextView=view||window.TangleView.create(canvas,next.config);
        if(view)view.setTube(next.config.tube,next.config.topology);
        analyticsRun?.finish();
        input?.dispose();sim=next;view=nextView;shapeRecord=record||(sim.config.topology==='closed'?C.record(sim.config,sim.state,'baseline',0):null);
        view.fit(sim.bodies,true,shapeRecord?.category==='extended');input=window.TangleInput.create(canvas,sim,view,status,recordPlay);
        el('pin-mode').setAttribute('aria-pressed','false');errorKey='';last=0;status();
    }
    function reset(){analyticsRun?.finish();cancelGeneration();input.clear();sim.reset();view.fit(sim.bodies,true,shapeRecord?.category==='extended');last=0;thicknessBlocked=false;restoreControls();}
    let thicknessBlocked=false;
    function formatThickness(percent){return (Number(percent)/100).toFixed(Number(percent)%10===0?1:2)+'×';}
    function thicknessStatus(){
        el('tube-thickness').value=Math.round(sim.config.tube/(.18*sim.config.radius)*100);
        el('thickness-value').textContent=formatThickness(el('tube-thickness').value);
        el('thickness-error').textContent=thicknessBlocked?t('tgThicknessBlocked'):'';
    }
    function thickness(percent){el('tube-thickness').value=percent;newShape();}
    function restoreControls(){
        el('topology').value=sim.config.topology;el('segment-count').value=sim.config.count;
        el('shape-category').value=shapeRecord?.category||committedCategory;
        el('shape-seed').value=shapeRecord?.seed||0;counts();thicknessStatus();status();
    }
    let committedCategory='freeform';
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
        if(shapeRecord){const q=shapeRecord.quality;el('diagnostics').textContent+=`\n${t('tgGeneration')}: ${C.VERSION} / ${generationMs.toFixed(1)} / ${shapeRecord.details.accepted||0}\n${t('tgShapeQuality')}: ${[q.clearance,q.spread,q.elongation,q.planarity].map(f).join(' / ')}`;}
        el('diagnostics').textContent+=`\n${t('tgEffort')}: ${d.clockTicks} / ${d.extraSteps}`;
    }
    function frame(now){
        if(disposed||contextLost)return;
        const elapsed=last?(now-last)/1000:0;last=now;
        const start=performance.now(),steps=busy?0:sim.advance(elapsed);
        if(steps)stepTime=stepTime*.9+(performance.now()-start)/steps*.1;
        view.draw(sim.bodies,sim.grabs);markers();frameCount++;frameTime+=elapsed;
        if(frameTime>=.5){fps=frameCount/frameTime;frameCount=0;frameTime=0;}
        if(now-debugAt>300&&el('debug').open){debug();debugAt=now;}
        raf=requestAnimationFrame(frame);
    }
    try{const initial=C.initialDefault();setup(initial.config,initial);restoreControls();raf=requestAnimationFrame(frame);}catch(error){console.error('[Tangle]',error);fatal('tgWebGL');return;}
    el('reset').addEventListener('click',reset);
    function feelStatus(){
        for(const k of ['resistance','friction','locality']){el('feel-'+k).value=sim.feel[k];el('value-'+k).textContent=sim.feel[k].toFixed(2);}
        el('feel-preset').value=Object.keys(S.FEEL_PRESETS).find(key=>Object.keys(sim.feel).every(k=>sim.feel[k]===S.FEEL_PRESETS[key][k]))||'custom';
    }
    for(const k of ['resistance','friction','locality']){
        el('feel-'+k).addEventListener('input',()=>{el('value-'+k).textContent=Number(el('feel-'+k).value).toFixed(2);});
        el('feel-'+k).addEventListener('change',()=>{input.clear();sim.setFeel({[k]:Number(el('feel-'+k).value)});feelStatus();});
    }
    el('feel-preset').addEventListener('change',()=>{const preset=S.FEEL_PRESETS[el('feel-preset').value];if(preset){input.clear();sim.setFeel(preset);}feelStatus();});
    el('drag-response').addEventListener('change',()=>{input.clear();sim.setDragResponse(el('drag-response').value);status();});
    feelStatus();
    appearanceControls(true);
    el('appearance').addEventListener('change',()=>appearanceControls(true));
    el('appearance-palette').addEventListener('change',()=>appearanceControls());
    el('tube-thickness').addEventListener('change',()=>thickness(Number(el('tube-thickness').value)));
    el('tube-thickness').addEventListener('input',()=>{el('thickness-value').textContent=formatThickness(el('tube-thickness').value);});
    el('standard-thickness').addEventListener('click',()=>thickness(160));
    el('interaction-mode').addEventListener('change',()=>{input.clear();sim.setMode(el('interaction-mode').value);status();});
    el('show-markers').addEventListener('change',()=>{el('grab-markers').toggleAttribute('hidden',!el('show-markers').checked);});
    el('release').addEventListener('click',()=>input.clear());
    el('pin-mode').addEventListener('click',()=>{input.setPinMode(!input.pinMode);el('pin-mode').setAttribute('aria-pressed',String(input.pinMode));});
    el('fit-view').addEventListener('click',()=>{input.clear();view.fit(sim.bodies);});
    el('zoom-in').addEventListener('click',()=>view.zoom(1.2));el('zoom-out').addEventListener('click',()=>view.zoom(1/1.2));
    for(const id of ['topology','segment-count','shape-category','shape-seed','coiled-candidate'])el(id).addEventListener('input',()=>{cancelGeneration();errorKey='';status();});
    async function newShape(shuffle=false){
        cancelGeneration();const token=generation,options={count:Number(el('segment-count').value),topology:el('topology').value,tube:.18*Number(el('tube-thickness').value)/100};
        try{
            S.configuration(options);
            if(options.topology==='open'){setup(options);thicknessStatus();return;}
            let seed=Number(el('shape-seed').value);
            if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw new RangeError('Invalid seed');
            if(shuffle){seed=(seed+1)>>>0;el('shape-seed').value=seed;}
            const category=el('shape-category').value;
            const iterator=C.steps({count:options.count,percent:options.tube/.18*100,seed,category,candidate:category==='coiled'&&options.tube<=.18?'constructive14':'existing'});
            busy=true;shapeMessage='tgGenerating';status();const start=performance.now();
            let next;do{if(token!==generation||disposed||contextLost)return;next=iterator.next();if(!next.done)await new Promise(resolve=>setTimeout(resolve,0));}while(!next.done);
            if(token!==generation||disposed||contextLost)return;
            generationMs=performance.now()-start;setup(next.value.config,next.value);committedCategory=category;thicknessBlocked=false;thicknessStatus();shapeMessage='';
        }catch(_){if(token===generation){errorKey='';shapeMessage='tgGenerateFailed';restoreControls();}}
        finally{if(token===generation){busy=false;last=0;status();}}
    }
    el('setup-form').addEventListener('submit',e=>{e.preventDefault();newShape();});
    el('shuffle-shape').addEventListener('click',()=>newShape(true));
    el('cancel-shape').addEventListener('click',()=>{cancelGeneration();restoreControls();});
    for(const id of ['topology','shape-category','segment-count','shape-seed'])el(id).addEventListener('change',()=>{counts();newShape();});
    loopCount.addEventListener('change',()=>{el('segment-count').value=loopCount.value;newShape();});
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
        e.preventDefault();contextLost=true;cancelGeneration();input.dispose();cancelAnimationFrame(raf);canvas.inert=true;
        for(const id of ['reset','pin-mode','release','fit-view','zoom-in','zoom-out','interaction-mode'])el(id).disabled=true;
        for(const control of el('setup-form').elements)control.disabled=true;
        fatal('tgContextLost');
    });
    const unsubscribe=AC.i18n.subscribe(()=>{status();thicknessStatus();if(contextLost)fatal('tgContextLost');if(el('debug').open)debug();});
    window.addEventListener('pagehide',e=>{cancelGeneration();input.clear();cancelAnimationFrame(raf);last=0;if(!e.persisted){disposed=true;input.dispose();view.dispose();unsubscribe();document.removeEventListener('visibilitychange',visibility);}});
    window.addEventListener('pageshow',e=>{if(e.persisted)visibility();});
    // Read-only WIP inspection surface for local browser checks, without production URL flags.
    window.TanglePrototype=Object.freeze({shape:()=>JSON.parse(JSON.stringify(shapeRecord)),feel:()=>({...sim.feel}),snapshot:()=>sim.snapshot(),diagnostics:()=>({...sim.diagnostics(),mode:sim.mode,dragResponse:sim.dragResponse,fps,stepTime,pointers:input.pointers.size,generating:busy,generationMs}),
        project:(segment,angle=Math.PI/4)=>view.project(G.worldPoint(sim.bodies[segment],G.localPoint(angle,sim.config.radius))),
        pick:(x,y)=>view.pick(x,y,sim.bodies),camera:()=>view.camera});
})();
