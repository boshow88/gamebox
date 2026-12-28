// node tools/night-market/street/look-check.js
// What the appearance switches come to (js/games/night-market/street/night-look.js), and that no
// other script of the page reads one of them from the address by itself.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ROOT,pageScripts}=require('../page.js'),{of}=require('../../../js/games/night-market/street/night-look.js');
const {entryQuery,homeQuery}=require('../night/run.js');
const look=(...a)=>of('?'+a.join('&'));
// what a player sees
const now=look(entryQuery(343));
assert.deepEqual({...now,beam:now.beam.length},{calm:true,festive:true,lean:0,quiet:true,stallRoofs:true,fresh:true,courier:'mixed',
    vendors:null,shopLight:null,bearRim:'ffe0b8',corn:'jade',awning:null,truck:null,beam:6,fit:'up',vanish:.33,sky:'blue'});
// before those defaults, and on a page without an address
const was=look(homeQuery(343)),none=of('');
for(const l of [was,none])for(const k of ['calm','festive','quiet','stallRoofs','bearRim','lean','vanish'])assert(!l[k],k);
assert.equal(was.beam.length,6);assert.equal(none.beam,null);
// the ones that depend on another
assert.equal(look('look=festive').festive,false);
assert.equal(look('look=festive','color=old').festive,false);
assert.equal(look('park=slant').lean,null);
assert.equal(look('look=festive','color=calm','park=slant').lean,.42);
assert.equal(look('street=old').courier,null);
assert.equal(look('street=old','courier=otter').courier,'always');
assert.equal(look('courier=none').courier,null);
// where the sky goes
for(const [q,fit,sky] of [['','up','blue'],['sky=dusk','up','dusk'],['sky=legacy','up',null],['fit=mid','mid',null],['fit=off',null,null]])
    assert.deepEqual([look(q).fit,look(q).sky],[fit,sky],q);
// one place only
const names=['color','look','park','quiet','canopy','street','courier','vendors','bearLight','bear','corn','awning','relay','warn','view','sky'];
const alone=pageScripts().filter(s=>s.role==='render'&&s.name!=='night-look').map(s=>s.file).concat('js/games/night-market/render/art-review.js',
    ...['relay','stalls'].map(m=>'js/games/night-market/assets/models/'+m+'/model.js'));
for(const f of alone)for(const [,k] of fs.readFileSync(path.join(ROOT,f),'utf8').matchAll(/\.(?:get|has)\('(\w+)'\)/g))
    assert(!names.includes(k),f+' 自己讀了外觀開關 '+k);
console.log('外觀開關：現行、舊版、互相依賴的都對，沒有別的檔案自己去讀網址');
