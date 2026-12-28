'use strict';
// Until the street, the cat and the stall owner are all there, the start card says so instead of offering
// a start: the game is never played with flat stand-ins. When a file does not come, the card offers to
// load again (a Home Screen app has no reload button). html.nm-loading is on for as long as that lasts.
const NightLoading=(()=>{
    const root=document.documentElement,button=document.getElementById('overlay-btn');
    if(!button)return null;
    const box=document.createElement('div'),text=document.createElement('p'),again=document.createElement('button');
    box.id='load-note';
    text.setAttribute('role','status');
    again.type='button';
    again.className='btn btn-primary';
    again.addEventListener('click',()=>location.reload());
    box.append(text,again);
    button.before(box);
    let state='busy';
    const SAY={busy:['載入中…','Loading…'],slow:['網路有點慢，還在載入…','Slow connection, still loading…'],
        failed:['載入失敗，請檢查網路','Could not load. Check your connection.']};
    function show(next=state){
        state=next;
        const zh=root.lang.startsWith('zh');
        root.classList.toggle('nm-loading',state!=='ready');
        again.hidden=state!=='slow'&&state!=='failed';
        again.textContent=zh?'重新載入':'Load again';
        if(SAY[state])text.textContent=SAY[state][zh?0:1];
    }
    show();
    new MutationObserver(()=>show()).observe(root,{attributes:true,attributeFilter:['lang']});
    // A download can also hang without ever failing.
    const late=setTimeout(()=>{if(state==='busy')show('slow');},20000);
    return {
        done(){clearTimeout(late);show('ready');},
        failed(error){console.error(error);clearTimeout(late);show('failed');},
        // get() again after a short wait when it fails: a phone's connection often drops for a moment.
        async retry(get){
            for(const pause of [600,2000]){
                try{return await get();}catch(error){console.warn('再試一次',error);}
                await new Promise(ok=>setTimeout(ok,pause));
            }
            return get();
        },
    };
})();
