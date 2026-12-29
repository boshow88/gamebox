/* Actual launcher/arcade/controller checks; never contacts production Firebase. */
// node tools/trash-toss/records-browser-check.js /usr/bin/google-chrome
'use strict';
const { IN_PAGE_UNTIL } = require('../helpers/page-actions.js');
const fixtures = require('../helpers/birthday-browser-fixtures.js');
fixtures.fixedClock = '';
fixtures.accountStub = "window.ArcadeNet={ok:false};dispatchEvent(new CustomEvent('arcade-net-ready'));";
fixtures.transformSource = (file, body) => file.endsWith(require('node:path').join('js', 'games', 'trash-toss', 'game.js'))
    ? body.toString().replace('    reset(); render();', '    window.__ttRecordsTest={shell}; reset(); render();') : body;
fixtures.runner = `<!doctype html><meta charset="utf-8"><pre id="result">RUNNING</pre><script>
(async()=>{
 const key='arcadeGames:scores:trash-toss',best={},expected={};let score=10;
 for(const scene of ['living','office','park','construction','arena','truck'])for(const difficulty of ['easy','normal','hard']){
  const modeKey='cpu-'+scene+'-'+difficulty;best[modeKey]=score;expected[modeKey]=score++;
 }
 // Older data is ignored by the list; on a store already past every migration, loading pages must not change it.
 best['cpu-living-easy-v5']=500;best['online-office-standard-v5']=999;best['local-living-standard-v5']=800;
 const saved=JSON.stringify({best,recent:[{mode:'online-office-standard-v5',score:999}]});
 localStorage.setItem(key,saved);
 localStorage.setItem('arcadeGames:migratedAt','9999999999999');localStorage.setItem('gamebox:lang',JSON.stringify('en'));
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
${IN_PAGE_UNTIL}
 const frame=document.createElement('iframe');frame.width='1100';frame.height='900';frame.src='/index.html';document.body.append(frame);
 await until(()=>frame.contentDocument?.querySelector('.game-card'),'launcher did not load');
 let doc=frame.contentDocument,rowsChecked=0;
 for(const lang of ['en','zh']){
  doc.querySelector('[data-lang="'+lang+'"]').click();doc.getElementById('drawer-records').click();
  const game=[...doc.querySelectorAll('.rec-game')].find(node=>node.querySelector('.rec-game-name').textContent===(lang==='zh'?'丟垃圾':'Trash Toss'));
  if(!game)throw Error('CPU records disappeared');
  const levels=[...game.closest('table').tHead.querySelectorAll('th')].map(cell=>cell.textContent),rows=[...game.rows].flatMap(row=>[...row.querySelectorAll('td')].map((cell,i)=>({name:row.querySelector('.rec-label').textContent+' '+levels[i],value:Number(cell.textContent)}))),values=rows.map(row=>row.value).sort((a,b)=>a-b);
  if(levels.join()!==(lang==='zh'?'簡單,普通,困難':'Easy,Normal,Hard'))throw Error('Difficulties out of order: '+levels);
  if(rows.length!==18||JSON.stringify(values)!==JSON.stringify(Object.values(expected).sort((a,b)=>a-b)))throw Error('Per-scene/per-difficulty CPU highs were lost or duplicated');
  if(new Set(rows.map(row=>row.name)).size!==18)throw Error('Duplicate record labels');
  if(game.querySelector('.rec-title,.rec-wide,.rec-lone')||game.textContent.includes('舊版規則')||game.textContent.includes('Earlier rules')||game.textContent.includes('v8'))throw Error('Retired groups or version labels remain');
  rowsChecked+=rows.length;doc.querySelector('.modal-card .drawer-close').click();
 }
 if(localStorage.getItem(key)!==saved)throw Error('Loading the launcher automatically modified existing record data');
 const old=frame.contentDocument;frame.src='/games/trash-toss.html';
 await until(()=>frame.contentDocument!==old&&frame.contentWindow.__ttRecordsTest,'game did not load');
 const w=frame.contentWindow;doc=frame.contentDocument;w.ArcadeCommon.audio.setMuted(true);
 if(localStorage.getItem(key)!==saved)throw Error('Loading the game automatically modified existing record data');
 let syncs=0;w.CloudSync.sync=()=>{syncs++;return Promise.resolve(false);};
 const shell=w.__ttRecordsTest.shell;
 for(const mode of ['local','online','practice','qa','cpu']){
  doc.getElementById('tt-mode').value=mode;doc.getElementById('tt-scene').value='office';doc.getElementById('tt-difficulty').value='normal';
  shell.goIdle();shell.start();
  if(doc.getElementById('tt-best-stat').hidden!==(mode!=='cpu'))throw Error(mode+' has the wrong best-score visibility');
  const before=localStorage.getItem(key),previousSyncs=syncs;
  shell.gameOver({score:mode==='cpu'?777:99999,win:true});
  if(shell.state!=='over')throw Error(mode+' failed to finish');
  const after=localStorage.getItem(key);
  if(mode!=='cpu'&&(after!==before||syncs!==previousSyncs))throw Error(mode+' still saves or syncs a record');
  if(mode==='cpu'&&(JSON.parse(after).best['cpu-office-normal']!==777||syncs!==previousSyncs+1))throw Error('CPU high was not recorded and synced');
 }
 shell.goIdle();shell.start();shell.gameOver({score:700,win:false});
 if(JSON.parse(localStorage.getItem(key)).best['cpu-office-normal']!==777||syncs!==1)throw Error('A lower CPU score replaced the best');
 const other=w.ArcadeCommon.shell.create({gameId:'record-default-check'});other.start();other.gameOver({score:33});
 if(JSON.parse(localStorage.getItem('arcadeGames:scores:record-default-check')).best.default!==33)throw Error('Other games lost their default record behavior');
 // A store from before the unified-flight migration: its Trash Toss highs (old physics) are cleared on the next load,
 // once, and other games keep theirs.
 localStorage.setItem(key,JSON.stringify({best:{'cpu-office-normal':321,'cpu-arena-hard':654},recent:[]}));
 localStorage.setItem('arcadeGames:scores:sudoku',JSON.stringify({best:{easy:42},recent:[]}));
 localStorage.setItem('arcadeGames:migratedAt','1793577600000');
 const before2=frame.contentDocument;frame.src='/index.html';
 await until(()=>frame.contentDocument!==before2&&frame.contentDocument?.querySelector('.game-card'),'launcher did not reload');
 await until(()=>Number(localStorage.getItem('arcadeGames:migratedAt'))>=1797206400000,'unified-flight migration did not run');
 if(Object.keys(JSON.parse(localStorage.getItem(key)).best).length)throw Error('Old-physics Trash Toss highs survived the migration');
 if(JSON.parse(localStorage.getItem('arcadeGames:scores:sudoku')).best.easy!==42)throw Error('The Trash Toss migration touched another game');
 document.getElementById('result').textContent='PASS: '+rowsChecked+' localized CPU high-score rows, no record change once migrated, old-physics highs cleared once by the unified-flight migration (other games kept), five-mode save policy, best HUD visibility, cloud sync gating and default score recording for other games.';
})().catch(error=>document.getElementById('result').textContent='FAIL: '+error.stack);
</script>`;
require('../birthday-browser-check.js');
