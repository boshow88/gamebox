/** Tangle page lifecycle. Reuses GameBox preferences/i18n, with no score or network shell. */
(function () {
    'use strict';
    const AC=window.ArcadeCommon,G=window.TangleGeometry,S=window.TangleSimulation,C=window.TangleGenerator;
    Object.assign(AC.i18n.STRINGS.en,{
        tgCoiledCandidate:'Coiled comparison',tgCoiledExisting:'Existing Coiled',tgCoiledReturn3:'Previous · 15 + 3',tgCoiledReturn4:'Previous · 14 + 4',tgCoiledConstructive13:'Constructive · 13 + 5',tgCoiledConstructive14:'Constructive · 14 + 4',
        tgCoiledCompare:'Fixed-scale front / side / top / debug comparison',tgCoiledNote:'Constructive candidates keep a tight central coil; their ends and returns still differ. Dense shapes can lock in Reshape; try Sliding or release a hold. Choose one, then New tangle. Only candidates legal at this thickness are listed. Existing Coiled remains the default.',tgCandidateCurrent:name=>`Coiled: ${name}`,
        tgDragResponse:'Drag response',tgResponsive:'Enhanced',tgStandardResponse:'Standard',tgResponseNote:'Enhanced helps the piece keep up when you drag it farther.',tgEffort:'Clock ticks / extra solver steps',
        tgInitialShape:'Shape settings',tgCategory:'Starting shape',tgOriginal:'Original',tgCoiled:'Coiled',tgExtended:'Extended',tgFreeform:'Freeform',tgSurprise:'Surprise me',tgSeed:'Seed',tgShuffle:'Shuffle shape',tgCancel:'Cancel',tgGenerating:'Making a shape…',tgGenerateFailed:'Couldn’t make that shape. Your previous shape is unchanged.',tgShapeCurrent:(category,seed)=>`Current: ${category} · Seed ${seed}`,
        tgGeneration:'Generator version / elapsed ms / accepted proposals',tgShapeQuality:'Initial clearance / spread / elongation / planarity',
        tgShapeVariants:'Shuffle makes a new Freeform shape or switches between the two 18-piece Extended shapes.',
        tgFeel:'Drag feel',tgPreset:'Preset',tgRelaxed:'Loose',tgComfort:'Balanced',tgInspired:'Firm',tgCustom:'Custom',tgResistance:'Joint resistance',tgFriction:'Surface friction',tgLocality:'Bend near the grab point',tgFeelNote:'Drag feel applies in both Reshape modes. Friction only applies in Reshape + Slide.',
        tgThickness:'Thickness',tgStandard:'Reset thickness',tgThicknessBlocked:'Couldn’t apply these settings. Your previous shape is unchanged.',
        tgAdvanced:'Advanced settings',tgIntro:'Pin one piece and pull another. Drag empty space to turn the view. Reset or try a different shape, piece count, thickness or color.',
        tgSliding:'Reshape + Slide',tgSlidingHelp:'Pieces can slide past each other where they touch.',tgContacts:'Contact rows / corrections / residual',tgContactTime:'Contact solver ms',tgSlideSteps:'Sliding / contact steps',tgMode:'Drag mode',tgLegacy:'Classic drag',tgReshape:'Reshape',tgMove:'Move whole shape',tgMarkers:'Show grab points',
        tgLegacyHelp:'Dragging can move the whole shape as well as bend it.',
        tgReshapeHelp:'Dragging mostly bends the pieces. If they get stuck, try dragging in another direction.',
        tgMoveHelp:'Drag to move or turn the whole shape without bending it.',
        tgBack:'GameBox',tgStage:'Twist it into any shape you like.',tgCanvas:'Interactive 3D Tangle',
        tgView:'View controls',tgZoomIn:'Zoom in',tgZoomOut:'Zoom out',tgFit:'Fit view',tgHint:'Drag any piece.',
        tgReset:'Reset',tgPin:'Pin points',tgRelease:'Release all',tgSetup:'Configuration',tgTopology:'Structure',tgClosed:'Loop',tgOpen:'Chain',
        tgSegments:'Pieces',tgCountNote:'Loop: 4, 8, 12, 16, 18, 20, 24, or 32 pieces, depending on the starting shape. Chain: 2–128 pieces.',tgApply:'New tangle',tgControls:'Controls',tgDiagnostics:'Diagnostics',
        tgTouchHelp:'Touch: Use each finger to grab a different piece. Drag or pinch empty space to turn the view or zoom.',
        tgMouseHelp:'Mouse: Right-drag to turn the view. Scroll to zoom, or scroll while holding a piece to push it away or pull it closer. Shift-click a piece to pin or unpin it.',
        tgReleaseHelp:'With Pin points on, click or tap a piece to pin it. Click or tap it again to unpin it. Press Esc or choose Release all to clear every grab and pin. Switching away from the window also clears them.',
        tgKeys:'With the play area focused, use the arrow keys to turn the view, + / − to zoom, Home to fit the view, or R to reset.',
        tgState:(n,topology)=>`${topology} · ${n} pieces`,tgHolds:n=>`${n} ${n===1?'hold':'holds'}`,tgReady:'No holds',
        tgNoLoop:'This generator has only validated an 18-segment loop. Choose an open chain for other counts; they are not proven impossible as loops.',
        tgInvalid:'Choose a whole number from 2 to 128.',tgWebGL:'The 3D view is unavailable. Enable WebGL or try another browser, then reload.',
        tgContextLost:'The 3D view was interrupted. Reload to continue.',tgFPS:'FPS',tgStep:'Simulation ms / step',tgError:'Joint position / axis error',
        tgClosure:'Loop closure error',tgPenetration:'Capsule penetration',tgIterations:'Closure iterations (last step)',tgBlocked:'Blocked steps / backtracks',tgCount:'Segments / joints / grabs'
    });
    Object.assign(AC.i18n.STRINGS.zh,{
        tgCoiledCandidate:'盤繞候選比較',tgCoiledExisting:'既有盤繞造型',tgCoiledReturn3:'前期候選 · 15＋3',tgCoiledReturn4:'前期候選 · 14＋4',tgCoiledConstructive13:'構造式候選 · 13＋5',tgCoiledConstructive14:'構造式候選 · 14＋4',
        tgCoiledCompare:'固定比例：正面／側面／頂部／段落分界比較',tgCoiledNote:'構造式候選保留緊密的中央螺旋，兩端與返回路徑各有取捨。緊密構型在 Reshape 容易卡住，可改用 Sliding 或放開抓點。選擇後按「建立新構型」試玩；只列出目前粗度合法的候選。預設仍採用既有造型。',tgCandidateCurrent:name=>`盤繞：${name}`,
        tgDragResponse:'拖曳反應',tgResponsive:'加強',tgStandardResponse:'標準',tgResponseNote:'選「加強」時，大幅拖曳也比較跟手。',tgEffort:'時鐘步數／額外求解步數',
        tgInitialShape:'造型設定',tgCategory:'起始造型',tgOriginal:'原始造型',tgCoiled:'盤繞型',tgExtended:'展開型',tgFreeform:'自由型',tgSurprise:'隨機類型',tgSeed:'種子',tgShuffle:'換個造型',tgCancel:'取消',tgGenerating:'正在產生造型…',tgGenerateFailed:'這組設定無法產生造型，已保留原本的造型。',tgShapeCurrent:(category,seed)=>`目前：${category} · 種子 ${seed}`,
        tgGeneration:'產生器版本／耗時毫秒／接受提案',tgShapeQuality:'起始間隙／分布半徑／長寬比／平面偏差',
        tgShapeVariants:'自由型可以換新造型；18 段的展開型可以在兩種造型之間切換。',
        tgFeel:'拖曳手感',tgPreset:'預設手感',tgRelaxed:'鬆',tgComfort:'適中',tgInspired:'偏緊',tgCustom:'自訂',tgResistance:'關節阻力',tgFriction:'表面摩擦',tgLocality:'彎曲集中在抓點附近',tgFeelNote:'手感設定適用於兩種扭轉模式，摩擦只在「扭轉＋滑動」生效。',
        tgThickness:'粗細',tgStandard:'恢復預設粗細',tgThicknessBlocked:'無法套用這組設定，已保留原本的造型。',
        tgAdvanced:'進階設定',tgIntro:'固定一段，再拉動其他段。拖曳空白處可轉動視角。隨時重設，或換個造型，調整段數、粗細與配色。',
        tgSliding:'扭轉＋滑動',tgSlidingHelp:'扭轉時，碰在一起的段落可以沿著彼此的表面滑動。',
        tgContacts:'接觸列／修正次數／殘差',tgContactTime:'接觸求解毫秒',tgSlideSteps:'滑移／接觸步數',
        tgMode:'拖曳模式',tgLegacy:'原版拖曳',tgReshape:'扭轉造型',tgMove:'移動整體',tgMarkers:'顯示抓點',
        tgLegacyHelp:'拖曳時，造型會彎曲，也可能跟著整個移動。',
        tgReshapeHelp:'拖曳時以彎曲為主，整體移動較少。卡住時，可以換個方向拉。',
        tgMoveHelp:'拖曳會移動或轉動整個造型，不會把它扭彎。',
        tgBack:'GameBox',tgStage:'自由扭轉，隨意變形。',tgCanvas:'可操作的 3D Tangle',
        tgView:'視角控制',tgZoomIn:'放大',tgZoomOut:'縮小',tgFit:'看全貌',tgHint:'拖曳任一段試試。',
        tgReset:'重設',tgPin:'固定抓點',tgRelease:'全部放開',tgSetup:'構型設定',tgTopology:'結構',tgClosed:'環形',tgOpen:'鏈形',
        tgSegments:'段數',tgCountNote:'環形：4、8、12、16、18、20、24、32 段（依造型而定）；鏈形：2 到 128 段。',tgApply:'產生新造型',tgControls:'操作方式',tgDiagnostics:'診斷資訊',
        tgTouchHelp:'觸控：每根手指都可以抓住不同的一段。在空白處拖曳可轉視角，雙指捏合或張開可縮放。',
        tgMouseHelp:'滑鼠：按住右鍵拖曳可轉視角，滾輪可縮放。抓住一段時，滾輪改為往前拉或往後推。按住 Shift 再點一下，可固定或放開該段。',
        tgReleaseHelp:'開啟「固定抓點」後，點一下就能固定，再點一次放開。按 Esc 或「全部放開」可清除所有抓點；切換視窗也會放開。',
        tgKeys:'操作區取得焦點後，可用方向鍵轉視角、＋／－縮放、Home 看全貌、R 重設。',
        tgState:(n,topology)=>`${topology} · ${n} 段`,tgHolds:n=>`${n} 個抓點`,tgReady:'沒有抓點',
        tgNoLoop:'目前只驗證了18段封閉環。其他段數請選擇開放鏈；這不代表它們不可能形成封閉環。',
        tgInvalid:'請選擇2至128之間的整數。',tgWebGL:'目前無法顯示立體模型。請開啟WebGL或換個瀏覽器，再重新載入。',
        tgContextLost:'立體畫面已中斷，請重新載入以繼續。',tgFPS:'每秒畫面數',tgStep:'每步模擬毫秒',tgError:'關節位置／軸向誤差',
        tgClosure:'閉環誤差',tgPenetration:'膠囊碰撞穿透量',tgIterations:'上一模擬步的閉環迭代數',tgBlocked:'受阻步數／縮步次數',tgCount:'段數／關節數／抓點數'
    });
    const t=(...args)=>AC.i18n.t(...args),el=id=>document.getElementById(id),canvas=el('tangle-canvas');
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
    const loopCount=document.createElement('select');loopCount.id='loop-count';loopCount.dataset.i18nAriaLabel='tgSegments';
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
    function cancelGeneration(){generation++;busy=false;shapeMessage='';if(sim){status();wake();}}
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
        const next=S.create(options,record?.state,wake);
        next.setDragResponse(el('drag-response').value);
        next.setFeel(sim?.feel||S.FEEL_PRESETS.comfort);
        next.setMode(el('interaction-mode').value);
        const nextView=view||window.TangleView.create(canvas,next.config,wake);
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
    // The page works only while something moves. Whatever changes the shape or the view calls
    // wake(); once the shape is at rest and drawn, nothing runs until the next change.
    function paint(){view.draw(sim.bodies,sim.grabs);markers();}
    function wake(){if(!raf&&!disposed&&!contextLost&&!document.hidden)raf=requestAnimationFrame(frame);}
    function sleep(){cancelAnimationFrame(raf);raf=0;last=0;}
    function frame(now){
        raf=0;if(disposed||contextLost||!view)return;
        // The first frame after a rest counts as an ordinary one, so a drag is felt at once.
        const elapsed=last?(now-last)/1000:1/60;last=now;
        const start=performance.now(),steps=busy?0:sim.advance(elapsed);
        if(steps)stepTime=stepTime*.9+(performance.now()-start)/steps*.1;
        paint();frameCount++;frameTime+=elapsed;
        if(frameTime>=.5){fps=frameCount/frameTime;frameCount=0;frameTime=0;}
        const rest=busy||sim.resting;
        if(el('debug').open&&(rest||now-debugAt>300)){debug();debugAt=now;}
        if(rest)sleep();else wake();
    }
    try{const initial=C.initialDefault();setup(initial.config,initial);restoreControls();wake();}catch(error){console.error('[Tangle]',error);fatal('tgWebGL');return;}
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
        finally{if(token===generation){busy=false;last=0;status();wake();}}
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
    function visibility(){sleep();wake();}
    document.addEventListener('visibilitychange',visibility);
    // A new size is drawn before it is shown; there may be no other frame to do it.
    const sized=new ResizeObserver(()=>{if(!disposed&&!contextLost)paint();});sized.observe(canvas);
    el('debug').addEventListener('toggle',wake);
    canvas.addEventListener('webglcontextlost',e=>{
        e.preventDefault();contextLost=true;cancelGeneration();input.dispose();sleep();canvas.inert=true;
        for(const id of ['reset','pin-mode','release','fit-view','zoom-in','zoom-out','interaction-mode'])el(id).disabled=true;
        for(const control of el('setup-form').elements)control.disabled=true;
        fatal('tgContextLost');
    });
    const unsubscribe=AC.i18n.subscribe(()=>{status();thicknessStatus();if(contextLost)fatal('tgContextLost');if(el('debug').open)debug();});
    window.addEventListener('pagehide',e=>{cancelGeneration();input.clear();sleep();if(!e.persisted){disposed=true;sized.disconnect();input.dispose();view.dispose();unsubscribe();document.removeEventListener('visibilitychange',visibility);}});
    window.addEventListener('pageshow',e=>{if(e.persisted)visibility();});
    // Read-only inspection surface for local browser checks, without production URL flags.
    window.TanglePrototype=Object.freeze({shape:()=>JSON.parse(JSON.stringify(shapeRecord)),feel:()=>({...sim.feel}),snapshot:()=>sim.snapshot(),diagnostics:()=>({...sim.diagnostics(),mode:sim.mode,dragResponse:sim.dragResponse,fps,stepTime,awake:!!raf,pointers:input.pointers.size,generating:busy,generationMs}),
        project:(segment,angle=Math.PI/4)=>view.project(G.worldPoint(sim.bodies[segment],G.localPoint(angle,sim.config.radius))),
        pick:(x,y)=>view.pick(x,y,sim.bodies),camera:()=>view.camera});
})();
