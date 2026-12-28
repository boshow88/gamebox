'use strict';
// Keep the lab controls out of the generator and the headless simulation.
(()=>{
    const params=new URLSearchParams(globalThis.NightPlayer?.search??location.search);
    const {slow,chunks,soft,split,peakStart,flow,reentry,market,exits,pillars,hurdles,trails,glide,rare,
        cut,levels,exitLab,traffic,practice,greedy,riders,alley,alleyPlan,center}=NightCourseOptions;
    if(window.NightMarketCourse?.lab && params.has('lab'))return;
    // Version switcher above the stage, keeping the other address parameters.
    const nav=document.getElementById('variants'), toggles=document.getElementById('toggles');
    const href=change=>{
        const link=new URL(location.href);
        for(const [k,v] of Object.entries(change))v?link.searchParams.set(k,v):link.searchParams.delete(k);
        return link.href;
    };
    if(nav){
        const versions=[['現行',false,false],['慢速',true,false],['區塊',false,true],['慢速＋區塊',true,true]];
        for(const [label,s,c] of versions){
            const a=Object.assign(document.createElement('a'),{href:href({pace:s&&'slow',course:c&&'chunks'}),textContent:label});
            if(s===slow && c===chunks)a.setAttribute('aria-current','true');
            nav.append(a);
        }
    }
    if(toggles){
        const big=params.get('cat')==='big';
        for(const [label,key,value,on,usable] of [['寬鬆閃避','dodge','soft',soft,chunks],['原尺寸橘貓','cat','big',big,true]]){
            const a=Object.assign(document.createElement('a'),{href:href({[key]:on?null:value}),
                textContent:(on?'✓ ':'')+label+(usable?'':'（需區塊）')});
            if(on)a.setAttribute('aria-current','true');
            if(!usable)a.setAttribute('aria-disabled','true');
            toggles.append(a);
        }
    }
    const roofs=document.getElementById('roof-options');
    if(chunks && roofs){
        const current=flow?'flow':reentry?'return':market?'market':null;
        for(const [label,value] of [['I5.2 交錯','flow'],['I5.1 雙入口','return'],['I5 單入口','market'],['原版餐車',null]]){
            const a=Object.assign(document.createElement('a'),{href:href({roofs:value}),textContent:label});
            if(current===value)a.setAttribute('aria-current','true');
            roofs.append(a);
        }
    }
    const gaps=document.getElementById('exit-options');
    if(flow && soft && gaps){
        for(const [label,value] of [['I5.2 原長排',null],['I5.3 開口＋小吃','snack'],['對照：只開口','open']]){
            const a=Object.assign(document.createElement('a'),{href:href({exits:value}),textContent:label});
            if(exits===value)a.setAttribute('aria-current','true');
            gaps.append(a);
        }
    }
    const posts=document.getElementById('pillar-options');
    if(flow && soft && posts){
        for(const [label,value] of [['無柱',null],['I5.4 柱間＋來車','mix'],['對照：只靜態','static']]){
            const a=Object.assign(document.createElement('a'),{href:href({pillars:value}),textContent:label});
            if(pillars===value)a.setAttribute('aria-current','true');
            posts.append(a);
        }
    }
    const rowsNav=document.getElementById('hurdle-options');
    if(flow && soft && rowsNav){
        for(const [label,value] of [['原跳滑',null],['A 同排異解','choice'],['B 看下一步','ahead'],['C 短連招','combo']]){
            const a=Object.assign(document.createElement('a'),{href:href({hurdles:value}),textContent:label});
            if(hurdles===value)a.setAttribute('aria-current','true');
            rowsNav.append(a);
        }
    }
    const trailNav=document.getElementById('trail-options');
    if(flow && soft && trailNav){
        for(const [label,value] of [['原小吃',null],['基礎引導','basic'],['完整引導','full'],['連續弧線','arc'],['C 稀有獎勵','rare'],['軌跡試玩','motion'],['斜切試玩','glide']]){
            const a=Object.assign(document.createElement('a'),{href:href({trails:value}),textContent:label});
            if(trails===value)a.setAttribute('aria-current','true');
            trailNav.append(a);
        }
    }
    function trialPair(id,key,current,original,label,value){
        const bar=document.getElementById(id);
        if(!bar)return;
        for(const [textContent,mode] of [[original,null],[label,value]]){
            const a=Object.assign(document.createElement('a'),{href:href({[key]:mode}),textContent});
            if(current===mode)a.setAttribute('aria-current','true');
            bar.append(a);
        }
    }
    if(glide)trialPair('cut-options','cut',cut,'I5.6d 原斜切','I5.6e 貼近斜切','close');
    if(rare)trialPair('level-options','levels',levels,'原上下棚','I5.7 下棚再上','choice');
    const trafficBar=glide && document.getElementById('traffic-options');
    if(trafficBar && !exitLab){
        // Practice starts at top speed: below about 14.6 m/s queueRider leaves no snack after
        // the meeting point, so there is no exit and the line is not offered.
        for(const [textContent,mode,early,drill] of [['原來車',null,null,null],['G 貪吃晚閃','greed',null,null],
            ['G 提早 0.04 秒','greed','early',null],['G 短段練習','greed',greedy,'greed']]){
            const change={traffic:mode,greed:early,practice:drill,alleyPlan:null};
            if(drill)change.start='peak';
            const a=Object.assign(document.createElement('a'),{href:href(change),textContent});
            if(traffic===mode && practice===drill && (drill || greedy===early))a.setAttribute('aria-current','true');
            trafficBar.append(a);
        }
    }
    const encounters=trafficBar && exits && !exitLab && document.getElementById('encounters');
    if(encounters){
        for(const [label,change,on] of [
            ['X 出巷',{traffic:'exit',alleyPlan:null,practice:null},traffic==='exit'&&!practice],
            ['X 練習',{traffic:'exit',alleyPlan:null,practice:'exit',start:'peak'},practice==='exit'],
            ['G＋X 交錯',{traffic:'mix',practice:null,alleyPlan:null},traffic==='mix'&&!alleyPlan],
            ...(slow && traffic==='mix' && riders && alley==='short' ?
                [['短巷',{alleyPlan:'slot'},alleyPlan==='slot']]:[]),
            ...(NightCourseOptions.cast?[['原版來車',{art:null,riders:'bear'},false]]:
                [['刀疤熊',{traffic:traffic||'mix',riders:riders?null:'bear'},!!riders]])
        ]){
            const link=Object.assign(document.createElement('a'),{href:href(change),textContent:label});
            if(on)link.setAttribute('aria-current','true');
            encounters.append(link);
        }
    }
    const updateBar=document.getElementById('playtest');
    if(updateBar && !exitLab && !practice && traffic==='mix' && slow && riders && alley==='short'){
        for(const [label,change,on] of [
            ...(NightCourseOptions.cast?[['熱鬧版',{lively:NightCourseOptions.lively?null:'1'},NightCourseOptions.lively]]:[]),
            ['短巷再遇',{alleyPlan:alleyPlan==='repeat'?'slot':'repeat'},alleyPlan==='repeat'],
            ...(pillars?[['柱間續吃',{center:center?null:'all'},!!center]]:[]),
            ['輕量畫質',{quality:params.get('quality')==='balanced'?null:'balanced',eco:null},params.get('quality')==='balanced' && params.get('eco')!=='true'],
        ]){
            const link=Object.assign(document.createElement('a'),{href:href(change),textContent:(on?'✓ ':'')+label});
            if(on)link.setAttribute('aria-current','true');
            updateBar.append(link);
        }
    }
    if(practice){
        const tag=Object.assign(document.createElement('span'),{id:'practice-tag',textContent:'練習 · 不記成績'});
        document.querySelector?.('.stage-wrap')?.append(tag);
    }
    const trial=document.getElementById('trial');
    if(chunks && trial){
        for(const [label,change,on] of [
            ['A 原節奏',{rhythm:null},!split],
            ['B 錯開休息',{rhythm:'split'},split],
            [peakStart?'✓ 極速起跑':'極速起跑',{start:peakStart?null:'peak'},peakStart]
        ]){
            const a=Object.assign(document.createElement('a'),{href:href(change),textContent:label});
            if(on)a.setAttribute('aria-current','true');
            trial.append(a);
        }
    }
    // Keep the live camera settings when following a gameplay comparison link.
    const controls=document.getElementById('camera-tools');
    if(controls){
        const options=I1Camera.settings(params);
        // Arrow keys in the picker must not also change the runner's lane.
        controls.addEventListener('keydown',e=>{
            e.stopPropagation();
            if(e.key==='Escape')e.target.blur();
        });
        for(const select of controls.querySelectorAll('select')){
            select.value=options[select.name];
            let pointer=false;
            select.addEventListener('pointerdown',()=>pointer=true);
            select.addEventListener('keydown',()=>pointer=false);
            select.addEventListener('change',()=>{
                options[select.name]=select.value;
                const url=href(options);
                try{history.replaceState(null,'',url);}catch{} // some file: browsers
                for(const a of document.querySelectorAll('#variants a,#toggles a,#trial a,#roof-options a,#exit-options a,#pillar-options a,#hurdle-options a,#trail-options a,#cut-options a,#level-options a,#traffic-options a,#encounters a,#playtest a')){
                    const target=new URL(a.href);
                    for(const [name,value] of Object.entries(options))target.searchParams.set(name,value);
                    a.href=target.href;
                }
                window.NightMarketView?.changeCamera(options);
                if(pointer)select.blur();
            });
        }
    }
})();

