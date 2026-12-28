'use strict';
// What circles the cat: three temple charms while it is shielded, milk tea and tapioca pearls in
// a dash. Drawn in two halves, behind and in front of the cat, so both go round it. Nothing here
// has an outline to stay inside: a kicking foot or a somersault would poke through one.
// Lengths are cat-sprite pixels from the feet, up negative; k turns them into screen pixels.
const NightAura={
    // Painted once into the sprite sheet (billboards.js).
    tiles(tile){
        const TAU=2*Math.PI;
        const soft=(c,x,y,r,stops)=>{
            const g=c.createRadialGradient(x,y,0,x,y,r);
            for(const [at,color] of stops)g.addColorStop(at,color);
            c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
        };
        // A red cloth pouch, gold at the hem and drawn shut with a gold cord.
        const charm=tile(120,156,c=>{
            soft(c,60,84,58,[[0,'#9dffe4b0'],[.6,'#63f0d04c'],[1,'#3fe0c000']]);
            c.lineJoin=c.lineCap='round';
            c.strokeStyle='#ffd36b';c.lineWidth=6;
            c.beginPath();c.moveTo(60,42);c.bezierCurveTo(36,22,44,6,60,8);c.bezierCurveTo(76,6,84,22,60,42);c.stroke();
            const body=()=>{c.beginPath();c.moveTo(42,40);c.lineTo(78,40);c.lineTo(94,60);c.lineTo(94,132);
                c.quadraticCurveTo(94,138,88,138);c.lineTo(32,138);c.quadraticCurveTo(26,138,26,132);c.lineTo(26,60);c.closePath();};
            const g=c.createLinearGradient(26,0,94,0);
            g.addColorStop(0,'#f0503c');g.addColorStop(.55,'#dc3230');g.addColorStop(1,'#a81f2c');
            body();c.strokeStyle='#4a1420';c.lineWidth=9;c.stroke();c.fillStyle=g;c.fill();
            c.save();body();c.clip();
            c.fillStyle='#ffd36b';c.fillRect(20,122,80,7);c.fillRect(20,56,80,6);
            c.restore();
            c.fillStyle='#fff0c4';c.beginPath();c.roundRect(43,68,34,48,5);c.fill();
            c.fillStyle='#b3242c';c.font='800 30px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
            c.textAlign='center';c.textBaseline='middle';c.fillText('安',60,93);
        });
        const jade=tile(64,64,c=>soft(c,32,32,30,[[0,'#f0fff4'],[.35,'#a4ffe0d8'],[.7,'#4fe6c470'],[1,'#2fd0b000']]));
        const calm=tile(192,192,c=>soft(c,96,96,94,[[0,'#8dffe070'],[.5,'#5cf0d034'],[1,'#3fe0c000']]));
        const glow=tile(192,192,c=>soft(c,96,96,94,[[0,'#ffd993c8'],[.4,'#ffb85c70'],[1,'#ff9a3c00']]));
        const tea=tile(64,64,c=>soft(c,32,32,30,[[0,'#fff4e0'],[.4,'#f7d3a4f4'],[.72,'#e0a066b0'],[1,'#d9935a00']]));
        const pearl=tile(72,72,c=>{
            soft(c,36,36,34,[[0,'#ffcf8a'],[.78,'#ffcf8acc'],[1,'#ffb35c00']]);
            const g=c.createRadialGradient(28,27,2,36,36,25);
            g.addColorStop(0,'#9a5a38');g.addColorStop(.45,'#4c2418');g.addColorStop(1,'#26100d');
            c.fillStyle=g;c.beginPath();c.arc(36,36,25,0,TAU);c.fill();
            c.fillStyle='#fff3e0e0';c.beginPath();c.ellipse(27,25,7,4.5,-.7,0,TAU);c.fill();
        });
        const spark=tile(64,64,c=>{
            soft(c,32,32,24,[[0,'#fff6c8b0'],[1,'#ffe07a00']]);
            c.translate(32,32);c.fillStyle='#fffbe0';c.beginPath();
            for(let i=0;i<8;i++){const r=i%2?5:28,a=i*TAU/8;c.lineTo(Math.cos(a)*r,Math.sin(a)*r);}
            c.closePath();c.fill();
        });
        return {charm,jade,calm,glow,tea,pearl,spark};
    },
    create(batch){
        const {charm,jade,calm,glow,tea,pearl,spark}=batch.tiles.aura;
        const clamp=x=>Math.max(0,Math.min(1,x));
        let height=1,apart=0,time=0,had=false,since=-9,burst=-9,at;
        const seed=(i,n)=>{const x=Math.sin(i*127.1+n*311.7)*43758.5453;return x-Math.floor(x);};
        function put(tile,x,y,w,h,alpha,z=at.depth){
            if(alpha>.01)batch.quad(tile,z,at.u,at.v,(x-w/2)*at.k,(y-h/2)*at.k,w*at.k,h*at.k,at.angle,alpha);
        }
        // Two comets on crossed orbits: a pearl leading a ribbon of milk tea.
        function swirl(G,front,power){
            const mid=-104*height;
            for(let side=-1;side<=1;side+=2){
                const lead=G.t*8.5*side+(side>0?0:2.2);
                for(let i=29;i>=0;i--){
                    const a=lead-side*i*.092,near=Math.sin(a);
                    if(near>0!==front)continue;
                    const x=Math.cos(a)*104,y=mid+near*30*height+side*x*.34*height;
                    const size=(i?46*(1-i/34):40)*(1+.22*near);
                    put(i?tea:pearl,x,y,size,size,power*(i?.9*(1-i/30):1));
                }
            }
        }
        // Three charms on one level orbit, each drawing a short jade trail. gone (0..1): the shield
        // has just taken a hit, and they are flung away.
        function shield(G,front,gone=0){
            const grow=clamp((G.t-since)/.3),out=grow*(2-grow),fade=1-gone;
            const wide=(116+(1-height)*50+26*apart)*out*(1+1.1*gone),mid=-20-72*height+30*apart-60*gone*(2-gone);
            if(!front&&!(G.dash>0)&&!G.dashExit)put(calm,0,-104*height,290,70+230*height,out*fade*(.9+.1*Math.sin(G.t*4)));
            for(let n=0;n<3;n++){
                const lead=G.t*2.7+n*2.094;
                for(let i=gone?0:11;i>=0;i--){
                    const a=lead-i*.075,near=Math.sin(a);
                    if(near>0!==front)continue;
                    const x=Math.cos(a)*wide,y=mid+near*26,size=1+.2*near;
                    if(i)put(jade,x,y+6,26*(1-i/14)*size,26*(1-i/14)*size,out*.8*(1-i/12));
                    else{
                        const bob=5*Math.sin(G.t*3.4+n*2);
                        put(charm,x,y+bob,54*size*out,70*size*out,out*fade);
                    }
                }
            }
        }
        // Share of the protection after a dash that is left, 1 to 0.
        const saved=G=>G.dashExit&&!(G.dash>0)?clamp(G.graceT/NightMarketDebug.CONFIG.dashGraceSec):0;
        function layer(G,front){
            const left=saved(G);
            if(G.dash>0||left){
                // Once the speed is gone the drink blinks, quicker and quicker, while it still
                // protects: when it has vanished, so has the protection.
                const p=1-left,power=left?.1+.9*(.5+.5*Math.cos(2*Math.PI*(2.5*p+2*p*p))):clamp((G.dashDuration-G.dash)/.18);
                if(!front&&!left){
                    const beat=1+.05*Math.sin(G.t*16);
                    put(glow,0,-100*height,300*beat,(70+250*height)*beat,.85*power);
                }
                swirl(G,front,power);
                // Spilt pearls fall behind, towards the camera.
                if(front&&!left)for(let i=0;i<7;i++){
                    const p=(G.t*1.7+i/7)%1,turn=Math.floor(G.t*1.7+i/7);
                    const s=(12+12*seed(i,turn))*(1+p),x=(seed(turn,i)*2-1)*(46+70*p);
                    put(i%3?pearl:tea,x,-26+120*p-70*p*(1-p),s,s,power*(1-p)*.95);
                }
            }
            if(G.shield)shield(G,front);
            const p=(G.t-burst)/.38;
            if(p>=0&&p<1)shield(G,front,Math.max(.001,p));
            if(front&&p>=0&&p<1){
                put(calm,0,-124,330*(.7+.6*p),380*(.7+.6*p),1-p);
                for(let i=0;i<9;i++){
                    const a=i*.698+.3,r=100+95*p*(2-p);
                    put(spark,Math.cos(a)*r,-124+Math.sin(a)*r*1.15,30*(1-p),30*(1-p),1-p*p);
                }
            }
        }
        return {
            // The back half is drawn before the cat, so it may stand nearer than the cat: behind is a
            // depth the road does not cut, and what passes in front of the cat hides it as well.
            back(G,u,v,depth,behind,k,angle){
                at={u,v,depth:behind,k,angle};
                if(G.t<time){height=1;apart=0;had=false;since=burst=-9;}   // a new run
                // In a dash the charms circle wider and lower, clear of the milk tea.
                apart+=((G.dash>0||G.dashExit)-apart)*Math.min(1,(G.t-time)*10);
                height+=((G.slideT>=0?.6:1)-height)*Math.min(1,(G.t-time)*16);
                time=G.t;
                if(G.shield!==had){
                    if(G.shield)since=G.t;else if(G.graceT>0&&!(G.dash>0))burst=G.t;
                    had=G.shield;
                }
                layer(G,false);
                at.depth=depth;
            },
            // The front half is tested against the scene and the cat, so stand it nearer than both.
            front(G){
                if(!at)return;
                at.depth-=.7;
                layer(G,true);
                at=null;
            }
        };
    }
};
