'use strict';
// One mesh per 2.60 m segment. Only a continuing rope spans the 20 cm joint.
const I59Queue=(()=>{
    const palettes=[
        ['bc7145','287878','e58547'],['ffdeb0','965579','513b53'],
        ['985943','425d86','d25942'],['d2a17a','916443','355467'],
        ['85605a','466b6c','b4874d'],['d98f51','b45148','405371']
    ];
    const rows={
        head:[0,1,2],single:[0,1,2],middleA:[3,4,1],middleB:[5,2,3],tail:[4,0,5]
    };
    // neat (look=festive): one straight file, evenly spaced across the 2.80 m joints too, same height and stance.
    function build(g,role,far=false,bothEnds=false,neat=false){
        const post=role==='tail'?2.4:.488;
        const signed=role==='head'||role==='single'||(bothEnds && role==='tail'),open=role==='tail'||role==='single';
        function guest(id,index){
            const [fur,coat,bag]=palettes[id],s=neat?0:index===1?-1:1;
            const x=s*(id===3?.098:.109),z=(neat?[.4,1.333,2.267]:[.47,1.29,2.134])[index];
            const height=neat?1.06:[1.04,.99,1.134,1.11,1.045,1][id];
            const side=!neat && (id===3||id===5);
            const dark='362d48',milk='ffe7c6';
            const ball=(a,b,c,w,h,d,color)=>g.ball(x+a,b*height,z+c,w,h*height,d,color,far&&w<.08?5:8);
            const rod=(a,b,r,color)=>g.stick([x+a[0],a[1]*height,z+a[2]],
                [x+b[0],b[1]*height,z+b[2]],r,color,far?4:6);
            g.contact(x,.006,z,.358,.323,'322952');
            for(const k of [-1,1]){
                const u=k*.114,v=side?k*.067:0;
                rod([u,.064,v],[u,.473,0],.084,dark);
                ball(u,.082,v+.014,.097,.082,.155,milk);
                ball(k*.229,.649,side?k*.11:0,.083,.189,.092,coat);
                if(id===1){
                    ball(k*.151,1.493,.058,.082,.276,.086,fur);
                }else if(id===0||id===5){
                    g.lathe(x+k*.212,1.275*height,z,.112,.225*height,.103,[[0,1],[.43,.79],[1,0]],fur,8);
                }else if(id===3){
                    ball(k*.285,1.129,.045,.096,.233,.144,'64393d');
                }else ball(k*.225,1.337,0,.098,.128,.086,fur);
            }
            g.lathe(x,0,z,.255,height,.218,[[.333,.95],[.414,1],[.819,.856],[.936,.59],[.94,0]],coat,10);
            ball(0,.888,0,.265,.093,.245,id===4?milk:coat);
            // The same head near and far: a coarse one is smaller, and the swap makes it jump in size.
            g.ball(x,1.149*height,z+.017,.345,.314*height,.303,fur,12);
            if(!far&&id===0)for(let j=-1;j<=1;j++)ball(.092*j,1.336,-.192,.029,.068,.035,'805147');
            if(side){
                if(!far)rod([-.19,.74,.036],[-.29,.582,.149],.075,coat);
                ball(-.247,1.075,.175,.117,.09,.102,milk);
                rod([-.165,.84,-.169],[.181,.497,-.185],.023,bag);
                ball(.134,.486,-.183,.168,.117,.093,bag);
            }else{
                if(!far)for(const k of [-1,1])rod([k*.139,.82,-.148],[k*.15,.598,-.209],.026,bag);
                ball(0,.632,-.21,.187,.2,.114,bag);
                if(!far){
                    ball(0,.557,-.298,.145,.079,.048,id===4?'924d3c':'e1a05a');
                    ball(0,.672,-.318,.031,.032,.015,milk);
                }
            }
        }
        rows[role].forEach(guest);
        for(const s of [-1,1]){
            const x=.449*s;
            for(const z of [.082,2.516]){
                g.drum(x,0,z,.075,.054,'4a364f',far?5:8);
                g.drum(x,.052,z,.029,.672,'bda8a0',far?4:6);
                g.ball(x,.731,z,.05,.057,.05,'ffbb57',far?5:7);
            }
            const line=(y,z,h,t)=>g.stick([x,y,z],[x,h,t],.034,'cc4136',far?4:6);
            line(.692,.082,.573,1.3);line(.573,1.3,.692,2.516);
            if(!open)line(.692,2.516,.692,2.882);
            if(signed)g.drum(s*.362,0,post,.024,1.78,'e8ad65',6);
        }
        if(signed){
            g.box(-.495,1.71,post-.04,.99,.503,.096,'852c39');
            g.panel(-.48,1.72,post-.044,.96,.482,'line');
        }
    }
    function part(i,n){
        return n===1?'single':i===0?'head':i===n-1?'tail':i%2?'middleA':'middleB';
    }
    return {build,part,roles:Object.keys(rows)};
})();
