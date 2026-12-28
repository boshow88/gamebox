// I1 only. Distances for gameplay are measured from the runner, not the lens.
// Build this table on a control change, never per obstacle.
const I1Camera=(()=>{
    const lenses={base:900,b:990,tele:1350,far:1600};
    const bends={flat:0,gentle:0,left:-1,right:1};
    const defaults={cam:'b',bend:'left',read:'on'};
    function settings(params){
        const pick=(key,options)=>Object.hasOwn(options,params.get(key))?params.get(key):defaults[key];
        return {cam:pick('cam',lenses),bend:pick('bend',bends),read:params.get('read')==='off'?'off':'on'};
    }
    function build(options,camera,catZ){
        const focal=lenses[options.cam],back=catZ*focal/camera.focal;
        // Vertical drop k*t² begins 20 m ahead. The crest is the minimum
        // of (eye + k*t²) / depth, at 42 m on level ground. Keep k constant
        // in jumps so the horizon moves naturally as the camera rises.
        const start=back+20, peak=back+42;
        const drop=options.bend==='flat'?0:camera.eye/(peak*peak-start*start);
        const side=bends[options.bend]*.6/(22*22);
        return {focal,back,start,drop,side,read:options.read==='on'};
    }
    // The original I5.3 crop uses the silhouette of
    // the final cart or queue in that lane (ridge/eave, paddle/ears/last head).
    const profiles={cart:[[.76,2.31],[1.6,2.07]],queue:[[.5,2.22],[1.33,1.94],[2.17,1.8]]};
    function projection(c,camera,player,lift){
        let eye,crest,horizon;
        function update(x,raise,dh=0){
            player=x;
            eye=camera.eye+raise;
            horizon=camera.horizon+dh;
            crest=c.drop?Math.sqrt(eye/c.drop+c.start*c.start):Infinity;
        }
        update(player,lift);
        // Preview callers can still request a fresh pair. The game reuses one.
        function project(x,y,z,out=[]){
            const t=Math.max(0,z-c.start), s=c.focal/z;
            out[0]=512+(x-player*camera.follow+c.side*t*t)*s;
            out[1]=horizon+(eye-y+c.drop*t*t)*s;
            return out;
        }
        function hidden(z){return z>crest?c.drop*(z-crest)**2:0;}
        function exitVisible(tail,dist,z,y,width){
            if(tail.hit || dist>=tail.z+tail.len)return 1;
            const t=Math.max(0,z-c.start);
            const base=eye-y+c.drop*t*t;
            let fraction=1;
            for(const [offset,h] of profiles[tail.kind]){
                const depth=tail.z+offset-dist+c.back;
                const bend=Math.max(0,depth-c.start);
                // Project the top edge back to the snack plane, then clip the
                // obscured part of the sprite without reading GPU pixels.
                const space=(eye-h+c.drop*bend*bend)*z/depth-base;
                fraction=Math.min(fraction,.5+space/width);
                if(fraction<=0)return 0;
            }
            return fraction;
        }
        return {project,hidden,exitVisible,update};
    }
    return {settings,build,projection};
})();
if(typeof module!=='undefined')module.exports=I1Camera;
