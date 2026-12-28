'use strict';
// A bar to jump over or slide under: solid from 0.78 to 1.0 m, open below. Local front at Z=0, on the ground.
// I59Bar(g)           two traffic cones and the striped rod between them, the one chosen for the road
// I59Bar(g,'stools')  two stacks of the plastic stools the stalls use, a bamboo pole across, a card in the middle
// standalone          without the shadow on the road, for the catalog
function I59Bar(g,kind='cones',standalone=false){
    const {box,stick,face,lathe}=g,cream='fff6d5',mid=.15;
    // The two arrows say what the sign's double arrow says, once up and once down.
    function arrows(z,y,h,w,ink){
        for(const s of [-1,1]){
            const x=s*w*.27,r=w*.17,a=y+(s<0?.03:h-.03),b=y+(s<0?h-.03:.03);
            face([x,b,z],[x+r,a,z],[x-r,a,z],null,ink,null,0,1.1);
        }
    }
    if(kind==='cones'){
        for(const s of [-1,1]){
            const x=s*.53;
            box(x-.17,0,mid-.17,.34,.05,.34,'33304a',null,.2);
            lathe(x,.05,mid,.14,.95,.14,[[0,1,'ff6a2c',.82],[.34,.70,'ff6a2c'],[.34,.70,cream],[.58,.47,cream],[.58,.47,'ff6a2c'],[.98,.12,'ff7d3a',1.08],[1,0,'ff7d3a']],'ff6a2c',10);
            lathe(x,.79,mid,.085,.2,.085,[[0,1,null,.8],[1,1],[1,.4]],'2b2740',8);
        }
        for(let i=0;i<7;i++)box(-.46+i*.92/7,.80,mid-.06,.92/7,.17,.12,i%2?'2b2740':'ffd23c',null,0);
    }else{
        const red='e94737',deep='c23331',aqua='268581';
        for(const s of [-1,1]){
            const x=s*.49;
            // The bottom stool stands on its own legs, the rest show their rims.
            for(const a of [-1,1])for(const b of [-1,1])stick([x+a*.145,0,mid+b*.145],[x+a*.105,.36,mid+b*.105],.028,deep,4);
            box(x-.135,.17,mid-.135,.27,.035,.27,deep,null,0);
            for(let i=0;i<6;i++){
                const y=.34+i*.076,c=i===(s<0?3:1)?aqua:red;
                box(x-.13,y-.026,mid-.13,.26,.03,.26,c===aqua?'17595c':'8f2430',null,0);
                box(x-.15,y,mid-.15,.30,.05,.30,c,null,.35);
            }
            // Red and white cord that holds the pole down.
            for(const d of [-.045,.045])stick([x+d,.77,mid-.085],[x-d,.99,mid-.07],.016,d<0?cream:'ff6257',4);
        }
        // Bamboo wound with red and white tape: from afar the stripes are the first thing seen.
        for(let i=0;i<9;i++){
            const a=-.63+i*.14,c=i%2?'ff4b2e':'fff6df';
            stick([a,.888,mid],[a+.14,.888,mid],.095,c,8);
        }
        for(const s of [-1,1])lathe(s*.63,.888,mid,.004,.095,.095,[[-1,0],[0,1],[1,0]],'e8b95a',8);
        // A piece of carton with both ways past it, no lower than the pole may be hit.
        box(-.27,.78,.028,.54,.225,.02,'fff1cf',null,.3);
        arrows(.022,.78,.225,.56,'1f6f73');
    }
    if(!standalone)g.contact(0,.009,mid,.64,.3,'433966',.73);
}
