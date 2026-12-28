'use strict';
// Local metres. Tag spans once so a whole party walks in a single draw.
const I59Guests=(()=>{
    const cream='ffeaca',ink='39283c',russet='c95d38',white='fff4e1';
    // 內建 ball 的球面只有 6 圈，頭和肩從正面看會變成八角形。改用 8 圈球面，只用在頭、口鼻、圍巾和袖口，明暗沿用 ball 的分布。
    const SMOOTH=(()=>{
        const keys=[[-1,.54],[-.77,.65],[-.28,.88],[.35,1],[.8,1.09],[1,1.09]];
        const light=h=>{
            for(let i=1;i<keys.length;i++)if(h<=keys[i][0]){
                const [h0,l0]=keys[i-1],[h1,l1]=keys[i];
                return l0+(l1-l0)*(h-h0)/(h1-h0);
            }
            return 1.09;
        };
        return Array.from({length:9},(_,k)=>{const h=-Math.cos(Math.PI*k/8);return [h,Math.sin(Math.PI*k/8),null,light(h)];});
    })();
    function build(g,pair=false){
        const spans=[];
        function visitor(cx,cz,size,red,offset,bagSide){
            const fur=red?russet:'e9bd89',coat=red?'5b6898':'397f79',trim=red?'9aa7cf':'a6d1a2';
            const point=(x,y,z)=>[cx+x*size,y*size,cz+z*size];
            const oval=(x,y,z,w,h,d,color,n=8)=>g.ball(...point(x,y,z),w*size,h*size,d*size,color,n);
            // 水平半徑乘 0.98，最大寬度和原本 ball 相同，不改外形尺寸。
            const round=(x,y,z,w,h,d,color,n=14)=>g.lathe(...point(x,y,z),.98*w*size,h*size,.98*d*size,SMOOTH,color,n,'round');
            const rod=(a,b,r,color,n=7)=>g.stick(point(...a),point(...b),r*size,color,n);
            const block=(x,y,z,w,h,d,color)=>g.box(...point(x-w/2,y,z-d/2),w*size,h*size,d*size,color,null,0);
            function group(type,s,fn){
                const start=g.opaqueCount()*11;
                fn();
                spans.push({start,end:g.opaqueCount()*11,type,s,size,offset,cx,cz});
            }
            g.contact(cx,.006,cz,.32*size,.445*size,'302852');
            group('body',0,()=>{
                g.lathe(...point(0,0,0),size,size,size,[[.42,.218],[.49,.272],[.55,.264],
                    [.94,.234],[1.02,.183],[1.066,0]],coat,18);
                oval(0,.521,0,.267,.042,.266,trim,14);
                round(0,1.022,0,.25,.082,.225,red?'bc5957':'e68957',16);
                // 背帶貼著外套表面走：依外套剖面算出每個點的表面深度，再往外推 3.5 公分。
                const coatR=y=>{
                    const prof=[[.42,.218],[.49,.272],[.55,.264],[.94,.234],[1.02,.183],[1.066,0]];
                    for(let i=1;i<prof.length;i++)if(y<=prof[i][0]){
                        const [h0,r0]=prof[i-1],[h1,r1]=prof[i];
                        return r0+(r1-r0)*(y-h0)/(h1-h0);
                    }
                    return 0;
                };
                const onCoat=(x,y,side)=>[x,y,side*(Math.sqrt(Math.max(0,coatR(y)**2-x*x))+.035)];
                const line=(a,b,side,n)=>Array.from({length:n+1},(_,i)=>onCoat(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,side));
                // 正面從左肩斜到小包，經過肩頭到背後，斜過背部，從右腰繞回小包側邊。
                const strap=[...line([-.157,.955],[.12,.66],-1,6),[-.176,1.0,0],
                    ...line([-.15,.95],[.24,.665],1,6),[.3,.668,0],[.215,.675,-.225]];
                const front=strap.slice(0,7);
                for(let i=1;i<front.length;i++){
                    rod(front[i-1],front[i],.031,ink);
                }
                rod(front[0],strap[7],.031,ink);
                oval(...strap[7],.031,.031,.031,ink,6);
                for(let i=8;i<strap.length;i++){
                    rod(strap[i-1],strap[i],.031,ink);
                    // 只在轉角補接點，直線段不加，避免一節一節。
                    if(i===8||i===strap.length-2)oval(...strap[i],.031,.031,.031,ink,6);
                }
                oval(.107,.681,-.243,.134,.105,.053,'603740',12);
                oval(.105,.711,-.296,.125,.058,.02,'a75841');
                oval(.105,.687,-.317,.018,.018,.009,cream,6);
                round(0,1.322,-.017,.373,.322,.302,fur,20);
                for(const s of [-1,1]){
                    if(red){
                        g.lathe(...point(s*.239,1.484,.008),.132*size,.246*size,.11*size,
                            [[0,1],[.25,.96],[.5,.86],[.75,.64],[.93,.32],[1,0]],cream,12);
                        oval(.244*s,1.61,-.052,.069,.072,.045,ink);
                        oval(.157*s,1.323,-.261,.117,.117,.069,'643342',10);
                        oval(.221*s,1.256,-.221,.108,.063,.053,cream);
                        oval(.134*s,1.445,-.252,.069,.04,.039,cream);
                    }else{
                        // Flatten the inner ear along the same tapered, bent profile.
                        const rings=[[.12,1.53,0,.067],[.154,1.72,0,.096],
                            [.204,1.9,.032,.093],[.24,1.997,s<0?.056:-.045,.057],
                            [.265,2.032,s<0?.071:-.09,.006]];
                        const ear=([x,y,z,r],a)=>point(s*x+r*Math.cos(a),y-(s>0?.085*(y-1.53):0),z+.62*r*Math.sin(a));
                        // 原本 5 圈 12 邊，耳形有稜角。每段補 1 圈（Catmull-Rom），改 14 邊，耳尖收圓。
                        const at=(i)=>rings[Math.max(0,Math.min(rings.length-1,i))];
                        const fine=[];
                        for(let k=0;k<rings.length-1;k++)for(let t=0;t<2;t++){
                            const u=t/2,p0=at(k-1),p1=at(k),p2=at(k+1),p3=at(k+2);
                            fine.push({seg:k+1,ring:p1.map((_,c)=>.5*(2*p1[c]+(-p0[c]+p2[c])*u+(2*p0[c]-5*p1[c]+4*p2[c]-p3[c])*u*u+(-p0[c]+3*p1[c]-3*p2[c]+p3[c])*u*u*u))});
                        }
                        fine.push({seg:rings.length-1,ring:rings.at(-1)});
                        const sides=14;
                        for(let k=1;k<fine.length;k++)for(let j=0;j<sides;j++){
                            const a=j*2*Math.PI/sides,b=(j+1)*2*Math.PI/sides,seg=fine[k].seg;
                            const inner=a>=4*Math.PI/3-.01&&a<5*Math.PI/3;
                            const color=seg===4?'ffdeac':inner?'d87868':fur;
                            g.face(ear(fine[k-1].ring,a),ear(fine[k-1].ring,b),ear(fine[k].ring,b),ear(fine[k].ring,a),
                                color,null,0,.89-.12*Math.sin(a+Math.PI/sides));
                        }
                        oval(.207*s,1.249,-.252,.081,.042,.021,'e79171');
                        oval(.143*s,1.455,-.275,.061,.019,.018,'915348');
                    }
                    const z=red?-.321:-.294;
                    oval(s*.132,1.346,z,.053,.067,.022,ink,10);
                    oval(s*.132-.011,1.368,z-.021,.014,.018,.008,white,6);
                }
                round(0,1.239,-.281,.179,.121,.091,white,12);
                oval(0,1.28,-.366,.046,.031,.023,ink,8);
                rod([0,1.261,-.371],[0,1.226,-.374],.009,ink);
                for(const s of [-1,1])rod([0,1.226,-.374],[s*.047,1.239,-.37],.008,ink);
            });
            for(const s of [-1,1]){
                group('leg',s,()=>{
                    const x=s*.136;
                    rod([x,.108,0],[x,.51,0],.104,'3e3658',10);
                    oval(x,.112,-.046,.115,.107,.164,'722e47',10);
                    g.lathe(...point(x,0,-.043),.117*size,.067*size,.168*size,
                        [[0,.92],[.65,1],[1,.94],[1,0]],cream,10);
                    oval(x,.127,-.158,.079,.021,.054,white,6);
                });
                group('arm',s,()=>{
                    const x=s*.339;
                    rod([s*.206,.926,0],[x,.704,-.061],.096,coat,10);
                    oval(s*.245,.876,0,.104,.123,.117,coat,12);
                    round(x,.707,-.061,.099,.066,.106,trim,10);
                    oval(x,.632,-.072,.084,.098,.086,fur,10);
                    if(s===bagSide){
                        for(const d of [-1,1])rod([x,.63,-.112],[x+d*.089,.486,-.115],.012,'79423c');
                        block(x,.231,-.1,.228,.25,.193,'d19056');
                        block(x,.425,-.1,.235,.067,.204,'f9d690');
                        block(x,.268,-.1,.241,.027,.197,'934740');
                        oval(x,.365,-.201,.052,.049,.008,'9d4332');
                        for(let i=-1;i<=1;i++)oval(x+i*.065,.51,-.083,.051,.085,.052,'b65b2c');
                    }
                });
            }
        }
        if(pair){
            visitor(-.232,.34301,.741,true,0,-1);
            visitor(.16,1.32301,.952,false,.38,1);
        }else visitor(0,.46290,1,false,0,1);
        return spans;
    }
    function walk(mesh,spans,distance){
        const {rest,pose}=mesh;
        for(const {start,end,type,s,size,offset,cz} of spans){
            const cycle=distance/(1.04*size)+offset;
            const turn=cycle+(s<0?.5:0),phase=turn-Math.floor(turn);
            const swing=Math.sin(Math.PI*2*cycle);
            const up=.036*size*swing*swing,shift=.029*size*swing;
            const lift=phase<=.5?0:.118*size*Math.sin(phase*2*Math.PI)**2;
            const h=phase*2-1;
            const stride=size*(phase<=.5?1.04*(phase-.25):.26-.52*h*h*(3-2*h));
            const angle=-s*.418*Math.cos(2*Math.PI*cycle),c=Math.cos(angle),sn=Math.sin(angle);
            for(let i=start;i<end;i+=11){
                const y=rest[i+1],z=rest[i+2];
                const foot=type==='leg'?Math.min(1,Math.max(0,(.51-y/size)/.32)):0;
                pose[i]=rest[i]+shift*(1-foot);
                pose[i+1]=y+up*(1-foot)+lift*foot;
                pose[i+2]=z+foot*stride;
                if(type==='arm'){
                    const dy=y-.925*size,dz=z-cz;
                    pose[i+1]+=dy*(c-1)-dz*sn;
                    pose[i+2]+=dy*sn+dz*(c-1);
                }
            }
        }
    }
    return {build,walk};
})();
