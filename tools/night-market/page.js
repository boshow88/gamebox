// The playable HTML is the shared script list for the legacy harness and the VM.
// Fail on unknown folders so a new gameplay module cannot silently escape simulation.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const ROOT=path.resolve(__dirname,'../..');
const PAGE='games/night-market.html';

function roleOf(file){
    if(file==='js/shell-core.js')return 'core';
    if(file==='js/games/night-market/game.js')return 'game';
    if(['js/window-fade.js','js/arcade.js','js/announcement-bell.js','js/site-footer.js','js/games/night-market/art.js','js/site-analytics.js','js/firebase-config.js','js/net/net.js','js/cloud-sync.js'].includes(file))return 'stub';
    if(file==='js/games/night-market/hud.js' || file.startsWith('js/games/night-market/course/'))return 'gameplay';
    if(/^js\/games\/night-market\/(assets|street|render|ui)\//.test(file))return 'render';
    throw Error('Unclassified 3D script: '+file);
}
function pageScripts(){
    const html=fs.readFileSync(path.join(ROOT,PAGE),'utf8'),list=[],seen=new Set();
    for(const [,src] of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)){
        const [ref,tag='']=src.split('?v=');
        const file=path.posix.join(path.posix.dirname(PAGE),ref);
        if(seen.has(file))throw Error('Duplicate 3D script: '+file);
        seen.add(file);
        list.push({file,name:path.posix.basename(file,'.js'),tag,role:roleOf(file)});
    }
    for(const need of ['core','gameplay','game'])if(!list.some(s=>s.role===need))throw Error(PAGE+' no longer loads '+need);
    if(list.at(-1).role!=='game')throw Error('The game must load after the course');
    return list;
}
function courseSource(){
    return pageScripts().filter(s=>s.role==='gameplay').map(s=>fs.readFileSync(path.join(ROOT,s.file),'utf8')).join('\n');
}
// The tools reach a few private parts of game.js by replacing one line of its text. A line that is no
// longer there stops the tool, so a check can never quietly run without its hook.
function patch(source,changes){
    for(const [from,to] of changes){
        if(source.split(from).length!==2)throw Error('game.js changed: expected exactly one '+JSON.stringify(from));
        source=source.replace(from,to);
    }
    return source;
}
module.exports={ROOT,PAGE,pageScripts,courseSource,patch};
