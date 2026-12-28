'use strict';
// Rear of a fixed food stall. Road metres from the nearest end.
const I59Stalls=(()=>{
    const iron='473444',wood='844334',cloth='f5d8aa',red='bf4038';
    function build(g,soup=false,inside=false){
        const color=soup?'377774':red,deep=soup?'244955':'833140';
        const {box,face,stick}=g;
        g.contact(0,.006,.8,.57,.80,'302852');
        for(const s of [-1,1]){
            for(const z of [.21,1.39]){
                stick([s*.386,.139,z],[s*.502,.139,z],.139,iron,12);
                const rim=a=>[s*.503,.139+.139*Math.cos(a),z+.139*Math.sin(a)];
                for(let i=0;i<12;i++)g.face([s*.503,.139,z],rim(i*Math.PI/6),rim((i+1)*Math.PI/6),null,'392c42',null,0);
                g.ball(s*.503,.139,z,.016,.056,.056,'bd9d82',6);
                box(s*.419-.034,.106,z-.052,.068,.205,.104,'a99d99',null,.1);
            }
            box(s*.488-.031,.247,.068,.062,1.795,1.465,wood,null,.16);
            box(s*.49-.024,1,.044,.048,1.053,.058,'efa953',null,.12);
            const strap=(x,y,z,h,d,c)=>face([s*x,y,z],[s*x,y+h,z],[s*x,y+h,z+d],[s*x,y,z+d],c,null,.06);
            for(const y of [.361,.859,1.225,1.701])strap(.521,y,.11,.049,1.355,'b97047');
            for(const z of [.155,1.338]){
                strap(.524,1.12,z,.651,.075,'683840');
                strap(.524,.293,z,.675,.074,deep);
            }
        }
        box(-.513,.238,.056,1.026,.799,1.488,deep,null,.23);
        box(-.469,.291,.041,.938,.673,.036,color,null,.18);
        for(const y of [.255,.948])box(-.517,y,.031,1.034,.042,.06,'f6b15d',null,0);
        box(-.557,.998,.02,1.114,.088,1.56,'eab06e',null,.2);
        // Solid shutter under the fabric. No opening below the counter.
        box(-.482,1.081,.342,.964,.981,1.116,wood,null,.12);
        for(let i=0;i<5;i++)box(-.464,1.112+i*.18,.319,.928,.166,.034,i%2?'94513c':'9d593c',null,.1);
        if(soup){
            const vat=(x,r,h)=>{
                g.lathe(x,1.09,.173,r,h,r,[[0,.88],[.065,1,'525368'],[.15,.965,'cabbaa'],
                    [.74,.96,'998c83'],[.8,1,'533e4a'],[.89,.98,'f2cc9e'],[1,.41],[1,0]],'b8ae9d',10,'metal');
                box(x-.056,1.08+h,.139,.112,.052,.067,iron,null,0);
            };
            vat(-.186,.153,.413);if(!inside)vat(.202,.133,.294);
            if(!inside)for(let i=0;i<3;i++){
                const x=.165+i*.044;
                stick([x,1.36,.156],[x+.052*i,1.58-i*.039,.13],.011,'efb46d',5);
                g.ball(x+.019*i,1.464,.139,.035,.047,.035,i===2?'c4592f':'ffdda1',6);
            }
        }else{
            box(-.417,1.082,.024,.834,.156,.274,iron);
            box(-.354,1.111,.014,.708,.061,.024,'73403b',null,.1);
            for(let i=0;i<5;i+=inside?2:1){
                const x=-.307+i*.143;
                stick([x,1.235,.009],[x+.051,1.273,.304],.012,'fcd298',5);
                stick([x+.012,1.253,.077],[x+.04,1.275,.256],.049,i%2?'c56433':'dc863f',7);
            }
        }
        if(!inside){
            box(-.386,1.577,.308,.772,.319,.055,deep,null,.17);
            g.panel(-.367,1.59,.302,.734,.293,'snack');
        }
        // Rolled canvas, held by two loops on each long side.
        for(const s of [-1,1]){
            const x=s*.505;
            stick([x,1.847,.085],[x,1.847,1.516],.067,color,8);
            for(const z of [.208,1.345])stick([x,1.847,z],[x,1.847,z+.056],.07,cloth,8);
            face([s*.554,2.064,0],[s*.554,2.31,.76],[s*.554,2.064,1.6],null,deep);
        }
        const panels=inside?1:5;
        for(let i=0;i<panels;i++){
            const x=-.574+1.148*i/panels,t=x+1.148/panels;
            const paint=i%2?cloth:color;
            face([x,2.069,0],[t,2.069,0],[t,2.31,.76],[x,2.31,.76],paint,null,.19);
            face([x,2.31,.76],[t,2.31,.76],[t,2.069,1.6],[x,2.069,1.6],paint,null,.19);
            const val=(a,y)=>[a,y,.003];
            face(val(x,2.069),val(t,2.069),val(t,1.955),val(x,1.955),paint,null,.08);
            if(!inside)face(val(x,1.955),val(t,1.955),val(t-.035,1.91),val(x+.035,1.91),paint,null,0);
        }
        if(inside)for(const z of [0,1.6]){
            const edge=z===0?.055:1.545;
            face([-.573,2.072,z],[.573,2.072,z],[.573,2.089,edge],[-.573,2.089,edge],deep,null,0);
        }
        if(inside)box(-.565,1.95,.001,1.13,.027,.025,cloth,null,0);
    }
    // A long market counter, open on both sides. A shallow folded roof tucks
    // under the next panel on short alleys (pitch 1.6–2 m). Only the ends close.
    const clothStyle=(typeof NightLook!=='undefined'?NightLook:require('../../../street/night-look.js')).awning;
    function row(g,role,style=clothStyle){
        const old=style==='legacy',warm=style==='red';
        const canvas=warm?'aa3b43':'197b77';
        const head=role==='head',end=role==='end',fruit=role==='fruit'||end;
        const L=end?1.6:2,wood='834938',edge='f6bf74',iron='483344';
        const {box,face,ball}=g;
        const tint=fruit?'be5940':'257673';
        // Back-to-back stock shelves. No wheels or vehicle bodies inside a row.
        box(-.49,.06,.02,.98,.84,L-.04,wood,null,.12);
        box(-.555,.88,.01,1.11,.105,L-.02,'d49054',null,.18);
        box(-.076,.94,.04,.152,1.04,L-.08,'63364a',null,.14);
        for(const side of [-1,1]){
            const x=side*.504;
            box(x-.029,.18,.075,.058,.58,L-.15,tint);
            box(x-.04,.73,.08,.08,.055,L-.16,edge);
            box(x-.034,.03,.018,.068,1.97,.07,iron);
            if(end)box(x-.034,.03,1.51,.068,1.97,.07,iron);
            // Shaded trays of citrus or a group of tea tins.
            for(let i=0;i<3;i++){
                const z=.28+i*.47;
                if(fruit){
                    box(side*.32-.19,.981,z-.2,.38,.105,.41,'8e5434');
                    for(const dx of [-.085,.085])ball(side*.32+dx,1.106,z,.096,.10,.106,i%2?'d68439':'b4bd57',5);
                }else{
                    box(side*.31-.13,.98,z-.134,.26,.33,.268,i%2?'ba7259':'4d807c',null,.12);
                    box(side*.31-.14,1.31,z-.144,.28,.051,.288,'f1c987');
                }
            }
            const x1=side*.568;
            if(!old){
                // 垂邊避開兩端接點。沿街同高，縫線對齊下一段。
                const edgePoint=(z,y)=>[x1,y,z];
                const count=end?4:5;
                for(let i=0;i<count;i++){
                    const a=i*.4,b=a+.4,m=a+.2,t=i%2?'ffc46c':canvas;
                    face(edgePoint(a,2.04),edgePoint(m,2.04),edgePoint(m,1.764),edgePoint(a,1.83),t,null,0);
                    face(edgePoint(m,2.04),edgePoint(b,2.04),edgePoint(b,1.83),edgePoint(m,1.764),t,null,0);
                    g.stick([x,1.953,a+.02],[side*.392,1.72,m],.012,edge,4);
                }
                // 暖色燈管與遮光罩。每段共用一個網格。
                box(side*.31-.117,1.699,.18,.234,.055,L-.36,iron);
                box(side*.37-.06,1.628,.22,.12,.074,L-.44,'fff2ae',null,0);
                for(const z of [.27,L-.27])g.stick([side*.34,1.702,z],[side*.34,2.067,z],.016,iron,4);
                for(let i=0;i<3;i++){
                    const z=.28+i*.47;
                    if(fruit){
                        const shade=['f4b046','e66145','a0c655'][i];
                        ball(side*.32,1.248,z,.111,.093,.114,shade,6);
                        g.stick([side*.32,1.326,z],[side*.395,1.365,z+.029],.027,'528449',4);
                        box(side*.494-.018,1.055,z-.109,.036,.081,.218,'ffecb7');
                    }else{
                        box(side*.45-.01,1.072,z-.075,.02,.147,.15,'ffecc6');
                        box(side*.45-.016,1.124,z-.042,.032,.051,.084,'9e3643');
                    }
                }
                if(!end){
                    const x=side*.302;
                    box(x-.157,.983,1.47,.314,.095,.437,'894937');
                    for(let i=0;i<2;i++){
                        const z=1.594+i*.172;
                        g.drum(x,1.078,z,.079,.236,i?'ffba69':'b96941',7);
                        g.drum(x,1.314,z,.085,.023,cloth,7);
                        g.stick([x,1.327,z],[x+.055,1.471,z],.011,red,4);
                    }
                }
            }else{
            face([x1,1.79,0],[x1,2.03,0],[x1,2.015,L],[x1,1.775,L],'266c70',null,.1);
            face([x1,1.80,0],[x1,1.835,0],[x1,1.82,L],[x1,1.785,L],edge,null,0);
            }
        }
        // Continuous bands run along the row. No slopes facing the runner.
        for(let i=0;i<5;i++){
            const x=-.57+.228*i,b=x+.228,c=i%2?'f0cd99':'2c827d';
            if(!old){
                const h=u=>2.04+.167*(1-Math.abs(u)/.57);
                face([x,h(x),0],[b,h(b),0],[b,h(b),L],[x,h(x),L],i%2?'ffdc99':canvas,null,.06);
                if(head||end){
                    const z=head?0:L;
                    face([x,1.79,z],[b,1.79,z],[b,h(b),z],[x,h(x),z],i%2?'ffdc99':canvas,null,.1);
                }
                continue;
            }
            face([x,2.04,0],[b,2.04,0],[b,2.025,L],[x,2.025,L],c,null,.08);
            if(head)face([x,1.79,0],[b,1.79,0],[b,2.04,0],[x,2.04,0],c,null,.12);
        }
        if(head || end){
            const z=head?.01:1.54;
            box(-.51,.16,z,1.02,1.72,.05,tint,null,.23);
            for(const y of [.23,.89,1.73])box(-.54,y,z-.006,1.08,.045,.062,edge);
            if(head)g.panel(-.37,1.18,.002,.74,.30,'snack');
        }
    }
    return {build,row};
})();
