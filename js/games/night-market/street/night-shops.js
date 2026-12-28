// Detailed replacements for one pair only. The recipe supplies the same
// front and back planes as the editor; changes in depth leave the counter fixed.
const NightShopArt = (() => {
    const cream='ffe6ac', steel='e2c0aa', dark='452537', trim='894337';
    function awning(g,x,z,w,length,green=false,palette) {
        const {face,box}=g;
        const base=green?3.16:3.17, top=green?3.52:3.63;
        const stripes=palette??(green?['24887f','81d2aa']:['345298','f4d4b0']);
        const panels=green?14:12;
        for(let i=0;i<panels;i++){
            const a=z+length*i/panels,b=z+length*(i+1)/panels;
            const tint=stripes[i%2];
            const h=top-.14;
            face([x+w,top,a],[x+w,top,b],[x+w*.46,h,b],[x+w*.46,h,a],tint,null,.45,1.07);
            face([x+w*.46,h,a],[x+w*.46,h,b],[x,base,b],[x,base,a],tint,null,.45);
            // Scalloped cloth with a stitched bottom hem.
            for(let k=0;k<4;k++){
                const u=a+(b-a)*k/4,v=u+(b-a)/4;
                const y=base-.135-.09*Math.sin(k*Math.PI/4),yy=base-.135-.09*Math.sin((k+1)*Math.PI/4);
                face([x,base,u],[x,base,v],[x,yy,v],[x,y,u],tint,null,0,.78);
                face([x,y,u],[x,yy,v],[x,yy-.019,v],[x,y-.019,u],dark,null,0);
            }
            if(!i) {
                face([x,base,a],[x+w*.46,h,a],[x+w,top,a],[x+w,base,a],tint,null,1,.65);
                for(let j=0;j<5;j++){
                    const left=j/5, right=left+.2;
                    const slope=t=>t<.46?(h-base)*t/.46:h-base+(top-h)*(t-.46)/.54;
                    face([x+w*left,base,a-.008],[x+w*left,base+slope(left),a-.008],
                        [x+w*right,base+slope(right),a-.008],[x+w*right,base,a-.008],stripes[j%2],null,.35);
                }
                box(x,base-.046,z,w,.05,.05,trim);
            }
        }
        box(x-.01,base,z,.034,.04,length,cream,null,.45);
    }
    function sign(g,x,y,z,w,h,name) {
        g.box(x,y,z,w,h,.105,'763633',null,1.25);
        g.panel(x,y,z-.005,w,h,name);
        for(const dx of [.062,w-.08]){
            g.box(x+dx,y+h,z+.04,.036,3.26-y-h,.035,'562d32');
            g.ball(x+dx,y+h+.035,z+.042,.044,.039,.045,'ffb545',7);
        }
    }
    function lamp(g,x,y,z,len) {
        g.box(x,y,z,.115,.102,len,'ad5839');
        g.box(x-.034,y-.04,z+.03,.08,.1,len-.06,'fff5a6',null,.24);
        g.halo(x,y,z-.06,.41);
    }
    function pot(g,x,y,z,k,distant=false) {
        if(distant){
            g.drum(x,y,z,k*.88,k*1.18,'c04d31',5);
            g.ball(x,y+k*1.9,z,k*1.2,k*1.1,k*1.2,'85b242',5);
            return;
        }
        g.lathe(x,y,z,k,k,k,[[0,.64],[1,.88],[1.03,.96,'f79b57'],[1.18,.96],[1.18,0]],'c04d31');
        for(let j=0;j<9;j++){
            const a=j*2.4,b=x+Math.sin(a)*k*.94,c=z+Math.cos(a)*k*.85,h=y+k*(1.69+(j%3)*.29);
            g.stick([x,y+k,z],[b,h,c],k*.09,'427343',4);
            g.ball(b,h,c,k*.41,k*.65,k*.35,['b3ce47','569b41','85b242'][j%3],7);
        }
    }
    const {vendor}=typeof module!=='undefined'?require('./night-keepers'):NightKeepers;
    // A curved mantle and flared fins read in silhouette, even when the
    // individual grill marks are too small to see from the running camera.
    function skewer(g,x,z,index) {
        const glaze=index%2?'fb9041':'e47431';
        const stations=[[.066,.022],[.134,.068],[.19,.081],[.32,.096],[.381,.08],[.409,.04]];
        const point=([offset,r],k)=>{
            const a=k*Math.PI/4;
            return [x+offset,1.266+.039*Math.sin(a),z+r*Math.cos(a),.85+.21*Math.sin(a)];
        };
        for(let j=1;j<stations.length;j++) for(let k=0;k<8;k++){
            const a=stations[j-1], b=stations[j];
            g.face(point(a,k),point(b,k),point(b,k+1),point(a,k+1),glaze,null,0);
        }
        for(const sign of [-1,1]){
            g.face([x+.061,1.276,z],[x+.144,1.261,z+sign*.132],[x+.222,1.277,z+sign*.072],
                [x+.153,1.281,z],'c95623',null,0);
        }
        for(let k=0;k<4;k++){
            const dx=x+.167+k*.052;
            g.stick([dx,1.3,z-.042],[dx+.019,1.301,z+.049],.007,'9e3823',5);
        }
        for(let j=-2;j<=2;j++){
            const joint=[x+.476,1.256,z+.041*j];
            g.stick([x+.392,1.267,z+.01*j],joint,.018,glaze,6);
            g.stick(joint,[x+.52,1.277,z+.031*j],.013,'ffb35b',5);
        }
    }
    function corn(g,x,z,index,distant=false) {
        // One textured cylinder per cob. A single strip paints all the kernels.
        const sides=distant?5:10;
        const bands=distant?[[0,1]]:[[0,.11],[.11,.91],[.91,1]];
        const point=(j,t)=>{
            const a=j*Math.PI/(sides/2),r=.093*(!distant&&(t===0||t===1) ? .79:1);
            const v=[x+.044+t*.453,1.328+Math.cos(a)*r,z+Math.sin(a)*r,.83+.23*Math.cos(a)];
            v.uv=[t,j/sides];
            return v;
        };
        for(let j=0;j<sides;j++){
            for(const [a,b] of bands)
                g.face(point(j,a),point(j+1,a),point(j+1,b),point(j,b),'ffffff','kernels',0);
            for(const t of [0,1]) g.face([x+.044+t*.453,1.328,z],
                point(j,t).slice(),point(j+1,t).slice(),null,'d7832d',null,0);
        }
    }
    const look=typeof NightLook!=='undefined'?NightLook:require('./night-look.js');
    const products={squid:skewer,corn};
    // 與炭烤攤共用店位尺寸，招牌朝來客，烤架沿走道排開。
    function cornStand(g,x,back,r,style){
        const {box,stick,ball,lathe,face}=g;
        const far=r.distant, jade=style!=='brick';
        const frame=jade?'155e55':'9e3929', edge=jade?'419775':'cd5734', gold='ffca49';
        box(back-.10,.1,.42,.1,3.22,3.94,'7c4436','wood');
        box(x,.09,.42,.58,1,3.93,frame);
        box(x-.07,1.04,.38,.71,.08,4.01,'cf884d','wood');
        for(const y of [.17,.91])box(x-.03,y,.42,.05,.052,3.93,gold);
        for(let i=0;i<9;i++)box(x-.018,.23,.47+i*.43,.028,.66,.36,i%2?edge:frame);
        for(const z of [.47,4.23]){
            box(back-.18,.1,z,.09,3.4,.09,frame);
            if(z>1)box(x+.02,1.12,z,.072,2.07,.072,frame);
            box(x-.14,3.08,z,back-x,.092,.077,frame);
        }
        if(r.parts?.awning!==false){
            awning(g,x-.17,.27,back-x+.17,4.2,false,r.cloth??(r.awning==='gold'?[frame,'ffcf55']:r.stripes));
            for(let i=0;i<6;i++){
                const z=.27+i*.7;
                face([x-.185,3.05,z],[x-.185,3.05,z+.7],[x-.185,2.77,z+.35],null,frame);
            }
        }
        if(r.parts?.sign!==false){
            const z=jade?1.18:1.12;
            box(x-.11,2.42,z,1.58,.52,.09,frame);
            g.panel(x-.09,2.43,z-.006,1.54,.50,'corn');
            for(const dx of [.12,1.21])box(x+dx,2.94,z,.035,.33,.035,trim);
            // 招牌兩端的玉米與苞葉。
            for(const dx of (jade?[-.12,1.48]:[.67])){
                const y=jade?2.71:3.21;
                ball(x+dx,y,z-.04,.163,.387,.12,gold,10);
                for(const d of [-1,1])stick([x+dx,y-.36,z-.09],[x+dx+d*.206,y-.036,z-.13],.079,'78b444');
            }
        }
        lamp(g,x+.39,2.57,1.92,1.74);
        if(r.lantern!==false)g.lantern(x-.065,2.49,4.16,.212,.65);
        if(r.parts?.grill!==false){
            box(x+.01,1.12,1.32,.55,.103,1.97,dark);
            for(let i=0;i<5;i++){
                const z=1.49+i*.393;
                box(x+.04,1.225,z-.17,.48,.018,.34,i%2?'e65323':'f58a2a');
                for(const d of [-1,1])stick([x,1.26,z+d*.105],[x+.58,1.26,z+d*.105],.025,steel,5);
                stick([x-.135,1.327,z],[x+.54,1.327,z],.016,'f2bf71',5);
                corn(g,x,z,i,far);
            }
            box(x+.01,1.12,3.41,.55,.055,.72,steel);
            for(let i=0;i<2;i++){
                const z=3.59+i*.33;
                lathe(x+.28,1.17,z,.149,.17,.149,[[0,.76],[1,1],[1,.87],[.86,.87],[.86,0,i?'88311b':'c17427']],cream,8);
                stick([x+.27,1.32,z],[x+.44,1.64,z-.054],.023,'d28846');
                box(x+.245,1.32,z-.06,.064,.086,.12,'a44722');
            }
        }
        if(r.decor!==false){
            box(x,1.12,.58,.54,.12,.61,'a65c32','wood');
            for(let i=0;i<5;i++){
                const y=i<3?1.29:1.43,z=.70+(i%3)*.19+(i>=3?.095:0);
                stick([x+.04,y,z],[x+.53,y,z],.089,'ffdf83',8);
                stick([x+.26,y-.04,z],[x+.60,y+.05,z],.081,'8eb64e',6);
            }
        }
        if(r.parts?.vendor!==false)vendor(g,x+.918,1.826,2.93,false,r);
    }
    function squid(g,x,back,recipe) {
        const style=recipe?.cornStyle||look.corn;
        if(recipe?.product==='corn'&&style!=='legacy')return cornStand(g,x,back,recipe,style);
        const {box,stick,wall}=g;
        box(x-.025,.085,.38,back-x+.025,.012,3.98,'5d3345');
        box(back-.10,.10,.42,.1,3.22,3.9,'e2a28c','wood');
        box(back-.47,.1,.55,.39,.87,3.5,'995653','wood');
        box(back-.53,.97,.54,.49,.08,3.6,'d29769');
        box(x,.095,.42,.54,.945,3.90,'ffcdad','wood');
        for(const y of [.13,.92]) box(x-.019,y,.42,.043,.06,3.9,trim);
        box(x-.065,1.04,.42,.69,.073,3.90,'ffca82');
        box(x-.052,1.101,.43,.66,.015,3.86,'ffd68b');
        // Support the canopy from the back, leaving the cook's face unobstructed.
        for(const z of [.47,4.23]){
            box(back-.127,.1,z,.092,3.36,.09,'733530');
            stick([back-.076,2.7,z],[back-.849,3.32,z],.043,trim);
            box(x-.11,3.093,z,back-x,.092,.077,trim);
        }
        box(x+.06,1.113,4.23,.071,2.072,.075,'893e32');
        if(recipe?.parts?.awning!==false) awning(g,x-.17,.27,back-x+.17,4.2,false,recipe?.cloth??recipe?.stripes);
        box(x-.063,3.08,1.53,back-x-.06,.107,.08,trim);
        if(recipe?.parts?.sign!==false) sign(g,x-.044,2.38,1.49,1.56,.588,recipe?.sign??'squid');
        lamp(g,x+.39,2.57,1.92,1.74);
        if(recipe?.lantern!==false) g.lantern(x-.065,2.49,4.16,.212,.65);
        box(back-.46,2.35,2.37,.34,.19,1.65,'895349');
        box(back-.39,2.54,3.37,.27,.86,.45,'995d57');
        wall(back-.113,1.27,3.44,.518,.838,'flavors');
        if(recipe?.parts?.grill!==false) grill(g,x,recipe?.product??'squid',recipe?.distant);
        if(recipe?.parts?.vendor!==false) vendor(g,x+.918,1.826,2.93,false,recipe);
        wall(x-.03,.385,1.47,1.18,.428,'coal');
        for (let j=0;j<3;j++) {
            const z=2.94+j*.184;
            box(x-.024,.305,z,.039,.49,.135,'f4c169');
            box(x-.046,.399,z+.02,.014,.31,.084,'a72b1e');
        }
        // Shelf for the tongs, spice menu, stack of paper bags.
        box(back-.495,1.08,.64,.387,.062,.914,'773830');
        for (let i=0;i<3;i++) box(back-.318,1.146,.727+i*.21,.191,.288,.147,i%2?'ffdb90':'b43d26');
        box(back-.179,1.554,.715,.084,.89,.63,'683741');
        wall(back-.188,1.554,.715,.63,.89,'flavors');
        box(x+.598,.102,.427,back-x-.71,.78,.055,'e6a073','wood');
        if(recipe?.decor!==false){
            g.contact(x+.213,1.12,.598,.155,.167,'ffd68b',1.07);
            pot(g,x+.213,1.123,.598,.126,recipe?.distant);
        }
    }
    function grill(g,x,product,distant) {
        const {box,ball,stick,lathe,face}=g;
        box(x+.023,1.117,1.31,.532,.115,2.07,'4b3240');
        for (let j=0;j<4;j++){
            const z=1.335+.503*j;
            face([x+.05,1.234,z],[x+.522,1.234,z],[x+.522,1.234,z+.5],[x+.05,1.234,z+.5],
                'ffffff','charcoal',.1);
        }
        for(let i=0;i<6;i++){
            const z=1.52+i*.318;
            stick([x-.12,1.253,z],[x+.53,1.253,z],.012,'ffc674',5);
            if(distant && product==='squid'){
                // 跑道遠端保留魷魚的橘色外形，省下六串的烤痕與細腳。
                ball(x+.245,1.266,z,.193,.043,.103,i%2?'fb9041':'e47431',6);
                stick([x+.37,1.266,z],[x+.51,1.266,z],.035,'ffb35b',4);
                continue;
            }
            if(g.illustrated) {
                products[product](g,x,z,i);
                continue;
            }
            ball(x+.26,1.287,z,.179,.054,.105,i%2?'fc9c3f':'e97a31',8);
            for(let k=0;k<3;k++)
                stick([x+.17+k*.076,1.322,z-.059],[x+.201+k*.076,1.333,z+.069],.011,'912f19',4);
            for(const dz of [-.057,0,.057])
                stick([x+.38,1.283,z],[x+.516,1.27,z+dz],.023,'f79442',4);
        }
        g.contact(x+.26,1.119,.91,.217,.225,'ffd68b',1.06);
        for(let j=0;j<2;j++) g.contact(x+.17+j*.238,1.12,3.84,.13,.124,'ffd68b',1.05);
        // Sauce pot, brush and two squeeze bottles.
        lathe(x+.26,1.116,.91,.189,.18,.189,[[0,.8],[.8,1],[1,1],[1,0,'6f201e']],'fdcfa5');
        stick([x+.26,1.265,.91],[x+.32,1.616,.77],.021,'df8238');
        for(let i=0;i<2;i++){
            const px=x+.17+i*.238;
            g.drum(px,1.117,3.84,.087,.25,i?'f3ba38':'c93628');
            g.drum(px,1.367,3.84,.031,.094,cream,7);
        }
    }
    function tofu(g,x,back,recipe) {
        const {box,ball,lathe,drum,stick,wall}=g;
        const standalone=recipe?.standalone;
        if(!standalone){
            box(x,.081,.05,back-x,.018,5.9,'b57e69');
            box(back-.10,.09,.05,.10,3.29,5.9,'ffc688','ceramic');
            box(x,3.12,.05,back-x,.23,5.9,'da8752');
            box(back-1.025,.09,.05,1.025,3.2,.15,'dba788','ceramic');
            box(x+.29,.09,5.8,back-x-.3,3.1,.15,'ffc88b','ceramic');
            box(x,.09,5.56,.32,3.11,.22,'a96640');
            box(back-.32,.099,.4,.21,.89,5.15,'d59259','wood');
            wall(back-.118,1.35,1.06,.614,1.11,'menu');
            box(back-.426,1.854,1.84,.32,.07,1.57,'873f31');
            for(let j=0;j<5;j++){
                drum(back-.264,1.924,2+j*.27,.119,.219,j%2?'d28851':'f3bf72',8);
                drum(back-.264,2.143,2+j*.27,.122,.045,'367871',8);
            }
        }
        if(standalone){
            // 沒有店屋時，棚架由兩端的木柱撐起。
            for(const z of [.23,5.63]) box(x+.68,.09,z,.09,3.05,.09,'946044','wood');
        }
        box(x-.04,2.76,.1,.31,.52,5.8,'16736d');
        box(x-.65,3.13,.12,1.64,.18,5.77,'39b194');
        awning(g,x-.66,.12,1.62,5.77,true,recipe?.cloth??recipe?.stripes);
        for(let i=0;i<6;i++){
            const z=2.18+i*.544;
            box(x-.09,2.33,z,.046,.425,.513,i%2?'65c7ae':'218778');
            ball(x-.117,2.54,z+.246,.012,.079,.088,cream,8);
        }
        sign(g,x-.69,1.725,3.41,.705,1.248,recipe?.sign??'bean');
        lamp(g,x+.271,2.602,.7,2.36);
        if(recipe?.lantern!==false) g.lantern(x+.58,2.43,4.32,.184,.74);
        box(x+.12,.099,.55,.76,.9,2.89,'ffdeb7','ceramic');
        box(x+.044,.999,.51,.91,.09,2.99,'fff0cc');
        box(x+.083,.144,.54,.05,.087,2.9,'216b6c');
        wall(x+.074,.399,1.244,1.64,.449,'pudding');
        if(!standalone){
            // A row of lidded tea jars on the sill against the back wall.
            for(let j=0;j<4;j++) {
                drum(back-.21,1.0,1.16+j*.5,.097,.253,'8e5539',8);
                drum(back-.21,1.25,1.16+j*.5,.107,.048,'a32d21',8);
            }
        }
        for (const z of [.56,3.38])box(x+.066,.157,z,.052,.81,.048,'34867a');
        g.contact(x+.502,1.092,1.144,.446,.453,'fff0cc',1.09);
        for(let j=0;j<3;j++) g.contact(x+.236,1.093,1.704+j*.516,.188,.208,'fff0cc',1.09);
        // Steel vat, wooden scoop, topping trays and stacks of blue-rimmed bowls.
        lathe(x+.502,1.09,1.144,.37,.53,.37,[[0,.89,null,.6],[.11,1,'bec5d2'],[.81,1,'ffe3b9'],[.9,.99,'a7685a'],
            [.94,1.05,'fff6de'],[1,1.05,'fff2df'],[1,.87,'835750'],[.91,.87,'ffeda8'],[.91,0]],'d7ad95',24,'metal');
        stick([x+.49,1.549,1.15],[x+.677,1.957,.973],.032,trim);
        ball(x+.493,1.578,1.156,.12,.048,.116,'ffc15f');
        for(const z of [1.78,2.23,2.68]) {
            box(x+.499,1.09,z-.18,.358,.188,.37,'d59d81');
            ball(x+.68,1.286,z,.153,.069,.159,z===1.78?'743231':z===2.23?'e9913c':'e6b659',8);
        }
        for(let i=0;i<3;i++) for(let j=0;j<[3,5,3][i];j++)
            lathe(x+.236,1.09+j*.085,1.704+i*.516,.166,.139,.166,
                recipe?.distant ? [[0,.52],[.78,.98,'245073'],[.9,1],[1,0,'f9e2c4']] :
                g.illustrated
                    ? [[0,.52,null,.64],[.58,.89,null,.94],[.78,.98,'245073',1.08],[.9,1,'fff1d2'],[1,1,'cb9075'],[1,.86,'f9e2c4'],[.87,0]]
                    : [[0,.52],[.78,.98,'245073'],[.9,1,'fff1d2'],[1,1],[1,0]],'fff2dc');
        box(x+.45,1.18,4.79,.042,.904,.52,'9e653c');
        wall(x+.42,1.185,4.79,.52,.9,'menu');
        stick([x+.465,2.08,4.85],[x+.465,2.65,4.85],.012,trim);
        stick([x+.465,2.08,5.25],[x+.465,2.65,5.25],.012,trim);
        if(standalone)return;
        for(let j=0;j<2;j++){
            const tx=j?back-.94:x+.62, tz=j?4.07:4.6;
            box(tx-.345,.72,tz-.35,.69,.092,.7,'d99753');
            box(tx-.068,.094,tz-.068,.136,.627,.136,'6c3b38');
            for(const dz of [-.66,.64]) stool(g,tx-.18,tz+dz-.19,j?'268581':'e94737');
        }
        vendor(g,x+1.087,1.847,2.625,true,recipe);
        stool(g,2.49,.563,'e84639');
        if(recipe?.decor!==false) crate(g,2.81,1.26,recipe?.distant);
    }
    function stool(g,x,z,tint) {
        g.box(x,.46,z,.372,.076,.38,tint);
        if (x>3.6) g.box(x+.022,.102,z+.025,.39,.003,.389,'6f4051',null,0);
        g.box(x+.132,.537,z+.16,.104,.006,.05,dark);
        for(const i of [0,.29])for(const j of [0,.29])
            g.box(x+i,.084,z+j,.083,.38,.086,tint);
    }
    function crate(g,x,z,distant) {
        g.box(x,.09,z,.7,.42,.56,'33547d');
        for (const y of [.14,.46]) g.box(x-.022,y,z-.019,.74,.059,.596,'4d87bc');
        if(!distant)for(let j=0;j<4;j++)g.box(x-.014,.18,z+.03+j*.141,.04,.28,.063,'6194b8');
        g.contact(x+.35,.524,z+.27,.349,.272,'4d87bc');
        // Sleeping cat on top of the crate.
        g.ball(x+.421,.605,z+.26,.256,.159,.219,'30263c');
        g.ball(x+.177,.645,z+.188,.164,.146,.15,'312839');
        for(const d of [-1,1]){
            g.ball(x+.154+d*.091,.785,z+.164,.049,.09,.062,'29213a',7);
            if(distant)continue;
            g.ball(x+.122+d*.059,.654,z+.038,.025,.009,.018,'ffe282',7);
            g.ball(x+.13+d*.066,.556,z+.068,.048,.031,.053,'ffeace',7);
        }
    }
    return {squid,tofu,pot,awning,vendor};
})();
if (typeof module!=='undefined') module.exports=NightShopArt;
