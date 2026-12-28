// node tools/night-market/course/address-check.js
// What each kind of address opens (js/games/night-market/course/address.js), without a browser.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ROOT,PAGE,pageScripts}=require('../page.js');
const {MAP,open,player}=require('../../../js/games/night-market/course/address.js');
const {homeQuery,entryQuery,previewQuery}=require('../night/run.js');
const of=a=>Object.fromEntries(open(a).params), map=Object.fromEntries(new URLSearchParams(MAP));
const NEW={canopy:'stalls',leap:'high',color:'calm',look:'festive',bear:'light',quiet:'more',view:'high'},ROAD={fun:'patterns',forms:'whole',exit:'close'};

// nothing at all: the current map, and nothing that came later
assert.equal(open('').search,'?'+MAP);
assert.equal(open('').home,false);
// the home entry
assert.deepEqual(of('?lab=live&home=1'),{lab:'live',home:'1',route:'random',...NEW,...ROAD,...map,seed:'19'});
assert.equal(open('?lab=live&home=1').home,true);
assert.deepEqual(Object.fromEntries(new URLSearchParams(entryQuery(343))),of('?lab=live&home=1&route=343'));
// every default can be turned off by itself, and only that one changes
for(const k in {...NEW,...ROAD}){
    const {[k]:v,...rest}=of('?lab=live&home=1&'+k+'=old'),{[k]:w,...all}=of('?lab=live&home=1');
    assert.equal(v,'old');assert.notEqual(w,'old');assert.deepEqual(rest,all);
}
// a practice section keeps its own road, a full address keeps its own everything
const practice=Object.fromEntries(new URLSearchParams(previewQuery('waves',343)));
for(const k in ROAD)assert(!(k in practice),k);
for(const k in NEW)assert.equal(practice[k],NEW[k]);
const full=Object.fromEntries(new URLSearchParams(homeQuery(343)));
for(const k in {...NEW,...ROAD})assert(!(k in full),k);
assert.equal(open('?'+homeQuery(343)).search,'?'+homeQuery(343));
// other labs and single comparisons get the map under them; what is written out wins
assert.deepEqual(of('?lab=waves&route=7&top=0'),{lab:'waves',...map,route:'7',top:'0',seed:'19'});
assert.deepEqual(of('?vendors=legacy'),{vendors:'legacy',...map});
// historical addresses are left exactly as they are spelled, empty values included
for(const a of ['?pace=slow&route=9','?course=chunks&riders=bear&art=','?vendors=legacy&course=chunks','?route=1%2C2'])assert.equal(open(a).search,a);
// old trial bookmarks go to the menu
for(const lab of ['offset','sync','bend','fill'])assert.equal(open('?lab='+lab).menu,true);
assert.equal(open('?lab=waves').menu,false);
// opening twice changes nothing, so a reload or a shared link lands in the same place
for(const a of ['','?lab=live&home=1','?lab=waves','?vendors=legacy','?pace=slow'])assert.equal(open(open(a).search).search,open(a).search);
// the page asks this module, first
assert.equal(pageScripts()[0].name,'address');
assert(fs.readFileSync(path.join(ROOT,PAGE),'utf8').includes('NightAddress.player(location.search)'));
// the published page: its plain address is the home entry, and only that road counts for a score
const spelled=a=>Object.fromEntries(new URLSearchParams(player(a).search));
assert.deepEqual(spelled(''),of('?lab=live&home=1'));
assert.deepEqual(spelled('?video=0'),{...of('?lab=live&home=1'),video:'0'});
for(const [a,records] of [['',true],['?video=0&log=1',true],['?view=old',false],['?route=343',false],['?lab=live&home=1',false],['?lab=E3',false]])
    assert.equal(player(a).records,records,a);
assert.equal(player('?lab=E3').home,false);
console.log('網址規則：空白、首頁、練習、比較、歷史網址與選單都開到該開的設定');
