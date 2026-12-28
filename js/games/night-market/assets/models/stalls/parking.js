'use strict';
// A parked scooter at the curb or in a fenced bay, built once per paint colour. No moving headlamp.
// lean (look=festive): the same angle for every scooter, two metres apart. 0 is straight; null keeps the loose rows.
function MarketParking(g,role,curb=false,lean=null){
    const neat=lean!==null;
    const head=role==='head',end=role==='end';
    const paint={head:'eb9850',red:'cb4643',blue:'418dc1',cream:'f5d99b',end:'51b8a7'}[role];
    const ink='302d45',chrome='b7c9cf',white='ffedcc',rail='386172';
    // Rear plates face the runner. Stagger the handlebars within the lane.
    const dir=!neat && (role==='red'||role==='cream')?-1:1;
    const z=neat?.8:curb?({head:.71,red:.87,blue:.77,cream:.88,end:.84})[role]:head?.86:end?.74:.80;
    const angle=neat?lean:curb?({head:.51,red:.4,blue:.58,cream:.55,end:.47})[role]:.34;
    const offset=d=>dir*d*angle;
    const turn=angle?dir:0;
    const box=(d,y,w,h,l,c)=>g.box(offset(d)-w/2,y,z+d-l/2,w,h,l,c);
    for(const d of [-.42,.42]){
        const cx=offset(d);
        g.stick([cx-.079,.204,z+d+turn*.025],[cx+.079,.204,z+d-turn*.025],.20,ink,9);
        g.stick([cx-.085,.204,z+d+turn*.028],[cx+.085,.204,z+d-turn*.028],.104,chrome,7);
    }
    box(0,.222,.33,.105,.82,ink);
    g.ball(offset(-.322),.48,z-.322,.268,.245,.36,paint,7);
    g.ball(offset(-.285),.703,z-.285,.254,.097,.337,'4b3642',7);
    box(-.637,.52,.264,.098,.06,'e74839');
    box(-.644,.365,.21,.114,.042,white);
    g.stick([offset(.425),.24,z+.425],[offset(.319),.98,z+.319],.092,ink);
    g.ball(offset(.385),.595,z+.385,.243,.293,.123,paint,7);
    g.ball(offset(.42),.388,z+.42,.134,.103,.224,paint,6);
    box(.318,.944,.726,.058,.064,ink);
    g.ball(offset(.318),.967,z+.318,.204,.112,.146,paint,7);
    box(.2,.96,.166,.068,.05,ink);
    for(const s of [-1,1]){
        const stem=offset(.318)+s*.214,mirror=stem+s*.071;
        g.stick([stem,.97,z+.318],[mirror,1.171,z+.34],.016,chrome,4);
        g.ball(mirror,1.18,z+.34,.08,.057,.04,ink,5);
        if(curb)continue;
        const x=.51*s;
        g.box(x-.035,0,.035,.07,.90,.07,rail);
        g.box(x-.042,.88,.028,.084,.055,.084,'ffbc55');
        for(const h of [.12,.795])g.box(x-.031,h,.043,.062,.075,end?1.51:2,rail);
    }
    if(curb||(!head&&!end))return;
    const at=head?.02:1.49;
    for(const s of [-1,1])g.box(.51*s-.045,0,at,.09,1.65,.09,rail);
    for(const y of [.48,1.2])for(let j=0;j<7;j++)
        g.box(-.56+.16*j,y,at,.16,.16,.09,j%2?'cd4235':white);
    g.box(-.53,1.49,at,1.06,.68,.094,white);
    g.box(-.49,1.53,at-.006,.98,.6,.107,'2260a6');
    // A double-sided parking sign above the barrier.
    for(const [x,y,w,h] of [[-.16,1.59,.085,.47],[-.08,1.98,.196,.08],[-.08,1.795,.196,.08],[.09,1.795,.084,.265]])
        g.box(x,y,at-.014,w,h,.123,white);
}
