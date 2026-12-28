// One prebuilt mesh per reusable part and side. Local Z stays in [0,6].
// Mirroring happens inside NightGeometry so storefront lettering stays readable.
const LongModels=(()=>{
    const look=typeof NightLook!=='undefined'?NightLook:require('./night-look.js');
    const lamp={'cutlet-shop':[3,2.4],squid:[3.1,2.62],corn:[3.1,2.62],tofu:[3.94,1.9],rings:[3,2.2],balloon:[3.05,2.3],oyster:[3.35,1.9],
        fruit:[3.36,2.14],tea:[3.68,2.73]};
    function drinks(g,far,standalone){
        const {box,wall,panel,drum,stick}=g;
        if(!standalone){
            box(5.97,.09,.1,.2,3.24,5.8,'ffc085','ceramic');
            box(3.54,.082,.09,2.5,.02,5.81,'bb805f');
        }
        // 從跑道斜看，前牆和店招原先正好擋住端碗的兔子。
        const legacyTea=look.vendors==='legacy';
        const front=legacyTea?3.55:4.62,signZ=legacyTea?.68:3.1;
        if(!standalone){
            box(front,.1,.09,6.07-front,3.26,.23,'226466','ceramic');
            box(3.55,.1,5.64,2.52,3.26,.23,'226466','ceramic');
        }
        if(standalone){
            for(const z of [.35,5.50]) box(4.54,.09,z,.09,2.86,.09,'226466');
            box(3.46,2.98,signZ,.06,.09,.06,'5f3645');
        }
        box(3.41,2.95,.09,standalone?1.34:2.6,.44,5.82,'225d61');
        box(3.34,2.925,.09,.08,.068,5.82,'ffd783');
        box(3.01,1.57,signZ,.66,1.41,.14,'5f3645');
        panel(3.01,1.57,signZ-.015,.66,1.41,'teaShop');
        box(3.57,.104,.68,.76,.96,4.7,'73beae','ceramic');
        box(3.46,1.064,.65,1,.096,4.77,'ffe4aa');
        for(const z of [.74,5.01])box(3.55,.115,z,.04,.93,.18,'146265');
        for(let j=0;j<7;j++)box(3.51,.129,1.05+j*.526,.05,.76,.049,'508c7d');
        if(!standalone){
            box(5.29,1.08,.24,.72,.063,5.45,'ba7952');
            wall(5.92,1.37,1.62,2.42,1.3,'grille');
        }
        for(let j=0;j<3;j++){
            const z=3.4+j*.6;
            drum(4,1.16,z,.24,.62,'c9e1df',10);
            drum(4,1.78,z,.25,.065,'416580',10);
            box(3.724,1.32,z-.04,.13,.12,.072,'354658');
        }
        // Stacks of nested cups and three ready-to-go drinks on the pickup shelf.
        for(let j=0;j<3;j++){
            const z=1.28+.34*j;
            g.lathe(3.74,1.16,z,.12,.32,.12,[[0,.78],[1,1],[1,0]],['eeaf68','ffe6bf','b55034'][j],9);
            drum(3.74,1.48,z,.13,.026,'fff3c7',9);
            stick([3.74,1.5,z],[3.74,1.74,z-.055],.018,'d03d43');
            if(!standalone) drum(5.53,1.15,1.12+j*.28,.097,.55-j*.081,'ffdfb0',9);
        }
        if(!standalone) NightShopArt.vendor(g,4.58,1.84,2.89,true,{...NightCatalog.street('tofu',1),distant:far});
        for(let i=0;i<5;i++){
            const z=1.44+i*.86;
            g.stick([3.65,2.65,z],[3.65,3,z],.012,'483754');
            g.ball(3.65,2.63,z,.137,.12,.136,'ffcf62',7);
        }
    }
    function fruit(g,far){
        const {box,stick,ball}=g;
        // A wheeled, open-sided fruit bar under a broad green umbrella.
        for(const z of [1.46,4.58])for(const x of [2.88,3.67]){
            stick([x-.057,.305,z],[x+.057,.305,z],.22,'422947',12);
            stick([x-.06,.305,z],[x+.06,.305,z],.124,'b89885',10);
        }
        box(2.71,.357,1.18,1.19,.63,3.72,'ea903e','wood');
        box(2.65,.987,1.14,1.3,.083,3.81,'ffe59e');
        for(let j=0;j<4;j++){
            const z=1.24+j*.9;
            box(2.695,1.072,z,1.135,.123,.849,'ae5a3e','wood');
            box(2.67,1.14,z,.042,.126,.855,'f1b56a');
            for(let k=0;k<(far?4:9);k++){
                const x=2.864+Math.floor(k/(far?2:3))*(far ? .53:.34);
                const d=z+(k%(far?2:3))*(far ? .42:.27)+.15,r=far ? .196:.146;
                ball(x,1.29+(k%2)*.048,d,r,r*.96,r,['f86842','95c357','ffbc38','d24037'][j],6);
                if(!far && k%2)ball(x,1.463,d,.025,.023,.089,'689348',5);
            }
        }
        g.drum(3.86,.083,3,.045,3.22,'9b633e',8);
        for(let j=0;j<12;j++){
            const edge=(n,y,r)=>[3.86+r*Math.cos(n*Math.PI/6),y,3+1.48*r*Math.sin(n*Math.PI/6)];
            const color=j%2?'80c871':'fff0b5';
            g.face(edge(j,2.88,1.39),edge(j+1,2.88,1.39),[3.86,3.36,3],null,color,null,.28);
            g.face(edge(j,2.88,1.39),edge(j+1,2.88,1.39),edge(j+1,2.712,1.39),edge(j,2.712,1.39),color);
        }
        g.drum(3.86,3.32,3,.089,.119,'fff0bc',8);
        box(2.69,1.06,1.216,.059,1.42,.07,'633548');
        box(2.6,1.52,1.13,.47,.99,.09,'8b3c38');
        g.panel(2.6,1.52,1.12,.47,.99,'fruitShop');
        for(let i=0;i<2;i++)box(3.71,.086+.34*i,.45,.74,.335,.61,'d29254','wood');
    }
    function quiet(g,id,side){
        const {box,wall}=g;
        const alley=id==='alley', x=alley?7.84:4.78;
        box(x,.085,.02,.25,3.30,5.96,alley?'422e4a':'9b6160','ceramic');
        for(const z of [.04,5.61])box(4.35,.086,z,x-4.08,3.28,.34,'d99886','ceramic');
        box(4.25,3.14,.04,x-4,.25,5.91,'90504c');
        if(id==='shutter'||id==='garage') {
            wall(x-.02,.09,.42,5.15,2.84,'shutter',id==='shutter'?'cba9b7':'999bc0');
            if(id==='garage'){
                NightScooter.draw(g,{x:side*2.68,z:2.84,yaw:side*1.22,y:.082},{paint:'grey',parts:{Props:false}});
            }else{
                for(let i=0;i<3;i++)box(3.57,.086+.34*i,4.34,.68,.333,.84,'be795a','wood');
                g.box(4.14,2.79,.26,.71,.12,5.27,'794b5b');
            }
        }else if(alley){
            wall(x-.02,1.48,1,2.93,1.24,'grille','9a7590');
            g.lantern(5.06,2.49,4.53,.185,.71);
            for(let i=0;i<3;i++)box(5.49+i*.7,.082,.53,.7,.1+i*.111,4.7,'876278');
        }else{
            wall(x-.028,1.13,.606,2.51,1.49,'grille','ffcb98');
            box(x-.132,.09,3.35,.16,2.74,1.93,'774551','wood');
            wall(x-.148,1.01,3.53,1.56,1.48,'grille','9682a6');
            box(4.01,.083,3.25,.81,.19,2.12,'ddb393','tiles');
            box(4.13,2.95,3.14,.85,.068,2.34,'ffa34e');
            if(id==='garden'){
                box(3.27,.083,.54,.81,.46,2.91,'ad5d51','ceramic');
                for(let j=0;j<4;j++)NightShopArt.pot(g,3.67,.544,.97+.67*j,.212+.075*(j%2));
            }else NightShopArt.pot(g,3.97,.085,1.23,.308);
        }
    }
    // plain: canopies without stripes (look=festive).
    function lot(g,side,id,far=false,{standalone=false,plain=false}={}){
        g.place(side,0);
        if(LongStreet.quiet.includes(id))return quiet(g,id,side);
        if(id==='tea')return drinks(g,far,standalone);
        const structure=(id==='corn'||id==='cutlet-shop')?'squid':id;
        if(!standalone) NightBlock.backdrop(g,{id:structure==='fruit'?'passage':structure},0);
        if(id==='fruit')return fruit(g,far);
        const type=NightShops.types[structure],x=type.front;
        if(id==='cutlet-shop')return NightCutlet.draw(g,x,x+type.depths[1],{distant:far});
        if(id==='rings')return NightRings.draw(g,x,x+type.depths[1],{distant:far,parts:{rings:!far}});
        const recipe=NightCatalog.street(id,side);
        NightShopArt[structure](g,x,x+type.depths[1],{...recipe,cloth:plain?NightCatalog.plain[id]:undefined,distant:far,standalone});
    }
    function block(g,n,far=false){
        NightBlock.ground(g,NightStreet,LongStreet.span,true);
        for(const side of [-1,1]){
            g.place(side,0);
            NightBlock.building(g,(n*5+(side===1?2+n%3:0))%6,!far&&n<5);
        }
    }
    // Bunting only hangs above the running corridor, leaving the road clear.
    function garland(g,variation){
        const point=(x,drop=0)=>[x,4.56+.062*x*x-drop,variation?4.85:1.05];
        const colors=['e86442','ffdc7c','539893','df4452'];
        for(let i=-9;i<9;i++){
            const a=i*.505,b=(i+1)*.505;
            g.stick(point(a),point(b),.014,'48344a',4);
            g.face(point(a+.048),point(b-.048),point((a+b)/2,.347),null,colors[(i+12+variation)%4],null,0);
        }
        for(const x of [-2.15,2.15]){
            const [,y,z]=point(x);
            g.lantern(x,y-.41,z,.194,.41);
        }
    }
    // color=calm: the upper floor is lit from the stalls, so every stall shows a lamp. These five had
    // none, or one that did not look lit. A lantern is [x, height, z, radius, string].
    const lanterns={oyster:[2.60,2.36,4.25,.19,.52],fruit:[2.86,2.34,4.05,.19,.60],pinball:[3.30,2.38,.62,.19,.56]};
    // A row of bulbs: x, height, first z, step, count, radius. The balloon tent gets new ones along its
    // edge; the tea stall's own five light up.
    const bulbs={balloon:[2.33,2.66,.40,.63,8,.062],tea:[3.65,2.63,1.44,.86,5,.143]};
    function hang(g,side,id,far){
        g.place(side,0);
        if(lanterns[id])g.lantern(...lanterns[id]);
        if(!bulbs[id])return;
        const [x,y,start,step,count,r]=bulbs[id];
        for(let i=0;i<count;i++){
            const z=start+i*step;
            g.ball(x,y,z,r,r*1.05,r,'fff1b8',far?5:7);
            if(!far && i%2===0)g.halo(x,y,z-r-.01,.17+r);
        }
    }
    return {lamp,lot,block,garland,hang};
})();
if(typeof module!=='undefined')module.exports=LongModels;
