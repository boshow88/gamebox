// 店面提供站位與工作姿勢。舊試鏡、白模和 vendors=legacy 才需要原手繪網格。
const NightKeepers=(()=>{
    const cream='ffe6ac', steel='e2c0aa', dark='452537';
    // Local axes are the shopkeeper's right, up and forward. Profiles describe
    // whole silhouettes, so neither the cheeks nor the smile need separate meshes.
    function shopkeeper(g,x,y,z,serving,recipe) {
        const yaw=serving ? .68:.87, co=Math.cos(yaw), si=Math.sin(yaw);
        const p=(u,h,d)=>[x+co*u-si*d,y+h,z-si*u-co*d];
        const start=g.opaqueCount();
        if(recipe?.model) recipe.model(g,p,recipe.action,recipe.clothes,recipe.distant);
        else legacy(g,p,serving,recipe);
        g.actorTriangles=(g.opaqueCount()-start)/3;
        if(recipe?.parts?.utensil!==false) heldProp(g,p,serving,recipe?.distant);
    }
    function legacy(g,p,serving,recipe) {
        const rabbit=recipe ? recipe.actor==='rabbit' : serving;
        const fur=rabbit?'ffebcf':'e17d37';
        const cloth=recipe?.clothes.Coat??(rabbit?'226c68':'303357');
        const apron=recipe?.clothes.Apron??(rabbit?'46a18c':'41466b');
        // Rows are [height, half width, half depth, brightness, lateral offset,
        // forward offset]. The seam sits at the back of the head.
        function shape(rows,tint,texture=null,n=16,inner=null) {
            const rows3D=rows.map(([h,w,r,light,u=0,d=0])=>{
                const row=[];
                for(let i=0;i<=n;i++){
                    const angle=2*Math.PI*(i/n-.5);
                    const f=Math.cos(angle), side=Math.sin(angle);
                    const v=p(u+side*w,h,d+r*f);
                    v[3]=light*(.859+.142*f-.089*side);
                    row.push(v);
                }
                return row;
            });
            for(let j=1;j<rows.length;j++) for(let i=0;i<n;i++){
                const panel=[rows3D[j][i],rows3D[j][i+1],rows3D[j-1][i+1],rows3D[j-1][i]];
                const front=i>=n/4 && i<3*n/4;
                if(texture && front){
                    // Duplicate seam UVs without modifying the shared back vertices.
                    panel.forEach((v,k)=>{
                        const point=v.slice();
                        const height=rows[k<2 ? j : j-1][0];
                        const u=2*(i+Number(k===1||k===2))/n-.5;
                        point.uv=[u,1-(height-rows[0][0])/(rows.at(-1)[0]-rows[0][0])];
                        panel[k]=point;
                    });
                    g.face(...panel,'ffffff',texture,0);
                } else {
                    const lining=inner && Math.abs(i+.5-n/2)<n*.113 && j>1 && j<rows.length-1;
                    g.face(...panel,lining?inner:tint,null,0);
                }
            }
        }
        shape([[-.96,.31,.21,.63],[-.57,.305,.25,.97],[-.425,.29,.24,.91],[-.32,.219,.18,.67]],cloth);
        shape([[-.92,.32,.24,.82,0,.04],[-.63,.302,.205,1,0,.084],[-.44,.205,.127,.86,0,.126]],apron);
        for(const s of [-1,1]){
            // Sleeves and cuffs follow the arm, with one paw lifted to serve.
            const h=serving?-.42:s<0?-.411:-.563;
            const u=s*(serving ? .176:.262);
            g.ball(...p(s*.261,-.481,.111),.129,.16,.136,cloth,12);
            g.ball(...p(s*.318,-.543,.184),.122,.128,.12,cloth,12);
            g.ball(...p(s*.325,-.546,.24),.121,.123,.084,rabbit?'f7cd91':'ecd3a6',10);
            g.stick(p(s*.324,-.541,.239),p(u,h,.394),.088,fur,12);
            g.ball(...p(u,h,.405),.099,.097,.107,'ffdfab',10);
            g.stick(p(.184*s,-.368,.117),p(.15*s,-.47,.23),.038,apron);
            g.ball(...p(.141*s,-.48,.25),.022,.021,.022,'ffc052',7);
            if(rabbit) {
                const lean=s<0?-.11:.055;
                shape([[.149,.066,.069,.84,.126*s],[.285,.099,.076,1,.132*s],
                    [.431,.104,.069,1,.145*s+lean*.39],[.567,.09,.066,1,.15*s+lean],
                    [.612,.063,.046,1,.15*s+lean*1.19],[.64,0,0,.95,.15*s+lean*1.22]],fur,null,12,'f28d81');
            } else {
                shape([[.135,.158,.108,.86,.227*s],[.231,.143,.087,.95,.246*s],
                    [.36,.087,.061,1,.284*s],[.439,.042,.036,1,.324*s],
                    [.468,0,0,.95,.33*s]],fur,null,12,'913c36');
            }
        }
        shape([[-.347,0,0,.78],[-.314,.194,.159,.88],[-.248,.329,.253,.97],
            [-.16,.4,.311,1,0,.019],[-.061,.42,.353,1,0,.02],[.065,.395,.348,1],
            [.173,.361,.318,1],[.263,.293,.249,1],[.322,.179,.158,1],[.354,0,0,.97]],
            fur,rabbit?'host':'cook',24);
        if(!rabbit) {
            // Cloth knot and two loose tails on the side of the head.
            g.ball(...p(-.329,.222,.143),.074,.073,.071,'fff6d0',10);
            for(const i of [0,1]){
                const end=-.526+i*.077, h=.226+i*.123;
                g.face(p(-.32,.222,.14),p(end,h+.055,.126),p(end-.018,h-.019,.113),p(-.34,.195,.157),'ffe7c7',null,0);
            }
        }
    }
    function heldProp(g,p,serving,distant){
        if(distant){
            if(serving)g.lathe(...p(0,-.501,.513),.195,.136,.195,
                [[0,.5],[.8,1,'206079'],[1,1],[1,0,'d79653']],'fff4cc',6);
            else g.stick(p(-.274,-.401,.465),p(.048,-.518,.773),.019,steel,4);
            return;
        }
        if(serving) {
            g.lathe(...p(0,-.501,.513),.195,.136,.195,
                [[0,.5],[.73,.96,'206079'],[.87,1,'fff4cc'],[1,1,'ffe1b6'],[1,.84,'d79653'],[1,0]],'fff4cc',16);
            for(const i of [-1,0,1])g.ball(...p(.079*i,-.365,.529),.06,.046,.058,i?'f9ce82':'823833',8);
        } else {
            for(let i=0;i<2;i++){
                const tip=p(.016+i*.065,-.518,.773);
                g.stick(p(-.274,-.401,.465),tip,.014,'a5938e');
                g.ball(...tip,.032,.023,.034,steel,8);
            }
        }
    }
    function vendor(g,x,y,z,bunny=false,recipe) {
        if(recipe?.distant&&(!recipe.model||!recipe.far)){
            g.ball(x,y-.48,z,.29,.36,.28,recipe.clothes.Coat,6);
            g.ball(x,y,z,.36,.32,.33,bunny?'ffe2c0':'e48043',8);
            return;
        }
        if(g.illustrated) return shopkeeper(g,x,y,z,bunny,recipe);
        // The vendor faces the grill diagonally. Facial features, apron and
        // ears use the same local frame as the head, including from across the road.
        const {ball,box,stick,drum}=g;
        const fur=bunny?'ffe2c0':'d97b32',apron=bunny?'227573':'283259',white='fff0c4';
        const p=(u,v,d)=>[x+.78*u-.626*d,y+v,z-.626*u-.78*d];
        function dot(u,v,d,a,b,l,color,n=10){ball(...p(u,v,d),a,b,l,color,n);}
        ball(x,y-.52,z,.29,.45,.3,apron);
        dot(0,-.37,.084,.277,.13,.244,white);
        dot(0,-.46,.14,.27,.19,.19,apron);
        for(const s of [-1,1]){
            stick(p(s*.235,-.4,.06),p(s*.255,-.646,.41),.111,fur);
            dot(s*.24,-.658,.41,.117,.119,.12,cream);
        }
        if(bunny){
            for(const s of [-1,1]){
                dot(.123*s,.383,0,.083,.25,.096,fur);
                dot(.123*s,.39,.048,.055,.198,.06,'f99588');
            }
        } else {
            for(const s of [-1,1]){
                dot(.256*s,.215,.026,.128,.132,.112,fur);
                dot(.25*s,.21,.09,.086,.08,.084,'8b4232');
            }
        }
        ball(x,y,z,.353,.335,.349,fur,16);
        dot(0,-.08,.286,.222,.138,.142,white,8);
        for(const s of [-1,1]){
            dot(.137*s,.049,.313,.037,.048,.033,dark,8);
            dot(.137*s-.006,.064,.344,.012,.015,.011,'ffffff',7);
            dot(.205*s,-.041,.297,.043,.023,.03,'f98873',8);
            if(!bunny) dot(.122*s,.123,.297,.047,.023,.027,white,8);
            stick(p(0,-.075,.414),p(.048*s,-.105,.401),.012,dark);
            stick(p(.048*s,-.105,.401),p(.084*s,-.078,.389),.012,dark);
        }
        dot(0,-.041,.411,bunny ? .03:.048,.029,.033,bunny?'c46557':'43233b',8);
        if(!bunny){
            drum(x,y+.164,z,.323,.065,'fff0cd',20);
            dot(-.23,.205,.218,.061,.048,.053,'fff4d7');
            stick(p(-.22,.21,.22),p(-.4,.31,.19),.049,'fff4d7');
            stick(p(-.23,-.665,.46),p(-.066,-.83,.76),.022,steel);
        } else {
            box(x-.21,y-.59,z-.24,.23,.19,.16,'ffb569');
        }
    }
    return {vendor};
})();
if(typeof module!=='undefined')module.exports=NightKeepers;
