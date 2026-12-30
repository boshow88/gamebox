'use strict';
// iPhone／iPad 專用：把 3D 畫面當即時影片播，按下時不卡，處理器也不用空轉。由 cpu-boost.js 載入。
// 改遊戲時哪些動作會弄壞它、為什麼有效、手機實測與限制，見 docs/night-market/engineering/heat-study.md。?video=0 關閉，改用空轉。
//
// 原因：手指按下時 Safari 忙著處理觸控，晚通知網頁、也晚把網頁畫面送上螢幕，所以漏一格。
// 做法：3D 畫面照常畫，再包成影片畫面，由背景執行緒準時交給系統的影片播放器，不經過 Safari。
// 每一格的時間表，以螢幕換圖為 0，一格約 16.7 ms：
//   −11  看自己的時鐘開始算、下令畫（不等瀏覽器通知）
//     0  瀏覽器通知「換圖了」，這時顯示晶片多半畫完，才把畫面包成影片；網頁不用站著等
//    +8  背景執行緒放出，下一次換圖出現
// 對時：瀏覽器的通知只會晚、不會早，所以只收「網頁閒著時」聽到的，取偏早的，每次最多修 0.3 ms。
//
// 退路：影片出狀況、畫面常常晚送、按下常常漏格，就換回原本的畫布，由 cpu-boost.js 接手；5 秒後再試，
// 同一次載入退回三次就不再用。遊戲自己跑不動（手機熱了、變慢）不算：換回畫布一樣慢，只會更耗電。
// 沒有這個功能、螢幕不是約 60 Hz、晚取畫面沒有用，則一開始就不用。
(() => {
    const LEAD = 11, OUT = 8, LATE = 13, HEAVY = 8;
    const el = id => document.getElementById(id), game = () => window.NightMarketDebug, now = () => performance.now();
    const playing = () => !document.hidden && game()?.shell?.state === 'playing';
    const native = window.requestAnimationFrame.bind(window), nativeCancel = window.cancelAnimationFrame.bind(window);
    const median = list => [...list].sort((a, b) => a - b)[list.length >> 1];
    const about60 = gap => gap > 15.5 && gap < 18;
    let on = false, ok = null, why = '', video = null, worker = null, send = null, view = null, paint = null, ticker = 0;
    const stats = { frames: 0, timer: 0, sent: 0, failed: 0, late: 0, skipped: 0, downs: 0, missed: 0, start: {} };

    // ---- 影片通道 ----
    // 計時器晚到時，舊畫面可能排在新畫面後面，寧可丟掉也不要倒退。
    const WORKER = `let w=null,last=0;
        try{const g=new VideoTrackGenerator();w=g.writable.getWriter();postMessage({track:g.track},[g.track]);}
        catch(e){postMessage({why:String(e)});}
        const clock=()=>performance.timeOrigin+performance.now();
        const put=(f,tick)=>{if(tick<last)return f.close();last=tick;w.write(f).catch(()=>{try{f.close();}catch{}});};
        onmessage=({data:d})=>{
            if(d.ping)return postMessage({pong:d.ping,at:clock()});
            if(d.writable){w=d.writable.getWriter();return;}
            if(!w)return d.f.close();
            const wait=d.at-clock();if(wait>.7)setTimeout(put,wait,d.f,d.tick);else put(d.f,d.tick);};`;
    // 頁面和背景執行緒的錶可能差幾毫秒，來回最快的那次最準。差距比來回的一半還小就當作沒有差。
    let skew = 0, trip = Infinity;
    const wall = t => performance.timeOrigin + t + (Math.abs(skew) > trip / 2 + 1 ? skew : 0);
    function pong(sent, at) {
        const t = now();
        if (t - sent < trip) { trip = t - sent; skew = at - performance.timeOrigin - (t + sent) / 2; }
    }
    function open() {
        if (typeof VideoFrame === 'undefined' || typeof Worker === 'undefined') return giveUp('沒有 VideoFrame');
        // 有的 App 不准影片在網頁裡播，一播就會跳成系統的全螢幕播放器。不認得這個問法的瀏覽器兩邊都答否。
        if (matchMedia('not (-webkit-video-playable-inline)').matches) return giveUp('影片不能在網頁裡播');
        worker = new Worker(URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' })));
        worker.onerror = e => giveUp(e.message || '背景執行緒出錯');
        const ready = track => {
            send = (f, at, tick) => worker.postMessage({ f, at: wall(at), tick: wall(tick) }, [f]);
            // 載入時最忙，對錶拉長到 6 秒。
            for (let i = 0; i < 40; i++) setTimeout(() => worker.postMessage({ ping: now() }), i * 150);
            play(track);
            measure();
        };
        // 電腦上的 Chrome 沒有 VideoTrackGenerator，改用它的舊名，只拿來跑自動測試。
        const old = typeof MediaStreamTrackGenerator === 'undefined' ? null : new MediaStreamTrackGenerator({ kind: 'video' });
        worker.onmessage = ({ data }) => {
            if (data.pong) pong(data.pong, data.at);
            else if (data.track) ready(data.track);
            else if (!old) giveUp(data.why);
        };
        if (old) { const { writable } = old; worker.postMessage({ writable }, [writable]); ready(old); }
    }
    function play(track) {
        video = Object.assign(document.createElement('video'), { id: 'street-video', muted: true, playsInline: true, autoplay: true, disablePictureInPicture: true });
        video.setAttribute('playsinline', ''); video.setAttribute('aria-hidden', 'true');
        // Firefox iPhone 版（161、162）會替每個新影片打開播放控制列，一開跑就冒出「Live Broadcast」。關掉它。
        const plain = () => { if (video.controls) video.controls = false; };
        plain();
        video.addEventListener('play', plain);
        // 一定要拉滿。依比例（contain、cover）的話，iPhone 會先照上一個尺寸擺約 0.3 秒，畫面縮小、旁邊露出底色。
        video.style.objectFit = 'fill';
        // 墊在最底下，不用時被街景蓋住。不能藏起來：Safari 會停掉看不見的靜音影片。
        el('view3d').prepend(video);
        video.srcObject = new MediaStream([track]);
        const go = () => video.play().then(() => { if (ok === null) ok = true; }, e => { why = String(e); });
        go();
        addEventListener('pointerup', () => { if (ok !== false && video.paused) go(); }, { capture: true, passive: true });
        // 影片要先收到畫面才會開始播，開跑前先送幾張黑的。
        const c = document.createElement('canvas'); c.width = c.height = 16; c.getContext('2d').fillRect(0, 0, 16, 16);
        let n = 0;
        const prime = setInterval(() => {
            if (ok !== null || on || ++n > 100) return clearInterval(prime);
            try { send(new VideoFrame(c, { timestamp: Math.round(now() * 1000) }), 0, 0); } catch (e) { why = String(e); }
        }, 100);
    }

    // ---- 畫面 ----
    let pending = false, grabTimer = 0, sent = 0, checks = 0, darkRun = 0, costs = [];
    // 影片蓋上來之前，看到的是原本的畫布。尺寸和上次送的不同就多等到第 30 張（半秒），讓影片先換好尺寸。
    let covered = false, coverAt = 6, wide = 0, tall = 0;
    function cover(next) {
        covered = next;
        video.style.zIndex = next ? 1 : ''; el('street').style.visibility = next ? 'hidden' : '';
    }
    // ---- 畫面大小改變：game-view.js 每次都先來問 ----
    // 影片露著時不能換尺寸，會閃。網址列滑出來就把畫面貼在底部、維持原尺寸，只被擋掉一點天空，影片停下時才對齊。
    // 變高、變寬、按了全螢幕鈕則非換不可：先露出畫布並照新尺寸畫好，影片在底下換完再蓋回來。
    let pinned = false, full = false;
    const expanded = () => !!el('view3d').closest('.expanded');
    function pin(height) {
        pinned = !!height;
        el('view3d').style.top = height ? 'auto' : ''; el('view3d').style.height = height ? height + 'px' : '';
    }
    // width、height 是現在畫的大小。回傳 true：照舊，不用換。
    function keep(width, height) {
        const room = el('view3d').parentElement;
        if (on && room.clientWidth === width && expanded() === full && room.clientHeight <= height && room.clientHeight > height * .75) {
            if (!pinned) pin(height);
            return true;
        }
        if (pinned) pin(0);
        return false;
    }
    // 尺寸已經換了。回傳 false：影片沒在播，請遊戲自己重畫。
    function swap() {
        if (!on) return false;
        full = expanded();
        clearTimeout(grabTimer); pending = false; sent = 0;
        cover(false);
        paint(game().shell.state);
        return true;
    }
    // 遊戲偶爾會在節奏外多畫一次。影片蓋著就不理它，下一格自然會畫；還沒蓋上來時只畫不送。
    let ticking = false, updating = false;   // updating：這一格是在瀏覽器換圖的當下才跑的
    function draw(state) {
        if (on && !ticking) {
            if (covered) return;
            if (pending) grab();
            return paint(state);
        }
        paint(state);
        if (!on) return;
        // 時鐘還沒量好，照瀏覽器的節奏，馬上取。畫布還露著時也要馬上取：瀏覽器一換圖就清掉它，晚取會是黑的。
        // 遲到、在換圖當下才畫的那一格也一樣，藏起來的畫布照樣會被清掉，晚取是透明的，整個街景會閃一下。
        if (!locked || !covered || updating) return grab();
        // 先把畫的指令送出去，網頁就空出來。按下時瀏覽器會晚通知，所以 +2 ms 還沒來就自己取。
        el('street').getContext('webgl2').flush();
        pending = true;
        grabTimer = setTimeout(grab, Math.max(1, tickTime + 2 - now()));
    }
    // 瀏覽器一換圖，畫布內容就可能被清掉，所以 beat() 和 run() 會先把還沒取的取走。
    function grab() {
        clearTimeout(grabTimer);
        const waited = pending, a = now();
        pending = false;
        try {
            const f = new VideoFrame(el('street'), { timestamp: Math.round(tickTime * 1000) });
            if (waited) proveLateGrab(f, now() - a);
            if (f.codedWidth !== wide || f.codedHeight !== tall) {
                wide = f.codedWidth; tall = f.codedHeight; coverAt = sent + 30;
                if (covered) cover(false);
            }
            send(f, tickTime + OUT, tickTime);
            stats.sent++; sent++;
            if (waited) work(now() - a);
            judge(now() - tickTime > LATE, dragged || (ticking ? now() - lastRun : worked) > HEAVY);
        } catch (e) { stats.failed++; why = String(e); }
        busyUntil = now();
        // 影片確定有畫面才把原本的畫布藏起來，否則會閃黑。
        if (on && !covered && sent >= coverAt) cover(true);
    }
    // 晚取要真的有用。連三張全黑，就是這支手機不適合。40 張的中位數仍要等 5 ms 以上，可能只是手機正熱，過一會再試。
    let eye = null;
    function proveLateGrab(f, cost) {
        if (checks < 12) {
            checks++;
            eye ||= Object.assign(document.createElement('canvas'), { width: 8, height: 8 }).getContext('2d', { willReadFrequently: true });
            eye.clearRect(0, 0, 8, 8); eye.drawImage(f, 0, 0, 8, 8);
            darkRun = eye.getImageData(0, 0, 8, 8).data.every((v, i) => i % 4 === 3 || v < 6) ? darkRun + 1 : 0;
            if (darkRun === 3) giveUp('取到的畫面是黑的');
        }
        if (costs.length < 40 && costs.push(cost) === 40 && median(costs) >= 5) { costs = []; fall('取畫面太慢'); }
    }

    // ---- 時鐘與主迴圈 ----
    // 每格都有編號，同一格不會畫兩次。base 是第 0 格的換圖時刻，T 是一格的長度。
    let T = 1000 / 59.97, base = 0, tickIndex = -1, tickTime = 0, timer = 0, asked = 0, id = 0, heard = 0, locked = false, busyUntil = 0, starved = 0;
    let offs = [], gaps = [];
    // 這一格遊戲自己用掉多少時間（算、下令畫、等顯示晶片）。超過 HEAVY，這一格和被它拖到的下一格慢了，都是遊戲慢，不是影片慢。
    let worked = 0, most = 0, dragged = false;   // most：上次聽到換圖以來最重的一格
    function work(ms) { worked += ms; most = Math.max(most, worked); }
    const waiting = new Map();
    function run(k) {
        if (pending) grab();
        const t = base + k * T, at = now();
        if (tickIndex >= 0) for (let i = tickIndex + 1; i < k; i++) { stats.skipped++; judge(true, worked > HEAVY); }
        dragged = worked > HEAVY; worked = 0;
        if (pressed) { pressed = false; if (!dragged) judgePress(at - lastRun >= 25); }
        lastRun = at; tickIndex = k; tickTime = t; stats.frames++;
        const early = Math.round(at - t); stats.start[early] = (stats.start[early] || 0) + 1;
        const list = [...waiting.values()]; waiting.clear();
        ticking = true;
        try { for (const f of list) f(t); } finally { ticking = false; }
        busyUntil = now(); work(busyUntil - at);
        if (waiting.size) arm();
    }
    function arm() {
        if (!asked) asked = native(beat);
        // 太久沒有乾淨的通知，就讓一格不提早、等瀏覽器叫，網頁空著才能重新對時。
        if (on && locked && !timer && starved < 60) timer = setTimeout(early, Math.max(1, base + (tickIndex + 1) * T - LEAD - now()));
    }
    function early() {
        timer = 0;
        if (!waiting.size || !on) return;
        const k = Math.floor((now() + LEAD - base) / T + .1);
        if (k <= tickIndex) return arm();
        stats.timer++; run(k);
    }
    function resetClock() { clearTimeout(timer); timer = 0; base = 0; tickIndex = -1; offs = []; gaps = []; locked = false; starved = 0; }
    function beat(ts) { updating = true; try { hear(ts); } finally { updating = false; } }
    function hear(ts) {
        asked = 0;
        const idle = ts - busyUntil;
        if (pending) grab();
        if (!waiting.size) return;
        if (!base || Math.abs(ts - heard) > 250) { resetClock(); base = heard = ts; return run(0); }
        // 每 2 秒確認螢幕還是約 60 Hz（玩到一半可能開低耗電模式）。遊戲忙的時候會錯過換圖，間隔不代表螢幕，不算。
        const light = most <= HEAVY; most = 0;
        if (on && light && gaps.push(ts - heard) === 120) { const gap = median(gaps); gaps = []; if (!about60(gap)) return fall('更新速度不是約 60 Hz'); }
        heard = ts;
        if (idle > 1.5) {
            starved = 0;
            offs.push(ts - base - Math.round((ts - base) / T) * T); if (offs.length > 30) offs.shift();
            const off = [...offs].sort((a, b) => a - b)[Math.floor(offs.length * .3)];
            // 開頭先照瀏覽器的節奏畫 12 格，量好時鐘才改由計時器叫；之後每次只修一點點。
            const fix = locked ? Math.max(-.3, Math.min(.3, off * .1)) : offs.length >= 12 ? off : 0;
            if (fix) { base += fix; offs = offs.map(v => v - fix); }
            if (offs.length >= 12) locked = true;
        } else starved++;
        const k = Math.floor((ts - base) / T + .25);
        if (k <= tickIndex) { asked = native(beat); return; }
        clearTimeout(timer); timer = 0; run(k);
    }
    // 差 0.01 ms，一秒就漂 0.6 ms，所以在標題畫面先量 4 秒：頭尾各 60 次通知的中位數相減。提早開跑就用預設值。
    function measure() {
        const list = [];
        native(function next(ts) {
            if (ok === false || document.hidden || game()?.shell?.state !== 'idle') return;
            if (list.length && ts - list.at(-1) > 100) list.length = 0;
            list.push(ts);
            if (list.length < 240) return native(next);
            if (!about60(median(list.slice(1).map((t, i) => t - list[i])))) return giveUp('螢幕不是約 60 Hz');
            const t0 = list[0], phase = part => median(part.map(t => t - t0 - Math.round((t - t0) / T) * T));
            const got = T + (phase(list.slice(-60)) - phase(list.slice(0, 60))) / Math.round((list[210] - list[30]) / T);
            if (got > 16.6 && got < 16.75) T = got;
        });
    }

    // ---- 什麼時候用、什麼時候退回 ----
    let restUntil = 0, falls = 0, frames = 0, late = 0, badRuns = 0, pressed = false, lastRun = 0, presses = [];
    let seenTime = 0, seenAt = 0, seenSent = 0, seenFailed = 0;
    // 每 300 格（約 5 秒）看一次，連兩次都超過四分之一晚送才算。手機實測平常最多 2%，邊玩邊錄影最多 17%。
    // slow：是遊戲自己慢。不怪影片，照樣留在影片。
    function judge(isLate, slow) {
        if (isLate) stats.late++;
        if (slow) isLate = false;
        if (!on || sent < 90) return;   // 剛開始的 1.5 秒不算
        frames++; if (isLate) late++;
        if (frames < 300) return;
        badRuns = late > frames / 4 ? badRuns + 1 : 0;
        frames = late = 0;
        if (badRuns === 2) fall('畫面常常晚送');
    }
    // 最近 10 次按下有 4 次漏格就退回。手機實測 247 次漏 7 次。
    function judgePress(missed) {
        stats.downs++; if (missed) stats.missed++;
        if (presses.push(missed) > 10) presses.shift();
        if (presses.filter(Boolean).length >= 4) fall('按下常常漏格');
    }
    addEventListener('pointerdown', () => { pressed = on && sent > 90; }, { capture: true, passive: true });
    // 又送了 20 張，影片時間卻 0.6 秒沒前進，或畫面一直送不出去。遊戲自己畫得慢不算影片壞掉。
    function watchVideo() {
        if (video.paused) video.play().catch(() => {});
        if (video.currentTime !== seenTime || !seenAt) { seenTime = video.currentTime; seenAt = now(); seenSent = stats.sent; }
        if (now() - seenAt > 600 && stats.sent - seenSent >= 20) fall('影片停住');
        else if (stats.failed - seenFailed >= 5) fall(why);
    }
    function fall(reason) {
        if (!on) return;
        why = reason;
        if (++falls >= 3) return giveUp(reason);
        restUntil = now() + 5000;
        show(false);
    }
    function giveUp(reason) { ok = false; why = reason; clearInterval(ticker); show(false); }
    function show(next) {
        if (next === on) return;
        if (next) window.NightMarketView.resized();   // 接手前先確定尺寸是最新的
        on = next; sent = frames = late = badRuns = 0; presses = []; pressed = pending = false; seenAt = 0; seenFailed = stats.failed;
        clearTimeout(grabTimer);
        resetClock();
        coverAt = 6; full = expanded();
        if (on) return;
        if (video) cover(false);
        if (pinned) { pin(0); window.NightMarketView?.resized(); }   // 現在才對齊
        // 還排著的回呼交還給瀏覽器
        if (waiting.size && !asked) asked = native(beat);
        if (!playing()) game()?.render();
    }
    // 只在遊玩中用影片；暫停、選單、結束都換回原本的畫布。3D 畫面中斷後會重建，要重新接上。
    function sync() {
        const latest = window.NightMarketView;
        if (latest && latest !== view) { view = latest; paint = view.draw; view.draw = draw; }
        if (on && playing()) watchVideo();
        show(ok === true && !!latest && playing() && now() > restUntil);
    }
    (function start() {
        if (!window.NightMarketView || !game()?.shell) return setTimeout(start, 50);
        // 沒在用影片時，照瀏覽器原本的方式。
        window.requestAnimationFrame = f => { if (!on) return native(f); waiting.set(++id, f); arm(); return -id; };
        window.cancelAnimationFrame = n => { if (n < 0) waiting.delete(-n); else nativeCancel(n); };
        ticker = setInterval(sync, 100);
        document.addEventListener('visibilitychange', () => { if (ok !== false) sync(); });
        open();
    })();
    window.NightVideoOut = { stats, keep, swap, get on() { return on; }, get ok() { return ok; }, get why() { return why; }, get falls() { return falls; }, get locked() { return locked; }, get video() { return video; } };
})();
