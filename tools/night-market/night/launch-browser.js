'use strict';
// The game as GameBox publishes it: the plain address, scores, both languages, the retired 2D address,
// the launcher's card and records.
//   node tools/night-market/night/launch-browser.js [chrome]
const assert=require('node:assert/strict');
if(process.argv[2])process.env.CHROME=process.argv[2];
const {ROOT,serve,chrome,READY,IPHONE}=require('../perf/lib');
const scores="JSON.parse(localStorage.getItem('arcadeGames:scores:night-market')||'{}').best||{}";
const over=n=>`NightMarketDebug.shell.start();NightMarketDebug.shell.gameOver({score:${n},meta:{}});0`;
(async()=>{
    const site=await serve(ROOT),page=site.base+'/games/night-market.html';
    await chrome(async p=>{
        await p.send('Emulation.setUserAgentOverride',IPHONE);
        await p.open(page,{width:393,height:735});await p.until(READY);
        assert.equal(await p.run('location.search'),'');
        assert.deepEqual(await p.run('[NightPlayer.home,NightPlayer.records,NightMarketCourse.style.name,!!NightMarketCourse.lab.live]'),[true,true,'patterns',true]);
        assert.deepEqual(await p.run("[document.title,document.getElementById('overlay-title').textContent]"),['夜市逃亡 · GameBox','夜市逃亡']);
        await p.until("document.fonts.status==='loaded'");
        await p.run("document.querySelector('#lang-toggle [data-lang=en]').click();0");
        assert.deepEqual(await p.run("[document.title,document.getElementById('overlay-title').textContent]"),['Night Market Dash · GameBox','Night Market Dash']);
        const seen=await p.run("document.querySelector('.game-shell').innerText");
        assert(!/[\u4e00-\u9fff]/.test(seen.replace('中','')),'Chinese in the English page: '+seen);
        await p.run("document.querySelector('#lang-toggle [data-lang=zh]').click();0");
        console.log('PASS 乾淨的網址就是正式玩法，標題跟著語言換');
        // everything the page asks this site for is there, the models and the iPhone's video included
        await p.until("['orange/moves.bin','orange/runs.bin','orange/coat.jpg','boss/boss.bin','boss/coat.jpg','ui/video-out.js'].every(f=>performance.getEntriesByType('resource').some(e=>e.name.includes(f)&&e.responseStatus===200))");
        assert.deepEqual(await p.run("performance.getEntriesByType('resource').filter(e=>e.name.startsWith(location.origin)&&e.responseStatus>=400).map(e=>e.name)"),[]);
        await p.run('NightMarketDebug.shell.start();0');
        await p.until("window.NightVideoOut?.on||NightVideoOut?.why");
        console.log('PASS 模型和 iPhone 影片輸出都載入了，沒有缺檔');

        // the 2D game's best stays where it was and counts for nothing here
        await p.run("ArcadeCommon.scores.submit('night-market','default',113709);0");
        await p.open(page,{width:393,height:735});await p.until(READY);
        assert.equal(await p.run("document.getElementById('best').textContent"),'0');
        await p.run(over(4321));
        assert.deepEqual(await p.run(scores),{default:113709,run:4321});
        assert.match(await p.run("document.getElementById('best').textContent"),/4,?321/);
        await p.run(over(1000));
        assert.equal((await p.run(scores)).run,4321);
        console.log('PASS 成績會記錄，和 2D 的分開，較低的不蓋掉最佳');
        for(const q of ['?view=old','?route=343','?lab=E3','?lab=live&home=1&fun=old']){
            await p.open(page+q,{width:393,height:735});await p.until("!!window.NightMarketDebug?.shell&&!document.documentElement.classList.contains('nm-loading')");
            await p.run(over(999999));
            assert.deepEqual(await p.run(scores),{default:113709,run:4321},q);
        }
        await p.open(page+'?video=0',{width:393,height:735});await p.until(READY);
        await p.run(over(5000));assert.equal((await p.run(scores)).run,5000);
        console.log('PASS 換路或練習的網址不記成績，只換畫面播法的照記');

        await p.open(site.base+'/prototypes/night-market.html',{width:393,height:735});
        await p.until("location.pathname==='/games/night-market.html'&&!!window.NightMarketDebug?.shell");
        console.log('PASS 舊的 2D 網址轉到新的');
        await p.open(site.base+'/index.html',{width:393,height:735});
        await p.until("!!document.querySelector('[href*=\"games/night-market.html\"],[data-game=\"night-market\"],[data-id=\"night-market\"]')||document.body.innerText.includes('夜市逃亡')");
        const text=await p.run('document.body.innerText');
        assert(text.includes('夜市逃亡')&&!text.includes('夜市快跑'));
        console.log('PASS 首頁的卡片是夜市逃亡');
        assert.deepEqual(p.errors.filter(e=>!/firebase|gstatic|net::|Failed to fetch|googleapis/i.test(e)),[]);
    });
    site.server.close();
})().catch(e=>{console.error(e);process.exit(1);});
