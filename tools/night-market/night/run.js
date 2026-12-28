'use strict';
const {load}=require('../pace/load');
const NightAddress=require('../../../js/games/night-market/course/address.js');
const opened=address=>NightAddress.open(address).search.slice(1);
const query=(lab,v=15,extra='',route=48)=>require('../traffic/exit-lab').query(route,{extra:'&traffic=mix&warn=beam&alleyPlan=repeat&center=all&cadence=grace&layout=cache&art=review&lively=1'+(lab?'&lab='+lab+'&v='+v:'')+extra});
// The simulation loader runs the course scripts, not the page's head, so an address is opened here the
// way the page opens it. entryQuery is what a player gets. homeQuery is the long course without what
// became the default on 2026-12-27: the checks add their own switches to it, and the page leaves such
// a full address alone. screen-browser checks that the page itself arrives at entryQuery.
const start=peak=>peak?'&start=peak':'';
const homeQuery=(route='random',peak=false)=>opened('?'+NightAddress.MAP+'&lab=live&home=1&route='+route+start(peak));
const entryQuery=(route='random',peak=false,extra='')=>opened('?lab=live&home=1&route='+route+start(peak)+extra);
const previewQuery=(preview,route,peak)=>entryQuery(route,peak,'&preview='+preview);
function run(sim,keys,end=630,watch,init){
    const {G,act,resetRun,update}=sim;
    resetRun();
    init?.(G);
    const food=[...G.snacks],obs=[...G.obstacles];
    let fail=0,land=0,last=0,slide=0,roof=0;
    for(let f=0;f<end&&!G.caught;f++){
        if(keys[f])act(keys[f]);
        update(1/60);
        if(!fail&&(G.stumbles||G.caught))fail=f+1;
        if(G.px===0&&G.y===2.22&&G.vy===0){
            land||=f+1;last=f+1;if(G.slideT>=0)slide++;
        }
        if(G.y===2.22&&G.px===-obs[0]?.lane)roof||=f+1;
        watch?.(G,f+1,obs,food);
        if(G.t>=G.nightFinish)break;
    }
    return {fail,land,last,slide,roof,n:G.snacksEaten,got:food.filter(s=>s.got).map(s=>s.tag).filter(Boolean),x:G.px,y:G.y};
}
const ride={300:'up',307:'right',317:'down',331:'up',338:'right'};
const drop={318:'left',326:'down',349:'left'};
const relay={...ride,558:'left',566:'down',589:'left'};
module.exports={load,query,homeQuery,entryQuery,previewQuery,run,ride,drop,relay};
