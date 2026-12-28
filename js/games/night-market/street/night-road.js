// R1. A single stationary row, measured from the near end of each obstacle.
// Keep the art independent of the gameplay boxes. road-check compares these
// dimensions and the test poses to the playable game's CONFIG and KINDS.
const NightRoad=(()=>{
    const kinds={
        scooter:{w:.8,len:1.5,h:.85,trim:.30},
        sign:{w:1.25,len:.3,bottom:1.05},
        queue:{w:1.05,len:2.6},
        cart:{w:1.15,len:1.6}
    };
    const runner={standH:1.7,slideH:.8,bodyHalfW:.28,bodyHalfLen:.3,jumpPeak:1.5,jumpUpSec:.31,slideSec:.66};
    const catZ=3.47;
    function row(block,rotation,mirror) {
        const ids=['scooter','sign',block];
        const result=ids.slice(rotation).concat(ids.slice(0,rotation));
        return mirror?result.reverse():result;
    }
    function box(kind,x,gap){
        const {w,len,trim=0,bottom=0,h=Infinity}=kinds[kind];
        return {x0:x-w/2,x1:x+w/2,y0:bottom,y1:h,z0:gap+trim,z1:gap+len-trim};
    }
    // A scripted comparison, with the jump apex at the scooter midpoint and
    // the middle of the slide under the sign. Not a second gameplay engine.
    function pose(action,gap,speed) {
        const {jumpUpSec,jumpPeak,slideSec,standH,slideH}=runner;
        const apex=gap+kinds.scooter.len/2;
        const y=action==='jump'?Math.max(0,jumpPeak*(1-(apex/(speed*jumpUpSec))**2)):0;
        const slide=action==='slide' && Math.abs(gap+kinds.sign.len/2)<speed*slideSec/2;
        return {y,head:y+(slide?slideH:standH),slide,landing:apex+speed*jumpUpSec};
    }
    function touches(b,x,p){
        const {bodyHalfW:w,bodyHalfLen:l}=runner;
        return b.z0<=l && b.z1>=-l && x+w>b.x0 && x-w<b.x1 && p.y<b.y1 && p.head>b.y0;
    }
    return {kinds,runner,catZ,row,box,pose,touches};
})();
if(typeof module!=='undefined') module.exports=NightRoad;
