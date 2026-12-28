// One 30 m study street. The surrounding shops are muted stand-ins.
const NightBlock = (() => {
    function pair(street,shops,sizes) {
        const m=shops.create(street);
        m.change(0,'squid',sizes[0]);
        m.change(1,'tofu',sizes[1]);
        m.change(3,'rings');
        return m;
    }
    function ground(g,street,span,segmented=false,standalone=false) {
        const {box,face}=g;
        const edge=street.curb;
        // Continuous recessed wall behind the open ground floors.
        if(!standalone) for (const x of [-8.98,8.88]) box(x,0,0,.10,3.65,span,'44253c');
        // The road and its edge lines come in 2 m lengths. A piece that passes the camera is cut there and its
        // depth goes slightly wrong; 6 m pieces reached into the picture, and the road then covered the
        // lines for a frame, once per block. The bottom of the picture is more than 2 m away.
        for(let i=0;i<span;i+=2) box(-edge,-.17,i,edge*2,.17,2,'302852',null,0);
        for(const s of [-1,1]) {
            g.place(s,0);
            if(segmented){
                // Avoid a second nearly coplanar pavement crossing the camera
                // plane every 6 m. The tile strip below is the actual surface.
                if(!standalone) box(edge+2.98,0,0,4.18,.081,span,'79505d',null,0);
                for(let i=0;i<span;i+=2) face([edge,0,i],[edge,.081,i],[edge,.081,i+2],[edge,0,i+2],'79505d',null,0);
            }else box(edge,0,0,7.16,.08,span,'79505d',null,0);
            for (let i=0;i<span;i+=2) {
                face([edge,.081,i],[edge+2.98,.081,i],[edge+2.98,.081,i+2],[edge,.081,i+2],
                    'ecc1b9','tiles',0);
                box(edge-.16,.001,i,.032,.005,2,'ffbf68',null,0);
                // Unbroken: as dashes it flashed 11 times a second in both bottom corners at full speed.
                box(edge-.117,.002,i,.113,.005,2,'ffac52',null,0);
                box(street.lane*.5,.001,i,.014,.003,.64,'967389',null,0);
                if (i%6===0) {
                    box(edge+.07,.082,i+.281,.39,.021,.49,'4e3244');
                    for(let j=0;j<5;j++)box(edge+.086,.105,i+.308+j*.09,.36,.012,.038,'896270',null,0);
                }
            }
        }
    }
    function building(g,variant,detail) {
        const {box,wall,stick}=g;
        const x=4.42+.12*(variant%3);
        const tint=['fcdcc2','adb5e4','f4c7b1','bca8dc','d8acba','d59b9d'][variant];
        const height=[6.81,7.24,7.53,6.58,7.21,6.9][variant];
        box(x+.4,3.54,0,4.3,height-3.54,6,'75485d',null,.74);
        box(x+.03,3.38,0,4.68,.16,6,'904d46');
        wall(x+.385,3.54,0,6,height-3.54,'ceramic',tint);
        box(x+.04,3.44,0,.47,.105,6,'ffaf72');
        box(x-.02,height-.13,0,.56,.22,6,'492e4b');
        box(x+.12,height+.09,0,.39,.07,6,'945962');
        for(const z of [.46,3.5]){
            box(x+.235,4.31,z,.157,1.612,1.91,'623853');
            wall(x+.219,4.34,z+.03,1.85,1.53,'grille',variant%2?'ca9eac':variant===2?'e89871':'ffe4b3');
            box(x+.084,4.234,z-.07,.33,.103,2.05,'bb7162');
        }
        if (variant===2) {
            box(x-.116,3.77,.21,.59,.111,5.4,'a05853');
            box(x-.131,4.51,.21,.076,.091,5.4,'65374b');
            for (let j=0;j<13;j++) box(x-.116,3.86,.235+j*.438,.041,.665,.045,'573449');
            for (const z of [1.54,2,3.81]) NightShopArt.pot(g,x+.043,3.87,z,.19);
            stick([x+.06,3.52,5.66],[x+.06,height,5.66],.06,'844048');
        }
        if(detail && variant!==2) {
            box(x-.026,3.94,2.58,.389,.873,.847,'e8b18f');
            wall(x-.042,3.962,2.593,.803,.825,'fan');
            for (const z of [2.653,3.258])box(x-.053,3.87,z,.467,.06,.066,'54354b');
            stick([x+.23,3.59,2.44],[x+.23,height,2.44],.055,'8b4c4c');
            NightShopArt.pot(g,x+.116,4.337,1.754,.209);
            for(let i=0;i<6;i++)g.ball(x-.083,4.338-i*.096,1.73+.078*Math.sin(i*5),.071,.1,.11,i%2?'81ae4e':'598344',7);
            if(variant%2) {
                box(x-.219,3.76,.21,.66,.12,5.4,'a05853');
                box(x-.23,4.57,.21,.08,.069,5.4,'65374b');
                for (let j=0;j<15;j++) box(x-.21,3.88,.234+j*.38,.039,.69,.038,'573449');
            }
        }
    }
    function backdrop(g,lot,i) {
        const {box,wall}=g;
        const x=lot.front;
        if(i && i!==4) {
            box(5.71,.085,0,.3,3.36,6,'86494b');
            wall(5.68,.22,1.09,3.96,2.281,'shutter','ceaea0');
            for (const z of [.037,5.728]) box(4.65,.085,z,1.07,3.295,.205,'a65f5b','ceramic');
        }
        if (lot.id==='squid' || lot.id==='rings' || lot.id==='passage') {
            box(5.29,.085,0,.24,3.295,6,'69394b');
            wall(5.28,.12,.28,5.44,3.25,'shutter','b89eac');
            for (const z of [.04,5.66])box(4.52,.085,z,1.02,3.295,.3,'d5a19a','ceramic');
        }
        if(i===0) return;
        if(!lot.depth) {
            box(x-.39,.09,1.86,.91,2.7,2,'543453');
            box(x-.5,2.78,1.71,1,.2,2.26,'503349');
            NightShopArt.pot(g,3.65,.084,1,.341);
            return;
        }
        if(i===4) {
            box(4.417,.09,.23,.327,3.23,5.22,'cd978e','ceramic');
            wall(4.401,.093,.57,4.552,3.14,'shutter','cfbfbb');
            return;
        }
        const green=lot.id==='tofu';
        const tone=green?'32776e':i%2?'a84145':'c08035';
        box(x+.99,.12,.22,.26,3.31,5.39,'af7460','wood');
        box(x,.093,.34,.7,.93,4.04,tone);
        box(x-.061,1.023,.32,.84,.122,4.09,'efa55e');
        for(const z of [.49,4.213]) box(x+.09,1.14,z,.06,1.97,.067,'623546');
        box(x-.132,2.93,.16,1.53,.38,4.46,tone);
        for(let j=0;j<5;j++)box(x-.14,2.93,.16+j*.89,.032,.38,.419,'fbc882');
        box(x+.176,2.42,1.63,1.07,.439,.1,'804042');
        g.panel(x+.215,2.456,1.611,.986,.379,green?'pudding':i===1&&lot.side===1?'games':'snack','ffdec4');
        g.lantern(x+.13,2.44,3.72,.169,.57);
        for(let j=0;j<6;j++)g.ball(x+.28,1.252,.8+j*.58,.18,.129,.18,j%2?'e5924e':'e4ac6e',7);
    }
    function arch(g,z=16.75) {
        g.place(1,z);
        const {box,panel}=g;
        for(const s of [-1,1]){
            box(s*2.38-.14,.08,0,.28,5.58,.28,'b22b37');
            box(s*2.38-.229,.08,-.09,.46,.54,.46,'814456');
            g.lantern(s*1.93,4.04,.11,.211,.53);
            for(let i=0;i<4;i++)box(s*(2.93+i*.16)-.11,5.62+i*i*.042,-.27,.22,.16,.82,'392441');
        }
        box(-2.92,4.46,-.06,5.84,.22,.4,'e14b32');
        box(-2.76,5.27,-.06,5.52,.36,.4,'cc4532');
        box(-3.06,5.63,-.28,6.12,.17,.84,'442340');
        box(-2.71,5.8,-.11,5.42,.21,.5,'5d283e');
        panel(-.78,4.62,-.08,1.56,.8,'gate');
    }
    function lights(g,z) {
        g.place(1,z);
        const height=x=>5.63+.066*x*x;
        for(let j=-6;j<6;j++){
            const x=j*.8,t=x+.8;
            g.stick([x,height(x),0],[t,height(t),0],.019,g.ink,4);
            if (j%2===0 && j!==-6)g.lantern(x,height(x)-.302,0,.21,.302);
            else {
                g.ball(x,height(x)-.08,0,.049,.056,.049,'ffe97b',7);
                g.halo(x,height(x)-.08,-.06,.243);
            }
        }
    }
    function painted(street,market,uv,illustrated=true) {
        const g=NightGeometry(uv,illustrated);
        ground(g,street,market.rows.length*6);
        for (const lot of market.lots) {
            const i=Math.floor(lot.index/2);
            g.place(lot.side,i*6);
            building(g,(i+(lot.side===1?2:0))%6,i<2);
            backdrop(g,lot,i);
        }
        arch(g);
        for(const z of [3.21,15.24,24.4])lights(g,z);
        const detailStart=g.opaqueCount();
        for (const lot of market.lots.slice(0,2)) {
            g.place(lot.side,0);
            NightShopArt[lot.id](g,lot.front,lot.front+lot.depth);
        }
        return {...g.finish(),detailStart};
    }
    // Editing a shop must not remesh the street or the opposite shop.
    // Leave each part in its own cache, then batch for the existing two passes.
    function studio(street,market,uv){
        const g=NightGeometry(uv,true);
        ground(g,street,market.rows.length*6);
        for(const lot of market.lots){
            const i=Math.floor(lot.index/2);
            g.place(lot.side,i*6);
            building(g,(i+(lot.side===1?2:0))%6,i<2);
            if(i) backdrop(g,lot,i);
        }
        arch(g);
        for(const z of [3.21,15.24,24.4]) lights(g,z);
        const base=g.finish(), slots=[];
        function replace(i,recipe){
            market.change(i,recipe.structure,recipe.size);
            const lot=market.lots[i], local=NightGeometry(uv,true);
            local.place(lot.side,0);
            backdrop(local,lot,0);
            const start=local.opaqueCount();
            NightShopArt[lot.id](local,lot.front,lot.front+lot.depth,recipe);
            slots[i]={...local.finish(),start,actorTriangles:local.actorTriangles};
        }
        function pack(){
            const parts=[base,...slots];
            const count=parts.reduce((n,m)=>n+m.count,0);
            const vertices=new Float32Array(count*11);
            let offset=0;
            function append(m,from,to){
                vertices.set(m.vertices.subarray(from*11,to*11),offset*11);
                offset+=to-from;
            }
            for(const part of parts) append(part,0,part.solid);
            const solid=offset;
            for(const part of parts) append(part,part.solid,part.count);
            return {vertices,solid,count,detailStart:base.solid};
        }
        return {replace,pack,slots};
    }
    return {pair,ground,building,backdrop,lights,arch,painted,studio};
})();
if (typeof module!=='undefined') module.exports=NightBlock;
