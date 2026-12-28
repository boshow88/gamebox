// All props face the runner at local Z=0. Do not mirror text or the B1 exhaust.
const RoadModels=(()=>{
    const gold='ffbb50',paper='fff1c9',red='d6463a',wine='872d3b',steel='b29ca4',plum='442948';
    function sign(g){
        // A temporary sign suspended from a cable over the street. The entire
        // underside is open. The two downward chevrons belong to the board.
        const {box,stick,ball,face}=g, h=1.05;
        for(const s of [-1,1]){
            const x=s*.46;
            stick([x,2.02,.15],[x,4.12,.15],.015,plum);
            ball(x,2.04,.15,.052,.085,.04,gold,8);
        }
        stick([-6,4.12,.15],[6,4.12,.15],.018,plum);
        box(-.625,h,.025,1.25,1,.25,'184b61');
        box(-.59,h+.045,.016,1.18,.91,.025,'188887');
        for(const y of [h,h+.94])box(-.625,y,.01,1.25,.06,.28,gold);
        for(const x of [-.56,.56])for(const y of [1.19,1.9])ball(x,y,.014,.026,.026,.012,paper,7);
        for(const y of [1.21,1.55])for(const s of [-1,1]){
            const x=s*.414;
            face([0,y,.006],[x,y+.197,.006],[x,y+.35,.006],[0,y+.16,.006],paper,null,0,1.28);
        }
        // A faint cast shadow, kept visibly separate from a pit.
        g.contact(0,.009,.15,.59,.31,'433966',.73);
    }
    function guest(g,x,z,scale,fur,shirt,bag,species){
        // Back views. Shared jacket pattern, different ears, tails and satchels.
        const {ball,lathe,stick}=g;
        const centre=(y,d=0)=>[x,y*scale,z+d*scale];
        const oval=(u,y,d,w,h,l,color,n=10)=>ball(x+u*scale,y*scale,z+d*scale,w*scale,h*scale,l*scale,color,n);
        const coat=[[0,.86],[.1,1],[.74,.86],[.93,.68],[1,.41],[1,0]];
        g.contact(x,.008,z,.36*scale,.32*scale,'302852');
        for(const s of [-1,1]){
            oval(s*.112,.23,0,.094,.21,.101,'3c3355');
            oval(s*.12,.087,.03,.107,.087,.15,paper);
            oval(s*.236,.625,0,.084,.18,.113,shirt);
            oval(s*.254,.468,.008,.069,.096,.09,fur);
            if(species==='bear') {
                oval(s*.233,1.352,0,.112,.114,.076,fur);
            } else if(species==='rabbit') {
                oval(s*.143,1.48,.04,.085,.291,.083,fur);
            } else {
                lathe(x+s*.214*scale,1.24*scale,z,.109*scale,.263*scale,.11*scale,
                    [[0,1],[.54,.77],[.94,.24],[1,0]],fur,9);
            }
        }
        lathe(...centre(.33),.243*scale,.567*scale,.201*scale,coat,shirt,12);
        oval(0,.88,0,.276,.072,.24,bag);
        oval(0,1.14,0,.35,.31,.292,fur,14);
        for(const s of [-1,1])stick([x+s*.124*scale,.851*scale,z-.138*scale],
            [x+s*.162*scale,.648*scale,z-.211*scale],.027*scale,bag);
        oval(0,.617,-.21,.185,.19,.094,bag);
        oval(0,.57,-.283,.127,.073,.035,'ffb244');
        oval(0,.564,-.317,.033,.026,.01,paper,7);
        for(const u of [-.04,0,.04])oval(u,.605,-.317,.013,.013,.009,paper,7);
        oval(0,.715,-.294,.037,.037,.01,gold,7);
        if(species==='bear')oval(0,.335,-.201,.079,.073,.067,fur);
        if(species==='cat'){
            for(const u of [-.10,0,.10])oval(u,1.33,-.179,.032,.09,.041,'7b5255');
            let a=centre(.322,-.15);
            for(let i=1;i<=8;i++){
                const t=i/8,b=centre(.32-.115*Math.sin(t*3.7),-.17-.116*t);
                b[0]+=.265*t*scale;
                const color=i>6?paper:i%3===0?'9c593d':fur;
                stick(a,b,.04*scale,color);
                ball(...b,.04*scale,.04*scale,.04*scale,color,7);
                a=b;
            }
        }
    }
    function queue(g){
        guest(g,.12,2.17,1.22,'a97051','466682','da6341','bear');
        guest(g,-.159,1.29,1.095,'ffe3c2','c05a72','673450','rabbit');
        guest(g,.123,.449,1.06,'d9935c','297e81','ed5542','cat');
        // Rope posts and a tall queue paddle close off the space between heads.
        const {box,drum,ball,stick}=g;
        for(const s of [-1,1]){
            const x=s*.458;
            for(const z of [.104,2.49]){
                drum(x,0,z,.096,.065,plum,8);
                drum(x,.065,z,.029,.692,steel,8);
                ball(x,.75,z,.053,.053,.053,gold,8);
            }
            stick([x,.69,.104],[x,.55,1.3],.031,red);
            stick([x,.55,1.3],[x,.69,2.49],.031,red);
        }
        drum(-.367,.012,.54,.029,1.73,'f7bc71');
        drum(.369,.012,.54,.029,1.73,'f7bc71');
        box(-.507,1.71,.475,.97,.506,.096,wine);
        g.panel(-.507,1.71,.466,.97,.506,'line');
        for(const x of [-.42,.37])ball(x,2.205,.525,.045,.045,.045,gold,8);
    }
    function cart(g){
        const {box,face,stick}=g;
        g.contact(0,.006,.8,.59,.8,'302852');
        for(const s of [-1,1]){
            for(const z of [.205,1.396]){
                const x=s*.413;
                stick([x-.069,.14,z],[x+.069,.14,z],.134,plum,12);
                box(x-.045,.123,z-.064,.09,.212,.128,steel);
            }
            box(s*.48-.029,.247,.08,.058,1.933,1.43,'9b453a');
        }
        box(-.514,.234,.062,1.028,.822,1.469,'ca4936');
        for(let i=-2;i<=2;i++)box(i*.186-.085,.309,.044,.17,.638,.022,i%2?'ed6a3a':'dc552d');
        box(-.55,.99,.035,1.1,.085,1.51,'ffd39d');
        box(-.475,1.07,.144,.95,.934,1.26,'79394a');
        for(let i=0;i<8;i++)box(-.452,1.09+i*.107,.119,.904,.09,.04,i%2?'a25942':'af6246');
        box(-.459,1.301,.061,.918,.465,.079,'f09739');
        g.panel(-.435,1.325,.052,.87,.417,'snack');
        for(const y of [.26,.925])box(-.51,y,.031,1.02,.041,.04,gold);
        for(let i=0;i<7;i++){
            const x=-.574+i*.164,t=x+.164, color=i%2?paper:red;
            face([x,2.069,0],[t,2.069,0],[t,2.31,.76],[x,2.31,.76],color);
            face([x,2.31,.76],[t,2.31,.76],[t,2.069,1.6],[x,2.069,1.6],color);
            box(x,1.941,.009,.164,.131,.042,color);
            g.ball(x+.082,1.942,.033,.084,.069,.026,color,8);
        }
        for(const x of [-.573,.573])face([x,2.07,0],[x,2.31,.76],[x,2.07,1.6],null,wine);
    }
    // The same removable reflective tape is used only on unconditional blockers.
    function tape(g){
        g.box(-.46,.56,0,.92,.178,.033,wine);
        g.box(-.449,.579,-.001,.898,.14,.01,'ed3f36');
        for(let i=0;i<5;i++){
            const x=-.434+.18*i;
            g.face([x,.579,-.003],[x+.083,.579,-.003],[x+.144,.719,-.003],[x+.061,.719,-.003],paper,null,0,1.25);
        }
    }
    function build(uv,geometry,bike,overrides){
        const draw={scooter:g=>bike.draw(g,bike.placeAt(0,0)),sign,queue,cart,tape,...overrides};
        const meshes={};
        for(const [id,paint] of Object.entries(draw)){
            const g=geometry(uv,true);
            paint(g);
            meshes[id]=g.finish();
        }
        return meshes;
    }
    return {build,cart,tape};
})();
if(typeof module!=='undefined') module.exports=RoadModels;
