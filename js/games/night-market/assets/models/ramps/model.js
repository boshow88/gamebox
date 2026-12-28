'use strict';
// Only the entry meshes. MarketRoofs still owns the heights, turns and decks.
const I59Ramps=(()=>{
    const steel='374661',edge='ffbe43',light='ffdf8d',blue='3073a8';
    // calm (color=calm): planks in blue grey, because the cat is the orange of the wood.
    const wood=['c17a45','b56c3e','7a4635','f1b571'],cool=['5f92a1','578796','33505e','c9e2e4'];
    function truck(g,calm=false){
        const H=MarketRoofs.height,L=5.7;
        const {box,face,stick}=g,[odd,even,groove,cleat]=calm?cool:wood;
        function plank(x,w,z,to,dy,c){
            const p=(x,z)=>[x,MarketRoofs.surface('truck',z)+dy,z];
            face(p(x,z),p(x+w,z),p(x+w,to),p(x,to),c,null,0);
        }
        for(let j=0;j<4;j++)plank(-.50+.25*j,.25,0,L,0,j%2?odd:even);
        for(let i=0;i<11;i++){
            const z=.23+i*.502;
            plank(-.43,.86,z,z+.092,.006,groove);
            plank(-.43,.86,z+.047,z+.097,.009,cleat);
        }
        for(const s of [-1,1]){
            const x=.51*s;
            face([x,0,0],[x,H,L],[x,H-.16,L],[x,0,.41],steel,null,.15);
            plank(x,-s*.078,0,L,.008,edge);
            for(const z of [1.45,3.05,4.65]){
                const h=MarketRoofs.surface('truck',z);
                box(s*.452-.046,0,z,.092,h-.05,.097,steel);
                stick([s*.454,.11,z],[s*.456,MarketRoofs.surface('truck',z+.69)-.097,z+.69],.036,'606171');
            }
            for(const z of [.15,5.405]){
                plank(x,-s*.107,z,z+.227,.012,steel);
                plank(x-.028*s,-s*.05,z+.051,z+.162,.016,'bfc3c7');
            }
        }
        box(-.601,.305,5.7,1.202,.536,4.26,blue);
        box(-.609,.748,5.694,1.218,.129,2.89,'85bbce');
        box(-.588,.857,5.70,1.176,H-.881,2.934,'316091');
        box(-.603,.82,8.54,1.206,H-.874,1.44,'428cc3');
        box(-.621,H-.083,8.51,1.242,.083,1.49,'8bc1d5');
        for(let j=0;j<4;j++)box(-.543+.273*j,H-.024,5.7,.273,.024,2.81,j%2?'6295ad':'57899f',null,0);
        for(const s of [-1,1]){
            for(const z of [6.397,9.221]){
                stick([s*.45,.32,z],[s*.626,.32,z],.32,'252338',12);
                const p=a=>[s*.627,.32+.32*Math.cos(a),z+.32*Math.sin(a)];
                for(let i=0;i<12;i++)face([s*.627,.32,z],p(i*Math.PI/6),p((i+1)*Math.PI/6),null,'282335',null,0);
                g.ball(s*.629,.32,z,.017,.168,.168,'aaa9ad',8);
            }
            box(s*.604-.01,H-.619,8.714,.02,.445,1.048,'284260');
            box(s*.604-.01,1.39,8.756,.02,.045,.181,'b6d7df');
            box(s*.558-.052,.443,5.668,.104,.165,.063,'b83736');
            box(s*.548-.034,.681,5.664,.068,1.53,.036,'698cae');
            for(const z of [6.08,7.14,8.10])box(s*.588-.014,.894,z,.028,1.283,.081,'84a6bf');
            box(s*.506-.049,H-.022,5.7,.098,.026,4.30,edge,null,0);
        }
    }
    function crates(g){
        const {face,box}=g,H=MarketRoofs.height/7;
        for(let i=1;i<=7;i++){
            const z=i*1.25,y=MarketRoofs.surface('crates',z);
            const c=i%2?'27857d':'2f736b',rim=i%2?'78be94':'66ac89';
            // Occluded rows share a solid side panel.
            if(i>1)box(-.558,0,z,1.116,y-H,1.25,'305858',null,0);
            for(const s of [-1,1]){
                const x=s*.281;
                for(let j=1;j<i;j++){
                    const a=s*.56;
                    face([a,j*H-.046,z],[a,j*H-.046,z+1.25],[a,j*H,z+1.25],[a,j*H,z],rim,null,0);
                }
                box(x-.281,y-H,z,.562,H-.013,1.25,c,null,.08);
                box(x-.281,y-.057,z,.562,.057,1.25,rim,null,0);
                const slot=(u,v)=>[x+u,y+v,z-.006];
                face(slot(-.116,-.106),slot(.116,-.106),slot(.088,-.186),slot(-.088,-.186),'233542',null,0);
                for(const u of [-.196,.179])box(x+u,y-H,z-.005,.02,H-.048,.01,rim,null,0);
                box(s*.509-.052,y-.041,z,.104,.046,1.25,edge,null,0);
            }
            for(let k=0;k<3;k++){
                const d=z+.21+k*.349;
                face([-.436,y+.003,d],[.436,y+.003,d],[.436,y+.003,d+.035],[-.436,y+.003,d+.035],rim,null,0);
            }
        }
    }
    return {truck,crates};
})();
