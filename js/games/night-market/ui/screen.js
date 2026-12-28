'use strict';
// Full screen and the start flow.
// - The page opens in the small view. The start card recommends full screen on touch devices:
//   "全螢幕開始" (one tap; Android/iPad go native fullscreen and start at once) and a quieter "在小畫面玩".
//   The first go is always a tap, never a swipe: iOS lets a page make sound only after a tap.
// - iPhone tabs have no fullscreen API. There the page stays scrollable ("nm-roll") and one swipe up
//   hides the browser toolbars and starts the run (measured: Firefox 651→779 px, Safari 695→735 px).
// - One rule whenever a run is stopped (paused, game over): a tap on the card's button keeps
//   the current view; a swipe up means "go" (continue, run again), and in the small view it also
//   goes full screen. The card says so in one line.
// - A skill stop is the exception: only a card goes on. A swipe there does nothing.
// - In full screen the shell never scrolls, so the toolbars cannot slide back by accident. On an iPhone
//   tab, if they are showing while stopped, a full prompt asks for the swipe that hides them and goes on.
//   (Tapping near the bottom edge also brings them back: Safari takes that tap, so cards stay centred.)
// - Only a real upward swipe starts a run. Toolbar or scroll state alone never does (Safari restores
//   the scroll position on reload).
(()=>{
    const shell=document.querySelector('.game-shell'),btn=document.getElementById('screen-btn');
    const root=document.documentElement;
    // Touch-action is resolved at gesture start. Include the fitted margins,
    // but keep long upgrade cards scrollable when the game stops.
    const pad=document.getElementById('stage-pad'),overlay=document.getElementById('overlay');
    const syncPad=()=>pad.classList.toggle('running',overlay.hidden);
    new MutationObserver(syncPad).observe(overlay,{attributes:true,attributeFilter:['hidden']});
    syncPad();
    const active=()=>document.fullscreenElement||document.webkitFullscreenElement;
    const expanded=()=>shell.classList.contains('expanded');
    // Read once. Entering native fullscreen later also changes display-mode.
    const standalone=navigator.standalone===true ||
        matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
    const request=()=>shell.requestFullscreen||shell.webkitRequestFullscreen;
    const canRequest=()=>!standalone && !!request() &&
        (document.fullscreenEnabled ?? document.webkitFullscreenEnabled ?? true);
    root.classList.toggle('nm-standalone',standalone);
    const zh=()=>root.lang.startsWith('zh');
    const state=()=>window.NightMarketDebug?.shell?.state;
    const {ios}=NightDevice;
    const touchDevice=matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints>0;
    const roll=()=>ios && !standalone && !canRequest();
    if(roll() && 'scrollRestoration' in history)history.scrollRestoration='manual';
    const offerFull=()=>touchDevice && !standalone && !expanded();

    // Optional: a Home Screen web app has no browser toolbars at all (iPhone only).
    const tip=document.getElementById('home-tip');
    tip.hidden=!nightEntry.home||standalone||!ios;
    function tipText(){
        if(tip.hidden)return;
        tip.textContent=zh()?'想完全沒有瀏覽器工具列：「分享」→「加入主畫面」，再從新圖示開啟。':
            'For no browser toolbars at all: Share → Add to Home Screen, then open the new icon.';
    }

    // ---- iPhone tab: swipe up to hide the toolbars ----
    const spacer=document.createElement('div');
    spacer.id='roll-space';
    const swipe=document.createElement('div');
    swipe.id='roll-hint';
    swipe.hidden=true;
    swipe.innerHTML='<div><b aria-hidden="true">↑</b><p></p></div>';
    document.body.append(swipe);
    // The window grows when the toolbars hide. Remember the opening and largest heights.
    let rollBase=0,firstH=innerHeight,maxH=innerHeight;
    const collapsed=()=>(scrollY>30 && innerHeight>rollBase+20) || (maxH>firstH+20 && innerHeight>=maxH-2);
    const stopped=st=>st==='idle'||st==='paused'||st==='over';
    const choosing=()=>!overlay.hidden && overlay.dataset.view==='choice';
    function rollCheck(){
        maxH=Math.max(maxH,innerHeight);
        const on=root.classList.contains('nm-roll'),st=state();
        // Ready: always ask for the swipe. Paused or over: only while the toolbars are showing.
        const prompt=on && stopped(st) && !choosing() && (st==='idle' || !collapsed());
        // Leave just enough room below for one swipe (see #roll-space): the glide ends at the bottom.
        if(prompt && swipe.hidden){
            const room=document.documentElement.scrollHeight-innerHeight;
            window.scrollTo(0,Math.max(0,room-220));
        }
        if(swipe.hidden===prompt)swipe.hidden=!prompt;
        root.classList.toggle('nm-prompt',prompt);
        if(prompt)rollText();
    }
    function rollText(){
        const st=state(),zh_=zh();
        const text=st==='paused'?(zh_?'往上滑繼續':'Swipe up to continue'):
            st==='over'?(zh_?'往上滑，再跑一次':'Swipe up to run again'):(zh_?'往上滑，開始逃跑！':'Swipe up to run!');
        const p=swipe.querySelector('p');
        if(p.textContent!==text)p.textContent=text;
    }
    for(const target of [window,window.visualViewport])target?.addEventListener('scroll',rollCheck,{passive:true});
    window.addEventListener('resize',rollCheck);
    setInterval(rollCheck,500);
    // iOS only unlocks audio on a tap: neither a scroll nor a swipe counts (WebKit bugs 212117, 248265).
    // Every tap counts, first of all the one on the start card; after that a swipe may wake the sound.
    const unlockAudio=()=>window.ArcadeCommon?.audio?.unlock?.();
    for(const type of ['touchend','click'])document.addEventListener(type,unlockAudio,{capture:true,passive:true});

    // An upward swipe on an element: 30 px of finger travel, or 30 px of page scroll if the
    // browser takes the gesture over (iOS may cancel the touch once it scrolls).
    function onSwipeUp(el,run){
        let y0=0,s0=0,armed=false,touching=false;
        el.addEventListener('touchstart',e=>{
            touching=e.touches.length===1;armed=false;
            if(touching){y0=e.touches[0].clientY;s0=scrollY;}
        },{passive:true});
        el.addEventListener('touchmove',e=>{if(touching && y0-e.touches[0].clientY>30)armed=true;},{passive:true});
        const end=()=>{
            if(!touching)return;
            touching=false;
            if(armed)run();
            else setTimeout(()=>{if(scrollY-s0>30)run();},250);
        };
        el.addEventListener('touchend',end,{passive:true});
        el.addEventListener('touchcancel',end,{passive:true});
    }

    // ---- Start card ----
    const startBtn=document.getElementById('overlay-btn');
    const small=document.createElement('button');
    small.type='button';
    small.id='start-small';
    small.hidden=true;
    startBtn.after(small);
    // Start through the shell directly: a nested startBtn.click() is ignored when the
    // original click was itself scripted (HTML "click in progress" flag).
    function startNow(){
        if(state()!=='idle')return;
        unlockAudio();
        window.NightMarketDebug.shell.start();
    }
    // The card's own action for the current state: start, continue or run again.
    function go(){
        const game=window.NightMarketDebug.shell,st=state();
        unlockAudio();
        if(st==='paused')game.resume();
        else if(st==='idle'||st==='over')game.start();
    }
    // A card may scroll only when it does not fit: otherwise the swipe would move the page instead
    // and bring the toolbars back (screen.css).
    const card=overlay.querySelector('.overlay-card');
    function fitCard(){for(const el of [overlay,card])el.classList.toggle('long',el.scrollHeight>el.clientHeight+1);}
    window.addEventListener('resize',fitCard);
    // One line under the card's button says what a swipe up does here.
    const line=document.createElement('p');
    line.id='swipe-line';
    line.hidden=true;
    card.append(line);
    function startCard(){
        const view=overlay.dataset.view;
        const show=!overlay.hidden && view==='idle' && offerFull();
        if(small.hidden===show)small.hidden=!show;
        const label=zh()?'在小畫面玩':'Play in this window';
        if(small.textContent!==label)small.textContent=label;
        if(show){
            const main=zh()?'全螢幕開始':'Play full screen';
            if(startBtn.textContent!==main)startBtn.textContent=main;
        }
        const z=zh(),full=offerFull();
        const text=!touchDevice||overlay.hidden?'':
            view==='paused'?(full?(z?'↑ 往上滑：全螢幕繼續':'↑ Swipe up: continue in full screen'):(z?'↑ 往上滑繼續':'↑ Swipe up to continue')):
            view==='over'?(full?(z?'↑ 往上滑：全螢幕再跑一次':'↑ Swipe up: run again in full screen'):(z?'↑ 往上滑再跑一次':'↑ Swipe up to run again')):'';
        if(line.textContent!==text)line.textContent=text;
        if(line.hidden===!!text)line.hidden=!text;
        fitCard();
    }
    new MutationObserver(startCard).observe(overlay,{attributes:true,attributeFilter:['hidden','data-view'],subtree:true,childList:true,characterData:true});
    startBtn.addEventListener('click',e=>{
        if(state()!=='idle'||!offerFull())return;
        // Take over the shell's start: go full screen first. Native fullscreen starts at once;
        // an iPhone tab waits for the swipe that also hides the toolbars.
        e.stopImmediatePropagation();
        enterFull();
        if(!roll())startNow();
    },true);
    small.addEventListener('click',startNow);
    // A swipe that goes on (start after the tap, continue, run again). On an iPhone tab the page is still gliding
    // after the finger lifts, and iOS keeps every touch for that scroll until it stops: resuming at
    // once left the cat unable to change lanes for a moment. Wait until the page is still, stop any
    // remaining glide, and go on only once the toolbars are hidden. Otherwise keep the "swipe up"
    // prompt; a second swipe goes on regardless, in case the toolbar size cannot be read.
    let lastScroll=0,settle=0,tries=0;
    window.addEventListener('scroll',()=>{lastScroll=performance.now();},{passive:true});
    function swipeGo(){
        if(!stopped(state()) || choosing())return;
        if(offerFull())enterFull();
        if(!root.classList.contains('nm-roll')){go();return;}
        const begun=performance.now();
        clearInterval(settle);
        settle=setInterval(()=>{
            const now=performance.now();
            if(now-lastScroll<180 && now-begun<1500)return;
            clearInterval(settle);
            window.scrollTo(window.scrollX,window.scrollY);   // halt any remaining glide
            if(!stopped(state()))return;
            if(collapsed() || ++tries>=2){tries=0;go();}
            rollCheck();
        },60);
    }
    onSwipeUp(swipe,swipeGo);
    onSwipeUp(overlay,()=>{if(!overlay.hidden && state()!=='idle')swipeGo();});

    let native=false,scroll=0,result='未請求';
    window.NightScreenInfo=()=>{
        const rect=document.getElementById('stage').getBoundingClientRect();
        return '螢幕 '+screen.width+'×'+screen.height+' 遊戲 '+Math.round(rect.width)+'×'+Math.round(rect.height)+
            ' 啟動 '+(standalone?'獨立':'分頁')+' 原生API '+(request()?'有':'無')+' 請求 '+result;
    };
    // Older engines lack container units. Size on viewport changes only.
    if(!CSS.supports('width','1cqh')){
        const wrap=pad.querySelector('.stage-wrap');
        const fit=()=>{
            wrap.style.width=expanded()?Math.min(pad.clientWidth,pad.clientHeight/1.5)+'px':'';
        };
        if(window.ResizeObserver)new ResizeObserver(fit).observe(pad);
        new MutationObserver(fit).observe(shell,{attributes:true,attributeFilter:['class']});
        window.addEventListener('resize',fit);
    }
    function label(){
        const text=expanded()?(zh()?'退出':'Exit'):(zh()?'全螢幕':'Full screen');
        btn.querySelector('span').textContent=text;
        btn.title=expanded()?(zh()?'退出全螢幕':'Exit full screen'):text;
        btn.setAttribute('aria-label',btn.title);
        btn.setAttribute('aria-pressed',String(expanded()));
    }
    function layout(on){
        if(on===expanded())return;
        if(on)scroll=window.scrollY;
        const rolling=on && roll();
        root.classList.toggle('nm-lock',on && !rolling);
        root.classList.toggle('nm-roll',rolling);
        if(rolling){rollBase=innerHeight;tries=0;document.body.append(spacer);}
        else spacer.remove();
        shell.classList.toggle('expanded',on);
        rollCheck();
        const audio=document.getElementById('sound-toggle');
        if(audio)(on?shell.querySelector('.control-actions'):shell.querySelector('.topbar-actions')).prepend(audio);
        label();
        startCard();
        if(!on)window.scrollTo({top:scroll,behavior:'instant'});
        window.NightStudy?.mark('screen');
    }
    function sync(){
        if(active()===shell){native=true;result='成功';layout(true);label();}
        else if(native){native=false;layout(false);}
    }
    // Apply the full-screen layout at once, including when the API is missing or refused.
    // The request itself must run inside the tap.
    function enterFull(){
        layout(true);
        if(canRequest()){
            result='已請求';
            Promise.resolve(request().call(shell)).then(sync,err=>{result=err?.name||'拒絕';});
        }else result=standalone?'已獨立啟動':request()?'停用':'無支援';
    }
    for(const name of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(name,sync);
    btn.addEventListener('click',async()=>{
        if(!expanded())return enterFull();
        if(active()===shell){
            try{await (document.exitFullscreen||document.webkitExitFullscreen).call(document);}
            catch{if(active()===shell)return;}
        }
        native=false;
        layout(false);
    });
    document.addEventListener('keydown',e=>{
        if(e.key==='Escape' && expanded() && !active())layout(false);
    });
    new MutationObserver(()=>{label();tipText();rollCheck();startCard();}).observe(root,{attributes:true,attributeFilter:['lang']});
    label();tipText();rollText();startCard();
    // A Home Screen web app is already full screen: use the full layout from the start.
    if(standalone)GameBoxCore.whenParsed(()=>layout(true));
})();
