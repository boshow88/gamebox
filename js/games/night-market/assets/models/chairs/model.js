'use strict';
const I59Chairs=(()=>{
    // 內建 ball 的球面只有 6 圈，頭和臉頰有稜角。改用 8 圈球面，明暗沿用 ball 的分布。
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
    function build(g,count){
        const red='e63a39',dark='a91e38',fur='d87b39',cream='ffe7bd',coat='386577';
        const {ball,box,stick}=g,groups=[];
        // 水平半徑乘 0.98，最大寬度和原本 ball 相同。
        const round=(x,y,z,w,h,d,color,n=14)=>g.lathe(x,y,z,.98*w,h,.98*d,SMOOTH,color,n,'round');
        function group(type,s,fn){
            const start=g.opaqueCount()*11;
            fn();
            groups.push({start,end:g.opaqueCount()*11,type,s});
        }
        g.contact(0,.006,.75,.45,.50,'302852');
        group('load',0,()=>{
            for(let i=0;i<count;i++){
                const y=.87+i*.108,z=.063+i*.034,w=.325-.018*i;
                box(-w,y,z,w*2,.084,.53,i%2?red:dark);
                for(const s of [-1,1]){
                    stick([s*(w-.03),y,z+.055],[s*w,y-.48,z-.026],.038,red);
                    stick([s*(w-.03),y,z+.48],[s*w,y-.48,z+.55],.038,dark);
                    stick([s*.253,y,z+.265],[s*.27,y+.413,z+.255],.039,red);
                }
                box(-.307,y+.316,z+.21,.614,.129,.032,red);
                box(-w,y+.06,z-.003,w*2,.016,.014,'ff7756',null,0);
                for(const x of [-.134,0,.134])box(x-.017,y+.081,z+.239,.034,.24,.03,dark);
                box(-.245,y+.409,z+.202,.49,.012,.014,'ff8059',null,0);
            }
        });
        group('dog',0,()=>{
            round(0,.846,.86,.37,.495,.29,coat,16);
            ball(0,.671,.70,.355,.281,.19,'22435b',10);
            ball(0,1.219,.821,.33,.091,.274,'efb057',10);
            // 捲尾原本是 7 顆球串成一圈，背面看起來凹凸不平。沿同一條弧線掃出一條漸細的管子。
            {
                const steps=22,sides=10,end=4.65;
                const ring=k=>{
                    const a=end*k/steps,r=.115-.035*(k/steps)**2;
                    const cx=-.23-.169*Math.sin(a),cy=.730-.166*Math.cos(a);
                    const n2=[Math.sin(a),Math.cos(a)];
                    return Array.from({length:sides+1},(_,j)=>{
                        const t=2*Math.PI*j/sides,c=Math.cos(t),sn=Math.sin(t);
                        return [cx+r*sn*n2[0],cy+r*sn*n2[1],1.083+r*c,.88+.2*c];
                    });
                };
                let prev=ring(0);
                for(let k=1;k<=steps;k++){
                    const next=ring(k),color=end*k/steps<3.3?fur:cream;
                    for(let j=0;j<sides;j++)g.face(prev[j],prev[j+1],next[j+1],next[j],color,null,0);
                    prev=next;
                }
                round(-.23-.169*Math.sin(end),.730-.166*Math.cos(end),1.083,.08,.08,.08,cream,10);
            }
            round(.065,1.533,.813,.431,.37,.335,fur,20);
            const ink='392234';
            round(.065,1.463,.503,.199,.123,.102,cream,14);
            ball(.065,1.498,.416,.068,.044,.041,ink,9);
            stick([.065,1.465,.40],[.065,1.430,.405],.009,ink);
            for(const s of [-1,1]){
                const e=.065+s*.285,ex=.065+s*.16;
                round(.065+s*.189,1.444,.573,.183,.106,.078,cream,12);
                stick([.065,1.43,.405],[.065+s*.062,1.453,.41],.009,ink);
                ball(ex,1.591,.508,.047,.061,.027,ink,10);
                ball(ex-.013,1.611,.484,.014,.017,.01,'fffef1',6);
                ball(ex,1.704,.554,.060,.030,.026,cream,8);
                ball(.065+s*.268,1.501,.55,.055,.027,.017,'f18e59');
                // 耳朵原本是立在頭旁的直錐，底圈外側超出頭頂弧面而懸空。改為底圈內移、埋進頭裡，
                // 往上逐漸外傾，耳尖高度不變（2.06 公尺）。內耳三角片貼在耳朵正面。
                {
                    const prof=[[0,1],[.3,.93],[.55,.82],[.8,.58],[.96,.32],[1,0]],sides=12;
                    const at=h=>{
                        for(let i=1;i<prof.length;i++)if(h<=prof[i][0]){
                            const [h0,r0]=prof[i-1],[h1,r1]=prof[i];
                            return r0+(r1-r0)*(h-h0)/(h1-h0);
                        }
                        return 0;
                    };
                    const cx=h=>.065+s*(.2+.09*h),cy=h=>1.6+.46*h;
                    const ring=h=>Array.from({length:sides+1},(_,j)=>{
                        const a=2*Math.PI*j/sides,co=Math.cos(a),sn=Math.sin(a),r=at(h);
                        return [cx(h)+.139*r*co,cy(h),.838+.115*r*sn,.89-.065*co-.052*sn];
                    });
                    let prev=ring(0);
                    for(const [h] of prof.slice(1)){
                        const next=ring(h);
                        for(let j=0;j<sides;j++)g.face(prev[j],prev[j+1],next[j+1],next[j],fur,null,0);
                        prev=next;
                    }
                    const front=h=>.838-.115*at(h)-.006;
                    const h1=(1.811-1.6)/.46,h2=(2.013-1.6)/.46;
                    g.face([cx(h1)-.075,1.811,front(h1)],[cx(h1)+.075,1.811,front(h1)],[cx(h2),2.013,front(h2)],null,'914343',null,.2);
                }
                stick([s*.26,1.14,.849],[s*.414,.849,.689],.108,coat,8);
                const hand=.916+s*.051;
                ball(s*.402,.855,.684,.114,.135,.12,coat,9);
                stick([s*.414,.85,.689],[s*.355,hand,.32],.095,fur,8);
                stick([s*.414,.85,.689],[s*.383,(hand+.85)/2,.515],.112,coat,9);
                ball(s*.344,hand,.31,.09,.102,.117,cream);
                for(const z of [.247,.305,.363])ball(s*.302,hand+.061,z,.057,.045,.039,cream,7);
            }
        });
        for(const s of [-1,1])group('leg',s,()=>{
            const x=s*.166;
            stick([x,.12,.856],[x,.557,.856],.113,'3e3658',8);
            ball(x,.122,.796,.135,.116,.193,'844341',10);
            g.lathe(x,0,.796,.135,.068,.2,[[0,.94],[.55,1],[1,.94],[1,0]],cream,10);
            ball(x,.147,.652,.084,.022,.055,cream,7);
        });
        return groups;
    }
    // Rotate the nested stack once, in the same plane as the palms.
    function tilt(mesh,groups){
        const a=.1575,c=Math.cos(a),s=Math.sin(a),{rest}=mesh;
        const {start,end}=groups[0];
        for(let i=start;i<end;i+=11){
            const x=rest[i],y=rest[i+1]-.916;
            rest[i]=c*x-s*y;
            rest[i+1]=.916+s*x+c*y;
        }
    }
    function walk(mesh,groups,distance){
        const {rest,pose}=mesh;
        const cycle=distance/1.24,sin=Math.sin(2*Math.PI*cycle),x=.034*sin,y=.031*sin*sin;
        for(const {start,end,type,s} of groups){
            const p=cycle+(s<0?.5:0),f=p-Math.floor(p),q=2*f-1;
            const dz=f<=.5?1.24*(f-.25):.31-.62*q*q*(3-2*q);
            const lift=f<.5?0:.124*Math.sin(f*2*Math.PI)**2;
            for(let i=start;i<end;i+=11){
                const foot=type==='leg'?Math.min(1,Math.max(0,(.55-rest[i+1])/.32)):0;
                pose[i]=rest[i]+x*(1-foot);
                pose[i+1]=rest[i+1]+y*(1-foot)+lift*foot;
                pose[i+2]=rest[i+2]+dz*foot;
            }
        }
        return {x,y};
    }
    return {build,walk,tilt};
})();
