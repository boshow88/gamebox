'use strict';
// iOS WebKit 按下掉幀的繞道。說明見 docs/night-market/engineering/iphone-touch-hitch.md。
// CPU 處於省電狀態時，手指按下後瀏覽器要等觸控事件處理完才排下一幀，因而錯過畫面更新
// （WebKit bug 273336）。讓背景執行緒每幀忙幾 ms，iPhone 就會維持效能狀態。
// 所需負載會隨場景與手機溫度變化：hitch-lab v4 每幀 6 ms 有效，v5（WebGL、手機已熱）6 ms 不夠。
// 因此自動調整：最近 10 次按下有 2 次那一幀 ≥25 ms 才加 1 ms（上限 12），連續 20 次沒掉幀就減 1 ms（下限 6）。
// 下限 6 是手機量出來的（2026-12-25，含 3D 貓的版本）：每幀 0～4 ms 按下 131 次全掉幀，5 ms 掉 13/39，6 ms 掉 1/33。
// 忙的時候用處理器的等待指令（Atomics.pause，Safari 18.4 起）：手機實測按下掉 2/33，和一般迴圈的 1/33
// 分不出高下，整機少 0.41 W（3.83 → 3.42 W）。沒有這個指令就用一般迴圈。
// 開始或繼續後的前 1.5 秒不計（負載剛啟動，處理器還沒拉起來）。實機：初版「一次就 +2」在涼手機 130 秒內
// 誤升到 12 ms；同一支手機另一局玩近 10 分鐘、已變熱，6 ms 都沒掉幀。
// 空轉只治「處理器在省電」。遊戲本來就跑不動（手機熱了）或螢幕只有 30 Hz 時，每格都慢，空轉救不了，只會更熱、
// 更慢，所以那一段就停下，下次開始或繼續再重新判斷。
// 負載放在 Worker，不佔遊戲主執行緒。只在遊玩中執行，暫停、選單、結束、切到背景就停。
// iPhone／iPad（所有 iOS 瀏覽器都是 WebKit）預設開啟。Android 與電腦量過沒有這個問題，預設關閉。
// 2026-12-26 起是備用：畫面當影片播時不空轉，影片不能用才由這裡接手。
// ?video=0 不用影片，只空轉。?boost=N 同時關掉影片，固定 N ms 不自動調整（上限 12），?boost=0 兩者都關。
(() => {
    const { ios } = NightDevice;
    const folder = new URL('.', document.currentScript.src).href;
    const query = new URLSearchParams(globalThis.NightPlayer?.search??location.search), param = query.get('boost'), viaVideo = query.get('video');
    // iPhone／iPad 平常把畫面當影片播，不用空轉（video-out.js）；影片不能用的時候才由這裡接手。
    if (viaVideo === '1' || ios && viaVideo !== '0' && param === null)
        document.head.append(Object.assign(document.createElement('script'), { src: folder + 'video-out.js?v=16' }));
    const fixed = param !== null;
    const MIN = 6, MAX = 12, START = 6;
    let ms = fixed ? Math.min(MAX, Number(param) || 0) : ios ? START : 0;
    if (!(ms > 0) || typeof Worker === 'undefined') return;
    // 每次開始或改負載都換一個世代編號，舊迴圈自動結束，不會同時跑兩個。
    const source = `let gen=0;
const calm=typeof Atomics!=='undefined'&&typeof Atomics.pause==='function';
const next=typeof requestAnimationFrame==='function'?f=>requestAnimationFrame(f):f=>setTimeout(f,1000/60);
onmessage=m=>{
  gen++;
  if(!m.data.on)return;
  const mine=gen,ms=m.data.ms;
  const f=()=>{if(mine!==gen)return;const until=performance.now()+ms;
    if(calm)while(performance.now()<until)for(let i=0;i<64;i++)Atomics.pause();
    else while(performance.now()<until);
    next(f);};
  next(f);
};`;
    let worker;
    try { worker = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))); }
    catch (e) { return; }
    let active = false, since = 0, total = 0;
    const stats = { downs: 0, hits: 0, clean: 0, raised: 0, lowered: 0, strained: 0 };
    const recent = [];   // 最近 10 次計入的按下，1＝掉幀
    let warmUntil = 0;
    let seen = 0, slow = 0, strained = false;   // 沒按下時也常常慢：不是省電害的
    function send() { worker.postMessage({ on: active, ms }); }
    function sync() {
        // 畫面改由影片播放時不用空轉；影片沒在播就照常空轉。
        const playing = !document.hidden && window.NightMarketDebug?.shell?.state === 'playing';
        if (!playing) strained = false;
        const next = playing && !strained && !window.NightVideoOut?.on;
        if (next === active) return;
        active = next;
        const now = performance.now();
        if (active) { since = now; last = before = seen = slow = 0; pending = false; warmUntil = now + 1500; watch(); } else total += now - since;
        send();
    }
    // 偵測：按下之後的第一個動畫回呼，若和前一個回呼相隔 ≥25 ms，就是按下掉了一幀。
    // 用實際進入回呼的時間；iOS 上與回呼時間戳一致，Chrome 的時間戳則不反映主執行緒被拖慢。
    let last = 0, before = 0, pending = false, queued = false;   // before：上一格的間隔
    function watch() { if (!queued) { queued = true; requestAnimationFrame(frame); } }
    function frame() {
        queued = false;
        if (!active) return;   // 停下時不再每幀喚醒頁面，下次開始由 sync 重新排
        const t = performance.now(), gap = last ? t - last : 0, counts = gap && t > warmUntil;
        // 每 120 格看一次，超過四分之一慢，就是跑不動。
        if (counts && !pending && !fixed) {
            seen++; if (gap >= 25) slow++;
            if (seen === 120) {
                if (slow > 30) { strained = true; stats.strained++; return sync(); }
                seen = slow = 0;
            }
        }
        // 前一格也慢，就不是按下害的，不算。
        if (counts && pending && before < 25) {
            stats.downs++;
            const hit = gap >= 25;
            recent.push(hit ? 1 : 0);
            if (recent.length > 10) recent.shift();
            if (hit) {
                stats.hits++; stats.clean = 0;
                if (!fixed && ms < MAX && recent.reduce((a, b) => a + b, 0) >= 2) {
                    ms++; stats.raised++; recent.length = 0; send();
                }
            } else if (++stats.clean >= 20 && !fixed && ms > MIN) {
                stats.clean = 0; ms--; stats.lowered++; send();
            }
        }
        pending = false;
        last = t; before = gap;
        watch();
    }
    addEventListener('pointerdown', () => { if (active) pending = true; }, { capture: true, passive: true });
    setInterval(sync, 200);
    document.addEventListener('visibilitychange', sync);
    window.NightCpuBoost = { get ms() { return ms; }, fixed, stats, get active() { return active; },
        get seconds() { return (total + (active ? performance.now() - since : 0)) / 1000; } };
})();
