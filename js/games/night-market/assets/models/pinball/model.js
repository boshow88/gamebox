'use strict';
// One 6 m frontage. The three sloped boards share one mesh and a single sign tile.
const I59Pinball=(()=>{
    function lettering({canvas,uv}){
        const c=canvas.getContext('2d'),size=canvas.width;
        // Free area below the coal tile in the I1 street atlas.
        const x=718,y=510,w=154,h=56;
        if(size!==1024||Object.values(uv).some(([l,t,r,b])=>
            l*size<x+w&&r*size>x&&t*size<y+h&&b*size>y))throw Error('換獎品牌圖格已占用');
        c.save();
        c.translate(x,y);
        c.fillStyle='#742d40';c.fillRect(0,0,w,h);
        c.strokeStyle='#f7b965';c.lineWidth=3;c.strokeRect(3,3,w-6,h-6);
        c.fillStyle='#fff0bc';c.textAlign='center';c.textBaseline='middle';
        c.font='900 41px "Noto Serif CJK TC","Songti TC",serif';
        c.fillText('換獎品',77,30);
        c.restore();
        uv.redeem=[x+1,y+1,x+w-1,y+h-1].map(n=>n/size);
    }
    function build(g,side,far){
        g.place(side,0);
        const {box,face,ball,stick,drum}=g;
        const trim='ecaf66',walnut='854639',jade='21636a',ink='412d49',rose='c43e48',cream='ffde89';
        // Back counter, canopy and the prize shelf.
        box(4.44,.083,.48,.22,3.18,5.05,jade,'wood');
        box(2.69,2.94,.49,1.87,.24,5.01,jade);
        box(2.675,2.92,.49,.061,.056,5.01,cream);
        for(const z of [.52,5.37])box(4.31,.083,z,.088,2.87,.083,walnut);
        for(let i=0;i<10;i++){
            const z=.50+i*.5;
            box(2.675,2.69,z,.112,.24,.5,i%2?'347979':jade);
            if(!far)ball(2.64,2.78,z+.25,.04,.053,.054,cream,6);
        }
        box(4.40,1.656,.55,.072,.78,4.81,'bd7557','wood');
        box(3.94,1.62,.52,.55,.105,4.96,trim);
        for(let i=0;i<7;i++){
            const z=.91+i*.68,color=[rose,'77a798','d7a864'][i%3];
            if(i===0||i===6){
                ball(4.166,1.953,z,.205,.23,.236,cream,far?6:10);
                if(!far){
                    ball(3.962,1.919,z,.064,.041,.082,'cc6939',6);
                    for(const s of [-1,1])ball(3.984,2.001,z+s*.093,.023,.033,.022,ink,6);
                    ball(4.151,2.179,z,.05,.082,.047,rose,6);
                }
                continue;
            }
            box(4,1.73,z-.212,.386,.37,.426,color);
            if(!far){
                box(3.99,1.73,z-.038,.41,.386,.076,cream);
                box(3.98,1.99,z-.217,.412,.052,.437,trim);
            }
        }
        for(const x of [2.75,3.81])stick([x,2.52,3.58],[x,2.99,3.58],.016,ink,4);
        box(2.35,2.063,3.53,1.57,.58,.105,walnut);
        g.panel(2.35,2.063,3.52,1.57,.58,'redeem');
        for(const [index,z] of [1.39,3,4.61].entries()){
            // X points up the slope, Z across each playfield.
            const cloth=[jade,rose,'385785'][index],h=x=>.735+.348*(x-3.03);
            const point=(x,v,r=0)=>[x,h(x)+r,z+v];
            function area(x,u,v,w,color,r){
                face(point(x,v,r),point(x,w,r),point(u,w,r),point(u,v,r),color,null,.32);
            }
            box(3.12,.083,z-.553,1.07,.612,1.106,walnut,'wood');
            box(3.015,.575,z-.649,1.275,.153,1.298,trim);
            for(const s of [-1,1]){
                const v=s*.647;
                face(point(3.03,v),point(4.3,v),[4.3,.69,z+v],[3.03,.69,z+v],walnut);
                stick(point(3.03,v,.016),point(4.3,v,.016),.049,trim,5);
            }
            area(3.03,4.3,-.626,.626,cloth,0);
            area(3.42,3.92,-.48,.48,'e7bb73',.005);
            box(4.25,.711,z-.66,.088,.768,1.32,walnut);
            for(let j=0;j<5;j++){
                const v=-.476+j*.238;
                box(4.232,1.23,z+v-.105,.034,.185,.21,j%2?rose:jade);
                if(!far)for(let k=0;k<1+Math.min(j,4-j);k++){
                    const y=1.318+(k-Math.min(j,4-j)/2)*.045;
                    box(4.223,y,z+v-.037,.012,.023,.074,cream,null,0);
                }
                if(!far)area(3.05,3.27,v-.11,v+.105,j%2?trim:rose,.008);
            }
            if(!far){
                stick(point(3.04,.48,.035),point(4.15,.48,.035),.024,trim);
                for(let i=0;i<3;i++)for(let j=0;j<4;j++){
                    const [x,y,u]=point(3.47+i*.19,(j-1.5)*.218+.05*(i%2));
                    drum(x,y-.009,u,.022,.061,ink,5);
                }
                for(let i=0;i<3;i++)ball(...point(3.29+i*.32,i===0?.55:-.332+i*.15,.041),
                    .042,.042,.042,'aec3c1',6);
                stick([2.821,.706,z+.55],[3.07,.738,z+.55],.023,ink);
                ball(2.82,.702,z+.55,.054,.055,.056,rose,7);
            }
            // Plastic stools on the pavement, set well back from the curb.
            const x=2.554;
            box(x-.186,.43,z-.19,.372,.076,.38,rose);
            if(far)box(x-.14,.083,z-.14,.28,.35,.28,'9e3646');
            else for(const s of [-1,1])for(const k of [-1,1]){
                stick([x+s*.161,.085,z+k*.163],[x+s*.123,.45,z+k*.123],.04,rose,5);
            }
        }
    }
    return {build,lettering};
})();
