'use strict';
// Local front at Z=0. The cable and the soft contact are outside the panel bounds.
function I59Sign(g,round,standalone=false){
    const {box,stick,face}=g,brass='df9b50',edge='283852',silver='96abb2';
    if(!standalone) stick([-6,4.12,.15],[6,4.12,.15],.012,'62576a',4);
    for(const x of [-.46,.46]){
        stick([x,2.03,.15],[x,standalone?2.43:4.12,.15],.014,edge,5);
        box(x-.04,2.02,.111,.08,.10,.078,brass);
    }
    if(round){
        // Nested rims with three bevel segments per quarter.
        function loop(inset,z){
            const points=[];
            for(let i=0;i<4;i++)for(let j=0;j<=3;j++){
                const a=(i+j/3)*Math.PI/2,r=.2-inset;
                points.push([(i===0||i===3?.425:-.425)+Math.cos(a)*r,
                    (i<2?1.85:1.25)+Math.sin(a)*r,z]);
            }
            return points;
        }
        const a=loop(0,.30),b=loop(0,.035),c=loop(.025,.009),d=loop(.066,.009);
        for(let i=0;i<16;i++){
            const j=(i+1)%16;
            face(a[i],a[j],b[j],b[i],edge,null,.42);
            face(b[i],b[j],c[j],c[i],brass,null,.24);
            face(c[i],c[j],d[j],d[i],'b27656',null,0);
            face(d[i],d[j],[0,1.55,.009],null,'164865',null,0);
            face(a[i],a[j],[0,1.55,.30],null,edge,null,0);
        }
    }else{
        box(-.604,1.081,.04,1.208,.932,.22,'126469');
        for(const y of [1.05,1.97]){
            box(-.625,y,.014,1.25,.08,.286,edge);
            box(-.625,y+.018,.007,1.25,.05,.025,silver,null,.15);
            for(const x of [-.46,.46])box(x-.046,y,0,.092,.08,.016,brass);
        }
        for(const s of [-1,1])for(let i=0;i<6;i++){
            const x=s*.558;
            const y=1.17+i*.135;
            face([x-.01,y,.035],[x+.01,y,.035],[x+.01,y+.064,.035],[x-.01,y+.064,.035],'66bcb4',null,0);
        }
    }
    for(const y of [1.18,1.55])for(const s of [-1,1]){
        const x=s*.453;
        face([0,y,0],[x,y+.222,0],[x,y+.378,0],[0,y+.18,0],'fff6d5',null,0,1.26);
    }
    if(!standalone) g.contact(0,.009,.15,.59,.31,'433966',.73);
}
// look=festive: the same thing to slide under, as something a night market has. A stall's cloth curtain on a
// bamboo frame: people duck under one all the time, so it needs no cable and no reason to hang over a street.
// The two white arrows stay, they are what players already read. Always teal: one move, one colour, and red on
// the road already means the queue's board, which is to be avoided. Everything fits the sign's own 1.25 x 0.30 m,
// and the cloth ends just above the sign's lower edge.
function I59Curtain(g,standalone=false){
    const {box,stick,face}=g,bamboo='d9b260',knot='a97f3c',foot='b5452f',cream='fff6d5',mid=.17;
    const cloth='16787a',dark='0f5a60';
    for(const s of [-1,1]){
        const x=s*.565;
        stick([x,.02,mid],[x,2.20,mid],.034,bamboo,6);
        for(const y of [.55,1.02])box(x-.04,y,mid-.04,.08,.028,.08,knot,null,0);
        box(x-.06,0,.06,.12,.13,.22,foot);
        box(x-.05,2.05,mid-.05,.10,.10,.10,'c8412f',null,0);
    }
    stick([-.625,2.10,mid],[.625,2.10,mid],.034,bamboo,6);
    for(let i=0;i<4;i++){
        // Four strips, every other one a little shorter and further back.
        const a=-.53+i*.265,b=a+.265,low=1.06+(i%2)*.02,z=.10+(i%2)*.012;
        face([a,2.10,z],[b,2.10,z],[b,low,z,.86],[a,low,z,.86],cloth,null,.5);
        face([a,low+.07,z-.004],[b,low+.07,z-.004],[b,low,z-.004],[a,low,z-.004],cream,null,0);
        if(i)face([a-.007,1.96,.07],[a+.007,1.96,.07],[a+.007,1.06,.07],[a-.007,1.06,.07],dark,null,0);
        for(const u of [.06,.205])box(a+u-.022,2.05,.085,.044,.10,.17,dark,null,0);
    }
    for(const y of [1.21,1.55])for(const s of [-1,1])
        face([0,y,.08],[s*.40,y+.209,.08],[s*.40,y+.36,.08],[0,y+.151,.08],cream,null,0,1.24);
    if(!standalone)g.contact(0,.009,.15,.59,.31,'433966',.73);
}