// Standalone practice links. Keep the original page and older addresses intact.
if(window.NightMarketCourse?.lab && nightEntry.params.has('lab')){
    const lab=NightMarketCourse.lab, {home,params}=nightEntry;
    const names={E1:'趁空檔下棚',E2:'借車過街',E3:'完整接力',C:'回中吃串',
        waves:'四波連閃',cast:'八位來客',alley:'等巷口',park:'路旁臨停',live:'互動長局',mix:'熱鬧加映',posts:'連攤',old:'熱鬧原版'};
    document.documentElement.classList.add('night');
    document.documentElement.classList.toggle('short',lab.short);
    const back=document.querySelector('.back-link');
    // The player entry (home=1) returns to the arcade menu; trial links return to the trial list.
    back.href=home?'../index.html':'night-lab.html';
    const link=document.querySelector('.view-switch');
    if(home)link?.remove();
    else if(link && (lab.mode==='C'||lab.live||(['waves','E1','E3'].includes(lab.mode)&&params.get('lineup')!=='fixed'&&params.get('second')!=='single'))){
        link.textContent='換一組';
        link.title='換一組來客和方向';
        const next=new URL(location.href);
        next.searchParams.set('route',1+Math.floor(Math.random()*99999));
        link.href=next;
    }else link?.remove();
    const title=document.querySelector('.game-title');
    title.id='night-name';
    names.speed='來客加速';
    names.curb='路旁臨停';
    names.waves=({'2':'兩波連閃','3':'三波連閃'})[Number(params.get('waves'))]||'四波連閃';
    if(home){
        const name=()=>{
            title.textContent=document.documentElement.lang.startsWith('zh')?'夜市逃亡':'Night Market Dash';
            document.title=title.textContent+' · GameBox';
            document.querySelector('meta[name="apple-mobile-web-app-title"]').content=title.textContent;   // home screen icon
        };
        name();
        ArcadeCommon.i18n.subscribe(name);
    }else{
        title.textContent=names[lab.mode]||'夜市逃亡';
        document.title=title.textContent+'｜夜市逃亡';
    }
    const info=document.createElement('span');
    info.id='practice-tag';
    info.textContent=(lab.short?(params.get('v')==='rise'?'加速':(['11','15','19'].includes(params.get('v'))?params.get('v'):15)+' m/s')+' · ':'')+'練習';
    if(window.NightStudy?.record)info.textContent='練習 · log8';
    if(!home)document.querySelector('.stage-wrap').append(info);
    function ready(){
        if(!document.querySelector('#fault').hidden)return;
        if(document.body.inert||!window.NightMarketDebug?.shell||!window.NightMarketView){
            setTimeout(ready,60);
            return;
        }
        if(NightMarketDebug.shell.state==='idle'){
            if(window.NightStudy && params.get('control')==='1')NightStudy.control();
            else document.getElementById('overlay-btn').click();
        }
    }
    // Short drills start themselves. The full run (lab=live) waits for the player.
    if(!home && !lab.live)window.addEventListener('load',ready,{once:true});
}
