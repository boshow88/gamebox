'use strict';
const { IN_PAGE_UNTIL } = require('./page-actions.js');
const base = require('./feedback-browser-fixtures.js');
const extension = `
// player-a has read everything; anyone else has read nothing. The answer can be held back.
window.ArcadeNet.profile.get=async uid=>{if(window.holdProfile)await window.holdProfile;return {announcementReads:uid==='player-a'?{one:1,two:1}:{},recordsMigratedAt:Date.now()};};
`;
const accountStub = base.accountStub.replace("window.dispatchEvent(new CustomEvent('arcade-net-ready'));", extension + "\nwindow.dispatchEvent(new CustomEvent('arcade-net-ready'));");
const runner = `<!doctype html><meta charset="utf-8"><pre id="result">RUNNING</pre><script>
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),errors=[];
addEventListener('message',event=>{if(event.data&&event.data.birthdayError)errors.push(event.data.birthdayError);});
${IN_PAGE_UNTIL}
function frame(uid,extra=''){const f=document.createElement('iframe');f.width='390';f.height='844';f.src='/index.html?testAccount='+uid+extra;document.body.append(f);return f;}
(async()=>{
 localStorage.setItem('gamebox:announcements:index',JSON.stringify({at:Date.now(),versions:{one:1,two:1}}));
 // The homepage's bell follows the account: dark until that account's marks are known, never the last one's.
 const a=frame('player-a'),lit=()=>a.contentDocument.getElementById('header-announcements').classList.contains('has-news');
 const copied=uid=>{const copy=JSON.parse(localStorage.getItem('gamebox:announcements:account'));return !!copy&&copy.uid===uid;};
 await until(()=>copied('player-a'),'marks of the first account');const w=a.contentWindow;
 if(lit())throw Error('Everything was read, yet the dot is lit');
 let answer;w.holdProfile=new Promise(resolve=>{answer=resolve;});w.setTestUser({uid:'player-b',name:'B',anon:false});await sleep(40);
 if(lit())throw Error('The dot was lit before the marks of this account were known');
 answer();await until(()=>copied('player-b')&&lit(),'the second account has news');
 if(a.contentDocument.getElementById('menu-btn').classList.contains('has-unread'))throw Error('Announcements lit the menu as well');
 w.setTestUser({uid:'player-a',name:'A',anon:false});await until(()=>copied('player-a')&&!lit(),'back to the first account');
 w.setTestUser(null);await until(lit,'signed out: a visitor has seen nothing');
 a.remove();document.getElementById('result').textContent='PASS: the bell on the homepage follows the account.';
})().catch(error=>{document.getElementById('result').textContent='FAIL: '+error.stack;});
</script>`;
module.exports = { accountStub, runner, fixedClock: base.fixedClock };
