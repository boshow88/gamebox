# 夜市逃亡｜iPhone 特別處理總表

遇到「只有 iPhone 才有」的問題，或要改到下面任何一個檔案，先看這頁。這裡只寫結論，細節在各列的連結。

**iPhone 上的 Firefox、Chrome 底層通常也是 Safari 的引擎**，換瀏覽器多半避不開。遊戲規則（跳躍、撞擊、計分）沒有為 iPhone 另寫一套。

## 有哪些

| 玩家會看到 | 原因 | 怎麼處理 | 在哪裡 | 狀態 |
|---|---|---|---|---|
| 每次按下，畫面頓一格 | Safari 忙著處理手指，晚通知網頁換圖（[WebKit 273336](https://bugs.webkit.org/show_bug.cgi?id=273336)） | 把 3D 畫面當即時影片播，不經過 Safari | [video-out.js](../../../js/games/night-market/ui/video-out.js) · [發熱研究](heat-study.md) | iPhone 14 Pro 盲測和實玩確認 |
| 手機發熱 | 以前靠處理器空轉來避免頓，占整機耗電 45% | 平常用影片。影片不能用時才空轉 | [cpu-boost.js](../../../js/games/night-market/ui/cpu-boost.js) · [卡頓根因](iphone-touch-hitch.md) | 同上 |
| Firefox 一開跑跳出「Live Broadcast」 | Firefox 替每個新影片打開播放控制列 | 影片一建好就關掉 | `video-out.js` 的 `play` | 2026-12-28 改，使用者在 iPhone 上確認正常 |
| 網址列滑出來時畫面閃、縮小或露出紫邊 | 影片換尺寸時，iPhone 約有 0.3 秒照舊比例擺 | 影片露著就不換尺寸，非換不可就先露出畫布；影片一律拉滿 | `video-out.js` 的 `keep`、`swap`、`cover` | 2026-12-28 改，依使用者錄影找到原因，在 iPhone 上確認正常 |
| 有幾局整個街景一直閃，露出底色 | 手機慢一點時，每十幾格會有一格拖到瀏覽器換圖當下才畫，晚取就是空的 | 那一格馬上取 | `video-out.js` 的 `draw`、`updating` | 2026-12-30 改，依使用者錄影找到，在 WebKit 重現並修好，iPhone 待確認 |
| 不能真的全螢幕 | iPhone 的瀏覽器不讓一般網頁全螢幕 | 往上滑，讓瀏覽器自己收起網址列，同時開跑 | [screen.js](../../../js/games/night-market/ui/screen.js) 的「iPhone tab」段、[night-market.css](../../../css/night-market.css) 的 `nm-roll` · [實測](iphone-touch-hitch.md#全螢幕另一個問題) | iPhone 確認 |
| 從主畫面圖示打開 | 沒有網址列，本來就占滿螢幕 | 一樣先開小畫面，點「全螢幕開始」就放大並開跑，不用上滑 | `screen.js` 的 `offerFull`、`roll` | 2026-12-28 改，使用者確認正常 |
| 沒有聲音 | iOS 要玩家「點」過才准出聲，滑動不算 | 第一次一定先點「全螢幕開始」；每次點都順便叫醒聲音 | `screen.js` 的 `unlockAudio` | iPhone 確認 |
| 來電或鎖定後沒聲音，或一次播出一堆 | iOS 把聲音引擎停住 | 回來時重新啟動，過期的音效丟掉 | [shell-core.js](../../../js/shell-core.js) 的 `wake`、`flush`（全站共用） | 已改。沒有專門的檢查，要在手機上鎖定再回來聽 |
| 全螢幕時按「繼續」沒反應 | 螢幕最下緣的點擊被 Safari 拿去叫出網址列 | 暫停和結束的卡片放中間 | `night-market.css` | 已改，原因是在 iPhone 上找到的 |
| 偶爾滑動沒反應 | iOS 可能漏掉「手指放開」 | 新的第一根手指按下時，清掉舊紀錄 | [game.js](../../../js/games/night-market/game.js) 的 `onPointerDown` | 電腦檢查通過 |

## 規矩

1. **是不是 iPhone 只問 [device.js](../../../js/games/night-market/ui/device.js)** 的 `NightDevice.ios`，別的檔案不自己判斷。能直接問功能有沒有的就問功能，例如 `screen.js` 看有沒有全螢幕。
2. **跟影片有關的都放進 `video-out.js`。** 街景程式只在尺寸改變時問它 `keep()` 和 `swap()`。
3. 改 `#street` 的尺寸、每格的工作量或主迴圈之前，先看[改遊戲時要守住的事](heat-study.md#改遊戲時要守住的事)。
4. 改了 js 或 css，要更新載入網址的 `?v=`，不然手機會拿到舊檔。`video-out.js` 的版本寫在 `cpu-boost.js` 裡。

## 怎麼檢查

電腦：`node tools/night-market/check.js`。和 iPhone 最有關的是 `video-out-browser`、`screen-browser`、`sound-browser`、`choice-browser`、`idle-browser`。

**電腦過關不代表 iPhone 沒問題。** 電腦的 Chrome 沒有上面大部分的毛病，那些檢查只是模仿。要在手機上看：

- Safari 和 Firefox 都要：點「全螢幕開始」、上滑開跑，看畫面有沒有縮小、露邊或跳出播放器，有沒有聲音。
- 玩到一半點下面的網址，再暫停、繼續。
- 鎖定手機再回來，聲音還在。
- 一閃而過的問題用螢幕錄影，再逐格看：`ffmpeg -i 錄影.mp4 -vf "select='between(t,4,5)',scale=190:-1,tile=12x5" -vsync 0 frames.png`。

**比較用的網址：** `?video=0` 不用影片、只空轉；`?boost=0` 兩者都關，會頓；`?flat=0` 三層畫面。

## 還不知道的

- 只有一支 iPhone 14 Pro 測過。舊機型、iPad、低耗電模式都沒在實機上試。
- Android 只在很少的裝置上量過，沒看到同樣的問題，不代表每一台都沒有。
